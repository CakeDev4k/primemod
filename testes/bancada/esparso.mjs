// Com poucos keyframes, o que o Premiere mostra entre eles? E onde vai o tempo de cada leitura e gravação.
import { P, montar, pede, dormir } from './base.mjs';
import { conta } from './ponte.mjs';
const T = 254016000000, c = await montar(1, 10), s = (await P.host('parEstado')).seq, f = (await P.host('parClipe', { seq: s, id: c.ids[1], filho: true })).clipe;
const k = (l) => l.map(([t, v]) => [String(BigInt(f.inp) + BigInt(Math.round(t * T))), v]);
const pos = [[0, [0.2, 0.5]], [2, [0.8, 0.5]], [4, [0.8, 0.9]], [6, [0.2, 0.9]], [8, [0.5, 0.5]]], esc = [[0, 100], [2, 150], [5, 80], [8, 120]], rot = [[0, 0], [3, 200], [6, -50], [8, 30]];
await pede('gravar', { seq: s, antes: '', dados: '', nome: 'bancada', itens: [{ f: f.id, v: f.v, ini: f.ini, inp: f.inp, m: 12345, novo: true, pos: k(pos), esc: k(esc), rot: k(rot) }] });
const reto = (l, t) => { for (let i = 1; i < l.length; i++) if (t <= l[i][0]) { const u = (t - l[i - 1][0]) / (l[i][0] - l[i - 1][0]), a = [].concat(l[i - 1][1]), b = [].concat(l[i][1]); return a.map((x, j) => x + (b[j] - x) * u); } return [].concat(l.at(-1)[1]); };
for (const [nome, l, prop, un] of [['posição', pos, 1, 800], ['escala', esc, 3, 1], ['giro', rot, 7, 1]]) {
  const { v } = await P.host('parValores', { seq: s, id: f.id, efeito: true, prop, de: f.inp, quadro: f.quadro, n: 200 });
  const d = v.map((x, i) => Math.max(...[].concat(x).map((y, j) => Math.abs(y - reto(l, i / 25)[j]))) * un);
  console.log(nome, 'desvio máximo da reta:', Math.max(...d).toFixed(4), 'no quadro', d.indexOf(Math.max(...d)));
}
const tipos = await P.js(`var s=app.project.activeSequence,c=s.videoTracks[2].clips[0],i,p=null,r=[];for(i=0;i<c.components.numItems;i++)if(c.components[i].matchName==="AE.ADBE Geometry2")p=c.components[i].properties;
for(i=1;i<8;i+=2)if(p[i].isTimeVarying())r.push([i,p[i].displayName,p[i].getKeys().length]);
var z=function(n,f){var a,k;$.hiresTimer;for(k=0;k<20;k++)f();a=$.hiresTimer/20;r.push([n,Math.round(a)]);};
z("metadados",function(){c.projectItem.getProjectMetadata();});z("getSettings",function(){s.getSettings();});z("qe scaleToFrame",function(){var q=qe.project.getActiveSequence().getVideoTrackAt(2);q.getItemAt(0).scaleToFrameSize;});
z("getSpeed",function(){c.getSpeed();});z("propriedades Motion",function(){var j;for(j=0;j<c.components.numItems;j++)c.components[j].matchName;});z("nodeId",function(){c.nodeId;});z("isMGT",function(){c.isMGT();});
z("getValueAtTime",function(){var t=new Time();t.seconds=c.inPoint.seconds+1.3;p[1].getValueAtTime(t);});z("getValueAtTime so",(function(){var t=new Time();t.seconds=c.inPoint.seconds+1.3;var q=p[1];return function(){q.getValueAtTime(t);};})());
z("parClipe",function(){$.thresholdMods.parClipe({seq:String(s.sequenceID),id:String(c.nodeId),filho:true});});z("parClipe pai",function(){$.thresholdMods.parClipe({seq:String(s.sequenceID),id:String(c.nodeId)});});z("parEstado",function(){$.thresholdMods.parEstado();});z("parSelecao",function(){$.thresholdMods.parSelecao();});return r;`);
console.log('µs:', JSON.stringify(tipos));
// custo da gravação por quantidade de keyframes, num filho só
for (const n of [2, 10, 50, 125, 250]) {
  const g = Array.from({ length: n }, (_, i) => i * 9.9 / Math.max(1, n - 1)), l = [];
  for (let q = 0; q < 4; q++) {
    const e = (await P.host('parClipe', { seq: s, id: f.id, filho: true })).clipe.efeito, a = performance.now();
    await pede('gravar', { seq: s, antes: '', dados: '', nome: 'bancada', itens: [{ f: f.id, v: f.v, ini: f.ini, inp: f.inp, m: 12345, c: e.c, pos: k(g.map((t) => [t, [0.2 + t / 20 + q / 99, 0.5]])), esc: k(g.map((t) => [t, 100 + t + q])), rot: k(g.map((t) => [t, t * 9 + q])) }] });
    l.push(performance.now() - a);
  }
  console.log('gravar', n, 'keyframes por propriedade:', JSON.stringify(conta(l)));
}
P.fechar(); process.exit();
