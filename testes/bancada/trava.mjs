// A trava do Transform do Parent no Premiere de verdade: node trava.mjs
// O filho tem três Transforms, o do Parent no meio de dois da pessoa. Clica nos cronômetros:
// os da pessoa têm de responder (prova de que o clique chega), o do Parent não.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { P, montar, animar, motor, dormir } from './base.mjs';
const ps = fileURLToPath(new URL('./painel.ps1', import.meta.url));
const painel = (...a) => { const r = JSON.parse(execFileSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', ps, ...a.map(String)], { encoding: 'utf8', windowsHide: true })); if (r.erro) throw new Error(r.erro); if (!r.livre) { console.log('FALHOU apareceu uma caixa de diálogo: um clique passou', a.join(' ')); process.exit(1); } return r; };
let ruins = 0;
const diz = (ok, t, x) => { if (!ok) ruins++; console.log(ok ? 'OK    ' : 'FALHOU', t, x === undefined ? '' : JSON.stringify(x)); };
const c = await montar(1, 5), seq = (await P.host('parEstado')).seq, m = motor({ real: true }), filho = c.ids[1];
const mais = () => P.js(`app.enableQE();var q=qe.project.getActiveSequence(),t=q.getVideoTrackAt(2),i;for(i=0;i<t.numItems;i++)if(String(t.getItemAt(i).type)==="Clip")t.getItemAt(i).addVideoEffect(qe.project.getVideoEffectByName("AE.ADBE Geometry2",true));return 1;`);
await mais();
await animar(c.ids[0], { 0: [[0, [0.2, 0.5]], [4, [0.8, 0.3]]] }, true);
await m.X.ligar(seq, [filho], c.ids[0]);
await mais(); // um da pessoa antes do Parent e outro depois
const escolhe = (id) => P.js(`var s=app.project.activeSequence,t,i;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++)s.videoTracks[t].clips[i].setSelected(String(s.videoTracks[t].clips[i].nodeId)===${JSON.stringify(id)},true);return 1;`);
// Tudo que os Transforms têm: valores e se estão animados.
const foto = () => P.js(`var s=app.project.activeSequence,t,i,j,k,c,r=[],l,p;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];if(String(c.nodeId)!==${JSON.stringify(filho)})continue;for(j=0;j<c.components.numItems;j++)if(c.components[j].matchName==="AE.ADBE Geometry2"){l=[];for(k=0;k<12;k++){p=c.components[j].properties[k];l.push(p.isTimeVarying()?"k"+p.getKeys().length:String(p.getValue()));}r.push(l.join("|"));}}return r;`);
await escolhe(filho); await dormir(2500);
let v = painel('-acao', 'ver');
if (!v.botao) { painel('-acao', 'mostrar'); await dormir(1500); v = painel('-acao', 'ver'); } // outra aba na frente
// Painel baixo: com o Movimento aberto, o Transform do Parent fica para fora, e um clique que não chega pareceria barrado.
const abre = (...a) => execFileSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', fileURLToPath(new URL('./expressoes.ps1', import.meta.url)), '-acao', 'abre', ...a], { windowsHide: true });
const fechou = v.botao && (!v.faixa || v.y > 150); if (fechou) { abre(); await dormir(800); v = painel('-acao', 'ver'); diz(v.faixa && v.y < 200, 'o efeito inteiro está à vista', v); }
diz(v.botao, 'o Effect Controls está à mostra'); diz(v.faixa, 'a faixa apareceu no Transform do Parent', v);
let ef = await foto(); const qual = (await P.host('parSelecao')).clipes[0].qual;
diz(ef.length === 3 && qual, 'três Transforms no clipe', ef); console.log('       o do Parent é', qual);
if (v.faixa) {
  const nosso = ef.findIndex((t) => /\|1\d{4}\|/.test(t)), x = v.x - 35 + 58, linha = (n) => v.y + 10 + 21 * n;
  for (const [n, nome] of [[1, 'Anchor Point'], [2, 'Position'], [4, 'Scale'], [7, 'Skew Axis'], [8, 'Rotation']]) { painel('-acao', 'clicar', '-x', x, '-y', linha(n)); const f = await foto(), ig = JSON.stringify(f) === JSON.stringify(ef); diz(ig, 'cronômetro barrado: ' + nome, ig ? undefined : [painel('-acao', 'ver').y, f]); ef = f; }
  painel('-acao', 'clicar', '-x', x + 330, '-y', linha(0)); painel('-acao', 'clicar', '-x', x + 340, '-y', linha(4)); diz(JSON.stringify(await foto()) === JSON.stringify(ef), 'botões de voltar ao padrão barrados');
  // O obturador fica livre: caixinha, cronômetro e o valor, digitado. E o pai mudando não apaga nada disso.
  const partes = async () => (await foto())[nosso].split('|');
  let k, o = await partes(), d = o;
  // A coluna dos valores anda com a largura do painel.
  for (let em = 220; em < v.l - 40 && d[9] === 'true'; em += 14) { painel('-acao', 'clicar', '-x', em, '-y', linha(10)); d = await partes(); }
  diz(o[9] === 'true' && d[9] === 'false', 'livre: Use Composition\'s Shutter Angle', d);
  painel('-acao', 'clicar', '-x', 224, '-y', linha(11)); painel('-acao', 'digitar', '-texto', '180'); await dormir(600); d = await partes();
  if (d[10] === '180') diz(true, 'livre: Shutter Angle digitado');
  else { // Digitar por mensagem depende do foco da janela. O cronômetro prova o clique; o valor vai por script.
    console.log('       digitar por mensagem não chegou ao campo');
    painel('-acao', 'clicar', '-x', x, '-y', linha(11)); d = await partes(); diz(d[10] === 'k1', 'livre: cronômetro do Shutter Angle', d);
    await P.js(`var s=app.project.activeSequence,c=s.videoTracks[2].clips[0],i,p;for(i=0;i<c.components.numItems;i++){p=c.components[i].properties;if(c.components[i].matchName==="AE.ADBE Geometry2"&&p[6].getValue()>9999){p[10].setTimeVarying(false);p[10].setValue(180,true);}}return 1;`); await dormir(800);
  }
  painel('-acao', 'clicar', '-x', x, '-y', linha(12)); diz((await partes())[11] === o[11], 'cronômetro barrado: Sampling');
  const kf = async () => (await P.host('parClipe', { seq, id: filho, filho: true })).clipe.efeito, k0 = JSON.stringify(await kf());
  await animar(c.ids[0], { 0: [[0, [0.3, 0.6]], [2, [0.5, 0.2]], [4, [0.6, 0.7]]] }, true); await dormir(3000);
  d = await partes(); diz(JSON.stringify(await kf()) !== k0 && d[9] === 'false' && d[10] === '180', 'o pai mudou, o filho acompanhou e o Shutter Angle ficou', d);
  await escolhe(filho); await dormir(1200); v = painel('-acao', 'ver'); diz(v.faixa, 'continua travado depois de mexer no obturador');
  k = await foto(); painel('-acao', 'clicar', '-x', 105, '-y', linha(11)); painel('-acao', 'clicar', '-x', 285, '-y', linha(11)); await dormir(500);
  diz(JSON.stringify(await foto()) === JSON.stringify(k), 'o nome Shutter Angle não pega o efeito: nada mudou de lugar');
  // Controle: o Transform logo abaixo, da pessoa. O painel mostra de cima para baixo do último para o primeiro.
  {
    const antes = await foto(), qualDeles = nosso - 1, l = v.y + 10 + 21 * 14;
    painel('-acao', 'clicar', '-x', x, '-y', l); const f = await foto();
    diz(f[qualDeles] !== antes[qualDeles] && f[nosso] === antes[nosso], 'o outro Transform continua livre', f);
  }
  await escolhe(c.ids[0]); await dormir(1200); diz(!painel('-acao', 'ver').faixa, 'clipe sem vínculo: sem faixa');
  await escolhe(filho); await dormir(1500); v = painel('-acao', 'ver'); diz(v.faixa, 'voltou ao filho: a faixa volta');
  painel('-acao', 'faixa', '-x', v.l - 20, '-y', 10); await dormir(2500); v = painel('-acao', 'ver');
  diz(!v.faixa && (await foto()).length === 2, 'Soltar na faixa tira o vínculo e o Transform do Parent', await foto());
}
if (fechou) { await escolhe(c.ids[0]); await dormir(800); abre(); }
console.log(ruins ? ruins + ' falhas' : 'tudo certo'); P.fechar(); process.exit(ruins ? 1 : 0);
