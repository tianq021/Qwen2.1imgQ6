# Qwen Atelier 架构说明

> 面向人类与 AI 的项目导览。描述当前代码的实际结构、数据流和约束；不包含本机路径、模型权重或私有数据。

## 1. 项目定位

本地优先的 Qwen Image 2.1 创作工作台：

- FastAPI 后端 + 无构建前端（原生 HTML / CSS / JavaScript）；
- 通过 `stable-diffusion.cpp` 在本地加载 GGUF / safetensors 模型；
- SQLite 图库、收藏、回收站、DPAPI 加密私密库；
- 独立的「放大 / 扩图」图像工具；
- 可选的 DeepSeek 创作助手（由后端代理请求）。

所有数据留在本机，服务只监听 `127.0.0.1`。

## 2. 技术栈

| 层 | 技术 |
|---|---|
| 后端 | Python 3.12、FastAPI、uvicorn、Pydantic |
| 推理 | stable-diffusion.cpp（`sd-server` / `sd-cli` / C API） |
| 图像 | Pillow；PNG16 读写补丁 |
| 存储 | SQLite（`data/studio.sqlite3`）、文件系统 |
| 加密 | AES-GCM + scrypt；密钥由 Windows DPAPI 保护 |
| 前端 | 无框架、无构建、无 CDN；原生 DOM 与 Fetch |
| 测试 | `unittest`；Node + Chrome headless（CDP）做界面 mock |

## 3. 目录结构

| 路径 | 作用 |
|---|---|
| `run.py` | 单实例启动器：固定端口、命名互斥、复用已运行实例 |
| `app/main.py` | FastAPI 应用、路由、鉴权、静态文件 |
| `app/engine.py` | 推理引擎生命周期、任务队列、模型组件、电源保护 |
| `app/storage.py` | SQLite 图库、设置、预设、缩略图、回收站、迁移辅助 |
| `app/vault.py` | 私密库加密、密钥派生、加密文件读写 |
| `app/assistant.py` | DeepSeek 助手代理、系统提示词、图片附件转换 |
| `app/image_tools.py` | 放大 / 扩图的输入、参数、任务、输出与 manifest |
| `app/image_tools_models.py` | 图像工具的资源预算与模型加载 |
| `app/upscale_resident.py` | 常驻放大进程（ctypes 调用 `stable-diffusion.dll`） |
| `app/png16.py` | 16 bit PNG 头解析与文本块写入 |
| `app/resources.py` / `app/power.py` / `app/process.py` / `app/timing.py` | 资源快照、电源状态、进程校验、计时 |
| `web/` | 前端：`app.js`（工作台）、`image-tools.js`（放大/扩图）、CSS |
| `prompts/system.md` | 助手系统提示词（可由用户编辑） |
| `examples/` | DeepSeek 请求示例（占位 API Key） |
| `configs/` | 放大 / 扩图默认参数；本机验收文件不随仓库提供 |
| `patches/` | 本地 `stable-diffusion.cpp` 16 bit 补丁与说明 |
| `tests/` | 单元测试、界面 mock、原生探针脚本 |
| `data/`、`outputs/`、`logs/`、`models/`、`runtime/` | 运行期数据与依赖，不进入仓库 |

## 4. 运行形态

1. `run.py` 用命名互斥保证只有一个实例；端口来自 `data/settings.json`，被占用时直接失败而不是换端口。
2. FastAPI 启动后，前端通过 `/api/session` 获取一次性会话 token，之后的 `/api/*` 请求都要带 `X-Studio-Token`。
3. 推理引擎是独立的 `sd-server` 子进程，采用 detached 方式启动，PID / 端口 / 配置快照写入 `data/engine.json`；服务重启后按 PID + 可执行路径校验并“领养”仍在运行的引擎。
4. 生成任务进入进程内单 worker 队列；同一时间只跑一个推理任务。
5. 放大工具使用独立的常驻进程（C API），不经过 `sd-server`；扩图复用 `sd-server` 的参考图编辑接口。

