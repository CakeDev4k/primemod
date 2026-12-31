# Monta o PrimeMod do Mac: o painel, o plugin que grava (gravador.ccx) e os efeitos. Nao assina nem publica nada.
#   pwsh montar-mac.ps1 [-Saida <pasta>] [-Efeitos <pasta com PuppetPrime-*-mac.zip, TextMotion-*-mac.zip e os .marca>]
# Os efeitos sao compilados num Mac do GitHub Actions (LEIA.md, "Mac"). Sem eles, o pacote sai so com o painel.
param([string] $Saida = "$PSScriptRoot/bin/mac", [string] $Efeitos = "$PSScriptRoot/bin/efeito-mac")
$ErrorActionPreference = 'Stop'
$raiz = $PSScriptRoot
$pasta = Join-Path $Saida 'com.threshold.modspremiere'
if (Test-Path -LiteralPath $pasta) { Write-Host "Ja existe: $pasta. Apague ou use -Saida."; exit 1 }
New-Item -ItemType Directory -Force $Saida | Out-Null
node "$raiz/mac/gerar.mjs" $pasta
if ($LASTEXITCODE) { throw 'mac/gerar.mjs falhou' }
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
# O plugin que grava: com dois cliques, o Creative Cloud instala.
$z = [IO.Compression.ZipFile]::Open((Join-Path $pasta 'gravador.ccx'), 'Create')
try { foreach ($f in 'manifest.json', 'index.html', 'main.js', 'LICENSE-APACHE.txt') { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, "$raiz/uxp/parenting/$f", $f) } } finally { $z.Dispose() }
# ZipFile grava os caminhos com "/", que o Mac entende.
$zip = Join-Path $Saida 'PrimeMod-painel-mac.zip'
if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip }
[IO.Compression.ZipFile]::CreateFromDirectory($pasta, $zip, 'Optimal', $true)
Write-Host $zip
# Cada efeito vai de dois jeitos: o .zip feito no Mac, que guarda a permissao de rodar, e a pasta .plugin aberta, que o instalador empacota.
foreach ($nome in 'PuppetPrime', 'TextMotion') {
  $de = @(Get-ChildItem -LiteralPath $Efeitos -Filter "$nome-*-mac.zip" -ErrorAction SilentlyContinue)
  if (-not $de) { Write-Host "Sem o efeito ${nome}: fica de fora"; continue }
  if ($de.Count -gt 1) { throw "Ha mais de um $nome em $Efeitos" }
  # A marca diz de que codigo o efeito saiu. Um velho nao vai junto do painel novo.
  $marca = (Get-Content -LiteralPath (Join-Path $Efeitos "$nome.marca") -Raw).Trim().Split(' ')
  if ($marca[0] -ne (node "$raiz/mac/gerar.mjs" --marca $nome)) { throw "$nome foi compilado de outro codigo. Compile de novo" }
  $la = Join-Path $Saida 'efeitos'
  if (Test-Path -LiteralPath "$la/$nome.plugin") { Remove-Item -LiteralPath "$la/$nome.plugin" -Recurse }
  [IO.Compression.ZipFile]::ExtractToDirectory($de[0].FullName, $la)
  if ((Get-FileHash -LiteralPath "$la/$nome.plugin/Contents/MacOS/$nome" -Algorithm SHA256).Hash -ne $marca[1]) { throw "$nome nao e o que a marca diz" }
  Copy-Item -LiteralPath $de[0].FullName $la -Force
  Write-Host (Join-Path $la $de[0].Name)
}
