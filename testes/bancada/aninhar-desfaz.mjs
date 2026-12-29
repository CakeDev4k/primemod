// Ctrl+Z depois do aninhar: node aninhar-desfaz.mjs marca | confere
// Compara a sequência ativa inteira (posição, corte, origem e nº de efeitos de cada clipe).
import { abrir, fs, path } from './ponte.mjs';
import os from 'node:os';
const P = abrir(), f = path.join(os.tmpdir(), 'aninhar-digital.txt');
const digital = 'function dig(){var s=app.project.activeSequence,t,i,c,r=[s.name,app.project.sequences.numSequences];for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];r.push([t,c.start.ticks,c.end.ticks,c.inPoint.ticks,c.outPoint.ticks,c.projectItem?c.projectItem.nodeId:"",c.components.numItems,c.components[1].properties[0].isTimeVarying()?"k":c.components[1].properties[0].getValue(),c.components[1].properties[1].isTimeVarying()?"k":c.components[1].properties[1].getValue()].join(":"));}return r.join(";");}';
if (process.argv[2] === 'marca') fs.writeFileSync(f, await P.js(digital + 'return dig();'));
else {
  const era = fs.readFileSync(f, 'utf8'), semSeq = (x) => x.replace(/^([^;]*);\d+/, '$1');
  const r = await P.js(digital + `var era=${JSON.stringify(era).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4))},a=0,b=0,i,d;for(i=0;i<=40;i++){d=dig();if(!a&&d.replace(/^([^;]*);\\d+/,"$1")===era.replace(/^([^;]*);\\d+/,"$1"))a=i+1;if(d===era){b=i+1;break;}qe.project.undo();}return [a-1,b-1,qe.project.undoStackIndex()];`);
  console.log(r[1] >= 0 ? 'OK    ' : 'FALHOU', 'Ctrl+Z: a timeline volta igual com', r[0], '| o projeto inteiro com', r[1]);
}
P.fechar(); process.exit();
