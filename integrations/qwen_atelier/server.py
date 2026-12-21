"""Optional stdio MCP tools for a local Qwen Atelier checkout."""
from datetime import datetime, timedelta
from functools import lru_cache
import http.client
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
from typing import Annotated, Literal
from urllib.parse import urlencode

import httpx
from mcp.server.fastmcp import FastMCP
from pydantic import Field


PORT = int(os.environ.get("QWEN_ATELIER_PORT", "17860"))
if not 1 <= PORT <= 65535:
    raise ValueError("QWEN_ATELIER_PORT 超出端口范围")
BASE = f"http://127.0.0.1:{PORT}"
STUDIO_ROOT = Path(__file__).resolve().parents[2]
Category = Literal["A", "B", "C", "D"]
CATEGORY_RULE = (
    "生图前由调用工具的 AI 按本次预期画面的整体语义判断大标签 category。"
    "A 正常（日常、风景、普通角色插画），B 轻度（刻意突出性感或露出），"
    "C 性相关（明确性内容），D 极端（血腥、重度伤害等）。"
    "普通长裙女仆、猫耳或猫娘可归 A，不能仅凭服装、角色名或被否定的词判为 B。"
    "分类仅用于整理图库，不能代替内容确认。"
)
TAGS_RULE = "可选图库小标签，名称从 generation_labels 查询。省略时按提示词提取，空列表表示不添加。小标签不改变大类。"
mcp = FastMCP("qwen_atelier", instructions=(
    CATEGORY_RULE + TAGS_RULE + "\n" +
    f"本地 Qwen Atelier 文生图、扩图和制卡，服务地址 {BASE}。"
    "请在项目根目录运行启动网页.cmd，生成的原图保存在 outputs 目录。\n"
    "提交前先用 check_performance 核对显存、电源、运行中任务和排队数，避免同时运行其他高显存任务。"
    "Qwen Image 2.1 常规版有 Q4_K 和 Q6_K。以实际组件为准，目录名不能判断量化版本。"
    "常驻权重可在系统内存，扩散仍用 GPU，VAE 的计算设备看组件状态。"
    "单图工具默认 512×512、20 步、VAE 分块关，"
    "网页卡片尺寸有快速预览 832×1280、无边框 1024×1536、幻彩收藏 1248×1920。网页初始值为幻彩收藏 1248×1920、30 步、分块开。连续生图有自己的默认值。\n"
    "幻彩卡片入口 card_options。用户选定原图后用 create_card，默认只导出文件，不自动入册。需要新图时可指定 card_size。\n"
    "建议 Euler、默认调度。CFG=1 时负向词不参与推理，正向写清主体、位置、动作、取景和光线。"
    "内容遗漏时先检查构图描述，再固定种子试 CFG 2，必要时对照 4。加步不能保证修正构图。"
    "尺寸优先取 32 的倍数，大图显式开启 vae_tiling。"
    "RTX 4060 Laptop 8GB，Q4_K、CFG 1 单张参考：512²/20 步约 19 秒，1920×1088/28 步约 280 秒，"
    "2560×1440/30 步曾用约 630 秒。只问耗时时直接调 estimate_generation_time，"
    "无需提交任务。单图提交也返回 time_reference。排队、额外加载与保存另计，运行中优先看实时进度。\n"
    "普通生图工具仅收文本。参考图编辑请用工作台网页（单张，上限 25 MiB）。"
    "保留现有构图并提高像素可用网页的 RealESRGAN anime 6B 四倍放大。"
    "扩图是向外延伸画布，需当前模型组合通过验证。上述网页功能不属于 generate_image 的参数。\n"
    "串行提交，避免重复任务。用 job_status 跟踪同一任务号，建议间隔至少 3 秒。"
    "完成后用 image_info 核对原图链接、实际像素、生成时刻和耗时。原始 PNG 内含提示词和本机路径，外发前注意隐私。不需要生图时可用 release_model 释放整套模型或单个组件权重，回收内存与显存（下次生成自动重新加载，首张会慢一些）。"
    "默认普通题材。仅当本轮明确请求成人题材时选 adult_requested，意图不清先询问。"
))

# 两个文生图入口共用字段说明。默认值留在各自签名中，不改变任务参数或校验。
NegativePrompt = Annotated[str, Field(description=(
    "反向（负向）提示词，最多 4000 字符。CFG=1 时不生效，可留空。CFG>1 时参与引导，"
    "只写要抑制的特征，不能保证删除正向词指定的主体。"
))]
ImageWidth = Annotated[int, Field(description=(
    "宽度，256–4096 像素。优先取 32 的倍数。竖屏 1080×1920 实出 1088×1920，严格 1080p 需左右各裁 4 像素。"
))]
ImageHeight = Annotated[int, Field(description=(
    "高度，256–4096 像素。宽高先向下对齐 8，再向上对齐 32。横屏 1920×1080 实出 1920×1088，严格 1080p 需上下各裁 4 像素。"
))]
ImageSteps = Annotated[int, Field(description=(
    "采样步数，1–100。试构图可用 20，日常 26–30，精细对照可试 40。加步会增加耗时，常规权重改成 8 步不会变成 Turbo。"
))]
ImageCFG = Annotated[float, Field(description=(
    "文本引导强度，1–20。1 仍使用正向词。本机大于 1 即使负向词留空也会多算一个分支。"
    "建议从 1 或 2 起试，4 可用作对照。过高可能让亮部过曝或暗部丢失细节。"
))]
ImageBatch = Annotated[int, Field(description=(
    "每个任务 1–8 张，工作台逐张生成，种子依次加 1。仅在明确需要时增加，单变量对照请分开提交单张。"
))]
ImageSampler = Annotated[Literal["euler", "euler_a", "heun", "dpm++2m"], Field(
    description="采样器。建议先用 euler，也可同种子试 dpm++2m。heun 20 步通常需 39 次去噪评估，耗时可能更长。"
)]
ImageScheduler = Annotated[Literal["default", "simple", "discrete", "karras"], Field(
    description="调度器。default 由本机 Qwen Image 2.1 引擎选择随分辨率调整的 Flux 调度，模型仍是 Qwen。"
)]
ImageDepth = Annotated[Literal[8, 16], Field(description=(
    "PNG 每通道位深。8 位适合日常，16 位适合后期调色，需引擎支持。位深与透明度无关，确认透明效果应检查原图的 Alpha 通道。"
))]
VAETiling = Annotated[bool, Field(description=(
    "VAE 分块解码，降低解码显存需求，可能增加耗时。8GB 显卡生成大图建议显式设为 true。"
))]

