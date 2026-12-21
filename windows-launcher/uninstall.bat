@echo off
setlocal
set TARGET=%LOCALAPPDATA%\BaiJiaXiaoZao
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*BaiJiaXiaoZao*' } | Stop-Process -Force -ErrorAction SilentlyContinue; Remove-Item ([Environment]::GetFolderPath('Desktop')+'\BaiJiaXiaoZao.lnk') -Force -ErrorAction SilentlyContinue; Remove-Item ([Environment]::GetFolderPath('StartMenu')+'\Programs\BaiJiaXiaoZao.lnk') -Force -ErrorAction SilentlyContinue"
if exist "%TARGET%" rmdir /s /q "%TARGET%"
echo Uninstalled Baijia Xiaozao.
pause
