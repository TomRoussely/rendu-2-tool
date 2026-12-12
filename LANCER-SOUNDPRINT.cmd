@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Installez Node.js 24 depuis https://nodejs.org puis relancez ce fichier.
  pause
  exit /b 1
)
if not exist "out\index.html" (
  echo Installation du projet. Une connexion Internet est necessaire la premiere fois.
  call npm ci
  if errorlevel 1 goto :failed
  set "NODE_ENV=production"
  call npm run build
  if errorlevel 1 goto :failed
)
node scripts\serve-static.mjs --open
if errorlevel 1 goto :failed
exit /b 0
:failed
echo Le lancement a echoue. Envoyez une capture de cette fenetre.
pause
exit /b 1
