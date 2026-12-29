# Monta bin/: o motor, o carregador e os mods. Precisa do Rust e do compilador
# que vem com o Windhawk; quem usa a extensao nao precisa de nenhum dos dois.
param([string] $Saida = "$PSScriptRoot\bin")  # outra pasta: monta sem tocar no que o Premiere usa
$ErrorActionPreference = 'Stop'
$raiz = $PSScriptRoot
$bin = $Saida
$clang = 'C:\Program Files\Windhawk\Compiler\bin\clang++.exe'
New-Item -ItemType Directory -Force "$bin\mods" | Out-Null
$mods = @(
  @{ id = 'premiere-timeline-leve'; fonte = "$raiz\nativo\mods\premiere-timeline-leve.wh.cpp"; libs = @('-lgdi32', '-lversion', '-ladvapi32') },
  @{ id = 'premiere-pro-theme'; fonte = "$raiz\nativo\mods\premiere-pro-theme.wh.cpp"; libs = @('-ldwmapi', '-lgdi32', '-ladvapi32') },
  @{ id = 'premiere-duplicar-sequencia'; fonte = "$raiz\nativo\mods\premiere-duplicar-sequencia.cpp"; libs = @('-luser32') },
  @{ id = 'premiere-aninhar'; fonte = "$raiz\nativo\mods\premiere-aninhar.cpp"; libs = @('-ld2d1', '-ldwrite', '-ldwmapi', '-lgdi32', '-luser32', '-ladvapi32') },
  @{ id = 'premiere-arrastar-faixas'; fonte = "$raiz\nativo\mods\premiere-arrastar-faixas.cpp"; libs = @('-lgdi32') },
  @{ id = 'premiere-memoria-leve'; fonte = "$raiz\nativo\mods\premiere-memoria-leve.cpp"; libs = @('-lpsapi', '-luser32', '-ladvapi32') },
  @{ id = 'premiere-curvas'; fonte = "$raiz\nativo\mods\premiere-curvas.cpp"; libs = @('-ld2d1', '-ldwrite', '-lgdi32', '-ladvapi32') }
)
$compat = "$raiz\nativo\compat"
$erros = @(@{ cargo = $true }) + $mods | ForEach-Object -Parallel {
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
Copy-Item "$raiz\nativo\target\release\motor.dll", "$raiz\nativo\target\release\carregar.exe" $bin -Force
node "$raiz\gerar-opcoes.mjs" "$bin\mods" @($mods | ForEach-Object { $_.id; $_.fonte })
exit $LASTEXITCODE
