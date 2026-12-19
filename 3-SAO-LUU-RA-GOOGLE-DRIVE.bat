@echo off
chcp 65001 >nul
cd /d %~dp0
title Ryo House POS - Sao luu ra Google Drive
set "SRC=%~dp0data\backups"
if not exist "%SRC%\*.phbak" (
  echo Chua co file sao luu nao trong data\backups.
  echo Hay mo phan mem, vao Cai dat - Sao luu va khoi phuc - Tao sao luu ngay, roi chay lai file nay.
  pause
  exit /b 1
)
set "DEST="
if exist "G:\My Drive\" set "DEST=G:\My Drive\HOLO-POS-Backup"
if not defined DEST if exist "%USERPROFILE%\Google Drive\My Drive\" set "DEST=%USERPROFILE%\Google Drive\My Drive\HOLO-POS-Backup"
if not defined DEST if exist "%USERPROFILE%\Google Drive\" set "DEST=%USERPROFILE%\Google Drive\HOLO-POS-Backup"
if not defined DEST if exist "%USERPROFILE%\My Drive\" set "DEST=%USERPROFILE%\My Drive\HOLO-POS-Backup"
if not defined DEST if exist "%USERPROFILE%\OneDrive\" set "DEST=%USERPROFILE%\OneDrive\HOLO-POS-Backup"
if not defined DEST (
  echo Khong tim thay thu muc Google Drive/OneDrive tren may nay.
  set /p DEST=Nhap duong dan thu muc sao luu ngoai (vd D:\SaoLuuPOS): 
)
if not defined DEST ( echo Chua nhap duong dan. & pause & exit /b 1 )
if not exist "%DEST%" mkdir "%DEST%"
copy /y "%SRC%\*.phbak" "%DEST%\" >nul
if errorlevel 1 ( echo Sao chep loi. Kiem tra lai duong dan: %DEST% & pause & exit /b 1 )
echo Da sao chep tat ca file sao luu sang:
echo %DEST%
echo Google Drive se tu dong bo len dam may. May hu van con ban nay de khoi phuc.
echo Meo: trong phan mem, Cai dat - Sao luu va khoi phuc - Thu muc sao luu ngoai,
echo chon dung thu muc tren de phan mem tu sao luu ra do, khoi bam file nay nua.
pause
