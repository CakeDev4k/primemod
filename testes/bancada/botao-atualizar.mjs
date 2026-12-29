// O botão de atualizar com pedaços soltos de verdade: node botao-atualizar.mjs <foto.png> <x> <y>  (x, y: o botão no gráfico)
// Corta, deixa o agente religar, desfaz só a religação (o agente respeita o Ctrl+Z) e aperta.
import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { P, pede, dormir } from './base.mjs';
const ps = fileURLToPath(new URL('./painel.ps1', import.meta.url)), painel = (...a) => JSON.parse(execFileSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', ps, ...a.map(String)], { encoding: 'utf8', windowsHide: true }));
const { seq } = await P.host('parEstado'), hist = async () => (await P.host('parEstado')).hist, mede = async () => { const l = JSON.parse((await pede('ler', { seq })).dados).l, m = await P.host('parMarcados', { seq, pais: [...new Set(l.map((e) => e.de.nome))] }), o = new Map([...m.pais, ...m.filhos].map((x) => [x.id, x])); return { fora: m.filhos.filter((x) => !l.some((e) => e.f === x.id)).length, longe: l.filter((e) => { const a = o.get(e.f), b = o.get(e.p); return !a || !b || !(BigInt(b.ini) < BigInt(a.fim) && BigInt(b.fim) > BigInt(a.ini)); }).length }; };
const quieto = async () => { let h = -1, q = 0; while (q < 8) { const n = await hist(); if (n !== h) { h = n; q = 0; } else q++; await dormir(400); } return h; };
if (!painel('-acao', 'ver').botao) painel('-acao', 'mostrar');
await P.js('var s=app.project.activeSequence,t,i,c,ok=0,q;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];q=!ok&&t===5&&c.start.seconds>30;c.setSelected(q,true);if(q)ok=1;}return ok;'); await quieto();
const h0 = await hist(); console.log('antes', await mede());
await P.js('app.enableQE();var q=qe.project.getActiveSequence(),s=app.project.activeSequence,t,z=new Time();for(t=0;t<s.videoTracks.numTracks;t++)s.videoTracks[t].setTargeted(true,true);for(t=0;t<s.audioTracks.numTracks;t++)s.audioTracks[t].setTargeted(true,true);function c(x){z.seconds=x;s.setPlayerPosition(z.ticks);return q.CTI.timecode;}var a=c(23.5),b=c(25);q.extract(a,b,true,true);return 1;');
const h1 = await hist(); await dormir(6000); let h = await quieto();
const era = (await mede()).longe; for (let i = 0; i < 8; i++) { await P.js('qe.project.undo();return 1;'); await dormir(300); const m = await mede(); h = await hist(); if (m.fora || m.longe > era || h <= h0) break; }
await dormir(3000); console.log('histórico', h0, h1, h, 'soltos:', await mede());
painel('-acao', 'nografico', '-x', process.argv[3], '-y', process.argv[4]); await dormir(1500); h = await quieto(); painel('-acao', 'foto', '-texto', process.argv[2]);
console.log('depois do botão', await mede(), 'histórico', h);
painel('-acao', 'nografico', '-x', process.argv[3], '-y', process.argv[4]); await dormir(3000); console.log('apertado de novo', await quieto() === h ? 'não grava nada' : 'GRAVOU');
for (let i = 0; i < 12 && await hist() > h0; i++) { await P.js('qe.project.undo();return 1;'); await dormir(800); } await dormir(3000); console.log('voltou', await mede(), await hist());
P.fechar(); process.exit();
