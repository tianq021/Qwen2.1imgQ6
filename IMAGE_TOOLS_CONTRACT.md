# 放大与扩图前端契约 v1

状态：2026-10-23 已实现并接线。`app/image_tools.py` 提供下列路由，`web/image-tools.js` 消费；前端 mock 测试 26/26。所有 `/image-tools` 路径传给现有 `api()`，该函数自动加 `/api`。

## 公共规则

- JSON 请求/响应；上传为 FormData。错误沿用 `{detail: string | validation_errors[]}`，注入的 api 抛出 Error。
- 时间为 Unix 秒，大小为字节。ID 均为不透明字符串；不能提交任意文件路径/CLI 参数。
- 模型支持情况、尺寸限制和可用状态由后端提供。接口缺失或请求失败即禁用提交，不假设可用。
- 真实路由接通前所有 mock 数据只留在测试文件，生产模块不得回落到 mock。
- `progress` 只在 `0..1` 的有限数值时表示百分比；`null` 表示无法测量。
- 提交按钮在条件不满足时必须 `disabled`，并通过 `title` 给出可读原因（能力未验证、电源保护、等待旧任务、输入位深、参数越界、提示词为空等），不能只在点击后报错。含 alpha 不阻塞提交，但图片卡片必须提前写明展平策略。

## 能力

`GET /image-tools/capabilities`

```json
{
  "upscale": {"verified": true, "available": true, "reason": "", "models": [{"id": "realesrgan-anime-6b", "name": "RealESRGAN anime 6B", "scale": 4, "verified": true}]},
  "outpaint": {"verified": true, "available": true, "reason": "", "alignment": 32, "strict_preservation": true},
  "enhance": {"verified": false, "available": false, "models": [], "reason": "AI 强化模型尚未完成本机加载、推理与质量验证"},
  "limits": {
    "max_input_bytes": 26214400,
    "max_input_pixels": 16000000,
    "max_dimension": 8192,
    "max_output_pixels": 67108864,
    "upscale": {"max_dimension": 8192, "max_output_pixels": 67108864, "recommended_dimension": 7680, "recommended_pixels": 33177600},
    "outpaint": {"max_dimension": 4096, "max_output_pixels": 16000000, "recommended_dimension": 2048, "recommended_pixels": 2220800}
  },
  "output_bit_depths": [8]
}
```

`limits.upscale` / `limits.outpaint` 是各工作流的实际上限；顶层字段是兼容用的公共值。`limits.upscale.max_dimension` 与 `max_output_pixels` 为 `null` 表示放大不设固定上限，由提交与执行前的资源预算决定。`recommended_*` 来自本机实测：放大 8K UHD（7680×4320）约 29 秒、8192×8192 约 56 秒；扩图实测安全约 1984×1120（2.2 MP），4K 会因系统内存不足失败。

models 条目：`{id, name, scale: number|null, verified: boolean}`。只有 verified 的模型可选。

`verified` 由 `configs/image-tools-verified.json` 与本机文件哈希共同决定：放大绑定 `sd-cli.exe`、`stable-diffusion.dll` 与模型 SHA256，并要求 resident_verified；扩图绑定 `sd-server.exe` SHA256 与当前模型设置指纹。任一变化都会自动回到未验证，不静默沿用旧结论。`available` 还会因电池保护、引擎恢复、模型操作而为 false。

## 输入图

- `GET /images`：复用现有图库 API，返回数组；条目取 `id,name,width,height,size,deleted`。缩略图路径 `/api/images/{id}/file?thumb=true`。
- `POST /image-tools/inputs`：上传 FormData，字段 file；返回下列输入描述。
- `POST /image-tools/inputs/from-image`：body `{image_id}`；返回同样的输入描述，后端负责校验图库权限并建立任务输入。

```json
{"id":"opaque-input-id","name":"sample.png","width":512,"height":512,"size":10000,"bit_depth":8,"has_transparency":false,"alpha":null,"preview_url":"/api/image-tools/inputs/opaque-input-id/preview","download_url":"/api/image-tools/inputs/opaque-input-id/download"}
```

初版只接受 8 bit 输入；16 bit 由后端明确拒绝。含 alpha 的图片不再拒绝：输入描述返回 `alpha`（`min`、`visible_pixels`、`visible_ratio`、`policy`）。`policy=drop-alpha` 表示明显透明像素（alpha < 250）占比不足 1%，执行时丢弃 alpha 且 RGB 字节不变；`policy=composite-white` 表示合成到白底。实际策略、透明占比与背景色写入任务 manifest 的 `alpha` 字段；无 alpha 的图 `alpha=null`。私密库图片、回收站图片和已变化/已撤销的输入会被拒绝。