ModelComponent = Annotated[Literal["all", "diffusion_model", "text_encoder", "vae", "vision"], Field(
    description="all 卸载整套模型（退出推理进程）；也可只释放 diffusion_model、text_encoder、vae、vision 中的一个组件。"
)]

# 每个返回里都带上这个标记，让调用方（MCP 客户端）知道这是本地 GPU 生成。
LOCAL_GENERATION = {
    "mode": "local",
    "accelerator": "local-gpu",
    "service": "Qwen Atelier",
    "endpoint": f"127.0.0.1:{PORT}",
    "note": "本地生成：占用本机 GPU 显存，耗时随分辨率/步数/批量增长；与其它本地任务互斥。",
}

# 幻彩卡片与网页共用 CardArt 和 CardDesign，不启动模型。
CARD_WEB = STUDIO_ROOT / "web"
CARD_SIZES = {"preview": (832, 1280), "borderless": (1024, 1536), "collection": (1248, 1920)}
CardSize = Annotated[Literal["preview", "borderless", "collection"] | None, Field(
    description="幻彩卡片原图尺寸。preview 快速预览 832×1280，borderless 无边框 1024×1536，"
                "collection 幻彩收藏 1248×1920。指定后覆盖宽高并开启 VAE 分块。只出原图，制卡用 create_card。"
)]


def _card_renderer(action, **payload):
    node = shutil.which("node")
    if not node:
        raise RuntimeError("制卡需要 Node.js，请确认 node 在 PATH 中")
    try:
        result = subprocess.run(
            [node, str(Path(__file__).with_name("card_renderer.cjs"))],
            input=json.dumps(dict(action=action, web=str(CARD_WEB), **payload)).encode("utf-8"),
            capture_output=True, timeout=32, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RuntimeError("本地制卡渲染器无法启动或超时，请检查 Node.js、Playwright 和浏览器") from exc
    if result.returncode:
        raise RuntimeError("制卡渲染失败：" + result.stderr.decode("utf-8", "replace")[:360].strip())
    return json.loads(result.stdout)


@mcp.tool()
def card_options() -> dict:
    """幻彩卡片入口。只读查询制卡套装、卡框、卡背图案、配色、光效、卡片尺寸与制作示例。已有图库原图直接用 create_card，无需重新生图。"""
    return {"studio": BASE + "/#cards", "card_size": CARD_SIZES, "face_size": [1024, 1536],
            "usage": "用户指定图库原图后，传 image_id 给 create_card。需新图可用 generate_image 的 card_size。"
                     "默认仅导出文件，用户明确要求入册时才设 save_to_album=true。",
            "example": {"image_id": "替换成图库图片的32位ID", "title": "星海", "preset": "海上星河",
                        "effect": "星云漫游", "save_to_album": False},
            **_card_renderer("options")}


def _style(catalog, preset, choices, intensity):
    style = dict(frame="lace", pattern="butterfly", palette="auto", effect="rainbow", intensity=100)
    if preset:
        selected = next((p for p in catalog["presets"] if p["name"] == preset), None)
        if not selected:
            raise ValueError("未知套装，请在 card_options 中选择 preset 中文名")
        style.update({k: selected[k] for k in style})
    for field, value in choices.items():
        if value is None:
            continue
        key = next((k for k, name in catalog[field].items() if value in (k, name)), None)
        if key is None:
            raise ValueError(f"未知 {field}，请从 card_options 选择名称或键名")
        style[field] = key
    if intensity is not None:
        style["intensity"] = intensity
    return style


def _card_request(client, endpoint, **kwargs):
    try:
        response = client.request("POST" if kwargs else "GET", endpoint, **kwargs)
    except httpx.HTTPError as exc:
        hint = ("写入结果未知，先核对卡册或导出目录，请勿重复提交" if endpoint in ("cards", "cards/export")
                else "请检查工作台是否已启动")
        raise RuntimeError(f"工作台访问失败。{hint}") from exc
    if not response.is_success:
        try:
            detail = response.json().get("detail")
        except (ValueError, AttributeError):
            detail = "请检查工作台服务"
        raise ValueError(f"工作台 {response.status_code} 请求失败，{detail}")
    return response


def _export_card(client, layout, item, save_to_album):
    scratch = STUDIO_ROOT / ".tmp"
    scratch.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="atelier-card-", dir=scratch) as folder:
        temp = Path(folder)
        image = "images/" + layout["image_id"]
        route = "/preview" if item.get("bit_depth") == 16 else "/file"
        (temp / "source").write_bytes(_card_request(client, image + route).content)
        _card_renderer("render", dir=folder, layout=layout)
        with (temp / "front").open("rb") as front, (temp / "back").open("rb") as back:
            saved = _card_request(client, "cards/export", data={"layout": json.dumps(layout)},
                                  files={"front": ("front.png", front, "image/png"),
                                         "back": ("back.png", back, "image/png")}).json()
        dest = Path(saved["path"]).resolve(strict=True)
        if dest.parent != STUDIO_ROOT.resolve() / "幻彩卡片" or dest.name != saved["folder"]:
            raise RuntimeError("服务器返回的导出位置不在当前工作台的幻彩卡片目录内。已停止追加文件，请核对导出目录。")
        result = dict(path=str(dest), files={name: str(dest / name) for name in [*saved["files"], "参数.json"]},
                      layout=layout, album_id=None, status="exported")
        try:
            for key, name in [("both", "双面预览.png"), ("html", "互动卡片.html")]:
                target = dest / name
                with target.open("xb") as out, (temp / key).open("rb") as source:
                    shutil.copyfileobj(source, out)
                result["files"][name] = str(target)
        except OSError as exc:
            return {**result, "status": "partial", "warning": f"正背面和参数已导出，追加 {name} 失败，未入册。{exc}"}
    if save_to_album:
        try:
            result["album_id"] = _card_request(client, "cards", json=layout).json()["id"]
            result["status"] = "exported_and_saved"
        except (ValueError, RuntimeError, KeyError) as exc:
            return {**result, "status": "partial", "warning": f"导出已完成，入册未确认，请先查看卡册。{exc}"}
    return result


