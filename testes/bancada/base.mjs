// Peças comuns: montar clipes, animar e medir por etapa.
import { abrir, pede, dormir, require } from './ponte.mjs';
export const Parenting = require('../../js/parenting.js'), V = require('../../js/vinculo.js');
export const P = abrir();

// Outra prova pode ter deixado a sequência dela aberta, com menos faixas. A desta bancada volta para a frente antes de qualquer leitura.
await P.js('var l=app.project.sequences,i;if(app.project.activeSequence&&app.project.activeSequence.name==="Parent bancada")return 0;for(i=0;i<l.numSequences;i++)if(l[i].name==="Parent bancada"){app.project.openSequence(l[i].sequenceID);return 1;}return 2;');

// Antes do 25.6 o Premiere não aceita o gravador: não há vínculo para limpar.
export const semGravador = async () => { const [a, b] = String(await P.js('return String(app.version);')).split('.').map(Number); return a < 25 || (a === 25 && b < 6); };

// Apaga tudo de V2 para cima e põe pai (V2) e filhos (V3…), todos com `seg` segundos.
export async function montar(filhos, seg) {
  if (await semGravador()) return cena(filhos, seg);
  const { seq } = await P.host('parEstado'), { dados } = await pede('ler', { seq });
  if (dados) await pede('gravar', { seq, antes: dados, dados: '', itens: [], nome: 'bancada: limpar' });
  return cena(filhos, seg);
}
const cena = (filhos, seg) => P.js(`var s=app.project.activeSequence,t,i,c,g={},r=[],z=new Time();
for(i=0;i<app.project.rootItem.children.numItems;i++)g[app.project.rootItem.children[i].name]=app.project.rootItem.children[i];
for(t=s.videoTracks.numTracks-1;t>0;t--)for(i=s.videoTracks[t].clips.numItems-1;i>=0;i--)s.videoTracks[t].clips[i].remove(false,false);
for(t=0;t<=${filhos};t++){s.videoTracks[t+1].overwriteClip(g[t?"filho.png":"pai.png"],"0");c=s.videoTracks[t+1].clips[0];z.seconds=${seg};c.end=z;c.name=t?"filho"+t:"pai";r.push(String(c.nodeId));}
s.setPlayerPosition("0");return {ids:r,fim:s.videoTracks[1].clips[0].end.seconds,inp:s.videoTracks[1].clips[0].inPoint.seconds};`);
// Movimento de um clipe. k: { índice: [[segundo, valor]…] }; suave liga bézier.
export const animar = (id, k, suave) => P.js(`var K=${JSON.stringify(k)},s=app.project.activeSequence,t,i,j,n,c,p,z,a;
for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];if(String(c.nodeId)!==${JSON.stringify(id)})continue;
for(j=0;j<c.components.numItems;j++)if(c.components[j].matchName==="AE.ADBE Motion")for(n in K)if(K.hasOwnProperty(n)){p=c.components[j].properties[Number(n)];p.setTimeVarying(false);
if(K[n].length===1&&K[n][0][0]===null){p.setValue(K[n][0][1],true);continue;}p.setTimeVarying(true);for(a=0;a<K[n].length;a++){z=new Time();z.seconds=c.inPoint.seconds+K[n][a][0];p.addKey(z);p.setValueAtKey(z,K[n][a][1],true);${suave ? 'p.setInterpolationTypeAtKey(z,5,true);' : ''}}}
c.name=c.name;}return 1;`);

// Motor com os vínculos na memória: o agente aberto não vê nada e não grava junto.
export function motor(opcoes = {}) {
  const t = {}, mem = { dados: '' }, mais = (k, ms) => { const x = t[k] = t[k] || { n: 0, ms: 0 }; x.n++; x.ms += ms; };
  const host = async (nome, d) => { const a = performance.now(); try { return await P.host(nome, d); } finally { mais(nome, performance.now() - a); } };
  const fala = async (cmd, d, prazo) => {
    const a = performance.now();
    if (opcoes.real) return pede(cmd, d, prazo);
    try {
      if (cmd === 'ler') { await pede('ler', d, prazo); return { dados: mem.dados }; }
      const r = await pede('gravar', { ...d, antes: '', dados: '' }, prazo);
      mem.dados = d.dados; return r;
    } finally { mais('uxp ' + cmd, performance.now() - a); }
  };
  const X = (opcoes.Parenting || Parenting).criar({ host, pede: fala, espera: dormir });
  return { X, t, mem, zera: () => { for (const k in t) delete t[k]; } };
}
export const etapas = (t) => Object.entries(t).sort((a, b) => b[1].ms - a[1].ms).map(([k, v]) => `${k} ${v.n}x ${v.ms.toFixed(0)}ms`).join(' | ');
export { pede, dormir };
