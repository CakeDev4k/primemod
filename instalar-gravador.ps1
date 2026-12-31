# Poe no Premiere o plugin UXP que grava o Parenting, pelo instalador da propria Adobe
# (vem com o Creative Cloud). Nao muda nenhuma outra configuracao.
#   instalar-gravador.cmd             instala ou atualiza
#   instalar-gravador.cmd -Remover    tira
#   instalar-gravador.cmd -SoMontar   so cria o pacote em %TEMP% e mostra onde
param([switch] $Remover, [switch] $SoMontar)
$ErrorActionPreference = 'Stop'
$fonte = Join-Path $PSScriptRoot 'uxp\parenting'
$m = [IO.File]::ReadAllText("$fonte\manifest.json") | ConvertFrom-Json
$comuns = if ($env:CommonProgramW6432) { $env:CommonProgramW6432 } else { $env:CommonProgramFiles }
$adobe = Join-Path $comuns 'Adobe\Adobe Desktop Common\RemoteComponents\UPI\UnifiedPluginInstallerAgent\UnifiedPluginInstallerAgent.exe'
$lista = Join-Path $env:APPDATA 'Adobe\UXP\PluginsInfo\v1\premierepro.json'

function Stop-Aqui([string] $t) { Write-Host $t -ForegroundColor Yellow; exit 1 }
function Get-Instalada {
  try { $j = [IO.File]::ReadAllText($lista) | ConvertFrom-Json } catch { return '' }
  [string]($j.plugins | Where-Object { $_.pluginId -eq $m.id -and $_.status -eq 'enabled' } | Select-Object -First 1).versionString
}
# A lista leva um instante para mudar depois que o instalador termina.
function Wait-Versao([string] $quer) { for ($i = 0; $i -lt 20 -and (Get-Instalada) -ne $quer; $i++) { Start-Sleep -Milliseconds 500 }; (Get-Instalada) -eq $quer }
function Invoke-Adobe([string] $verbo, [string] $alvo) {
  $p = Start-Process -FilePath $adobe -ArgumentList $verbo, "`"$alvo`"" -PassThru -WindowStyle Hidden
  if (-not $p.WaitForExit(120000)) { Stop-Aqui 'O instalador da Adobe nao terminou em 2 minutos. Abra o Creative Cloud e tente de novo.' }
}
function New-Pacote {
  Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
  $ccx = Join-Path $env:TEMP 'mods-gravador.ccx'
  if (Test-Path -LiteralPath $ccx) { Remove-Item -LiteralPath $ccx }
  $z = [IO.Compression.ZipFile]::Open($ccx, 'Create')
  try { foreach ($f in 'manifest.json', 'index.html', 'main.js', 'LICENSE-APACHE.txt') { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, "$fonte\$f", $f) } } finally { $z.Dispose() }
  $ccx
}

if ($SoMontar) { New-Pacote; exit 0 }
if (Get-Process -Name 'Adobe Premiere Pro' -ErrorAction SilentlyContinue) { Stop-Aqui 'Feche o Premiere e tente de novo. Nada foi mudado.' }
if (-not (Test-Path -LiteralPath $adobe)) { Stop-Aqui 'Falta o aplicativo Creative Cloud: e ele que instala o gravador. Nada foi mudado.' }
# Tira antes de por: a mesma versao com outro conteudo poderia ser ignorada.
if (Get-Instalada) { Invoke-Adobe '/remove' $m.name; if (-not (Wait-Versao '')) { Stop-Aqui "Nao consegui tirar o `"$($m.name)`". Tire pelo Creative Cloud, em Plug-ins." } }
if ($Remover) { Write-Host 'Gravador removido. Os clipes ja vinculados continuam com o movimento.'; exit 0 }
Invoke-Adobe '/install' (New-Pacote)
if (-not (Wait-Versao $m.version)) { Stop-Aqui 'O instalador da Adobe nao pos o gravador. Confira se ha um Premiere Pro 25.6 ou mais novo instalado.' }
Write-Host "Gravador $($m.version) instalado. Abra o Premiere: a lista Parent fica no alto do Effect Controls, com o mod Curvas ligado." -ForegroundColor Green