@mcp.tool()
def create_card(
    image_id: Annotated[str, Field(pattern=r"^[a-f0-9]{32}$", description="用户选定的图库原图 ID，从 image_history 或 job_status 获取。")],
    title: Annotated[str, Field(max_length=16, description="卡名，默认仅在卡背显示。")] = "",
    caption: Annotated[str, Field(max_length=80, description="卡背寄语，最多 6 行。")] = "",
    preset: Annotated[str | None, Field(description="card_options 中的套装中文名，可按需覆盖单项。")] = None,
    frame: Annotated[str | None, Field(description="卡框。无边框用 plain，月光蕾丝用 lace。")] = None,
    pattern: Annotated[str | None, Field(description="卡背图案，如月光蝶、月下猫影。")] = None,
    palette: Annotated[str | None, Field(description="配色，auto 跟随卡框。")] = None,
    effect: Annotated[str | None, Field(description="互动 HTML 的光效，如星云漫游、猫猫探头。")] = None,
    intensity: Annotated[int | None, Field(ge=0, le=150, description="光效强度，省略时沿用套装或 100。")] = None,
    foil: bool = True, show_front_title: bool = False,
    fit: Annotated[Literal["cover", "contain"], Field(description="cover 铺满，contain 保留完整构图。")] = "cover",
    zoom: Annotated[float, Field(ge=1, le=3)] = 1,
    x: Annotated[int, Field(ge=0, le=100)] = 50,
    y: Annotated[int, Field(ge=0, le=100)] = 50,
    save_to_album: Annotated[bool, Field(strict=True, description="只有用户明确要求加入卡册时才设为 true。默认不入册。")] = False,
) -> dict:
    """幻彩卡片制作工具。用用户指定的图库原图制作卡片，导出卡面和卡背 PNG、双面预览、可拖动翻面的离线互动 HTML 和参数.json。制卡无需生图或操作网页。默认不加入卡册，不修改原图或已有卡片。

    样式用 card_options 查，支持中文名或英文键。套装优先于默认样式，单项优先于套装。省略套装和卡框时，2:3 原图无边框，其余用月光蕾丝。光效在互动 HTML 中显示。参数.json 含本地生图信息，勿随成品外发。"""
    if not re.fullmatch("[a-f0-9]{32}", image_id) or type(save_to_album) is not bool:
        raise ValueError("需提供图库图片 ID 和布尔值 save_to_album")
    style = _style(_card_renderer("options"), preset, dict(frame=frame, pattern=pattern,
                   palette=palette, effect=effect), intensity)
    with httpx.Client(base_url=BASE + "/api/", trust_env=False, timeout=8) as client:
        session = _card_request(client, "session").json()
        if session.get("app") != "Qwen Atelier":
            raise RuntimeError("当前端口未返回预期的 Qwen Atelier 服务")
        client.headers["X-Studio-Token"] = session["token"]
        item = _card_request(client, "images/" + image_id).json()
        if item.get("id") != image_id or item.get("deleted") or item.get("tag") == "blocked":
            raise ValueError("请在可见图库中重新选图")
        if not preset and frame is None and item["width"] * 3 == item["height"] * 2:
            style["frame"] = "plain"
        layout = dict(image_id=image_id, image_sha256=item["sha256"], title=title, caption=caption,
                      foil=foil, show_front_title=show_front_title, fit=fit, zoom=zoom, x=x, y=y, **style)
        # Validate style, visibility and the source hash before starting the renderer.
        layout = _card_request(client, "cards/restore", json=layout).json()
        return _export_card(client, layout, item, save_to_album)



@lru_cache(maxsize=1)
def _estimator():
    # Load only the dependency-free estimator. Never import the web app or engine.
    path = STUDIO_ROOT / "app" / "generation_time.py"
    spec = importlib.util.spec_from_file_location("qwen_generation_time", path)
    if spec is None or spec.loader is None:
        raise RuntimeError("找不到 Qwen Atelier 估时模块")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.estimate_generation_time


@mcp.tool()
def estimate_generation_time(
    width: ImageWidth, height: ImageHeight, steps: ImageSteps,
    cfg: ImageCFG = 1.0, batch_count: ImageBatch = 1,
    model: Annotated[Literal["current", "Q4_K", "Q6_K"], Field(
        description="默认按工作台设置中的模型查询。指定量化版本只用于估时，不会切换模型。"
    )] = "current",
    sampler: ImageSampler = "euler", scheduler: ImageScheduler = "default",
    vae_tiling: Annotated[bool | None, Field(
        description="不填时不限 VAE 分块开关。指定时优先找相同设置，预估大图建议按实际计划填写。"
    )] = None,
    output_bit_depth: ImageDepth = 8,
) -> dict:
    """只读查询 Qwen 文生图耗时。给出分辨率 width、height 和采样步数 steps，即可估算单张和整批需要多久。无需提示词或启动工作台，不加载模型、不占 GPU、不提交任务。

    可指定 CFG、模型、采样器、分块和批量。返回实际对齐尺寸、单张 per_image_seconds、整批 estimated_seconds、可读时间、参考区间和样本数。history 为同参数历史中位数，scaled 为相近记录折算，baseline 为无样本粗估。时间不含排队、额外加载或保存。"""
    return _estimator()(STUDIO_ROOT, width, height, steps, cfg=cfg, batch_count=batch_count,
                        model=model, sampler=sampler, scheduler=scheduler,
                        vae_tiling=vae_tiling, output_bit_depth=output_bit_depth)


