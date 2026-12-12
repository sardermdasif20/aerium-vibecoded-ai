@echo off
setlocal
cd /d "%~dp0"
set "AERIUM_PY=python"
where py >nul 2>nul
if errorlevel 1 goto validate
for %%V in (3.12 3.13 3.11) do (
    py -%%V -c "import sys" >nul 2>nul
    if not errorlevel 1 (
        set "AERIUM_PY=py -%%V"
        goto validate
    )
)
:validate
%AERIUM_PY% -c "import sys; assert (3,11)<=sys.version_info[:2]<=(3,13), 'Install Python 3.11, 3.12 or 3.13'"
if errorlevel 1 exit /b 1
%AERIUM_PY% -m venv .venv
if errorlevel 1 exit /b 1
".venv\Scripts\python.exe" -m pip --disable-pip-version-check install --require-hashes -r requirements.lock
if errorlevel 1 exit /b 1
echo Installed. Run start.cmd to open the local server.
