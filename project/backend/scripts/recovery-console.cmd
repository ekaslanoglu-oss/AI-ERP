@echo off
setlocal
cd /d "%~dp0.."
if "%~1"=="" (
  echo Kurtarma yapilandirma dosyasinin tam yolunu yazin.
  set /p RECOVERY_CONFIG="Dosya: "
) else (
  set "RECOVERY_CONFIG=%~1"
)
node scripts\recovery-console.js "%RECOVERY_CONFIG%"
pause
