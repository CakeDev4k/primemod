# O menu do clipe, o Minimapa e a Miniatura no Premiere de teste, pelas mensagens das janelas.
# -acao ver: onde estao a timeline, os botoes S (um por faixa de video) e o Minimapa.
# -acao menu -x -y [-escolhe "Expressions>Wiggle Position"]: botao direito nesse ponto da timeline; diz os itens e escolhe um, ou fecha.
# -acao passos -lista '[[mensagem, x, y, wParam], ...]': manda a timeline o que o mouse mandaria.
# -acao mapa -x [-ate]: clica no Minimapa, com x de 0 a 1000 na largura dele; com -ate, aperta em x, arrasta e solta ali.   -foto: guarda a imagem da timeline.
# -acao icone -x [-escolhe "Music"]: clica no icone de faixa numero x, de cima para baixo desde 0; diz os itens do menu e escolhe um, ou fecha.
# Na escolha, "@7" e o item da posicao 7, e "#59298" o do comando 59298, onde ele estiver: serve quando o mod Menus desenha os itens e o texto deles nao se le.   -fotomenu: a imagem do menu aberto.
# -acao arvore -x -y: abre o menu do clipe, diz todos os itens com o numero de cada comando e se esta apagado (a), e fecha.
# -acao solta -escolhe "ThRaioX-" [-x -y]: a janela solta dessa classe; com -x e -y, em pontos a 100%, clica nela.   -foto: guarda a imagem dela.
# -acao parar -x -y: o unico que usa o mouse de verdade, por uns 3 s e so com a pessoa longe do PC; diz se a Miniatura apareceu.
param([string]$acao = 'ver', [int]$x, [int]$y, [string]$escolhe, [string]$lista, [string]$foto, [int]$ate = -1, [string]$fotomenu)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$p = @(Get-Process 'Adobe Premiere Pro' -EA SilentlyContinue | Where-Object { !$env:TH_PREMIERE -or $_.FileVersion -like "$env:TH_PREMIERE.*" })  # TH_PREMIERE=24 escolhe um, com dois abertos
Add-Type @'
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class Cl{public delegate bool D(IntPtr h,IntPtr l);public struct R{public int L,T,X,B;}public struct P{public int x,y;}public struct U{public uint n,t;}
[DllImport("user32.dll")]static extern bool SetProcessDpiAwarenessContext(IntPtr v);[DllImport("user32.dll")]static extern bool EnumWindows(D d,IntPtr l);[DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr p,D d,IntPtr l);
[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int p);[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern IntPtr GetParent(IntPtr h);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int InternalGetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);[DllImport("user32.dll")]static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,IntPtr l,uint f,uint t,out IntPtr r);
[DllImport("user32.dll")]public static extern IntPtr GetSubMenu(IntPtr m,int i);[DllImport("user32.dll")]public static extern int GetMenuItemCount(IntPtr m);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetMenuString(IntPtr m,uint i,StringBuilder s,int n,uint f);
[DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr d,uint f);[DllImport("user32.dll")]public static extern bool GetCursorPos(out P p);[DllImport("user32.dll")]public static extern bool ClientToScreen(IntPtr h,ref P p);[DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]static extern bool GetLastInputInfo(ref U u);
public static uint Parado(){var u=new U();u.n=8;GetLastInputInfo(ref u);return (uint)Environment.TickCount-u.t;}
static string Classe(IntPtr h){var s=new StringBuilder(120);GetClassName(h,s,120);return s.ToString();}
public static bool Teste(int id,out IntPtr j){SetProcessDpiAwarenessContext(new IntPtr(-4));var a=IntPtr.Zero;EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);var s=new StringBuilder(600);if(p==id){InternalGetWindowText(h,s,600);if(s.ToString().Contains("\\teste-parent"))a=h;}return true;},IntPtr.Zero);j=a;return a!=IntPtr.Zero;}
public static List<IntPtr> Filhas(int id,string c){var o=new List<IntPtr>();EnumWindows((t,k)=>{int p;GetWindowThreadProcessId(t,out p);if(p==id)EnumChildWindows(t,(h,l)=>{if(Classe(h).StartsWith(c)&&IsWindowVisible(h))o.Add(h);return true;},IntPtr.Zero);return true;},IntPtr.Zero);return o;}
public static List<IntPtr> Soltas(int id,string c){var o=new List<IntPtr>();EnumWindows((h,k)=>{int p;GetWindowThreadProcessId(h,out p);if(p==id&&Classe(h).StartsWith(c)&&IsWindowVisible(h))o.Add(h);return true;},IntPtr.Zero);return o;}
public static IntPtr Menu(IntPtr h){IntPtr r;SendMessageTimeout(h,0x1E1,IntPtr.Zero,IntPtr.Zero,2,2000,out r);return r;}
[DllImport("user32.dll")]public static extern uint GetMenuItemID(IntPtr m,int i);[DllImport("user32.dll")]public static extern uint GetMenuState(IntPtr m,uint i,uint f);[DllImport("user32.dll")]public static extern uint GetDpiForWindow(IntPtr h);
public static string[] Itens(IntPtr m){var n=GetMenuItemCount(m);var o=new string[Math.Max(0,n)];for(int i=0;i<n;i++){var s=new StringBuilder(256);GetMenuString(m,(uint)i,s,256,0x400);o[i]=s.ToString().Replace("&","").Split('\t')[0];}return o;}}
'@
$j = [IntPtr]::Zero
if ($p.Count -ne 1 -or ![Cl]::Teste($p[0].Id, [ref]$j)) { '{"erro":"o Premiere aberto nao esta no projeto de teste"}'; exit 1 }
$id = $p[0].Id
function Arv($m) { $n = [Cl]::Itens($m); for ($q = 0; $q -lt $n.Count; $q++) { $b = [Cl]::GetSubMenu($m, $q); @{ t = $n[$q]; id = [int64][Cl]::GetMenuItemID($m, $q); a = [bool]([Cl]::GetMenuState($m, $q, 0x400) -band 3); d = @(if ($b -ne 0) { Arv $b }) } } }
function Cam($a, $c) { for ($q = 0; $q -lt $a.Count; $q++) { if ($a[$q].d.Count) { $z = Cam $a[$q].d $c; if ($z) { return "@$q>$z" } } elseif ($a[$q].id -eq $c) { return "@$q" } } }
function Imagem($h, $arq) { Add-Type -AssemblyName System.Drawing; $r = Ret $h; $b = New-Object Drawing.Bitmap ($r.X - $r.L), ($r.B - $r.T); $g = [Drawing.Graphics]::FromImage($b); $d = $g.GetHdc(); [void][Cl]::PrintWindow($h, $d, 2); $g.ReleaseHdc($d); $g.Dispose(); $b.Save($arq) }
function Ret($h) { $r = New-Object Cl+R; [void][Cl]::GetWindowRect($h, [ref]$r); $r }
$mapa = @([Cl]::Filhas($id, 'ThMinimapa-')) | Select-Object -First 1
$ss = @([Cl]::Filhas($id, 'ThSolo-'))
$ic = @([Cl]::Filhas($id, 'ThIcone-'))
$tl = if ($ic) { [Cl]::GetParent($ic[0]) } elseif ($mapa) { [Cl]::GetParent($mapa) } elseif ($ss) { [Cl]::GetParent($ss[0]) } else { [IntPtr]::Zero }
if ($tl -eq 0) { '{"erro":"nao achei a timeline: ligue o Minimapa ou o Arrastar nas faixas"}'; exit 1 }
$t = Ret $tl
$o = @{ pid = $id; selos = @([Cl]::Soltas($id, 'ThSelos-') | ForEach-Object { $r = Ret $_; , @(($r.L - $t.L), ($r.T - $t.T), ($r.X - $r.L), ($r.B - $r.T)) }); w = $t.X - $t.L; h = $t.B - $t.T; faixas = @($ss | ForEach-Object { $r = Ret $_; [int](($r.T + $r.B) / 2 - $t.T) } | Sort-Object) }
if ($mapa) { $r = Ret $mapa; $o.mapa = @(($r.L - $t.L), ($r.T - $t.T), ($r.X - $r.L), ($r.B - $r.T)) }
$ic = @($ic | Sort-Object { (Ret $_).T }); $o.icones = @($ic | ForEach-Object { $r = Ret $_; , @(($r.L - $t.L), ($r.T - $t.T), ($r.X - $r.L), ($r.B - $r.T)) })
$l = [IntPtr](($y -shl 16) -bor ($x -band 0xffff))
if ($acao -in 'menu', 'icone', 'arvore') {
  if ($acao -eq 'icone') { [void][Cl]::PostMessage($ic[$x], 0x201, 1, 0); [void][Cl]::PostMessage($ic[$x], 0x202, 0, 0) }
  else { [void][Cl]::PostMessage($tl, 0x200, 0, $l); [void][Cl]::PostMessage($tl, 0x204, 2, $l); Start-Sleep -Milliseconds 60; [void][Cl]::PostMessage($tl, 0x205, 0, $l) }
  $w = $null; for ($i = 0; $i -lt 60 -and !$w; $i++) { Start-Sleep -Milliseconds 50; $w = @([Cl]::Soltas($id, '#32768')) | Select-Object -First 1 }
  if (!$w) { '{"erro":"o menu do clipe nao abriu"}'; exit 1 }
  $m = [Cl]::Menu($w); $o.itens = @([Cl]::Itens($m)); $o.escolheu = $false
  if ($acao -eq 'arvore') { $o.arvore = @(Arv $m) }
  if ($escolhe -match '^#(\d+)$') { $z = Cam @(Arv $m) ([int64]$Matches[1]); if ($z) { $escolhe = $z; $o.caminho = $z } }
  if ($fotomenu) { Start-Sleep -Milliseconds 250; Imagem $w $fotomenu }
  foreach ($nome in @(if ($escolhe) { $escolhe -split '>' })) {
    $k = if ($nome -match '^@(\d+)$') { [int]$Matches[1] } else { [Array]::IndexOf([Cl]::Itens($m), $nome) }; if ($k -lt 0) { $o.faltou = $nome; $o.escolheu = $false; break }
    [void][Cl]::PostMessage($w, 0x1E5, [IntPtr]$k, 0); Start-Sleep -Milliseconds 80
    $sub = [Cl]::GetSubMenu($m, $k)
    # Marca de novo junto do Enter: na espera, o cursor da pessoa pode ter passado por outro item.
    if ($sub -eq 0) { [void][Cl]::PostMessage($w, 0x1E5, [IntPtr]$k, 0); [void][Cl]::PostMessage($w, 0x100, [IntPtr]0x0D, 0); $o.escolheu = $true; break }
    [void][Cl]::PostMessage($w, 0x1E3, 0, 0)
    $n = $null; for ($i = 0; $i -lt 40 -and !$n; $i++) { Start-Sleep -Milliseconds 50; if ($i % 10 -eq 9) { [void][Cl]::PostMessage($w, 0x1E5, [IntPtr]$k, 0); [void][Cl]::PostMessage($w, 0x1E3, 0, 0) }; $n = @([Cl]::Soltas($id, '#32768') | Where-Object { [Cl]::Menu($_) -eq $sub }) | Select-Object -First 1 }
    if (!$n) { $o.faltou = "$nome (nao abriu)"; break }
    $w = $n; $m = $sub; $o.dentro = @([Cl]::Itens($m))
  }
  # Sem escolha, o menu nao pode ficar aberto: prende o Premiere.
  for ($i = 0; $i -lt 10; $i++) { Start-Sleep -Milliseconds 100; $a = @([Cl]::Soltas($id, '#32768')); if (!$a) { break }; if (!$o.escolheu -or $i -gt 5) { [void][Cl]::PostMessage($a[0], 0x100, [IntPtr]0x1B, 0) } }
  $o.fechou = !@([Cl]::Soltas($id, '#32768')).Count
}
elseif ($acao -eq 'solta') {
  $w = @([Cl]::Soltas($id, $escolhe)) | Select-Object -First 1; $o.ha = [bool]$w
  if ($w) { $r = Ret $w; $o.janela = @($r.L, $r.T, ($r.X - $r.L), ($r.B - $r.T)); if ($foto) { Imagem $w $foto; $foto = '' }
    if ($PSBoundParameters.ContainsKey('x')) { $e = [Cl]::GetDpiForWindow($w) / 96; [void][Cl]::PostMessage($w, 0x202, 0, [IntPtr](([int]($y * $e) -shl 16) -bor ([int]($x * $e) -band 0xffff))) } }
}
elseif ($acao -eq 'passos') {
  foreach ($q in ($lista | ConvertFrom-Json)) {
    $c = New-Object Cl+P; $c.x = $q[1]; $c.y = $q[2]; if ($q[0] -in 0x20a, 0x20e) { [void][Cl]::ClientToScreen($tl, [ref]$c) }  # a roda vem em pontos da tela
    [void][Cl]::PostMessage($tl, $q[0], [IntPtr][int64]$q[3], [IntPtr](($c.y -shl 16) -bor ($c.x -band 0xffff))); Start-Sleep -Milliseconds 25
  }
}
elseif ($acao -eq 'mapa') {
  if (!$mapa) { '{"erro":"o Minimapa nao esta na tela"}'; exit 1 }
  $l = [IntPtr]((5 -shl 16) -bor [int]($x / 1000 * $o.mapa[2])); [void][Cl]::PostMessage($mapa, 0x201, 1, $l); Start-Sleep -Milliseconds 40
  if ($ate -ge 0) { for ($i = 1; $i -le 10; $i++) { $l = [IntPtr]((5 -shl 16) -bor [int](($x + ($ate - $x) * $i / 10) / 1000 * $o.mapa[2])); [void][Cl]::PostMessage($mapa, 0x200, 1, $l); Start-Sleep -Milliseconds 30 } }
  [void][Cl]::PostMessage($mapa, 0x202, 0, $l)
}
elseif ($acao -eq 'parar') {
  if ([Cl]::Parado() -lt 20000) { $o.ocupado = $true }
  else {
    $c = New-Object Cl+P; [void][Cl]::GetCursorPos([ref]$c); $f = [Cl]::GetForegroundWindow()
    try {
      [void][Cl]::SetForegroundWindow($j); $o.frente = [Cl]::GetForegroundWindow() -eq $j
      [void][Cl]::SetCursorPos($t.L + $x - 12, $t.T + $y); Start-Sleep -Milliseconds 60; [void][Cl]::SetCursorPos($t.L + $x, $t.T + $y)
      $a = $null; $k = Get-Date; for ($i = 0; $i -lt 60 -and !$a; $i++) { Start-Sleep -Milliseconds 50; $a = @([Cl]::Soltas($id, 'ThMiniatura-')) | Select-Object -First 1 }
      if ($a) { $r = Ret $a; $o.miniatura = @(($r.L - $t.L), ($r.T - $t.T), ($r.X - $r.L), ($r.B - $r.T)); $o.ms = [int]((Get-Date) - $k).TotalMilliseconds
        [void][Cl]::SetCursorPos($t.L + $x + 30, $t.T + $y); Start-Sleep -Milliseconds 200; $o.sumiu = !@([Cl]::Soltas($id, 'ThMiniatura-')).Count }
    } finally { [void][Cl]::SetCursorPos($c.x, $c.y); if ($f -ne 0) { [void][Cl]::SetForegroundWindow($f) } }
  }
}
if ($foto) {
  Add-Type -AssemblyName System.Drawing
  $b = New-Object Drawing.Bitmap $o.w, $o.h; $g = [Drawing.Graphics]::FromImage($b); $d = $g.GetHdc(); [void][Cl]::PrintWindow($tl, $d, 2); $g.ReleaseHdc($d); $g.Dispose(); $b.Save($foto)
}
$o | ConvertTo-Json -Compress -Depth 9
