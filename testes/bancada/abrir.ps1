# Uma sessao da bancada: aponta a extensao para a copia pedida, abre o Premiere onde a pessoa nao ve, roda as provas
# la, fecha e devolve tudo como estava. Quem chama e o bancada.mjs, na vez dele; a mao, so:
#   abrir.ps1 -Arrumar     devolve os atalhos que uma sessao interrompida deixou trocados
# Fica num processo a parte, e nao no node, por dois motivos: se a conversa que pediu morrer, ele ainda fecha o Premiere e devolve os
# atalhos; e um app empacotado ve copias do registro e do AppData que o Premiere nao ve.
param([string] $Pedido, [string] $Casa, [switch] $Arrumar)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
if ($Pedido) { $d = Get-Content -LiteralPath $Pedido -Raw | ConvertFrom-Json; $Casa = $d.casa }
$extensoes = if ($d.extensoes) { $d.extensoes } else { "$env:APPDATA\Adobe\CEP\extensions" }
$guarda = "$Casa\atalhos.json"
$nomeDoPremiere = if ($d.processo) { $d.processo } else { 'Adobe Premiere Pro' }

function Get-Atalho([string] $nome) {
  $i = Get-Item -LiteralPath "$extensoes\$nome" -Force -ErrorAction SilentlyContinue
  if (!$i) { return '' }
  # Uma pasta de verdade e a extensao instalada pelo app: trocar seria apagar o que a pessoa usa.
  if (!($i.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "$nome e uma pasta de verdade, e nao um atalho. A bancada so troca atalhos" }
  [string] @($i.Target)[0]
}
function Set-Atalho([string] $nome, [string] $para) {
  $f = "$extensoes\$nome"
  if (Get-Atalho $nome) { [IO.Directory]::Delete($f, $false) }  # $false: so o atalho, nunca o que ha dentro
  if ($para) { [void](New-Item -ItemType Junction -Path $f -Target $para) }
}
function Restore-Atalhos {
  if (!(Test-Path -LiteralPath $guarda)) { return $false }
  foreach ($a in @(Get-Content -LiteralPath $guarda -Raw | ConvertFrom-Json)) { if ((Get-Atalho $a.nome) -ne $a.era) { Set-Atalho $a.nome $a.era } }
  Remove-Item -LiteralPath $guarda -Force
  $true
}
# O efeito do Puppet so aceita a posicao que a prova manda se este arquivo ja existir quando o Premiere abre. O texto diz que e nosso.
$marca = "$(if ($d.dados) { $d.dados } else { "$env:LOCALAPPDATA\ThresholdMods" })\puppet-registrar"
function Remove-Marca { if ((Test-Path -LiteralPath $marca) -and (Get-Content -LiteralPath $marca -Raw) -eq 'bancada') { Remove-Item -LiteralPath $marca -Force } }
function Get-Abertos { @(Get-Process $nomeDoPremiere -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne $script:meu } | ForEach-Object Id) }

if ($Arrumar) {
  if (!(Test-Path -LiteralPath $guarda)) { 'Nada para arrumar'; exit 0 }
  if (Get-Abertos) { 'Ha um Premiere aberto. Feche e rode de novo: trocar o atalho com ele aberto misturaria duas versoes'; exit 1 }
  [void](Restore-Atalhos); Remove-Marca; 'Atalhos devolvidos'; exit 0
}

