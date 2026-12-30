# Põe o efeito Puppet Prime na pasta de efeitos da Adobe, que o Premiere lê ao abrir. Pede administrador uma vez.
#   pwsh instalar.ps1 [-Remover] [-Origem <PuppetPrime.aex>]
param([switch] $Remover, [string] $Origem = "$PSScriptRoot\..\..\bin\efeito\PuppetPrime.aex")
$ErrorActionPreference = 'Stop'
$pasta = "$env:CommonProgramW6432\..\Adobe\Common\Plug-ins\7.0\MediaCore\Threshold\PuppetPrime"
$pasta = [IO.Path]::GetFullPath($pasta)
if (Get-Process 'Adobe Premiere Pro', 'AfterFX' -ErrorAction SilentlyContinue) { Write-Host 'Feche o Premiere e o After antes.'; exit 2 }
if (!$Remover) {
  $Origem = [IO.Path]::GetFullPath($Origem)
  if (!(Test-Path $Origem)) { Write-Host "Monte antes: nao achei $Origem"; exit 1 }
}
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (!$admin) {
  $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"") + $(if ($Remover) { '-Remover' } else { '-Origem', "`"$Origem`"" })
  try { $p = Start-Process powershell -Verb RunAs -WindowStyle Hidden -ArgumentList $a -Wait -PassThru } catch { Write-Host 'A permissao de administrador foi recusada.'; exit 3 }
  if ($p.ExitCode) { Write-Host "Nao deu certo ($($p.ExitCode))."; exit $p.ExitCode }
} elseif ($Remover) {
  if (Test-Path $pasta) { Remove-Item $pasta -Recurse -Force }
} else {
  New-Item -ItemType Directory -Force $pasta | Out-Null
  Copy-Item $Origem "$pasta\PuppetPrime.aex" -Force
}
if ($Remover) { Write-Host 'Efeito removido.' }
elseif ((Get-FileHash $Origem).Hash -eq (Get-FileHash "$pasta\PuppetPrime.aex").Hash) { Write-Host 'Efeito instalado.' }
else { Write-Host 'O arquivo instalado nao confere.'; exit 4 }
