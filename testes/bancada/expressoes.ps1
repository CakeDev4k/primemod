# O campo de expressao no Effect Controls do Premiere de teste, pelas mensagens das janelas: nao mexe no mouse de ninguem.
# -acao painel: traz o Effect Controls para a frente.   -acao abre: abre ou fecha o Movimento, ou, com -i N, o efeito logo abaixo da linha N.
# -acao linhas: cada linha que o mod enxerga e se tem o sinal.   -acao sinal -i N: abre pelo "=" da linha N.   -acao alt -i N: Alt + clique no cronometro.
# -acao por -i N -texto "..." | sai -i N: abre pelo "=" e ja escreve ou tira, numa vez so.
# -acao escrever -texto "...": poe no campo e aplica.   -acao tirar | fechar | ver.   -foto: guarda a imagem do painel; -fotocampo, a do campo.
param([string]$acao = 'linhas', [int]$i, [string]$texto, [string]$foto, [string]$fotocampo)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$p = @(Get-Process 'Adobe Premiere Pro' -EA SilentlyContinue | Where-Object { !$env:TH_PREMIERE -or $_.FileVersion -like "$env:TH_PREMIERE.*" })
Add-Type @'
using System;using System.Text;using System.Collections.Generic;using System.Runtime.InteropServices;
public static class Ex{public delegate bool D(IntPtr h,IntPtr l);public struct R{public int L,T,X,B;}
[DllImport("user32.dll")]static extern bool SetProcessDpiAwarenessContext(IntPtr v);[DllImport("user32.dll")]static extern bool EnumWindows(D d,IntPtr l);[DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr p,D d,IntPtr l);
[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int p);[DllImport("user32.dll")]public static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll")]public static extern bool IsWindow(IntPtr h);[DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern bool GetClientRect(IntPtr h,out R r);[DllImport("user32.dll")]public static extern uint GetDpiForWindow(IntPtr h);
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int InternalGetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr FindWindowEx(IntPtr p,IntPtr a,string c,string t);
[DllImport("user32.dll")]public static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);[DllImport("user32.dll")]static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,IntPtr l,uint f,uint t,out IntPtr r);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,string l,uint f,uint t,out IntPtr r);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr SendMessageTimeout(IntPtr h,uint m,IntPtr w,StringBuilder l,uint f,uint t,out IntPtr r);
[DllImport("user32.dll")]static extern bool AttachThreadInput(uint a,uint b,bool c);[DllImport("kernel32.dll")]static extern uint GetCurrentThreadId();[DllImport("user32.dll")]static extern bool GetKeyboardState(byte[] b);[DllImport("user32.dll")]static extern bool SetKeyboardState(byte[] b);[DllImport("user32.dll")]public static extern bool PrintWindow(IntPtr h,IntPtr d,uint f);
[DllImport("user32.dll")]static extern IntPtr GetMenu(IntPtr h);[DllImport("user32.dll")]static extern IntPtr GetSubMenu(IntPtr m,int i);[DllImport("user32.dll")]static extern uint GetMenuItemID(IntPtr m,int i);[DllImport("user32.dll")]static extern int GetMenuItemCount(IntPtr m);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetMenuString(IntPtr m,uint i,StringBuilder s,int n,uint f);
// O comando do menu Window que traz o Effect Controls para a frente.
static uint Item(IntPtr m,int f){for(int i=0;i<GetMenuItemCount(m)&&f<4;i++){var s=new StringBuilder(200);GetMenuString(m,(uint)i,s,200,0x400);var t=s.ToString().Replace("&","").Split('\t')[0];if(t=="Effect Controls"||t=="Controles de efeito"||t=="Controles de efeitos"||t=="Controles de efectos")return GetMenuItemID(m,i);var u=GetSubMenu(m,i);if(u!=IntPtr.Zero){var r=Item(u,f+1);if(r!=0)return r;}}return 0;}
public static bool Abre(int id){bool a=false;EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);if(p==id&&IsWindowVisible(h)&&GetMenu(h)!=IntPtr.Zero){var i=Item(GetMenu(h),0);if(i!=0){a=PostMessage(h,0x111,new IntPtr((int)i),IntPtr.Zero);return false;}}return true;},IntPtr.Zero);return a;}
static string Classe(IntPtr h){var s=new StringBuilder(120);GetClassName(h,s,120);return s.ToString();}
public static bool Teste(int id){SetProcessDpiAwarenessContext(new IntPtr(-4));bool a=false;EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);var s=new StringBuilder(600);if(p==id){InternalGetWindowText(h,s,600);if(s.ToString().Contains("\\teste-parent"))a=true;}return true;},IntPtr.Zero);return a;}
public static IntPtr Ctl(int id){IntPtr h=IntPtr.Zero;while((h=FindWindowEx(new IntPtr(-3),h,null,null))!=IntPtr.Zero){int p;GetWindowThreadProcessId(h,out p);if(p==id&&Classe(h).StartsWith("ThExpressoesCtl-"))return h;}return h;}
public static List<IntPtr> Dentro(IntPtr pai,string c){var o=new List<IntPtr>();EnumChildWindows(pai,(h,l)=>{if(Classe(h).StartsWith(c)&&IsWindowVisible(h))o.Add(h);return true;},IntPtr.Zero);return o;}
[DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();public static string Frente(){int p;var h=GetForegroundWindow();GetWindowThreadProcessId(h,out p);return p+" "+Classe(h);}public static bool Outro(int id){int p;GetWindowThreadProcessId(GetForegroundWindow(),out p);return p!=id;}
public static IntPtr Campo(int id){var a=IntPtr.Zero;EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);if(p==id&&IsWindowVisible(h)&&Classe(h).StartsWith("ThExpressoesCampo-"))a=h;return true;},IntPtr.Zero);return a;}
public static IntPtr Manda(IntPtr h,uint m,int w,int l){IntPtr r;SendMessageTimeout(h,m,new IntPtr(w),new IntPtr(l),2,4000,out r);return r;}
public static void Poe(IntPtr h,string t){IntPtr r;SendMessageTimeout(h,0xC,IntPtr.Zero,t,2,4000,out r);}
public static string Le(IntPtr h){IntPtr r;var s=new StringBuilder(20001);SendMessageTimeout(h,0xD,new IntPtr(20001),s,2,4000,out r);return s.ToString();}
// O Alt so existe na tabela de teclas da thread do Premiere enquanto ela atende este clique.
public static void ComAlt(IntPtr h,int l){int p;uint t=GetWindowThreadProcessId(h,out p),eu=GetCurrentThreadId();AttachThreadInput(eu,t,true);try{var b=new byte[256];GetKeyboardState(b);byte era=b[0x12];b[0x12]=0x80;SetKeyboardState(b);PostMessage(h,0x201,new IntPtr(1),new IntPtr(l));Manda(h,0,0,0);System.Threading.Thread.Sleep(150);b[0x12]=era;SetKeyboardState(b);}finally{AttachThreadInput(eu,t,false);}PostMessage(h,0x202,IntPtr.Zero,new IntPtr(l));}}
'@
if ($p.Count -ne 1 -or ![Ex]::Teste($p[0].Id)) { '{"erro":"o Premiere aberto nao esta no projeto de teste"}'; exit 1 }
$id = $p[0].Id
if ($acao -eq 'painel') { ('{"abriu":' + "$([Ex]::Abre($id))".ToLower() + '}'); exit 0 }
$ctl = [Ex]::Ctl($id)
if ($ctl -eq 0) { '{"erro":"o Expressoes nao esta de pe: ligue o mod e deixe o Effect Controls na tela"}'; exit 1 }
$f = "$env:LOCALAPPDATA\ThresholdMods\expressoes-linhas.txt"
# Painel baixo: a linha pedida pode estar mais para baixo ou para cima. Roda o painel ate ela, como a roda do mouse faria.
for ($volta = 0; $volta -lt 40; $volta++) {
[void][Ex]::Manda($ctl, 0x8003, 0, 0)
$t = [IO.File]::ReadAllLines($f); Remove-Item $f
$c = $t[0].Split("`t"); $pai = [IntPtr][int64]$c[0]; $L, $T0, $X, $B, $rolou = $c[1..5] | ForEach-Object { [int]$_ }
$ls = @($t | Select-Object -Skip 1 | ForEach-Object { $q = $_.Split("`t"); @{ efeito = $q[2]; vez = [int]$q[3]; total = [int]$q[4]; nome = $q[5]; qual = [int]$q[6]; iguais = [int]$q[7]; topo = [int]$q[9]; alt = [int]$q[10]; sinal = $q[11] -eq '1'; y = $T0 + [int]$q[9] - $rolou } })
  if ($acao -notin 'sinal', 'alt', 'por', 'sai' -or !$ls[$i].alt) { break }
  $falta = if ($ls[$i].y + 26 -gt $B) { -1 } elseif ($ls[$i].y -lt $T0) { 1 } else { 0 }
  if (!$falta) { break }
  $q = New-Object Ex+R; [void][Ex]::GetWindowRect($pai, [ref]$q)
  [void][Ex]::PostMessage($pai, 0x20A, [IntPtr][int64]($falta * 120 * 65536), [IntPtr](((($q.T + $T0 + 60) -band 0xffff) -shl 16) -bor (($q.L + $L + 90) -band 0xffff))); Start-Sleep -Milliseconds 120
}
function Foto($j, $arq) { Add-Type -AssemblyName System.Drawing; $r = New-Object Ex+R; [void][Ex]::GetWindowRect($j, [ref]$r); $b = New-Object Drawing.Bitmap ($r.X - $r.L), ($r.B - $r.T); $g = [Drawing.Graphics]::FromImage($b); $d = $g.GetHdc(); [void][Ex]::PrintWindow($j, $d, 2); $g.ReleaseHdc($d); $g.Dispose(); $b.Save($arq) }
$o = @{ pid = $id; lugar = @($L, $T0, $X, $B); rolou = $rolou; este = $c[6]; pai = $c[0]; area = @([int]$c[7], [int]$c[8]) }
if ($acao -eq 'linhas') { $o.linhas = $ls }
# O triangulo do primeiro efeito da lista (o Movimento), logo abaixo da faixa "Video", ou o do efeito que vem depois da linha N.
if ($acao -eq 'abre') { $y0 = if ($i -gt 0) { $ls[$i].y + 32 } else { $T0 + 32 + 21 * [int]($ls[0].efeito -match 'M.scaras|[Mm]asks') }; $em = [IntPtr](($y0 -shl 16) -bor (($L + 11) -band 0xffff)); foreach ($m in @(0x200, 0), @(0x201, 1), @(0x202, 0)) { [void][Ex]::PostMessage($pai, $m[0], [IntPtr]$m[1], $em); Start-Sleep -Milliseconds 60 } }
$depois = @{ por = 'escrever'; sai = 'tirar' }[$acao]; if ($depois) { $acao = 'sinal' }
$w = $ls[$i]; $xy = { param($x, $y) (($y -shl 16) -bor ($x -band 0xffff)) }
if ($acao -in 'sinal', 'alt' -and (!$w.alt -or $w.y -lt $T0 -or $w.y + 20 -gt $B)) { '{"erro":"a linha nao esta a vista"}'; exit 1 }
if ($acao -eq 'alt') { [Ex]::ComAlt($pai, (& $xy ($L + 44) ($w.y + 9))) }
# O mouse da pessoa esta em outro lugar, e o mod apaga o sinal da linha que o de mentira deixou: se isso acontece entre achar o sinal e o
# clique chegar, o clique cai no vazio. "sumiu" avisa quem chamou, que le a lista de novo e repete. Sinal que continua la e nao abre e defeito.
$o.achou = $false; $clicou = [IntPtr]::Zero
if ($acao -eq 'sinal') {
  # O painel pode terminar de rolar depois do movimento, e ai o sinal some ate o proximo: a mao de verdade nao para de mexer.
  for ($k = 0; $k -lt 12 -and !$o.achou; $k++) {
    if ($k) { Start-Sleep -Milliseconds 80; [void][Ex]::PostMessage($pai, 0x200, 0, [IntPtr](& $xy ($L + 90) ($T0 - 6))) }
    [void][Ex]::PostMessage($pai, 0x200, 0, [IntPtr](& $xy ($L + 90) ($w.y + 9))); [void][Ex]::Manda($pai, 0, 0, 0)
    foreach ($h in [Ex]::Dentro($pai, 'ThExpressoesIgual-')) { $r = New-Object Ex+R; $q = New-Object Ex+R; [void][Ex]::GetWindowRect($h, [ref]$r); [void][Ex]::GetWindowRect($pai, [ref]$q); if ([Math]::Abs($r.T - $q.T - $w.y - 2) -le 1) { $clicou = $h; [void][Ex]::PostMessage($h, 0x201, 1, 0); $o.achou = $true } }
  }
}
if ($acao -in 'sinal', 'alt') {
  for ($k = 0; $k -lt 80; $k++) { Start-Sleep -Milliseconds 50; $h = [Ex]::Campo($id); if ($h -ne 0) { $viu = $true; $e = [Ex]::Dentro($h, 'Edit')[0]; $s = [Ex]::Le($e); if ($s) { break } } elseif ($viu) { $foco = [Ex]::Frente(); break } elseif ($k -ge 8 -and $clicou -ne [IntPtr]::Zero -and ![Ex]::IsWindow($clicou)) { break } }
  $o.abriu = $h -ne 0; if ($h -ne 0) { $o.texto = $s }
}
$sumiu = $acao -eq 'sinal' -and !$viu -and ($clicou -eq [IntPtr]::Zero -or ![Ex]::IsWindow($clicou))
if ($depois) { $acao = $depois }
$h = [Ex]::Campo($id); if (!$foco) { $foco = [Ex]::Frente() }; $botao = { param($n) $r = New-Object Ex+R; [void][Ex]::GetClientRect($h, [ref]$r); $e = [Ex]::GetDpiForWindow($h) / 96; $bx = @{ tirar = 120 * $e; aplicar = $r.X - 40 * $e; cancelar = $r.X - 130 * $e }[$n]; [void][Ex]::PostMessage($h, 0x202, 0, [IntPtr](& $xy ([int]$bx) ([int]($r.B - 20 * $e)))) }
if ($acao -in 'escrever', 'tirar', 'fechar') {
  if ($h -eq 0) { if ($foto) { Foto $pai $foto }; "{`"erro`":`"o campo nao esta aberto (linha $i em $($w.y), achou o sinal: $($o.achou), painel $T0 a $B, rolou $rolou, chegou a abrir: $viu, o sinal sumiu antes do clique: $sumiu, depois o foco foi para: $foco)`",`"sumiu`":$(([bool]$sumiu).ToString().ToLower()),`"outro`":$([Ex]::Outro($id).ToString().ToLower())}"; exit 1 }
  if ($acao -eq 'escrever') { [Ex]::Poe([Ex]::Dentro($h, 'Edit')[0], $texto); & $botao 'aplicar' } elseif ($acao -eq 'tirar') { & $botao 'tirar' } else { & $botao 'cancelar' }
  $k0 = Get-Date
  for ($k = 0; $k -lt 400; $k++) { Start-Sleep -Milliseconds 50; if (![Ex]::IsWindow($h)) { break }; $s = [IO.File]::ReadAllLines("$env:LOCALAPPDATA\ThresholdMods\expressoes-$id.txt"); if ($k -gt 4 -and $s[0] -like 'erro *' -and (Get-Item "$env:LOCALAPPDATA\ThresholdMods\expressoes-$id.txt").LastWriteTime -gt $k0) { $o.recado = $s[1]; break } }
  $o.fechou = ![Ex]::IsWindow($h); $o.ms = [int]((Get-Date) - $k0).TotalMilliseconds
}
if ($foto) { Foto $pai $foto }
if ($fotocampo -and $h -ne 0) { Foto $h $fotocampo }
$o | ConvertTo-Json -Compress -Depth 4
