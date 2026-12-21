"""Preflight time references shared by the HTTP app and the standalone MCP.

Only Python's standard library is required. No engine, network or model access.
"""
from __future__ import annotations

from contextlib import closing
import json
import math
from pathlib import Path
import sqlite3
from statistics import median, quantiles
from typing import NamedTuple


class Sample(NamedTuple):
    width: int
    height: int
    steps: int
    cfg: float
    sampler: str
    scheduler: str
    tiling: bool | None
    depth: int
    resident: bool | None
    seconds: float

    @property
    def pixels(self):
        return self.width * self.height

    @property
    def work(self):
        # Euler-type samplers evaluate once per step, Heun twice except the last.
        # The small fixed term approximates conditioning and VAE work, which do
        # not double with guidance. Only used when converting unlike samples.
        calls = 2 * self.steps - 1 if self.sampler == 'heun' else self.steps
        return self.pixels * (4 + calls * (2 if self.cfg > 1 else 1))


def _model(path):
    filename = str(path).replace('\\', '/').split('/')[-1].lower()
    for name in ('Q4_K', 'Q6_K'):
        if filename == f'qwen_image_2.1-{name.lower()}.gguf':
            return name
    return None


def _valid(s):
    return (all(type(n) is int and 256 <= n <= 4096 for n in (s.width, s.height))
            and type(s.steps) is int and 1 <= s.steps <= 100
            and type(s.cfg) in (int, float) and 1 <= s.cfg <= 20
            and s.sampler in ('euler', 'euler_a', 'heun', 'dpm++2m')
            and s.scheduler in ('default', 'simple', 'discrete', 'karras')
            and s.tiling in (True, False, None) and s.depth in (8, 16))


def _history(path, model):
    # Same scope as the normal gallery. Never return prompts, IDs or paths.
    # width/height are from the PNG header, not the original request.
    sql = """
        SELECT width, height, json_extract(config, '$.steps'), json_extract(config, '$.cfg'),
               json_extract(config, '$.sampler'), json_extract(config, '$.scheduler'),
               json_extract(config, '$.vae_tiling'), coalesce(json_extract(config, '$.output_bit_depth'), 8),
               coalesce(json_extract(config, '$.runtime_settings.resident_weights'), 0),
               json_extract(config, '$.elapsed_seconds'),
               json_extract(config, '$.models.diffusion_model.path')
        FROM images
        WHERE deleted = 0 AND tag IS NOT 'blocked'
          AND id NOT IN (SELECT image_id FROM vault_images)
          AND CASE WHEN json_valid(config) THEN
              json_extract(config, '$.source') = 'qwen-studio'
              AND json_extract(config, '$.input_id') IS NULL
              AND json_extract(config, '$.input') IS NULL
              AND json_extract(config, '$.task_type') IS NULL
          ELSE 0 END
        ORDER BY created DESC, rowid DESC
    """
    result = []
    with closing(sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True, timeout=0.3)) as db:
        for row in db.execute(sql):
            if _model(row[-1]) != model:
                continue
            sample = Sample(*row[:-1])
            if (_valid(sample) and type(sample.seconds) in (int, float)
                    and math.isfinite(sample.seconds) and sample.seconds > 0):
                result.append(sample)
    return result


def _distance(a, b):
    # Prefer the same actual canvas and guidance branch. The order of equally
    # close samples stays most-recent-first.
    return (abs(math.log2(a.pixels / b.pixels)) * 2
            + abs(math.log2(a.steps / b.steps))
            + abs(math.log2((a.width / a.height) / (b.width / b.height))) * 0.2
            + ((a.cfg > 1) != (b.cfg > 1))
            + 0.5 * (a.sampler != b.sampler)
            + 0.25 * (a.scheduler != b.scheduler)
            + 0.25 * (a.tiling is not None and a.tiling != b.tiling)
            + 0.25 * (a.depth != b.depth)
            + 0.25 * (a.resident is not None and a.resident != b.resident))


def _select(target, history):
    exact = [s for s in history if s[:6] == target[:6] and s.depth == target.depth
             and (target.tiling is None or s.tiling == target.tiling)]
    if exact:
        same = [s for s in exact if target.resident is None or s.resident == target.resident]
        return 'history', (same or exact)[:8]
    if not history:
        return 'baseline', []
    # Recent measurements adapt to changing engine builds and device load.
    # First restrict to a neighborhood of the closest settings, then take
    # the five newest observations in it, keeping the gallery's time order.
    distances = [_distance(target, s) for s in history]
    limit = min(distances) + 0.75
    return 'scaled', [s for s, distance in zip(history, distances) if distance <= limit][:5]


def _duration(seconds):
    minutes, seconds = divmod(max(1, round(seconds)), 60)
    hours, minutes = divmod(minutes, 60)
    return (f'{hours} 小时 ' if hours else '') + (f'{minutes} 分 ' if minutes else '') + f'{seconds} 秒'


