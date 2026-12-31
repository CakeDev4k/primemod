// As contas das Ferramentas, sem tela nem Premiere.
'use strict';
(function (raiz) {
  // l: { W, H, ex, ey (escala, 1 = 100%), r (graus), anc }; w, h: tamanho do clipe em pixels da sequência com a escala em 100%.
  // fx, fy: de 0 a 1, onde a âncora vai ficar. O ponto da imagem que estava ali continua no mesmo lugar da tela.
  function ancora(l, w, h, fx, fy) {
    const dx = (fx - l.anc[0]) * w * l.ex, dy = (fy - l.anc[1]) * h * l.ey, a = l.r * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return { anc: [fx, fy], d: [(dx * c - dy * s) / l.W, (dx * s + dy * c) / l.H] };
  }

  // Quais camadas pausar: as escolhidas na timeline ou, sem nenhuma escolhida, todas. Só as ligadas e com efeito.
  function paraPausar(l) {
    const pode = l.filter((c) => c.n && !c.fora), sel = l.some((c) => c.sel) ? pode.filter((c) => c.sel) : pode;
    return sel;
  }
  // Das camadas que eu pausei, quais ainda existem. O número muda ao reabrir o projeto: aí vale nome, lugar e entrada,
  // e depois só nome e entrada, se não houver dúvida. Uma camada nunca responde por duas.
  function minhas(guardadas, l) {
    const usadas = new Set(), acha = (f) => { const x = l.filter((c) => !usadas.has(c.id) && f(c)); return x.length === 1 ? x[0] : null; }, r = guardadas.map(() => null);
    for (const f of [(g) => (c) => c.id === g.id && c.v === g.v && c.ini === g.ini, (g) => (c) => c.nome === g.nome && c.v === g.v && c.ini === g.ini && c.inp === g.inp, (g) => (c) => c.id === g.id && c.nome === g.nome, (g) => (c) => c.fora !== false && c.nome === g.nome && c.inp === g.inp]) {
      guardadas.forEach((g, i) => { if (r[i]) return; const c = acha(f(g)); if (c) { usadas.add(c.id); r[i] = c; } });
    }
    return { achadas: r.filter(Boolean), sumidas: guardadas.filter((_, i) => !r[i]) };
  }

  const api = { ancora, paraPausar, minhas };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Contas = api;
})(typeof window !== 'undefined' ? window : globalThis);