def api(path, body=None, token=None):
    conn = http.client.HTTPConnection("127.0.0.1", PORT, timeout=15)
    headers = {"Accept": "application/json"}
    if body is not None:
        headers.update({"Content-Type": "application/json", "X-Studio-Token": token})
    try:
        conn.request("GET" if body is None else "POST", "/api/" + path,
                     body=None if body is None else json.dumps(body).encode(), headers=headers)
        response = conn.getresponse()
        payload = json.loads(response.read())
        if response.status >= 400:
            raise ValueError(f"Studio HTTP {response.status}: {payload.get('detail')}")
        return payload
    except (OSError, http.client.HTTPException, json.JSONDecodeError) as exc:
        hint = ("提交结果未知，请用 job_status 查看最近任务，勿自动重发。"
                if body is not None else
                "请检查 Qwen Atelier 是否已启动（启动网页.cmd）。")
        raise RuntimeError(f"本机 Studio 无法正常响应。{hint}") from exc
    finally:
        conn.close()


def local_time(value):
    if isinstance(value, (float, int)):
        return datetime.fromtimestamp(value).astimezone().isoformat(timespec="seconds")
    return None


@mcp.tool()
def check_performance() -> dict:
    """本地 GPU 生图前检查显存、系统内存、电源和模型。用 models 的 active_name、loaded、residency 核对 Q4_K/Q6_K 与权重位置，device 表示计算设备。检查 engine.active_job 和 queue_length，后者只计等待任务。can_submit 只表示通过基本检查，不能保证大图显存充足。"""
    status = api("status")
    engine, models = status["engine"], status["models"]
    blockers = list(models["blockers"])
    if engine["power"]["blocked"]:
        blockers.append("电源保护已触发")
    if engine["draining"] or engine["engine_lost"] or engine["state"] == "loading":
        blockers.append("引擎尚未就绪，请检查引擎状态")
    if engine["queued"] >= 8:
        blockers.append("队列已满")
    gpu = status["gpu"] or {}
    free = gpu.get("free")
    total = gpu.get("total")
    return {"generation": LOCAL_GENERATION, "can_submit": not blockers, "blockers": blockers,
            "queue_length": engine.get("queued"),
            "vram_headroom_gb": round(free / 1024**3, 2) if isinstance(free, int) else None,
            "vram_total_gb": round(total / 1024**3, 2) if isinstance(total, int) else None,
            "vram_note": ("显存余量低于 1.5 GB，建议先关闭其他占用显存的任务。"
                          if isinstance(free, int) and free < 1.5 * 1024**3 else ""),
            "gpu": gpu, "memory": status["memory"], "engine": engine, "models": models["components"]}


@mcp.tool()
def release_model(component: ModelComponent = "all") -> dict:
    """卸载本地模型并释放内存与显存。默认整组卸载：推理进程退出、系统内存和显存回收，下次生成时按需自动重新加载（首张会慢一些）。也可只释放某个组件（diffusion_model / text_encoder / vae / vision），其余组件保持原状。正在生成或有任务排队时会拒绝，请先用 job_status 确认队列空闲。返回卸载结果与当前 GPU 占用。"""
    status = api("status")
    engine = status["engine"]
    if engine.get("active_job") or engine.get("queued"):
        raise ValueError("正在生成或有任务排队，等任务结束或取消后再释放模型。")
    token = api("session")["token"]
    if component == "all":
        result = api("models/unload", {}, token)
    else:
        result = api("models/components/" + component + "/release", {}, token)
    current = api("status")
    gpu = current.get("gpu") or {}
    return {"component": component, **result,
            "engine": {"state": current["engine"]["state"], "active_job": current["engine"].get("active_job")},
            "gpu": {key: gpu.get(key) for key in ("used", "total", "free")}}



def job_summary(job):
    summary = {key: job.get(key) for key in ("id", "status", "stage", "step", "total_steps",
               "progress", "time_estimate", "image_ids", "error")}
    summary.update({key + "_at": local_time(job.get(key)) for key in ("created", "started", "finished")})
    start, end = job.get("started"), job.get("finished")
    summary["job_seconds"] = round(end - start, 3) if start is not None and end is not None else None
    summary["images"] = [{"id": i, "url": f"{BASE}/api/images/{i}/file"} for i in job.get("image_ids", [])]
    config = job.get("config") or {}
    summary.update({key: config[key] for key in ("category", "tags", "category_source") if key in config})
    if summary["images"]:
        summary["card_tool"] = {"name": "create_card", "note": "用户指定制卡时，将选定图片的 id 作为 image_id。"}
    summary["generation"] = LOCAL_GENERATION
    return summary


@mcp.tool()
def generation_labels() -> dict:
    """查询生图前可选的大标签及小标签词表。只读，不推理。调用的 AI 自行决定大类，普通猫耳女仆可选 A。"""
    return api("generation/labels")


