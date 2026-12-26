@echo off
setlocal
cd /d "%~dp0"
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Opening the offline player. Install Node.js to use localhost.
  start "" "%~dp0index.html"
  exit /b
)
node.exe server.cjs --open
if errorlevel 1 pause
