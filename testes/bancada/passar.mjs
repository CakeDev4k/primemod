// As curvas que passam do ponto, na Posição, no Premiere de verdade: node passar.mjs
// A conta é a de passar() em mods/premiere-curvas/mod.cpp, que o teste de lá já prova. Aqui se vê o que só o Premiere responde: se o
// keyframe da virada guarda o caminho reto, se a imagem passa por onde o desenho manda, se um Ctrl+Z desfaz, e se a ponta volta ao que era.
import { P, montar, animar, dormir } from './base.mjs';
let falhas = 0;
const confere = (nome, ok, mais = '') => { if (!ok) falhas++; console.log(ok ? 'ok    ' : 'FALHOU', nome, mais); };
const TPS = 254016000000, cub = (p, u) => { const v = 1 - u; return 3 * v * v * u * p[1] + 3 * v * u * u * p[2] + u * u * u * p[3]; }, dcub = (p, u) => { const v = 1 - u; return 3 * v * v * p[1] + 6 * v * u * (p[2] - p[1]) + 3 * u * u * (p[3] - p[2]); };
const acha = (X, x) => { let a = 0, b = 1; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (cub(X, m) < x) a = m; else b = m; } return (a + b) / 2; };
// Com "Alças sempre retas" ligada, o gráfico deita em 200 ms a alça que não veio dele, e esta prova grava por fora dele. Por isso grava, lê e
// mede num script só: ninguém entra no meio.
const ANDA = (id) => `var s=app.project.activeSequence,t,i,j,c,p,z,r=[];for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];if(String(c.nodeId)!==${JSON.stringify(id)})continue;
for(j=0;j<c.components.numItems;j++)if(c.components[j].matchName==="AE.ADBE Motion"){p=c.components[j].properties[0];for(i=0;i<=50;i++){z=new Time();z.seconds=c.inPoint.seconds+i/25;r.push(p.getValueAtTime(z));}return r;}}`;
const grava = async (linha, id) => {
  const r = await P.js(`var M=$.thresholdMods,D=$.thresholdMotor;return {g:M.grafico({linha:${JSON.stringify(linha)},dll:D}),l:M.grafico({linha:"L",dll:D}),v:(function(){${ANDA(id)}})()};`), g = JSON.parse(r.g);
  if (!g.ok) throw new Error(g.erro);
  return { ks: ler(JSON.parse(r.l).texto), v: r.v };
};
const pede = async (linha) => { const r = JSON.parse(await P.js(`return $.thresholdMods.grafico({linha:${JSON.stringify(linha)},dll:$.thresholdMotor});`)); if (!r.ok) throw new Error(r.erro); return r.texto || ''; };
// A Posição, como o gráfico a lê: { id, ks: [{ tk, t, modo, a, txt, reto }] }
const ler = (t) => { const l = t.split('\n').map((x) => x.split('\t')), i = l.findIndex((x) => x[0] === 'P' && /,0,AE\.ADBE Motion$/.test(x[1])), ks = []; for (let n = i + 1; l[n] && l[n][0] === 'K'; n++) ks.push({ tk: +l[n][1], t: +l[n][2], modo: l[n][4], a: l[n].slice(5, 9).map(Number), txt: l[n][9], reto: l[n][10] || '' }); return { id: l[i][1], ks }; };
const texto = (ks) => ks.map((k) => [k.tk, k.modo, ...k.a.map((x) => x.toFixed(9)), k.de ?? k.tk, k.txt, ...(k.reto && k.reto !== 'mao' ? [k.reto] : [])].join(':')).join('|');
const lugar = (k) => k.txt.split(',').map(Number), dist = (a, b) => Math.hypot(lugar(b)[0] - lugar(a)[0], lugar(b)[1] - lugar(a)[1]);
function passar(a, b, c, quadro, vizinho) {
  const X = [0, c[0], c[2], 1], Y = [0, c[1], c[3], 1], T = b.t - a.t, D = dist(a, b), q0 = Y[1], q1 = Y[2] - Y[1], q2 = 1 - Y[2], A = q0 - 2 * q1 + q2, B = 2 * (q1 - q0), d = Math.sqrt(Math.max(0, B * B - 4 * A * q0));
  const us = [0, ...[(-B - d) / (2 * A), (-B + d) / (2 * A)].sort((x, y) => x - y).filter((u) => u > 1e-3 && u < 1 - 1e-3 && Math.min(Math.abs(cub(Y, u)), Math.abs(cub(Y, u) - 1)) > .003), 1], n = us.length - 1;
  const vs = us.map((u) => cub(Y, u)), ts = us.map((u, k) => (k === 0 ? a.t : k === n ? b.t : Math.round((a.t + cub(X, u) * T) / quadro) * quadro)), [ax, ay] = lugar(a), [bx, by] = lugar(b);
  const ks = us.map((u, k) => (k === 0 ? { ...a, a: [...a.a], modo: 5 } : k === n ? { ...b, a: [...b.a], modo: 5 } : { tk: a.tk + Math.round((ts[k] - a.t) * TPS), t: ts[k], de: a.tk, modo: 5, a: [0, 0, 0, 0], txt: (ax + (bx - ax) * vs[k]) + ',' + (ay + (by - ay) * vs[k]), reto: 'vira' }));
  for (let k = 0; k < n; k++) { const h = (us[k + 1] - us[k]) / 3, W = cub(X, us[k + 1]) - cub(X, us[k]), H = vs[k + 1] - vs[k], t = ts[k + 1] - ts[k]; const poe = (o, j, u, vira) => { const i = Math.min(1, Math.max(.001, h * dcub(X, u) / W)); o[j] = vira ? 0 : Math.max(0, h * dcub(Y, u) / H) * Math.abs(H) * D / (i * t); o[j + 1] = i; }; poe(ks[k].a, 2, us[k], k > 0); poe(ks[k + 1].a, 0, us[k + 1], k + 1 < n); }
  if (vs[n - 1] > 1 && vizinho && !ks[n].reto) ks[n].reto = 'dobra';
  return ks;
}
const CURVAS = { Ultrapassa: [.34, 1.56, .64, 1], 'Pega impulso': [.36, 0, .66, -.56], 'Vai e volta': [.68, -.6, .32, 1.6] }, SUAVE = [.42, 0, .58, 1];

