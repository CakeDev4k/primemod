// Pede como o menu pede (um arquivo), confere a cópia e a apaga. Quem chama é testes/bancada/mods.mjs, no projeto de teste.
import fs from 'node:fs';
import path from 'node:path';
const LISTA = 'var q=app.project.sequences,i,r=[];for(i=0;i<q.numSequences;i++)r.push(String(q[i].sequenceID));return {ativa:String(app.project.activeSequence.sequenceID),todas:r};';
export default async ({ P, pid, dormir }) => {
  const antes = await P.js(LISTA);
  fs.writeFileSync(path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'pedidos', `duplicar-${pid}-${Date.now()}`), '');
  let novas = [];
  for (let i = 0; i < 40 && !novas.length; i++) { await dormir(250); novas = (await P.js(LISTA)).todas.filter((s) => !antes.todas.includes(s)); }
  if (novas.length !== 1) throw new Error(`devia haver 1 sequência nova, há ${novas.length}`);
  await dormir(500); // a cópia ainda está abrindo
  const sobrou = await P.js(`var q=app.project.sequences,i;app.project.openSequence(${JSON.stringify(antes.ativa)});for(i=0;i<q.numSequences;i++)if(String(q[i].sequenceID)===${JSON.stringify(novas[0])}){app.project.deleteSequence(q[i]);break;}return q.numSequences;`);
  if (sobrou !== antes.todas.length) throw new Error('a cópia de teste não foi apagada');
  return 'duplicou a sequência e a cópia foi apagada';
};
