# Manda ao Premiere de teste os avisos que o Windows manda a todo mundo quando a cor ou o tema do sistema muda.
# Com o Tema ligado, um deles fazia o 2024 chamar a si mesmo ate a pilha acabar, e o Premiere caia (30/12/2026).
$p = @(Get-Process 'Adobe Premiere Pro' -EA SilentlyContinue | Where-Object { !$env:TH_PREMIERE -or $_.FileVersion -like "$env:TH_PREMIERE.*" })
if ($p.Count -ne 1) { '{"erro":"abra um Premiere so"}'; exit 1 }
Add-Type @'
using System;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class Av{delegate bool F(IntPtr h,IntPtr l);[DllImport("user32")]static extern bool EnumWindows(F f,IntPtr l);[DllImport("user32")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);
[DllImport("user32",CharSet=CharSet.Unicode)]static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,string l,uint f,uint t,out IntPtr r);[DllImport("user32")]static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,IntPtr l,uint f,uint t,out IntPtr r);
public static int Todos(uint id){var o=new List<IntPtr>();IntPtr r;EnumWindows((h,l)=>{uint p;GetWindowThreadProcessId(h,out p);if(p==id)o.Add(h);return true;},IntPtr.Zero);
foreach(var h in o){foreach(var s in new[]{"ImmersiveColorSet","WindowsThemeElement"})SendMessageTimeout(h,0x1A,IntPtr.Zero,s,2,8000,out r);foreach(var m in new uint[]{0x15,0x31A,0x320})SendMessageTimeout(h,m,IntPtr.Zero,IntPtr.Zero,2,8000,out r);}return o.Count;}}
'@
$t = Get-Date; $n = [Av]::Todos($p[0].Id); $ms = [int]((Get-Date) - $t).TotalMilliseconds; Start-Sleep -Milliseconds 300; $v = Get-Process -Id $p[0].Id -EA SilentlyContinue
@{ janelas = $n; ms = $ms; vivo = [bool]$v; responde = [bool]($v -and $v.Responding) } | ConvertTo-Json -Compress
