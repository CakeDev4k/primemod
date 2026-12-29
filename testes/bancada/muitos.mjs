// Muitos filhos curtos em fila, um pai comprido: node muitos.mjs [quantos]
import { P, V, montar, motor, etapas, dormir } from './base.mjs';
import { curvar } from './curvar.mjs';
import { require } from './ponte.mjs';
const n = +process.argv[2] || 100, S = [0.42, 0, 0.58, 1], seq = (await P.host('parEstado')).seq, c = await montar(0, 60), m = motor({ Parenting: process.argv[3] && require(process.argv[3]) }), hist = async () => (await P.host('parEstado')).hist;
const enche = (de, ate) => P.js(`var s=app.project.activeSequence,i,g,t=s.videoTracks[2],k,z,r=[];for(i=0;i<app.project.rootItem.children.numItems;i++)if(app.project.rootItem.children[i].name==="filho.png")g=app.project.rootItem.children[i];
for(i=${ate}-1;i>=${de};i--){t.overwriteClip(g,String(254016000000*0.6*i));}return t.clips.numItems;`);
void enche;
await P.js(`var s=app.project.activeSequence,i,g,t=s.videoTracks[2];for(i=0;i<app.project.rootItem.children.numItems;i++)if(app.project.rootItem.children[i].name==="filho.png")g=app.project.rootItem.children[i];t.overwriteClip(g,"0");var z=new Time();z.seconds=60;t.clips[0].end=z;return 1;`);
const tc = (f) => { const p = (x) => String(x).padStart(2, '0'); return `00:${p(Math.floor(f / 1500))}:${p(Math.floor(f / 25) % 60)}:${p(f % 25)}`; };
await P.js(`var q=qe.project.getActiveSequence().getVideoTrackAt(2),l=${JSON.stringify(Array.from({ length: n - 1 }, (_, i) => tc(Math.round((i + 1) * 1500 / n))))},i;for(i=0;i<l.length;i++)q.razor(l[i]);return 1;`);
const ids = await P.js('var k=app.project.activeSequence.videoTracks[2].clips,i,r=[];for(i=0;i<k.numItems;i++)r.push(String(k[i].nodeId));return r;');
const muda = (f) => curvar(c.ids[0], { 0: [[0, [0.2, 0.5], S], [30, [0.8, 0.3 + f], S], [59, [0.4, 0.5]]] });
await muda(0); let t = performance.now(); const h0 = await hist(), r = await m.X.ligar(seq, ids, c.ids[0], true), liga = performance.now() - t, h1 = await hist();
const kf = async () => { let k = 0; for (const id of ids) k += (await P.host('parClipe', { seq, id, filho: true })).clipe.efeito.s[0][0]; return k; };
console.log(`${ids.length} clipes: ligados ${r.n}, fora ${r.fora.length}, ${liga.toFixed(0)} ms, hist ${h0}→${h1}, keyframes ao todo ${await kf()} ${m.X.semCurva}`);
await m.X.refazer(seq, false, false); await muda(0.1); m.zera(); t = performance.now(); const q = await m.X.refazer(seq, false, false, { leve: true }); console.log(`pai mudou: ${q.n} em ${(performance.now() - t).toFixed(0)} ms, erros ${q.erros.size} | ${etapas(m.t)}`);
await P.js('var q=app.project.activeSequence.getSelection(),i;for(i=0;q&&i<q.length;i++)q[i].setSelected(false,true);return 1;');
for (const leve of [false, true]) { m.zera(); t = performance.now(); await m.X.refazer(seq, false, false, { leve }); console.log(leve ? 'outra edição (leve):' : 'conferência inteira:', (performance.now() - t).toFixed(0), 'ms |', etapas(m.t)); }
void V; void dormir; P.fechar(); process.exit();