## 默认参数与提交

`GET /image-tools/defaults/{mode}` 返回 params 对象；`PUT` 同路径 body=params，返回保存后的 params。默认参数不得包含输入 ID 或敏感字段。

upscale params：

```json
{"model_id":"realesrgan-anime-6b","tile_size":128,"repeats":1,"output_format":"png"}
```

outpaint params：

```json
{"extend_left":128,"extend_right":128,"extend_top":0,"extend_bottom":0,"prompt":"","negative_prompt":"","steps":16,"cfg":6,"seed":-1,"sampler":"euler","scheduler":"default","keep_original_pixels":true,"seam_mode":"strict","feather_px":32,"tone_match":true,"output_format":"png"}
```

`seam_mode` 仅为 `strict`（默认，原图区域逐像素为 0 差异）或 `feather`（只在与原图相接的过渡带内融合，核心像素仍必须为 0）；`feather_px` 仅允许 16/32/48；`tone_match` 只影响 feather，采样不足或校正使边界跳变更差时自动跳过。旧配置缺少这三个字段时按默认值补齐。
扩图的内存/显存估算仅作提示（响应中的 `warning` 字段）：估计不足时仍然允许提交和执行；无法读取资源、模型文件不完整、显卡占用 >85% 与电池保护仍然拒绝。估算不足的失败按普通任务失败处理，不改写任何历史结果。

扩图默认 16 步 / CFG 6 与 2026-10-23 真实小图实测一致，不是通用质量推荐；其他尺寸和照片需自行调整。限制：repeats=1..2，tile_size=64..384 且为 32 的倍数；扩展量为 0..4096 的非负整数且至少一边大于 0；提示词不能为空；扩图目标宽高不得小于 256。后端会再次验证，不依赖前端校验。

`POST /image-tools/outpaint/preview`，body=`{input_id, params}`，返回：

```json
{"width":768,"height":512,"offset_x":128,"offset_y":0,"original_width":512,"original_height":512,"requested_width":768,"requested_height":512,"alignment":32,"adjusted":false,"requested_margins":{"left":128,"right":128,"top":0,"bottom":0},"actual_margins":{"left":128,"right":128,"top":0,"bottom":0}}
```

由后端向上对齐到 32，不裁切原图；多出的像素加到右侧/下侧。前端不自行决定最终几何。`requested_margins` 是用户请求值，`actual_margins` 含对齐余数；界面必须同时显示，不能暗示四边对称。预览只要求至少一边扩展量大于 0，允许空提示词。

`POST /image-tools/jobs`，body=`{task_type: "upscale"|"outpaint", input_id, params, content_confirmed: true}`，HTTP 202 返回 Job。扩图沿用现有内容确认文案，不增加新的内容规则。

## 任务与输出

`GET /image-tools/jobs` 返回两类任务的 Job 数组（按创建时间倒序，最多 50 条，不含私密任务）。`POST /image-tools/jobs/{id}/cancel` 返回 `{cancellation_requested, job}`。后端与现有生成共享同一 worker / 资源锁，不能由前端轮询实现互斥。

```json
{
  "id":"opaque-job-id", "task_type":"outpaint", "status":"queued",
  "stage":"排队中", "progress":null, "created":1792740000,
  "started":null, "finished":null, "error":null,
  "cancellation_requested":false,
  "input":{"id":"opaque-input-id","name":"sample.png","width":512,"height":512,"preview_url":"/api/image-tools/inputs/opaque-input-id/preview","download_url":"/api/image-tools/inputs/opaque-input-id/download"},
  "params":{}, "result":null
}
```

status 仅为 queued/running/completed/failed/cancelled。运行中取消可能保持 running 且 cancellation_requested=true，直到推理真正结束；排队任务立即改为 cancelled。取消不会卸载用户保留的 Qwen 模型。

completed 时 result：

```json
{"image_id":"opaque-image-id","width":768,"height":512,"preview_url":"/api/images/opaque-image-id/file","download_url":"/api/images/opaque-image-id/file?download=true","manifest_url":"/api/image-tools/jobs/opaque-job-id/manifest","preservation":{"verified":true,"different_pixels":0,"scope":"core"},"seam":{"requested_mode":"feather","effective_mode":"feather","feather_px":32,"tone":{"applied":true,"offset_rgb":[-3,-2,-1]},"before":{"max_jump":18.2},"after":{"max_jump":2.4},"fallback":[],"warning":"接缝指标仅用于发现风险；构图、文字与纹理仍需人工检查。"},"strict_url":"/api/image-tools/jobs/opaque-job-id/artifacts/strict","comparison_url":"/api/image-tools/jobs/opaque-job-id/artifacts/comparison"}
```

