@echo off
chcp 65001 >nul
cd /d %~dp0
title Tao danh muc tiem in
echo Chay file nay SAU KHI da tao cua hang + tai khoan chu,
echo va trong luc file 1-CHAY-BAN-THU.bat van dang chay.
set /p POS_USER=Ten dang nhap chu cua hang [admin]: 
if "%POS_USER%"=="" set POS_USER=admin
set /p POS_PASS=Mat khau: 
set POS_URL=http://127.0.0.1:47820
node scripts\seed-printshop.mjs
pause
