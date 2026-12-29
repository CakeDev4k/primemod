# Fala com a janela de aninhar do Premiere de teste por mensagens, sem o mouse da pessoa.
# -acao nest | ver | comando (x: id do menu) | timeline | clicar (x, y em pontos a 100%) | ok-dela (Enter na do Premiere) | foto (-sai arquivo)
param([string]$acao, [double]$x, [double]$y, [string]$sai)
Add-Type -ReferencedAssemblies System.Drawing.Common, System.Drawing.Primitives, System.Runtime.InteropServices @'
using System;using System.Text;using System.Runtime.InteropServices;
public static class An{public delegate bool D(IntPtr h,IntPtr l);
[DllImport("user32.dll")]public static extern bool EnumWindows(D d,IntPtr l);[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out int p);[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int InternalGetWindowText(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern bool GetClientRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern uint GetDpiForWindow(IntPtr h);[DllImport("user32.dll")]public static extern bool IsWindowEnabled(IntPtr h);
[DllImport("dwmapi.dll")]public static extern int DwmGetWindowAttribute(IntPtr h,int a,out int v,int n);[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);[DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr d,uint f);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr FindWindowEx(IntPtr p,IntPtr a,string c,string t);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr SendMessage(IntPtr h,uint m,IntPtr w,StringBuilder l);
[DllImport("user32.dll")]public static extern IntPtr GetMenu(IntPtr h);[DllImport("user32.dll")]public static extern IntPtr GetSubMenu(IntPtr m,int i);[DllImport("user32.dll")]public static extern int GetMenuItemCount(IntPtr m);[DllImport("user32.dll")]public static extern uint GetMenuItemID(IntPtr m,int i);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetMenuString(IntPtr m,uint i,StringBuilder s,int n,uint f);
public static uint Primeiro(IntPtr m,string t){for(int i=0,n=GetMenuItemCount(m);i<n;i++){var s=new StringBuilder(256);GetMenuString(m,(uint)i,s,256,0x400);var b=GetSubMenu(m,i);if(b==IntPtr.Zero)continue;if(s.ToString().Replace("&","")==t)return GetMenuItemID(b,0);var r=Primeiro(b,t);if(r!=0)return r;}return 0;}
public static uint Item(IntPtr m,string t){for(int i=0,n=GetMenuItemCount(m);i<n;i++){var s=new StringBuilder(256);GetMenuString(m,(uint)i,s,256,0x400);if(s.ToString().Replace("&","").Split('\t')[0]==t)return GetMenuItemID(m,i);var b=GetSubMenu(m,i);if(b!=IntPtr.Zero){var r=Item(b,t);if(r!=0)return r;}}return 0;}
[DllImport("user32.dll")]public static extern bool GetGUIThreadInfo(uint t,ref I i);public struct I{public int cb,f;public IntPtr act,foc,cap,menu,mov,car;public int a,b,c,d;}
public static string Foco(){int p;var i=new I();i.cb=Marshal.SizeOf(i);GetGUIThreadInfo(GetWindowThreadProcessId(Pr,out p),ref i);var k=new StringBuilder(200);InternalGetWindowText(i.foc,k,200);R r;GetWindowRect(i.foc,out r);return "act "+(i.act==Pr)+" foco "+(long)i.foc+" '"+k+"' "+r.L+","+r.T+" "+(r.X-r.L)+"x"+(r.B-r.T);}
public struct R{public int L,T,X,B;}public static IntPtr Pr,Nossa,Dela;public static string Tit="";
public static void Acha(int id){EnumWindows((t,a)=>{int p;GetWindowThreadProcessId(t,out p);if(p!=id)return true;var k=new StringBuilder(200);GetClassName(t,k,200);var s=new StringBuilder(600);InternalGetWindowText(t,s,600);if(GetMenuItemCount(GetMenu(t))>4){Pr=t;Tit=s.ToString();}else if(k.ToString().StartsWith("ThAninhar-"))Nossa=t;else if(s.ToString()=="Nested Sequence Name")Dela=t;return true;},IntPtr.Zero);}}
'@
$p = @(Get-Process 'Adobe Premiere Pro' -EA SilentlyContinue)
if ($p.Count -ne 1) { '{"erro":"mais de um Premiere, ou nenhum"}'; exit 1 }
[An]::Acha($p[0].Id)
if ([An]::Tit -notmatch '\\teste-parent') { '{"erro":"o Premiere aberto nao esta no projeto de teste"}'; exit 1 }
if ($acao -eq 'nest') { $i = [An]::Item([An]::GetMenu([An]::Pr), 'Nest...'); if (!$i) { '{"erro":"sem o item Nest"}'; exit 1 }; [void][An]::PostMessage([An]::Pr, 0x111, [IntPtr][int64]$i, 0); Start-Sleep -Milliseconds 1500; [An]::Acha($p[0].Id) }
elseif ($acao -eq 'comando') { [void][An]::PostMessage([An]::Pr, 0x111, [IntPtr][int64]$x, 0); Start-Sleep -Milliseconds 1500 }
elseif ($acao -eq 'timeline') { $i = [An]::Primeiro([An]::GetMenu([An]::Pr), 'Timelines'); [void][An]::PostMessage([An]::Pr, 0x111, [IntPtr][int64]$i, 0); Start-Sleep -Milliseconds 800 }
elseif ($acao -eq 'clicar') { $d = [An]::GetDpiForWindow([An]::Nossa) / 96; $l = [IntPtr](([int]($y * $d) -shl 16) -bor [int]($x * $d)); [void][An]::PostMessage([An]::Nossa, 0x201, 1, $l); Start-Sleep -Milliseconds 60; [void][An]::PostMessage([An]::Nossa, 0x202, 0, $l); Start-Sleep -Milliseconds 700 }
elseif ($acao -eq 'foto') { $h = if ([An]::Nossa -ne 0) { [An]::Nossa } else { [An]::Dela }; $r = New-Object An+R; [void][An]::GetWindowRect($h, [ref]$r); $b = New-Object Drawing.Bitmap ($r.X - $r.L), ($r.B - $r.T); $g = [Drawing.Graphics]::FromImage($b); $d = $g.GetHdc(); [void][An]::PrintWindow($h, $d, 2); $g.ReleaseHdc($d); $b.Save($sai) }
[An]::Nossa = [An]::Dela = 0; [An]::Acha($p[0].Id)
function Estado($h) { if ($h -eq 0) { return $null }; $r = New-Object An+R; [void][An]::GetWindowRect($h, [ref]$r); $c = 0; [void][An]::DwmGetWindowAttribute($h, 14, [ref]$c, 4); @{ visivel = [An]::IsWindowVisible($h); escondida = $c; ativa = [An]::IsWindowEnabled($h); x = $r.L; y = $r.T; l = $r.X - $r.L; a = $r.B - $r.T } }
$nome = $null; if ([An]::Nossa -ne 0) { $e = [An]::FindWindowEx([An]::Nossa, 0, 'Edit', $null); $s = New-Object Text.StringBuilder 300; [void][An]::SendMessage($e, 0xD, [IntPtr]300, $s); $nome = "$s" }
@{ livre = [An]::IsWindowEnabled([An]::Pr); nossa = Estado ([An]::Nossa); dela = Estado ([An]::Dela); nome = $nome; foco = [An]::Foco() } | ConvertTo-Json -Compress
