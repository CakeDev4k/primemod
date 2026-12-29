param([int]$id)
Add-Type @'
using System;using System.Collections.Generic;using System.Linq;using System.Runtime.InteropServices;
public static class V{
[StructLayout(LayoutKind.Sequential)]public struct M{public ulong Base,Alloc;public uint AProt;public uint p1;public ulong Size;public uint State,Prot,Type,p2;}
[DllImport("kernel32.dll")]static extern IntPtr OpenProcess(uint a,bool b,int p);[DllImport("kernel32.dll")]static extern UIntPtr VirtualQueryEx(IntPtr h,ulong a,out M m,UIntPtr n);[DllImport("kernel32.dll")]static extern bool CloseHandle(IntPtr h);
[DllImport("kernel32.dll")]static extern bool ReadProcessMemory(IntPtr h,ulong a,byte[] b,UIntPtr n,out UIntPtr r);
public static void Roda(int pid){var h=OpenProcess(0x410,false,pid);if(h==IntPtr.Zero){Console.WriteLine("sem acesso");return;}
 var t=new Dictionary<string,double>();var al=new Dictionary<ulong,ulong>();var ra=new Dictionary<ulong,ulong>();ulong a=0;M m;
 while(VirtualQueryEx(h,a,out m,(UIntPtr)48)!=UIntPtr.Zero){if(m.State==0x1000){var k=(m.Type==0x20000?"privado":m.Type==0x40000?"mapeado":"imagem")+((m.Prot&0x100)!=0?" guarda":(m.Prot&0x400)!=0?" writecombine(GPU)":"");double q;t.TryGetValue(k,out q);t[k]=q+m.Size/1048576.0;if(m.Type==0x20000){ulong z;al.TryGetValue(m.Alloc,out z);al[m.Alloc]=z+m.Size;}}
  if(m.State!=0x10000){ulong z;ra.TryGetValue(m.Alloc,out z);ra[m.Alloc]=z+m.Size;} ulong n=m.Base+m.Size;if(n<=a)break;a=n;}
 foreach(var x in t.OrderByDescending(x=>x.Value))Console.WriteLine("{0,-30}{1,8:N0} MB",x.Key,x.Value);
 Console.WriteLine("--- privado, por tamanho da alocacao (reservada)");
 ulong[] f={1UL<<20,4UL<<20,8UL<<20,16UL<<20,32UL<<20,64UL<<20,128UL<<20,512UL<<20,1UL<<60};ulong ant=0;foreach(var c in f){var g=al.Where(x=>ra[x.Key]>ant&&ra[x.Key]<=c).ToList();Console.WriteLine("ate {0,6} MB: {1,6} blocos {2,7:N0} MB em uso",c>>20>99999?0:c>>20,g.Count,g.Sum(x=>x.Value/1048576.0));ant=c;}
 Console.WriteLine("--- tamanhos mais comuns acima de 1 MB");
 foreach(var g in al.Where(x=>x.Value>=1<<20).GroupBy(x=>ra[x.Key]).OrderByDescending(g=>g.Sum(x=>(double)x.Value)).Take(16))Console.WriteLine("{0,9:N2} MB x {1,4} = {2,6:N0} MB",g.Key/1048576.0,g.Count(),g.Sum(x=>x.Value/1048576.0));
 // amostra: quantas paginas dos blocos grandes sao so zeros
 CloseHandle(h);}
}
'@
[V]::Roda($id)
$p=Get-Process -Id $id
"ram {0:N0}, pico ram {1:N0}, privado {2:N0}, pico privado {3:N0} MB, threads {4}, janela [{5}], aberto {6}" -f ($p.WorkingSet64/1MB),($p.PeakWorkingSet64/1MB),($p.PrivateMemorySize64/1MB),($p.PeakPagedMemorySize64/1MB),$p.Threads.Count,$p.MainWindowTitle,$p.StartTime
"plug-ins: "+(($p.Modules|Where-Object ModuleName -match '\.(aex|prm)$'|Measure-Object).Count)+", DLLs "+$p.Modules.Count