def _prepare_labels(categories, tag_lists, count):
    values = categories if isinstance(categories, list) else [categories] * count
    if len(values) != count or any(v not in ("A", "B", "C", "D") for v in values):
        raise ValueError("请为每条提示词判断大标签 category，取值为 A、B、C、D")
    if tag_lists is not None and not isinstance(tag_lists, list):
        raise ValueError("tags 应为小标签列表")
    groups = tag_lists if tag_lists and isinstance(tag_lists[0], list) else [tag_lists] * count
    if len(groups) != count:
        raise ValueError("逐条小标签列表须与 prompts 数量一致")
    options = generation_labels()  # An old backend would silently ignore the new fields.
    valid = {name for dim in options["dimensions"] for name in dim["tags"]}
    result = []
    for category, names in zip(values, groups):
        item = {"category": category, "category_source": "ai"}
        if names is not None:
            if (not isinstance(names, list) or len(names) > 64
                    or any(not isinstance(n, str) or n.strip() not in valid for n in names)):
                raise ValueError("请选择 generation_labels 中的小标签，每条最多 64 个")
            item["tags"] = list(dict.fromkeys(n.strip() for n in names))
        result.append(item)
    return result


@mcp.tool()
def generate_image(
    prompt: Annotated[str, Field(description=(
        "正向提示词，最多 12000 字符。直接写主体、数量、相对位置、动作、取景、光线与材质。"
        "全身图写清头顶与鞋底留白，画内文字用引号并指定位置。透明贴纸可要求 RGBA 和完全透明背景。"
        "词权重用半角 (红伞:1.3)，冒号后不加空格。(词) 解析为 1.1，[词] 约 0.91，视觉增益未验证。"
    ))],
    content_confirmed: Annotated[bool, Field(description="确认本次请求符合 Studio 内容约定。")],
    category: Annotated[Category, Field(description=CATEGORY_RULE)],
    tags: Annotated[list[str] | None, Field(description=TAGS_RULE)] = None,
    content_intent: Annotated[Literal["general", "adult_requested", "unclear"], Field(
        description="默认 general。仅本轮明确要求成人题材才选 adult_requested。unclear 会拒绝提交，需先询问。"
    )] = "general",
    negative_prompt: NegativePrompt = "", width: ImageWidth = 512, height: ImageHeight = 512,
    steps: ImageSteps = 20,
    seed: Annotated[int, Field(description=(
        "-1 表示随机。复现或对照时固定种子、模型和尺寸，每次只改一个变量。换分辨率仍可能改变构图。"
    ))] = -1,
    cfg: ImageCFG = 1.0, batch_count: ImageBatch = 1,
    sampler: ImageSampler = "euler", scheduler: ImageScheduler = "default",
    output_bit_depth: ImageDepth = 8, vae_tiling: VAETiling = False,
    card_size: CardSize = None,
) -> dict:
    """本机 GPU 文生图。幻彩卡片可选 card_size，生成后用 create_card 制卡。调用 AI 须在提交前判断并填写大标签 category，可传小标签 tags。普通女仆插画归 A。提交一个 Qwen Image 2.1 任务到 Qwen Atelier，输出到项目的 outputs 目录。自动调用 check_performance，返回 performance_at_submit.time_reference 耗时参考。只问时间请用 estimate_generation_time。使用当前工作台模型，不能从此入口切换 Q4_K/Q6_K 或传参考图。

    默认 512×512、20 步、CFG=1、Euler、默认调度、VAE 分块关。CFG=1 时负向提示词无效。需要反向提示词时，可固定种子从 CFG 2 试起。提示词权重支持半角 (红伞:1.3)，数值不等于画面增强比例。试构图可用 768×768/20 步，日常可用 1024×1024/26–30 步。优先取 32 的倍数。1080p 横图建议 1920×1088/28 步、vae_tiling=true，上下各裁 4 像素才是 1920×1080。工具不自动裁剪。

    普通题材默认 general，不主动成人化。仅本次明确要求成人题材才选 adult_requested，历史偏好不算授权。意图不清先询问。确认符合 Studio 内容约定后提交。串行等待，提交结果不明时先查 job_status，避免重发。完成后用 image_info 核对实际尺寸、生成时刻、耗时并展示或链接原图。PNG 含提示词和本机路径，注意分享隐私。"""
    if card_size is not None:
        width, height = CARD_SIZES[card_size]
        vae_tiling = True
    if content_intent == "unclear":
        raise ValueError("尚不清楚本次是否需要成人题材，请先询问用户")
    if not content_confirmed or not prompt.strip():
        raise ValueError("需要明确的画面描述，并符合 Studio 内容约定")
    if category not in ("A", "B", "C", "D"):
        raise ValueError("请先判断大标签 category，取值为 A、B、C、D")
    labels = _prepare_labels(category, tags, 1)[0]
    status = check_performance()
    if not status["can_submit"]:
        raise ValueError("；".join(status["blockers"]))
    # Estimate before submission. A missing optional module must not hide a
    # successful job or cause an uncertain submission to be retried.
    try:
        reference = estimate_generation_time(
            width, height, steps, cfg=cfg, batch_count=batch_count, sampler=sampler,
            scheduler=scheduler, vae_tiling=vae_tiling, output_bit_depth=output_bit_depth)
    except Exception:
        reference = {"method": "unavailable", "estimated_seconds": None, "sample_count": 0,
                     "note": "估时暂不可用，按任务号查看实时进度。"}
    session = api("session")
    if session.get("app") != "Qwen Atelier":
        raise RuntimeError(f"{PORT} 端口未返回预期的 Qwen Atelier 服务")
    job = api("jobs", {**labels, "prompt": prompt, "negative_prompt": negative_prompt, "width": width,
              "height": height, "steps": steps, "seed": seed, "cfg": cfg, "batch_count": batch_count,
              "sampler": sampler, "scheduler": scheduler, "output_bit_depth": output_bit_depth,
              "vae_tiling": vae_tiling, "content_confirmed": content_confirmed}, session["token"])
    summary = job_summary(job)
    queue_len = status.get("queue_length")
    waiting = (queue_len or 0) + int(bool(status.get("engine", {}).get("active_job")))
    wait_hint = f"提交前有 {waiting} 个任务在执行或等待，排队时间另计。" if waiting else ""
    summary["performance_at_submit"] = {
        "queue_length": queue_len,
        "wait_hint": wait_hint,
        "estimated_seconds": reference["estimated_seconds"],
        "estimate_note": reference["note"],
        "time_reference": reference,
        "note": "本地生成任务已入队；请串行等待（job_status 间隔 ≥3 秒），不要并发补提交，完成前不要重复发同一张图。",
    }
    return summary