Add-Type @'
using System; using System.Text; using System.Threading; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Area {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SI { public int cb; public string r, desktop, title; public int x, y, w, h, cx, cy, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr proc, thread; public int pid, tid; }
  [StructLayout(LayoutKind.Sequential)] struct Re { public int L, T, R, B; }
  delegate bool D(IntPtr h, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktopW(string n, IntPtr a, IntPtr b, int f, uint acesso, IntPtr s);
  [DllImport("user32.dll", SetLastError = true)] static extern bool SetThreadDesktop(IntPtr d);
  [DllImport("user32.dll")] static extern bool EnumWindows(D f, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, D f, IntPtr l);
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Re r);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int InternalGetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcessW(string a, StringBuilder c, IntPtr p, IntPtr t, bool herda, uint f, IntPtr env, string cwd, ref SI s, out PI o);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  static IntPtr area; static string nome;
  public static void Criar(string n) { nome = n; area = CreateDesktopW(n, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero); if (area == IntPtr.Zero) throw new Exception("nao criei a area de trabalho: " + Marshal.GetLastWin32Error()); }
  // Sem Criar antes, abre na area da pessoa (--visivel).
  public static int Abrir(string linha, string cwd, bool janela) {
    var s = new SI(); s.cb = Marshal.SizeOf(typeof(SI)); s.desktop = nome; s.flags = 1; s.show = (short)(janela ? 3 : 0); PI o;
    if (!CreateProcessW(null, new StringBuilder(linha), IntPtr.Zero, IntPtr.Zero, false, janela ? 0u : 0x08000000u, IntPtr.Zero, cwd, ref s, out o)) throw new Exception("nao abri: erro " + Marshal.GetLastWin32Error());
    CloseHandle(o.thread); CloseHandle(o.proc); return o.pid;
  }
  // Mensagem so chega a janela da mesma area de trabalho, e a thread so troca de area se ainda nao tem janela: por isso uma nova a cada vez.
  static void La(Action f) { Exception e = null; var t = new Thread(() => { try { if (area != IntPtr.Zero && !SetThreadDesktop(area)) throw new Exception("area: " + Marshal.GetLastWin32Error()); f(); } catch (Exception x) { e = x; } }); t.Start(); t.Join(); if (e != null) throw e; }
  static string T(IntPtr h, bool classe) { var s = new StringBuilder(300); if (classe) GetClassNameW(h, s, 300); else InternalGetWindowText(h, s, 300); return s.ToString(); }
  // As janelas visiveis de um processo, com o texto de dentro dos avisos: diz por que ele parou.
  public static string[] Janelas(int pid) {
    var o = new List<string>();
    La(() => EnumWindows((h, l) => { int p; GetWindowThreadProcessId(h, out p); if (p != pid || !IsWindowVisible(h)) return true; Re r; GetWindowRect(h, out r); var c = T(h, true); var t = T(h, false);
      if (c == "#32770") EnumChildWindows(h, (f, k) => { var x = T(f, false); if (x != "") t += " / " + x; return true; }, IntPtr.Zero);
      o.Add(c + " " + (r.R - r.L) + "x" + (r.B - r.T) + " " + t); return true; }, IntPtr.Zero));
    return o.ToArray();
  }
  // Do 2025 em diante o Premiere desenha na placa de video, e isso so funciona na area da pessoa. Ali ele fica invisivel e o mouse atravessa:
  // o desenho continua inteiro para quem le a janela, a pessoa nao ve nada e o mouse dela nao entra nas provas. Medido com janelas de video:
  // fora das telas elas param de desenhar; invisiveis, nao. As janelinhas dos mods que ja sao transparentes ficam como sao: mexer nelas as quebra.
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr Estilo(IntPtr h, int i);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] static extern IntPtr PorEstilo(IntPtr h, int i, IntPtr v);
  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint cor, byte alfa, uint f);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(int a, int b, bool junta);
  [DllImport("kernel32.dll")] static extern int GetCurrentThreadId();
  static volatile bool vidro; public static int Pegou, Devolveu;
  public static void Vidro(int pid) {
    vidro = true;
    var t = new Thread(() => { while (vidro) { EnumWindows((h, l) => { int p; GetWindowThreadProcessId(h, out p); if (p != pid) return true; long e = (long) Estilo(h, -20);
      if ((e & 0x280000) == 0) { PorEstilo(h, -20, new IntPtr(e | 0x80020)); SetLayeredWindowAttributes(h, 0, 0, 2); } return true; }, IntPtr.Zero); Thread.Sleep(15); } });
    t.IsBackground = true; t.Start();
    // Noutra thread: devolver o teclado fala com a thread do Premiere, que as vezes demora. O campo de um mod precisa dele por um instante, e devolve sozinho.
    var f = new Thread(() => { IntPtr dela = IntPtr.Zero; int ha = 0; while (vidro) { var h = GetForegroundWindow(); int p = 0, th = h == IntPtr.Zero ? 0 : GetWindowThreadProcessId(h, out p);
      if (th != 0 && p != pid) { dela = h; ha = 0; }
      else if (th != 0 && !T(h, true).StartsWith("Th") && ++ha == 3) { Pegou++; if (IsWindow(dela)) { int eu = GetCurrentThreadId(); bool j = AttachThreadInput(eu, th, true); if (SetForegroundWindow(dela)) Devolveu++; if (j) AttachThreadInput(eu, th, false); } ha = -20; }
      Thread.Sleep(25); } });
    f.IsBackground = true; f.Start();
  }
  public static void SemVidro() { vidro = false; }
  public static void Fechar(int pid) { La(() => EnumWindows((h, l) => { int p; GetWindowThreadProcessId(h, out p); if (p == pid && IsWindowVisible(h) && T(h, true).StartsWith("Premiere Pro")) PostMessageW(h, 0x10, IntPtr.Zero, IntPtr.Zero); return true; }, IntPtr.Zero)); }
}
'@

