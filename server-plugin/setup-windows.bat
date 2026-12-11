@echo off
rem Dooms World Engine: sets up the server part (replies that keep going when the phone locks).
rem Double-click this file on the computer SillyTavern runs on. It runs setup.mjs, next to it, with Node.
cd /d "%~dp0"
node setup.mjs %*
if errorlevel 9009 echo Node.js was not found. SillyTavern needs it too: install Node.js, or run this from the same window you start SillyTavern from.
echo.
pause
