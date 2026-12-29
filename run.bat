@echo off
setlocal
cd /d "%~dp0"
title Runo

set "NODE_DIR=%ProgramFiles%\nodejs"
if exist "%NODE_DIR%\node.exe" set "PATH=%NODE_DIR%;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from https://nodejs.org and run this again.
  pause
  exit /b 1
)

where pnpm >nul 2>nul
if errorlevel 1 (
  where pnpm.cmd >nul 2>nul
  if errorlevel 1 (
    echo pnpm was not found. Run "corepack enable" once, then run this again.
    pause
    exit /b 1
  )
)

set "URL=http://localhost:8787"
set "RUN=npm start"
if /i "%~1"=="server" (
  set "RUNO_SERVER=1"
  title Runo server mode
)
if /i "%~1"=="offload" (
  set "RUNO_SERVER=1"
  title Runo server mode
)
if /i "%~1"=="dev" (
  set "URL=http://localhost:5173"
  set "RUN=npm run dev"
)

set "RUNO_PROJECT="
if /i "%~x1"==".runo" set "RUNO_PROJECT=%~f1"
call "%~dp0scripts\file-type.bat"

where curl >nul 2>nul
if errorlevel 1 set "NOWAIT=1"

if not defined NOWAIT (
  curl.exe -s -o NUL --max-time 2 http://127.0.0.1:8787/api/health
  if not errorlevel 1 (
    if defined RUNO_PROJECT goto project
    echo Runo is already running, opening the browser.
    start "" %URL%
    exit /b 0
  )
)

set "LOCKSTAMP=node_modules\.runo-lock"
if not exist "node_modules" goto install
fc /b pnpm-lock.yaml "%LOCKSTAMP%" >nul 2>nul || goto install
goto installed

:install
echo Installing dependencies, this can take a minute...
call pnpm install || (echo Install failed. & pause & exit /b 1)
copy /y pnpm-lock.yaml "%LOCKSTAMP%" >nul

:installed

if /i not "%~1"=="dev" (
  echo Building the web app...
  call npm run build >nul || (echo The web build failed, run "npm run build" to see why. & pause & exit /b 1)
)

if not defined NOWAIT (
  echo Starting Runo in a new window, the server log lives there.
  start "Runo server" /d "%~dp0" cmd /k "%RUN%"
  echo Waiting for it to come up...
  for /l %%i in (1,1,60) do (
    curl.exe -s -o NUL --max-time 2 http://127.0.0.1:8787/api/health && goto ready
    timeout /t 1 /nobreak >nul
  )
  echo Runo did not answer after a minute, check the server window for errors.
  pause
  exit /b 1
) else (
  echo.
  echo Runo is starting. Leave this window open while you use it.
  echo Press Ctrl+C to stop.
  echo.
  start "" %URL%
  call %RUN%
  pause
  exit /b 0
)

:ready
if defined RUNO_PROJECT goto project
echo Opening %URL%
start "" %URL%
timeout /t 3 /nobreak >nul
exit /b 0

:project
echo Opening the project in Studio...
node scripts\open-project.mjs || (pause & exit /b 1)
exit /b 0
