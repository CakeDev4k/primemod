param([int]$id)
$pr=Get-Process -Id $id; $ex=$pr.MainModule
Add-Type @'
using System;using System.Collections.Generic;using System.Linq;using System.Text;using System.Runtime.InteropServices;
public static class RT{
[StructLayout(LayoutKind.Sequential)]public struct M{public ulong Base,Alloc;public uint AProt;public uint p1;public ulong Size;public uint State,Prot,Type,p2;}
[DllImport("kernel32.dll")]static extern IntPtr OpenProcess(uint a,bool b,int p);[DllImport("kernel32.dll")]static extern UIntPtr VirtualQueryEx(IntPtr h,ulong a,out M m,UIntPtr n);[DllImport("kernel32.dll")]static extern bool ReadProcessMemory(IntPtr h,ulong a,byte[] b,UIntPtr n,out UIntPtr r);
static IntPtr h;static byte[] Le(ulong a,int n){var b=new byte[n];UIntPtr r;return ReadProcessMemory(h,a,b,(UIntPtr)n,out r)?b:null;}
static string Nome(ulong vt,ulong exe){var p=Le(vt-8,8);if(p==null)return null;var c=Le(BitConverter.ToUInt64(p,0),24);if(c==null||BitConverter.ToUInt32(c,0)!=1)return null;ulong b=BitConverter.ToUInt64(p,0)-BitConverter.ToUInt32(c,20);var t=Le(b+BitConverter.ToUInt32(c,12)+16,300);if(t==null)return null;int n=Array.IndexOf(t,(byte)0);return Encoding.ASCII.GetString(t,0,n<0?300:n);}
static string Txt(byte[] b,int i,int n){var s=new StringBuilder();for(int k=i;k<i+n&&k<b.Length;k++)s.Append(b[k]>=32&&b[k]<127?(char)b[k]:'.');return s.ToString();}
public static void Roda(int pid,ulong exe,ulong tam){h=OpenProcess(0x410,false,pid);ulong a=0;M m;var ar=new List<M>();var hp=new List<M>();while(VirtualQueryEx(h,a,out m,(UIntPtr)48)!=UIntPtr.Zero){if(m.Type==0x20000&&m.State==0x1000){if(m.Size==8261632)ar.Add(m);else if(m.Size>4000000&&m.Size<16600000){var s=Le(m.Alloc,24);if(s!=null&&BitConverter.ToUInt32(s,16)==0xFFEEFFEE)hp.Add(m);}}ulong n=m.Base+m.Size;if(n<=a)break;a=n;}
 var c=new Dictionary<ulong,int>();for(int i=0;i<10;i++){var s=ar[i*ar.Count/10];var b=Le(s.Base,(int)s.Size);if(b==null)continue;for(int k=0;k+8<=b.Length;k+=8){ulong v=BitConverter.ToUInt64(b,k);if(v>=exe&&v<exe+tam){int x;c.TryGetValue(v,out x);c[v]=x+1;}}}
 Console.WriteLine("arenas {0}; objetos na amostra de 10:",ar.Count);foreach(var x in c.OrderByDescending(x=>x.Value).Take(28))Console.WriteLine("  {0,7}  +{1:x}  {2}",x.Value,x.Key-exe,Nome(x.Key,exe)??"(sem nome)");
 // heap: que tipo de conteudo, por pagina
 var R=new Random(7);var tipos=new Dictionary<string,int>();var ex=new Dictionary<string,List<string>>();int tot=0;
 for(int i=0;i<2400;i++){var s=hp[R.Next(hp.Count)];var b=Le(s.Base+(ulong)R.Next((int)(s.Size/4096))*4096,4096);if(b==null)continue;int z=0,asc=0,ptr=0,f=0,dif=0;for(int k=0;k<4096;k++){if(b[k]==0)z++;if(b[k]>=32&&b[k]<127)asc++;if(k>=4)dif+=Math.Abs(b[k]-b[k-4]);}for(int k=0;k<4096;k+=8){ulong v=BitConverter.ToUInt64(b,k);if(v>0x10000000000&&v<0x7fffffffffff)ptr++;}for(int k=0;k<4096;k+=4){float v=Math.Abs(BitConverter.ToSingle(b,k));if(v>1e-6&&v<=4.0)f++;}
  string t=z>4000?"zeros":ptr>150?"ponteiros":asc>2600?"texto":f>800?"numeros float 0-4":dif<4092*12?"imagem ou suave":z>1800?"meio vazio":"binario denso";int q;tipos.TryGetValue(t,out q);tipos[t]=q+1;tot++;if(!ex.ContainsKey(t))ex[t]=new List<string>();if(ex[t].Count<5)ex[t].Add(Txt(b,1024,110));}
 Console.WriteLine("heap: {0} segmentos, conteudo de {1} paginas sorteadas",hp.Count,tot);foreach(var t in tipos.OrderByDescending(t=>t.Value)){Console.WriteLine("  {0,-22}{1:P0}",t.Key,t.Value/(double)tot);foreach(var e in ex[t.Key])Console.WriteLine("       "+e);}}
}
'@
[RT]::Roda($id,[uint64]$ex.BaseAddress.ToInt64(),[uint64]$ex.ModuleMemorySize)
