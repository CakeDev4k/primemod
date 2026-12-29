# Compila e roda testes/grafico.cpp (o grafico numa janela fora da tela).
param([string] $Saida = "$env:TEMP\mods-grafico")
New-Item -ItemType Directory -Force $Saida | Out-Null
$aqui = $PSScriptRoot
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O1 -Wall -Wno-unused-function -static -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -target x86_64-w64-mingw32 "$aqui\grafico.cpp" -o "$Saida\grafico.exe" -ld2d1 -ldwrite -lgdi32 -ladvapi32 -luser32
Pop-Location
if ($LASTEXITCODE) { exit 1 }
& "$Saida\grafico.exe" $Saida
exit $LASTEXITCODE
