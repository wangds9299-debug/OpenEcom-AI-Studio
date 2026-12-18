@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==================================================
echo   OpenEcom AI Studio - Windows Single-File Builder
echo ==================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\package.ps1"
if errorlevel 1 (
    echo.
    echo [FAILED] Build failed. Close any running OpenEcom AI Studio window and retry.
    pause
    exit /b 1
)
echo.
pause
