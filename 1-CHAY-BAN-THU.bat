@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Ryo House POS - Quan ban hang
if exist "%~dp0runtime\node.exe" set "PATH=%~dp0runtime;%PATH%"
setlocal EnableDelayedExpansion
where node >nul 2>nul
if errorlevel 1 call :tim_node
where node >nul 2>nul
if errorlevel 1 (
  echo Chua thay Node.js tren may nay.
  echo Da tim trong thu muc cai dat Windows ghi lai va cac noi cai Node pho bien.
  echo Cai Node.js 26 tai https://nodejs.org roi chay lai file nay.
  echo Neu vua cai xong ma van bao vay, chup man hinh nay gui em.
  pause
  exit /b 1
)
for /f "tokens=*" %%v in ('node -v') do echo Node.js %%v
where pnpm >nul 2>nul
if errorlevel 1 (
  echo Dang cai pnpm...
  call npm install -g pnpm@10.34.10
)
:chay
if exist ".update-pending" goto :dong_goi
if exist "apps\server\dist\main.cjs" if exist "apps\web\dist\index.html" if exist "node_modules" goto :mo
:dong_goi
echo Dang cai thu vien (lan dau hoi lau)...
call pnpm install --frozen-lockfile
if errorlevel 1 ( echo Cai thu vien loi. & pause & exit /b 1 )
echo Dang dong goi...
call pnpm build
if errorlevel 1 ( echo Dong goi loi. & pause & exit /b 1 )
if exist ".update-pending" del ".update-pending"
:mo
set POS_DATA_DIR=%~dp0data
set POS_WEB_DIR=%~dp0apps\web\dist
set POS_PORT=47820
echo.
echo Ban thu dang chay tai http://127.0.0.1:47820
echo Lan dau: tao cua hang + tai khoan chu, roi tu them mat hang cua quan.
echo Dong cua so nay la tat phan mem, sao luu se tu chep ra Google Drive/OneDrive.
start /b powershell -NoProfile -Command "for($i=0;$i -lt 60;$i++){try{$r=Invoke-WebRequest -UseBasicParsing http://127.0.0.1:47820/ -TimeoutSec 2; if($r.StatusCode -eq 200){Start-Process 'http://127.0.0.1:47820'; break}}catch{Start-Sleep -Milliseconds 500}}"
node apps\server\dist\main.cjs
if errorlevel 42 ( echo Da cap nhat ban moi, dang khoi dong lai... & goto :chay )

echo.
echo Dang sao luu ra Google Drive/OneDrive...
set "SRC=%~dp0data\backups"
if not exist "%SRC%\*.phbak" ( echo Chua co file sao luu, bo qua. & goto :xong )
set "DEST="
if exist "G:\My Drive\" set "DEST=G:\My Drive\Ryo-House-POS-Backup"
if not defined DEST if exist "%USERPROFILE%\Google Drive\My Drive\" set "DEST=%USERPROFILE%\Google Drive\My Drive\Ryo-House-POS-Backup"
if not defined DEST if exist "%USERPROFILE%\Google Drive\" set "DEST=%USERPROFILE%\Google Drive\Ryo-House-POS-Backup"
if not defined DEST if exist "%USERPROFILE%\OneDrive\" set "DEST=%USERPROFILE%\OneDrive\Ryo-House-POS-Backup"
if not defined DEST ( echo Khong tim thay Google Drive/OneDrive, bo qua sao luu ngoai. & goto :xong )
if not exist "%DEST%" mkdir "%DEST%"
copy /y "%SRC%\*.phbak" "%DEST%\" >nul
if errorlevel 1 ( echo Sao luu ra ngoai loi. ) else ( echo Da sao luu ra: %DEST% )
:xong
pause
exit /b 0

:tim_node
for %%K in ("HKLM\SOFTWARE\Node.js" "HKCU\SOFTWARE\Node.js" "HKLM\SOFTWARE\WOW6432Node\Node.js") do for /f "tokens=2*" %%A in ('reg query %%K /v InstallPath 2^>nul') do if exist "%%B\node.exe" ( set "PATH=%%B;!PATH!" & goto :eof )
for %%D in ("C:\Program Files\nodejs" "C:\Program Files (x86)\nodejs" "%LOCALAPPDATA%\Programs\nodejs" "C:\nodejs" "C:\nvm4w\nodejs" "%USERPROFILE%\scoop\apps\nodejs\current" "%LOCALAPPDATA%\Volta\bin") do if exist "%%~D\node.exe" ( set "PATH=%%~D;!PATH!" & goto :eof )
for /d %%D in ("%APPDATA%\nvm\v*") do if exist "%%~D\node.exe" ( set "PATH=%%~D;!PATH!" & goto :eof )
for /d %%D in ("%LOCALAPPDATA%\fnm\node-versions\v*\installation") do if exist "%%~D\node.exe" ( set "PATH=%%~D;!PATH!" & goto :eof )
for /d %%D in ("%USERPROFILE%\.local\share\fnm\node-versions\v*\installation") do if exist "%%~D\node.exe" ( set "PATH=%%~D;!PATH!" & goto :eof )
goto :eof
