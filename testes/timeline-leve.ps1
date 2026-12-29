# Compila o mod da timeline como o Windhawk compila e o compara com o Windows.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$comp = 'C:\Program Files\Windhawk\Compiler'
$clang = "$comp\bin\clang++.exe"
$lib = Get-ChildItem 'C:\Program Files\Windhawk\Engine\*\64\windhawk.lib' | Select-Object -Last 1
$out = Join-Path ([IO.Path]::GetTempPath()) 'timeline-leve-testes'
New-Item -ItemType Directory -Force $out | Out-Null
$def = '-DUNICODE','-D_UNICODE','-DWINVER=0x0A00','-D_WIN32_WINNT=0x0A00','-DNTDDI_VERSION=0x0A000008','-D__USE_MINGW_ANSI_STDIO=0','-DWH_MOD'
$mod = @('-std=c++23','-O2','-shared') + $def + @('-DWH_MOD_ID=L"premiere-timeline-leve"','-DWH_MOD_VERSION=L"0.3.0"',$lib.FullName,'-x','c++',"$raiz\nativo\mods\premiere-timeline-leve.wh.cpp",'-include','windhawk_api.h','-target','x86_64-w64-mingw32','-Wl,--export-all-symbols','-o',"$out\mod.dll",'-lgdi32','-lversion','-ladvapi32','-Wall','-Wextra')
$teste = @('-std=c++23','-O2') + $def + @("$PSScriptRoot\timeline-leve.cpp",'-target','x86_64-w64-mingw32','-static','-o',"$out\leve.exe",'-lgdi32','-lversion','-ladvapi32','-luser32','-Wall','-Wextra','-Wno-macro-redefined')
$falhou = @($mod, $teste) | ForEach-Object -Parallel {
    Set-Location $using:comp
    $saida = & $using:clang @_ 2>&1 | ForEach-Object { "$_" }
    if ($LASTEXITCODE) { $saida }
}
if ($falhou) { Write-Host ($falhou -join "`n"); throw 'nao compilou' }
& "$out\leve.exe"
if ($LASTEXITCODE) { throw 'o mod difere do Windows' }
