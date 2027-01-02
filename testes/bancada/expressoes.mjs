// As expressões no Effect Controls do Premiere de verdade: node expressoes.mjs <pasta para as fotos>
// Precisa do mod ligado. Monta uma sequência só dela, com efeitos de vários tipos, e apaga tudo no fim.
import { spawn, spawnSync } from 'node:child_process';
import { abrir, noTeste, dormir, fs, path, raiz } from './ponte.mjs';
const sai = path.resolve(process.argv[2]), P = abrir(), t0 = Date.now(), M = 'Expressoes ' + String(Date.now()).slice(-6);
fs.mkdirSync(sai, { recursive: true });
let ruins = 0;
const confere = (nome, ok, mais = '') => { if (!ok) ruins++; console.log(ok ? 'ok    ' : 'FALHOU', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + ' s', nome, typeof mais === 'string' ? mais : JSON.stringify(mais)); return ok; };
const ps = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', 'expressoes.ps1'), '-acao', ...a.map(String)], { encoding: 'utf8', windowsHide: true }); let r; try { r = JSON.parse(s.stdout); } catch { throw new Error('expressoes.ps1 mudo: ' + s.stdout + s.stderr); } if (r.erro) throw Object.assign(new Error(r.erro), { outro: r.outro, sumiu: r.sumiu }); return r; };
// O gráfico do Curvas fica por cima da faixa dos keyframes, e aberto ou fechado é como a pessoa deixou: a prova que lê a faixa o fecha, e no fim ele volta.
const painel = (acao) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(raiz, 'testes', 'bancada', 'painel.ps1'), '-acao', acao], { encoding: 'utf8', windowsHide: true }); let r; try { r = JSON.parse(s.stdout); } catch { throw new Error('painel.ps1 mudo: ' + s.stdout + s.stderr); } if (r.erro) throw new Error(r.erro); return r; };
let reabrir = false;
const ate = async (f, ms = 8000) => { let v; for (const t = Date.now(); Date.now() - t < ms;) { v = await f(); if (v) return v; await dormir(200); } return v; };
const antes = await noTeste(P).then(() => P.js('return String(app.project.activeSequence.sequenceID);'), (e) => { console.log('FALHOU ' + e.message); P.fechar(); process.exit(1); });
const ES = `var s=app.project.activeSequence;if(String(s.name)!==${JSON.stringify(M)})throw new Error("outra sequencia na frente");var c=s.videoTracks[0].clips[0];function tk(x){var z=new Time();z.seconds=x;return z;}
function prop(m,vez,n){for(var i=c.components.numItems-1;i>=0;i--)if(String(c.components[i].matchName)===m){if(vez===0)return c.components[i].properties[n];vez=vez-1;}return null;}
`;
const js = (t) => P.js(ES + t);
// No 2020 e no 24.0 o desfoque é o antigo (três propriedades, todas com cronômetro). Até o 25, a fileira das máscaras é a primeira linha de cada efeito.
const V14 = parseInt(P.versao, 10) < 25 ? 1 : 0, MASC = parseInt(P.versao, 10) < 26 ? 1 : 0;
// [matchName, qual dos iguais na ordem do painel, propriedade], e a linha dela no painel.
const POS = ['AE.ADBE Motion', 0, 0], ROT = ['AE.ADBE Motion', 0, 4], ESC = ['AE.ADBE Motion', 0, 1], OPA = ['AE.ADBE Opacity', 0, 0];
const onde = (p) => `prop(${JSON.stringify(p[0])},${p[1]},${p[2]})`;
const ler = (p) => js(`var p=${onde(p)},v=p.isTimeVarying(),k=v?p.getKeys()||[]:[],r=[],i,a=c.inPoint.seconds,d=c.end.seconds-c.start.seconds;for(i=0;i<d*10;i++)r.push(v?p.getValueAtTime(tk(a+i/10)):p.getValue());return {n:k.length,v:r,viva:v};`);
const linha = (efeito, vez, indice) => { const r = ps('linhas'); let n = -1, ult = ''; return r.linhas.findIndex((l) => { const e = l.efeito + l.vez; n = e === ult ? n + 1 : 0; ult = e; return l.efeito === efeito && l.vez === vez && n === indice; }); };
// Clicar em outro programa fecha o campo, como deve. Quem está usando o computador faz isso no meio da prova: aí vale tentar de novo.
const insiste = (...a) => { for (let k = 0; ; k++) try { return ps(...a); } catch (e) { if (!(e.outro || e.sumiu) || k > 3) throw e; console.log(e.sumiu ? '       de novo: o sinal sumiu antes do clique, porque o mouse da pessoa está em outro lugar' : '       de novo: a pessoa está em outro programa'); } };
const por = (i, texto) => insiste('por', '-i', i, '-texto', texto), tirar = (i) => insiste('sai', '-i', i);

