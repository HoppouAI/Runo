@echo off
setlocal
cd /d "%~dp0"
title OpenSuno public

sc.exe query cloudflared >nul 2>nul
if errorlevel 1 (
  echo The cloudflared service is not installed on this PC.
  echo Install the tunnel from the Cloudflare dashboard first, then run this again.
  pause
  exit /b 1
)

sc.exe query cloudflared | find "RUNNING" >nul
if not errorlevel 1 (
  echo The Cloudflare tunnel is already running.
  goto server
)

echo Starting the Cloudflare tunnel, Windows may ask for permission...
net start cloudflared >nul 2>nul
if errorlevel 1 powershell -NoProfile -Command "Start-Process sc.exe -ArgumentList 'start','cloudflared' -Verb RunAs -WindowStyle Hidden -Wait" >nul 2>nul

for /l %%i in (1,1,15) do (
  sc.exe query cloudflared | find "RUNNING" >nul && goto tunnelup
  timeout /t 1 /nobreak >nul
)
echo The tunnel did not start. Open Services, find "cloudflared" and start it, or run this as administrator.
pause
exit /b 1

:tunnelup
echo The Cloudflare tunnel is running.

:server
call "%~dp0run.bat"
