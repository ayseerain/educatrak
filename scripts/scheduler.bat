@echo off
setlocal
if "%~1"=="" (
  echo Usage: scheduler.bat install^|status^|remove [-PhpPath C:\path\to\php.exe] [-DryRun]
  exit /b 2
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scheduler.ps1" -Action "%~1" %2 %3 %4 %5 %6 %7
exit /b %ERRORLEVEL%
