// Câmera (ajuste) → controle (ajuste) → personagem: node camera.mjs <pasta para as imagens>
// Rode depois de cena.mjs. As fotos saem do próprio Premiere e são contadas com Python (PIL).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { P, montar, animar, motor, dormir } from './base.mjs';
import { pede, raiz } from './ponte.mjs';
const sai = path.resolve(process.argv[2]).replace(/\\/g, '/'); fs.mkdirSync(sai, { recursive: true });
let falhas = 0;
const confere = (nome, ok, mais = '') => { if (!ok) falhas++; console.log(ok ? 'ok    ' : 'FALHOU', nome, mais); };
const info = await P.js('var s=app.project.activeSequence;return {W:s.frameSizeHorizontal,H:s.frameSizeVertical,tb:String(s.timebase),n:s.videoTracks.numTracks};');

// Camada de ajuste: o script não cria; importa um projeto mínimo, montado como o KPrime faz.
const ctx = vm.createContext({ KPrimeHost: {} });
vm.runInContext(fs.readFileSync(path.join(raiz, '..', '..', 'com.threshold.kprime', 'jsx', 'ppro', 'project_items.jsx'), 'utf8'), ctx);
const fps = String(Math.round(254016000000 / Number(info.tb)));
fs.writeFileSync(sai + '/ajuste.prproj', zlib.gzipSync(ctx.KPrimeHost._kpSyntheticProjectXml('adjustment', { width: info.W, height: info.H, par: '1.0', fps, parNum: 1, parDen: 1, frameTicks: info.tb }, 'Ajuste')));
const acha = 'function acha(b,n){var i,x,r;for(i=0;i<b.children.numItems;i++){x=b.children[i];if(x.type===2){r=acha(x,n);if(r)return r;}else if(x.name===n)return x;}return null;}';
await P.js(`${acha}if(!acha(app.project.rootItem,"Ajuste"))app.project.importFiles([${JSON.stringify(sai + '/ajuste.prproj')}],true,app.project.rootItem,false);return !!acha(app.project.rootItem,"Ajuste");`);

const foto = async (nome, seg) => {
  const f = `${sai}/${nome}.png.png`; fs.rmSync(f, { force: true });
  await P.js(`app.enableQE();var s=app.project.activeSequence,z=new Time();z.seconds=${seg};s.setPlayerPosition(z.ticks);var q=qe.project.getActiveSequence();q.exportFramePNG(q.CTI.timecode,${JSON.stringify(f.slice(0, -4).replace(/\//g, '\\'))});return 1;`);
  for (let i = 0, a = -1; i < 80; i++) { await dormir(150); const n = fs.existsSync(f) ? fs.statSync(f).size : 0; if (n && n === a) break; a = n; }
  return f;
};
// Quantos % da imagem estão pretos (buraco transparente aparece preto no monitor), e quantos pontos mudam entre duas fotos.
const conta = (...fs2) => JSON.parse(execFileSync('python', ['-I', '-c', `import sys,json
from PIL import Image,ImageChops
a=[Image.open(f).convert('RGBA') for f in sys.argv[1:]]
a=[Image.alpha_composite(Image.new('RGBA',i.size,(0,0,0,255)),i).convert('RGB') for i in a]
p=[100*sum(i.convert('L').point(lambda v:255 if v<6 else 0).histogram()[255:])/(i.width*i.height) for i in a]
d=ImageChops.difference(a[0],a[-1]).convert('L').point(lambda v:255 if v>24 else 0)
print(json.dumps({'preto':p,'muda':d.histogram()[255],'caixa':d.getbbox()}))`, ...fs2], { encoding: 'utf8' }));

