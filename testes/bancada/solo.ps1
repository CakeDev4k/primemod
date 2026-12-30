# Os botoes S do solo de video no Premiere de teste, sem o mouse da pessoa. -clica N: aperta o N-esimo, de cima para baixo.
param([int] $clica = -1)
$p = @(Get-Process 'Adobe Premiere Pro' -EA SilentlyContinue | Where-Object { !$env:TH_PREMIERE -or $_.FileVersion -like "$env:TH_PREMIERE.*" })  # TH_PREMIERE=24 escolhe um, com dois abertos
Add-Type @'
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class So{public delegate bool D(IntPtr h,IntPtr l);public struct R{public int L,T,X,B;}
[DllImport("user32.dll")]static extern bool SetProcessDpiAwarenessContext(IntPtr v);[DllImport("user32.dll")]static extern bool EnumWindows(D d,IntPtr l);[DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr p,D d,IntPtr l);
[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int p);[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int InternalGetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
public static bool Teste(int id){SetProcessDpiAwarenessContext(new IntPtr(-4));var ok=false;EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);var s=new StringBuilder(600);if(p==id){InternalGetWindowText(h,s,600);if(s.ToString().Contains("\\teste-parent"))ok=true;}return true;},IntPtr.Zero);return ok;}
public static List<IntPtr> Botoes(int id){var o=new List<IntPtr>();EnumWindows((t,k)=>{int p;GetWindowThreadProcessId(t,out p);if(p==id)EnumChildWindows(t,(h,l)=>{var s=new StringBuilder(99);GetClassName(h,s,99);if(s.ToString().StartsWith("ThSolo-")&&IsWindowVisible(h))o.Add(h);return true;},IntPtr.Zero);return true;},IntPtr.Zero);return o;}}
'@
if ($p.Count -ne 1 -or ![So]::Teste($p[0].Id)) { '{"erro":"o Premiere aberto nao esta no projeto de teste"}'; exit 1 }
$bs = @([So]::Botoes($p[0].Id) | ForEach-Object { $r = New-Object So+R; [void][So]::GetWindowRect($_, [ref]$r); [pscustomobject]@{ h = $_; x = $r.L; y = $r.T; w = $r.X - $r.L } } | Sort-Object y)
if ($clica -ge 0 -and $clica -lt $bs.Count) { $h = $bs[$clica].h; [void][So]::PostMessage($h, 0x201, [IntPtr]1, [IntPtr]0x50005); Start-Sleep -Milliseconds 40; [void][So]::PostMessage($h, 0x202, [IntPtr]0, [IntPtr]0x50005) }
@{ botoes = @($bs | ForEach-Object { , @($_.x, $_.y, $_.w) }) } | ConvertTo-Json -Compress
