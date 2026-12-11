#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""gen_guard.py — Qwen Atelier 生图客户端（带显存预检 / 自动选模型 / 失败归因）

背景：2026-12-09 出图连续失败，引擎返回
    {'code': 'generation_failed', 'message': 'generate_image returned no results'}
真实原因是 capacity check 拿不到显存：
    [W] model manager memory on CUDA0: reported free 0.00 MB / total 8187.50 MB,
        tracked weights 5719.05 MB
    [E] qwen_image_2_1 segment 1/1 (graph) failed during workspace capacity check
量化大小、其他程序显存占用和运行设置都会影响可用空间。

本脚本补三件事：
  1) 提交前按 nvidia-smi 实际空闲显存做容量预算，装不下就换更小的量化；
  2) 自动模式优先使用已配置的模型，降级只影响当前任务。--dry-run 只做预检；
  3) 任务失败时从 logs/engine.log 抽出最后一段 [E] / model manager 行，直接给根因。

用法：
  python gen_guard.py --prompt "..." --width 512 --height 512 --steps 20
  python gen_guard.py --prompt "..." --dry-run          # 只做预检，不提交
  python gen_guard.py --prompt "..." --model q6         # 指定 Q6，提交前核对预算
  python gen_guard.py --prompt "..." --json             # 机器可读输出

依赖：仅标准库（Windows 下调用 nvidia-smi 与本地 http://127.0.0.1:17860）。
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

BASE = 'http://127.0.0.1:17860'
ROOT = Path(__file__).resolve().parents[1]
SETTINGS = ROOT / 'data' / 'settings.json'
ENGINE_LOG = ROOT / 'logs' / 'engine.log'

# 实测标定（2026-12-09，RTX 4060 Laptop 8GB / WDDM）：
#   Q6_K 5728MB + VAE 645 + CUDA 上下文 ~1300 + 采样 workspace ~750 > 8188 → free 0.00 判死
#   Q4_K 4006MB + VAE 645 + 上下文 ~1300 + workspace ~750 ≈ 6700 < 8188 → 通过
# 这两个数是本机历史运行的估算余量，实际工作区还随分辨率和后端策略变化。
OVERHEAD_MB = 2100
STREAMING_OVERHEAD_MB = 600


def http(path: str, method: str = 'GET', body: dict | None = None, token: str | None = None, timeout: float = 30):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    if data is not None:
        req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('X-Studio-Token', token)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
        return json.loads(raw) if raw else {}


def session_token() -> str:
    return http('/api/session')['token']

def upload_input(path: Path, token: str) -> str:
    """POST /api/inputs（multipart）→ 返回 32 位 input_id；上限 25 MiB，仅收 PNG/JPEG/WebP。"""
    boundary = '----gen-guard-' + uuid.uuid4().hex
    payload = path.read_bytes()
    if len(payload) > 25 * 1024 * 1024:
        raise SystemExit('参考图超过 25 MiB 上限')
    head = (f'--{boundary}\r\n'
            f'Content-Disposition: form-data; name="file"; filename="{path.name}"\r\n'
            f'Content-Type: application/octet-stream\r\n\r\n').encode()
    body = head + payload + f'\r\n--{boundary}--\r\n'.encode()
    req = urllib.request.Request(BASE + '/api/inputs', data=body, method='POST')
    req.add_header('Content-Type', f'multipart/form-data; boundary={boundary}')
    req.add_header('X-Studio-Token', token)
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read())['id']


def gpu_memory() -> tuple[int, int]:
    out = subprocess.run(
        ['nvidia-smi', '-i', '0', '--query-gpu=memory.total,memory.free', '--format=csv,noheader,nounits'],
        capture_output=True, text=True, timeout=15, check=True,
    ).stdout.strip().splitlines()[0]
    total, free = (int(x) for x in out.split(','))
    return total, free


def quant_rank(path: Path) -> int:
    m = re.search(r'[-_.]i?q(\d+)(?:_[a-z0-9]+)*$', path.stem, re.I)
    return int(m.group(1)) if m else 0


