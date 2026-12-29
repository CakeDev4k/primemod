param([int]$id,[int]$seg=14,[string[]]$so)
# pausa os renderizadores dos paineis deste Premiere e deixa rodar um por vez; mede a subida da memoria
Add-Type 'using System;using System.Runtime.InteropServices;public static class SU{[DllImport("ntdll.dll")]public static extern int NtSuspendProcess(IntPtr h);[DllImport("ntdll.dll")]public static extern int NtResumeProcess(IntPtr h);}'
$P=Get-Process -Id $id
$r=@{}; Get-CimInstance Win32_Process -Filter "Name='CEPHtmlEngine.exe'"|%{ if($_.CommandLine -match 'type=renderer' -and $_.CommandLine -match 'PPRO-[\d.]+-(.+?)(-renderer)?\.log'){ $k=$matches[1]; if(!$r[$k]){$r[$k]=@()}; $r[$k]+=(Get-Process -Id $_.ProcessId) } }
function Pausa($k){$r[$k]|%{[void][SU]::NtSuspendProcess($_.Handle)}}; function Solta($k){$r[$k]|%{[void][SU]::NtResumeProcess($_.Handle)}}
function Sobe($n){ Start-Sleep 1; $v=@(); $t=[Diagnostics.Stopwatch]::StartNew(); while($t.Elapsed.TotalSeconds -lt $seg){$P.Refresh();$v+=,@($t.Elapsed.TotalSeconds,($P.PrivateMemorySize64/1MB));Start-Sleep -Milliseconds 500}
 $mx=($v|%{$_[0]}|measure -Average).Average;$my=($v|%{$_[1]}|measure -Average).Average;$a=0;$b=0;$v|%{$a+=($_[0]-$mx)*($_[1]-$my);$b+=($_[0]-$mx)*($_[0]-$mx)}; "{0,-46}{1,7:N1} MB/min   ({2:N0} -> {3:N0})" -f $n,($a/$b*60),$v[0][1],$v[-1][1] }
try{ if(!$so){ Sobe 'todos rodando' }; $r.Keys|%{Pausa $_}; Sobe 'todos pausados'; foreach($k in ($r.Keys|sort)){ if($so -and $k -notin $so){continue}; Solta $k; Sobe $k; Pausa $k } } finally { $r.Keys|%{Solta $_} }