$estado = [ordered]@{ fase = 'comecando'; pid = 0; motivo = ''; saiu = $null; segundos = 0 }
function Write-Estado([string] $fase, [string] $motivo) {
  $estado.fase = $fase; if ($motivo) { $estado.motivo = $motivo }; $estado.segundos = [int] $relogio.Elapsed.TotalSeconds
  $n = "$($d.pasta)\estado.novo"; [IO.File]::WriteAllText($n, ($estado | ConvertTo-Json -Compress)); [IO.File]::Move($n, "$($d.pasta)\estado.json", $true)
}
function Test-Vivo([int] $id) { [bool] (Get-Process -Id $id -ErrorAction SilentlyContinue) }
# So processos que esta sessao abriu, pelo numero, e os filhos deles.
function Stop-Arvore([int] $id) { if (Test-Vivo $id) { taskkill.exe /PID $id /T /F 2>&1 | Out-Null } }

$relogio = [Diagnostics.Stopwatch]::StartNew(); $script:meu = 0; $filho = 0; $codigo = 1; $p = $null
# Fora do try: aqui o finally nao pode devolver nada, porque trocaria o atalho debaixo de um Premiere aberto.
if (Get-Abertos) { Write-Estado 'ocupado' 'Ha um Premiere aberto fora da bancada'; exit 3 }
# Quando a memoria acaba, o Windows fecha programas da pessoa e as provas falham sem defeito. Um Premiere com os auxiliares passa de 6 GB.
$minimo = if ($null -ne $d.memoria) { $d.memoria } else { 8 }; $livre = (Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory / 1MB
if ($livre -lt $minimo) { Write-Estado 'ocupado' "Falta memoria no PC: preciso de $minimo GB"; exit 3 }
$reg = "$($d.pasta)\registro.reg"; $perfil = "$($d.pasta)\perfil"; $guardei = $false
try {
  [void](Restore-Atalhos)  # de uma sessao que caiu antes de devolver
  # As opcoes dos mods, o modo seguro e o layout sao da pessoa. Uma queda aqui poria o mod dela no modo seguro.
  if (!$d.ensaio) {
    reg.exe export 'HKCU\Software\ThresholdMods' $reg /y 2>&1 | Out-Null
    reg.exe export 'HKCU\Software\ThresholdMods\Config' "$reg.config" /y 2>&1 | Out-Null
    foreach ($p in Get-ChildItem "$([Environment]::GetFolderPath('MyDocuments'))\Adobe\Premiere Pro\$($d.maior).0" -Directory -Filter 'Profile-*' -ErrorAction SilentlyContinue) {
      $o = "$perfil\$($p.Name)"; [void](New-Item -ItemType Directory -Force $o)
      foreach ($x in 'Layouts', 'Adobe Premiere Pro Prefs') { if (Test-Path -LiteralPath "$($p.FullName)\$x") { Copy-Item -LiteralPath "$($p.FullName)\$x" $o -Recurse -Force } }
      [IO.File]::WriteAllText("$o\de.txt", $p.FullName)
    }
    $guardei = $true
  }
  # Anotado antes de trocar: se a luz cair entre um e outro, a proxima sessao sabe desfazer.
  $era = @($d.atalhos | ForEach-Object { [ordered]@{ nome = $_.nome; era = Get-Atalho $_.nome } })
  [IO.File]::WriteAllText($guarda, (ConvertTo-Json @($era) -Compress))
  foreach ($a in $d.atalhos) { Set-Atalho $a.nome $a.para }
  if (!(Test-Path -LiteralPath $marca) -and (Test-Path -LiteralPath (Split-Path $marca))) { [IO.File]::WriteAllText($marca, 'bancada') }

  if (!$d.visivel) { [Area]::Criar($d.area) }
  $script:meu = [Area]::Abrir("`"$($d.exe)`"$(if ($d.argumentos) { " $($d.argumentos)" })", (Split-Path $d.exe), $true); $estado.pid = $script:meu
  if ($d.vidro) { [Area]::Vidro($script:meu) }
  $p = Get-Process -Id $script:meu -ErrorAction SilentlyContinue; if ($p) { [void] $p.Handle }  # aberto ja: depois que ele sai, o codigo de saida se perde
  Write-Estado 'aberto'
  foreach ($v in $d.env.PSObject.Properties) { [Environment]::SetEnvironmentVariable($v.Name, [string] $v.Value) }
  [Environment]::SetEnvironmentVariable('PRIMEMOD_PREMIERE', "$script:meu")
  # As provas mandam mensagens as janelas do Premiere: precisam estar na mesma area de trabalho que ele.
  $filho = [Area]::Abrir("cmd.exe /d /s /c `"`"$($d.node)`" `"$($d.corredor)`" --dentro `"$Pedido`" > `"$($d.pasta)\saida.txt`" 2>&1`"", $d.pasta, $false)
  Write-Estado 'provando'
  $avisado = ''
  while (Test-Vivo $filho) {
    Start-Sleep -Milliseconds 400
    $motivo = if (!(Test-Vivo $script:meu)) { 'O Premiere fechou no meio das provas' }
      elseif (Get-Abertos) { 'Outro Premiere foi aberto durante as provas: o resultado nao valeria' }
      elseif (!(Test-Vivo $d.dono)) { 'Quem pediu saiu' }
      elseif (Test-Path -LiteralPath "$($d.pasta)\parar") { 'Parado a pedido' }
      elseif ($relogio.Elapsed.TotalMinutes -gt $d.minutos) { "Passou de $($d.minutos) minutos" }
    if ($motivo) { Stop-Arvore $filho; Write-Estado 'parou' $motivo; break }
    # Um aviso do Premiere aberto para tudo ate alguem responder, e aqui ninguem ve. Fica escrito qual e.
    $j = @([Area]::Janelas($script:meu) | Where-Object { $_ -like '#32770*' }) -join ' | '
    if ($j -ne $avisado) { $avisado = $j; Add-Content -LiteralPath "$($d.pasta)\janelas.txt" "$([int] $relogio.Elapsed.TotalSeconds) s  $(if ($j) { $j } else { 'nenhum' })" }
  }
  if (!$estado.motivo) { Write-Estado 'fechando' }
  $codigo = 0
} catch {
  Write-Estado 'erro' "$($_.Exception.Message) (linha $($_.InvocationInfo.ScriptLineNumber))"
} finally {
  if ($filho) { Stop-Arvore $filho }
  if ($script:meu) {
    if ($p) {
      # Encerrar durante a abertura esvazia a lista de plug-ins da pessoa; fechar direito leva segundos.
      for ($i = 0; $i -lt 120 -and !$p.HasExited; $i++) { if ($i % 20 -eq 0) { try { [Area]::Fechar($script:meu) } catch { } }; Start-Sleep -Milliseconds 500 }
      if (!$p.HasExited) { $estado.saiu = 'encerrado'; $estado.janelas = @([Area]::Janelas($script:meu)); Stop-Arvore $script:meu; [void] $p.WaitForExit(15000) } else { $estado.saiu = '0x{0:x}' -f $p.ExitCode }
    }
    # O relatorio de erro da Adobe fica aberto na area escondida, e a prenderia ate a pessoa sair da conta.
    foreach ($q in Get-CimInstance Win32_Process -Filter "ParentProcessId=$($script:meu)" -ErrorAction SilentlyContinue) { if ($q.Name -match 'Crash|^CR') { Stop-Process -Id $q.ProcessId -Force -ErrorAction SilentlyContinue } }
  }
  if ($d.vidro) { [Area]::SemVidro(); $estado.teclado = "$([Area]::Pegou) $([Area]::Devolveu)" }
  # Com outro Premiere aberto, o atalho e o layout sao devolvidos assim mesmo: o certo e o da pessoa.
  try { [void](Restore-Atalhos); Remove-Marca } catch { Write-Estado 'erro' "Nao devolvi os atalhos: $($_.Exception.Message)"; $codigo = 1 }
  if ($guardei) {
    # Com o da pessoa ja aberto, so as escolhas dela: o resto e o motor dele que acabou de escrever.
    $volta = if (Get-Abertos) { "$reg.config" } else { $reg }
    if (Test-Path -LiteralPath $volta) { reg.exe import $volta 2>&1 | Out-Null; reg.exe export 'HKCU\Software\ThresholdMods\Config' "$reg.depois" /y 2>&1 | Out-Null }  # o depois fica ao lado, para conferir
    foreach ($o in Get-ChildItem $perfil -Directory -ErrorAction SilentlyContinue) { $para = [IO.File]::ReadAllText("$($o.FullName)\de.txt"); foreach ($x in Get-ChildItem $o.FullName | Where-Object Name -ne 'de.txt') { Copy-Item -LiteralPath $x.FullName $para -Recurse -Force } }
  }
  Write-Estado $(if ($estado.motivo) { $estado.fase } else { 'pronto' })
}
exit $codigo
