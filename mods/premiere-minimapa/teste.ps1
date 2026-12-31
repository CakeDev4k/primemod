# Compila e roda teste.cpp (sem o Premiere).
param([string] $Saida = "$env:TEMP\mods-minimapa")
New-Item -ItemType Directory -Force $Saida | Out-Null
$aqui = $PSScriptRoot
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O1 -Wall -Wno-unused-function -static -Wno-macro-redefined -isystem "$aqui\..\..\nativo\compat" -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -municode -target x86_64-w64-mingw32 "$aqui\teste.cpp" -o "$Saida\minimapa.exe" -lgdi32 -luser32 -lgdiplus -lole32
Pop-Location
if ($LASTEXITCODE) { exit 1 }
& "$Saida\minimapa.exe" $Saida $aqui
exit $LASTEXITCODE
