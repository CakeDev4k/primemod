param([int]$id)
Add-Type @'
using System;using System.Collections.Generic;using System.Linq;using System.Runtime.InteropServices;
public static class HP{
[StructLayout(LayoutKind.Sequential)]public struct M{public ulong Base,Alloc;public uint AProt;public uint p1;public ulong Size;public uint State,Prot,Type,p2;}
[DllImport("kernel32.dll")]static extern IntPtr OpenProcess(uint a,bool b,int p);[DllImport("kernel32.dll")]static extern UIntPtr VirtualQueryEx(IntPtr h,ulong a,out M m,UIntPtr n);[DllImport("kernel32.dll")]static extern bool ReadProcessMemory(IntPtr h,ulong a,byte[] b,UIntPtr n,out UIntPtr r);
static IntPtr h;static byte[] Le(ulong a,int n){var b=new byte[n];UIntPtr r;return ReadProcessMemory(h,a,b,(UIntPtr)n,out r)?b:null;}
public static void Roda(int pid,int quantos){h=OpenProcess(0x410,false,pid);ulong a=0;M m;var al=new Dictionary<ulong,ulong>();while(VirtualQueryEx(h,a,out m,(UIntPtr)48)!=UIntPtr.Zero){if(m.Type==0x20000&&m.State==0x1000){ulong z;al.TryGetValue(m.Alloc,out z);al[m.Alloc]=z+m.Size;}ulong n=m.Base+m.Size;if(n<=a)break;a=n;}
 var segs=new Dictionary<ulong,List<ulong>>();foreach(var x in al.Keys){var b=Le(x,0x70);if(b==null||BitConverter.ToUInt32(b,0x10)!=0xFFEEFFEE)continue;var hp=BitConverter.ToUInt64(b,0x28);if(!segs.ContainsKey(hp))segs[hp]=new List<ulong>();segs[hp].Add(x);}
 foreach(var g in segs.OrderByDescending(g=>g.Value.Sum(x=>(double)al[x])).Take(6)){Console.WriteLine("heap {0:x}: {1} segmentos, {2:N0} MB",g.Key,g.Value.Count,g.Value.Sum(x=>al[x]/1048576.0));}
 var p=segs.OrderByDescending(g=>g.Value.Sum(x=>(double)al[x])).First();var enc=Le(p.Key+0x80,16);if(enc==null)return;
 var tam=new Dictionary<int,double[]>();double livre=0,uso=0;int nliv=0,nuso=0,ruins=0;
 var l=p.Value.OrderBy(x=>x).ToList();for(int q=0;q<quantos;q++){var s=l[(int)((long)q*l.Count/quantos)];var hd=Le(s,0x70);ulong c=BitConverter.ToUInt64(hd,0x40),fim=BitConverter.ToUInt64(hd,0x48);
  // regioes com commit
  a=s;while(a<fim&&VirtualQueryEx(h,a,out m,(UIntPtr)48)!=UIntPtr.Zero&&m.Alloc==s){if(m.State==0x1000){var b=Le(m.Base,(int)m.Size);if(b!=null){ulong o=c>m.Base?c-m.Base:0;if(o<(ulong)b.Length)while(o+16<=(ulong)b.Length){int i=(int)o;var e=new byte[8];for(int k=0;k<8;k++)e[k]=(byte)(b[i+8+k]^enc[8+k]);int sz=BitConverter.ToUInt16(e,0)*16;if((byte)(e[0]^e[1]^e[2])!=e[3]||sz==0){ruins++;break;}bool bz=(e[2]&1)!=0;if(bz){uso+=sz;nuso++;}else{livre+=sz;nliv++;}int f=sz<=256?256:sz<=1024?1024:sz<=4096?4096:sz<=16384?16384:sz<=65536?65536:sz<=262144?262144:1048576;if(bz){double[] t;if(!tam.TryGetValue(f,out t))tam[f]=t=new double[2];t[0]++;t[1]+=sz;}o+=(ulong)sz;}}}a=m.Base+m.Size;}}
 Console.WriteLine("amostra {0} segmentos: em uso {1:N1} MB em {2} pedacos, livre preso {3:N1} MB em {4}; cabecalhos ilegiveis {5}",quantos,uso/1048576,nuso,livre/1048576,nliv,ruins);
 foreach(var t in tam.OrderBy(t=>t.Key))Console.WriteLine("  ate {0,7} B: {1,7} pedacos {2,7:N1} MB",t.Key,t.Value[0],t.Value[1]/1048576);}
}
'@
[HP]::Roda($id,12)