- `preservation.scope` 仅在 feather 生效时为 `core`（过渡带外差异 0）；strict 或回退到 strict 时不带该字段，表示整块原图差异为 0。
- `seam.effective_mode` 可能因图片过小、色调校正回归或羽化使边界跳变变大而回退为 `strict`，原因写入 `seam.fallback`。指标只是风险提示，不能当作质量合格证明。
- feather 任务额外写入 `strict.png` / `comparison.png`（左严格、右融合），仅在任务 completed 时通过 `/image-tools/jobs/{id}/artifacts/{strict|comparison}` 读取；图片加密进私密库时随之清理。
- 放大 result.preservation=null，且没有 strict/comparison 对照。只有完成且 result 存在时提供下载；不展示磁盘路径作为 URL，不显示模型路径/命令行等实现细节。失败可显示安全错误摘要，完整日志由后端保留。

## 前端范围提醒

- 参数区必须直接写出当前工作流的最大范围（放大不设固定上限、按资源预算；扩图 4096 单边 / 16 MP）。
- 提交按钮附近显示预计输出尺寸、额外显存、系统内存和参考耗时；数值是估算，需标注“约”。
- 超过 `recommended_*` 但仍在 `max_*` 内：显示黄色提醒，不阻断提交（例如放大超过 7680×4320、扩图超过 1984×1120）。
- 超过 `max_*`：硬校验失败，按钮禁用并说明原因。


## 运行与清理

- 放大使用独立 `sd-cli.exe -M upscale`；要求 Qwen 引擎已卸载，运行前检查显存空闲、显卡利用率与系统内存；失败、超时（30 分钟）、取消或电池保护都会结束自己启动的 CLI 进程，且不注册图库记录。
- 扩图使用当前 Qwen 组合做“参考图扩展 → 原图像素回贴 → 可选过渡带融合 → 校验”的流程。strict 模式原图区域差异必须为 0；feather 模式只允许在已扩展边缘的 `feather_px` 过渡带内变化，核心区域差异必须为 0，未扩展边不参与融合。该流程不是遮罩局部重绘，也不是整图重绘。
- 每次任务写入 `outputs/{upscale|outpaint}/<job id>/`：输出 PNG、同名 JSON 运行快照、放大任务日志；feather 任务另有 `strict.png`、`comparison.png`。快照含模型/引擎哈希（不含绝对路径）、实际参数、输入输出尺寸、耗时、保护校验与接缝诊断结果。
- 输入原图副本保存在 `data/image-tools/`；图片加密进私密库时，与它匹配的精确副本和描述文件会随同清理，不在磁盘留下可直接打开的明文。


## 手动模型与资源检查（2026-10-23 更新）

- `GET /image-tools/models`：返回 `upscale` / `outpaint` 的 state、loaded、pid、operation、error。扩图另有 context_loaded、shared_with_generation；读取不会加载模型。
- `POST /image-tools/models/{mode}/load`：body `{params:{...}}`；先检查本机验证、电源、操作互斥与加载预算，然后异步加载。返回 `{state:"loading",mode}`，轮询 models 查看真实状态。扩图复用 Qwen 上下文，加载四个组件权重；放大保留独立模型上下文。
- `POST /image-tools/models/{mode}/release`：释放对应模型；加载期间用于取消并释放。任务运行/排队期间先取消任务，避免意外停止其他工作。扩图释放也影响生图的共享 Qwen。
- `POST /image-tools/resources/{mode}`：body `{params:{...},input_id:null|id,loading:boolean}`；返回 allowed、reason、required_ram、required_vram、available_ram、available_vram（字节）、can_cancel，扩图另返回 warning。loading=true 只估算加载；否则按输入和目标画布预算。预算不足不加载模型，显示原因和取消入口；扩图的 warning 不阻止提交。
- 预检查不代替后端准入：任务提交和执行、手动加载再次检查。资源充足允许两模型同时常驻，但推理仍用同一 operation_lock 排队。
- 正式扩图/放大任务期间可用 RAM 低于 3 GiB 时紧急停止对应进程；这与普通取消不同。普通扩图取消保留模型并等待采样自然结束。
- 放大常驻记录 `data/upscale-engine.json`；按实际解释器路径、PID、创建时间识别所有权，重启服务仅接管而不重复执行指令。
