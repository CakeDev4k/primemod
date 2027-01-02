# Fala com o Effect Controls do Premiere de teste pelas mensagens da janela, sem o mouse da pessoa.
# -acao ver | mostrar | digitar | delete | clicar | faixa | grafico (abre ou fecha)   (x, y: na janela do painel; em "faixa", na faixa da trava)
param([string]$acao, [int]$x, [int]$y, [string]$botao = 'e', [string]$texto)
$p = @(Get-Process 'Adobe Premiere Pro' -EA SilentlyContinue | Where-Object { !$env:TH_PREMIERE -or $_.FileVersion -like "$env:TH_PREMIERE.*" })
Add-Type @'
using System;using System.Text;using System.Runtime.InteropServices;
public static class Pn{public delegate bool D(IntPtr h,IntPtr l);
[DllImport("user32.dll")]public static extern bool EnumWindows(D d,IntPtr l);[DllImport("user32.dll")]public static extern bool EnumChildWindows(IntPtr p,D d,IntPtr l);
[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out int p);[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]public static extern IntPtr GetParent(IntPtr h);
[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern int MapWindowPoints(IntPtr a,IntPtr b,ref R r,int n);
[DllImport("user32.dll")]public static extern bool GetGUIThreadInfo(uint t,ref I i);public struct I{public int cb,f;public IntPtr act,foc,cap,menu,mov,car;public int a,b,c,d;}
[DllImport("user32.dll")]public static extern bool IsWindowEnabled(IntPtr h);[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
[DllImport("user32.dll")]public static extern IntPtr GetMenu(IntPtr h);[DllImport("user32.dll")]public static extern IntPtr GetSubMenu(IntPtr m,int i);[DllImport("user32.dll")]public static extern int GetMenuItemCount(IntPtr m);[DllImport("user32.dll")]public static extern uint GetMenuItemID(IntPtr m,int i);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetMenuString(IntPtr m,uint i,StringBuilder s,int n,uint f);
public static uint Item(IntPtr m,string t){for(int i=0,n=GetMenuItemCount(m);i<n;i++){var s=new StringBuilder(256);GetMenuString(m,(uint)i,s,256,0x400);if(s.ToString().Replace("&","").Split('\t')[0]==t)return GetMenuItemID(m,i);var b=GetSubMenu(m,i);if(b!=IntPtr.Zero){var r=Item(b,t);if(r!=0)return r;}}return 0;}
public struct R{public int L,T,X,B;}[DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr d,uint f);public static IntPtr Graf,Bot,Faixa,Janela;[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int InternalGetWindowText(IntPtr h,StringBuilder s,int n);
public static string Titulo(int id){var o="";EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);if(p==id&&GetMenuItemCount(GetMenu(h))>4){var s=new StringBuilder(600);InternalGetWindowText(h,s,600);o=s.ToString();Janela=h;return false;}return true;},IntPtr.Zero);return o;}
public static void Acha(int id){EnumWindows((t,a)=>{int p;GetWindowThreadProcessId(t,out p);if(p==id)EnumChildWindows(t,(h,b)=>{var k=new StringBuilder(200);GetClassName(h,k,200);var s=k.ToString();if(s.StartsWith("ThCurvasBotao-"))Bot=h;if(s.StartsWith("ThCurvas-"))Graf=h;if(s.StartsWith("ThCurvasPreso-"))Faixa=h;return true;},IntPtr.Zero);return true;},IntPtr.Zero);}}
'@
if ($p.Count -ne 1 -or [Pn]::Titulo($p[0].Id) -notmatch '\\teste-parent') { '{"erro":"o Premiere aberto nao esta no projeto de teste"}'; exit 1 }
[Pn]::Acha($p[0].Id)
if ($acao -eq 'mostrar') { $j = [Pn]::Janela; $i = 0; foreach ($t in 'Effect Controls', 'Controles de efeito', 'Controles de efeitos', 'Controles de efectos') { if (!$i) { $i = [Pn]::Item([Pn]::GetMenu($j), $t) } }; if ($i) { [void][Pn]::PostMessage($j, 0x111, [IntPtr][int64]$i, [IntPtr]::Zero); Start-Sleep 2 } }
elseif ($acao -in 'digitar','delete') {
  $i = New-Object Pn+I; $i.cb = [Runtime.InteropServices.Marshal]::SizeOf($i); $q = 0; [void][Pn]::GetGUIThreadInfo([Pn]::GetWindowThreadProcessId([Pn]::Janela, [ref]$q), [ref]$i)
  $h = if ($i.foc -ne [IntPtr]::Zero) { $i.foc } else { [Pn]::GetParent([Pn]::Bot) }
  if ($acao -eq 'delete') { [void][Pn]::PostMessage($h, 0x100, [IntPtr]0x2e, [IntPtr]1); [void][Pn]::PostMessage($h, 0x101, [IntPtr]0x2e, [IntPtr]1) }
  else { foreach ($k in $texto.ToCharArray() + [char]13) { [void][Pn]::PostMessage($h, 0x100, [IntPtr][int]$k, [IntPtr]1); [void][Pn]::PostMessage($h, 0x101, [IntPtr][int]$k, [IntPtr]1); Start-Sleep -Milliseconds 40 } }
  Start-Sleep -Milliseconds 400
}
elseif ($acao -eq 'foto') { $r = New-Object Pn+R; [void][Pn]::GetWindowRect([Pn]::Graf, [ref]$r); Add-Type -AssemblyName System.Drawing; $b = New-Object Drawing.Bitmap ($r.X - $r.L), ($r.B - $r.T); $g = [Drawing.Graphics]::FromImage($b); $d = $g.GetHdc(); [void][Pn]::PrintWindow([Pn]::Graf, $d, 2); $g.ReleaseHdc($d); $b.Save($texto) }
elseif ($acao -ne 'ver') {
  $h = if ($acao -eq 'nografico') { [Pn]::Graf } elseif ($acao -eq 'grafico') { [Pn]::Bot } elseif ($acao -eq 'faixa') { [Pn]::Faixa } else { [Pn]::GetParent([Pn]::Bot) }
  $m = if ($botao -eq 'd') { 0x204, 0x205, 2 } else { 0x201, 0x202, 1 }
  $l = [IntPtr](($y -shl 16) -bor ($x -band 0xffff))
  [void][Pn]::PostMessage($h, $m[0], [IntPtr]$m[2], $l); Start-Sleep -Milliseconds 60; [void][Pn]::PostMessage($h, $m[1], [IntPtr]::Zero, $l); Start-Sleep -Milliseconds 400
}
$r = New-Object Pn+R; $v = $false; $pai = [Pn]::GetParent([Pn]::Bot)
if ([Pn]::Faixa -ne [IntPtr]::Zero) { $v = [Pn]::IsWindowVisible([Pn]::Faixa); [void][Pn]::GetWindowRect([Pn]::Faixa, [ref]$r); [void][Pn]::MapWindowPoints([IntPtr]::Zero, $pai, [ref]$r, 2) }
# livre: sem caixa de dialogo na frente. Com ela o Premiere recusa tudo, e a trava pareceria funcionar.
@{ livre = [Pn]::IsWindowEnabled([Pn]::Janela); painel = [int64]$pai; botao = [Pn]::IsWindowVisible([Pn]::Bot); grafico = [Pn]::IsWindowVisible([Pn]::Graf); faixa = $v; x = $r.L; y = $r.T; l = $r.X - $r.L; a = $r.B - $r.T } | ConvertTo-Json -Compress
