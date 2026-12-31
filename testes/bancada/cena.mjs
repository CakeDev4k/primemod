// Monta as sequências de teste num projeto novo: node cena.mjs [pasta das imagens] [--texto]
// "Parent bancada", com uma imagem e 27 faixas, e "Nested Sequence 01", só com um título do Premiere: é dela que as provas de texto saem.
// --texto: faz só a do título, num projeto que já tem a outra.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrir } from './ponte.mjs';
const P = abrir(), d = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || fileURLToPath(new URL('./midia', import.meta.url))).replace(/\\/g, '/');
if (!process.argv.includes('--texto')) console.log(await P.js(`var d=${JSON.stringify(d)},i,l,a,s,t;app.project.importFiles([d+"/fundo.png",d+"/pai.png",d+"/filho.png"],true,app.project.rootItem,false);
var g={};for(i=0;i<app.project.rootItem.children.numItems;i++){a=app.project.rootItem.children[i];g[a.name]=a;}
s=app.project.createNewSequenceFromClips("Parent bancada",[g["fundo.png"]],app.project.rootItem);app.project.activeSequence=s;
qe.project.getActiveSequence().addTracks(24,s.videoTracks.numTracks,0);
return {nome:s.name,id:s.sequenceID,trilhas:s.videoTracks.numTracks,tb:s.timebase,W:s.frameSizeHorizontal,fim:s.videoTracks[0].clips[0].end.seconds,itens:app.project.rootItem.children.numItems};`));
// O modelo da própria versão, ou o de uma mais velha: um mais novo ela não abre.
const v = parseInt(await P.js('return String(app.version);'), 10), ano = v === 14 ? 2020 : 2000 + v;
const modelo = [ano, 2027, 2026, 2025, 2024, 2020].filter((a) => a <= ano).map((a) => `C:/Program Files/Adobe/Adobe Premiere Pro ${a}/Essential Graphics/Basic Title.mogrt`).find((m) => fs.existsSync(m));
console.log(modelo ? await P.js(`var q=app.project.sequences,i,s,e=String(app.project.activeSequence.sequenceID),b=app.project.rootItem.children,it=null;for(i=0;i<q.numSequences;i++)if(String(q[i].name)==="Nested Sequence 01")return "a do texto ja existe";
for(i=0;i<b.numItems;i++)if(String(b[i].name)==="fundo.png")it=b[i];s=app.project.createNewSequenceFromClips("Nested Sequence 01",[it],app.project.rootItem);app.project.openSequence(s.sequenceID);s=app.project.activeSequence;s.videoTracks[0].clips[0].remove(false,false);s.importMGT(${JSON.stringify(modelo)},"0",0,0);var c=s.videoTracks[0].clips[0],r=c?c.name+" "+c.end.seconds+" s":"sem o titulo";app.project.openSequence(e);return r;`) : 'nenhum modelo de título neste PC: sem a cena de texto');
P.fechar();
