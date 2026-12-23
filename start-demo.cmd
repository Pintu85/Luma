@echo off
rem Double-click to see Luma with sample data on this PC. Nothing real is contacted or changed.
rem It installs what is missing (asking first), then starts the app and opens it in the browser.
setlocal
cd /d "%~dp0"
title Luma demo
set AGAIN=

where node >nul 2>nul || call :install "Node.js" OpenJS.NodeJS.LTS
dotnet --list-sdks 2>nul | findstr /b "10." >nul || call :install ".NET 10 SDK" Microsoft.DotNet.SDK.10
where sqllocaldb >nul 2>nul || call :localdb
if defined AGAIN goto again

if not exist "backend\Luma.Api\Luma.Api.csproj" (
  where git >nul 2>nul || call :install "Git" Git.Git
  if defined AGAIN goto again
  echo Getting the backend...
  git clone https://github.com/Pintu85/Luma-API.git backend || goto failed
)
if not exist "backend\Luma.Api\Scripts\demo\run-demo.mjs" (
  echo The backend folder is an older version without the sample data. Run "git pull" inside it, then try again.
  goto failed
)
if not exist "node_modules\vite\bin\vite.js" (
  echo Getting the website's packages. This happens only the first time...
  call npm ci || goto failed
)

echo Starting Luma. The first start can take a few minutes...
node "backend\Luma.Api\Scripts\demo\run-demo.mjs" --web %*
if errorlevel 1 goto failed
exit /b 0

:install
set AGAIN=1
echo.
echo %~1 is needed and was not found.
choice /m "Install %~1 now"
if errorlevel 2 exit /b 0
winget install --id %2 -e --source winget
exit /b 0

:localdb
set AGAIN=1
echo.
echo SQL Server LocalDB (the free Microsoft database) is needed and was not found.
echo Your browser will download its installer. Open the downloaded file and follow the steps.
pause
start "" "https://download.microsoft.com/download/3/8/d/38de7036-2433-4207-8eae-06e247e17b25/SqlLocalDB.msi"
exit /b 0

:again
echo.
echo When the installs above are finished, close this window and double-click start-demo.cmd again.
pause
exit /b 1

:failed
echo.
echo Luma did not start. The message above says why.
pause
exit /b 1
