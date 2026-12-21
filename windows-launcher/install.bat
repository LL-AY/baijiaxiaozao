@echo off
setlocal
set TARGET=%LOCALAPPDATA%\BaiJiaXiaoZao
set APP=%TARGET%\app
echo Installing Baijia Xiaozao desktop app to %TARGET% ...

rem Stop any running copy of the app before updating
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*BaiJiaXiaoZao*' } | Stop-Process -Force -ErrorAction SilentlyContinue"

if not exist "%TARGET%" mkdir "%TARGET%"

rem Clean old launcher / local-server residues
if exist "%TARGET%\web" rmdir /s /q "%TARGET%\web"
if exist "%TARGET%\server" rmdir /s /q "%TARGET%\server"
if exist "%TARGET%\node" rmdir /s /q "%TARGET%\node"
if exist "%TARGET%\profile" rmdir /s /q "%TARGET%\profile"
if exist "%TARGET%\launch.vbs" del /f /q "%TARGET%\launch.vbs"
if exist "%APP%" rmdir /s /q "%APP%"
mkdir "%APP%"

echo Copying app files...
xcopy "%~dp0app" "%APP%" /E /I /Y /Q >nul
copy "%~dp0uninstall.bat" "%TARGET%\uninstall.bat" /Y >nul
copy "%~dp0icon.ico" "%TARGET%\icon.ico" /Y >nul

echo Creating shortcuts...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$app=Join-Path $env:LOCALAPPDATA 'BaiJiaXiaoZao\app'; $ico=Join-Path $env:LOCALAPPDATA 'BaiJiaXiaoZao\icon.ico'; $exe=(Get-ChildItem -LiteralPath $app -Filter *.exe | Select-Object -First 1).FullName; if(-not $exe){exit 1}; $ws=New-Object -ComObject WScript.Shell; $desk=[Environment]::GetFolderPath('Desktop'); $lnk=$ws.CreateShortcut($desk+'\BaiJiaXiaoZao.lnk'); $lnk.TargetPath=$exe; $lnk.WorkingDirectory=$app; $lnk.IconLocation=$ico; $lnk.Description='BaiJia Xiaozao'; $lnk.Save(); $sm=[Environment]::GetFolderPath('StartMenu')+'\Programs'; $lnk2=$ws.CreateShortcut($sm+'\BaiJiaXiaoZao.lnk'); $lnk2.TargetPath=$exe; $lnk2.WorkingDirectory=$app; $lnk2.IconLocation=$ico; $lnk2.Description='BaiJia Xiaozao'; $lnk2.Save()"
if errorlevel 1 (
  echo Failed to create shortcuts.
  pause
  exit /b 1
)

echo.
echo Installed. A desktop shortcut "BaiJiaXiaoZao" now opens the standalone app window.
echo No browser and no local server are needed. Data is stored on the cloud server.
echo Demo account: demo / 123456
echo.
if /i "%~1"=="/quiet" goto :eof
pause
