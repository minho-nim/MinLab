@echo off
setlocal DisableDelayedExpansion
powershell.exe -NoProfile -File "%~dp0MinFolder-graphics-diagnostic.ps1" -AppPath "%~1"
set "diagnostic_exit=%errorlevel%"
if not "%MINFOLDER_DIAGNOSTIC_NO_PAUSE%"=="1" pause
exit /b %diagnostic_exit%
