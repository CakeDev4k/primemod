# Manda gestos do mouse ao Premiere de teste pelas mensagens das janelas, sem o mouse da pessoa.
# -janela abre: volta da barra de tarefas atras das outras, sem ativar. -janela fecha: minimiza de novo.
# -passos: JSON com [painel, mensagem, x, y, wParam]; painel t (timeline), m (monitor) ou e (Controles de efeito);
#          mensagem numerica; ["", 0, ms] espera. Sem passos, so diz onde estao os paineis.
param([string] $janela, [string] $passos, [string] $foto)
$p = @(Get-Process 'Adobe Premiere Pro' -EA SilentlyContinue | Where-Object { !$env:TH_PREMIERE -or $_.FileVersion -like "$env:TH_PREMIERE.*" })  # TH_PREMIERE=24 escolhe um, com dois abertos
Add-Type @'
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class Gt{public delegate bool D(IntPtr h,IntPtr l);public struct R{public int L,T,X,B;}public struct P{public int x,y;}
[DllImport("user32.dll")]static extern bool SetProcessDpiAwarenessContext(IntPtr v);[DllImport("user32.dll")]static extern bool EnumWindows(D d,IntPtr l);[DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr p,D d,IntPtr l);
[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int p);[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll")]static extern IntPtr GetMenu(IntPtr h);[DllImport("user32.dll")]static extern int GetMenuItemCount(IntPtr m);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int InternalGetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]static extern bool ClientToScreen(IntPtr h,ref P p);
[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);[DllImport("user32.dll")]public static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int b,uint f);[DllImport("user32.dll")]public static extern bool IsIconic(IntPtr h);
[DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr d,uint f);
public static IntPtr Janela,T,M,E;static string Nome(IntPtr h){var s=new StringBuilder(600);InternalGetWindowText(h,s,600);return s.ToString();}
public static string Titulo(int id){SetProcessDpiAwarenessContext(new IntPtr(-4));var o="";EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);if(p==id&&GetMenuItemCount(GetMenu(h))>4){o=Nome(h);Janela=h;return false;}return true;},IntPtr.Zero);return o;}
public static List<IntPtr> Paineis(){var o=new List<IntPtr>();EnumChildWindows(Janela,(h,l)=>{R r;if(IsWindowVisible(h)&&Nome(h)=="DroverLord - TabPanel Window"&&GetWindowRect(h,out r)&&r.X-r.L>250&&r.B-r.T>120)o.Add(h);return true;},IntPtr.Zero);return o;}
public static bool Imagem(IntPtr p){var b=false;EnumChildWindows(p,(h,l)=>{R r;if(Nome(h)=="SubWindow"&&GetWindowRect(h,out r)&&r.X-r.L>=100&&r.B-r.T>=80)b=true;return true;},IntPtr.Zero);return b;}
public static bool Tem(IntPtr p,string t){var b=false;EnumChildWindows(p,(h,l)=>{if(Nome(h).Contains(t))b=true;var s=new StringBuilder(99);GetClassName(h,s,99);if(s.ToString().StartsWith(t))b=true;return true;},IntPtr.Zero);return b;}
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);
public static void Manda(IntPtr h,uint m,int x,int y,long w){P p;p.x=x;p.y=y;if(m==0x20a)ClientToScreen(h,ref p);PostMessage(h,m,new IntPtr(w),new IntPtr((p.y<<16)|(p.x&0xffff)));}}
'@
if ($p.Count -ne 1 -or [Gt]::Titulo($p[0].Id) -notmatch '\\teste-parent') { '{"erro":"o Premiere aberto nao esta no projeto de teste"}'; exit 1 }
$estava = [Gt]::IsIconic([Gt]::Janela)
if ($janela -eq 'abre' -and $estava) { [void][Gt]::ShowWindow([Gt]::Janela, 4); [void][Gt]::SetWindowPos([Gt]::Janela, [IntPtr]1, 0, 0, 0, 0, 0x13); Start-Sleep 3 }
if ($janela -eq 'fecha') { [void][Gt]::ShowWindow([Gt]::Janela, 7); exit 0 }
Add-Type -AssemblyName System.Drawing
function Foto($h) { $r = New-Object Gt+R; [void][Gt]::GetWindowRect($h, [ref]$r); $b = New-Object Drawing.Bitmap ($r.X - $r.L), ($r.B - $r.T); $g = [Drawing.Graphics]::FromImage($b); $d = $g.GetHdc(); [void][Gt]::PrintWindow($h, $d, 2); $g.ReleaseHdc($d); $g.Dispose(); $b }
# A timeline e o unico painel com a regua no alto e a metade: risquinhos finos, na mesma linha e a mesma distancia
# (a esquerda de 200 ficam os icones, que no 24 estao na altura da regua; texto tambem tem tracos finos, mas nao regulares). Sem ela na tela, ninguem clica em nada.
function Regua($h) {
  $b = Foto $h; $achou = $false; $seg = 0
  for ($y = 32; $y -lt [Math]::Min(110, $b.Height) -and !$achou; $y++) {
    $xs = @(for ($x = 200; $x -lt $b.Width - 5; $x++) {
      $a = $b.GetPixel($x - 1, $y).G
      if ([Math]::Abs($b.GetPixel($x, $y).G - $a) -gt 40 -and [Math]::Abs($b.GetPixel($x + 1, $y).G - $a) -lt 12) { $x }
    })
    if ($xs.Count -lt 6) { $seg = 0; continue }
    $v = @(for ($i = 1; $i -lt $xs.Count; $i++) { $xs[$i] - $xs[$i - 1] })
    $m = [int]($v | Group-Object | Sort-Object Count -Descending)[0].Name
    $bons = @($v | Where-Object { [Math]::Abs($_ - $m) -le 1 }).Count
    if ($m -ge 4 -and $bons -ge 4 -and $bons -ge $v.Count * 0.6 -and $xs[0] -gt 150 -and $xs[-1] -gt $b.Width * 0.8 -and $xs[0] -lt $b.Width / 2) { $seg++ } else { $seg = 0 }
    $achou = $seg -ge 3
  }
  $b.Dispose(); $achou
}
foreach ($h in [Gt]::Paineis()) {
  if ([Gt]::Imagem($h)) { $r = New-Object Gt+R; $q = New-Object Gt+R; [void][Gt]::GetWindowRect($h, [ref]$r); if ([Gt]::M -ne 0) { [void][Gt]::GetWindowRect([Gt]::M, [ref]$q) }; if ([Gt]::M -eq 0 -or $r.L -gt $q.L) { [Gt]::M = $h } }
  elseif ([Gt]::Tem($h, 'ThCurvas')) { [Gt]::E = $h }
  elseif (![Gt]::Tem($h, 'Chrome') -and (Regua $h)) { [Gt]::T = $h }
}
if ($passos -and [Gt]::T -eq 0) { '{"erro":"a timeline nao esta na tela"}'; exit 1 }
foreach ($s in @(if ($passos) { $passos | ConvertFrom-Json })) {
  if (!$s[0]) { Start-Sleep -Milliseconds $s[2]; continue }
  $h = switch ($s[0]) { 't' { [Gt]::T } 'm' { [Gt]::M } 'e' { [Gt]::E } }
  [Gt]::Manda($h, $s[1], $s[2], $s[3], $s[4]); Start-Sleep -Milliseconds 25
}
if ($passos) { Start-Sleep -Milliseconds 250 }
if ($foto) { $b = Foto ([Gt]::T); $b.Save($foto) }
$o = @{ minimizado = $estava; paineis = @([Gt]::Paineis() | ForEach-Object { [int64]$_ }) }
foreach ($k in 'T', 'M', 'E') { $h = [Gt]::$k; if ($h -ne 0) { $r = New-Object Gt+R; [void][Gt]::GetWindowRect($h, [ref]$r); $o[$k.ToLower()] = @([int64]$h, ($r.X - $r.L), ($r.B - $r.T)) } }
$o | ConvertTo-Json -Compress
