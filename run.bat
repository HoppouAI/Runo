@echo off
setlocal
cd /d "%~dp0"
title OpenSuno

set "NODE_DIR=%ProgramFiles%\nodejs"
if exist "%NODE_DIR%\node.exe" set "PATH=%NODE_DIR%;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from https://nodejs.org and run this again.
  pause
  exit /b 1
)

set "PNPM=pnpm"
where pnpm >nul 2>nul
if errorlevel 1 (
  where pnpm.cmd >nul 2>nul
  if errorlevel 1 (
    if exist "%NODE_DIR%\pnpm.cmd" (
      set "PNPM=%NODE_DIR%\pnpm.cmd"
    ) else (
      echo pnpm was not found. Run "corepack enable" once, then run this again.
      pause
      exit /b 1
    )
  ) else (
    set "PNPM=pnpm.cmd"
  )
)

where curl >nul 2>nul
if errorlevel 1 set "NOWAIT=1"

if not defined NOWAIT (
  curl.exe -s -o NUL --max-time 2 http://127.0.0.1:8787/api/health
  if not errorlevel 1 (
    echo OpenSuno is already running, opening the browser.
    start "" http://localhost:5173
    exit /b 0
  )
)

if not exist "node_modules" (
  echo Installing dependencies, this only happens once...
  call "%PNPM%" install || (echo Install failed. & pause & exit /b 1)
)

if not defined NOWAIT (
  echo Starting OpenSuno in a new window, the server log lives there.
  start "OpenSuno server" /d "%~dp0" cmd /k ""%PNPM%" dev"
  echo Waiting for it to come up...
  for /l %%i in (1,1,60) do (
    curl.exe -s -o NUL --max-time 2 http://127.0.0.1:8787/api/health && goto ready
    timeout /t 1 /nobreak >nul
  )
) else (
  echo.
  echo OpenSuno is starting. Leave this window open while you use it.
  echo Press Ctrl+C to stop.
  echo.
  start "" http://localhost:5173
  call "%PNPM%" dev
  pause
  exit /b 0
)

:ready
echo Opening http://localhost:5173
start "" http://localhost:5173
timeout /t 3 /nobreak >nul
exit /b 0
