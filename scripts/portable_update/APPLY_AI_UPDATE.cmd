@echo off
setlocal
cd /d "%~dp0"
if not exist "..\AERIUM.exe" (
  echo Move this AERIUM_CHAT_REPAIR folder next to AERIUM.exe, then run this file again.
  pause
  exit /b 1
)
if not exist "..\runtime\python.exe" (
  echo The bundled Python runtime is missing from this AERIUM installation.
  pause
  exit /b 1
)
"..\runtime\python.exe" -X utf8 "apply.py"
set "AERIUM_UPDATE_EXIT=%ERRORLEVEL%"
pause
exit /b %AERIUM_UPDATE_EXIT%
