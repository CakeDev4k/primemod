// Onde vai o tempo de uma atualização, e dentro de parClipe: node custo.mjs [filhos] [segundos]
import { P, montar, motor, etapas } from './base.mjs';
import { curvar } from './curvar.mjs';
const n = +process.argv[2] || 20, seg = +process.argv[3] || 5, S = [0.42, 0, 0.58, 1], seq = (await P.host('parEstado')).seq, c = await montar(n, seg), m = motor();
const muda = (f) => curvar(c.ids[0], { 0: [[0, [0.2, 0.5], S], [seg - 0.2, [0.8, 0.3 + f]]], 1: [[0, 100, S], [seg - 0.2, 160]] });
await muda(0); await m.X.ligar(seq, c.ids.slice(1), c.ids[0]); await m.X.refazer(seq, false, false);
for (let i = 1; i < 4; i++) { await muda(i / 50); m.zera(); const t = performance.now(); await m.X.refazer(seq, false, false, { leve: true }); console.log((performance.now() - t).toFixed(0), 'ms |', etapas(m.t)); }
console.log(await P.js(`var s=app.project.activeSequence,c=s.videoTracks[2].clips[0],r={},Q=20,i;function T(n,f){var a=new Date().getTime();for(i=0;i<Q;i++)f();r[n]=(new Date().getTime()-a)/Q;}
T("metadados",function(){c.projectItem.getProjectMetadata();});T("ajuste qe",function(){qe.project.getActiveSequence().getVideoTrackAt(2).getItemAt(0).scaleToFrameSize;});T("settings",function(){s.getSettings().videoPixelAspectRatio;});
T("componentes",function(){for(var j=0;j<c.components.numItems;j++)String(c.components[j].matchName);});T("parClipe pai",function(){$.thresholdMods.parClipe({seq:String(s.sequenceID),id:String(c.nodeId)});});T("parClipe filho",function(){$.thresholdMods.parClipe({seq:String(s.sequenceID),id:String(c.nodeId),filho:true});});T("nodeId item",function(){String(c.projectItem.nodeId);});return r;`));
P.fechar(); process.exit();