const seq = (await P.host('parEstado')).seq, SEG = 5, c = await montar(1, SEG), boneco = c.ids[1];
const [ctl, cam] = await P.js(`${acha}var s=app.project.activeSequence,it=acha(app.project.rootItem,"Ajuste"),r=[],t,c,z;for(t=3;t<5;t++){s.videoTracks[t].overwriteClip(it,"0");c=s.videoTracks[t].clips[0];z=new Time();z.seconds=${SEG};c.end=z;c.name="Ajuste";r.push(String(c.nodeId));}return r;`);
const ajuste = await P.js('var s=app.project.activeSequence;return [s.videoTracks[2].clips[0].isAdjustmentLayer(),s.videoTracks[3].clips[0].isAdjustmentLayer(),s.videoTracks[4].clips[0].isAdjustmentLayer()];');
confere('o Premiere reconhece as camadas', JSON.stringify(ajuste) === '[false,true,true]', JSON.stringify(ajuste));
await animar(cam, { 0: [[0, [0.5, 0.5]], [4, [0.8, 0.35]]] }, true); await animar(ctl, { 0: [[0, [0.5, 0.5]], [4, [0.4, 0.6]]] }, true);
const efeitos = () => P.js('var s=app.project.activeSequence,r=[],t,i,n,c;for(t=2;t<5;t++){c=s.videoTracks[t].clips[0];for(n=0,i=0;i<c.components.numItems;i++)if(c.components[i].matchName==="AE.ADBE Geometry2")n++;r.push(n);}return r;');
// Quem acompanha é o agente do painel, como no uso: gravar junto com ele seria recusado.
const agente = async () => { for (let h = -1, i = 0; i < 12; i++) { await dormir(800); const n = (await P.host('parEstado')).hist; if (n === h && i > 2) break; h = n; } };
await P.js(`var c=app.project.activeSequence.videoTracks[0].clips[0],z=new Time();z.seconds=${SEG};c.end=z;return 1;`);
const m = motor({ real: true }), limpa = await foto('antes', 4);

// Ligar vale a partir da agulha: ali nada sai do lugar. O fundo do teste só tinha 1 s.
await P.js('app.project.activeSequence.setPlayerPosition("0");return 1;');
await m.X.ligar(seq, [boneco], ctl); await m.X.ligar(seq, [ctl], cam); await agente();
let e = await efeitos(); confere('só o personagem tem Transform', JSON.stringify(e) === '[1,0,0]', JSON.stringify(e));
const boa = await foto('camera', 4), a = conta(limpa, boa);
confere('nada ficou preto', a.preto[1] - a.preto[0] < 0.2, `preto antes ${a.preto[0].toFixed(2)}%, depois ${a.preto[1].toFixed(2)}%`);
confere('o personagem andou', a.muda > 500, `${a.muda} pontos, caixa ${a.caixa}`);

// Mexer na câmera leva o personagem; soltar o controle deixa as camadas limpas.
await animar(cam, { 0: [[0, [0.5, 0.5]], [4, [0.3, 0.6]]] }, true); await agente();
const outra = conta(boa, await foto('camera2', 4)); confere('mexeu na câmera: o personagem acompanha', outra.muda > 500, `${outra.muda} pontos`);
e = await efeitos(); confere('camadas continuam sem Transform', JSON.stringify(e) === '[1,0,0]', JSON.stringify(e));

// O Transform corta o personagem que vai longe do lugar dele? Mesma viagem, pelo vínculo e pelo Movimento.
await animar(ctl, { 0: [[null, [0.5, 0.5]]] }); await animar(cam, { 0: [[0, [0.5, 0.5]], [4, [0.75, 0.5]]] }); await animar(boneco, { 0: [[null, [0.15, 0.5]]], 1: [[null, 40]] });
await agente();
const pelo = await foto('longe-vinculo', 4); await m.X.soltar(seq, boneco); await animar(boneco, { 0: [[null, [0.4, 0.5]]] });
const corte = conta(await foto('longe-movimento', 4), pelo); confere('personagem que vai longe não é cortado', corte.muda < 1500, `${corte.muda} pontos diferentes, caixa ${corte.caixa}`);
// O jeito antigo, para comparar: o mesmo desvio da câmera num Transform da camada.
await P.js('app.enableQE();qe.project.getActiveSequence().getVideoTrackAt(3).getItemAt(0).addVideoEffect(qe.project.getVideoEffectByName("AE.ADBE Geometry2",true));var c=app.project.activeSequence.videoTracks[3].clips[0],i;for(i=0;i<c.components.numItems;i++)if(c.components[i].matchName==="AE.ADBE Geometry2")c.components[i].properties[1].setValue([0.8,0.35],true);return 1;');
const ruim = conta(limpa, await foto('jeito-antigo', 4)); confere('a foto mostra o defeito do jeito antigo', ruim.preto[1] > 5, `preto ${ruim.preto[1].toFixed(1)}%`);
console.log(falhas ? falhas + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(falhas ? 1 : 0);
