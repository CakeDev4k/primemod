# Compila e roda teste.cpp: as contas do deslize, sem janela. O movimento na tela e provado em ../../../timeline-suave (montar.ps1 -Mod -Teste).
param([string] $Saida = "$env:TEMP\mods-suave")
New-Item -ItemType Directory -Force $Saida | Out-Null
$aqui = $PSScriptRoot
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O2 -Wall -Wno-unused-function -static -Wno-macro-redefined -isystem "$aqui\..\..\nativo\compat" -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -target x86_64-w64-mingw32 "$aqui\teste.cpp" -o "$Saida\suave.exe" -lgdi32 -luser32 -ld3d11 -ldxgi -ldcomp
Pop-Location
if ($LASTEXITCODE) { exit 1 }
& "$Saida\suave.exe"
exit $LASTEXITCODE
