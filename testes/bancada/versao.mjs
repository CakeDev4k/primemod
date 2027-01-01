// O que muda de um Premiere para outro, no Premiere de verdade: node versao.mjs
// Rode depois de cena.mjs, com um Premiere só aberto, os mods ligados e o Effect Controls no layout. Vale do 2024 em diante.
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { P, montar, animar, dormir } from './base.mjs';
import { curvar } from './curvar.mjs';
import { ler as catalogo } from '../../catalogo.mjs';
import { peloAgente } from '../../trocar.mjs';
let falhas = 0;
const confere = (nome, ok, mais = '') => { if (!ok) falhas++; console.log(ok ? 'ok    ' : 'FALHOU', nome, mais); };
const DADOS = path.join(process.env.LOCALAPPDATA, 'ThresholdMods');
const hist = () => P.js('app.enableQE();return Number(qe.project.undoStackIndex());');
// Valor da escala a cada décimo de segundo, e as alças de cada keyframe.
const escala = (id) => P.js(`var s=app.project.activeSequence,t,i,j,c,p,k,z,o={v:[],k:[]};for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];if(String(c.nodeId)!==${JSON.stringify(id)})continue;
for(j=0;j<c.components.numItems;j++)if(c.components[j].matchName==="AE.ADBE Motion"){p=c.components[j].properties[1];k=p.getKeys()||[];for(i=0;i<=40;i++){z=new Time();z.seconds=c.inPoint.seconds+i/10;o.v.push(Number(p.getValueAtTime(z)));}for(i=0;i<k.length;i++)o.k.push($.thresholdMods.curvas.ler(p,k[i]));return o;}}return o;`);

