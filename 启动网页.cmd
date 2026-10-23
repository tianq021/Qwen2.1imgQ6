@echo off
cd /d "%~dp0"
title Qwen Atelier
if not exist ".venv\Scripts\python.exe" (
  echo Python environment missing. Run scripts\install_dependencies.ps1 first.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" run.py
if errorlevel 1 (
  pause
) else (
  timeout /t 2 >nul
)
