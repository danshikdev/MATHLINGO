@echo off
rem Double-click to start the project on Windows.
rem Options: start.bat -Check | -Prod | -Test | -ResetDb | -NoBrowser | -NoInstall
setlocal
cd /d "%~dp0"
chcp 65001 >nul
where powershell >nul 2>nul || (echo PowerShell not found. & pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launcher.ps1" %*
set "CODE=%ERRORLEVEL%"
if not "%CODE%"=="0" (
  echo.
  echo Something went wrong - read the messages above.
)
pause
exit /b %CODE%
