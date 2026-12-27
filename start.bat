@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 자막기
if not exist "%~dp0server.js" goto nozip
where node >nul 2>nul
if errorlevel 1 goto nonode
node server.js --open
echo.
echo   자막기가 종료되었습니다. 위에 오류가 있으면 화면을 캡처해 주세요.
pause
exit /b

:nozip
echo.
echo   압축을 먼저 풀어 주세요.
echo   받은 zip 파일에서 오른쪽 클릭 - "압축 풀기"를 한 뒤, 풀린 폴더의 start.bat 을 실행하세요.
echo.
pause
exit /b

:nonode
echo.
echo   Node.js 가 설치되어 있지 않습니다. 열리는 페이지에서 LTS 버전을 설치한 뒤 다시 실행하세요.
echo.
start "" https://nodejs.org
pause
exit /b
