@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0chm-studio-window.ps1" %*
if errorlevel 1 pause
