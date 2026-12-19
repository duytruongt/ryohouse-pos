@echo off
chcp 65001 >nul
cd /d %~dp0
title Ryo House POS - Ban thu tiem in
where node >nul 2>nul
if errorlevel 1 (
  echo Chua co Node.js. Cai Node.js 26 tai https://nodejs.org roi chay lai file nay.
  pause
  exit /b 1
)
where pnpm >nul 2>nul
if errorlevel 1 (
  echo Dang cai pnpm...
  call npm install -g pnpm@10.34.10
)
echo Dang cai thu vien (lan dau hoi lau)...
call pnpm install --frozen-lockfile
if errorlevel 1 ( echo Cai thu vien loi. & pause & exit /b 1 )
echo Dang dong goi...
call pnpm build
if errorlevel 1 ( echo Dong goi loi. & pause & exit /b 1 )
set POS_DATA_DIR=%~dp0data
set POS_WEB_DIR=%~dp0apps\web\dist
set POS_PORT=47820
echo.
echo Ban thu dang chay tai http://127.0.0.1:47820
echo Lan dau: tao cua hang + tai khoan chu. Sau do chay file 2-TAO-DANH-MUC-TIEM-IN.bat
echo Dong cua so nay la tat ban thu.
start "" http://127.0.0.1:47820
node apps\server\dist\main.cjs
pause
