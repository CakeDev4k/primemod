# Compila e roda testes/memoria.cpp. Usa ~1,3 GB por alguns segundos.
param([string] $Saida = "$env:TEMP\mods-memoria")
New-Item -ItemType Directory -Force $Saida | Out-Null
$aqui = $PSScriptRoot
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O2 -Wall -Wno-unused-function -static -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -target x86_64-w64-mingw32 "$aqui\memoria.cpp" -o "$Saida\memoria.exe" -lpsapi -ladvapi32 -luser32
Pop-Location
if ($LASTEXITCODE) { exit 1 }
& "$Saida\memoria.exe"
exit $LASTEXITCODE
