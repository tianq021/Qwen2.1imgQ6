# Qwen Atelier 桌面版

首次使用请先配置项目的 Python 环境并完成下方构建。运行 `desktop/Qwen Atelier.exe`，也可以为它创建桌面快捷方式。程序和同目录的 `WebView2Loader.dll` 需要保留在项目的 `desktop` 目录下。

- 窗口使用系统 Microsoft Edge WebView2，直接显示原有的完整工作台。按 F5 刷新，按 Ctrl + 0 恢复默认缩放。
- 重复启动会唤回同一窗口。关闭窗口后，已经运行的工作台服务和模型仍由原项目管理。需要释放模型时，可在工作台内选择「卸载模型」。
- 程序从项目 data/server-url.txt 读取本机端口，缺省使用 17860。先检查服务身份，未连上时调用项目虚拟环境的 Python 运行 run.py --no-browser。服务端沿用原有的单实例检查。
- 网页端与桌面端共用图库、卡册、模型和任务。窗口位置、桌面版草稿、主题与 WebView2 缓存保存在 data/desktop，不会复制普通浏览器的个人资料。
- 打开程序不会提交生图任务或创建卡片。制卡仍需在图库选定作品，点击「保存到卡册」才会加入卡册。

## 构建

在本目录用 PowerShell 7 执行以下命令，将示例路径替换为本机的 Zig 和 Microsoft.Web.WebView2 SDK 压缩包路径。

```powershell
.\build.ps1 -Zig 'D:\tools\zig.exe' -Sdk 'D:\tools\Microsoft.Web.WebView2.nupkg'
```

也可用环境变量 `ZIG_EXE`、`WEBVIEW2_SDK`，或在本目录的 `build.local.json` 中设置 `Zig`、`Sdk` 两个路径。脚本最后会在 PATH 查找 Zig。本机测试使用 Zig 0.13.0 和 Microsoft.Web.WebView2 1.0.3537.50，目标为 Windows x64。脚本会校验 Microsoft 加载器的签名，并将 SDK 许可与说明复制到程序目录。更新前请先关闭桌面版窗口。

窗口的创建流程参考 [Microsoft WebView2 Win32 示例](https://github.com/MicrosoftEdge/WebView2Samples/blob/main/GettingStartedGuides/Win32_GettingStarted/HelloWebView.cpp)。