try {
  console.log('Premiere', await P.js('return String(app.version);'));
  const S = await P.js('return {q:Number(app.project.activeSequence.timebase)/254016000000,w:Number(app.project.activeSequence.frameSizeHorizontal),h:Number(app.project.activeSequence.frameSizeVertical)};');
  const filho = (await montar(1, 5)).ids[1], X0 = [.2, .3], X1 = [.6, .5], X2 = [.8, .2];
  const so = async (k) => { await animar(filho, { 0: k }, true); await P.js(`var s=app.project.activeSequence,t,i,c;for(t=0;t<s.videoTracks.numTracks;t++)for(i=0;i<s.videoTracks[t].clips.numItems;i++){c=s.videoTracks[t].clips[i];c.setSelected(String(c.nodeId)===${JSON.stringify(filho)},i===0);}return 1;`); await dormir(400); };
  // Onde a imagem está, a cada 1/50 do trecho de até 2 s.
  const anda = () => P.js(ANDA(filho));
  const hist = () => P.js('app.enableQE();return Number(qe.project.undoStackIndex());');
  for (const [nome, c] of Object.entries(CURVAS)) for (const tres of [false, true]) {
    await so(tres ? [[0, X0], [2, X1], [4, X2]] : [[0, X0], [2, X1]]);
    const antes = ler(await pede('L')), era = texto(antes.ks), h0 = await hist(), quantos = nome === 'Vai e volta' ? 2 : 1, q = nome + (tres ? ', com outro keyframe depois' : '');
    // O caminho automático já é curvo quando há outro keyframe depois: onde a curva não passa da chegada, ele tem de continuar como era.
    const longe = (p) => { const L = [X1[0] - X0[0], X1[1] - X0[1]]; return Math.abs((p[0] - X0[0]) * L[1] - (p[1] - X0[1]) * L[0]) / (L[0] ** 2 + L[1] ** 2); }, fora0 = Math.max(...(await anda()).map(longe));
    const novo = passar(antes.ks[0], antes.ks[1], c, S.q, tres);
    const { ks: depois, v } = await grava(['G', antes.id, texto([...novo, ...antes.ks.slice(2)]), era].join('\t'), filho);
    confere(`${q}: as viradas entraram retas, e o resto ficou`, depois.ks.map((k) => k.reto).join() === ['', ...Array(quantos).fill('vira'), tres && novo.at(-1).reto ? 'dobra' : '', ...(tres ? [''] : [])].join(), depois.ks.map((k) => k.reto || '-').join(' '));
    const X = [0, c[0], c[2], 1], Y = [0, c[1], c[3], 1];
    let pior = 0, fora = 0, foi = -9, minimo = 9;
    v.forEach((p, i) => { const s = cub(Y, acha(X, i / 50)), dx = p[0] - X0[0], dy = p[1] - X0[1], L = [X1[0] - X0[0], X1[1] - X0[1]], D2 = L[0] ** 2 + L[1] ** 2, ao = (dx * L[0] + dy * L[1]) / D2; pior = Math.max(pior, Math.abs(ao - s)); fora = Math.max(fora, longe(p)); foi = Math.max(foi, ao); minimo = Math.min(minimo, ao); });
    // A virada cai num quadro inteiro: o desvio ao longo do caminho é o de menos de meio quadro.
    confere(`${q}: a imagem anda como o desenho`, pior < .05 && fora < (novo.at(-1).reto ? 0 : fora0 * 1.3) + .004, `desvio ${(pior * 100).toFixed(2)}%, fora da reta ${(fora * 100).toFixed(2)}% (antes ${(fora0 * 100).toFixed(2)}%), vai de ${(minimo * 100).toFixed(0)}% a ${(foi * 100).toFixed(0)}%`);
    confere(`${q}: passa do ponto de verdade`, (c[3] <= 1 && c[1] <= 1 ? minimo < -.05 : foi > 1.05) && (c[1] >= 0 && c[3] >= 0 || minimo < -.05));
    confere(`${q}: cabe num Ctrl+Z`, (await hist()) - h0 <= 2);
    // Outra curva por cima: as viradas saem, e a ponta volta ao caminho automático.
    const [p0, p1] = [depois.ks[0], depois.ks[1 + quantos]], T = p1.t - p0.t, D = dist(p0, p1);
    const limpa = [{ ...p0, modo: 5, a: [p0.a[0], p0.a[1], 0, SUAVE[0]] }, { ...p1, modo: 5, reto: '', a: [0, 1 - SUAVE[2], p1.a[2], p1.a[3]] }, ...depois.ks.slice(2 + quantos)];
    const { ks: fim, v: meio } = await grava(['G', depois.id, texto(limpa), texto(depois.ks)].join('\t'), filho); confere(`${q}: outra curva tira as viradas`, fim.ks.length === antes.ks.length && fim.ks.every((k) => !k.reto), fim.ks.map((k) => k.reto || '-').join(' '));
    if (tres) {
      await so([[0, X0], [2, X1], [4, X2]]); const a2 = ler(await pede('L')); const { v: limpo } = await grava(['G', a2.id, texto([{ ...a2.ks[0], modo: 5, a: [a2.ks[0].a[0], a2.ks[0].a[1], 0, SUAVE[0]] }, { ...a2.ks[1], modo: 5, a: [0, 1 - SUAVE[2], a2.ks[1].a[2], a2.ks[1].a[3]] }, a2.ks[2]]), texto(a2.ks)].join('\t'), filho);
      const dif = Math.max(...meio.map((p, i) => Math.hypot(p[0] - limpo[i][0], p[1] - limpo[i][1]))); confere(`${q}: e o caminho é o de quem nunca passou por ela`, dif < .002, `${(dif * S.w).toFixed(1)} px`);
    }
    void T; void D;
  }
} catch (e) { falhas++; console.log('FALHOU', e.message); } finally { await montar(1, 5).catch(() => {}); P.fechar(); }
console.log(falhas ? falhas + ' FALHAS' : 'TUDO CERTO');
process.exit(falhas ? 1 : 0);
