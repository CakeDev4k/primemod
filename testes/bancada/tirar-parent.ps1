# A janela Remove Attributes do Premiere de teste, por mensagens. -acao abrir | foto (-sai) | tirar | fechar
param([string]$acao, [string]$sai)
Add-Type -ReferencedAssemblies System.Drawing.Common, System.Drawing.Primitives, System.Runtime.InteropServices @'
using System;using System.Text;using System.Runtime.InteropServices;
public static class Ta{public delegate bool D(IntPtr h,IntPtr l);
[DllImport("user32.dll")]public static extern bool EnumWindows(D d,IntPtr l);[DllImport("user32.dll")]public static extern bool EnumChildWindows(IntPtr p,D d,IntPtr l);[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out int p);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetClassName(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int InternalGetWindowText(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);[DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr d,uint f);[DllImport("user32.dll")]public static extern bool IsWindowEnabled(IntPtr h);
[DllImport("user32.dll")]public static extern IntPtr GetMenu(IntPtr h);[DllImport("user32.dll")]public static extern IntPtr GetSubMenu(IntPtr m,int i);[DllImport("user32.dll")]public static extern int GetMenuItemCount(IntPtr m);[DllImport("user32.dll")]public static extern uint GetMenuItemID(IntPtr m,int i);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern int GetMenuString(IntPtr m,uint i,StringBuilder s,int n,uint f);
public static uint Item(IntPtr m,string t){for(int i=0,n=GetMenuItemCount(m);i<n;i++){var s=new StringBuilder(256);GetMenuString(m,(uint)i,s,256,0x400);if(s.ToString().Replace("&","").Split('\t')[0]==t)return GetMenuItemID(m,i);var b=GetSubMenu(m,i);if(b!=IntPtr.Zero){var r=Item(b,t);if(r!=0)return r;}}return 0;}
public struct R{public int L,T,X,B;}public static IntPtr Pr,Dela,Bot;public static string Tit="";
public static void Acha(int id){Pr=Dela=Bot=IntPtr.Zero;EnumWindows((t,a)=>{int p;GetWindowThreadProcessId(t,out p);if(p!=id)return true;var s=new StringBuilder(600);InternalGetWindowText(t,s,600);if(GetMenuItemCount(GetMenu(t))>4){Pr=t;Tit=s.ToString();}else if(s.ToString()=="Remove Attributes"){Dela=t;EnumChildWindows(t,(h,b)=>{var k=new StringBuilder(200);GetClassName(h,k,200);if(k.ToString().StartsWith("ThAninhar-"))Bot=h;return true;},IntPtr.Zero);}return true;},IntPtr.Zero);}}
'@
$p = @(Get-Process 'Adobe Premiere Pro' -EA SilentlyContinue); if ($p.Count -ne 1) { 'nenhum Premiere'; exit 1 }
[Ta]::Acha($p[0].Id); if ([Ta]::Tit -notmatch '\\teste-parent') { 'nao e o projeto de teste'; exit 1 }
if ($acao -eq 'abrir') { $i = [Ta]::Item([Ta]::GetMenu([Ta]::Pr), 'Remove Attributes...'); [void][Ta]::PostMessage([Ta]::Pr, 0x111, [IntPtr][int64]$i, 0); Start-Sleep -Milliseconds 2500; "item $i" }
elseif ($acao -eq 'tirar') { [void][Ta]::PostMessage([Ta]::Bot, 0x201, 1, [IntPtr]0xA0020); [void][Ta]::PostMessage([Ta]::Bot, 0x202, 0, [IntPtr]0xA0020); Start-Sleep 1 }
elseif ($acao -eq 'fechar') { [void][Ta]::PostMessage([Ta]::Dela, 0x10, 0, 0); Start-Sleep 1 }
elseif ($acao -eq 'foto') { $r = New-Object Ta+R; [void][Ta]::GetWindowRect([Ta]::Dela, [ref]$r); $b = New-Object Drawing.Bitmap ($r.X - $r.L), ($r.B - $r.T); $g = [Drawing.Graphics]::FromImage($b); $d = $g.GetHdc(); [void][Ta]::PrintWindow([Ta]::Dela, $d, 2); $g.ReleaseHdc($d); $b.Save($sai) }
[Ta]::Acha($p[0].Id); "janela $([Ta]::Dela) botao $([Ta]::Bot) Premiere livre $([Ta]::IsWindowEnabled([Ta]::Pr))"