## 5. 请求链路

```text
浏览器
  └─ /api/*（X-Studio-Token）
       └─ app/main.py 路由
            ├─ Store（SQLite / 文件）
            ├─ Engine（队列 / sd-server）
            ├─ Vault（加密）
            ├─ Assistant（DeepSeek 代理）
            └─ ImageTools（放大 / 扩图）
```

前端只与本地后端通信；助手请求由后端转发到用户配置的 API 地址。

## 6. 存储布局

| 路径 | 内容 |
|---|---|
| `data/studio.sqlite3` | 图库索引、收藏、预设、任务 |
| `data/settings.json` | 模型路径、显存预算、端口等 |
| `data/engine.json` | 常驻引擎的 PID / 端口 / 配置快照 |
| `data/profiles.json` | 模型组合预设 |
| `data/thumbs/`、`data/previews/` | 8 bit 缩略图与预览 |
| `data/trash/` | 可恢复的回收站 |
| `data/vault/` | `.qvault` 加密文件 |
| `data/vault.key` | DPAPI 保护的私密库密钥 |
| `data/assistant.key` | 可选的 DPAPI 保护助手密钥 |
| `data/image-tools/` | 放大 / 扩图输入副本与描述 |
| `outputs/` | 新图、每任务配置 JSON、16 bit 原图 |
| `图片/` | 用户原有图片（启动扫描只读顶层） |

## 7. 生成流程

1. `POST /api/jobs` 校验内容确认、参数、模型与电源状态，入队并返回 202。
2. `Engine` 加载/复用模型上下文，调用 `sd-server` 的生成接口。
3. 轮询原生任务；支持取消（排队立即取消；运行中丢弃结果并等待引擎结束）。
4. 结果写入 `outputs/`，生成 8 bit 预览；16 bit 请求走 PNG16 输出。
5. `Store.register()` 写入图库索引，提取 PNG 元数据（提示词、种子、模型等）。

关键不变量：

- 16 bit 请求不会静默降级为 8 bit；不支持就报错。
- 取消运行中任务不强行结束采样，避免破坏引擎状态。
- 服务重启会把未完成任务标记为中断，不自动重试。

## 8. 模型生命周期与保护

- 四类组件：扩散模型、文本编码器、VAE、视觉编码器；支持整套加载/释放，也支持逐组件加载/释放权重。
- 电池供电时取消加载与生成并释放模型；生成期间可用内存低于阈值会紧急停止。
- 引擎与网页服务解耦：关浏览器、关启动窗口、重启服务都不会自动卸载模型。
- 模型能力（`configs/image-tools-verified.json`）用文件 SHA256 与当前设置指纹绑定；任一变化自动回到“待本机验证”。

## 9. 图像工具

### 放大

- 常驻进程 + `stable-diffusion.dll` C API，4× ESRGAN 模型，`tile_size` 64–384，`repeats` 1–2。
- **不设固定输出尺寸上限**；提交与执行前按系统内存、显存、磁盘预算判断是否放行。
- 输出为 8 bit PNG；原图尺寸与输出尺寸严格校验，引擎返回异常尺寸时任务失败。

### 扩图

- 画布尺寸按 32 像素对齐；原图贴到指定偏移，四周用灰色画布填充。
- 把画布作为参考图交给 `sd-server` 做“去灰条 + 自然延伸”，再把原图区域按模式回贴。
- `strict`：`verify_preserved()` 比较所有通道，原图区域差异必须为 0，否则任务失败。
- `feather`：`blend_outpaint_seams()` 只在实际扩展的边缘建立 16/32/48 px 过渡带；过渡带外侧核心区仍用 `verify_core()` 要求差异为 0，未扩展边权重恒为 255（不改变）。四边共用单一最小值蒙版，角落不会重复加权。
- 局部色调匹配先比较原图边缘带与生成侧相邻带，再比较模型对原图区域的重绘偏差；偏移上限 ±16，样本平坦/过暗/过亮、各边估计冲突或校正后边界跳变变差时跳过或回退。接缝指标只用于发现风险，不构成质量认证。
- 任何回退（图片过小、色调回归、羽化使跳变变大）都会把 `seam.effective_mode` 记为 `strict` 并写入原因；feather 任务额外保存 `strict.png` 与对照图，加密进私密库时一并清理。
- 输出上限：单边 4096 / 1600 万像素。

