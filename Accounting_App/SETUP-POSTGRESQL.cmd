@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Hesabyar PostgreSQL Setup
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)" >nul 2>&1
if errorlevel 1 goto nodeerror
if not exist node_modules (
  echo Installing required packages...
  call npm ci
  if errorlevel 1 goto error
)
echo.
echo PostgreSQL setup and SQLite migration
echo Your old SQLite file will not be deleted.
echo.
node --no-warnings server\setup-postgres.mjs
if errorlevel 1 goto error
echo.
echo Setup completed successfully.
pause
goto end
:nodeerror
echo Hesabyar requires Node.js 22.13 or newer.
pause
goto end
:error
echo.
echo Setup was not completed. Review the message above and try again.
pause
:end

