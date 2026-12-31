@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || goto folder_error
if not exist "workbench\server.js" goto folder_error
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto node_error

echo Starting HOVLEM Workbench on this computer.
echo Keep this window open. Press Ctrl+C to stop.
node workbench/server.js --open
if errorlevel 1 goto start_error
exit /b 0

:folder_error
echo Extract the entire repository and run this file from its root folder.
goto failed

:node_error
echo Node.js 24 or later is required. Install it from https://nodejs.org/
echo Open a new terminal or double-click this file again after installation.
goto failed

:start_error
echo HOVLEM could not start. Check the error above.
echo For EADDRINUSE, stop the existing server or set HOVLEM_PORT to a free port.

:failed
pause
exit /b 1
