@echo off
rem Siteyi ve yonetim panelini baslatir. Cift tiklayin; pencere acik kaldigi surece site calisir.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js bulunamadi. https://nodejs.org adresinden kurun. & pause & exit /b 1)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:8080/"
node server.js
pause