def _summarize(target, history, batch_count):
    method, samples = _select(target, history)
    values = [s.seconds * (target.work / s.work) for s in samples]
    if values:
        seconds = median(values)
    else:
        # Legacy local warm 512x512/20-step observation. No fabricated sample.
        seconds = 24.0 * target.work / (512 * 512 * 24)
    interval = None
    if len(values) >= 2:
        # Describe the middle 80% of samples, not a prediction guarantee.
        bounds = quantiles(values, n=10, method='inclusive')
        interval = [round(bounds[i] * batch_count, 1) for i in (0, -1)]
    warnings = []
    if method == 'baseline':
        warnings.append('没有可用的同模型记录，按 512×512、20 步、CFG 1 约 24 秒粗估。')
    if method == 'scaled':
        warnings.append('没有完全匹配的记录，按相近样本的像素数、采样次数和引导分支折算。'
                        '分块、调度器和位深仅影响选样，未单独估算其开销。')
    if 0 < len(values) < 3:
        warnings.append('可比样本少，单次负载或预热影响较大。')
    if samples and target.resident is not None and not any(s.resident == target.resident for s in samples):
        warnings.append('历史样本与当前权重常驻设置不同。')
    if history and target.pixels > max(s.pixels for s in history):
        warnings.append('超过此模型历史最大像素数，耗时可能明显低估，也可能内存不足。')
    if target.cfg > 1:
        warnings.append('CFG>1 会增加引导计算，耗时不会随 CFG 数值成倍增加。')
    if target.pixels >= 1024 * 1024 and target.tiling is False:
        warnings.append('当前关闭了 VAE 分块，8GB 显卡大图解码建议开启。')
    total = seconds * batch_count
    return {
        'method': method, 'sample_count': len(values),
        'per_image_seconds': round(seconds, 1), 'estimated_seconds': round(total, 1),
        'estimated_time': _duration(total), 'range_seconds': interval,
        'note': ('整批串行推理参考，不含排队、额外模型加载和保存。范围是参考样本的 P10–P90，'
                 '不足两条时留空。仅估时，不保证资源足够。'),
        'warnings': warnings,
    }


def estimate_generation_time(root, width, height, steps, *, cfg=1.0, batch_count=1,
                             model='current', sampler='euler', scheduler='default',
                             vae_tiling=None, output_bit_depth=8):
    """Estimate from the local gallery even when the application is stopped."""
    if model not in ('current', 'Q4_K', 'Q6_K'):
        raise ValueError('model 应为 current、Q4_K 或 Q6_K')
    if type(batch_count) is not int or not 1 <= batch_count <= 8:
        raise ValueError('batch_count 应为 1–8')
    requested = Sample(width, height, steps, cfg, sampler, scheduler, vae_tiling,
                       output_bit_depth, None, 0)
    if not _valid(requested):
        raise ValueError('检查宽高 256–4096、步数 1–100、CFG 1–20、采样器、调度器、分块和位深 8/16')
    data = Path(root) / 'data'
    try:
        settings = json.loads((data / 'settings.json').read_text(encoding='utf-8-sig'))
    except (OSError, ValueError):
        settings = None
    if not isinstance(settings, dict):
        settings = {}
    if model == 'current':
        model = _model(settings.get('diffusion_model'))
    # Generation.align_to_eight floors to 8, then the native engine ceils to 32.
    def align(value):
        return ((value // 8 * 8 + 31) // 32) * 32

    actual = requested._replace(width=align(width), height=align(height),
                                resident=settings.get('resident_weights'))
    unavailable = False
    try:
        history = _history(data / 'studio.sqlite3', model) if model else []
    except (OSError, sqlite3.Error):
        history = []
        unavailable = True
    result = _summarize(actual, history, batch_count)
    if not model:
        result['warnings'].append('未识别当前扩散模型。可显式指定 Q4_K 或 Q6_K 估时。')
    if unavailable:
        result['warnings'].append('普通图库暂不可读，本次未使用历史样本。')
    return {
        'model': model, 'width': width, 'height': height,
        'actual_width': actual.width, 'actual_height': actual.height,
        'steps': steps, 'cfg': cfg, 'batch_count': batch_count,
        'sampler': sampler, 'scheduler': scheduler, 'vae_tiling': vae_tiling,
        'output_bit_depth': output_bit_depth, **result,
    }


if __name__ == '__main__':
    import argparse

    parser = argparse.ArgumentParser(description='本机文生图估时，不启动工作台或提交任务')
    for name in ('width', 'height', 'steps'):
        parser.add_argument(name, type=int)
    parser.add_argument('--model', choices=('current', 'Q4_K', 'Q6_K'), default='current')
    parser.add_argument('--cfg', type=float, default=1.0)
    parser.add_argument('--batch-count', type=int, default=1)
    parser.add_argument('--sampler', default='euler')
    parser.add_argument('--scheduler', default='default')
    parser.add_argument('--vae-tiling', action=argparse.BooleanOptionalAction)
    parser.add_argument('--output-bit-depth', type=int, default=8)
    try:
        reference = estimate_generation_time(Path(__file__).resolve().parents[1], **vars(parser.parse_args()))
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(reference, ensure_ascii=False, indent=2))
