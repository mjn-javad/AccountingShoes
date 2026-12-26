@echo off
setlocal
cd /d "%~dp0"
echo Solekeeper MySQL setup
echo MySQL service must be running on 127.0.0.1:3306.
echo The setup will ask for the MySQL root password and create a restricted app user.
call npm run db:setup
if errorlevel 1 (
  echo.
  echo MySQL setup failed. Check the root password and service status.
  pause
  exit /b 1
)
echo.
echo Database is ready. You can now run START-HESABYAR.cmd.
pause
