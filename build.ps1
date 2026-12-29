# Monta bin/: o motor, o carregador e os mods de mods/. Precisa do Rust e do compilador
# que vem com o Windhawk; quem usa a extensao nao precisa de nenhum dos dois.
param(
  [string] $Saida = "$PSScriptRoot\bin",  # outra pasta: monta sem tocar no que o Premiere usa
  [string] $PastaMods = "$PSScriptRoot\mods",
  [string] $So                            # so este mod, sem o motor
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$raiz = $PSScriptRoot
$bin = $Saida
$clang = 'C:\Program Files\Windhawk\Compiler\bin\clang++.exe'
$lista = node "$raiz\catalogo.mjs" --lista $PastaMods
if ($LASTEXITCODE) { exit 1 }
$mods = @($lista | ConvertFrom-Json | ForEach-Object { @{ id = $_.id; fonte = "$PastaMods\$($_.id)\mod.cpp"; libs = @($_.libs) } })
$todos = $mods.id
if ($So) {
  $mods = @($mods | Where-Object { $_.id -eq $So })
  if (!$mods) { Write-Host "Nao achei o mod $So em $PastaMods"; exit 1 }
}
New-Item -ItemType Directory -Force "$bin\mods" | Out-Null
$compat = "$raiz\nativo\compat"
$erros = @(if (!$So) { @{ cargo = $true } }) + $mods | ForEach-Object -Parallel {
  if ($_.cargo) {
    Set-Location "$using:raiz\nativo"
    # Sem isto o caminho desta maquina vai dentro dos binarios.
    $env:RUSTFLAGS = "--remap-path-prefix=$HOME=. -Ctarget-feature=+crt-static -Clink-arg=/PDBALTPATH:%_PDB%"
    $s = cargo build --release --offline 2>&1 | ForEach-Object { "$_" }
    if ($LASTEXITCODE) { $s }
    return
  }
  $m = $_
  Set-Location (Split-Path (Split-Path $using:clang))
  $s = & $using:clang -std=c++23 -O2 -shared -static -s -DUNICODE -D_UNICODE -DWINVER=0x0A00 -D_WIN32_WINNT=0x0A00 -D_WIN32_IE=0x0A00 `
    -DNTDDI_VERSION=0x0A000008 -D__USE_MINGW_ANSI_STDIO=0 -DWH_MOD "-DWH_MOD_ID=L`"$($m.id)`"" '-DWH_MOD_VERSION=L"0"' `
    "-ffile-prefix-map=$(Split-Path $m.fonte)=." -isystem $using:compat -include "$using:compat\windhawk_api.h" -target x86_64-w64-mingw32 `
    '-Wl,--export-all-symbols' -x c++ $m.fonte -o "$using:bin\mods\$($m.id).dll" @($m.libs) 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE) { "$($m.id): $($s -join "`n")" }
}
if ($erros) { Write-Host ($erros -join "`n"); exit 1 }
if (!$So) {
  Copy-Item "$raiz\nativo\target\release\motor.dll", "$raiz\nativo\target\release\carregar.exe" $bin -Force
  # O carregador confere o motor por aqui antes de usar.
  [IO.File]::WriteAllText("$bin\motor.sha256", (Get-FileHash "$bin\motor.dll").Hash.ToLower())
}
node "$raiz\catalogo.mjs" "$bin\mods" $PastaMods @(if ($So) { $So })
if ($LASTEXITCODE) { exit 1 }
# O motor carrega toda DLL ligada que achar, mesmo a de um mod que saiu do projeto.
Get-ChildItem "$bin\mods\*.dll" | Where-Object { $_.BaseName -notin $todos } | ForEach-Object { Write-Host "Aviso: $($_.Name) nao vem de $PastaMods. Apague se nao usa mais." }
exit 0
