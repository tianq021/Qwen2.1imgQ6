@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title 重启 Qwen Atelier 服务

if not exist ".venv\Scripts\python.exe" (
  echo [错误] 未找到 .venv，请先运行 scripts\install_dependencies.ps1
  pause
  exit /b 1
)

set "BROWSER_ARG="
if /i "%~1"=="--no-browser" set "BROWSER_ARG=--no-browser"
set "DRY="
if /i "%~1"=="-dryrun" set "DRY=-DryRun"

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\restart_service.ps1" %DRY%
if errorlevel 1 (
  echo.
  echo 重启已中止，未启动新服务。
  pause
  exit /b 1
)
if defined DRY (
  echo.
  echo [DryRun] 检查完成，未停止或启动任何服务。
  pause
  exit /b 0
)

echo.
echo 正在启动 Qwen Atelier（保持本窗口打开；关闭窗口即停止服务）...
set "PYTHONIOENCODING=utf-8"
".venv\Scripts\python.exe" run.py %BROWSER_ARG%
set "CODE=%ERRORLEVEL%"
if not "%CODE%"=="0" (
  echo.
  echo 服务异常退出，代码 %CODE%。
  pause
)
