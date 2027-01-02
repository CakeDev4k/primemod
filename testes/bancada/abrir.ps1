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
$dados = if ($d.dados) { $d.dados } else { "$env:LOCALAPPDATA\ThresholdMods" }; $marca = "$dados\puppet-registrar"
function Remove-Marca { if ((Test-Path -LiteralPath $marca) -and (Get-Content -LiteralPath $marca -Raw) -eq 'bancada') { Remove-Item -LiteralPath $marca -Force } }
function Get-Abertos { @(Get-Process $nomeDoPremiere -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne $script:meu } | ForEach-Object Id) }
# O Premiere da pessoa le o atalho uns segundos depois de abrir. Se esperasse o da bancada fechar, ele carregaria a copia de teste. Se algo
# segurar o atalho agora, tenta de novo na proxima volta, e o finally devolve de qualquer jeito.
# As opcoes dos mods ele le bem depois, e voltam quando o da bancada fecha: com ele aberto, o motor religaria na hora o que a prova desligou, e cair
# nesse instante poria o mod dela no modo seguro. So que ele pode demorar a fechar: passados 5 s, voltam assim mesmo.
$visto = $null; $voltaram = $false
function Restore-ParaEla {
  if (!(Get-Abertos)) { return }; try { [void](Restore-Atalhos); Remove-Marca } catch { }
  if (!$script:visto) { $script:visto = [Diagnostics.Stopwatch]::StartNew() }
  if ($guardei -and !$voltaram -and $visto.Elapsed.TotalSeconds -ge 5 -and !(Test-Vivo $filho)) { Restore-Opcoes "$reg.config"; $script:voltaram = $true }
}
function Restore-Opcoes([string] $de) { if (Test-Path -LiteralPath $de) { reg.exe import $de 2>&1 | Out-Null; reg.exe export "$chave\Config" "$reg.depois" /y 2>&1 | Out-Null } }  # o depois fica ao lado, para conferir
# Fechar com o projeto mexido pergunta "salvar?", e no 2025 o aviso nao ouve a tecla mandada de fora. A ponte de testes larga o projeto sem
# perguntar, como no fim de uma prova inteira. So a do Premiere desta sessao, e so projeto de teste. Com um script ainda rodando ela nao responde:
# depois de 4 s segue sem ela, e o aviso fica para o Responder.
function Close-Projetos {
  try {
    $f = Get-ChildItem "$dados\bancada" -Filter *.json -ErrorAction SilentlyContinue | ForEach-Object { Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json } | Where-Object pid -EQ $script:meu | Select-Object -First 1
    if (!$f) { return }; $c = [Net.Http.HttpClient]::new(); $c.Timeout = [TimeSpan]::FromSeconds(4); $c.DefaultRequestHeaders.Add('x-senha', $f.senha)
    [void] $c.PostAsync("http://127.0.0.1:$($f.porta)/", [Net.Http.StringContent]::new('var i,l=app.projects;for(i=l?l.numProjects-1:-1;i>=0;i--)if(String(l[i].name).indexOf("teste-parent")===0)l[i].closeDocument(0,0);return 1;')).GetAwaiter().GetResult()
  } catch { }
}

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
  [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
  // Pegou: quantas vezes uma janela do Premiere ficou com o teclado. Devolveu: quantas a bancada o pos de volta. Preso: quanto durou ao todo, em ms.
  static volatile bool vidro; public static int Pegou, Devolveu; public static long Preso;
  // O Windows so deixa trocar quem esta na frente se esta thread estiver ligada as duas janelas, a que pegou e a da pessoa. Ligada so a primeira, ele
  // recusa: foram 5 tentativas perdidas em cada abertura do 2026 e do 2027. Vale o que ficou na frente, e nao o que a chamada responde.
  static bool Devolver(IntPtr para, int th) { int x, ela = GetWindowThreadProcessId(para, out x), eu = GetCurrentThreadId(); bool a = AttachThreadInput(eu, th, true), b = ela != th && AttachThreadInput(eu, ela, true);
    SetForegroundWindow(para); if (b) AttachThreadInput(eu, ela, false); if (a) AttachThreadInput(eu, th, false);
    for (int i = 0; i < 10; i++) { if (GetForegroundWindow() == para) return true; Thread.Sleep(10); } return false; }
  public static void Vidro(int pid) {
    vidro = true;
    var t = new Thread(() => { while (vidro) { EnumWindows((h, l) => { int p; GetWindowThreadProcessId(h, out p); if (p != pid) return true; long e = (long) Estilo(h, -20);
      if ((e & 0x280000) == 0) { PorEstilo(h, -20, new IntPtr(e | 0x80020)); SetLayeredWindowAttributes(h, 0, 0, 2); } return true; }, IntPtr.Zero); Thread.Sleep(15); } });
    t.IsBackground = true; t.Start();
    // Noutra thread: devolver o teclado fala com a thread do Premiere, que as vezes demora. O campo de um mod precisa dele por um instante, e devolve sozinho.
    var f = new Thread(() => { IntPtr dela = IntPtr.Zero; int ha = 0; long desde = 0; var r = System.Diagnostics.Stopwatch.StartNew(); while (vidro) { var h = GetForegroundWindow(); int p = 0, th = h == IntPtr.Zero ? 0 : GetWindowThreadProcessId(h, out p);
      bool nosso = th != 0 && p == pid && !T(h, true).StartsWith("Th");
      if (!nosso) { if (ha > 0) Preso += r.ElapsedMilliseconds - desde; ha = 0; if (th != 0 && p != pid) dela = h; }
      else { if (ha++ == 0) { Pegou++; desde = r.ElapsedMilliseconds; } if (Devolver(IsWindow(dela) ? dela : GetShellWindow(), th)) { Devolveu++; Preso += r.ElapsedMilliseconds - desde; ha = 0; } }
      Thread.Sleep(15); } });
    f.IsBackground = true; f.Start();
  }
  // A tela so tem o botao Continuar, e sem nada marcado ele apenas segue a abertura: Enter no que esta com o foco dela.
  [StructLayout(LayoutKind.Sequential)] struct GI { public int cb, f; public IntPtr ativa, foco, cap, menu, mov, car; public Re r; }
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(int t, ref GI i);
  public static void Continuar(int pid, string titulo) { La(() => EnumWindows((h, l) => { int p, th = GetWindowThreadProcessId(h, out p); if (p != pid || !IsWindowVisible(h) || T(h, true) != "#32770" || !System.Text.RegularExpressions.Regex.IsMatch(T(h, false), titulo)) return true;
    var g = new GI(); g.cb = Marshal.SizeOf(typeof(GI)); var q = GetGUIThreadInfo(th, ref g) && g.foco != IntPtr.Zero ? g.foco : h; PostMessageW(q, 0x100, new IntPtr(13), new IntPtr(1)); PostMessageW(q, 0x101, new IntPtr(13), new IntPtr(1)); return true; }, IntPtr.Zero)); }
  public static void SemVidro() { vidro = false; }
  // Os avisos com texto, na ordem em que estao na tela, e nao as barrinhas de progresso ("Salvar projeto"). O titulo nao serve: do 2025 em diante e vazio.
  static List<IntPtr> Avisos(int pid) { var o = new List<IntPtr>(); EnumWindows((h, l) => { int p; GetWindowThreadProcessId(h, out p); if (p != pid || !IsWindowVisible(h) || T(h, true) != "#32770") return true;
    bool texto = false; EnumChildWindows(h, (f, k) => { texto |= T(f, false) == "OS_EditTextContainer"; return !texto; }, IntPtr.Zero); if (texto) o.Add(h); return true; }, IntPtr.Zero); return o; }
  static List<IntPtr> antes; static IntPtr respondido; static int quando;
  public static void Fechar(int pid) { La(() => { if (antes == null) antes = Avisos(pid); EnumWindows((h, l) => { int p; GetWindowThreadProcessId(h, out p); if (p == pid && IsWindowVisible(h) && T(h, true).StartsWith("Premiere Pro")) PostMessageW(h, 0x10, IntPtr.Zero, IntPtr.Zero); return true; }, IntPtr.Zero); }); }
  // Fechar com o projeto mexido abre "salvar?", com Sim marcado: Enter responde, e o projeto e sempre o de teste. So vale para o aviso que apareceu
  // depois do pedido: o que ja estava la pode perguntar outra coisa. Um por vez, e o mesmo so de novo depois de 2 s. Devolve o aviso, ou nada.
  [DllImport("user32.dll")] static extern bool IsChild(IntPtr p, IntPtr h);
  public static string Responder(int pid) { string o = ""; if (antes != null) La(() => { var h = Avisos(pid).Find((x) => !antes.Contains(x)); if (h == IntPtr.Zero) return;
    Re r; GetWindowRect(h, out r); o = "#32770 " + (r.R - r.L) + "x" + (r.B - r.T) + " " + T(h, false); if (h == respondido && Environment.TickCount - quando < 2000) return;
    int p; respondido = h; quando = Environment.TickCount; var g = new GI(); g.cb = Marshal.SizeOf(typeof(GI)); var q = GetGUIThreadInfo(GetWindowThreadProcessId(h, out p), ref g) && IsChild(h, g.foco) ? g.foco : h;
    PostMessageW(q, 0x100, new IntPtr(13), new IntPtr(0x1C0001)); PostMessageW(q, 0x101, new IntPtr(13), new IntPtr(unchecked((int)0xC01C0001))); }); return o; }
}
'@

