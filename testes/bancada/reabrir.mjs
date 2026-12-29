// Salva, fecha e reabre o projeto de teste: o vínculo tem de continuar valendo.
import { P, montar, animar, motor, dormir } from './base.mjs';
const c = await montar(1, 5), seq = (await P.host('parEstado')).seq, m = motor({ real: true });
await animar(c.ids[0], { 0: [[0, [0.2, 0.5]], [4, [0.8, 0.3]]] }, true); await m.X.ligar(seq, [c.ids[1]], c.ids[0]);
const nos = 'var r=[],t;for(t=1;t<3;t++)r.push(String(app.project.activeSequence.videoTracks[t].clips[0].nodeId));';
console.log('antes', await P.js(nos + 'app.project.save();return r;'));
console.log('fechou', await P.js('var p=app.project,f=p.path,a=p.closeDocument(0,0);var b=app.openDocument(f,true,true,true);return [a,b];'));
await dormir(2500);
console.log('depois', await P.js('if(!app.project.activeSequence||app.project.activeSequence.name!=="Parent bancada")app.project.openSequence(app.project.sequences[0].sequenceID);' + nos + 'return [app.projects.numProjects,r];'));
const s2 = (await P.host('parEstado')).seq, n = motor({ real: true });
let r = await n.X.refazer(s2, true, false); console.log('vínculos', n.X.vinculos().map((e) => [e.f, e.p]), 'erros', [...r.erros], 'regravou', r.n);
await n.X.listar().then((l) => console.log('lista', l));
const ids = n.X.vinculos()[0]; await animar(ids.p, { 0: [[0, [0.2, 0.5]], [4, [0.4, 0.9]]] }, true); await dormir(1500);
r = await n.X.refazer(s2, false, false); console.log('mexi no pai: regravou aqui', r.n, '(0 = o agente aberto já tinha acompanhado)', 'erros', [...r.erros]);
console.log('solta', await n.X.soltar(s2, ids.f)); P.fechar(); process.exit();
