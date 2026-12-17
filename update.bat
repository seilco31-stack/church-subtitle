@echo off
chcp 65001 >nul
cd /d %~dp0
echo.
echo   자막기 업데이트를 받습니다...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
 "$ErrorActionPreference='Stop';" ^
 "$u='https://github.com/seilco31-stack/church-subtitle/archive/refs/heads/main.zip';" ^
 "$t=Join-Path $env:TEMP ('jamakgi_'+[guid]::NewGuid());" ^
 "New-Item -ItemType Directory -Path $t | Out-Null;" ^
 "$z=Join-Path $t 'u.zip';" ^
 "try{ Invoke-WebRequest -Uri $u -OutFile $z -UseBasicParsing }catch{ Write-Host '  인터넷에 연결되지 않았거나 주소를 열 수 없습니다.' -f Red; exit 1 };" ^
 "Expand-Archive -Path $z -DestinationPath $t -Force;" ^
 "$src=Get-ChildItem -Path $t -Directory | Select-Object -First 1;" ^
 "if(-not $src){ Write-Host '  받은 파일이 올바르지 않습니다.' -f Red; exit 1 };" ^
 "Get-ChildItem -Path $src.FullName -Force | Where-Object { $_.Name -ne 'data' } | ForEach-Object { Copy-Item $_.FullName -Destination (Get-Location) -Recurse -Force };" ^
 "Remove-Item $t -Recurse -Force;" ^
 "Write-Host ('  최신 버전으로 업데이트했습니다. 버전 ' + (Get-Content .\VERSION -ErrorAction SilentlyContinue)) -f Green"
echo.
echo   끝났습니다. start.bat 으로 자막기를 다시 켜 주세요.
echo   (찬양, 예배순서, 설정은 그대로 남아 있습니다)
echo.
pause
