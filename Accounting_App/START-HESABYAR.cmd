@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Solekeeper - Local Shoe Store

if not exist data\logs mkdir data\logs >nul 2>&1
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" >nul 2>&1
if errorlevel 1 goto nodeerror

if not exist node_modules (
  echo Installing dependencies...
  call npm ci > data\logs\install.log 2>&1
  if errorlevel 1 goto error
)

findstr /B /C:"DATABASE_URL=mysql://" .env | findstr /V /C:"CHANGE_ME" >nul 2>&1
if errorlevel 1 goto setup

netstat -ano | findstr /R /C:"127.0.0.1:3000 .*LISTENING" >nul 2>&1
if not errorlevel 1 goto alreadyrunning

if not exist dist\server\index.js (
  echo Building Solekeeper...
  call npm run build > data\logs\build.log 2>&1
  if errorlevel 1 goto error
)

cls
echo.
echo   Solekeeper is starting.
echo   Open http://127.0.0.1:3000 in your browser.
echo   Keep this window open while the store is running.
echo.
start "" /b cmd /c "timeout /t 4 /nobreak >nul & start http://127.0.0.1:3000"
call npm start > data\logs\runtime.log 2>&1
if errorlevel 1 goto error
goto end

:setup
echo MySQL is not configured yet.
call SETUP-MYSQL.cmd
if errorlevel 1 goto error
goto end

:alreadyrunning
echo Solekeeper is already running.
start "" http://127.0.0.1:3000
goto end

:nodeerror
echo Node.js 22.13 or newer is required.
pause
goto end

:error
echo Solekeeper could not start. Check data\logs\runtime.log.
pause

:end
endlocal
