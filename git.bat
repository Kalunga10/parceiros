@echo off
chcp 65001 >nul
cd /d "C:\api_dusono_html_parceiro"

set "GIT_EXE=git"
if exist "%ProgramFiles%\Git\cmd\git.exe" set "GIT_EXE=%ProgramFiles%\Git\cmd\git.exe"

set "REMOTE_URL=https://github.com/Kalunga10/parceiros.git"

if not exist ".git" (
  echo === A inicializar repositorio Git ===
  "%GIT_EXE%" init
  "%GIT_EXE%" branch -M main
)

"%GIT_EXE%" remote get-url origin >nul 2>&1
if errorlevel 1 (
  "%GIT_EXE%" remote add origin "%REMOTE_URL%"
) else (
  "%GIT_EXE%" remote set-url origin "%REMOTE_URL%"
)

echo === Estado ===
"%GIT_EXE%" status -s
echo.

set /p "MSG=Mensagem do commit: "
if "%MSG%"=="" set "MSG=atualizacao"

"%GIT_EXE%" add .
"%GIT_EXE%" commit -m "%MSG%"
if errorlevel 1 (
  echo Nada novo para commitar ou commit cancelado.
)

"%GIT_EXE%" push -u origin main
pause