try {
  const versao = await P.js('return String(app.version);');
  console.log('Premiere', versao);
  // O estado de cada mod no registro é de quem escreveu por último: com dois abertos, metade apareceria como fora do Premiere.
  const abertos = Number(execFileSync('powershell', ['-NoProfile', '-Command', "@(Get-Process 'Adobe Premiere Pro').Count"], { encoding: 'utf8', windowsHide: true }));
  if (abertos > 1) throw new Error('Há ' + abertos + ' Premieres abertos. Deixe só o que vai ser provado');
  for (const m of catalogo()) {
    const v = await peloAgente(m.id, DADOS).ler(), motor = v[m.id].Motor;
    // Um mod que pede um Premiere mais novo fica de fora daqui, e é o certo: o painel diz isso à pessoa.
    if (motor === 'versao' && parseFloat(versao) < Number(m.premiere.de)) console.log('--    ', m.nome, 'precisa do ' + m.premiere.de);
    else if (v['Config\\' + m.id].Ligado !== '1') console.log('--    ', m.nome, 'desligado: não provado');
    else confere(m.nome + ': entrou no Premiere', motor === 'ligado', motor);
  }

  // O Windows trocou de cor ou de tema: o Tema já derrubou o 2024 nessa hora, com a pilha estourada.
  for (let i = 0; i < 2; i++) {
    const r = JSON.parse(String(spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(import.meta.dirname, 'avisos.ps1')], { encoding: 'utf8', windowsHide: true }).stdout).trim() || '{}');
    if (i) confere('o Windows mudou de cor: o Premiere aguenta', r.vivo && r.responde, `${r.janelas} janelas, ${r.ms} ms`);
  }

  // O motor: alças de verdade, num Ctrl+Z.
  const [a] = (await montar(1, 5)).ids;
  await animar(a, { 1: [[0, 50], [2, 100], [4, 60]] });
  const reta = await escala(a);
  confere('sem alças o caminho é reto', Math.abs(reta.v[5] - 62.5) < 0.6, reta.v[5]);
  await curvar(a, { 1: [[0, 50, [.6, 0, .4, 1]], [2, 100, [.6, 0, .4, 1]], [4, 60]] });
  const curva = await escala(a);
  confere('com alças ele começa devagar', curva.v[5] < 58 && curva.v[5] > 49, curva.v[5]);
  confere('e não passa do valor', Math.max(...curva.v) < 100.5 && Math.min(...curva.v) > 49.5, `${Math.min(...curva.v).toFixed(1)} a ${Math.max(...curva.v).toFixed(1)}`);
  confere('as alças lidas de volta', curva.k.length === 3 && curva.k.every(Boolean), JSON.stringify(curva.k).slice(0, 160));
  // A gravação do gráfico: a mesma linha que ele manda. Um Ctrl+Z devolve a alça de antes (o Premiere conta 2 passos: a troca e a volta do nome).
  await P.js(`var s=app.project.activeSequence,t,i;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++)s.videoTracks[t].clips[i].setSelected(String(s.videoTracks[t].clips[i].nodeId)===${JSON.stringify(a)},true);return 1;`);
  await dormir(300);
  const pid = execFileSync('powershell', ['-NoProfile', '-Command', "@((Get-Process 'Adobe Premiere Pro' | Where-Object { !$env:TH_PREMIERE -or $_.FileVersion -like \"$env:TH_PREMIERE.*\" }).Id)"], { encoding: 'utf8', windowsHide: true }).trim(), dll = path.join(DADOS, 'exec', `motor-${pid}.dll`);
  const linhas = (await P.host('grafico', { linha: 'N', dll })).texto.split('\n').map((l) => l.split('\t')), p = linhas.find((l) => l[0] === 'P'), k = linhas.filter((l) => l[0] === 'K').slice(0, 3);
  const chave = (x, saida) => [x[1], x[4], x[5], x[6], x[7], saida || x[8], x[1], x[9]].join(':'), velho = k.map((x) => chave(x)).join('|'), novo = k.map((x, n) => chave(x, n ? '' : '0.9')).join('|');
  const alca = async () => Number((await escala(a)).k[0].a[3]), h = await hist();
  const r = await P.host('grafico', { linha: ['G', p[1], novo, velho].join('\t'), dll }), h1 = await hist();
  const ficou = await alca();
  confere('gravar pelo gráfico', r.texto.startsWith('R') && ficou === 0.9, `histórico ${h} → ${h1}, alça ${ficou}, resposta ${r.texto.slice(0, 80).replace(/\s+/g, ' ')}`);
  while (await hist() > h) { await P.js('qe.project.undo();return 1;'); await dormir(300); }
  confere('o Ctrl+Z devolve a alça', await alca() === 0.6, `histórico ${h1} → ${await hist()}, alça ${await alca()}`);

  // O botão do gráfico, dentro do Effect Controls.
  // Atrás de outra aba o Premiere não o desenha, e o mod não tem onde entrar: ele vem para a frente antes.
  execFileSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(import.meta.dirname, 'painel.ps1'), '-acao', 'mostrar'], { windowsHide: true, stdio: 'ignore' });
  await dormir(1500);
  const janelas = execFileSync('powershell', ['-NoProfile', '-Command', `Add-Type 'using System;using System.Text;using System.Runtime.InteropServices;public static class J{delegate bool F(IntPtr h,IntPtr l);[DllImport("user32")]static extern bool EnumWindows(F f,IntPtr l);[DllImport("user32")]static extern bool EnumChildWindows(IntPtr p,F f,IntPtr l);[DllImport("user32",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr h,StringBuilder s,int n);[DllImport("user32")]static extern bool IsWindowVisible(IntPtr h);public static string Ver(){var r=new StringBuilder();F f=(h,l)=>{var s=new StringBuilder(80);GetClassName(h,s,80);if(s.ToString().StartsWith("ThCurvas"))r.Append(s+(IsWindowVisible(h)?" sim":" nao")+";");return true;};EnumWindows((h,l)=>{EnumChildWindows(h,f,IntPtr.Zero);return true;},IntPtr.Zero);return r.ToString();}}';[J]::Ver()`], { encoding: 'utf8', windowsHide: true });
  confere('Curvas: achou a área dos keyframes', /ThCurvas\w*-\w+ sim/.test(janelas), janelas.trim());
} catch (e) { confere('sem erro', false, e.message); }
console.log(falhas ? falhas + ' COM FALHA' : 'TUDO CERTO'); P.fechar(); process.exit(falhas ? 1 : 0);
