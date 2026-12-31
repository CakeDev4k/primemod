// "Animar texto" no Premiere de verdade: node texto-animado.mjs [sequência do projeto de teste que tem um texto]
// Liga o mod, copia a sequência e faz os pedidos que o menu faria: entrada, troca de preset, saída, contínuo, desfazer e tirar.
// Confere os keyframes e as fotos dos quadros. Apaga a cópia no fim. Precisa do efeito Text Motion instalado.
import { P } from './base.mjs';
import { noTeste, dormir, fs, path, require, GRAVOU, COPIAR } from './ponte.mjs';
import { execSync } from 'node:child_process';
import { peloAgente } from '../../trocar.mjs';
const { lista } = require('../../mods/premiere-texto-animado/presets.js'), C = require('../../mods/premiere-alinhar/contas.js');
const D = path.join(process.env.LOCALAPPDATA, 'ThresholdMods'), ID = 'premiere-texto-animado', de = process.argv[2] || 'Nested Sequence 01', M = 'Animar ' + String(Date.now()).slice(-6), t0 = Date.now(), T = 254016000000;
let ruins = 0; const confere = (nome, ok, mais = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', nome, typeof mais === 'string' ? mais : JSON.stringify(mais)); };
const js = (c) => P.js(`app.enableQE();function acha(n){var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===n)return q[i];return null;}
function clipe(){var t,i,c;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];if(c.isMGT()||!c.projectItem||String(c.name)==="Graphic")return c;}return null;}
var s=acha(${JSON.stringify(M)});` + c);
await noTeste(P);
const volta = await P.js('return String(app.project.activeSequence.sequenceID);'), abertos = [...execSync('tasklist /nh /fo csv').toString('latin1').matchAll(/"Adobe Premiere Pro\.exe","(\d+)"/g)].map((m) => m[1]);
if (abertos.length !== 1) throw new Error('deixe um Premiere só aberto');
const pid = Number(abertos[0]);
const hist = () => js('return Number(qe.project.undoStackIndex());');
// Os Text Motion do clipe: [{ nome: [valor, [[segundos do clipe, valor]…]] }]
const efeitos = () => js(`var c=clipe(),r=[],k,i,p,o,ks,j,l;for(k=0;k<c.components.numItems;k++)if(String(c.components[k].matchName)==="AE.THRESHOLD TextMotion"){o={};p=c.components[k].properties;for(i=0;i<p.numItems;i++){l=[];if(p[i].isTimeVarying()){ks=p[i].getKeys();for(j=0;j<ks.length;j++)l.push([(Number(ks[j].ticks)-Number(c.inPoint.ticks))/${T},Number(p[i].getValueAtKey(ks[j]))]);}o[String(p[i].displayName)]=[p[i].getValue(),l];}r.push(o);}return r;`);
// O 24.0 devolve antes de fechar o arquivo: enquanto ele estiver preso, espera.
const leia = async (f) => { for (const a = Date.now(); ; await dormir(40)) try { return fs.readFileSync(f); } catch (e) { if (e.code !== 'EBUSY' || Date.now() - a > 5000) throw e; } };
// Uma foto do quadro a tantos segundos do começo do clipe (negativo: antes do fim).
const foto = async (seg) => { const f = path.join(D, 'prova-animar'); fs.rmSync(f + '.tif', { force: true, maxRetries: 9 }); await js(`var c=clipe(),q=qe.project.getActiveSequence(),x=${seg}<0?Number(c.end.ticks):Number(c.start.ticks);s.setPlayerPosition(String(Math.round((x+${seg}*${T})/Number(s.timebase))*Number(s.timebase)));q.exportFrameTIFF(String(q.CTI.timecode),${JSON.stringify(f)});${GRAVOU(f + '.tif')}return 1;`); const b = await leia(f + '.tif'); fs.rmSync(f + '.tif', { force: true, maxRetries: 9 }); let soma = 0; for (let i = 8; i < b.length; i += 7) soma += b[i]; const v = C.visivel(b); return { b, v: v && [v.x0 * 1920, v.x1 * 1920, v.y0 * 1080, v.y1 * 1080].map(Math.round), soma }; };
let n = 0;
const pede = async (acao) => { const h = await hist(), a = Date.now(); fs.writeFileSync(path.join(D, 'pedidos', `texto-${pid}-${Date.now()}${n++}`), acao); for (;;) { await dormir(250); let x = await hist(); if (x !== h) { for (let y; ; x = y) { await dormir(1000); y = await hist(); if (y === x) return Date.now() - a - 1000; } } if (Date.now() - a > 8000) return 0; } };
const num = (nome) => { const i = lista.findIndex((p) => p.nome === nome); if (i < 0) throw new Error('não há o preset ' + nome); return i; };
// A mesma imagem. Com qualquer efeito que roda no processador, o Premiere desenha o texto por outro caminho, e a transparência do
// contorno muda até 37 em 255 no 26.5, 28 no 14.9 e 25 no 27.0.1. Por isso o clipe da prova leva desde o começo o Posterize Time, da
// Adobe, que não muda nada num texto parado: o que se compara é só o que o nosso efeito faz. O TIFF tem um rodapé que muda a cada foto,
// até de tamanho.
// Onde começa a imagem: o primeiro endereço da lista StripOffsets.
const pixels = (b) => { const d = b.readUInt32LE(4); for (let k = 0; k < b.readUInt16LE(d); k++) if (b.readUInt16LE(d + 2 + k * 12) === 273) return b.readUInt32LE(b.readUInt32LE(d + 10 + k * 12)); throw new Error('TIFF inesperado'); };
const igual = (a, b) => { const i0 = pixels(a.b), n = 1920 * 1080 * 4; for (let i = i0; i < i0 + n; i++) if (Math.abs(a.b[i] - b.b[i]) > 2 && Math.max(a.b[i - (i - i0) % 4 + 3], b.b[i - (i - i0) % 4 + 3]) > 28) return false; return true; };
try {
  const ag = peloAgente(ID, D); let m = (await ag.ler())[ID].Motor;
  if (m !== 'ligado') { await ag.gravar(null, 'Ligado', '1'); for (let i = 0; i < 40 && (m = (await ag.ler())[ID].Motor) !== 'ligado'; i++) await dormir(200); }
  confere('o mod liga', m === 'ligado', String(m));
  confere('o Premiere conhece o efeito', await P.js('app.enableQE();var e=qe.project.getVideoEffectByName("Text Motion");return !!e&&String(e.name)==="Text Motion";'));
  if (ruins) throw new Error('sem isto não há o que provar');
  await P.js(COPIAR(de, M));
  await dormir(1500);
  // Só o texto, com 4 s: os outros clipes entrariam na medida das fotos.
  await js(`var c=clipe(),id=String(c.nodeId),l=[],t,i,g,z;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){g=s.videoTracks[t].clips[i];if(String(g.nodeId)!==id)l.push(g);}for(i=l.length-1;i>=0;i--)l[i].remove(false,false);c=clipe();z=new Time();z.ticks=String(Number(c.start.ticks)+4*${T});c.end=z;return 1;`);
  await dormir(500);
  const c = await js(`var c=clipe(),l,k;if(!c)return null;l=s.getSelection();for(k=0;k<l.length;k++)l[k].setSelected(false,false);c.setSelected(true,true);return [String(c.name),c.duration.seconds,Number(s.timebase)/${T}];`);
  await dormir(1200);
  await js(`app.enableQE();var id=String(clipe().nodeId),q=qe.project.getActiveSequence(),e=qe.project.getVideoEffectByName("AE.ADBE Posterize Time",true),t,i,g;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++)if(String(s.videoTracks[t].clips[i].nodeId)===id){g=q.getVideoTrackAt(t);for(i=0;i<g.numItems;i++)if(String(g.getItemAt(i).type)==="Clip")g.getItemAt(i).addVideoEffect(e);return 1;}return 0;`);
  await dormir(800);
  const limpo = await foto(.5), fim = await foto(-.5), h0 = await hist(); confere('a cópia tem um texto à vista', !!c && !!limpo.v, { clipe: c, onde: limpo.v });
  const surgir = lista[num('Surgir')], dura = Math.min(surgir.dura, c[1] / 2);
  let ms = await pede('entra ' + num('Surgir')), e = await efeitos();
  confere('entrada: um efeito, com In de 0 a 100', ms && e.length === 1 && e[0].In[1].length === 2 && Math.abs(e[0].In[1][0][0]) < .001 && e[0].In[1][0][1] === 0 && Math.abs(e[0].In[1][1][0] - dura) < .002 && e[0].In[1][1][1] === 100, { ms, chaves: e[0] && e[0].In[1], menus: e[0] && ['Animate By', 'Order', 'Easing', 'Exit', 'Anchor'].map((k) => k + ' ' + e[0][k][0]) });
  let ini = await foto(0), meio = await foto(dura * .5), pronto = await foto(dura + .1);
  confere('no começo nada, no meio uma parte, no fim o texto igual ao de antes', !ini.v && !!meio.v && meio.v[1] < limpo.v[1] && igual(pronto, limpo), { meio: meio.v, inteiro: limpo.v });
  // Quantos Ctrl+Z voltam tudo.
  let z = 0; while (await hist() !== h0 && z < 60) { await js('qe.project.undo();return 1;'); z++; }
  confere('Ctrl+Z volta tudo, em um passo', z === 1 && !(await efeitos()).length, z + ' passo(s)');
  await pede('entra ' + num('Surgir')); ms = await pede('entra ' + num('Queda com quique')); e = await efeitos(); const queda = lista[num('Queda com quique')];
  confere('trocar de preset: o mesmo efeito e o mesmo tempo, com os ajustes novos', ms && e.length === 1 && e[0].In[1].length === 2 && Math.abs(e[0].In[1][1][0] - dura) < .002 && Math.abs(e[0]['Position Y'][0] - queda.a.y) < .01, { y: e[0]['Position Y'][0], curva: e[0].Easing[0] });
  meio = await foto(dura * .4); confere('a queda vem de cima', !!meio.v && meio.v[2] < limpo.v[2] - 5, meio.v || 'vazio');
  // A curva dos keyframes: cada letra anda por ela, e passar do 100 leva o texto além do lugar.
  const curva = (saida, entrada) => js(`var c=clipe(),k,p,q,d=$.thresholdMods.curvas;if(!d.pronta())throw new Error("o motor de curvas nao ligou");for(k=0;k<c.components.numItems;k++)if(String(c.components[k].matchName)==="AE.THRESHOLD TextMotion")p=c.components[k].properties[0];q=p.getKeys();d.gravar(p,q[0],5,[0,.16,${saida}],true);d.gravar(p,q[1],5,[${entrada},0,.16],true);return Number(p.getValueAtTime(q[0]));`);
  await pede('entra ' + num('Surgir')); const reto = await foto(dura * .5); await curva('0,.8', '0,.8'); const macio = await foto(dura * .5), acaba = await foto(dura + .1);
  confere('curva nos keyframes muda o andar, e termina no lugar', !igual(reto, macio) && igual(acaba, limpo));
  await curva('0,.3', '-300,.6'); // As primeiras letras chegam antes: é nelas, no começo, que se vê o texto passar do lugar (Surgir vem de baixo, então passa para cima).
  const pico = await js(`var c=clipe(),k,p,q,i,t=new Time(),m=0;for(k=0;k<c.components.numItems;k++)if(String(c.components[k].matchName)==="AE.THRESHOLD TextMotion")p=c.components[k].properties[0];q=p.getKeys();for(i=0;i<=20;i++){t.ticks=String(Number(q[0].ticks)+(Number(q[1].ticks)-Number(q[0].ticks))*i/20);m=Math.max(m,Number(p.getValueAtTime(t)));}return m;`);
  const alem = await foto(dura * .24); confere('curva que passa do 100 leva o texto além do lugar', pico > 105 && !!alem.v && alem.v[2] < limpo.v[2], { pico, alem: alem.v, lugar: limpo.v });
  // Bounce: por cima da animação, depois do último keyframe, e fica ao trocar de preset.
  await pede('entra ' + num('Surgir')); await js(`var c=clipe(),k;for(k=0;k<c.components.numItems;k++)if(String(c.components[k].matchName)==="AE.THRESHOLD TextMotion"){var p=c.components[k].properties[0],q=p.getKeys(),i;for(i=0;i<q.length;i++)p.setInterpolationTypeAtKey(q[i],0,true);}return 1;`);
  const seco = await foto(dura + .1), hq = await hist(); ms = await pede('quique ' + num('Forte')); e = await efeitos(); const passos = await hist() - hq, balanca = await foto(dura + .1), quieto = await foto(3.4);
  confere('bounce: os ajustes, um passo no histórico, e a mesma animação', ms && passos === 1 && e.length === 1 && e[0].In[1].length === 2 && Math.abs(e[0]['Bounce Amount'][0] - 40) < .01, { ms, passos, grupo: Object.keys(e[0]).filter((k) => /Bounce|Squash/.test(k)).map((k) => k + ' ' + e[0][k][0]) });
  confere('a letra chega, balança e para no lugar', igual(seco, limpo) && !igual(balanca, limpo) && igual(quieto, limpo), { balanca: balanca.v, lugar: limpo.v });
  await js('qe.project.undo();return 1;'); e = await efeitos(); confere('Ctrl+Z tira só o bounce', e.length === 1 && e[0]['Bounce Amount'][0] === 0 && e[0].In[1].length === 2);
  await pede('quique ' + num('Bola')); await pede('entra ' + num('Queda com quique')); e = await efeitos(); confere('trocar de preset guarda o bounce', e[0]['Bounce Height'][0] === 45 && Math.abs(e[0]['Position Y'][0] - queda.a.y) < .01);
  await pede('quique ' + num('Sem bounce'));
  ms = await pede('sai ' + num('Surgir')); e = await efeitos(); const sai = e.find((x) => x.Out[1].length);
  confere('saída: outro efeito, com Out até o fim do clipe', ms && e.length === 2 && sai && !sai.In[1].length && e.some((x) => x.In[1].length === 2 && !x.Out[1].length && Math.abs(x['Position Y'][0] - queda.a.y) < .01) && sai.Out[1].length === 2 && sai.Out[1][0][1] === 0 && sai.Out[1][1][1] === 100 && Math.abs(sai.Out[1][1][0] - (c[1] - c[2])) < .003, sai && sai.Out[1]);
  const ultimo = await foto(-c[2]); pronto = await foto(c[1] > 2.2 * dura ? c[1] / 2 : dura); confere('no último quadro o texto já saiu, e no meio do clipe está inteiro', !ultimo.v && igual(pronto, limpo), ultimo.v || '');
  const onda = lista.findIndex((p) => p.tipo === 'continuo'); ms = await pede('continuo ' + onda); e = await efeitos();
  const a = await foto(c[1] / 2), b = await foto(c[1] / 2 + c[2] * 5); confere('contínuo (' + lista[onda].nome + '): mexe sem keyframe e guarda a entrada', ms && e.length === 2 && !igual(a, b) && e.some((x) => x.In[1].length === 2), { ms });
  // Desfazer o contínuo não leva a animação junto.
  await js('qe.project.undo();return 1;'); e = await efeitos(); confere('Ctrl+Z tira só o contínuo', e.length === 2 && e.every((x) => !x[lista[onda].a.ondaY ? 'Wave' : 'Shake'][0]) && e.some((x) => x.In[1].length === 2));
  ms = await pede('tirar'); e = await efeitos(); const depois = await foto(.5); confere('tirar: sem efeito, e a imagem de antes', ms && !e.length && igual(depois, limpo), { ms, sobrou: e.length });
} catch (x) { confere('parou', false, x.message); }
await P.js(`var q=app.project.sequences,i;for(i=q.numSequences-1;i>=0;i--)if(String(q[i].name)===${JSON.stringify(M)})app.project.deleteSequence(q[i]);for(i=0;i<q.numSequences;i++)if(String(q[i].sequenceID)===${JSON.stringify(volta)})app.project.openSequence(q[i].sequenceID);return 1;`).catch(() => {});
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
