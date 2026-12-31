// As contas de Alinhar e distribuir, sem Premiere. Tudo em pixels da sequência.
'use strict';
(function (raiz) {
  // O retângulo que a imagem ocupa na tela. l: { W, H, ex, ey (1 = 100%), r (graus), anc }; w, h: o tamanho dela com a escala em 100%;
  // pos: a Posição, de 0 a 1. Girada, vale o retângulo em pé que a contém, como no After.
  function caixa(l, w, h, pos) {
    const a = l.r * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), xs = [], ys = [];
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const x = (u - l.anc[0]) * w * l.ex, y = (v - l.anc[1]) * h * l.ey;
      xs.push(pos[0] * l.W + x * c - y * s); ys.push(pos[1] * l.H + x * s + y * c);
    }
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }
  const A = { esq: ['x', 0], 'meio-x': ['x', .5], dir: ['x', 1], topo: ['y', 0], 'meio-y': ['y', .5], base: ['y', 1] };
  const ACOES = ['tela', ...Object.keys(A), 'espaco-x', 'espaco-y'];
  // Quanto cada caixa anda: [[dx, dy], …]. o: { W, H, tela: alinhar sempre com a tela, margem: 0 a 1 }.
  function mover(acao, cs, o) {
    const r = cs.map(() => [0, 0]);
    if (acao === 'tela') return cs.map((c) => [o.W / 2 - (c.x0 + c.x1) / 2, o.H / 2 - (c.y0 + c.y1) / 2]);
    if (acao.startsWith('espaco-')) {
      const e = acao.slice(-1), k = +(e === 'y'), a = e + 0, b = e + 1, ordem = cs.map((_, i) => i).sort((i, j) => cs[i][a] + cs[i][b] - cs[j][a] - cs[j][b] || i - j);
      if (cs.length < 3) throw new Error('Para distribuir, selecione três clipes ou mais');
      // Os das pontas ficam onde estão, e o que sobra entre eles se divide por igual. Se não cabem, passam por cima na mesma medida.
      const ini = cs[ordem[0]], fim = cs[ordem[ordem.length - 1]], cheio = cs.reduce((s, c) => s + c[b] - c[a], 0), vao = (fim[b] - ini[a] - cheio) / (cs.length - 1);
      let onde = ini[a];
      for (const i of ordem) { r[i][k] = onde - cs[i][a]; onde += cs[i][b] - cs[i][a] + vao; }
      return r;
    }
    const [e, f] = A[acao], k = +(e === 'y'), a = e + 0, b = e + 1, tela = o.tela || cs.length === 1, T = k ? o.H : o.W, m = tela ? T * o.margem : 0;
    const de = tela ? m : Math.min(...cs.map((c) => c[a])), ate = tela ? T - m : Math.max(...cs.map((c) => c[b])), alvo = de + (ate - de) * f;
    cs.forEach((c, i) => { r[i][k] = alvo - (c[a] + (c[b] - c[a]) * f); });
    return r;
  }
  // O retângulo do que não é transparente num TIFF sem compressão, em partes da tela (0 a 1), ou null. toca: em que bordas ele encosta.
  // Sombra fraca não conta: vale o que tem ao menos um quinto da força do ponto mais forte.
  function visivel(b) {
    const le = b.length > 8 && b[0] === 0x49, n2 = (p) => (le ? b.readUInt16LE(p) : b.readUInt16BE(p)), n4 = (p) => (le ? b.readUInt32LE(p) : b.readUInt32BE(p)), t = {};
    if (b.length < 16 || n2(2) !== 42) throw new Error('A imagem não é um TIFF');
    for (let p = n4(4), i = n2(p); i > 0; i--) {
      const q = p + 2 + (i - 1) * 12, tam = { 3: 2, 4: 4 }[n2(q + 2)], n = n4(q + 4), ini = tam * n > 4 ? n4(q + 8) : q + 8;
      if (tam) t[n2(q)] = Array.from({ length: Math.min(n, 65536) }, (_, k) => (tam === 2 ? n2 : n4)(ini + k * tam));
    }
    const W = t[256][0], H = t[257][0], fila = W * 4, porTira = (t[278] || [H])[0];
    if ((t[259] || [1])[0] !== 1 || (t[277] || [1])[0] !== 4 || t[258][0] !== 8 || (t[284] || [1])[0] !== 1) throw new Error('A imagem veio sem transparência');
    const linha = (y) => t[273][Math.floor(y / porTira)] + (y % porTira) * fila + 3;
    let forte = 0;
    for (let y = 0; y < H; y++) for (let p = linha(y), f = p + fila; p < f; p += 4) if (b[p] > forte) forte = b[p];
    if (forte < 3) return null;
    const corte = Math.max(2, forte / 5);
    let x0 = W, x1 = -1, y0 = -1, y1 = -1;
    for (let y = 0; y < H; y++) {
      const p = linha(y); let a = 0, z = W - 1;
      while (a < W && b[p + a * 4] < corte) a++;
      if (a === W) continue;
      while (b[p + z * 4] < corte) z--;
      if (y0 < 0) y0 = y;
      y1 = y; if (a < x0) x0 = a; if (z > x1) x1 = z;
    }
    return { x0: x0 / W, x1: (x1 + 1) / W, y0: y0 / H, y1: (y1 + 1) / H, toca: { x0: x0 === 0, x1: x1 === W - 1, y0: y0 === 0, y1: y1 === H - 1 } };
  }
  // Texto que passa da tela aparece cortado. Empurrado para dentro e medido outra vez, cada lado vem da foto em que ele aparece.
  // Devolve o empurrão, em partes da tela, ou null quando a primeira foto já basta. Quem toca os dois lados é maior que a tela: fica assim.
  function empurrao(v) {
    const d = ['x', 'y'].map((e) => (v.toca[e + 0] === v.toca[e + 1] ? 0 : v.toca[e + 0] ? .5 : -.5));
    return d[0] || d[1] ? d : null;
  }
  function junta(v, w, d) {
    const r = { ...v };
    for (const [k, e] of [[0, 'x'], [1, 'y']]) for (const n of [0, 1]) if (d[k] && v.toca[e + n]) r[e + n] = w[e + n] - d[k];
    return r;
  }
  const api = { caixa, mover, visivel, empurrao, junta, ACOES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.AlinharContas = api;
})(typeof window !== 'undefined' ? window : globalThis);
