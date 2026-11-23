@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 or later from https://nodejs.org and open this file again.
  pause
  exit /b 1
)
node scripts/connect-gemini.mjs
pause
