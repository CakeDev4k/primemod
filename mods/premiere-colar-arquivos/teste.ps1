# Compila e roda teste.cpp (numa area de transferencia so do teste).
param([string] $Saida = "$env:TEMP\mods-colar-arquivos")
New-Item -ItemType Directory -Force $Saida | Out-Null
$aqui = $PSScriptRoot
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O1 -Wall -Wno-unused-function -static -Wno-macro-redefined -isystem "$aqui\..\..\nativo\compat" -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -target x86_64-w64-mingw32 "$aqui\teste.cpp" -o "$Saida\colar-arquivos.exe" -ladvapi32 -luser32 -lgdi32 -lgdiplus -lole32 -lshell32
Pop-Location
if ($LASTEXITCODE) { exit 1 }
& "$Saida\colar-arquivos.exe" $Saida
exit $LASTEXITCODE
