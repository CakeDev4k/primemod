// O que o painel sabe dos mods, sem nada de tela (testado em testes/).
'use strict';
(function (raiz) {
  const cor = (chave, nome, dica, opcional) => ({ tipo: 'cor', chave: 'customTheme.' + chave, nome, dica, opcional: !!opcional, so: ['palette', 'custom'] });
  const liga = (chave, nome, dica) => ({ tipo: 'liga', chave, nome, dica });
  const CATALOGO = [
    { id: 'premiere-pro-theme', nome: 'Tema', resumo: 'Cores do Premiere', opcoes: [
      { tipo: 'paleta', chave: 'palette', nome: 'Paleta', padrao: 'onyx' },
      { tipo: 'titulo', nome: 'Fundos', so: ['palette', 'custom'] },
      cor('base', 'Fundo mais escuro', 'O que fica atrás de tudo'),
      cor('panel', 'Painéis', 'Painéis, barra de título e barra de menus'),
      cor('surface', 'Superfícies', 'O tom do meio: faixas e áreas internas'),
      cor('raised', 'Botões e campos', 'O que aparece por cima dos painéis'),
      cor('border', 'Bordas', 'Divisórias e contornos'),
      cor('monitor', 'Em volta do vídeo', 'A faixa em volta da imagem nos monitores. Precisa de "Faixa dos monitores" ligada', true),
      { tipo: 'titulo', nome: 'Texto e destaque', so: ['palette', 'custom'] },
      cor('text', 'Texto', 'Texto dos menus e da barra de título'),
      cor('disabledText', 'Texto apagado', 'Itens de menu desligados', true),
      cor('accent', 'Item sob o mouse', 'Fundo do item de menu apontado', true),
      cor('highlight', 'Destaque', 'Entra no lugar do azul: agulha, faixas ativas, seleção e ferramenta em uso', true),
      { tipo: 'titulo', nome: 'Ajustes' },
      { tipo: 'faixa', chave: 'strength', nome: 'Intensidade', padrao: '100', min: 0, max: 100, un: '%', dica: 'Quanto da paleta cobre a cor original' },
      { tipo: 'faixa', chave: 'ceiling', nome: 'Até que brilho escurecer', padrao: '28', min: 5, max: 60, un: '%', dica: 'Acima disso a cor original fica. Alto demais apaga textos cinza' },
      liga('highlight', 'Trocar o azul do Premiere', 'Usa o destaque da paleta no lugar do azul'),
      liga('dvauiHook', 'Painéis e timeline', 'A parte principal do tema'),
      liga('brushHook', 'Preenchimentos diretos', 'Desligue se algum painel aparecer pintado errado'),
      liga('menuHook', 'Menus', 'Barra File/Edit/Clip e os menus que abrem dela'),
      liga('nativeDarkMode', 'Janelas do sistema', 'Barra de título e caixas de diálogo escuras'),
      liga('gdiHook', 'Partes antigas', 'Áreas que o Premiere ainda desenha do jeito antigo'),
      liga('monitorBand', 'Faixa dos monitores', 'Mexe no desenho pela placa de vídeo. É a primeira a desligar se um monitor falhar'),
      liga('uxpPanels', 'Painéis novos', 'Texto, Importar, Exportar e Início. Só muda no que abrir depois'),
    ] },
    { id: 'premiere-curvas', nome: 'Curvas', resumo: 'Gráfico dentro do Effect Controls', opcoes: [
      { tipo: 'cor', chave: 'destaque', nome: 'Destaque', dica: 'Agulha, seleção e botão do gráfico. No automático, segue o Tema', opcional: true },
      liga('inteiro', 'Ocupar o painel inteiro', 'O gráfico cobre também a lista de efeitos. O botão de curva abre e fecha'),
      { tipo: 'escolha', chave: 'botao', nome: 'Lugar do botão', padrao: 'baixo', dica: 'O botão de curva que abre e fecha o gráfico. F1 faz o mesmo', valores: [['baixo', 'Embaixo'], ['cima', 'Em cima']] },
      liga('travar', 'Travar o Transform do Parent', 'Marca o efeito e não deixa mexer nele enquanto o clipe segue um pai. O botão Soltar destrava'),
    ] },
    { id: 'premiere-timeline-leve', nome: 'Timeline leve', resumo: 'Rolagem e zoom mais rápidos em sequências pesadas', opcoes: [
      { tipo: 'escolha', chave: 'modo', nome: 'Modo', padrao: 'pular', dica: 'Conferir não acelera: compara cada pedido com o Windows e serve para achar erro', valores: [['pular', 'Rápido'], ['conferir', 'Conferir']] },
      liga('juntar', 'Juntar giros da roda', 'Se a roda gira mais rápido que o Premiere desenha, os giros em fila viram um passo só, com a mesma distância. Só vale no modo Rápido'),
    ] },
    { id: 'premiere-memoria-leve', nome: 'Memória leve', resumo: 'Menos RAM parada e menos engasgos', opcoes: [
      liga('religar', 'Desfazer limpezas de RAM', 'Programas que "limpam" a memória esvaziam o Premiere no meio da edição. O mod devolve na hora o que estava em uso'),
      liga('dormir', 'Adormecer o que está parado', 'Painéis sem uso e o After que o Premiere abre escondido soltam a RAM. Acordam sozinhos quando usados'),
    ] },
    { id: 'premiere-arrastar-faixas', nome: 'Arrastar nas faixas', resumo: 'Liga e desliga vários botões da timeline de uma vez, clicando e arrastando', opcoes: [] },
    { id: 'premiere-aninhar', nome: 'Aninhar como no After', resumo: 'A janela do Pré-compor: deixar os atributos no clipe ou mover tudo para dentro. E, no Remove Attributes, um botão que tira só o Parent', opcoes: [] },
    { id: 'premiere-duplicar-sequencia', nome: 'Duplicar sequência e nest', resumo: 'No menu do painel da timeline, e no botão direito de um nest', opcoes: [
      { tipo: 'liga', chave: 'abrir', nome: 'Abrir a cópia', dica: 'Abre a sequência duplicada na timeline', padrao: 'true', painel: true },
      { tipo: 'liga', chave: 'dentro', nome: 'Duplicar os nests de dentro', dica: 'Ao duplicar um nest, copia também os que estão dentro dele. Desligado, eles continuam os mesmos do original', padrao: 'true', painel: true },
    ] },
  ];
  const PAINEIS = [
    { id: 'com.threshold.modspremiere.vinculos', nome: 'Parenting', resumo: 'Um clipe segue o movimento de outro' },
  ];
  const RAIZ = 'HKCU\\Software\\ThresholdMods';
  const WINDHAWK = 'HKLM\\SOFTWARE\\Windhawk\\Engine\\Mods';

  // Saída do `reg query /s` -> { subchave: { nome: valor } }, sem o caminho da raiz.
  function lerReg(texto, base) {
    const r = {};
    let atual = null;
    for (const l of String(texto).split(/\r?\n/)) {
      if (/^HKEY_/.test(l)) {
        const i = l.toLowerCase().indexOf(base.toLowerCase());
        atual = i < 0 ? null : (r[l.slice(i + base.length).replace(/^\\/, '')] = {});
        continue;
      }
      const m = atual && /^ {4}(.+?) {4}REG_(\w+)(?: {4}(.*))?$/.exec(l);
      if (m) atual[m[1]] = m[2] === 'DWORD' ? parseInt(m[3], 16) : m[3] || '';
    }
    return r;
  }

  // Conteúdo de um .reg com tudo de uma vez: { 'Config\\x': { nome: valor } }.
  function escreverReg(mudancas) {
    const e = (s) => String(s).replace(/[\r\n\0]/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    let s = 'Windows Registry Editor Version 5.00\r\n';
    for (const [k, vs] of Object.entries(mudancas)) {
      s += '\r\n[HKEY_CURRENT_USER\\Software\\ThresholdMods\\' + k + ']\r\n';
      for (const [n, v] of Object.entries(vs)) s += '"' + e(n) + '"="' + e(v) + '"\r\n';
    }
    return s;
  }

  // reg: HKCU\Software\ThresholdMods. aberto: pid do Premiere deste painel, ou ''.
  function montar(reg, padroes, versao, aberto) {
    return CATALOGO.map((c) => {
      const cfg = reg['Config\\' + c.id] || {}, op = reg['Config\\' + c.id + '\\Opcoes'] || {}, st = reg[c.id] || {};
      const m = { id: c.id, nome: c.nome, resumo: c.resumo, ligado: cfg.Ligado === '1', valores: {}, aviso: '', acao: '', nota: '' };
      for (const o of c.opcoes) {
        if (!o.chave) continue;
        const p = (padroes[c.id] || {})[o.chave];
        m.valores[o.chave] = op[o.chave] !== undefined ? op[o.chave] : p !== undefined ? p : o.padrao || '';
      }
      if (!m.ligado) return m;
      const e = aberto && String(st.Pid) === String(aberto) ? st.Motor : '';
      if (e === 'windhawk') { m.aviso = 'Ainda ligado pelo Windhawk'; m.acao = 'windhawk'; }
      else if (e === 'seguro') { m.aviso = 'Desligado por segurança: o Premiere fechou logo depois de carregá-lo'; m.acao = 'religar'; }
      else if (e === 'versao') m.aviso = 'Não funciona no Premiere ' + (versao || 'aberto');
      else if (e === 'recusado' || e === 'erro') m.aviso = 'Não conseguiu carregar neste Premiere';
      const n = e === 'ligado' ? Number(st.Desfeitas) || 0 : 0;
      if (n) m.nota = n === 1 ? '1 limpeza de RAM desfeita' : n + ' limpezas de RAM desfeitas';
      return m;
    });
  }

  const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
  // "#F00", "ff0000" e "#FF0000FF" viram "#FF0000"; o que não é cor vira ''.
  function normalizarCor(t) {
    let s = String(t || '').trim().replace(/^#?/, '#');
    if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + s.slice(1).replace(/./g, '$&$&');
    return HEX.test(s) ? s.slice(0, 7).toUpperCase() : '';
  }
  const CORES = ['base', 'panel', 'surface', 'raised', 'border', 'text', 'disabledText', 'accent', 'highlight', 'monitor'];
  const temaTexto = (v) => 'tema:' + CORES.map((c) => (normalizarCor(v['customTheme.' + c]) || '-').replace('#', '')).join(',');
  function lerTema(t) {
    const m = /tema:([0-9A-Fa-f,-]+)/.exec(String(t || '')), p = m ? m[1].split(',') : [];
    if (p.length !== CORES.length) return null;
    const r = {};
    for (let i = 0; i < p.length; i++) {
      const c = p[i] === '-' ? '' : normalizarCor(p[i]);
      if (p[i] !== '-' && !c) return null;
      r['customTheme.' + CORES[i]] = c;
    }
    return r;
  }

  // Primeira vez: leva o que já estava escolhido no Windhawk.
  function doWindhawk(wh) {
    const r = {};
    for (const c of CATALOGO) {
      const k = wh['local@' + c.id] || wh[c.id], s = wh['local@' + c.id + '\\Settings'] || wh[c.id + '\\Settings'] || {};
      r['Config\\' + c.id] = { Ligado: k && k.Disabled !== 1 ? '1' : '0' };
      const ops = {};
      for (const o of c.opcoes) {
        if (!o.chave || s[o.chave] === undefined) continue;
        const v = s[o.chave];
        ops[o.chave] = o.tipo === 'liga' ? (Number(v) ? 'true' : 'false') : o.tipo === 'cor' ? normalizarCor(v) : String(v);
      }
      if (ops.modo === 'desligado') ops.modo = 'pular';
      if (Object.keys(ops).length) r['Config\\' + c.id + '\\Opcoes'] = ops;
    }
    return r;
  }
  const ligadoNoWindhawk = (wh) => ['premiere-timeline-leve', 'premiere-pro-theme', 'premiere-medidor-timeline']
    .some((id) => [wh['local@' + id], wh[id]].some((k) => k && k.LibraryFileName && k.Disabled !== 1));

  const api = { CATALOGO, PAINEIS, RAIZ, WINDHAWK, CORES, lerReg, escreverReg, montar, normalizarCor, temaTexto, lerTema, doWindhawk, ligadoNoWindhawk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Mods = api;
})(typeof window !== 'undefined' ? window : globalThis);