# ---------------------------------------------------------------------------
# 持续生图（后台循环）
# ---------------------------------------------------------------------------
_LOOP_LOCK = threading.Lock()
_LOOP = {
    "thread": None,
    "stop_event": None,
    "prompts": [],
    "cursor": 0,
    "submitted": 0,
    "failed": 0,
    "active_job": None,
    "started_at": None,
    "waiting_until": None,
    "run_started_at": None,
    "stopped_at": None,
    "last_error": None,
    "config": {},
}


def _parse_when(value):
    """解析时间参数：ISO 日期时间，或 HH:MM / HH:MM:SS（今天最近一次，已过则取明天）。返回本地 naive datetime。"""
    if value is None or not str(value).strip():
        return None
    text = str(value).strip()
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        parsed = None
    if parsed is not None:
        if parsed.tzinfo is not None:
            parsed = parsed.astimezone().replace(tzinfo=None)
        return parsed
    for fmt in ("%H:%M:%S", "%H:%M"):
        try:
            clock = datetime.strptime(text, fmt).time()
        except ValueError:
            continue
        now = datetime.now()
        candidate = datetime.combine(now.date(), clock)
        if candidate <= now:
            candidate = datetime.combine(now.date() + timedelta(days=1), clock)
        return candidate
    raise ValueError(f"无法解析时间：「{value}」。支持 ISO（2026-12-12 09:00）或 HH:MM。")


def _loop_status() -> dict:
    with _LOOP_LOCK:
        thread = _LOOP["thread"]
        return {
            "running": bool(thread and thread.is_alive()),
            "submitted": _LOOP["submitted"],
            "failed": _LOOP["failed"],
            "cursor": _LOOP["cursor"],
            "active_job": _LOOP["active_job"],
            "prompts": list(_LOOP["prompts"]),
            "config": dict(_LOOP["config"]),
            "started_at": _LOOP["started_at"],
            "waiting_until": _LOOP.get("waiting_until"),
            "run_started_at": _LOOP.get("run_started_at"),
            "stopped_at": _LOOP["stopped_at"],
            "last_error": _LOOP["last_error"],
            "generation": LOCAL_GENERATION,
        }


def _loop_worker(prompts, count, config, content_confirmed):
    """后台线程：支持定时开始 / 定时结束 / 限时运行，在服务端队列里保持最多 max_queue 个任务，轮流使用 prompts 生成。"""
    stop_event = _LOOP["stop_event"]
    interval = max(1.0, float(config.get("interval_seconds") or 3.0))
    max_queue = max(1, int(config.get("max_queue") or 2))
    start_dt = _parse_when(config.get("start_at"))
    stop_dt = _parse_when(config.get("stop_at"))
    duration = max(0.0, float(config.get("duration_minutes") or 0.0)) * 60.0
    if stop_dt is not None and start_dt is not None and stop_dt <= start_dt:
        stop_dt += timedelta(days=1)
    if start_dt is not None:
        wait_seconds = (start_dt - datetime.now()).total_seconds()
        if wait_seconds > 0:
            with _LOOP_LOCK:
                _LOOP["waiting_until"] = start_dt.isoformat(timespec="seconds")
            if stop_event.wait(wait_seconds):
                with _LOOP_LOCK:
                    _LOOP["stopped_at"] = datetime.now().astimezone().isoformat(timespec="seconds")
                return
    with _LOOP_LOCK:
        _LOOP["waiting_until"] = None
        _LOOP["run_started_at"] = datetime.now().astimezone().isoformat(timespec="seconds")
    run_started = datetime.now()
    while not stop_event.is_set():
        now = datetime.now()
        if stop_dt is not None and now >= stop_dt:
            break
        if duration > 0 and (now - run_started).total_seconds() >= duration:
            break
        with _LOOP_LOCK:
            if count and _LOOP["submitted"] >= count:
                break
        try:
            status = check_performance()
            queue_len = status.get("queue_length")
            queue_len = int(queue_len) if isinstance(queue_len, int) else 0
        except Exception as exc:
            with _LOOP_LOCK:
                _LOOP["last_error"] = f"检查队列失败: {exc}"
            if stop_event.wait(interval * 2):
                break
            continue
        if queue_len >= max_queue:
            if stop_event.wait(interval):
                break
            continue
        with _LOOP_LOCK:
            index = _LOOP["cursor"] % len(prompts)
            prompt = prompts[index]
            _LOOP["cursor"] += 1
        try:
            session = api("session")
            job = api("jobs", {
                **config["labels"][index],
                "prompt": prompt,
                "negative_prompt": config.get("negative_prompt", ""),
                "width": config["width"],
                "height": config["height"],
                "steps": config["steps"],
                "seed": -1,
                "cfg": config.get("cfg", 1.0),
                "batch_count": config.get("batch_count", 1),
                "sampler": config.get("sampler", "euler"),
                "scheduler": config.get("scheduler", "default"),
                "output_bit_depth": config.get("output_bit_depth", 8),
                "vae_tiling": config.get("vae_tiling", True),
                "content_confirmed": content_confirmed,
            }, session["token"])
            with _LOOP_LOCK:
                _LOOP["submitted"] += 1
                _LOOP["active_job"] = job.get("id")
        except Exception as exc:
            with _LOOP_LOCK:
                _LOOP["failed"] += 1
                _LOOP["last_error"] = str(exc)
        if stop_event.wait(interval):
            break
    with _LOOP_LOCK:
        _LOOP["stopped_at"] = datetime.now().astimezone().isoformat(timespec="seconds")


