@echo off
rem Crater Derby: starts the small server wifi play needs (unless it is already running) and opens the game in the browser.
rem Needs Node.js (https://nodejs.org). Without it the game opens straight from its file: play on this computer, or link another
rem device directly with the cameras (Play over wifi, Direct).
cd /d "%~dp0"
where node >/dev/null 2>nul
if errorlevel 1 (
  echo Node.js is not installed, so this computer cannot serve the game over wifi.
  echo The game opens from its file instead. To play over wifi through this computer, install Node.js from https://nodejs.org
  start "" "Crater Derby.html"
  pause
  exit /b
)
title Crater Derby server
node tools\serve.js --open
if errorlevel 1 pause
