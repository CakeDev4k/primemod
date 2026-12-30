# Monta a pasta para experimentar o Parenting num Mac. Nao assina nem publica nada.
#   pwsh montar-mac.ps1 [-Saida <pasta que ainda nao existe>]
param([string] $Saida = "$PSScriptRoot\bin\mac")
$ErrorActionPreference = 'Stop'
$raiz = $PSScriptRoot
$pasta = Join-Path $Saida 'com.threshold.modspremiere'
$zip = Join-Path $Saida 'PrimeMod-Parenting-mac.zip'
if (Test-Path -LiteralPath $pasta) { Write-Host "Ja existe: $pasta. Apague ou use -Saida."; exit 1 }
New-Item -ItemType Directory -Force $pasta | Out-Null
# Escolhido um a um: nada do que so serve ao Windows vai junto.
foreach ($f in 'CSXS', 'js', 'jsx', 'styles', 'index.html', 'agente.html', 'vinculos.html', 'ferramentas.html', 'AVISOS.md', 'LICENCA') { Copy-Item -LiteralPath "$raiz\$f" $pasta -Recurse }
# O painel Parenting so existe aqui: no Mac nao ha a linha Parent das Curvas. Entra no manifest como copia do Ferramentas.
$m = "$pasta\CSXS\manifest.xml"
$t = [IO.File]::ReadAllText($m)
foreach ($r in '(?m)^ *<Extension Id="com\.threshold\.modspremiere\.ferramentas" Version="[^"]+" />\r?\n', '(?ms)^ *<Extension Id="com\.threshold\.modspremiere\.ferramentas">.*?</Extension>\r?\n') {
  $b = [regex]::Match($t, $r).Value
  if (-not $b) { throw 'O manifest mudou: nao achei o painel Ferramentas' }
  $t = $t.Replace($b, $b + $b.Replace('modspremiere.ferramentas', 'modspremiere.vinculos').Replace('ferramentas.html', 'vinculos.html').Replace('PrimeMod: Ferramentas', 'PrimeMod: Parenting'))
}
[IO.File]::WriteAllText($m, $t)
# O plugin que grava: com dois cliques, o Creative Cloud instala.
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$z = [IO.Compression.ZipFile]::Open("$pasta\gravador.ccx", 'Create')
try { foreach ($f in 'manifest.json', 'index.html', 'main.js', 'LICENSE-APACHE.txt') { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, "$raiz\uxp\parenting\$f", $f) } } finally { $z.Dispose() }
# ZipFile grava os caminhos com "/", que o Mac entende.
if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip }
[IO.Compression.ZipFile]::CreateFromDirectory($pasta, $zip, 'Optimal', $true)
Write-Host $zip
