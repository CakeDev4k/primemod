# Monta o efeito Text Motion e os testes dele. Precisa do Visual Studio (C++) e dos SDKs da Adobe em C:\Dev ou
# <perfil>\Dev. Nada deles entra neste projeto: a licença deixa usar, não redistribuir.
#   pwsh montar.ps1 [-Alvo teste,aex]       saída em bin\efeito, fora do git
param([ValidateSet('teste', 'aex')] [string[]] $Alvo = @('teste', 'aex'))
$ErrorActionPreference = 'Stop'
$aqui = $PSScriptRoot
$sai = [IO.Path]::GetFullPath("$aqui\..\..\bin\efeito")
New-Item -ItemType Directory -Force "$sai\obj-texto" | Out-Null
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
# Caminhos relativos: o .cmd não aguenta o acento de "Extensões".
$linhas = @('@echo off', "call `"$vs\VC\Auxiliary\Build\vcvars64.bat`" >nul 2>nul || exit /b 1", 'cd /d "%~dp0..\..\efeitos\texto"', 'set S=..\..\bin\efeito', 'set O=..\..\bin\efeito\obj-texto')
function Rodar($nome, $cmds) {
  $t = $linhas + ($cmds | ForEach-Object { $_; 'if errorlevel 1 exit /b 1' })
  [IO.File]::WriteAllLines("$sai\$nome.cmd", $t, [Text.Encoding]::Default)
  & cmd.exe /d /c "$sai\$nome.cmd"
  if ($LASTEXITCODE) { throw "Nao montou: $nome" }
  Write-Host "ok $nome"
}
if ('teste' -in $Alvo) {
  node "$aqui\ferramentas\presets.mjs" "$sai\obj-texto\presets_gen.h"
  Rodar 'texto-teste' @("cl $c /I%O% src\motor.cpp teste\teste.cpp /Fo%O%\ /Fe%S%\texto-teste.exe /link $l gdiplus.lib gdi32.lib user32.lib ole32.lib")
}
if ('aex' -in $Alvo) {
  $ae = Achar 'AfterEffectsSDK' 'AE_Effect.h'; $pr = Achar 'PremiereSDK' 'PrSDKGPUFilter.h'; $pipl = Achar 'AfterEffectsSDK' 'PiPLtool.exe'; $au = Achar 'AfterEffectsSDK' 'Param_Utils.h'
  # Os do Premiere antes dos do After: os dois trazem PrSDKAESupport.h.
  $inc = "/external:I`"$pr`" /external:I`"$ae`" /external:I`"$ae\SP`" /external:I`"$au`" /external:W0 /DMSWindows /DWIN32 /D_WINDOWS"
  Rodar 'texto-aex' @(
    "cl $c $inc ferramentas\pipl_flags.cpp /Fo%O%\ /Fe%O%\pipl_flags.exe /link $l",
    '%O%\pipl_flags.exe > %O%\TextoFlags.h',
    "cl /nologo /I`"$ae`" /I%O% /DMSWindows /DWIN32 /EP src\Texto.r > %O%\Texto.rr",
    "`"$pipl\PiPLtool.exe`" %O%\Texto.rr %O%\Texto.rrc",
    'cl /nologo /DMSWindows /EP %O%\Texto.rrc > %O%\Texto.rc',
    'rc /nologo /fo%O%\Texto.res %O%\Texto.rc',
    "cl $c $inc /DPRWIN_ENV /LD src\motor.cpp src\Texto.cpp %O%\Texto.res /Fo%O%\ /Fe%S%\TextMotion.aex /link $l user32.lib /DLL /IMPLIB:%O%\Texto.lib",
    "cl $c $inc teste\host.cpp src\motor.cpp /Fo%O%\ /Fe%S%\texto-host.exe /link $l user32.lib")
  # De que codigo ele saiu: o empacotar.mjs so leva o efeito se ainda for este.
  $marca = node "$aqui\..\..\catalogo.mjs" --efeito texto
  if ($LASTEXITCODE) { throw 'Nao consegui marcar o efeito' }
  [IO.File]::WriteAllText("$sai\TextMotion.marca", "$marca $((Get-FileHash "$sai\TextMotion.aex").Hash.ToLower())`n")
}
