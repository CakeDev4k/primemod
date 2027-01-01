# Roda os testes que nao precisam do Premiere, em paralelo. Precisa de bin/ montado.
param([string] $So)  # so os testes deste mod
$raiz = $PSScriptRoot
$onde = if ($So) { "$raiz\mods\$So" } else { "$raiz\mods\*" }
if ($So -and !(Test-Path "$onde\mod.json")) { Write-Host "Nao achei o mod $So"; exit 1 }
$lista = @(Get-ChildItem "$onde\*.test.mjs", "$onde\teste.ps1")
if (!$So) { $lista += Get-ChildItem "$raiz\testes\*.test.mjs" }
if (!$lista) { Write-Host 'Este mod nao tem testes'; exit 0 }
# Os testes montam em pastas de nome fixo do TEMP: cada copia do projeto usa um so dela, para duas poderem testar juntas.
if (!$env:PRIMEMOD_TEMP) { $env:PRIMEMOD_TEMP = [IO.Path]::GetTempPath().TrimEnd('\') }
$env:TEMP = $env:TMP = Join-Path $env:PRIMEMOD_TEMP "primemod-$(Split-Path $raiz -Leaf)"
[void](New-Item -ItemType Directory -Force $env:TEMP)
$r = $lista | ForEach-Object -ThrottleLimit 5 -Parallel {
  # Estes dois gravam numa chave fixa do registro: entre copias, um por vez. O arquivo aberto e a trava, e o Windows a solta se o teste cair.
  $trava = $null
  while ($_.Name -in 'motor.test.mjs', 'mods.test.mjs' -and !$trava) { try { $trava = [IO.File]::Open("$env:PRIMEMOD_TEMP\primemod-$($_.Name).trava", 'OpenOrCreate', 'ReadWrite', 'None') } catch [IO.IOException] { Start-Sleep -Milliseconds 300 } }
  $t = Get-Date
  $s = if ($_.Extension -eq '.ps1') { pwsh -NoProfile -File $_.FullName 2>&1 } else { node --test $_.FullName 2>&1 }
  $c = $LASTEXITCODE
  if ($trava) { $trava.Dispose() }
  $nome = [IO.Path]::GetRelativePath($using:raiz, $_.FullName)
  Write-Host ('{0} {1} ({2:n0} s)' -f $(if ($c) { 'FALHOU' } else { 'ok    ' }), $nome, ((Get-Date) - $t).TotalSeconds)
  if ($c) { [pscustomobject]@{ nome = $nome; saida = ($s | ForEach-Object { "$_" }) -join "`n" } }
}
foreach ($f in $r) { Write-Host "`n=== $($f.nome)`n$($f.saida)" }
exit @($r).Count
