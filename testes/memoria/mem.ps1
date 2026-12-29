$o=Get-CimInstance Win32_OperatingSystem
"RAM {0:N1} GB, livre {1:N1}; compromisso {2:N1} de {3:N1} GB" -f ($o.TotalVisibleMemorySize/1MB),($o.FreePhysicalMemory/1MB),(($o.TotalVirtualMemorySize-$o.FreeVirtualMemory)/1MB),($o.TotalVirtualMemorySize/1MB)
$all=Get-CimInstance Win32_Process
"--- por programa (privado MB, na RAM MB, processos)"
Get-Process | Group-Object ProcessName | ForEach-Object { [pscustomobject]@{n=$_.Name;priv=[int](($_.Group|Measure-Object PrivateMemorySize64 -Sum).Sum/1MB);ram=[int](($_.Group|Measure-Object WorkingSet64 -Sum).Sum/1MB);q=$_.Count} } | Sort-Object priv -Descending | Select-Object -First 16 | ForEach-Object { "{0,-34}{1,7}{2,7}{3,4}" -f $_.n,$_.priv,$_.ram,$_.q }
$pr=$all | Where-Object Name -like 'Adobe Premiere*' | Select-Object -First 1
"--- Premiere $($pr.ProcessId) e filhos"
function Filhos($p){ $all | Where-Object ParentProcessId -eq $p | ForEach-Object { $_; Filhos $_.ProcessId } }
@($pr)+@(Filhos $pr.ProcessId) | ForEach-Object { $e=if($_.CommandLine -match 'com\.threshold[\w.]*|com\.[\w.]+'){$matches[0]}else{''}; $t=if($_.CommandLine -match '--type=(\S+)'){$matches[1]}else{''}; "{0,7} {1,-30}{2,7}{3,7} {4} {5}" -f $_.ProcessId,$_.Name,[int]($_.PrivatePageCount/1MB),[int]($_.WorkingSetSize/1MB),$t,$e }
"--- GPU"
(Get-Counter '\GPU Process Memory(*)\Dedicated Usage','\GPU Process Memory(*)\Shared Usage' -EA SilentlyContinue).CounterSamples | Where-Object { $_.InstanceName -like "pid_$($pr.ProcessId)_*" } | ForEach-Object { "{0} {1:N0} MB" -f ($_.Path -replace '.*\\',''),($_.CookedValue/1MB) }
nvidia-smi --query-gpu=name,memory.used,memory.total --format=csv,noheader 2>$null
