@echo off
setlocal
cd /d "%~dp0"
echo This script installs Ollama if needed and downloads the Qwen2.5 1.5B model.
where ollama >nul 2>nul
if errorlevel 1 (
    where winget >nul 2>nul
    if errorlevel 1 (
        echo Install Ollama from https://ollama.com/download/windows, reopen PowerShell and run this script again.
        exit /b 1
    )
    winget install --id Ollama.Ollama --exact --source winget
    if errorlevel 1 exit /b 1
)
if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" set "PATH=%LOCALAPPDATA%\Programs\Ollama;%PATH%"
where ollama >nul 2>nul
if errorlevel 1 (
    echo Reopen PowerShell and run .\setup-ai.cmd again after Ollama installation.
    exit /b 1
)
ollama list >nul 2>nul
if errorlevel 1 (
    echo Starting the local Ollama server...
    start "AERIUM Ollama" /min ollama serve
    for /l %%I in (1,1,18) do (
        ollama list >nul 2>nul
        if not errorlevel 1 goto pull_model
        powershell -NoProfile -Command "Start-Sleep -Seconds 1"
    )
    echo Could not reach Ollama. Open the Ollama app from the Start menu and run .\setup-ai.cmd again.
    exit /b 1
)
:pull_model
ollama pull qwen2.5:1.5b
if errorlevel 1 (
    echo Start the Ollama desktop app, then run .\setup-ai.cmd again.
    exit /b 1
)
echo Ready. Launch .\start.cmd and open AI Chat.
