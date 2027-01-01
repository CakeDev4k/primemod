// Curva pronta clicada no gráfico do Premiere de verdade, e a agulha arrastada em seguida: node preset.mjs [vezes]
// A resposta da gravação chega no meio do arrasto. O mod a deixava de lado, não sabia mais que a mudança era dele, e com "Alças sempre
// retas" ligada a curva escolhida voltava para a suave. Com ela desligada, esta prova passa sempre: ela diz como está.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { P, montar, animar, dormir } from './base.mjs';
let falhas = 0, abriu = false;
const vezes = Number(process.argv[2] || 3), ps = (c) => execFileSync('powershell', ['-NoProfile', '-Command', c], { encoding: 'utf8', windowsHide: true }).trim();
const pid = ps("(Get-Process 'Adobe Premiere Pro' | Where-Object { !$env:TH_PREMIERE -or $_.FileVersion -like \"$env:TH_PREMIERE.*\" }).Id"), py = (...a) => execFileSync('python', [path.join(import.meta.dirname, 'preset.py'), pid, ...a.map(String)], { encoding: 'utf8', windowsHide: true });
const ler = async () => JSON.parse(await P.js('return $.thresholdMods.grafico({linha:"L",dll:$.thresholdMotor});')).texto.split('\n').map((x) => x.split('\t')).filter((x) => x[0] === 'K').map((x) => x.slice(5, 9).map(Number));
try {
  let retas = '?'; try { retas = /REG_SZ\s+(\S+)/.exec(execFileSync('reg', ['query', 'HKCU\\Software\\ThresholdMods\\Config\\premiere-curvas\\Opcoes', '/v', 'retas'], { encoding: 'utf8' }))[1]; } catch { retas = 'false'; }
  const versao = await P.js('return String(app.version);');
  console.log('Premiere', versao, '| alças sempre retas:', retas);
  // Do 25.6 em diante a linha Parent fica em cima da régua.
  const regua = parseFloat(versao) >= 25.6 ? 70 : 44;
  abriu = py('abrir').includes('mexeu');
  const filho = (await montar(1, 5)).ids[1];
  // 4: chega macio (sai depressa). 5: sai macio (chega depressa).
  for (const [nome, botao, k, a] of [['Chega macio', 4, 0, 2], ['Sai macio', 5, 1, 0]]) for (const [como, espera, dura] of [['parado', 0, 0], ['arrastando a agulha', 0, 600], ['arrastando pouco depois', 60, 600]]) {
    let ficou = 0, andou = 0; const v = [];
    for (let i = 0; i < vezes; i++) {
      // Um valor novo a cada vez: uma curva que o mod já viu valer fica sempre, e a prova passaria à toa.
      await animar(filho, { 1: [[0, 50], [2, 90 + Math.round(Math.random() * 1e4) / 100]] }, true); await P.js('app.project.activeSequence.setPlayerPosition("0");return 1;');
      await P.js(`var s=app.project.activeSequence,t,i,c;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];c.setSelected(String(c.nodeId)===${JSON.stringify(filho)},true);}return 1;`);
      await dormir(700); py(botao, espera, dura, regua); await dormir(900); if (await P.js('return Number(app.project.activeSequence.getPlayerPosition().ticks);') > 0) andou++;
      const q = (await ler())[k]; v.push(q ? q[a].toFixed(1) : '?'); if (q && Math.abs(q[a]) > 1) ficou++;
    }
    // Se a agulha não andou, o arrasto não aconteceu, e a prova não provou nada.
    const bom = ficou === vezes && (!dura || andou === vezes);
    if (!bom) falhas++; console.log(bom ? 'ok    ' : 'FALHOU', `${nome}, ${como}: a curva ficou`, `${ficou} de ${vezes}, velocidade ${v.join(' ')}${dura ? ', a agulha andou ' + andou : ''}`);
  }
} catch (e) { falhas++; console.log('FALHOU', e.message); } finally { if (abriu) try { py('fechar'); } catch { /* o Premiere fechou */ } await montar(1, 5).catch(() => {}); P.fechar(); }
console.log(falhas ? falhas + ' FALHAS' : 'TUDO CERTO');
process.exit(falhas ? 1 : 0);
