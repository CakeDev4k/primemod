# por painel: memoria privada, processo de GPU e CPU (% de um nucleo) em 12 s; so leitura
param([string]$n)
function Ler { $t=Get-CimInstance Win32_Process; $h=@{}; $t|%{$h[$_.ProcessId]=$_}; $a=$t|? Name -eq 'CEPHtmlEngine.exe'; $e=@{}; $a|%{$e[$_.ProcessId]=1}; $d=@{}
 foreach($p in $a){ $r=$p; while($e[[uint32]$r.ParentProcessId]){$r=$h[[uint32]$r.ParentProcessId]}; $k=$r.ProcessId; if(!$d[$k]){$d[$k]=@{id='';mb=0;gpu=0;cpu=0}}
  $d[$k].mb+=$p.PrivatePageCount/1MB; $d[$k].cpu+=($p.KernelModeTime+$p.UserModeTime)/1e7; if($p.CommandLine -match 'type=gpu-process'){$d[$k].gpu+=$p.PrivatePageCount/1MB}
  if(!$d[$k].id -and $p.CommandLine -match 'CEPHtmlEngine12-(\w+)-[\d.]+-(.+?)(-renderer)?\.log'){$d[$k].id="$($matches[2]) [$($matches[1])]"} }; $d }
$a=Ler; $t=[Diagnostics.Stopwatch]::StartNew(); Start-Sleep 12; $b=Ler; $s=$t.Elapsed.TotalSeconds; "== $n"
$b.GetEnumerator()|sort {-$_.Value.mb}|%{$c=if($a[$_.Key]){($_.Value.cpu-$a[$_.Key].cpu)/$s*100}else{0}; "{0,-58}{1,5:N0} MB  gpu {2,4:N0}  cpu {3,5:N1}%" -f $_.Value.id,$_.Value.mb,$_.Value.gpu,$c}
"TOTAL {0:N0} MB, gpu {1:N0}" -f (($b.Values|%{$_.mb}|measure -sum).Sum),(($b.Values|%{$_.gpu}|measure -sum).Sum)