$estado = [ordered]@{ fase = 'comecando'; pid = 0; motivo = ''; saiu = $null; segundos = 0 }
function Write-Estado([string] $fase, [string] $motivo) {
  $estado.fase = $fase; if ($motivo) { $estado.motivo = $motivo }; $estado.segundos = [int] $relogio.Elapsed.TotalSeconds
  $n = "$($d.pasta)\estado.novo"; [IO.File]::WriteAllText($n, ($estado | ConvertTo-Json -Compress))
  # Com alguem lendo o arquivo neste instante, o Windows recusa a troca, e uma prova inteira ja se perdeu por isso. Uma leitura acaba logo.
  for ($ate = $relogio.Elapsed.TotalSeconds + 5; ; Start-Sleep -Milliseconds 50) { try { [IO.File]::Move($n, "$($d.pasta)\estado.json", $true); return } catch { if ($relogio.Elapsed.TotalSeconds -gt $ate) { throw } } }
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
$chave = if ($d.registro) { $d.registro } elseif (!$d.ensaio) { 'HKCU\Software\ThresholdMods' }
try {
  [void](Restore-Atalhos)  # de uma sessao que caiu antes de devolver
  # As opcoes dos mods, o modo seguro e o layout sao da pessoa. Uma queda aqui poria o mod dela no modo seguro.
  if ($chave) {
    reg.exe export $chave $reg /y 2>&1 | Out-Null
    reg.exe export "$chave\Config" "$reg.config" /y 2>&1 | Out-Null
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
  $avisado = ''; $telas = 0
  # Com uma tecla como Shift, Ctrl ou Alt abaixada na hora em que ele abre, o Premiere mostra as "Opcoes de redefinicao" e espera. A pessoa digitando
  # faz isso sem querer, e ali ninguem ve. Os titulos sao os dos dicionarios dele, do 2024 ao 2027; o 2020 nao tem essa tela.
  $redefinir = '^(Reset options|Op..es de redefini..o|Restablecer opciones|Options de r.initialisation|Opzioni di ripristino|Optionen zur.cksetzen|\u0421\u0431\u0440\u043E\u0441 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u043E\u0432|\u30AA\u30D7\u30B7\u30E7\u30F3\u3092\u30EA\u30BB\u30C3\u30C8|\uC7AC\uC124\uC815 \uC635\uC158|\u91CD\u7F6E\u9009\u9879)$'
  while (Test-Vivo $filho) {
    Start-Sleep -Milliseconds 400
    $motivo = if (!(Test-Vivo $script:meu)) { 'O Premiere fechou no meio das provas' }
      elseif (Get-Abertos) { 'Outro Premiere foi aberto durante as provas: o resultado nao valeria' }
      elseif (!(Test-Vivo $d.dono)) { 'Quem pediu saiu' }
      elseif (Test-Path -LiteralPath "$($d.pasta)\parar") { 'Parado a pedido' }
      elseif ($relogio.Elapsed.TotalMinutes -gt $d.minutos) { "Passou de $($d.minutos) minutos" }
    if ($motivo) { Restore-ParaEla; Stop-Arvore $filho; Write-Estado 'parou' $motivo; break }
    # Um aviso do Premiere aberto para tudo ate alguem responder, e aqui ninguem ve. Fica escrito qual e.
    $j = @([Area]::Janelas($script:meu) | Where-Object { $_ -like '#32770*' }) -join ' | '
    if ($j -match ($redefinir -replace '^\^|\$$')) {
      if ($telas++ -gt 60) { Stop-Arvore $filho; Write-Estado 'parou' 'O Premiere ficou na tela de redefinicao: uma tecla estava abaixada quando ele abriu'; break }
      if ($telas % 4 -eq 2) { [Area]::Continuar($script:meu, $redefinir) }
    }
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
      # Pedir de novo com um aviso aberto so empilha outro igual: eram seis, nenhum respondido, e ele so saia a forca.
      Restore-ParaEla; if (!$p.HasExited) { Close-Projetos }; $dito = ''; $falta = 0
      for ($i = 0; $i -lt 120 -and !$p.HasExited; $i++) {
        Restore-ParaEla; $aviso = ''
        try { $aviso = [Area]::Responder($script:meu); if (!$aviso -and $falta-- -le 0) { [Area]::Fechar($script:meu); $falta = 20 } } catch { }
        if ($aviso -and $aviso -ne $dito) { $dito = $aviso; Add-Content -LiteralPath "$($d.pasta)\janelas.txt" "$([int] $relogio.Elapsed.TotalSeconds) s  fechando: $aviso" }
        Start-Sleep -Milliseconds 500
      }
      if (!$p.HasExited) { $estado.saiu = 'encerrado'; $estado.janelas = @([Area]::Janelas($script:meu)); Stop-Arvore $script:meu; [void] $p.WaitForExit(15000) } else { $estado.saiu = '0x{0:x}' -f $p.ExitCode }
    }
    # O relatorio de erro da Adobe fica aberto na area escondida, e a prenderia ate a pessoa sair da conta.
    foreach ($q in Get-CimInstance Win32_Process -Filter "ParentProcessId=$($script:meu)" -ErrorAction SilentlyContinue) { if ($q.Name -match 'Crash|^CR') { Stop-Process -Id $q.ProcessId -Force -ErrorAction SilentlyContinue } }
  }
  if ($d.vidro) { [Area]::SemVidro(); $estado.teclado = "$([Area]::Pegou) $([Area]::Devolveu) $([Area]::Preso)" }
  # Com outro Premiere aberto, o atalho e o layout sao devolvidos assim mesmo: o certo e o da pessoa.
  try { [void](Restore-Atalhos); Remove-Marca } catch { Write-Estado 'erro' "Nao devolvi os atalhos: $($_.Exception.Message)"; $codigo = 1 }
  if ($guardei) {
    # Com o da pessoa ja aberto, so as escolhas dela: o resto e o motor dele que acabou de escrever. Se ja voltaram, ficam: ela pode ter mudado alguma.
    if (!(Get-Abertos)) { Restore-Opcoes $reg } elseif (!$voltaram) { Restore-Opcoes "$reg.config" }
    foreach ($o in Get-ChildItem $perfil -Directory -ErrorAction SilentlyContinue) { $para = [IO.File]::ReadAllText("$($o.FullName)\de.txt"); foreach ($x in Get-ChildItem $o.FullName | Where-Object Name -ne 'de.txt') { Copy-Item -LiteralPath $x.FullName $para -Recurse -Force } }
  }
  Write-Estado $(if ($estado.motivo) { $estado.fase } else { 'pronto' })
}
exit $codigo
