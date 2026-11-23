@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 or later from https://nodejs.org and open this file again.
  pause
  exit /b 1
)
node start.mjs --gemini --open
if errorlevel 1 pause
