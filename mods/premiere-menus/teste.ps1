# Compila e roda teste.cpp (o menu do clipe arrumado e desenhado, sem mostrar nada na tela).
param([string] $Saida = "$env:TEMP\mods-menus")
New-Item -ItemType Directory -Force $Saida | Out-Null
$aqui = $PSScriptRoot
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O1 -Wall -Wno-unused-function -static -Wno-macro-redefined -isystem "$aqui\..\..\nativo\compat" -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -target x86_64-w64-mingw32 "$aqui\teste.cpp" -o "$Saida\menus.exe" -lgdi32 -ldwmapi -lmsimg32 -lgdiplus -luser32 -lshell32
Pop-Location
if ($LASTEXITCODE) { exit 1 }
$dic = Get-ChildItem "C:\Program Files\Adobe\Adobe Premiere Pro 20*\Dictionaries" -Directory -ErrorAction SilentlyContinue | Select-Object -Last 1
& "$Saida\menus.exe" $Saida @(if ($dic) { $dic.FullName })
exit $LASTEXITCODE
