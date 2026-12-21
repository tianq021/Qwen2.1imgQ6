# Qwen Atelier MCP

通过 stdio 连接本机的 Qwen Atelier。请把此目录保留在项目中，服务按相对路径加载工作台的估时和卡片渲染代码。它只连接本机回环地址，默认端口为 17860。

## 安装

先按[工作台说明](../../README.md)配置后端环境。下列命令在本目录执行，为 MCP 单独建立 Python 环境。制卡还需要 Node.js 20 或更高版本。

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm ci
```

制卡会启动独立的无头浏览器，依次尝试本机 Chrome、Edge 和 Playwright Chromium。如果没有可用浏览器，在本目录运行 `npx playwright install chromium`。查询样式只需 Node.js。

启动工作台后，在 MCP 客户端中添加 stdio 服务。将下面两处示例路径换成自己的路径。如果工作台使用自定义端口，请同步修改 `QWEN_ATELIER_PORT`。

```json
{
  "mcpServers": {
    "qwen_atelier": {
      "command": "D:/QwenAtelier/integrations/qwen_atelier/.venv/Scripts/python.exe",
      "args": ["-B", "D:/QwenAtelier/integrations/qwen_atelier/server.py"],
      "env": {"PYTHONUTF8": "1", "QWEN_ATELIER_PORT": "17860"}
    }
  }
}
```

## 使用

| 工具 | 用途 |
| --- | --- |
| `check_performance`、`estimate_generation_time` | 查看可用资源、队列和参考耗时 |
| `generation_labels` | 查看大标签和可用小标签 |
| `generate_image`、`generate_loop`、`outpaint_image` | 提交单次生图、管理连续生图或扩图 |
| `job_status`、`image_history`、`image_info` | 查看任务、查找原图 ID 和图片信息 |
| `card_options`、`create_card` | 查询可用样式，用已选的图库原图制作卡片 |
| `release_model` | 空闲时释放模型或单个组件 |

用 `image_history` 获取图库图片 ID，确认原图后调用 `create_card`。以下示例中的 `image_id` 要换成实际 ID。

```json
{
  "image_id": "0123456789abcdef0123456789abcdef",
  "preset": "海上星河",
  "title": "夜航",
  "caption": "愿你一路有星光。",
  "effect": "星云漫游",
  "save_to_album": false
}
```

工具返回导出目录、文件路径和实际排版。默认生成两张 PNG、双面预览、离线互动 HTML 和 `参数.json`。只有用户明确要求入册时才传 `save_to_album=true`。收到 `partial` 时先核对返回的文件和卡册，避免重复提交。原始生图 PNG、图片详情和参数文件可能包含提示词与本机路径。

如果需要先画图，单图和连续生图支持 `card_size`。取值为 `preview`、`borderless`、`collection`，指定后会覆盖宽高并开启 VAE 分块。生图前由调用方选择大标签 `category`。等任务完成并选定作品后再制卡。

## 隔离测试

在本目录执行。第二条命令使用项目根目录的 `.venv` 启动临时图库，可通过 `ATELIER_PYTHON` 指定工作台的 Python 路径。测试无需加载模型。

```powershell
.\.venv\Scripts\python.exe -B -m unittest discover -v
.\.venv\Scripts\python.exe -B check_card_tools.py
```
