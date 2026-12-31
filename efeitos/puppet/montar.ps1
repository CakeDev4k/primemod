# Monta o efeito do Puppet e os testes dele. Precisa do Visual Studio (C++), do Windows SDK (dxc) e dos
# SDKs da Adobe (After e Premiere) em C:\Dev ou <perfil>\Dev. Nada deles entra neste projeto: a licença deixa
# usar, não redistribuir.
#   pwsh montar.ps1 [-Alvo teste,gpu,aex]       saída em bin\efeito, fora do git
param([ValidateSet('teste', 'gpu', 'aex')] [string[]] $Alvo = @('teste', 'gpu', 'aex'))
$ErrorActionPreference = 'Stop'
$aqui = $PSScriptRoot
$sai = [IO.Path]::GetFullPath("$aqui\..\..\bin\efeito")
New-Item -ItemType Directory -Force "$sai\obj", "$sai\gen" | Out-Null
$vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$vs) { throw 'Falta o Visual Studio com C++' }
$dev = @('C:\Dev', "$env:USERPROFILE\Dev") | Where-Object { Test-Path $_ }
function Achar($pasta, $arquivo) {
  $f = $dev | ForEach-Object { Get-ChildItem "$_\$pasta" -Recurse -Depth 5 -Filter $arquivo -ErrorAction SilentlyContinue } | Sort-Object FullName -Descending | Select-Object -First 1
  if (!$f) { throw "Falta o SDK: nao achei $arquivo em $pasta" }
  $f.DirectoryName
}
$c = '/nologo /std:c++17 /O2 /Oi /fp:precise /MT /EHsc /W4 /GS /guard:cf /Brepro /utf-8 /DNOMINMAX /D_CRT_SECURE_NO_WARNINGS'
$l = '/DYNAMICBASE /NXCOMPAT /HIGHENTROPYVA /GUARD:CF /Brepro /INCREMENTAL:NO'
$nucleo = 'src\malha.cpp src\cpu.cpp src\preparo.cpp'
$linhas = @('@echo off', "call `"$vs\VC\Auxiliary\Build\vcvars64.bat`" >nul 2>nul || exit /b 1", 'cd /d "%~dp0..\..\efeitos\puppet"', 'set S=..\..\bin\efeito')
function Rodar($nome, $cmds) {
  $t = $linhas + ($cmds | ForEach-Object { $_; 'if errorlevel 1 exit /b 1' })
  [IO.File]::WriteAllLines("$sai\$nome.cmd", $t, [Text.Encoding]::Default)
  & cmd.exe /d /c "$sai\$nome.cmd"
  if ($LASTEXITCODE) { throw "Nao montou: $nome" }
  Write-Host "ok $nome"
}
function Kernels {
  $dxc = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10*\x64\dxc.exe" | Sort-Object FullName -Descending | Select-Object -First 1
  if (!$dxc) { throw 'Falta o dxc do Windows SDK' }
  foreach ($k in 'PupDeforma', 'PupSilhueta') { "`"$($dxc.FullName)`" -nologo -T cs_6_0 -E $k -Gis -O3 -WX -Qstrip_debug -Qstrip_reflect -Fo %S%\gen\$k.dxil src\puppet.hlsl" }
  "cl $c ferramentas\gerar.cpp src\gpu_api.cpp /Fo%S%\obj\ /Fe%S%\gen\gerar.exe /link $l d3d12.lib dxgi.lib"
  '%S%\gen\gerar.exe src\puppet.cl %S%\gen %S%\gen\kernels_gen.h'
}
if ('teste' -in $Alvo) { Rodar 'teste' @("cl $c $nucleo teste\teste.cpp /Fo%S%\obj\ /Fe%S%\teste.exe /link $l") }
if ('gpu' -in $Alvo -or 'aex' -in $Alvo) { Rodar 'kernels' (Kernels) }
if ('gpu' -in $Alvo) { Rodar 'gpu' @("cl $c /I%S%\gen $nucleo src\gpu.cpp src\gpu_api.cpp teste\placas.cpp /Fo%S%\obj\ /Fe%S%\placas.exe /link $l d3d12.lib dxgi.lib") }
if ('aex' -in $Alvo) {
  $ae = Achar 'AfterEffectsSDK' 'AE_Effect.h'; $pr = Achar 'PremiereSDK' 'PrSDKGPUFilter.h'; $pipl = Achar 'AfterEffectsSDK' 'PiPLtool.exe'
  $ut = Achar 'PremiereSDK' 'PrGPUFilterModule.h'; $au = Achar 'AfterEffectsSDK' 'Param_Utils.h'
  # Os do Premiere antes dos do After: os dois trazem PrSDKAESupport.h.
  $inc = "/external:I`"$pr`" /external:I`"$ut`" /external:I`"$ae`" /external:I`"$ae\SP`" /external:I`"$au`" /external:W0 /DMSWindows /DWIN32 /D_WINDOWS"
  Rodar 'aex' @(
    "cl $c $inc ferramentas\pipl_flags.cpp /Fo%S%\obj\ /Fe%S%\obj\pipl_flags.exe /link $l",
    '%S%\obj\pipl_flags.exe > %S%\obj\PuppetFlags.h',
    "cl /nologo /I`"$ae`" /I%S%\obj /DMSWindows /DWIN32 /EP /Isrc src\Puppet.r > %S%\obj\Puppet.rr",
    "`"$pipl\PiPLtool.exe`" %S%\obj\Puppet.rr %S%\obj\Puppet.rrc",
    'cl /nologo /DMSWindows /EP %S%\obj\Puppet.rrc > %S%\obj\Puppet.rc',
    'rc /nologo /fo%S%\obj\Puppet.res %S%\obj\Puppet.rc',
    "cl $c $inc /DPRWIN_ENV /LD /I%S%\gen $nucleo src\gpu.cpp src\gpu_api.cpp src\Puppet.cpp src\PuppetGPU.cpp %S%\obj\Puppet.res /Fo%S%\obj\ /Fe%S%\PuppetPrime.aex /link $l user32.lib /DLL /IMPLIB:%S%\obj\Puppet.lib",
    "cl $c $inc teste\host.cpp $nucleo /Fo%S%\obj\ /Fe%S%\host.exe /link $l user32.lib",
    "cl $c $inc /DPRWIN_ENV /I%S%\gen teste\filtro.cpp $nucleo src\gpu.cpp src\PuppetGPU.cpp /Fo%S%\obj\ /Fe%S%\filtro.exe /link $l user32.lib")
  # De que codigo ele saiu: o empacotar.mjs so leva o efeito se ainda for este.
  $marca = node "$aqui\..\..\catalogo.mjs" --efeito puppet
  if ($LASTEXITCODE) { throw 'Nao consegui marcar o efeito' }
  [IO.File]::WriteAllText("$sai\PuppetPrime.marca", "$marca $((Get-FileHash "$sai\PuppetPrime.aex").Hash.ToLower())`n")
}
