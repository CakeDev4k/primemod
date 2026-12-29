# Compila e roda testes/aninhar.cpp (a faixa numa janela fora da tela).
param([string] $Saida = "$env:TEMP\mods-aninhar-$PID")
New-Item -ItemType Directory -Force $Saida | Out-Null
# Pedido que sobrou de uma rodada que falhou seria lido como o desta.
Remove-Item "$Saida\ThresholdMods\pedidos\*" -ErrorAction SilentlyContinue
$aqui = $PSScriptRoot
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O1 -Wall -Wno-unused-function -static -municode -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -target x86_64-w64-mingw32 "$aqui\aninhar.cpp" -o "$Saida\aninhar.exe" -ld2d1 -ldwrite -ldwmapi -lgdi32 -ladvapi32 -luser32
Pop-Location
if ($LASTEXITCODE) { exit 1 }
& "$Saida\aninhar.exe" $Saida "$aqui\..\bin"
exit $LASTEXITCODE
