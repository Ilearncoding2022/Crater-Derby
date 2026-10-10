@echo off
rem Crater Derby, this computer as the server only: starts the small server wifi play needs (unless it is already running) and opens
rem the game in the browser as the server. This computer runs the match and shows it; two other devices (phones, tablets, laptops)
rem scan its code and play each other. Needs Node.js (https://nodejs.org).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed, so this computer cannot serve the game over wifi.
  echo Install Node.js from https://nodejs.org, then try again.
  pause
  exit /b
)
title Crater Derby server
node tools\serve.js --serve
if errorlevel 1 pause