// A DLL do mod lê a resposta do agente várias vezes por segundo, e o Windows recusa trocar um arquivo que alguém está lendo: a expressão entrava e o
// campo dizia erro. Aqui alguém lê sem parar, do começo ao fim: uma resposta perdida em qualquer passo reprova. Só pela
// bancada, que diz o número do processo do Premiere.
const respostas = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', `expressoes-${P.pid}.txt`);
const insistente = P.pid && spawn(process.execPath, ['-e', `const fs=require('fs'),z=new Int32Array(new SharedArrayBuffer(4));let n=0,t=Date.now();for(;;){try{fs.readFileSync(process.argv[1]);n++;}catch(e){}Atomics.wait(z,0,0,1);if(Date.now()-t>1000){t=Date.now();try{process.kill(Number(process.argv[2]),0);}catch(e){process.exit();}fs.writeSync(1,n+' ');}}`, respostas, String(process.pid)], { windowsHide: true });
let lidas = 0; if (insistente) insistente.stdout.on('data', (d) => { lidas = Number(String(d).trim().split(' ').pop()) || lidas; });

try {
  const nomes = await P.js(`app.enableQE();var b=app.project.rootItem.children,i,it=null,e,r=[],n=["AE.ADBE Gaussian Blur 2","AE.ADBE Tint","AE.ADBE Drop Shadow","AE.ADBE Gaussian Blur 2"];for(i=0;i<b.numItems;i++)if(String(b[i].name)==="pai.png")it=b[i];if(!it)throw new Error("falta pai.png no projeto: rode cena.mjs");
var s=app.project.createNewSequenceFromClips(${JSON.stringify(M)},[it],app.project.rootItem);app.project.openSequence(s.sequenceID);s=app.project.activeSequence;var z=new Time();z.seconds=6;s.videoTracks[0].clips[0].end=z;
for(i=0;i<n.length;i++){e=qe.project.getVideoEffectByName(n[i],true);if(e)qe.project.getActiveSequence().getVideoTrackAt(0).getItemAt(0).addVideoEffect(e);}
var c=s.videoTracks[0].clips[0];c.setSelected(true,true);for(i=0;i<c.components.numItems;i++)r.push([String(c.components[i].displayName),String(c.components[i].matchName)]);return {l:r,W:Number(s.frameSizeHorizontal),H:Number(s.frameSizeVertical)};`);
  const MOV = nomes.l.find((n) => n[1] === 'AE.ADBE Motion')[0], BLUR = nomes.l[2], SOMBRA = nomes.l[3], TINT = nomes.l[4];
  // O desfoque do 27 é outro, com mais propriedades. Até o 26 é o antigo, de três, e a borda dele tem cronômetro: quem não tem é o modo de mesclagem.
  const ANT = await js(`return prop(${JSON.stringify(BLUR[1])},0,3)?0:1;`).catch(() => 1);
  confere('montou', nomes.l.length === 6, nomes.l.map((n) => n[0]).join(', '));
  ps('painel');
  await ate(() => { try { return linha(BLUR[0], 1, ANT ? MASC : 3) >= 0; } catch { return false; } }, 12000);
  // Fechado, o Movimento tem as linhas mas não as mostra. Aberto ou fechado é como a pessoa deixou da última vez.
  if (!ps('linhas').linhas[linha(MOV, 0, 0)].alt) { ps('abre'); await dormir(600); }
  if (V14 && !ps('linhas').linhas[linha(nomes.l[0][0], 0, 2)].alt) { ps('abre', '-i', linha(MOV, 0, 6)); await dormir(600); }
  const L = { pos: linha(MOV, 0, 0), esc: linha(MOV, 0, 1), rot: linha(MOV, 0, 4), blur: linha(BLUR[0], 0, ANT ? MASC : 3), liga: linha(SOMBRA[0], 0, 5 + MASC), sem: ANT ? linha(nomes.l[0][0], 0, 1 + MASC) : linha(BLUR[0], 0, 5), cor: linha(TINT[0], 0, 1 + MASC) };
  if (!confere('as linhas estão no painel', Object.values(L).every((i) => i >= 0), L)) { console.log(ps('linhas').linhas.map((l, i) => i + ' ' + l.efeito + l.vez + '|' + l.nome + '|alt ' + l.alt + ' y ' + l.y).join('\n')); ps('linhas', '-foto', path.join(sai, 'painel.png')); } if (ruins) throw new Error('sem as linhas não dá para provar o resto');

  // ---- Alt + clique, como a pessoa faz
  const a = ps('alt', '-i', L.pos);
  confere('Alt + clique no cronômetro abre o campo', a.abriu && a.texto === 'value', a.texto || '');
  confere('o Premiere não ligou o cronômetro com esse clique', !(await ler(POS)).viva);
  const parada = JSON.stringify(await ler(POS)), e1 = ps('escrever', '-texto', 'wigle(3, 20)', '-fotocampo', path.join(sai, 'campo.png'));
  confere('escrita errada: diz o que é, e o campo fica', !e1.fechou && /wigle/.test(e1.recado), e1.recado || '');
  const e2 = ps('escrever', '-texto', 'wiggle(3, 20)'), w = await ler(POS), px = Math.max(...w.v.flatMap((v) => [Math.abs(v[0] - .5) * nomes.W, Math.abs(v[1] - .5) * nomes.H]));
  confere('wiggle na posição: em pixels, dentro do limite', e2.fechou && px > 8 && px <= 20.6, `até ${px.toFixed(1)} px, ${w.n} keyframes em 6 s, ${e2.ms} ms`);
  confere('o sinal aparece na linha', await ate(() => ps('linhas').linhas[L.pos].sinal));
  ps('linhas', '-foto', path.join(sai, 'painel.png'));

  // ---- Esticar refaz sozinho; reabrir mostra o texto; tirar devolve
  await js('c.end=tk(9);c.setSelected(false,true);c.setSelected(true,true);return 1;');
  const mais = await ate(async () => { const r = await ler(POS); const f = r.v.slice(65).map((v) => v[0]); return new Set(f).size > 10 && r; });
  confere('esticou o clipe: a expressão vai até o fim, sem mudar o que já havia', !!mais && w.v.every((v, i) => Math.abs(v[0] - mais.v[i][0]) * nomes.W < 1.1), mais ? `${mais.n} keyframes em 9 s` : 'não mudou em 8 s');
  await js('c.end=tk(6);c.setSelected(false,true);c.setSelected(true,true);return 1;'); await dormir(2500);
  confere('reabrir mostra a expressão', ps('sinal', '-i', L.pos).texto === 'wiggle(3, 20)'); ps('tirar');
  confere('tirar volta como era', JSON.stringify(await ler(POS)) === parada);

  // ---- Efeitos: número, liga/desliga e cor; e o outro de mesmo nome não muda
  const B0 = [BLUR[1], 0, ANT ? 0 : 3], B1 = [BLUR[1], 1, ANT ? 0 : 3], b1 = JSON.stringify(await ler(B1)), b0 = (await ler(B0)).v[0];  // o valor de fábrica muda com a versão: 0, 20 ou 25
  por(L.blur, 'time * 10'); let r = await ler(B0);
  confere('efeito: Amount do primeiro desfoque', Math.abs(r.v[30] - 30) < .5 && JSON.stringify(await ler(B1)) === b1, `aos 3 s vale ${r.v[30]}, ${r.n} keyframes`);
  confere('       o sinal aparece na linha dele, e só nela', !!(await ate(() => { const l = ps('linhas').linhas; return l[L.blur].sinal && l.filter((x) => x.sinal).length === 1; }, 4000)));
  tirar(L.blur); confere('       e volta', (r = await ler(B0)).v[0] === b0 && !r.viva, { v: r.v[0], viva: r.viva, n: r.n });
  por(L.liga, 'time % 2 < 1'); r = await ler([SOMBRA[1], 0, 5]);
  confere('liga/desliga: muda na hora certa', [5, 15, 25, 35].map((i) => String(r.v[i])).join() === 'true,false,true,false', `${r.n} keyframes`);
  tirar(L.liga);
  // O recado sai no idioma do Premiere.
  const pt = 'O Premiere não deixa animar esta propriedade: ela não tem cronômetro', semCrono = [pt, ...Object.values(JSON.parse(fs.readFileSync(path.join(raiz, 'mods', 'premiere-expressoes', 'idiomas.json'), 'utf8'))).map((l) => l[pt]).filter(Boolean)];
  const nao = por(L.sem, 'time % 2 < 1'); confere('sem cronômetro: explica, e nada fica', !nao.fechou && (semCrono.includes(nao.recado) || (V14 && nao.recado)) && (!ANT || !(await ler([nomes.l[0][1], 0, 1])).viva), nao.recado || ''); ps('fechar');
  const cor = `var p=prop(${JSON.stringify(TINT[1])},0,1);`, cru = () => js(cor + 'var k=p.isTimeVarying()?p.getKeys()||[]:[],r=[],i;for(i=0;i<k.length;i++)r.push([k[i].seconds-c.inPoint.seconds,$.thresholdMods.curvas.ler(p,k[i]).cru]);return {k:r,v:String(p.getColorValue())};');
  const c0 = await cru(); const pc = por(L.cor, '[1, time / 6, 0]'), c1 = await cru(), u = c1.k.at(-1);
  confere('cor: de vermelho a amarelo', c1.k.length >= 2 && c1.k[0][1].slice(4, 8) === 'ffff' && c1.k[0][1].slice(8, 12) === '0000' && Math.abs(parseInt(u[1].slice(8, 12), 16) / 65535 - u[0] / 6) < .01, pc.recado || c1.k.map((k) => k[1]).join(' '));
  tirar(L.cor); confere('       e volta', JSON.stringify(await cru()) === JSON.stringify(c0), await cru());

  // ---- Por cima de uma animação com ease
  await js(`var p=${onde(ROT)},a=c.inPoint.seconds;p.setTimeVarying(true);p.addKey(tk(a));p.setValueAtKey(tk(a),0,true);p.addKey(tk(a+1));p.setValueAtKey(tk(a+1),90,true);p.setInterpolationTypeAtKey(tk(a),5,true);p.setInterpolationTypeAtKey(tk(a+1),5,true);var k=p.getKeys(),i;for(i=k.length-1;i>=0;i--)if(k[i].seconds>a+1.01)p.removeKey(k[i],true);return 1;`);
  const giro = await ler(ROT), igual = (x) => x.n === giro.n && x.v.every((n, i) => Math.abs(n - giro.v[i]) < .01);
  const volta = { 'loopOut("cycle")': (i) => i % 10, 'loopOut("pingpong")': (i) => { const f = i % 20; return f > 10 ? 20 - f : f; } };
  for (const [texto, f] of Object.entries(volta)) {
    por(L.rot, texto); r = await ler(ROT);
    const erro = Math.max(...r.v.slice(11, 58).map((n, i) => ((i + 11) % 10 ? Math.abs(n - giro.v[f(i + 11)]) : 0)));
    confere(texto, r.n > 4 && erro < 1.5, `maior diferença ${erro.toFixed(2)} graus, ${r.n} keyframes`); tirar(L.rot); confere('       o ease da pessoa volta igual', igual(await ler(ROT)));
  }
  // ---- Os da pessoa com o desenho normal, os da expressão apagados; e mexer num dela refaz a conta
  por(L.rot, 'value + 5 * Math.sin(time * 9)'); const doKf = (s) => js(`var p=${onde(ROT)};return p.getValueAtTime(tk(c.inPoint.seconds+${s}));`);
  // Escolher o clipe de novo leva o painel ao topo: a medida é feita já ali, senão a linha sairia do lugar no meio dela.
  await js('c.setSelected(false,true);return 1;'); await dormir(400); await js('c.setSelected(true,true);return 1;');
  await dormir(1200);
  if (painel('ver').grafico) { reabrir = true; const g = painel('grafico'); confere('o gráfico do Curvas sai da frente da faixa', !g.grafico); await dormir(600); }
  const ft = path.join(sai, 'apagados.png'), v = ps('linhas', '-foto', ft), kf = (t) => Math.floor(v.area[0] + t / 6 * (v.area[1] - v.area[0]));
  const luz = JSON.parse(spawnSync('python', ['-I', '-c', 'import sys,json\nfrom PIL import Image\na=Image.open(sys.argv[1]).convert("L");y=int(sys.argv[2])\nprint(json.dumps([max(a.getpixel((int(x)+d,y+k)) for d in (-1,0,1) for k in (-2,0,2)) for x in sys.argv[3:]]))', ft, v.linhas[L.rot].y + 10, kf(1), ...[2.2, 3.1, 4.3, 5.2].map(kf)].map(String), { encoding: 'utf8' }).stdout);
  confere('o keyframe da pessoa aparece normal, e os da expressão apagados', luz[0] > 150 && Math.max(...luz.slice(1)) < 110 && Math.max(...luz.slice(1)) > 30, luz.join(', '));
  // Lê a janela sem parar enquanto a agulha anda e o clipe sai e volta: aceso uma vez só já é piscar. Azul, e a agulha não conta.
  const olho = spawn('python', ['-I', '-c', `import ctypes as C,sys,time
u=C.WinDLL('user32');g=C.WinDLL('gdi32');P=C.c_void_p
u.GetDC.argtypes=[P];u.GetDC.restype=P;u.ReleaseDC.argtypes=[P,P];g.GetPixel.argtypes=[P,C.c_int,C.c_int];g.GetPixel.restype=C.c_uint
h=int(sys.argv[1]);y=int(sys.argv[2]);X=[int(x) for x in sys.argv[3:]];t=time.time();n=a=v=0
while time.time()-t<5:
    d=u.GetDC(h);q=[g.GetPixel(d,x+k,y) for x in X for k in (-2,0,2)];u.ReleaseDC(h,d);b=max(0 if p==0xffffffff else p>>16&255 for p in q);n+=1;a+=b>140;v+=b>45;time.sleep(.001)
print(n,a,v)`, v.pai, String(v.linhas[L.rot].y + 10), ...[2.2, 3.1, 4.3].map((t) => String(kf(t)))], { windowsHide: true });
  let conta = ''; olho.stdout.on('data', (d) => (conta += d)); const visto = new Promise((f) => olho.on('close', () => f(conta.trim().split(' ').map(Number)))); await dormir(300);
  for (let k = 0; k < 16; k++) await js(`app.project.activeSequence.setPlayerPosition(tk(c.start.seconds+${(k * .37).toFixed(2)}).ticks);return 1;`);
  for (let k = 0; k < 2; k++) { await js('c.setSelected(false,true);return 1;'); await dormir(350); await js('c.setSelected(true,true);return 1;'); await dormir(500); }
  const [amostras, acesas, apagadas] = await visto; confere('       e não piscam: agulha andando, clipe saindo e voltando', amostras > 300 && acesas === 0 && apagadas > amostras / 4, `${amostras} leituras, ${acesas} acesas, ${apagadas} apagadas`);
  const era1 = await doKf(1), fim0 = await doKf(5); await js(`var p=${onde(ROT)};p.setValueAtKey(tk(c.inPoint.seconds+1),${era1 + 60},true);return 1;`);
  confere('mudar o valor dela: a animação toda acompanha', await ate(async () => Math.abs(await doKf(5) - fim0 - 60) < .5), `aos 5 s foi de ${fim0.toFixed(1)} a ${(await doKf(5)).toFixed(1)}`);
  confere('       e ali fica o valor que ela pôs', Math.abs(await doKf(1) - era1 - 60) < .3, `${(await doKf(1)).toFixed(1)}, devia ${(era1 + 60).toFixed(1)}`);
  await js(`var p=${onde(ROT)},a=c.inPoint.seconds,v=p.getValueAtKey(tk(a+1));p.removeKey(tk(a+1),false);p.addKey(tk(a+2.02));p.setValueAtKey(tk(a+2.02),v,true);return 1;`); await dormir(2500);
  tirar(L.rot); r = await js(`var k=${onde(ROT)}.getKeys(),o=[],i;for(i=0;i<k.length;i++)o.push([k[i].seconds-c.inPoint.seconds,${onde(ROT)}.getValueAtKey(k[i])]);return {k:o};`);
  confere('mover um keyframe dela: ao tirar, a mudança fica', r.k.length === 2 && Math.abs(r.k[1][0] - 2.02) < .04 && Math.abs(r.k[1][1] - 150) < .5, r.k.map((x) => x.map((n) => n.toFixed(2)).join(' s = ')).join(', '));
  await js(`var p=${onde(ROT)},a=c.inPoint.seconds,k=p.getKeys();p.removeKey(k[1],false);p.addKey(tk(a+1));p.setValueAtKey(tk(a+1),90,true);p.setInterpolationTypeAtKey(tk(a+1),5,true);return 1;`); const giro2 = await ler(ROT);

  por(L.rot, 'quicar(15)'); r = await ler(ROT); confere('quicar: passa do ponto e assenta', Math.max(...r.v) > 93 && Math.max(...r.v) < 112 && Math.abs(r.v.at(-1) - 90) < .3, `até ${Math.max(...r.v).toFixed(1)}`);
  por(L.rot, 'value + time * 90'); r = await ler(ROT); confere('trocar parte do original', Math.abs(r.v[40] - 450) < .3, `aos 4 s vale ${r.v[40]}`); tirar(L.rot); { const x = await ler(ROT); confere('       e volta', JSON.stringify(x) === JSON.stringify(giro2), x.v.map((n, i) => [i, n, giro2.v[i]]).filter((k) => k[1] !== k[2]).slice(0, 3)); }
  const s = por(L.esc, 'posterizeTime(2);\nvalue + random(-20, 20)'); r = await ler(ESC); confere('duas linhas: saltos na escala', s.fechou && new Set(r.v.map((n) => n.toFixed(1))).size >= 8 && r.v.every((n) => n >= 79.9 && n <= 120.1), `${r.n} keyframes`); tirar(L.esc);
  confere('nenhum sinal sobra', await ate(() => !ps('linhas').linhas.some((l) => l.sinal)));
} catch (e) { confere('parou', false, e.message); }
try { ps('fechar'); } catch { /* já estava fechado */ }
if (insistente) { insistente.kill(); confere('alguém lia a resposta o tempo todo', lidas > 500, `${lidas} leituras`); }
if (reabrir) try { confere('e o gráfico volta', painel('ver').grafico || painel('grafico').grafico); } catch (e) { confere('e o gráfico volta', false, e.message); }
try { await P.js(`var i,q=app.project.sequences,s=null;for(i=0;i<q.numSequences;i++)if(String(q[i].name)===${JSON.stringify(M)})s=q[i];app.project.openSequence(${JSON.stringify(antes)});if(s)app.project.deleteSequence(s);return 1;`); confere('limpeza', true); } catch (e) { confere('limpeza', false, e.message); }
console.log(ruins ? ruins + ' FALHA(S)' : 'TUDO CERTO'); P.fechar(); process.exit(ruins ? 1 : 0);
