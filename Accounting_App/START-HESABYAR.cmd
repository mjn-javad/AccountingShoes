@echo off
setlocal
cd /d "%~dp0" || exit /b 1
title Hesabyar
if not exist node_modules\vinext\dist\cli.js (
  call npm ci
  if errorlevel 1 goto failed
)
if not exist .env (
  echo Run SETUP-MYSQL.cmd first.
  goto failed
)
if not exist dist\server\index.js (
  call npm run build
  if errorlevel 1 goto failed
)
echo Starting Hesabyar at http://127.0.0.1:3000/
echo Keep this window open.
start "" /b powershell.exe -NoProfile -Command "foreach ($attempt in 1..60) { try { if ((Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000/ -TimeoutSec 2).StatusCode -eq 200) { Start-Process 'http://127.0.0.1:3000/'; exit } } catch {} Start-Sleep -Seconds 1 }"
call npm start
if not errorlevel 1 exit /b 0
:failed
echo Startup failed. See the error above.
pause
exit /b 1
