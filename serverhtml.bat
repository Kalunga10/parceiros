@echo off
chcp 65001 >nul
title Du'sono - Servidor Web Local

cd /d "%~dp0"

set "PORTA=5500"

where python >nul 2>nul
if %errorlevel% equ 0 (
    echo Iniciando servidor HTTP em http://127.0.0.1:%PORTA%/
    start "" "http://127.0.0.1:%PORTA%/index.html"
    python -m http.server %PORTA% --bind 127.0.0.1
    goto :fim
)

where py >nul 2>nul
if %errorlevel% equ 0 (
    echo Iniciando servidor HTTP em http://127.0.0.1:%PORTA%/
    start "" "http://127.0.0.1:%PORTA%/index.html"
    py -m http.server %PORTA% --bind 127.0.0.1
    goto :fim
)

where npx >nul 2>nul
if %errorlevel% equ 0 (
    echo Python nao encontrado. Iniciando via npx serve na porta %PORTA%...
    start "" "http://127.0.0.1:%PORTA%/index.html"
    npx --yes serve -l %PORTA% .
    goto :fim
)

echo ERRO: Nenhum servidor local encontrado (Python ou Node/npx).
echo Instale o Python e adicione ao PATH para rodar este .bat.
pause

:fim