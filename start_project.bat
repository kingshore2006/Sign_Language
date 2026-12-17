@echo off
setlocal
cd /d "%~dp0"

start "SignSpeak Backend" /D "%~dp0backend" cmd /k "call venv\Scripts\activate.bat && python scripts\verify_model.py && python scripts\seed_admin.py && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000"

start "SignSpeak Frontend" /D "%~dp0frontend" cmd /k "npm run dev -- --host 127.0.0.1"

timeout /t 5 /nobreak >nul
start "" "http://127.0.0.1:5173/login"
endlocal
