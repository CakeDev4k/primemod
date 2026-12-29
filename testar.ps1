# Roda os testes que nao precisam do Premiere, em paralelo. Precisa de bin/ montado.
param([string] $So)  # so os testes deste mod
$raiz = $PSScriptRoot
$onde = if ($So) { "$raiz\mods\$So" } else { "$raiz\mods\*" }
if ($So -and !(Test-Path "$onde\mod.json")) { Write-Host "Nao achei o mod $So"; exit 1 }
$lista = @(Get-ChildItem "$onde\*.test.mjs", "$onde\teste.ps1")
if (!$So) { $lista += Get-ChildItem "$raiz\testes\*.test.mjs" }
if (!$lista) { Write-Host 'Este mod nao tem testes'; exit 0 }
$r = $lista | ForEach-Object -ThrottleLimit 5 -Parallel {
  $t = Get-Date
  $s = if ($_.Extension -eq '.ps1') { pwsh -NoProfile -File $_.FullName 2>&1 } else { node --test $_.FullName 2>&1 }
  $c = $LASTEXITCODE
  $nome = [IO.Path]::GetRelativePath($using:raiz, $_.FullName)
  Write-Host ('{0} {1} ({2:n0} s)' -f $(if ($c) { 'FALHOU' } else { 'ok    ' }), $nome, ((Get-Date) - $t).TotalSeconds)
  if ($c) { [pscustomobject]@{ nome = $nome; saida = ($s | ForEach-Object { "$_" }) -join "`n" } }
}
foreach ($f in $r) { Write-Host "`n=== $($f.nome)`n$($f.saida)" }
exit @($r).Count
