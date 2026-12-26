@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Solekeeper Telegram Bot

if not exist .env goto configerror

call npm run doctor
if errorlevel 1 goto error

echo.
echo Solekeeper Telegram bot is starting.
echo Keep this window open while the bot is running.
echo.
call npm start
if errorlevel 1 goto error
goto end

:configerror
echo The .env file is missing. Copy .env.example to .env and configure it first.
pause
goto end

:error
echo The bot could not start. Review the error shown above.
pause

:end
endlocal
