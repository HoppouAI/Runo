@echo off
setlocal
for %%i in ("%~dp0..") do set "ROOT=%%~fi"
set "KEY=HKCU\Software\Classes"
set "ICON=%ROOT%\apps\web\public\brand\project-file.ico"

if /i "%~1"=="remove" (
  reg delete "%KEY%\Runo.Project" /f >nul 2>nul
  reg delete "%KEY%\.runo" /f >nul 2>nul
  goto refresh
)

reg query "%KEY%\Runo.Project\DefaultIcon" /ve 2>nul | "%SystemRoot%\System32\find.exe" /i "%ICON%" >nul && exit /b 0

reg add "%KEY%\Runo.Project" /ve /d "Runo project" /f >nul
reg add "%KEY%\Runo.Project\DefaultIcon" /ve /d "%ICON%" /f >nul
reg add "%KEY%\Runo.Project\shell\open\command" /ve /d "\"%ROOT%\run.bat\" \"%%1\"" /f >nul
reg add "%KEY%\.runo" /ve /d "Runo.Project" /f >nul

:refresh
ie4uinit.exe -show >nul 2>nul
exit /b 0