@mcp.tool()
def generate_loop(
    action: Annotated[Literal["start", "stop", "status"], Field(
        description="status 查循环状态，start 开始提交，stop 停止追加并等线程收尾最多 10 秒。"
    )] = "status",
    prompts: Annotated[list[str] | None, Field(
        description="start 时需要非空正向词列表。逐任务轮换，分别写清主体、位置、动作、取景与光线。"
    )] = None,
    category: Annotated[Category | list[Category] | None, Field(
        description="start 必填。相同大类传一个字母，不同大类按 prompts 顺序传等长列表。" + CATEGORY_RULE
    )] = None,
    tags: Annotated[list[str] | list[list[str]] | None, Field(
        description="共用一组小标签或按 prompts 顺序逐条传入二维列表。" + TAGS_RULE
    )] = None,
    count: Annotated[int, Field(
        description="成功提交的任务数上限，0 表示不按数量停止。若 count=3、batch_count=2，计划共 6 张。"
    )] = 0,
    negative_prompt: NegativePrompt = "", width: ImageWidth = 1080, height: ImageHeight = 1920,
    steps: ImageSteps = 20, cfg: ImageCFG = 1.0, batch_count: ImageBatch = 1,
    sampler: ImageSampler = "euler", scheduler: ImageScheduler = "default",
    output_bit_depth: ImageDepth = 8, vae_tiling: VAETiling = True,
    content_confirmed: Annotated[bool, Field(description="start 时需确认本次请求符合 Studio 内容约定。")] = False,
    interval_seconds: Annotated[float, Field(description="队列检查间隔秒数，建议至少 3 秒。")] = 3.0,
    max_queue: Annotated[int, Field(description="等待队列达到这个数量时暂停追加，不含正在运行的任务。")] = 2,
    start_at: Annotated[str, Field(description="开始时间，ISO 日期时间或本地 HH:MM，留空立即开始。")] = "",
    stop_at: Annotated[str, Field(description="停止追加的时间，格式同 start_at。留空不设结束时刻。")] = "",
    duration_minutes: Annotated[float, Field(
        description="从定时等待结束、循环实际启动起算的分钟数，0 表示不限制时长。"
    )] = 0.0,
    card_size: CardSize = None,
) -> dict:
    """本机 GPU 持续生图。幻彩卡片可选 card_size，用户选定原图后另用 create_card 制卡。start 前由调用 AI 逐条判断大标签 category，可传小标签 tags。status 和 stop 不需要标签。默认 action=status。start 轮换 prompts，每次提交用随机种子。count 计成功提交的任务数，最终张数还取决于 batch_count 和任务是否完成。count=0 且未设结束时间或时长时持续提交，直到 stop。停止只阻止追加，已入队的任务仍可运行。

    默认请求 1080×1920，实际 1088×1920，20 步、Euler、默认调度、VAE 分块开。宽高优先取 32 的倍数。CFG=1 时负向提示词无效。需要引导可试 CFG 2 或 4，留意总耗时。固定种子对照请用 generate_image。用 job_status 查具体任务，image_info 查成图。

    start_at 和 stop_at 接受 ISO 日期时间或 HH:MM，已过的钟点取次日。两者均指定且结束不晚于开始时按跨天处理。默认每 3 秒检查，等待任务达到 max_queue（默认 2）就暂停追加。循环状态仅保存在当前 MCP 进程。"""
    if action == "stop":
        with _LOOP_LOCK:
            event = _LOOP["stop_event"]
            thread = _LOOP["thread"]
        if event is not None:
            event.set()
        if thread is not None and thread.is_alive() and thread is not threading.current_thread():
            thread.join(timeout=10)
        with _LOOP_LOCK:
            if thread is not None and not thread.is_alive():
                _LOOP["thread"] = None
        return _loop_status()
    if action == "status":
        return _loop_status()
    if card_size is not None:
        width, height = CARD_SIZES[card_size]
        vae_tiling = True
    if not prompts or any(not str(p).strip() for p in prompts):
        raise ValueError("start 需要非空提示词列表，每条提示词都须有内容")
    if not content_confirmed:
        raise ValueError("需要 content_confirmed=True，并确保内容符合 Studio 内容约定")
    if not 256 <= int(width) <= 4096 or not 256 <= int(height) <= 4096:
        raise ValueError("width/height 需在 256 至 4096 之间")
    try:
        _parse_when(start_at)
        _parse_when(stop_at)
    except ValueError as exc:
        raise ValueError(str(exc))
    if float(duration_minutes) < 0:
        raise ValueError("duration_minutes 不能为负数")
    with _LOOP_LOCK:
        existing = _LOOP["thread"]
        if existing is not None and existing.is_alive():
            raise ValueError("已有持续生图循环在跑，先 action=stop 再重新 start")
    labels = _prepare_labels(category, tags, len(prompts))
    status = check_performance()
    if not status["can_submit"]:
        raise ValueError("；".join(status["blockers"]))
    clean_prompts = [str(p).strip() for p in prompts if str(p).strip()]
    config = {"labels": labels, "negative_prompt": negative_prompt, "width": int(width), "height": int(height),
              "steps": int(steps), "cfg": float(cfg), "batch_count": int(batch_count),
              "sampler": sampler, "scheduler": scheduler, "output_bit_depth": output_bit_depth,
              "vae_tiling": bool(vae_tiling), "interval_seconds": float(interval_seconds),
              "max_queue": int(max_queue), "count": int(count),
              "start_at": str(start_at).strip(), "stop_at": str(stop_at).strip(),
              "duration_minutes": float(duration_minutes)}
    event = threading.Event()
    thread = threading.Thread(target=_loop_worker,
                              args=(clean_prompts, int(count), config, bool(content_confirmed)),
                              daemon=True, name="qwen-generate-loop")
    with _LOOP_LOCK:
        _LOOP.update({"thread": thread, "stop_event": event, "prompts": clean_prompts,
                      "cursor": 0, "submitted": 0, "failed": 0, "active_job": None,
                      "started_at": datetime.now().astimezone().isoformat(timespec="seconds"),
                      "waiting_until": None, "run_started_at": None,
                      "stopped_at": None, "last_error": None, "config": config})
    thread.start()
    return _loop_status()


