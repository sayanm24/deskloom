@echo off
setlocal
title DeskLoom build
cd /d "%~dp0"
set "LOG=%~dp0build.log"
set "PATH=%PATH%;%USERPROFILE%\.cargo\bin"
echo DeskLoom build started %DATE% %TIME% > "%LOG%"
ver >> "%LOG%"

where node >nul 2>nul || (set "WHY=Node.js is missing. Install it from nodejs.org, then run this again." & goto fail)

rem Rust can be installed without its usual shortcuts, so also look inside the toolchain itself.
where cargo >nul 2>nul && goto haverust
set "TC=%USERPROFILE%\.rustup\toolchains\stable-x86_64-pc-windows-msvc\bin"
if not exist "%TC%\cargo.exe" goto norust
if not exist "%TC%\rustc.exe" goto norust
set "PATH=%TC%;%PATH%"
goto haverust
:norust
echo Rust is needed to build DeskLoom.
choice /M "Install Rust now from its official package"
if errorlevel 2 (set "WHY=Rust is missing. Install it from rustup.rs, then run this again." & goto fail)
winget install --id Rustlang.Rustup -e --accept-package-agreements --accept-source-agreements
where cargo >nul 2>nul || (set "WHY=Rust was installed or updated, but is not visible yet. Close this window and run this again." & goto fail)
:haverust

set "VSW=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
set "VC="
call :findvc
if defined VC goto havevc
echo.
echo Microsoft's C++ Build Tools are needed too. Only the two parts DeskLoom needs, roughly 2-3 GB on disk. Windows will ask for permission.
choice /M "Install the C++ Build Tools now"
if errorlevel 2 (set "WHY=The C++ Build Tools are missing." & goto fail)
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-package-agreements --accept-source-agreements --override "--wait --passive --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.Windows11SDK.22621"
call :findvc
if not defined VC (set "WHY=The C++ Build Tools did not finish installing. Restart the PC and run this again." & goto fail)
:havevc
echo C++ tools: %VC% >> "%LOG%"

call node --version >> "%LOG%" 2>&1
rustc -vV >> "%LOG%" 2>&1

rem A running copy locks the file we are about to replace.
taskkill /IM deskloom.exe /F >nul 2>nul

echo [1/3] Getting packages...
call npm install --no-fund --no-audit >> "%LOG%" 2>&1 || (set "WHY=Getting packages failed." & goto fail)

echo [2/3] Building. The first time takes several minutes. Leave this window open...
call npx tauri build --no-bundle >> "%LOG%" 2>&1 || (set "WHY=The build failed." & goto fail)

echo [3/3] Starting DeskLoom...
start "" "%~dp0src-tauri\target\release\deskloom.exe"
timeout /t 8 /nobreak >nul
tasklist /FI "IMAGENAME eq deskloom.exe" | find /I "deskloom.exe" >nul && (echo RESULT: RUNNING >> "%LOG%" & echo DeskLoom is running. You can close this window.) || (echo RESULT: STARTED BUT CLOSED >> "%LOG%" & echo DeskLoom opened and closed again. Tell Claude.)
pause
exit /b 0

:fail
echo RESULT: FAILED - %WHY% >> "%LOG%"
echo.
echo %WHY%
echo Details are in build.log. Tell Claude, it can read that file.
pause
exit /b 1

:findvc
set "VCF=%TEMP%\deskloom-vc.txt"
type nul > "%VCF%"
if exist "%VSW%" "%VSW%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath > "%VCF%" 2>nul
set /p VC=<"%VCF%"
del "%VCF%" >nul 2>nul
exit /b 0
