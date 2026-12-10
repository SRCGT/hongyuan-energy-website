@echo off
"%SystemRoot%\System32\chcp.com" 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
set "SYS=%SystemRoot%\System32"
set "PS=%SYS%\WindowsPowerShell\v1.0\powershell.exe"
set "PING=%SYS%\ping.exe"
set "PORT=8936"
set "SITE_URL=https://srcgt.github.io/hongyuan-energy-website/"
title 鸿远能源装备集团 · 官网

if "%~1"=="1" set "CLI=1"
if "%~1"=="2" set "CLI=1"
if "%~1"=="0" exit /b 0
if defined CLI if "%~1"=="1" goto local
if defined CLI if "%~1"=="2" goto online

set "TRIES=0"
:menu
cls
echo ============================================================
echo   鸿远能源装备集团 · 官网
echo   项目目录：%CD%
echo ============================================================
echo   1. 本地预览（仅本机访问）
echo   2. 在线地址（GitHub Pages，任何人可访问）
echo   0. 退出
echo ============================================================
set "PICK="
set /p "PICK=Select [1/2/0]: "
if "%PICK%"=="1" goto local
if "%PICK%"=="2" goto online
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

:online
echo.
echo [在线地址] %SITE_URL%
echo 站点已托管在 GitHub Pages，推送 main 后自动更新，地址固定不变。
if not defined HY_NO_BROWSER start "" "%SITE_URL%"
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

:fail
echo.
echo 操作未完成，请按上面的提示排查后重试。
echo.
if defined HY_NO_BROWSER exit /b 1
pause
if defined CLI exit /b 1
goto menu
