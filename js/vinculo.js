// A conta do parenting, sem tela nem Premiere.
//
// Pose: { x, y (pixels da sequência), e (escala, 1 = 100%), r (graus) } e, no filho,
// ax, ay (âncora em pixels do quadro dele). Mudança: { x, y, s, r } = escala, giro e
// deslocamento que o pai fez desde o quadro do vínculo.
//
// Baseado no Parent link da Sinuosa, de Felix (FelyxArk), Apache 2.0. Ver AVISOS.md.
'use strict';
(function (raiz) {
  const gira = (x, y, g) => { const a = g * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
  const aplica = (d, x, y) => { const [a, b] = gira(x * d.s, y * d.s, d.r); return [d.x + a, d.y + b]; };

  // Giro por diferença, para valer em várias voltas; escala por razão.
  function mudanca(pai, pai0) {
    const s = pai.e / pai0.e, r = pai.r - pai0.r, [x, y] = gira(pai0.x * s, pai0.y * s, r);
    return { x: pai.x - x, y: pai.y - y, s, r };
  }
  // Primeiro b, depois d.
  function junta(d, b) {
    if (!b) return d;
    const [x, y] = aplica(d, b.x, b.y);
    return { x, y, s: d.s * b.s, r: d.r + b.r };
  }
  // Pose de um clipe que também segue alguém.
  function noMundo(p, d) {
    if (!d) return p;
    const [x, y] = aplica(d, p.x, p.y);
    return Object.assign({}, p, { x, y, e: p.e * d.s, r: p.r + d.r });
  }

  // O efeito Transform age antes do Movimento do filho. Com a âncora dele no centro do
  // quadro, a posição é para onde o centro precisa ir.
  const centro = (f, w, h) => { const [x, y] = gira((w / 2 - f.ax) * f.e, (h / 2 - f.ay) * f.e, f.r); return [f.x + x, f.y + y]; };
  function efeito(f, d, w, h) {
    const [cx, cy] = aplica(d, ...centro(f, w, h)), [x, y] = gira((cx - f.x) / f.e, (cy - f.y) / f.e, -f.r);
    return { x: (f.ax + x) / w, y: (f.ay + y) / h, e: 100 * d.s, r: d.r };
  }
  // O contrário: que mudança um efeito já gravado representa. Serve para trocar de pai sem pulo.
  function doEfeito(f, ef, w, h) {
    const s = ef.e / 100, [px, py] = gira((ef.x * w - f.ax) * f.e, (ef.y * h - f.ay) * f.e, f.r), [cx, cy] = centro(f, w, h), [x, y] = gira(cx * s, cy * s, ef.r);
    return { x: f.x + px - x, y: f.y + py - y, s, r: ef.r };
  }

  // Um valor por quadro; o que não muda vira um valor só.
  function assar(ds, filhos, w, h) {
    let ult = null;
    const l = filhos.map((f, i) => (ult = Math.abs(f.e) > 1e-6 ? efeito(f, ds[i], w, h) : ult)), bom = l.find(Boolean);
    if (!bom) throw new Error('O clipe está com escala 0');
    for (let i = 0; i < l.length && !l[i]; i++) l[i] = bom;
    const fixo = (v, tol) => v.every((q) => [].concat(q).every((n, c) => Math.abs(n - [].concat(v[0])[c]) <= tol)) ? [v[0]] : v;
    return { pos: fixo(l.map((q) => [q.x, q.y]), 1e-7), esc: fixo(l.map((q) => q.e), 1e-5), rot: fixo(l.map((q) => q.r), 1e-5) };
  }

  // Gravar custa por keyframe, e cada vez mais caro quanto mais houver. Um quadro que já
  // está na reta entre dois outros sai: paradas e movimentos retos ficam com as pontas.
  // Devolve [[quadro, valor]…]. tol: o quanto cada componente pode desviar.
  // vizinhos: na Posição o Premiere arredonda o caminho entre keyframes. Com o quadro ao
  // lado de cada ponta também na reta, o trecho comprido sai reto de verdade.
  function enxuga(v, tol, vizinhos) {
    const n = v.length, N = v.map((q) => [].concat(q)), T = [].concat(tol), r = [], poe = (i, x) => r.push([i, Array.isArray(v[0]) ? x : x[0]]);
    let a = 0;
    poe(0, N[0]);
    while (a < n - 1) {
      // Inclinações que ainda passam por todos os quadros vistos; b é o último em que a reta serve.
      const lo = T.map(() => -Infinity), hi = T.map(() => Infinity);
      let b = a + 1;
      for (let k = a + 1; k < n; k++) {
        const d = k - a, s = T.map((_, c) => (N[k][c] - N[a][c]) / d);
        if (s.every((x, c) => x >= lo[c] && x <= hi[c])) b = k;
        T.forEach((t, c) => { lo[c] = Math.max(lo[c], s[c] - t / d); hi[c] = Math.min(hi[c], s[c] + t / d); });
        if (lo.some((x, c) => x > hi[c])) break;
      }
      const em = (k) => N[a].map((x, c) => x + (N[b][c] - x) * (k - a) / (b - a));
      if (vizinhos && b - a > 3) { poe(a + 1, em(a + 1)); poe(b - 1, em(b - 1)); }
      poe(b, N[b]);
      a = b;
    }
    return r;
  }

  // ---------------------------------------------------------------- curvas
  //
  // Um trecho entre dois keyframes é uma bézier [x1, y1, x2, y2] que vai de 0 a 1, no tempo e
  // no valor: 'b' curva, 'r' reta, 'h' parada até o fim. A do pai serve ao filho quando o que
  // ele herda é proporcional ao que o pai anda; quem diz se serve é a comparação quadro a quadro.
  const cub = (a, b, u) => { const m = 1 - u; return 3 * m * m * u * a + 3 * m * u * u * b + u * u * u; };
  function acha(p, x) { let a = 0, b = 1; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (cub(p[0], p[2], m) < x) a = m; else b = m; } return (a + b) / 2; }
  const anda = (p, x) => (x <= 0 ? 0 : x >= 1 ? 1 : cub(p[1], p[3], acha(p, x)));
  const RETA = [1 / 3, 1 / 3, 2 / 3, 2 / 3];

  // ks: [{ t (quadro), v, modo, a: [entrada: velocidade, influência; saída: idem] }]. seg: segundos por quadro.
  function trechos(ks, seg) {
    const r = [];
    for (let i = 0; i + 1 < ks.length; i++) {
      const a = ks[i], b = ks[i + 1], T = (b.t - a.t) * seg, D = Array.isArray(a.v) ? Math.hypot(b.v[0] - a.v[0], b.v[1] - a.v[1]) : b.v - a.v;
      if (a.modo === 4 || !(T > 0) || Math.abs(D) < 1e-12) continue;
      const p = [...(a.modo === 0 ? [1 / 3, 1 / 3] : [a.a[3], a.a[2] * a.a[3] * T / D]), ...(b.modo === 0 ? [2 / 3, 2 / 3] : [1 - b.a[1], 1 - b.a[0] * b.a[1] * T / D])];
      if (p.every(Number.isFinite)) r.push({ de: a.t, ate: b.t, p });
    }
    return r;
  }
  // O pedaço de uma curva entre dois pontos do tempo dela, de novo de 0 a 1.
  function corta(p, u0, u1) {
    const a = u0 < 1e-6 ? 0 : acha(p, u0), b = u1 > 1 - 1e-6 ? 1 : acha(p, u1), f = (o, r, s, t) => {
      const P = [0, p[o], p[o + 2], 1], m = (i, j, u) => i + (j - i) * u, l = [m(P[0], P[1], r), m(P[1], P[2], r), m(P[2], P[3], r)], k = [m(l[0], l[1], s), m(l[1], l[2], s)];
      return m(k[0], k[1], t);
    };
    const X = [f(0, a, a, a), f(0, a, a, b), f(0, a, b, b), f(0, b, b, b)], Y = [f(1, a, a, a), f(1, a, a, b), f(1, a, b, b), f(1, b, b, b)], dx = X[3] - X[0], dy = Y[3] - Y[0];
    if (dx < 1e-9 || Math.abs(dy) < 1e-9) return null;
    return [(X[1] - X[0]) / dx, (Y[1] - Y[0]) / dy, (X[2] - X[0]) / dx, (Y[2] - Y[0]) / dy];
  }
  // v: um valor por quadro; nos: quadros que viram keyframe; fontes: trechos das curvas de onde
  // o movimento veio; tol: desvio aceito em cada componente. Devolve os trechos, ou null.
  function encaixa(v, nos, fontes, tol) {
    const N = v.map((q) => [].concat(q)), T = [].concat(tol), plano = N[0].length > 1, r = [];
    let curva = false;
    for (let j = 0; j + 1 < nos.length; j++) {
      const a = nos[j], b = nos[j + 1], D = N[b].map((x, c) => x - N[a][c]);
      const serve = (f) => { for (let i = a + 1; i < b; i++) { const u = f((i - a) / (b - a)); for (let c = 0; c < D.length; c++) if (Math.abs(N[i][c] - N[a][c] - u * D[c]) > T[c]) return false; } return true; };
      if (serve((x) => x)) { r.push({ tipo: 'r', p: RETA }); continue; }
      if (serve(() => 0)) { r.push({ tipo: 'h' }); curva = true; continue; }
      let bom = null;
      for (const f of fontes) {
        if (bom || f.de > a + 1e-3 || f.ate < b - 1e-3) continue;
        const L = f.ate - f.de, p = corta(f.p, (a - f.de) / L, (b - f.de) / L);
        if (!p) continue;
        // Na Posição o Premiere não deixa a curva passar do ponto nem voltar.
        if (plano && (Math.min(p[1], 1 - p[3]) < -1e-6)) continue;
        // Só não pode ser zero: o Premiere guarda influência de 0,0001 (0,01%), e curva forte usa isso.
        p[0] = Math.max(p[0], 1e-5); p[2] = Math.min(p[2], 1 - 1e-5);
        if (plano) { p[1] = Math.max(0, p[1]); p[3] = Math.min(1, p[3]); }
        if (serve((x) => anda(p, x))) bom = p;
      }
      if (!bom) return null;
      r.push({ tipo: 'b', p: bom }); curva = true;
    }
    return curva ? r : null;
  }
  // [tipo, entrada: velocidade, influência, saída: idem] de cada keyframe.
  function alcas(ts, valores, nos, seg) {
    return nos.map((_, i) => {
      const lado = (j, entra) => {
        const t = ts[j];
        if (!t || t.tipo === 'h') return [0, 1 / 6];
        const a = valores[j], b = valores[j + 1], T = (nos[j + 1] - nos[j]) * seg, D = Array.isArray(a) ? Math.hypot(b[0] - a[0], b[1] - a[1]) : b - a;
        if (t.tipo === 'r') return [D / T, 1 / 6];
        return entra ? [D * (1 - t.p[3]) / (1 - t.p[2]) / T, 1 - t.p[2]] : [D * t.p[1] / t.p[0] / T, t.p[0]];
      };
      const e = ts[i - 1], s = ts[i];
      return [s && s.tipo === 'h' ? 4 : (e && e.tipo === 'b') || (s && s.tipo === 'b') ? 5 : 0, ...lado(i - 1, true), ...lado(i, false)];
    });
  }
  const noTrecho = (t, a, b, x) => { const u = t.tipo === 'h' ? 0 : t.tipo === 'r' ? x : anda(t.p, x); return Array.isArray(a) ? a.map((q, c) => q + (b[c] - q) * u) : a + (b - a) * u; };

  // lista de { f, p }: fazer f seguir p fecharia um círculo?
  function circulo(lista, f, p) {
    for (let q = p, n = 0; q !== undefined; n++) {
      if (q === f || n > lista.length) return true;
      const e = lista.find((x) => x.f === q);
      q = e && e.p;
    }
    return false;
  }

  const api = { mudanca, junta, noMundo, efeito, doEfeito, assar, enxuga, circulo, trechos, corta, encaixa, alcas, noTrecho };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Vinculo = api;
})(typeof window !== 'undefined' ? window : globalThis);
