@echo off
setlocal
cd /d "%~dp0"

title STEPCONE 2027 - Local Dev Server

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH.
    echo Please install Node.js from https://nodejs.org/ and try again.
    pause
    exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npm is not found in PATH.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
)

echo.
echo Starting STEPCONE 2027 locally...
echo URL: http://localhost:5173/stepcone/
echo Press Ctrl+C to stop the server.
echo.

call npm run dev -- --open
if errorlevel 1 (
    echo.
    echo [ERROR] Dev server exited with an error.
    pause
    exit /b 1
)
