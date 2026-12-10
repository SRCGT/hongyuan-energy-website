@echo off
"%SystemRoot%\System32\chcp.com" 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
set "SYS=%SystemRoot%\System32"
set "PS=%SYS%\WindowsPowerShell\v1.0\powershell.exe"
set "PING=%SYS%\ping.exe"
set "TASKLIST=%SYS%\tasklist.exe"
set "FIND=%SYS%\find.exe"
set "TASKKILL=%SYS%\taskkill.exe"
set "PORT=8936"
set "CPOLAR_EXE=%USERPROFILE%\cpolar.exe"
set "CPOLAR_LOG=%USERPROFILE%\cpolar-last.log"
set "URL_FILE=%USERPROFILE%\cpolar-url.txt"
title 鸿远能源装备集团 · 官网

if "%~1"=="1" set "CLI=1"
if "%~1"=="2" set "CLI=1"
if "%~1"=="0" exit /b 0
if defined CLI if "%~1"=="1" goto local
if defined CLI if "%~1"=="2" goto public

set "TRIES=0"
:menu
cls
echo ============================================================
echo   鸿远能源装备集团 · 官网
echo   项目目录：%CD%
echo ============================================================
echo   1. 本地预览（仅本机访问）
echo   2. 公网展示（cpolar 隧道，任何人可访问）
echo   0. 退出
echo ============================================================
set "PICK="
set /p "PICK=Select [1/2/0]: "
if "%PICK%"=="1" goto local
if "%PICK%"=="2" goto public
if "%PICK%"=="0" exit /b 0
set /a TRIES+=1
if %TRIES% GEQ 5 (
  echo.
  echo 多次输入无效，已退出。
  exit /b 0
)
echo.
echo 输入无效，请重新选择。
"%PING%" -n 2 127.0.0.1 >nul
goto menu

:local
echo.
echo [本地预览] 检查服务...
call :ensure_server
if errorlevel 1 goto fail
if not defined HY_NO_BROWSER start "" "http://127.0.0.1:%PORT%/index.html"
echo.
echo 地址：http://127.0.0.1:%PORT%/index.html
echo 停止：关闭“HY Local Server”窗口即可。
echo.
if defined HY_NO_BROWSER exit /b 0
pause
if defined CLI exit /b 0
goto menu

:public
echo.
echo [公网展示] 检查本地服务...
call :ensure_server
if errorlevel 1 goto fail
echo.
echo [公网展示] 准备 cpolar...
call :find_cpolar
if not defined CPOLAR_EXE (
  echo 未找到 cpolar.exe，请把 cpolar.exe 放到：%USERPROFILE%
  goto fail
)
"%TASKLIST%" /FI "IMAGENAME eq cpolar.exe" 2>nul | "%FIND%" /I "cpolar.exe" >nul
if not errorlevel 1 (
  echo 检测到已有 cpolar 进程，3 秒后关闭（免费版仅允许 1 个在线进程）...
  "%PING%" -n 4 127.0.0.1 >nul
  "%TASKKILL%" /IM cpolar.exe /F >nul 2>nul
  "%PING%" -n 2 127.0.0.1 >nul
)
del /q "%CPOLAR_LOG%" 2>nul
start "cpolar 公网隧道" /min "%SYS%\cmd.exe" /c "%CPOLAR_EXE% http %PORT% -log=stdout > %CPOLAR_LOG% 2>&1"

echo 等待分配公网地址（约 5-15 秒）...
"%PS%" -NoProfile -Command "$log='%CPOLAR_LOG%'; $u=$null; for($i=0;$i -lt 60;$i++){ if(Test-Path $log){ $m=Select-String -Path $log -Pattern 'Tunnel established at (https://[a-z0-9\.]+)' -ErrorAction SilentlyContinue | Select-Object -Last 1; if($m){$u=$m.Matches[0].Groups[1].Value; break} }; Start-Sleep -Milliseconds 500 }; if($u){ Set-Content -LiteralPath '%URL_FILE%' -Value $u -Encoding utf8; Write-Host ''; Write-Host ('  公网地址：' + $u) -ForegroundColor Green; Write-Host ''; if(-not $env:HY_NO_BROWSER){ Start-Process $u }; exit 0 } else { Write-Host '  未能获取公网地址，请查看 cpolar 隧道窗口日志。' -ForegroundColor Red; exit 1 }"
if errorlevel 1 goto fail
echo 关闭“cpolar 公网隧道”窗口即停止公网访问。
echo 本次地址已保存：%URL_FILE%
echo.
if defined HY_NO_BROWSER exit /b 0
pause
if defined CLI exit /b 0
goto menu

:ensure_server
"%PS%" -NoProfile -Command "try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',%PORT%);$c.Close();exit 0}catch{exit 1}"
if not errorlevel 1 exit /b 0
echo       服务未运行，正在启动...
set "NODE_EXE="
"%SYS%\where.exe" node >nul 2>nul
if not errorlevel 1 set "NODE_EXE=node"
if not defined NODE_EXE (
  for /d %%D in ("%LOCALAPPDATA%\Doubao\User Data\sandbox_runtime\bases\*") do (
    if exist "%%D\node\node.exe" set "NODE_EXE=%%D\node\node.exe"
  )
)
if defined NODE_EXE (
  start "HY Local Server" /min "%NODE_EXE%" serve.js %PORT%
  "%PING%" -n 4 127.0.0.1 >nul
  "%PS%" -NoProfile -Command "try{$c=New-Object Net.Sockets.TcpClient;$c.Connect('127.0.0.1',%PORT%);$c.Close();exit 0}catch{exit 1}"
  if not errorlevel 1 exit /b 0
  echo       本地服务启动失败。
  exit /b 1
)
"%SYS%\where.exe" py >nul 2>nul
if not errorlevel 1 (
  start "HY Local Server" /min "%SYS%\cmd.exe" /c "py -m http.server %PORT%"
  "%PING%" -n 4 127.0.0.1 >nul
  exit /b 0
)
"%SYS%\where.exe" python >nul 2>nul
if not errorlevel 1 (
  start "HY Local Server" /min "%SYS%\cmd.exe" /c "python -m http.server %PORT%"
  "%PING%" -n 4 127.0.0.1 >nul
  exit /b 0
)
echo       未找到 Node.js 或 Python，请先安装 Node.js。
exit /b 1

:find_cpolar
set "CPOLAR_EXE="
if exist "%USERPROFILE%\cpolar.exe" set "CPOLAR_EXE=%USERPROFILE%\cpolar.exe"
if not defined CPOLAR_EXE if exist "%~dp0cpolar.exe" set "CPOLAR_EXE=%~dp0cpolar.exe"
if not defined CPOLAR_EXE (
  "%SYS%\where.exe" cpolar >nul 2>nul
  if not errorlevel 1 set "CPOLAR_EXE=cpolar"
)
exit /b 0

:fail
echo.
echo 操作未完成，请按上面的提示排查后重试。
echo.
if defined HY_NO_BROWSER exit /b 1
pause
if defined CLI exit /b 1
goto menu
