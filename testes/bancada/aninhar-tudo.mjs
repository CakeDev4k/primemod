// Aninhar nos três modos, com imagem e Ctrl+Z conferidos: node aninhar-tudo.mjs <pasta para as fotos>
// Monta uma sequência só dela, com um clipe de Movimento animado e um efeito, e chama aninhar.mjs e aninhar-desfaz.mjs para cada modo.
import { spawnSync } from 'node:child_process';
import { P } from './base.mjs';
import { noTeste, dormir, fs, path, raiz } from './ponte.mjs';
const sai = path.resolve(process.argv[2] || '.').replace(/\\/g, '/'), J = JSON.stringify, B = path.join(raiz, 'testes', 'bancada'); fs.mkdirSync(sai, { recursive: true });
let ruins = 0; const roda = (...a) => { const r = spawnSync(process.execPath, a.map(String), { encoding: 'utf8', windowsHide: true, cwd: B, timeout: 90000 }); return { ok: r.status === 0 && !/^FALHOU/m.test(r.stdout), s: (r.stdout + r.stderr).trim() }; };
const M = 'Aninhar ' + String(Date.now()).slice(-6);
await noTeste(P); const antes = await P.js('app.enableQE();return String(app.project.activeSequence.sequenceID);');
try {
  for (const [i, modo] of ['deixar', 'mover', 'cancelar'].entries()) {
    const N = `${M} ${modo}`;
    await P.js(`function item(n){var b=app.project.rootItem.children,i;for(i=0;i<b.numItems;i++)if(String(b[i].name)===n)return b[i];return null;}function tk(x){var z=new Time();z.seconds=x;return z;}
var s=app.project.createNewSequenceFromClips(${J(N)},[item("fundo.png")],app.project.rootItem),c,p,k,a,r=[];app.project.openSequence(s.sequenceID);s=app.project.activeSequence;s.videoTracks[1].overwriteClip(item("pai.png"),tk(1).ticks);c=s.videoTracks[1].clips[0];a=c.inPoint.seconds;
qe.project.getActiveSequence().getVideoTrackAt(1).getItemAt(1).addVideoEffect(qe.project.getVideoEffectByName("AE.ADBE Mosaic",true));
for(k=0;k<c.components.numItems;k++)if(String(c.components[k].matchName)==="AE.ADBE Motion")p=c.components[k].properties;
p[0].setTimeVarying(true);p[0].addKey(tk(a));p[0].setValueAtKey(tk(a),[0.3,0.4],true);p[0].addKey(tk(a+3));p[0].setValueAtKey(tk(a+3),[0.7,0.6],true);p[0].setInterpolationTypeAtKey(tk(a),5,true);p[0].setInterpolationTypeAtKey(tk(a+3),5,true);p[1].setValue(140,true);p[4].setValue(20,true);return 1;`);
    await dormir(500);
    const m = roda('aninhar-desfaz.mjs', 'marca'), r = roda('aninhar.mjs', sai, modo, 1, 0), z = modo === 'cancelar' ? { ok: true, s: '' } : roda('aninhar-desfaz.mjs', 'confere'), dif = /diferença média e máxima[^:]*:\s*(.*)$/m.exec(r.s), max = dif ? Number(dif[1].trim().split(' ').pop()) : 999;
    // A imagem do nest passa por mais uma conta de cor: até 3 de 255 é arredondamento.
    const bom = m.ok && r.ok && z.ok && max <= 3; if (!bom) ruins++;
    console.log(bom ? 'ok    ' : 'FALHOU', modo, dif ? 'imagem: ' + dif[1].trim() : 'sem imagem', '|', z.s.split('\n').pop()); if (!bom) console.log((r.s + '\n' + z.s).replace(/^/gm, '       '));
    void i;
  }
} catch (e) { ruins++; console.log('FALHOU parou', e.message); }
await P.js(`var q=app.project.sequences,i;app.project.openSequence(${J(antes)});for(i=q.numSequences-1;i>=0;i--)if(String(q[i].name).indexOf(${J(M)})===0)app.project.deleteSequence(q[i]);return 1;`).catch((e) => { ruins++; console.log('FALHOU limpeza', e.message); });
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
