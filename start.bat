@echo off
setlocal
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo Python virtual environment not found. See README.md for setup.
    pause
    exit /b 1
)
if not exist "frontend\node_modules" (
    echo Frontend dependencies not found. Run: npm.cmd --prefix frontend ci
    pause
    exit /b 1
)
where npm.cmd >nul 2>&1
if errorlevel 1 (
    echo npm was not found. Install Node.js and reopen this window.
    pause
    exit /b 1
)

powershell -NoProfile -Command "if (Get-NetTCPConnection -State Listen -LocalPort 5174,8001 -ErrorAction SilentlyContinue) { exit 1 }"
if errorlevel 1 (
    echo Port 5174 or 8001 is already in use. Close the existing service and try again.
    pause
    exit /b 1
)

set "BIOSEQAI_DEV_BACKEND_URL=http://127.0.0.1:8001"
start "BioSeqAI Backend" cmd /k ""%~dp0.venv\Scripts\python.exe" -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8001 --reload --reload-dir backend"
start "BioSeqAI Frontend" cmd /k "npm.cmd --prefix frontend run dev -- --port 5174 --strictPort"

echo Starting BioSeqAI. Keep both server windows open.
echo Waiting for http://127.0.0.1:5174/
powershell -NoProfile -Command "for ($i=0; $i -lt 30; $i++) { try { $r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:5174/' -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Seconds 1 }; exit 1"
if errorlevel 1 (
    echo Frontend did not start. Check the BioSeqAI Frontend window for errors.
    pause
    exit /b 1
)
start "" "http://127.0.0.1:5174/"
endlocal
