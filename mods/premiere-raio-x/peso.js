// As contas do Raio-X, sem Premiere: que quadros medir, e de quem é a culpa de cada um.
//
// O tempo de cada quadro é medido de verdade. O Premiere não conta quanto dele foi de cada clipe: isso é repartido pelo que se
// sabe que pesa (resolução, efeitos, nest), e corrigido onde os quadros medidos discordam.
'use strict';
(function (raiz) {
  // Pesos relativos: 1 é um vídeo em Full HD sem efeito. O primeiro que servir vale; os nomes são o matchName ou o que o Premiere mostra.
  const EFEITOS = [
    [/subspace|warp.?stab|estabiliza/i, 10], [/neat|denois|reduce noise|noise reduc|redu[çc][ãa]o de ru/i, 12], [/morph.?cut|optical|twixtor|rsmb|reelsmart/i, 9],
    [/deep.?glow|sapphire|^S_|\bBCC|red giant|magic bullet|universe|continuum|\bglow|brilho difuso/i, 5], [/puppet/i, 3], [/blur|desfoque|desenfoque|sharp/i, 2.5],
    [/lumetri/i, 1.8], [/ultra.?key|chroma|keyer/i, 2], [/geometry2|transform/i, .8], [/crop|cortar|recorte|flip|mirror/i, .2],
  ];
  const doEfeito = (e) => (EFEITOS.find(([r]) => r.test(e[1]) || r.test(e[0])) || [0, 1.2])[1];
  const TIPO = { nest: ['nest', 3], texto: ['texto ou gráfico', .5], ajuste: ['camada de ajuste', .2], outro: ['', .3] };
  const FHD = 1920 * 1080;
  const px = (n) => (n >= 7680 * 4000 ? '8K' : n >= 5000 * 2600 ? '6K' : n >= 3800 * 2000 ? '4K' : n >= 2500 * 1400 ? '2,5K' : '');

  // As partes do peso de um clipe: [[nome, quanto, é efeito], …], da maior para a menor.
  function partes(c) {
    const r = [];
    if (c.tipo === 'video' || c.tipo === 'imagem') { const k = c.px ? c.px / FHD : 1, n = px(c.px); r.push([c.tipo === 'video' ? 'vídeo' + (n && ' ' + n) : 'imagem' + (n && ' ' + n), (c.tipo === 'video' ? 1 : .4) * Math.max(.15, k), false]); }
    else r.push([...(TIPO[c.tipo] || TIPO.outro), false]);
    if (c.veloz) r.push(['velocidade alterada', .6, false]);
    for (const e of c.efeitos) r.push([String(e[0]), doEfeito(e), true]);
    return r.sort((a, b) => b[1] - a[1]);
  }
  const chute = (c) => partes(c).reduce((s, p) => s + p[1], 0);

  // Que quadros medir: a sequência se divide onde um clipe entra ou sai. Primeiro os trechos que parecem mais pesados, um ponto para
  // cada clipe que ainda não apareceu em nenhum; depois os mais compridos.
  function pontos(cs, max) {
    const cortes = [...new Set(cs.flatMap((c) => [c.ini, c.fim]))].sort((a, b) => a - b), ts = [];
    const ordem = cs.map((_, i) => i).sort((a, b) => cs[a].ini - cs[b].ini);
    let ativos = [], k = 0;
    for (let i = 0; i + 1 < cortes.length; i++) {
      const [a, b] = [cortes[i], cortes[i + 1]];
      while (k < ordem.length && cs[ordem[k]].ini <= a) ativos.push(ordem[k++]);
      ativos = ativos.filter((j) => cs[j].fim > a);
      if (ativos.length) ts.push({ q: a + Math.floor((b - a) / 2), dura: b - a, quem: ativos.slice(), peso: ativos.reduce((s, j) => s + cs[j].chute, 0) });
    }
    const r = [], visto = new Set(), sobra = ts.slice().sort((a, b) => b.peso - a.peso || b.dura - a.dura);
    for (const t of sobra) if (r.length < max && t.quem.some((j) => !visto.has(j))) { r.push(t); t.quem.forEach((j) => visto.add(j)); }
    for (const t of sobra.sort((a, b) => b.dura - a.dura)) if (r.length < max && !r.includes(t)) r.push(t);
    return r.sort((a, b) => a.q - b.q);
  }

  // medidos: [{ quem: [índices], ms }]. Devolve quanto cada clipe custa num quadro, em ms.
  function culpa(cs, medidos) {
    const base = Math.min(...medidos.map((m) => m.ms)) * .8;  // abrir e gravar o arquivo: existe em todo quadro
    const chutes = medidos.reduce((s, m) => s + m.quem.reduce((a, j) => a + cs[j].chute, 0), 0), total = medidos.reduce((s, m) => s + Math.max(0, m.ms - base), 0);
    const k = chutes ? total / chutes : 0, v = cs.map((c) => c.chute * k);
    // Cada volta reparte de novo o que foi medido, na proporção do que se acha agora: um clipe caro puxa para cima todo quadro em que
    // está, e o vizinho que também aparece em quadros leves é inocentado. A soma sempre dá o tempo medido.
    for (let volta = 0; volta < 40; volta++) {
      const soma = cs.map(() => 0), vezes = cs.map(() => 0);
      for (const m of medidos) { const t = m.quem.reduce((s, j) => s + v[j], 0); if (t > 0) for (const j of m.quem) { soma[j] += Math.max(0, m.ms - base) * v[j] / t; vezes[j]++; } }
      cs.forEach((c, j) => { if (vezes[j]) v[j] = soma[j] / vezes[j]; });
    }
    return v;
  }

  // Os que mais pesam. O total de um clipe é o custo de um quadro vezes a duração: é o que se sente ao tocar e ao exportar.
  // diz(texto): no idioma da janela. O nome dos efeitos já vem do Premiere.
  function resumo(cs, v, quantos = 8, diz = (t) => t) {
    const total = cs.map((c, i) => v[i] * (c.fim - c.ini)), tudo = total.reduce((a, b) => a + b, 0) || 1, maior = Math.max(...v, 1e-9);
    const clipes = cs.map((c, i) => ({ i, ms: v[i], barra: v[i] / maior, parte: total[i] / tudo, motivo: partes(c).filter((p) => p[0]).slice(0, 2).map((p) => (p[2] ? p[0] : diz(p[0]))).join(diz(' e ')) }))
      .filter((x) => x.ms >= 1).sort((a, b) => b.ms - a.ms || b.parte - a.parte).slice(0, quantos);
    const ef = new Map();
    cs.forEach((c, i) => { for (const [nome, p, efeito] of partes(c)) if (efeito) { const e = ef.get(nome) || { nome, n: 0, parte: 0 }; e.n++; e.parte += total[i] * p / c.chute / tudo; ef.set(nome, e); } });
    return { clipes, efeitos: [...ef.values()].filter((e) => e.parte >= .01).sort((a, b) => b.parte - a.parte).slice(0, 4) };
  }
  const api = { partes, chute, pontos, culpa, resumo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.PesoContas = api;
})(typeof window !== 'undefined' ? window : globalThis);
