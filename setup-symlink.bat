@echo off
setlocal

:: ============================================
:: Mods - instalacao de desenvolvimento
:: Liga esta pasta ao Premiere por JUNCAO em %APPDATA%, como o Cut Prime e o
:: PrimeSFX: nao precisa de administrador, e o painel le o codigo direto daqui.
:: ============================================

set "SOURCE=%~dp0"
set "EXTENSION_ID=com.threshold.modspremiere"
set "TARGET_DIR=%APPDATA%\Adobe\CEP\extensions"
set "TARGET=%TARGET_DIR%\%EXTENSION_ID%"
set "MANIFEST=%SOURCE%CSXS\manifest.xml"

if "%SOURCE:~-1%"=="\" set "SOURCE=%SOURCE:~0,-1%"

echo.
echo  Mods - instalacao de desenvolvimento
echo  ==========================================
echo  Origem:  %SOURCE%
echo  Destino: %TARGET%
echo.

if not exist "%MANIFEST%" (
    echo  [ERRO] Manifesto nao encontrado: %MANIFEST%
    pause
    exit /b 1
)

findstr /C:"ExtensionBundleId=""%EXTENSION_ID%""" "%MANIFEST%" >nul 2>&1
if %errorlevel% neq 0 (
    echo  [ERRO] O manifesto nao declara %EXTENSION_ID%.
    pause
    exit /b 1
)

if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

if exist "%TARGET%" (
    echo  Removendo a ligacao anterior...
    rmdir "%TARGET%" 2>nul
    if exist "%TARGET%" (
        echo  [ERRO] %TARGET% e uma pasta de verdade, nao uma ligacao.
        echo         Apague-a a mao antes: ela pode ser uma instalacao de cliente.
        pause
        exit /b 1
    )
)

mklink /J "%TARGET%" "%SOURCE%"
if %errorlevel% neq 0 (
    echo  [ERRO] Falha ao criar a juncao.
    pause
    exit /b 1
)

:: Painel sem assinatura so carrega com o modo de depuracao do CEP ligado.
for %%V in (9 10 11 12 13) do reg add "HKCU\Software\Adobe\CSXS.%%V" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul

echo.
echo  [OK] Instalado. Reinicie o Premiere e abra:
echo       Janela ^> Extensoes ^> Mods
echo.
pause
endlocal
