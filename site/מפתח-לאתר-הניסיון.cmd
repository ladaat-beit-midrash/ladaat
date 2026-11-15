@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0set-gemini.ps1" -Staging
pause
