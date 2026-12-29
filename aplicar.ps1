# Desliga no Windhawk as copias dos mods que agora rodam pelo painel. Roda como
# administrador, uma vez so. Nao recebe nada de fora: a lista e esta.
param([ValidateSet('windhawk', 'teste')][string] $Destino = 'windhawk')
$ErrorActionPreference = 'Stop'
try {
  $raiz = if ($Destino -eq 'teste') { 'HKCU:\Software\ThresholdModsTeste\Mods' } else { 'HKLM:\SOFTWARE\Windhawk\Engine\Mods' }
  foreach ($id in 'premiere-timeline-leve', 'premiere-pro-theme', 'premiere-medidor-timeline') {
    foreach ($k in "$raiz\local@$id", "$raiz\$id") {
      if (Test-Path -LiteralPath $k) { New-ItemProperty -LiteralPath $k -Name Disabled -Value 1 -PropertyType DWord -Force | Out-Null }
    }
  }
  exit 0
} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 2 }