### Alpha 策略

- 输入含 alpha 时先计算“明显透明像素”（alpha < 250）占比。
- 占比 < 1%：执行时直接丢弃 alpha，RGB 不变。
- 占比 ≥ 1%：合成到白色背景。
- 采用策略、alpha 最小值、透明占比写入任务 manifest 的 `alpha` 字段。

## 10. API 概览

| 前缀 | 作用 |
|---|---|
| `/api/session`、`/api/status` | 会话 token、运行状态 |
| `/api/settings` | 读取 / 保存模型与运行设置 |
| `/api/models/*` | 整套或组件级加载 / 释放 |
| `/api/jobs` | 生图任务提交、查询、取消 |
| `/api/images/*` | 图库、文件、预览、导出、标签、回收站 |
| `/api/presets`、`/api/profiles` | 生成预设、模型组合预设 |
| `/api/vault/*` | 私密库状态、密钥、迁移、解锁 |
| `/api/assistant/*` | 助手配置、检查、流式对话 |
| `/api/image-tools/*` | 能力、模型、资源预算、输入、任务、manifest |

## 11. 前端

- `web/app.js`：工作台主界面、图库、模型面板、任务轮询、主题。
- `web/image-tools.js`：放大 / 扩图独立面板；路由为页面内的模式切换。
- 无打包步骤；静态文件由 FastAPI 直接提供。
- 所有 API 错误以纯文本显示，避免把服务端内容当 HTML 注入。

## 12. 测试

- `tests/test_*.py`：后端单元与集成测试（临时目录、合成图、mock 引擎）。
- `tests/*.cjs` + `tests/image_tools_mock.*`：Chrome headless + CDP 的界面检查，不加载真实模型。
- `tests/probe_native.py`、`tests/limits_probe.py` 等：本机原生探针，产物写入 `tests/artifacts/`（不随仓库提供）。
- 运行方式见 README 的「验证」一节。

## 13. 安全与隐私

- 服务默认只监听 `127.0.0.1`，所有写操作需要会话 token。
- 私密库使用 AES-GCM 加密；密钥由当前 Windows 用户的 DPAPI 保护。
- 助手密钥默认只在进程内存；勾选记住后同样用 DPAPI 加密保存。
- 仓库不包含模型权重、运行库、图库、日志、测试产物或任何本机绝对路径。

## 14. 已知边界

- 扩图的大画布与复杂照片尚未充分验证；4K 在当前单次生成路线上内存不足。
- 放大质量验证以合成小图为主；大尺寸耗时与显存取决于硬件。
- 16 bit 文件位深不代表 16 个有效精度位，也不增加分辨率。
- 助手依赖外部 API 的可用性与计费。

## 15. AI 阅读建议

优先顺序：

1. `README.md`：功能与使用方式。
2. `app/main.py`：路由与鉴权。
3. `app/engine.py`：任务队列、模型生命周期、电源保护。
4. `app/image_tools.py`：放大 / 扩图的输入、资源、合成与 manifest。
5. `web/app.js`、`web/image-tools.js`：界面状态机与校验。
6. `IMAGE_TOOLS_CONTRACT.md`：前端与后端的接口契约。

阅读时注意：本项目的核心约束是“不静默降级、失败要明确、原图像素严格保护、所有能力用哈希验证”。
