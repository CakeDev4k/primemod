# Compila e roda teste.cpp (o grafico numa janela fora da tela).
param([string] $Saida = "$env:TEMP\mods-grafico")
New-Item -ItemType Directory -Force $Saida | Out-Null
$aqui = $PSScriptRoot
# Para na hora em que uma conta parte de ponteiro nulo. Com ela o compilador pode apagar a conferência de antes, e só na montagem que vai para
# o cliente: foi assim que o mod caía ao clicar no Effect Controls, e nenhum teste via.
$nulo = '-fsanitize=pointer-overflow', '-fsanitize-trap=pointer-overflow'
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O1 $nulo -Wall -Wno-unused-function -static -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -target x86_64-w64-mingw32 "$aqui\teste.cpp" -o "$Saida\grafico.exe" -ld2d1 -ldwrite -lgdi32 -ladvapi32 -lversion -luser32
Pop-Location
if ($LASTEXITCODE) { exit 1 }
& "$Saida\grafico.exe" $Saida
exit $LASTEXITCODE
