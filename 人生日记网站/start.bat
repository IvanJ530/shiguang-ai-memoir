@echo off
chcp 65001 >nul
title Life Diary
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found. Install the LTS version from https://nodejs.org then run this file again.
  pause
  exit /b 1
)
start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:8787"
if not exist config.env copy config.example.env config.env >nul
node server.js
pause
