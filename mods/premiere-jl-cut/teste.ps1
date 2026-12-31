# Compila e roda teste.cpp (uma timeline de mentira, atras das outras janelas).
param([string] $Saida = "$env:TEMP\mods-jl-cut")
New-Item -ItemType Directory -Force $Saida | Out-Null
$aqui = $PSScriptRoot
Push-Location 'C:\Program Files\Windhawk\Compiler'
& .\bin\clang++.exe -std=c++23 -O1 -Wall -Wno-unused-function -static -Wno-macro-redefined -isystem "$aqui\..\..\nativo\compat" -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -DNTDDI_VERSION=0x0A000008 -target x86_64-w64-mingw32 "$aqui\teste.cpp" -o "$Saida\jlcut.exe" -lgdi32 -lversion -ladvapi32 -luser32
Pop-Location
if ($LASTEXITCODE) { exit 1 }
# Uma escala por processo, lado a lado.
$ps = '1', '1.25', '1.5', '1.75', '2' | ForEach-Object { Start-Process "$Saida\jlcut.exe" $_ -NoNewWindow -PassThru -RedirectStandardOutput "$Saida\$_.txt" }
$ps | ForEach-Object { $null = $_.Handle; $_.WaitForExit() }
Get-Content "$Saida\*.txt"
exit ($ps | Measure-Object ExitCode -Sum).Sum
