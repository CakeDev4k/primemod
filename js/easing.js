// A conta das curvas, sem tela nem Premiere.
'use strict';
(function (raiz) {
  const cub = (a, b, u) => { const m = 1 - u; return 3 * m * m * u * a + 3 * m * u * u * b + u * u * u; };
  function bezier([x1, y1, x2, y2], x) {
    let a = 0, b = 1;
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (cub(x1, x2, m) < x) a = m; else b = m; }
    return cub(y1, y2, (a + b) / 2);
  }
  function quica(x) {
    const n = 7.5625, d = 2.75;
    if (x < 1 / d) return n * x * x;
    if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
    if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
    return n * (x -= 2.625 / d) * x + 0.984375;
  }
  const elastico = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -9 * x) * Math.sin((x * 8.5 - 0.75) * (2 * Math.PI / 3)) + 1);
  // e: { t: 'b', p } bézier, 'q' quica, 'e' elástico, 'h' parada, 'l' reta
  function valor(e, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    return e.t === 'b' ? bezier(e.p, x) : e.t === 'q' ? quica(x) : e.t === 'e' ? elastico(x) : e.t === 'h' ? 0 : x;
  }

  // Menor lista de pontos cuja linha não se afasta da curva mais que `tol`.
  function simplificar(pts, dist, tol) {
    if (pts.length < 3) return pts.slice();
    const fica = new Uint8Array(pts.length), pilha = [[0, pts.length - 1]];
    fica[0] = fica[pts.length - 1] = 1;
    while (pilha.length) {
      const [a, b] = pilha.pop();
      let pior = 0, i = -1;
      for (let k = a + 1; k < b; k++) { const d = dist(pts[a], pts[b], pts[k]); if (d > pior) { pior = d; i = k; } }
      if (i > 0 && pior > tol) { fica[i] = 1; pilha.push([a, i], [i, b]); }
    }
    return pts.filter((_, i) => fica[i]);
  }

  const mistura = (a, b, y) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * y) : a + (b - a) * y);
  const arred = (v) => (Array.isArray(v) ? v.map(arred) : Math.round(v * 1e6) / 1e6);
  const TOL = { poucos: 0.02, normal: 0.008, exato: 0.0002 };

  // Keyframes que ficam entre a e b para o trecho seguir a curva. Sempre em cima de um quadro.
  function meio(e, a, b, quadro, detalhe) {
    if (e.t === 'l') return [];
    const n = Math.ceil((b[0] - a[0]) / quadro - 0.5) - 1;
    if (n < 1) return [];
    if (e.t === 'h') return [[a[0] + n * quadro, a[1]]];
    const pts = [[0, 0]];
    for (let i = 1; i <= n; i++) { const x = i * quadro / (b[0] - a[0]); pts.push([x, valor(e, x)]); }
    pts.push([1, 1]);
    const s = simplificar(pts, (p, q, r) => Math.abs(p[1] + (q[1] - p[1]) * (r[0] - p[0]) / (q[0] - p[0]) - r[1]), TOL[detalhe] || TOL.normal);
    return s.slice(1, -1).map(([x, y]) => [Math.round(a[0] + x * (b[0] - a[0])), arred(mistura(a[1], b[1], y))]);
  }

  const igual = (a, b) => (Array.isArray(a) ? a.every((v, i) => Math.abs(v - b[i]) < 1e-6) : Math.abs(a - b) < 1e-6);
  // Reconhece um trecho nosso sem depender do nome do clipe nem da sessão.
  const marca = (prop, a, b) => [prop.match, prop.nome, b[0] - a[0], [].concat(a[1]).map(arred), [].concat(b[1]).map(arred)].join('|');

  // Junta os keyframes que nós criamos: a pessoa vê o trecho, não os pontos do meio.
  // memoria: { marca: { e, m: [ticks desde o começo] } }
  function trechos(prop, memoria) {
    const ks = prop.chaves, r = [];
    let i = 0;
    while (i < ks.length - 1) {
      let achou = null;
      for (let j = Math.min(ks.length - 1, i + 400); j > i + 1 && !achou; j--) {
        const g = memoria[marca(prop, ks[i], ks[j])];
        if (g && g.m.length === j - i - 1 && g.m.every((t, n) => Math.abs(ks[i][0] + t - ks[i + 1 + n][0]) <= 2)) achou = { de: ks[i], ate: ks[j], e: g.e, meio: ks.slice(i + 1, j), fim: j };
      }
      if (!achou) {
        const g = memoria[marca(prop, ks[i], ks[i + 1])];
        achou = { de: ks[i], ate: ks[i + 1], e: g && !g.m.length ? g.e : null, meio: [], fim: i + 1 };
      }
      r.push(achou);
      i = achou.fim;
    }
    return r;
  }

  // O que gravar para os trechos escolhidos ficarem com a curva `e`.
  function plano(prop, lista, quais, e, quadro, detalhe) {
    const tirar = [], por = [], retas = [], novo = {};
    const nosso = (i) => i < 0 || i >= lista.length || quais.includes(i) || lista[i].e;
    for (const i of quais) {
      const s = lista[i];
      if (igual(s.de[1], s.ate[1])) continue;
      const m = meio(e, s.de, s.ate, quadro, detalhe);
      for (const k of s.meio) tirar.push(k[0]);
      por.push(...m);
      // A ponta só vira reta se o outro lado dela também for nosso: senão a curva do vizinho entortaria.
      if (e.t === 'l' || nosso(i - 1)) retas.push(s.de[0]);
      if (e.t === 'l' || nosso(i + 1)) retas.push(s.ate[0]);
      novo[marca(prop, s.de, s.ate)] = { e, m: m.map((k) => k[0] - s.de[0]) };
    }
    return { tirar, por, retas: [...new Set(retas)], novo };
  }

  const PRESETS = [
    ['Suave', { t: 'b', p: [0.42, 0, 0.58, 1] }], ['Bem suave', { t: 'b', p: [0.7, 0, 0.3, 1] }], ['Forte', { t: 'b', p: [0.87, 0, 0.13, 1] }],
    ['Chega macio', { t: 'b', p: [0.16, 1, 0.3, 1] }], ['Sai macio', { t: 'b', p: [0.7, 0, 0.84, 0] }], ['Ultrapassa', { t: 'b', p: [0.34, 1.56, 0.64, 1] }],
    ['Pega impulso', { t: 'b', p: [0.36, 0, 0.66, -0.56] }], ['Vai e volta', { t: 'b', p: [0.68, -0.6, 0.32, 1.6] }], ['Quica', { t: 'q' }],
    ['Elástico', { t: 'e' }], ['Reta', { t: 'l' }], ['Parada', { t: 'h' }],
  ];
  const api = { valor, simplificar, meio, trechos, plano, marca, igual, PRESETS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Easing = api;
})(typeof window !== 'undefined' ? window : globalThis);
