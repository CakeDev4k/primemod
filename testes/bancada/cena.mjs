// Monta a sequência de teste: node cena.mjs <pasta das imagens>
import { abrir } from './ponte.mjs';
const P = abrir(), d = process.argv[2].replace(/\\/g, '/');
const r = await P.js(`var d=${JSON.stringify(d)},i,l,a,s,t;app.project.importFiles([d+"/fundo.png",d+"/pai.png",d+"/filho.png"],true,app.project.rootItem,false);
var g={};for(i=0;i<app.project.rootItem.children.numItems;i++){a=app.project.rootItem.children[i];g[a.name]=a;}
s=app.project.createNewSequenceFromClips("Parent bancada",[g["fundo.png"]],app.project.rootItem);app.project.activeSequence=s;
qe.project.getActiveSequence().addTracks(24,s.videoTracks.numTracks,0);
return {nome:s.name,id:s.sequenceID,trilhas:s.videoTracks.numTracks,tb:s.timebase,W:s.frameSizeHorizontal,fim:s.videoTracks[0].clips[0].end.seconds,itens:app.project.rootItem.children.numItems};`);
console.log(r); P.fechar();
