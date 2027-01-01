# Compila e roda teste.cpp (o menu do espaco vazio, sem mostrar nada).
param([string] $Saida = "$env:TEMP\mods-inserir")
New-Item -ItemType Directory -Force $Saida | Out-Null
$aqui = $PSScriptRoot
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O1 -Wall -Wno-unused-function -static -Wno-macro-redefined -isystem "$aqui\..\..\nativo\compat" -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -target x86_64-w64-mingw32 "$aqui\teste.cpp" -o "$Saida\inserir.exe" -ladvapi32 -luser32 -lgdi32 -lgdiplus -lole32 -lshell32 -lcomdlg32 -luuid
Pop-Location
if ($LASTEXITCODE) { exit 1 }
& "$Saida\inserir.exe"
exit $LASTEXITCODE
