@echo off
title Low-Water Crop and Sowing Planner
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this file again.
  pause
  exit /b 1
)
if not exist package.json (
  echo package.json not found. Put this file in the project folder you downloaded from Lovable, next to package.json.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Installing packages, this takes a few minutes the first time...
  call npm install
  if errorlevel 1 (
    echo npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
echo Starting the app. Open the address shown below ^(usually http://localhost:5173^).
call npm run dev
pause