def memory_budget(settings: dict) -> dict:
    # 工作台已启动时使用同一份快照，避免把已驻留的本引擎权重重复扣减。
    try:
        status = http('/api/status', timeout=3)
    except OSError:
        status = {}
    gpu = status.get('gpu')
    owned_mb = 0
    if gpu:
        total_mb, free_mb = gpu['total'] // 2**20, gpu['free'] // 2**20
        if status['engine'].get('pid'):
            owned = gpu.get('process_used')
            if owned is None:
                owned = sum((m.get('residency') or {}).get('device_buffer_bytes', 0)
                            for m in status['models']['components'])
            owned_mb = min(total_mb - free_mb, owned // 2**20)
    else:
        total_mb, free_mb = gpu_memory()
    limit_mb = int(float(settings['max_vram']) * 1024)
    return {'gpu_total_mb': total_mb, 'gpu_free_mb': free_mb, 'engine_gpu_mb': owned_mb,
            'limit_mb': limit_mb, 'budget_mb': min(limit_mb, free_mb + owned_mb)}


def workspace_mb(settings: dict) -> int:
    if settings.get('resident_weights') or settings.get('offload_to_cpu'):
        return OVERHEAD_MB
    return STREAMING_OVERHEAD_MB


def required_mb(model: Path, settings: dict) -> float:
    need = model.stat().st_size / 2**20
    if not settings.get('vae_cpu', False):
        need += Path(settings['vae']).stat().st_size / 2**20
    if not settings.get('text_encoder_cpu', True):
        need += Path(settings['text_encoder']).stat().st_size / 2**20
        if settings.get('vision'):
            need += Path(settings['vision']).stat().st_size / 2**20
    return need + workspace_mb(settings)


def pick_model(settings: dict, budget_mb: int, want: str, force: bool = False) -> tuple[Path, float, list[dict]]:
    configured = Path(settings['diffusion_model'])
    paths = sorted((p for p in configured.parent.glob('*.gguf') if p.is_file()),
                   key=lambda p: (-quant_rank(p), p.name))
    if want == 'auto':
        # 仅在同一系列的量化之间回退，目录还可能包含其它网络。
        def family(p):
            return re.sub(r'[-_.]i?q\d+(?:_[a-z0-9]+)*$', '', p.stem.lower())
        paths = [p for p in paths if p != configured and family(p) == family(configured)
                 and quant_rank(p) <= quant_rank(configured)]
        if configured.is_file():
            paths.insert(0, configured)
    table = []
    for path in paths:
        need = required_mb(path, settings)
        table.append({'model': path.name, 'gb': round(path.stat().st_size / 2**30, 2),
                      'need_mb': round(need), 'fits': need <= budget_mb})
    if want != 'auto':
        chosen = next((p for p in paths if want.lower() in p.name.lower()), None)
        if chosen is None:
            raise SystemExit(f'没有匹配 "{want}" 的模型，可用：{[p.name for p in paths]}')
        row = next(r for r in table if r['model'] == chosen.name)
        if not row['fits'] and not force:
            raise SystemExit(f'拒绝提交：{chosen.name} 预计需要 {row["need_mb"]} MiB，当前预算 {budget_mb} MiB')
        return chosen, row['need_mb'], table
    for row, path in zip(table, paths):
        if row['fits']:
            return path, row['need_mb'], table
    raise SystemExit(f'当前预算 {budget_mb} MiB，没有符合预检条件的模型：{json.dumps(table, ensure_ascii=False)}')


def engine_error_tail(limit: int = 8) -> list[str]:
    if not ENGINE_LOG.is_file():
        return []
    lines = ENGINE_LOG.read_text(encoding='utf-8', errors='replace').splitlines()
    picked = [ln.strip() for ln in lines if '[E]' in ln or 'model manager' in ln]
    return picked[-limit:]


def main() -> int:
    global BASE
    ap = argparse.ArgumentParser()
    ap.add_argument('--prompt', required=True)
    ap.add_argument('--negative', default='低质量, 模糊, 畸形手指, 多余肢体, 文字, 水印, 未成年, 儿童, 动漫, 卡通')
    ap.add_argument('--width', type=int, default=512)
    ap.add_argument('--height', type=int, default=512)
    ap.add_argument('--steps', type=int, default=20)
    ap.add_argument('--seed', type=int, default=-1)
    ap.add_argument('--input', default=None, help='图生图参考图路径（自动上传拿 input_id）')
    ap.add_argument('--model', default='auto', help='auto | q4 | q6 | 文件名片段')
    ap.add_argument('--force', action='store_true', help='预检不通过也强行提交（用于复现故障）')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--json', action='store_true')
    ap.add_argument('--timeout', type=float, default=900)
    args = ap.parse_args()

    settings = json.loads(SETTINGS.read_text(encoding='utf-8-sig'))
    BASE = f"http://127.0.0.1:{int(settings.get('port', 17860))}"
    address_file = SETTINGS.with_name('server-url.txt')
    if address_file.is_file():
        address = address_file.read_text(encoding='utf-8').strip()
        if re.fullmatch(r'http://127\.0\.0\.1:\d{1,5}', address):
            BASE = address
    memory = memory_budget(settings)
    chosen, need_mb, table = pick_model(settings, memory['budget_mb'], args.model, args.force)

    report = {
        **memory, 'overhead_mb': workspace_mb(settings),
        'candidates': table,
        'chosen': chosen.name, 'need_mb': need_mb,
        'configured': Path(settings['diffusion_model']).name,
        'will_switch': Path(settings['diffusion_model']).name != chosen.name,
    }

    if args.dry_run:
        report['dry_run'] = True
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0

    token = session_token()

    body = {
        'prompt': args.prompt, 'negative_prompt': args.negative,
        'width': args.width, 'height': args.height, 'steps': args.steps,
        'seed': args.seed, 'batch_count': 1, 'vae_tiling': True,
        'content_confirmed': True,
    }
    if chosen.suffix.lower() == '.gguf':
        body['diffusion_filename'] = chosen.name
    if args.input:
        if not settings.get('vision'):
            raise SystemExit('图生图需要视觉编码器：设置里 vision 为空，先在设置页选定 mmproj 再提交')
        input_path = Path(args.input)
        if not input_path.is_file():
            raise SystemExit(f'参考图不存在：{input_path}')
        body['input_id'] = upload_input(input_path, token)
        report['input_id'] = body['input_id']
        report['input'] = str(input_path)
    job = http('/api/jobs', 'POST', body, token=token)
    job_id = job.get('id') or job.get('job', {}).get('id')
    report['job_id'] = job_id

    deadline = time.monotonic() + args.timeout
    final = None
    while time.monotonic() < deadline:
        time.sleep(3)
        for item in http('/api/jobs', token=token):
            if item.get('id') == job_id:
                final = item
                break
        if final and final.get('status') in ('completed', 'failed', 'cancelled'):
            break

    if final is None:
        report |= {'status': 'timeout', 'error_log': engine_error_tail()}
    else:
        report |= {k: final.get(k) for k in ('status', 'stage', 'progress', 'error', 'image_ids')}
        if final.get('status') == 'completed' and final.get('image_ids'):
            ident = final['image_ids'][0]
            try:
                meta = http(f'/api/images/{ident}', token=token)
                report['path'] = meta.get('path')
                report['width'] = meta.get('width')
                report['height'] = meta.get('height')
            except Exception as exc:  # 元数据接口不可用时不影响交付
                report['meta_error'] = str(exc)
            report['image_id'] = ident
            report['url'] = f'{BASE}/api/images/{ident}/file'
        elif final.get('status') == 'failed':
            report['error_log'] = engine_error_tail()

    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report.get('status') == 'completed' else 1


if __name__ == '__main__':
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding='utf-8', errors='replace')
    sys.exit(main())
