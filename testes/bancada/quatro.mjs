// Alinhar, Raio-X, Selos do Parent e Menus no Premiere de verdade: node quatro.mjs <alinhar|raio-x|selos|menus> <pasta para as fotos>
// O mod pedido é ligado para a prova e volta a ficar como estava. Monta uma sequência só dela e apaga tudo no fim.
import { spawnSync, execFileSync } from 'node:child_process';
import { P, motor } from './base.mjs';
import { noTeste, dormir, fs, path, raiz } from './ponte.mjs';
import { peloAgente } from '../../trocar.mjs';
const qual = process.argv[2], ID = { alinhar: 'premiere-alinhar', 'raio-x': 'premiere-raio-x', selos: 'premiere-selos-parent', menus: 'premiere-menus' }[qual];
if (!ID || !process.argv[3]) { console.log('Uso: node quatro.mjs <alinhar|raio-x|selos|menus> <pasta>'); process.exit(1); }
const sai = path.resolve(process.argv[3]).replace(/\\/g, '/'), D = path.join(process.env.LOCALAPPDATA, 'ThresholdMods'), t0 = Date.now();
fs.mkdirSync(sai, { recursive: true });
let ruins = 0;
const confere = (nome, ok, mais = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', nome, typeof mais === 'string' ? mais : JSON.stringify(mais)); return ok; };
const clipe = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', 'clipe.ps1'), '-acao', ...a.map(String)], { encoding: 'utf8', windowsHide: true }); let r; try { r = JSON.parse(s.stdout); } catch { throw new Error('clipe.ps1 mudo: ' + s.stdout + s.stderr); } if (r.erro) throw new Error(r.erro); return r; };
const ate = async (f, ms = 8000) => { let v; for (const t = Date.now(); Date.now() - t < ms;) { v = await f(); if (v) return v; await dormir(150); } return v; };
const M = 'Quatro ' + String(Date.now()).slice(-6), esc = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
const js = (c) => P.js(`function acha(n){var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===n)return q[i];return null;}
function item(n){var b=app.project.rootItem.children,i;for(i=0;i<b.numItems;i++)if(String(b[i].name)===n)return b[i];return null;}
function tk(x){var z=new Time();z.seconds=x;return z;}
var s=acha(${esc(M)});function mov(t,i){var c=s.videoTracks[t].clips[i||0],k;for(k=0;k<c.components.numItems;k++)if(String(c.components[k].matchName)==="AE.ADBE Motion")return c.components[k].properties;return null;}
` + c);
const V14 = parseInt(P.versao || await P.js('return String(app.version);'), 10) < 15;
const agulha = () => js('return s.getPlayerPosition().seconds;'), hist = () => js('return Number(qe.project.undoStackIndex());');
const antes = await noTeste(P).then(() => P.js('app.enableQE();return String(app.project.activeSequence.sequenceID);'), (e) => { console.log('FALHOU ' + e.message); P.fechar(); process.exit(1); });
const reg = peloAgente(ID, D), era = (await reg.ler())['Config\\' + ID].Ligado, estado = async () => (await reg.ler())[ID].Motor;
const liga = async (v) => { await reg.gravar('', 'Ligado', v); return ate(async () => { const m = await estado(); return (v === '1' ? m && m !== 'desligado' : m === 'desligado') && m; }, 10000); };
// Cada clipe: [faixa, arquivo, começo, fim].
const cena = async (l) => {
  await js(`var L=${JSON.stringify(l)},i,c,n=${Math.max(...l.map((k) => k[0])) + 1};s=app.project.createNewSequenceFromClips(${esc(M)},[item("fundo.png")],app.project.rootItem);app.project.openSequence(s.sequenceID);
s.videoTracks[0].clips[0].remove(false,false);if(s.videoTracks.numTracks<n)qe.project.getActiveSequence().addTracks(n-s.videoTracks.numTracks,s.videoTracks.numTracks,0);
for(i=0;i<L.length;i++){s.videoTracks[L[i][0]].overwriteClip(item(L[i][1]),tk(L[i][2]).ticks);c=s.videoTracks[L[i][0]].clips;c=c[c.numItems-1];c.end=tk(L[i][3]);}s.setPlayerPosition("0");return 1;`);
  const v = await ate(() => { try { const r = clipe('ver'); return r.faixas.length >= 3 && r; } catch { return null; } }, 25000);
  if (!confere('a cena está na timeline', !!v)) throw new Error('sem saber onde estão as faixas não dá para provar o resto');
  await dormir(1200); return clipe('ver');
};
const escolhe = (...n) => js(`var t,i,L=${JSON.stringify(n)},j;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++)s.videoTracks[t].clips[i].setSelected(false,false);for(j=0;j<L.length;j++)s.videoTracks[L[j]].clips[0].setSelected(true,true);return 1;`);
// Mexer no mouse ou abrir outra janela fecha o menu sem escolha. O pedido que o mod deixa diz se a escolha foi feita: sem pedido,
// a prova avisa e tenta de novo; com pedido e sem resultado, o defeito é do mod, e ela falha.
let pedidos = 0;
fs.watch(path.join(D, 'pedidos'), (e, n) => { if (/^(alinhar|raiox-medir)-/.test(n || '')) pedidos++; });
const pelaMao = async (x, y, texto) => { let r; for (let vez = 0; vez < 5; vez++) { const p = pedidos; r = clipe('menu', '-x', x, '-y', y, '-escolhe', texto); if (await ate(() => pedidos > p, 1500)) return r; console.log('--     o menu fechou sem escolha', JSON.stringify({ escolheu: r.escolheu, faltou: r.faltou, dentro: (r.dentro || []).length })); } return { ...r, escolheu: false, faltou: 'nenhum pedido saiu' }; };
const passos = (...l) => clipe('passos', '-lista', JSON.stringify(l));
const clica = async (x) => { passos([0x201, x, 50, 1], [0x202, x, 50, 0]); for (let a = -1, i = 0; i < 20; i++) { await dormir(150); const n = await agulha(); if (n === a) return n; a = n; } };
const TAM = { 'pai.png': [600, 310], 'filho.png': [800, 800] }, W = 1920, H = 1080, perto = (a, b, f = .6) => Math.abs(a - b) <= f;

const PROVAS = {
  async alinhar() {
    const v = await cena([[0, 'pai.png', 0, 30], [1, 'filho.png', 0, 30], [2, 'pai.png', 0, 30]]), y = v.faixas.at(-1), x = 330;  // depois do selo "fx", que tem o menu dele
    const de = (n) => js(`var p=mov(${n}),r=p[4].getValue();return {p:[p[0].getValue()[0],p[0].getValue()[1]],e:p[1].getValue(),r:r};`);
    const arq = ['pai.png', 'filho.png', 'pai.png'];
    // A conta daqui não usa a do mod: âncora no centro, giro só de 90 em 90 graus.
    const caixa = async (n) => { const c = await de(n); let [w, h] = TAM[arq[n]].map((k) => k * c.e / 100); if (Math.abs(c.r) % 180 === 90) [w, h] = [h, w]; const cx = c.p[0] * W, cy = c.p[1] * H; return { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2, cx, cy }; };
    const todas = () => Promise.all([0, 1, 2].map(caixa)), comeca = () => js(`var a=[[.2,.3,60],[.45,.62,30],[.8,.5,40]],i,p;for(i=0;i<3;i++){p=mov(i);p[1].setValue(a[i][2],true);p[0].setValue([a[i][0],a[i][1]],true);}return 1;`);
    await comeca(); await escolhe(0);
    // Pelo número do comando (mod.cpp), que não muda com o idioma nem com o mod Menus ligado, que desenha os textos.
    const [TELA, ESQ, DIR, TOPO, BASE, EX, EY] = [0, 2, 4, 6, 8, 10, 11].map((n) => '#' + (0xE7A0 + n));
    const todosIds = (a) => a.flatMap((k) => (k.d.length ? todosIds(k.d) : [k.id])), ids = await ate(() => { const r = todosIds(clipe('arvore', '-x', x, '-y', y).arvore).filter((n) => n >= 0xE7A0 && n <= 0xE7AB); return r.length && r; }, 6000);
    if (!confere('o submenu está no botão direito do clipe, com as nove opções', !!ids && ids.length === 9, ids || 'não está')) return;
    const faz = async (qualItem) => { const h = await hist(); const r = await pelaMao(x, y, qualItem); if (!r.escolheu) return `não escolheu: ${r.faltou || ''}`; await ate(async () => (await hist()) > h, 5000); await dormir(250); return (await hist()) - h; };
    const caso = async (texto, sel, op, certo) => { await comeca(); await escolhe(...sel); await dormir(200); const a = await todas(), n = await faz(op), b = await todas(); confere(texto, n >= 1 && certo(b, a), `histórico +${n}; ` + b.map((c) => `${c.x0.toFixed(1)},${c.y0.toFixed(1)}`).join('  '));
      if (!(n >= 1)) return;
      await js('qe.project.undo();return 1;'); await dormir(400); const c = await todas(); confere('       um Ctrl+Z só volta tudo', c.every((k, i) => perto(k.cx, a[i].cx, .05) && perto(k.cy, a[i].cy, .05))); };
    const igual = (b, a, n) => perto(b[n].cx, a[n].cx, .05) && perto(b[n].cy, a[n].cy, .05);
    await caso('um clipe: Esquerda encosta na tela', [0], ESQ, (b, a) => perto(b[0].x0, 0) && perto(b[0].cy, a[0].cy) && igual(b, a, 1) && igual(b, a, 2));
    await caso('um clipe: Centralizar na tela', [0], TELA, (b) => perto(b[0].cx, 960) && perto(b[0].cy, 540));
    await caso('três: Topo encosta no mais alto', [0, 1, 2], TOPO, (b, a) => { const t = Math.min(...a.map((k) => k.y0)); return b.every((k, i) => perto(k.y0, t) && perto(k.cx, a[i].cx)); });
    await caso('três: Direita encosta no da ponta', [0, 1, 2], DIR, (b, a) => { const t = Math.max(...a.map((k) => k.x1)); return b.every((k) => perto(k.x1, t)); });
    await caso('três: Distribuir na horizontal deixa o mesmo espaço', [0, 1, 2], EX, (b, a) => perto(b[1].x0 - b[0].x1, b[2].x0 - b[1].x1) && igual(b, a, 0) && igual(b, a, 2) && !perto(b[1].cx, a[1].cx, 5));
    await caso('três: Distribuir na vertical', [0, 1, 2], EY, (b) => { const o = [...b].sort((p, q) => p.cy - q.cy); return perto(o[1].y0 - o[0].y1, o[2].y0 - o[1].y1); });
    await js('mov(0)[4].setValue(90,true);return 1;');
    await caso('girado 90 graus: Base usa o tamanho girado', [0], BASE, (b) => perto(b[0].y1, 1080));
    await js('mov(0)[4].setValue(0,true);return 1;');
    // Com keyframes e curva: o caminho inteiro anda o mesmo tanto.
    await comeca(); await js(`var p=mov(0)[0],a=s.videoTracks[0].clips[0].inPoint.seconds;p.setTimeVarying(true);p.addKey(tk(a));p.setValueAtKey(tk(a),[.3,.3],true);p.addKey(tk(a+2));p.setValueAtKey(tk(a+2),[.6,.7],true);p.setInterpolationTypeAtKey(tk(a),5,true);p.setInterpolationTypeAtKey(tk(a+2),5,true);s.setPlayerPosition("0");return 1;`);
    const curva = () => js(`var p=mov(0)[0],a=s.videoTracks[0].clips[0].inPoint.seconds,r=[],i,v;for(i=0;i<=10;i++){v=p.getValueAtTime(tk(a+i/5));r.push([v[0]*1920,v[1]*1080]);}return {n:p.getKeys().length,r:r};`);
    await escolhe(0); await dormir(200); const c0 = await curva(), n = await faz(ESQ), c1 = await curva(), dx = c1.r[0][0] - c0.r[0][0];
    confere('com keyframes: encosta no quadro da agulha e o caminho anda junto', n >= 1 && c0.n === c1.n && perto(c1.r[0][0], 180) && c1.r.every((k, i) => perto(k[0] - c0.r[i][0], dx, .7) && perto(k[1], c0.r[i][1], .7)), `andou ${dx.toFixed(1)} px, ${c1.n} keyframes, maior desvio ${Math.max(...c1.r.map((k, i) => Math.abs(k[0] - c0.r[i][0] - dx))).toFixed(2)}`);
    await js('qe.project.undo();return 1;'); await dormir(400); confere('       um Ctrl+Z só volta tudo', JSON.stringify(await curva()) === JSON.stringify(c0));
    await comeca().catch(() => {}); await escolhe(0, 1); await dormir(200); const h = await hist(), a = await todas().catch(() => null); await pelaMao(x, y, EX); await dormir(1500);
    confere('distribuir com dois: não muda nada', (await hist()) === h && JSON.stringify(await todas()) === JSON.stringify(a));
  },

  async 'raio-x'() {
    // A mesma imagem três vezes: só muda quantos efeitos pesados cada uma tem. O efeito é animado, porque o Premiere guarda o quadro que
    // não muda, e aí nada pesa. E é o Lens Flare: do 2020 ao 2027 ele roda no processador; no 2026, Mosaic e Turbulent Displace já
    // rodam na placa de vídeo, e dez deles custam zero. Até o 24.0 a imagem é gravada depois que a chamada volta.
    const v = await cena([[0, 'fundo.png', 0, 5], [0, 'fundo.png', 5, 10], [0, 'fundo.png', 10, 15]]), y = v.faixas.at(-1), QUANTOS = { leve: 0, medio: 3, pesado: 10 };
    const nomes = await js(`var q=qe.project.getActiveSequence().getVideoTrackAt(0),N=${JSON.stringify(Object.entries(QUANTOS))},n=0,i,k,e,c,j,r=[];for(i=0;i<q.numItems;i++){k=q.getItemAt(i);if(String(k.type)==="Empty")continue;for(e=0;e<N[n][1];e++)k.addVideoEffect(qe.project.getVideoEffectByName("AE.ADBE Lens Flare",true));n++;}
for(i=0;i<3;i++){c=s.videoTracks[0].clips[i];c.name=N[i][0];r.push(c.name+" "+(c.components.numItems-2));for(e=0;e<c.components.numItems;e++)if(String(c.components[e].matchName)==="AE.ADBE Lens Flare"){k=c.components[e].properties[1];k.setTimeVarying(true);for(j=0;j<2;j++){k.addKey(tk(c.inPoint.seconds+j*4.9));k.setValueAtKey(tk(c.inPoint.seconds+j*4.9),10+70*j,false);}}}s.setPlayerPosition("0");return r;`);
    confere('a cena tem um clipe leve, um médio e um pesado', nomes.join() === 'leve 0,medio 3,pesado 10', nomes.join(', '));
    // A cronometragem daqui, sem usar o mod: o meio de cada clipe, cinco vezes em quadros diferentes.
    const meu = await js(`var q=qe.project.getActiveSequence(),r=[],i,j,t,l,f,p=${esc((sai + '/tempo').replaceAll('/', '\\'))},fps=Math.round(254016000000/Number(s.timebase));function d(n){return(n<10?"0":"")+n;}for(i=0;i<3;i++){l=[];for(j=0;j<6;j++){t=new Date().getTime();f=new File(p+".jpg");if(f.exists)f.remove();q.exportFrameJPEG("00:00:"+d(i*5+4)+":"+d(j*3),p);for(var g=0;g<800&&!(f.exists&&f.length>0);g++)$.sleep(2);l.push(new Date().getTime()-t);}l.shift();l.sort(function(a,b){return a-b;});r.push(l[2]);}return r;`);
    const h = await hist(), nome = '#' + 0xE790;
    const arq = path.join(D, `raiox-${v.pid}.txt`), ler = () => { try { return fs.readFileSync(arq, 'utf8'); } catch { return ''; } };
    const mede = async () => { const t = Date.now(); await pelaMao(330, y, nome); const r = await ate(() => /^(pronto|erro)\|/.test(ler()) && ler(), 60000); return { r: r || ler(), s: (Date.now() - t) / 1000 }; };
    const a = await mede(), ls = a.r.split('\n').filter(Boolean).map((k) => k.split('|')), cs = ls.filter((k) => k[0] === 'c');
    confere('mediu até o fim', ls[0] && ls[0][0] === 'pronto', `${a.s.toFixed(1)} s: ${a.r.trim().replace(/\n/g, ' // ')}`);
    confere('o mais pesado é o clipe dos efeitos', cs[0] && cs[0][5] === 'pesado', cs.map((k) => `${k[5]} ${k[2]} ms`).join(', '));
    const de = (n) => Number((cs.find((k) => k[5] === n) || [])[2] || 0), razao = (meu[2] - meu[0]) / Math.max(1, meu[1] - meu[0]);
    confere('o tempo acompanha o peso real', de('pesado') > de('medio') && de('medio') >= de('leve') && Math.abs((de('pesado') - de('leve')) / (meu[2] - meu[0]) - 1) < .4, `à parte: ${meu.join(', ')} ms (o pesado custa ${razao.toFixed(1)} vezes o médio)`);
    const outra = await mede(), cs2 = outra.r.split('\n').map((k) => k.split('|')).filter((k) => k[0] === 'c'); confere('medir de novo dá a mesma resposta', cs2.length === cs.length && cs2[0][5] === cs[0][5] && Math.abs(cs2[0][2] / cs[0][2] - 1) < .5, cs2.map((k) => `${k[5]} ${k[2]} ms`).join(', '));
    confere('aponta os efeitos dele', ls.some((k) => k[0] === 'e' && /Lens|lente|Flare/i.test(k[3])), ls.filter((k) => k[0] === 'e').map((k) => `${k[3]} ${k[1]}%`).join(', '));
    confere('só leu: nada mudou no projeto', (await hist()) === h && (await agulha()) === 0, `${h} → ${await hist()}`);
    await dormir(300); const j = clipe('solta', '-escolhe', 'ThRaioX-', '-foto', `${sai}/raiox.png`); confere('a janela está aberta', j.ha, j.janela);
    clipe('solta', '-escolhe', 'ThRaioX-', '-x', 100, '-y', 40 + 26 + 20);
    const foi = await ate(async () => { const g = await agulha(); return g >= 10 && g < 15 && g; }, 5000); confere('clicar leva a agulha ao clipe e o escolhe', !!foi && await js('return s.videoTracks[0].clips[2].isSelected();'), `${await agulha()} s`);
    // Efeito desligado: até o 27.0.1 nem o QE nem a API de script dizem. Medido em 30/12/2026; o Raio-X o lista como ligado.
    console.log('--     efeito desligado: o Premiere não conta a um script, não provado');
    clipe('solta', '-escolhe', 'ThRaioX-', '-x', 385, '-y', 15); confere('o X fecha a janela', !!(await ate(() => !clipe('solta', '-escolhe', 'ThRaioX-').ha, 3000)) && !fs.existsSync(arq));
  },

  async selos() {
    const v = await cena([[0, 'pai.png', 1, 12], [1, 'filho.png', 3, 12], [2, 'filho.png', 5, 12], [2, 'fundo.png', 13, 20]]), arq = path.join(D, `selos-${v.pid}.txt`), ler = () => { try { return fs.readFileSync(arq, 'utf8').replace(/^\d+ /, ''); } catch { return ''; } };
    await dormir(1500); confere('sem Parent, nenhum selo', !clipe('ver').selos.length, clipe('ver').selos);
    const ids = await js('return [s.videoTracks[0].clips[0].nodeId,s.videoTracks[1].clips[0].nodeId,s.videoTracks[2].clips[0].nodeId,s.sequenceID].join();').then((t) => t.split(','));
    const m = motor({ real: true }); await m.X.ligar(ids[3], [ids[1], ids[2]], ids[0]);
    const dito = await ate(() => /(^|\n)0 \d+ \d+ p/.test(ler()) && ler(), 12000), fps = Number((dito || '').split(' ')[0]);
    confere('o script conta os três selos', !!dito && dito.trim().split('\n').length === 4 && [`0 ${fps} `, `1 ${3 * fps} `, `2 ${5 * fps} `].every((k) => dito.includes('\n' + k)), (dito || ler()).trim().replace(/\n/g, ' // '));
    const um = await ate(() => { const r = clipe('ver', '-foto', `${sai}/selos.png`); return r.selos.length && r; }, 8000);
    if (!confere('os selos aparecem', !!um)) return;
    // Onde o tempo está na tela: dois cliques na régua, que é do Premiere. O selo fica na ponta direita do clipe, ou do que se vê dele.
    const onde = async () => { const xa = Math.round(v.w * .45), xb = Math.round(v.w * .8), a = await clica(xa), p = (await clica(xb) - a) / (xb - xa); return (t) => xa + (t - a) / p; };
    let fins = [12, 12, 12], comecos = [1, 3, 5];
    const bate = async (nome, foto) => { const x = await onde(); await dormir(1500); clipe('solta', '-escolhe', 'ThSelos-', '-foto', `${sai}/${foto}-vidro.png`); const r = clipe('ver', '-foto', `${sai}/${foto}.png`), z = r.selos[0], borda = v.w - 32, f = r.faixas.slice(-3), vistos = [0, 1, 2].filter((k) => x(comecos[k]) < borda - 30), dir = Math.max(...vistos.map((k) => Math.min(borda, x(fins[k])))) - 4, topo = f[2 - Math.max(...vistos)], base = f[2 - Math.min(...vistos)];
      return confere(nome, !!z && Math.abs(z[0] + z[2] - dir) < 12 && Math.abs(z[1] - (topo - 10)) < 8 && Math.abs(z[1] + z[3] - (base + 10)) < 8, `selos ${JSON.stringify(z)}, ${vistos.length} à vista, ponta em ${dir.toFixed(0)}, faixas ${f.join()}`); };
    await bate('estão na ponta dos clipes e na altura das faixas', 'selos-lugar');
    // Afasta pela barra de baixo, que é do Premiere: aparecem os três.
    const barra = `${sai}/barra.png`, h = clipe('ver', '-foto', barra).h - 18, [a, b] = execFileSync('python', ['-I', '-c', `import sys
from PIL import Image
im=Image.open(sys.argv[1]).convert('L');y=im.height-18;g=[]
for x in range(4,im.width-20):
  if im.getpixel((x,y-5))>140 or im.getpixel((x,y))>140: g[-1].append(x) if g and x-g[-1][-1]<6 else g.append([x])
print((g[0][0]+g[0][-1])//2,(g[-1][0]+g[-1][-1])//2)`, barra], { encoding: 'utf8' }).trim().split(' ').map(Number), ate2 = Math.round(a + (b - a) * 4.5);
    passos([0x200, b, h, 0], [0x200, b, h, 0], [0x201, b, h, 1], ...[1, 2, 3, 4, 5, 6, 7, 8, 8].map((k) => [0x200, Math.round(b + (ate2 - b) * k / 8), h, 1]), [0x202, ate2, h, 0]); await dormir(1500);
    await bate('depois do zoom, os três no lugar certo', 'selos-zoom');
    await js('s.videoTracks[1].clips[0].move(tk(1));return 1;'); comecos[1] = 4; fins[1] = 13; confere('mudou um clipe de lugar: o script percebe', !!(await ate(() => ler().includes(`\n1 ${4 * fps} `), 8000)));
    await bate('       e o selo vai junto', 'selos-moveu');
    await js(`app.project.openSequence(${esc(antes)});return 1;`); confere('outra sequência: os selos são os dela, se tiver', !!(await ate(() => !ler().includes('pai.png'), 6000)) && !!(await ate(() => { try { return !!clipe('ver').selos.length === / [fpx] /.test(ler()); } catch { return false; } }, 6000)));
    await js('app.project.openSequence(s.sequenceID);return 1;'); confere('voltou: aparecem de novo', !!(await ate(() => { try { return clipe('ver').selos.length; } catch { return false; } }, 10000)));
    const soltou = await m.X.soltar(ids[3], [ids[1], ids[2]]).then(() => 1, (e) => e.message); confere('soltou o Parent: somem', !!(await ate(() => { try { return !clipe('ver').selos.length; } catch { return false; } }, 8000)), soltou === 1 ? '' : soltou);
  },

  async menus() {
    const v = await cena([[0, 'pai.png', 0, 30], [1, 'filho.png', 0, 30]]), y = v.faixas.at(-1), x = 330, chato = (a, p = '') => a.flatMap((k, i) => [`${p}${i} ${k.t} ${k.id} ${k.a ? 'apagado' : ''}`, ...chato(k.d, p + i + '>')]), folhas = (a) => a.flatMap((k) => (k.d.length ? folhas(k.d) : k.id > 0 ? [k.id] : []));
    await liga('0'); await escolhe(0); await dormir(400); const sem = clipe('arvore', '-x', x, '-y', y).arvore, sem2 = clipe('arvore', '-x', x, '-y', y).arvore, nomes = new Map(), apagado = new Map(); (function f(a, pai) { for (const k of a) { const ap = pai || k.a; if (k.d.length) f(k.d, ap); else if (k.id > 0) { nomes.set(k.id, k.t); apagado.set(k.id, ap && apagado.get(k.id) !== false); } } })(sem, false);
    confere('sem o mod, o menu é igual a cada abertura', chato(sem).join() === chato(sem2).join());
    if (!confere('ligou', (await liga('1')) === 'ligado', await estado())) return;
    await dormir(500); const com = clipe('arvore', '-x', x, '-y', y, '-fotomenu', `${sai}/menu.png`), a = folhas(sem), b = new Set(folhas(com.arvore)), falta = a.filter((k) => !b.has(k));
    confere('abre e fecha', com.fechou, `${sem.length} itens viraram ${com.arvore.length} na primeira tela`);
    const perdidos = [...new Set(falta)].filter((k) => !apagado.get(k)); confere('só somem os comandos apagados', !perdidos.length, `${new Set(a).size} comandos antes, ${b.size} agora; ${new Set(falta).size} apagados saíram; perdidos: ${perdidos.map((k) => nomes.get(k) + ' ' + k).join(', ') || 'nenhum'}`);
    const caminho = (arv, id) => { for (let i = 0; i < arv.length; i++) { if (arv[i].id === id && !arv[i].d.length) return ['@' + i]; const c = caminho(arv[i].d, id); if (c) return ['@' + i, ...c]; } return null; };
    // Um comando do próprio Premiere, que se confere por script: desligar o clipe.
    // O 2020 não conta isso ao script: lá o comando é o Limpar, e quem traz o clipe de volta é o Ctrl+Z.
    const enable = [...nomes].find(([, t]) => (V14 ? /^(Clear|Limpar|Borrar)$/ : /^(Enable|Ativar|Habilitar)$/).test(t)), sel = () => js(V14 ? 'return s.videoTracks[0].clips.numItems===0;' : 'return s.videoTracks[0].clips[0].disabled;');
    if (confere('achei o Enable', !!enable)) { const c = caminho(com.arvore, enable[0]); clipe('menu', '-x', x, '-y', y, '-escolhe', c.join('>')); confere('escolher um comando do Premiere funciona', !!(await ate(sel, 4000)), c.join('>')); if (V14) await js('qe.project.undo();return 1;'); else clipe('menu', '-x', x, '-y', y, '-escolhe', c.join('>')); confere('       e de novo, volta', !!(await ate(async () => !(await sel()), 4000))); }
    // Um item de outro mod.
    const dup = [...nomes].find(([, t]) => /Null|Weight X-Ray|Raio-X|Miniatur|Thumbnail|Colorir por tipo|Color by Type/i.test(t)); confere('os itens dos outros mods continuam lá', !!dup && b.has(dup[0]), dup ? dup[1] : 'nenhum achado sem o mod');
    await liga('0'); await dormir(400); const fim = clipe('arvore', '-x', x, '-y', y).arvore; const q0 = chato(sem), q1 = chato(fim); confere('desligou: o menu é o de antes, igual', q0.join() === q1.join(), [...q0.filter((k) => !q1.includes(k)).slice(0, 6).map((k) => '-' + k), ...q1.filter((k) => !q0.includes(k)).slice(0, 6).map((k) => '+' + k)].join(' | '));
    await liga('1'); for (let i = 0; i < 6; i++) clipe('arvore', '-x', x, '-y', y); confere('abrir e fechar seis vezes seguidas', !!(await P.js('return 1;')));
  },
};
void execFileSync; void W; void H;
try {
  if (confere('o mod liga', (await liga('1')) === 'ligado', await estado())) await PROVAS[qual]();
} catch (e) { confere('parou', false, e.message); }
try {
  await P.js(`var q=app.project.sequences,i;app.project.openSequence(${esc(antes)});for(i=q.numSequences-1;i>=0;i--)if(String(q[i].name)===${esc(M)})app.project.deleteSequence(q[i]);return 1;`);
  confere('limpeza: nada ficou no projeto', await js('return !s;'));
} catch (e) { confere('limpeza', false, e.message); }
await liga(era === '1' ? '1' : '0').catch(() => {});
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
