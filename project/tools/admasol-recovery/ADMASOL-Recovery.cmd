@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
 echo Node.js 22 veya daha yeni surum kurulu olmali.
 pause
 exit /b 1
)
node.exe "%~dp0start.mjs"
if errorlevel 1 pause
