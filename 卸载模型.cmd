@echo off
cd /d "%~dp0"
chcp 65001 >nul
title 卸载本地模型
if not exist ".venv\Scripts\python.exe" (
  echo 未找到 Python 环境，请先运行 scripts\install_dependencies.ps1
  pause
  exit /b 1
)
set PYTHONIOENCODING=utf-8
".venv\Scripts\python.exe" scripts\engine_ctl.py
pause
