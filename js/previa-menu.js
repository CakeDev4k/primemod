// A tela do mod Menus: o menu como vai ficar, mudando a cada escolha, e um desenho ao lado do nome de cada opção.
// As contas de cor são as do mod.cpp (ler o Visual); mudou lá, muda aqui.
'use strict';
(function (raiz) {
  const COR = { e: [255, 138, 128], c: [144, 184, 255], t: [255, 202, 104], i: [126, 217, 160], m: [201, 164, 255], p: [255, 112, 112], o: [176, 176, 182] };
  const T = { corta: 'M6 6l13 12M6 18L19 6M4 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M4 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0', copia: 'M9 9h11v11H9zM15 9V4H4v11h5', lixo: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', aninha: 'M4 4h16v16H4zM9 9h6v6H9z', nome: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
    tempo: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 7v5l3 2', imagem: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4', midia: 'M4 5h16v14H4zM10 9l5 3-5 3z', peca: 'M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5zM13 13h6v6h-6z', mais: 'M4 12h2M11 12h2M18 12h2', seta: 'M9 6l6 6-6 6' };
  const svg = (d, caixa) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', caixa || '0 0 24 24'); s.setAttribute('class', 'svg'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = d; return s; };
  const mistura = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), rgb = (c) => 'rgb(' + c.join(',') + ')', luz = (c) => (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000;
  const lerCor = (t) => (/^#[0-9a-f]{6}$/i.test(t || '') ? [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16)) : null);

  // [assunto, desenho, nome, 1 abre outro | 2 apagado]; 0 é uma linha; ['#', assunto, nome] é um título. Os nomes são os do Premiere.
  const N = { corta: ['e', 'corta', 'Cut'], copia: ['e', 'copia', 'Copy'], limpa: ['e', 'lixo', 'Clear'], aninha: ['c', 'aninha', 'Nest...'], nome: ['c', 'nome', 'Rename...'], tempo: ['t', 'tempo', 'Speed/Duration...'], quadro: ['t', 'imagem', 'Add Frame Hold'], cena: ['t', 'corta', 'Scene Detection'], original: ['m', 'midia', 'Edit Original'] };
  const apagado = (nome) => ['o', '', nome, 2];
  const MENUS = {
    normal: [[N.corta, N.copia, apagado('Paste Attributes...'), N.limpa, 0, N.original, apagado('Restore Unrendered'), 0, N.aninha, N.tempo]],
    resumo: [[N.corta, N.copia, N.limpa, 0, N.aninha, N.nome, N.tempo, 0, ['p', 'peca', 'PrimeMod', 1], ['o', 'mais', 'Mais', 1]]],
    grupos: [[N.corta, N.copia, N.limpa, 0, ['c', 'aninha', 'Clipe', 1], ['t', 'tempo', 'Tempo', 1], ['i', 'imagem', 'Imagem', 1], ['m', 'midia', 'Mídia', 1]]],
    colunas: [[['#', 'e', 'Editar'], N.corta, N.copia, N.limpa, ['#', 'c', 'Clipe'], N.aninha, N.nome], [['#', 't', 'Tempo'], N.tempo, N.quadro, ['#', 'i', 'Imagem'], ['i', 'imagem', 'Scale to Frame'], ['i', 'imagem', 'Set to Frame']], [['#', 'm', 'Mídia'], N.original, ['m', 'midia', 'Reveal in Project'], ['#', 'p', 'PrimeMod'], ['p', 'peca', 'Alinhar'], ['p', 'peca', 'Colorir por tipo']]],
  };

  function criar(valores) {
    const { el } = raiz.Base, v = valores, fundo = lerCor(v.fundo) || [31, 31, 31], claro = luz(fundo) > 140, texto = claro ? [24, 24, 27] : [236, 236, 238];
    const sobre = lerCor(v.destaque) || mistura(fundo, texto, .13), t = el('div', 'menu-palco'), org = MENUS[v.organizar] ? v.organizar : 'resumo';
    t.setAttribute('aria-hidden', 'true');
    const tinta = (q) => rgb(v.icones === 'cinza' ? mistura(fundo, texto, .7) : claro ? mistura(COR[q], [0, 0, 0], .45) : COR[q]);
    const linha = (i, aceso) => {
      if (!i) { const s = el('i', 'menu-traco'); s.style.background = rgb(mistura(fundo, texto, .14)); return s; }
      if (i[0] === '#') { const s = el('div', 'menu-linha menu-titulo', i[2]); s.style.color = rgb(claro ? mistura(COR[i[1]], [0, 0, 0], .45) : COR[i[1]]); return s; }
      const s = el('div', 'menu-linha' + (aceso ? ' aceso' : '') + (i[3] === 2 ? ' apagado' : ''));
      if (v.icones !== 'nao') { const d = svg(i[1] ? '<path d="' + T[i[1]] + '"/>' : ''); d.style.color = tinta(i[0]); s.append(d); }
      s.append(el('span', 'cresce', i[2]));
      if (i[3] === 1) s.append(svg('<path d="' + T.seta + '"/>'));
      return s;
    };
    const janela = (colunas, aceso, classe) => {
      const m = el('div', 'menu-janela ' + (classe || ''));
      m.style.background = rgb(fundo); m.style.color = rgb(texto); m.style.borderColor = rgb(mistura(fundo, texto, .22)); m.style.borderRadius = { reta: '0', pouco: '4px' }[v.borda] || '9px';
      m.style.setProperty('--alto', { compacto: '18px', folgado: '25px' }[v.tamanho] || '21px'); m.style.setProperty('--sobre', rgb(sobre)); m.style.setProperty('--sobre-texto', luz(sobre) > 150 ? '#121214' : '#fff');
      colunas.forEach((c, k) => { const d = el('div', 'menu-coluna'); c.filter((i) => v.esconder !== 'true' || !i || i[3] !== 2).forEach((i) => d.append(linha(i, !k && i && i[2] === aceso))); m.append(d); });
      return m;
    };
    if (org === 'grupos') t.append(janela(MENUS.grupos, 'Tempo'), janela([[N.tempo, N.quadro, N.cena]], '', 'menu-dentro'));
    else t.append(janela(MENUS[org], 'Copy', org === 'colunas' ? 'menu-largo' : ''));
    return t;
  }

  // Um desenho por escolha: [chave][valor]. Retângulos de 1 px de traço, na cor do texto do botão.
  const barras = (x, w, ys) => ys.map((y) => `<path d="M${x} ${y}h${w}"/>`).join(''), moldura = (r) => `<rect x="3" y="3" width="26" height="18" rx="${r}"/>`, pinta = (c, y) => `<circle cx="7" cy="${y}" r="1.9" fill="${c}" stroke="none"/>`;
  const DESENHOS = {
    organizar: { normal: moldura(2) + barras(7, 18, [6.5, 9.2, 11.9, 14.6, 17.3]), resumo: moldura(2) + barras(7, 18, [8, 12, 16]), grupos: '<rect x="3" y="3" width="14" height="18" rx="2"/><rect x="17" y="9" width="12" height="10" rx="2"/>' + barras(6, 8, [8, 12, 16]) + barras(20, 6, [12.5, 15.5]), colunas: moldura(2) + '<path d="M11.700 3v18M20.300 3v18"/>' + barras(5.5, 3.5, [8, 12, 16]) + barras(14.2, 3.5, [8, 12, 16]) + barras(23, 3.5, [8, 12, 16]) },
    tamanho: { compacto: barras(6, 20, [8, 12, 16]), medio: barras(6, 20, [6, 12, 18]), folgado: barras(6, 20, [3, 12, 21]) },
    borda: { reta: '<path d="M7 21V4h19"/>', pouco: '<path d="M7 21V8q0-4 4-4h15"/>', redonda: '<path d="M7 21v-5Q7 4 19 4h7"/>' },
    icones: { cor: pinta('#ff8a80', 5) + pinta('#ffca66', 12) + pinta('#7ed9a0', 19) + barras(12, 14, [5, 12, 19]), cinza: pinta('#8e8e96', 5) + pinta('#8e8e96', 12) + pinta('#8e8e96', 19) + barras(12, 14, [5, 12, 19]), nao: barras(6, 20, [5, 12, 19]) },
  };
  const desenho = (chave, valor) => { const d = (DESENHOS[chave] || {})[valor]; return d ? svg(d, '0 0 32 24') : null; };
  raiz.PreviaMenu = { ID: 'premiere-menus', criar, desenho };
})(window);
