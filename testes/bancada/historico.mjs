// Quando o número do histórico para de subir? node historico.mjs
import { P, montar, dormir } from './base.mjs';
const h = () => P.js('return qe.project.undoStackIndex();');
const poe = (n, v) => P.js(`var c=app.project.activeSequence.videoTracks[1].clips[0],i,p;for(i=0;i<c.components.numItems;i++)if(c.components[i].matchName==="AE.ADBE Opacity")p=c.components[i].properties[0];for(i=0;i<${n};i++)p.setValue(${v}+(i%40),true);return qe.project.undoStackIndex();`);
const undo = async (n) => { for (let i = 0; i < n; i++) { await P.js('qe.project.undo();return 1;'); await dormir(80); } return h(); };
console.log('agora', await h(), 'depois de 5 edições', await poe(5, 10));
console.log('3 desfazer', await undo(3), 'mais 2 edições', await poe(2, 30), 'mais 5', await poe(5, 40));
console.log('reabre', await P.js('app.project.save();var p=app.project,f=p.path;p.closeDocument(0,0);app.openDocument(f,true,true,true);return 1;'));
await dormir(2500);
await P.js('if(!app.project.activeSequence||app.project.activeSequence.name!=="Parent bancada")app.project.openSequence(app.project.sequences[0].sequenceID);return 1;');
await montar(1, 5); let a = await h(); console.log('recém-aberto', a);
// sobe até parar
let p = -1, n = a; const t = performance.now(); while (n !== p && performance.now() - t < 35000) { p = n; n = await poe(25, 5); }
console.log(n === p ? 'parou em' : 'ainda subindo em', n, 'começando de', a); P.fechar(); process.exit();