@mcp.tool()
def outpaint_image(source_id: str, prompt: str, content_confirmed: bool,
                   source_type: Literal["gallery", "upload"] = "gallery",
                   left: int = 128, right: int = 128, top: int = 0, bottom: int = 0,
                   seed: int = -1, seam_mode: Literal["strict", "feather"] = "strict") -> dict:
    """本机 GPU 扩图，使用 Qwen Outpaint LoRA v2 延伸画布。工具自动检查当前组合是否已验证，只有 LoRA 文件不代表可用。若提示组合未通过实测，报告原因，勿反复提交。仅想放大原图时可用网页的 RealESRGAN 四倍放大。source_id 取自 image_history 的图库 ID 或工作台扩图页的上传 ID。四边填扩展像素，至少一边大于 0，向上对齐 32 的余量补到右侧和底部。strict 保留原图像素。描述自然延续的场景和光线。成人题材仅在本次明确要求时使用，不确定先询问。串行提交，用 job_status 跟踪，完成后核对实际尺寸并展示原图链接。"""
    if not re.fullmatch("[0-9a-f]{32}", source_id) or not prompt.strip() or not content_confirmed:
        raise ValueError("需要有效的图片 ID、场景描述，并符合工作台内容约定")
    capability = api("image-tools/capabilities")["outpaint"]
    if not capability["available"] or capability.get("adapter") != "qwen-image-2.1-outpaint-v2":
        raise ValueError(capability.get("reason") or f"{PORT} 的扩图 LoRA v2 尚未就绪")
    token = api("session")["token"]
    input_id = source_id
    if source_type == "gallery":
        input_id = api("image-tools/inputs/from-image", {"image_id": source_id}, token)["id"]
    params = api("image-tools/defaults/outpaint")
    params.update(extend_left=left, extend_right=right, extend_top=top, extend_bottom=bottom,
                  prompt=prompt, seed=seed, seam_mode=seam_mode)
    job = api("image-tools/jobs", {"task_type": "outpaint", "input_id": input_id, "params": params,
                                  "content_confirmed": content_confirmed}, token)
    return job_summary(job)


@mcp.tool()
def job_status(job_id: str = "") -> dict:
    """按任务 ID 查生图或扩图进度、预计剩余时间、时刻和图片链接。建议至少间隔 3 秒。采样步数走完后仍需解码与保存，以 status 为准。job_seconds 从开始计至结束，不含排队。省略 ID 显示最近 5 项。"""
    jobs = sorted(api("jobs") + [j for j in api("image-tools/jobs") if j.get("task_type") == "outpaint"],
                  key=lambda j: j.get("created", 0), reverse=True)
    if not job_id:
        return {"jobs": [job_summary(j) for j in jobs[:5]]}
    for job in jobs:
        if job["id"] == job_id:
            return job_summary(job)
    raise ValueError("工作台最近的任务中没有此 ID；较早作品可在 image_history 查询")


def image_summary(item):
    cfg = item["config"]
    tags = item.get("tags", [])
    if isinstance(tags, str):
        tags = json.loads(tags or "[]")
    return {**{key: item.get(key) for key in ("id", "name", "width", "height", "bit_depth", "size")},
            "category": item.get("category"), "tags": tags,
            "generated_at": local_time(cfg.get("generated_at") or cfg.get("finished")),
            "file_modified_at": local_time(item.get("created")),
            "inference_seconds": cfg.get("elapsed_seconds", (cfg.get("execution") or {}).get("seconds")),
            "steps": cfg.get("steps", (cfg.get("params") or {}).get("steps")),
            "seed": cfg.get("seed", (cfg.get("params") or {}).get("seed")),
            "url": f"{BASE}/api/images/{item['id']}/file"}


@mcp.tool()
def image_history(query: str = "", limit: int = 5) -> dict:
    """按名称或关键词查普通图库，返回实际像素、生成时刻和单图推理秒数。缺失的时间显示为空。"""
    if not 1 <= limit <= 50:
        raise ValueError("limit 应在 1 至 50 之间")
    rows = api("images?" + urlencode({"q": query}))
    return {"matches": len(rows), "images": [image_summary(row) for row in rows[:limit]]}


@mcp.tool()
def image_info(image_id: str) -> dict:
    """按图片 ID 查当前分类与标签、原图路径、链接、位深、哈希、提示词、模型及采样参数。parameters 含生成时的大标签与来源。顶层 width/height 是实际像素，文生图 parameters 中的是请求值，两者可能因 32 像素对齐而不同。inference_seconds 是单图推理秒数。原始 PNG 会嵌入提示词、模型路径和运行设置，只去掉同名 JSON 仍会保留这些信息。"""
    if not re.fullmatch("[0-9a-f]{32}", image_id):
        raise ValueError("请输入图库返回的图片 ID")
    item = api("images/" + image_id)
    if item.get("deleted") or item.get("tag") == "blocked":
        raise ValueError("图片不在可见图库")
    cfg = item["config"]
    if cfg.get("task_type") == "outpaint":
        return {**image_summary(item), "path": item["path"], "sha256": item["sha256"],
                "parameters": cfg.get("params"), "adapter": (cfg.get("execution") or {}).get("adapter"),
                "preservation": cfg.get("preservation")}
    return {**image_summary(item), "path": item["path"], "sha256": item["sha256"],
            "parameters": {key: cfg.get(key) for key in ("category", "tags", "category_source", "prompt", "negative_prompt", "width",
                "height", "cfg", "sampler", "scheduler", "vae_tiling", "models", "engine", "input")}}


if __name__ == "__main__":
    mcp.run(transport="stdio")
