# O Puppet no Premiere de teste, pelas mensagens das janelas: nao move o mouse da pessoa.
# -acao ver: o botao do Puppet, o estado da ferramenta e as janelas de painel.
# -acao botao: aperta o botao.   -acao passos -janela <n> -lista '[[mensagem, x, y, wParam], ...]': manda a uma janela o que o mouse mandaria.
# -acao mouse -lista '[[x, y], ...]' [-alt]: aperta no primeiro ponto do monitor, arrasta pelos outros e solta. Pede o arquivo
#   %LOCALAPPDATA%\ThresholdMods\puppet-registrar antes de o Premiere abrir: com ele, o efeito aceita esta posicao no lugar da do mouse.
# -acao foto -janela <n> -foto <png>: guarda a imagem da janela.
param([string]$acao = 'ver', [long]$janela, [string]$lista, [string]$foto, [switch]$alt)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class Pu{public delegate bool D(IntPtr h,IntPtr l);public struct R{public int L,T,X,B;}
[DllImport("user32.dll")]static extern bool SetProcessDpiAwarenessContext(IntPtr v);[DllImport("user32.dll")]static extern bool EnumWindows(D d,IntPtr l);[DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr p,D d,IntPtr l);
[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out int p);[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll")]public static extern bool IsIconic(IntPtr h);[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern IntPtr GetParent(IntPtr h);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int InternalGetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);
[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);[DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr d,uint f);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr GetProp(IntPtr h,string n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern bool SetProp(IntPtr h,string n,IntPtr v);[DllImport("user32.dll",CharSet=CharSet.Unicode)]public static extern IntPtr RemoveProp(IntPtr h,string n);
public static string Classe(IntPtr h){var s=new StringBuilder(120);GetClassName(h,s,120);return s.ToString();}public static string Texto(IntPtr h){var s=new StringBuilder(600);InternalGetWindowText(h,s,600);return s.ToString();}
public static IntPtr Teste(int id){SetProcessDpiAwarenessContext(new IntPtr(-4));var a=IntPtr.Zero;EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);if(p==id&&Texto(h).Contains("\\teste-parent"))a=h;return true;},IntPtr.Zero);return a;}
public static List<IntPtr> Todas(int id){var o=new List<IntPtr>();EnumWindows((t,k)=>{int p;GetWindowThreadProcessId(t,out p);if(p==id&&IsWindowVisible(t)){o.Add(t);EnumChildWindows(t,(h,l)=>{if(IsWindowVisible(h))o.Add(h);return true;},IntPtr.Zero);}return true;},IntPtr.Zero);return o;}}
'@
$p = @(Get-Process 'Adobe Premiere Pro' -EA SilentlyContinue | Where-Object { !$env:TH_PREMIERE -or $_.FileVersion -like "$env:TH_PREMIERE.*" })
$j = if ($p.Count -eq 1) { [Pu]::Teste($p[0].Id) } else { [IntPtr]::Zero }
if ($j -eq 0) { '{"erro":"o Premiere aberto nao esta no projeto de teste"}'; exit 1 }
$id = $p[0].Id
function Ret($h) { $r = New-Object Pu+R; [void][Pu]::GetWindowRect($h, [ref]$r); , @($r.L, $r.T, ($r.X - $r.L), ($r.B - $r.T)) }
if ($janela) { $dono = 0; [void][Pu]::GetWindowThreadProcessId([IntPtr]$janela, [ref]$dono); if ($dono -ne $id) { '{"erro":"essa janela nao e do Premiere"}'; exit 1 } }
$todas = [Pu]::Todas($id)
$botao = $todas | Where-Object { [Pu]::Classe($_) -like 'ThPuppet-*' } | Select-Object -First 1
# O monitor e o maior SubWindow da tela.
$monitor = $todas | Where-Object { [Pu]::Texto($_) -eq 'SubWindow' } | Sort-Object { $r = Ret $_; $r[2] * $r[3] } | Select-Object -Last 1
$o = @{ monitor = $(if ($monitor) { @([long]$monitor) + (Ret $monitor) }); minimizado = [Pu]::IsIconic($j); botao = $(if ($botao) { Ret $botao }) }
if ($acao -eq 'ver') { $o.janelas = @($todas | ForEach-Object { $r = Ret $_; if ($r[2] -gt 60 -and $r[3] -gt 60) { @{ h = [long]$_; pai = [long][Pu]::GetParent($_); c = [Pu]::Classe($_); t = [Pu]::Texto($_) -replace '^.*\\', ''; r = $r } } }) }
elseif ($acao -eq 'botao') {
  if (!$botao) { '{"erro":"o botao do Puppet nao esta na tela"}'; exit 1 }
  $l = [IntPtr](10 * 65536 + 10); [void][Pu]::PostMessage($botao, 0x201, 1, $l); [void][Pu]::PostMessage($botao, 0x202, 0, $l); Start-Sleep -Milliseconds 900
}
elseif ($acao -eq 'passos') { foreach ($q in ($lista | ConvertFrom-Json)) { [void][Pu]::PostMessage([IntPtr]$janela, $q[0], [IntPtr][int64]$q[3], [IntPtr](($q[2] -shl 16) -bor ($q[1] -band 0xffff))); Start-Sleep -Milliseconds 30 } }
elseif ($acao -eq 'mouse') {
  if (!$monitor) { '{"erro":"nao achei o monitor"}'; exit 1 }
  $ps = @($lista | ConvertFrom-Json); $k = 0
  function Ponto($m, $w, $q) { [void][Pu]::SetProp($j, 'ThPuppetTesteX', [IntPtr]($q[0] + 1)); [void][Pu]::SetProp($j, 'ThPuppetTesteY', [IntPtr]($q[1] + 1)); [void][Pu]::PostMessage($monitor, $m, [IntPtr]$w, [IntPtr](($q[1] -shl 16) -bor ($q[0] -band 0xffff))); Start-Sleep -Milliseconds 45 }
  [void][Pu]::SetProp($j, 'ThPuppetTesteAlt', [IntPtr][int][bool]$alt)
  try { Ponto 0x200 0 $ps[0]; Ponto 0x201 1 $ps[0]; for ($k = 1; $k -lt $ps.Count; $k++) { Ponto 0x200 1 $ps[$k] }; Ponto 0x202 0 $ps[-1]; Start-Sleep -Milliseconds 120 }
  finally { foreach ($n in 'ThPuppetTesteX', 'ThPuppetTesteY', 'ThPuppetTesteAlt') { [void][Pu]::RemoveProp($j, $n) } }
}
elseif ($acao -eq 'foto') {
  $r = Ret ([IntPtr]$janela); $b = New-Object Drawing.Bitmap $r[2], $r[3]; $g = [Drawing.Graphics]::FromImage($b); $d = $g.GetHdc()
  $o.saiu = [Pu]::PrintWindow([IntPtr]$janela, $d, 2); $g.ReleaseHdc($d); $b.Save($foto); $g.Dispose(); $b.Dispose()
}
$o.ferramenta = [int][Pu]::GetProp($j, 'ThresholdPuppet')
$o | ConvertTo-Json -Compress -Depth 5
