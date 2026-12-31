// Apaga um pai e um filho e confere o aviso na tela do Premiere, com o botão Desfazer: node perda.mjs <pasta para a foto do aviso>
// Rode depois de cena.mjs, com o mod Curvas ligado. Quem avisa é o agente aberto; o clique vai direto à janela do aviso, sem mexer no mouse.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { P, montar, animar, motor, dormir } from './base.mjs';
const sai = path.resolve(process.argv[2]); fs.mkdirSync(sai, { recursive: true });
let falhas = 0;
const confere = (nome, ok, mais = '') => { if (!ok) falhas++; console.log(ok ? 'ok    ' : 'FALHOU', nome, mais); };
// '' sem aviso; senão a largura dele. clica: aperta Desfazer. foto: guarda a imagem.
const aviso = (clica, foto) => spawnSync('pwsh', ['-NoProfile', '-Command', `Add-Type -ReferencedAssemblies System.Drawing.Common,System.Drawing.Primitives -TypeDefinition @'
using System; using System.Text; using System.Runtime.InteropServices;
public class J { public delegate bool F(IntPtr h, IntPtr l); [DllImport("user32")] public static extern bool EnumWindows(F f, IntPtr l); [DllImport("user32", CharSet=CharSet.Unicode)] public static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
[DllImport("user32")] public static extern bool IsWindowVisible(IntPtr h); public struct R { public int l,t,r,b; } [DllImport("user32")] public static extern bool GetClientRect(IntPtr h, out R r); [DllImport("user32")] public static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l); [DllImport("user32")] public static extern bool PrintWindow(IntPtr h, IntPtr d, uint f);
public static IntPtr Acha() { IntPtr a = IntPtr.Zero; EnumWindows((h, l) => { var s = new StringBuilder(120); GetClassNameW(h, s, 120); if (s.ToString().StartsWith("ThCurvasAviso-") && IsWindowVisible(h)) a = h; return true; }, IntPtr.Zero); return a; } }
'@
$h=[J]::Acha(); if($h -ne [IntPtr]::Zero){ $r=New-Object J+R; [void][J]::GetClientRect($h,[ref]$r); $r.r
${foto ? `$b=New-Object Drawing.Bitmap $r.r,$r.b; $g=[Drawing.Graphics]::FromImage($b); $d=$g.GetHdc(); [void][J]::PrintWindow($h,$d,3); $g.ReleaseHdc($d); $b.Save('${path.join(sai, foto)}')` : ''}
${clica ? '[void][J]::PostMessageW($h,0x202,[IntPtr]0,[IntPtr]((27 -shl 16) -bor ($r.r-60)))' : ''} }`], { encoding: 'utf8', windowsHide: true }).stdout.trim();
const ate = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = await f(); if (v) return v; await dormir(150); } return null; };
const quieto = async () => { for (let h = -1, q = 0; q < 6;) { await dormir(300); const n = (await P.host('parEstado')).hist; q = n === h ? q + 1 : 0; h = n; } };
const tem = (id) => P.js(`var s=app.project.activeSequence,t,i;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++)if(String(s.videoTracks[t].clips[i].nodeId)===${JSON.stringify(id)})return true;return false;`);
const apaga = (id) => P.js(`var s=app.project.activeSequence,t,i;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++)if(String(s.videoTracks[t].clips[i].nodeId)===${JSON.stringify(id)}){s.videoTracks[t].clips[i].remove(false,false);return 1;}return 0;`);
try {
  // O aviso da prova anterior (a câmera apaga o pai no fim) fica uns segundos na tela: não é deste vínculo.
  await ate(() => !aviso(), 30000);
  const { ids: [pai, um, dois] } = await montar(2, 5), { seq } = await P.host('parEstado'), m = motor({ real: true });
  // Montar a cena apaga a da prova anterior, e o vínculo que ela deixou ganha o aviso dele, com razão: espera aparecer e sumir.
  await dormir(3000); await ate(() => !aviso(), 30000);
  await animar(pai, { 0: [[0, [0.3, 0.4]], [4, [0.7, 0.6]]] });
  await m.X.ligar(seq, [um, dois], pai, true); await quieto();
  confere('ligar não mostra aviso', !aviso());
  for (const [nome, id, foto] of [['pai', pai, 'pai.png'], ['filho', um, 'filho.png']]) {
    const h = (await P.host('parEstado')).hist; await apaga(id);
    const l = await ate(() => aviso()); confere(`apagou o ${nome}: o aviso apareceu`, !!l, `${l} px, histórico ${h} → ${(await P.host('parEstado')).hist}`);
    aviso(true, foto);
    confere(`${nome}: Desfazer trouxe o clipe de volta`, await ate(() => tem(id)), `histórico ${(await P.host('parEstado')).hist}`);
    await quieto(); confere(`${nome}: o aviso sumiu`, !aviso());
  }
  // O filho que voltou ainda segue: o pai muda e o Transform dele é regravado.
  const mede = () => P.js(`var s=app.project.activeSequence,c=s.videoTracks[2].clips[0],i,z=new Time();z.seconds=c.inPoint.seconds+2;for(i=0;i<c.components.numItems;i++)if(c.components[i].matchName==="AE.ADBE Geometry2")return String(c.components[i].properties[1].getValueAtTime(z));return "";`);
  const a = await mede(); await animar(pai, { 0: [[0, [0.1, 0.1]], [4, [0.9, 0.2]]] }); await quieto(); const b = await mede();
  confere('o filho que voltou continua seguindo o pai', a && b && a !== b, `${a} → ${b}`);
} catch (e) { confere('parou', false, e.stack); }
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(falhas ? 1 : 0);
