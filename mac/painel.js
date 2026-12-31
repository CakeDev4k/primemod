// O painel PrimeMod do Mac. No Windows os mods entram nos menus e nos painéis do Premiere por DLL, o que não existe aqui; então cada ação é
// um botão. Quem trabalha é o agente escondido (mac/agente.js), com os mesmos scripts dos mods.
'use strict';
(function () {
  const { t: tr, el, dica, recado, $, cep } = Base, MODS = window.CATALOGO || [], icone = Icones.icone;
  for (const m of MODS) Idioma.por(m.idiomas);
  Idioma.por(window.TEXTOS_MAC);
  Idioma.usar(Idioma.de(JSON.parse(cep.getHostEnvironment()).appUILocale));
  document.documentElement.lang = Idioma.qual();
  const doMod = (id) => MODS.find((m) => m.id === 'premiere-' + id) || { id: 'premiere-' + id, opcoes: [] };
  const dela = (tag, classe, texto) => { const x = el(tag, classe); x.textContent = texto; return x; }; // nome de clipe não se traduz

  let ocupado = false, E = null; // E: o último estado do agente
  const presos = [];             // [botão, assunto]: param quando o agente trabalha, ou quando este Premiere não serve
  const pintam = [];             // o que se redesenha quando o estado muda
  function desenhar() {
    for (const [b, id] of presos) b.disabled = ocupado || !E || !!(E.faltas || {})[id];
    const v = $('#volta');
    v.hidden = !(E && E.volta); v.disabled = ocupado;
    if (E && E.volta) { v.textContent = tr('Desfazer'); v.title = tr(E.volta); }
    if (E) for (const f of pintam) f(E);
  }
  function chegou(e) {
    if (e.recado) recado(e.recado.texto, e.recado.ruim ? 'ruim' : 'bom');
    if (!E && !e.versao) return; // pedaço de estado antes do primeiro inteiro
    E = Object.assign({}, E, e); desenhar();
  }
  const pede = Elo.chamar(chegou, '.mac');
  // depois(resposta): o que fazer com os dados. O recado é o que o agente disse, ou "Pronto".
  async function fazer(d, depois) {
    if (ocupado) return;
    ocupado = true; desenhar(); recado('Trabalhando…');
    try {
      const r = await pede('faz', d);
      E = Object.assign({}, E, r.estado);
      if (depois) depois(r.dados || {});
      recado(r.texto || (depois ? '' : 'Pronto'), 'bom');
    } catch (e) { recado(e.message, 'ruim'); }
    ocupado = false; desenhar();
  }
  async function opcao(mod, chave, valor) { try { chegou(await pede('opcao', { mod, chave, valor })); } catch (e) { recado(e.message, 'ruim'); } }

  // ------------------------------------------------------------ peças
  const tela = $('#tela'), abertos = (() => { try { return JSON.parse(localStorage.getItem('abertos')) || {}; } catch (e) { return {}; } })();
  function lembrar(d, id) {
    d.open = !!abertos[id];
    d.addEventListener('toggle', () => { abertos[id] = d.open; try { localStorage.setItem('abertos', JSON.stringify(abertos)); } catch (e) { /* abre fechado da próxima vez */ } });
  }
  function grupo(nome) { tela.append(el('h2', '', nome)); }
  // assunto: a chave de faltas (mac/agente.js) que diz por que este cartão não serve aqui.
  function cartao(id, nome, desenho, ajuda, assunto, ...dentro) {
    const d = el('details', 'cartao'), s = el('summary'), c = el('div', 'dentro'), motivo = el('p', 'motivo'), sinal = el('span', 'estado');
    d.id = 'c-' + id; motivo.hidden = true;
    s.append(icone(desenho), el('b', '', nome));
    if (ajuda) { const a = dica(ajuda); a.addEventListener('click', (e) => e.preventDefault()); s.append(a); }
    s.append(sinal); c.append(motivo, ...dentro); d.append(s, c); tela.append(d); lembrar(d, id);
    if (assunto) pintam.push((e) => { const f = (e.faltas || {})[assunto] || ''; motivo.textContent = tr(f); motivo.hidden = !f; sinal.textContent = ''; });
    return d;
  }
  function botao(texto, assunto, d, classe) {
    const b = el('button', 'menor' + (classe ? ' ' + classe : ''), texto);
    b.onclick = () => fazer(typeof d === 'function' ? d() : d);
    presos.push([b, assunto]);
    return b;
  }
  const dupla = (...l) => { const d = el('div', 'dupla'); d.append(...l); return d; };
  const fileira = (...l) => { const d = el('div', 'fileira'); d.append(...l); return d; };
  function escolha(valores, atual) { const s = el('select'); for (const [v, n] of valores) { const o = el('option', '', n); o.value = v; s.append(o); } if (atual !== undefined) s.value = atual; return s; }
  function chave(ligada, muda, nome) { const b = el('button', 'chave'); b.setAttribute('role', 'switch'); b.setAttribute('aria-label', tr(nome)); b.setAttribute('aria-checked', String(ligada)); b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); muda(v); }; return b; }
  // As opções de um mod, como o mod.json as descreve. so: quais.
  function opcoes(id, so) {
    const m = doMod(id), r = [];
    for (const o of m.opcoes) {
      if (!o.chave || (so && !so.includes(o.chave))) continue;
      const l = el('div', 'linha'), n = el('span', 'cresce', o.nome);
      if (o.dica) n.append(dica(o.dica));
      let c, poe;
      if (o.tipo === 'liga') { c = chave(false, (v) => opcao(m.id, o.chave, v), o.nome); poe = (v) => c.setAttribute('aria-checked', String(v === 'true')); }
      else if (o.tipo === 'escolha') { c = escolha(o.valores); c.setAttribute('aria-label', tr(o.nome)); c.onchange = () => opcao(m.id, o.chave, c.value); poe = (v) => { if (document.activeElement !== c) c.value = v; }; }
      else { c = el('input', 'caixa'); c.type = 'number'; c.min = o.min; c.max = o.max; c.setAttribute('aria-label', tr(o.nome)); c.onchange = () => { c.value = Math.max(o.min, Math.min(o.max, Number(c.value) || o.min)); opcao(m.id, o.chave, c.value); }; poe = (v) => { if (document.activeElement !== c) c.value = v; }; }
      pintam.push((e) => { const v = ((e.opcoes || {})[m.id] || {})[o.chave]; if (v !== undefined) poe(v); });
      l.append(n, c); if (o.un) l.append(dela('small', '', o.un.trim())); r.push(l);
    }
    return r;
  }
  function desenho(...ds) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'svg');
    for (const d of ds) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); }
    return s;
  }
  const comDesenho = (b, nome, ...ds) => { b.append(desenho(...ds)); b.title = tr(nome); b.setAttribute('aria-label', tr(nome)); return b; };

  // ------------------------------------------------------------ movimento
  tela.insertBefore(el('h2', '', 'Movimento'), tela.firstChild);
  $('#c-parent summary').prepend(icone('elo')); lembrar($('#c-parent'), 'parent');
  $('#mais-parent').append(botao('Tirar o Parent dos selecionados', 'parent', { acao: 'parent-tirar' }));
  cartao('null', 'Null de controle', 'nulo', 'Cria um clipe invisível acima dos selecionados, e eles passam a seguir o movimento dele. A imagem do null fica ao lado do projeto', 'null',
    botao('Criar null para os selecionados', 'null', { acao: 'null' }, 'largo'));
  const grade = el('div', 'ancoras'), LUGARES = ['Âncora no alto, à esquerda', 'Âncora no alto', 'Âncora no alto, à direita', 'Âncora à esquerda', 'Âncora no meio', 'Âncora à direita', 'Âncora embaixo, à esquerda', 'Âncora embaixo', 'Âncora embaixo, à direita'];
  LUGARES.forEach((nome, i) => { const b = botao('', 'ancora', { acao: 'ancora', x: i % 3 / 2, y: Math.floor(i / 3) / 2 }); b.className = ''; b.title = tr(nome); b.setAttribute('aria-label', b.title); grade.append(b); });
  cartao('ancora', 'Ponto de âncora', 'ferramentas', 'Muda a âncora dos clipes selecionados, e a imagem fica onde está. O Ctrl+Z do Premiere não desfaz isto: use o Desfazer deste painel', 'ancora', grade);
  const alinha = (acao, nome, ...ds) => comDesenho(botao('', 'alinhar', { acao: 'alinhar', jeito: acao }), nome, ...ds);
  cartao('alinhar', 'Alinhar e distribuir', 'alinhar', 'Vale para os clipes selecionados, no ponto da agulha. O Ctrl+Z do Premiere não desfaz isto: use o Desfazer deste painel', 'alinhar',
    fileira(alinha('esq', 'Encostar à esquerda', 'M4 3.500v17', 'M7.500 6.500H20v4H7.500z', 'M7.500 13.500H15v4H7.500z'), alinha('meio-x', 'Centralizar na horizontal', 'M12 3v18', 'M5 6.500h14v4H5z', 'M8 13.500h8v4H8z'), alinha('dir', 'Encostar à direita', 'M20 3.500v17', 'M4 6.500h12.500v4H4z', 'M9 13.500h7.500v4H9z'),
      alinha('topo', 'Encostar no alto', 'M3.500 4h17', 'M6.500 7.500h4V20h-4z', 'M13.500 7.500h4V15h-4z'), alinha('meio-y', 'Centralizar na vertical', 'M3 12h18', 'M6.500 5h4v14h-4z', 'M13.500 8h4v8h-4z'), alinha('base', 'Encostar embaixo', 'M3.500 20h17', 'M6.500 4h4v12.500h-4z', 'M13.500 9h4v7.500h-4z'),
      alinha('tela', 'Centralizar na tela', 'M3.500 5h17v14h-17z', 'M9 9.500h6v5H9z'), alinha('espaco-x', 'Mesmo espaço na horizontal', 'M4 4v16', 'M20 4v16', 'M9.500 7h5v10h-5z'), alinha('espaco-y', 'Mesmo espaço na vertical', 'M4 4h16', 'M4 20h16', 'M7 9.500h10v5H7z')),
    ...opcoes('alinhar'));

  // ------------------------------------------------------------ timeline
  grupo('Timeline');
  const copias = opcoes('duplicar-sequencia');
  cartao('duplicar', 'Duplicar sequência e nest', 'duplicar', 'O nest duplicado troca só a origem do clipe selecionado: corte, efeitos e keyframes ficam como estão', 'duplicar',
    dupla(botao('Duplicar sequência', 'duplicar', { acao: 'duplicar' }), botao('Duplicar nest', 'duplicar', { acao: 'duplicar-nest' })), ...copias);
  const nome = el('input', 'caixa'), abrir = chave(false, () => {}, 'Abrir a sequência nova'), linhaAbrir = el('div', 'linha');
  nome.type = 'text'; nome.placeholder = tr('Nome da sequência nova'); nome.setAttribute('aria-label', nome.placeholder); nome.maxLength = 120;
  linhaAbrir.append(el('span', 'cresce', 'Abrir a sequência nova'), abrir);
  cartao('aninhar', 'Aninhar deixando os efeitos fora', 'aninhar', 'Um clipe de vídeo ou imagem vira nest, e o movimento, os efeitos e os keyframes continuam no clipe de fora. Vários clipes, texto e template: use o Nest do próprio Premiere', 'aninhar',
    nome, linhaAbrir, botao('Aninhar o clipe selecionado', 'aninhar', () => ({ acao: 'aninhar', nome: nome.value, abrir: abrir.getAttribute('aria-checked') === 'true' }), 'largo'));
  cartao('desfazer-nest', 'Desfazer nest', 'desfazer-nest', 'No Mac só funciona no nest que guarda um arquivo só, inteiro e sem mudança nele. Os outros precisam de comandos que só existem no Windows', 'desfazer-nest',
    botao('Desfazer o nest selecionado', 'desfazer-nest', { acao: 'desfazer-nest' }, 'largo'));
  let lado = 'audio';
  const lados = el('div', 'grupo'), doLado = [['audio', 'Áudio'], ['video', 'Vídeo']].map(([v, n]) => { const b = el('button', v === lado ? 'ativo' : '', n); b.onclick = () => { lado = v; doLado.forEach((x) => { x.className = x === b ? 'ativo' : ''; }); }; lados.append(b); return b; });
  const andar = (n) => { const b = botao('', 'jl', () => ({ acao: 'jl', lado, n })); b.textContent = (n > 0 ? '+' : '−') + Math.abs(n); b.setAttribute('aria-label', tr(n > 0 ? 'Corte para a frente' : 'Corte para trás') + ' ' + Math.abs(n)); return b; };
  cartao('jl', 'J-Cut e L-Cut', 'corte', 'Selecione os dois clipes do corte. O áudio (ou o vídeo) entra antes ou depois, em quadros. Áudio para trás é J-Cut; para a frente, L-Cut. O Ctrl+Z do Premiere não desfaz isto: use o Desfazer deste painel', 'jl',
    lados, fileira(...[-10, -5, -1, 1, 5, 10].map(andar)));
  cartao('colar', 'Colar arquivos', 'colar', 'Copie arquivos no Finder, ou uma imagem de qualquer programa, e cole na agulha. A imagem fica guardada ao lado do projeto', 'colar',
    botao('Colar na agulha', 'colar', { acao: 'colar' }, 'largo'));
  const religar = botao('Religar', 'pausar', { acao: 'religar' });
  const camadas = cartao('camadas', 'Camadas de ajuste', 'nulo', 'Desliga as camadas de ajuste com efeito, para a prévia ficar leve: as selecionadas ou, sem nenhuma, todas. Religue antes de exportar, ou o vídeo sai sem esses efeitos', 'pausar',
    dupla(botao('Pausar', 'pausar', { acao: 'pausar' }), religar));
  pintam.push((e) => { camadas.querySelector('.estado').textContent = e.pausadas ? tr(e.pausadas === 1 ? '1 camada pausada' : e.pausadas + ' camadas pausadas') : ''; religar.className = 'menor' + (e.pausadas ? ' forte' : ''); });

  // ------------------------------------------------------------ texto e efeitos
  grupo('Texto e efeitos');
  const presets = TextoPresets.lista.map((p, i) => ({ i, nome: p.nome, tipo: p.tipo }));
  const doTipo = (tipo, titulo, oque) => { const s = escolha(presets.filter((p) => p.tipo === tipo).map((p) => [p.i, p.nome])), d = el('div', 'junto'); s.setAttribute('aria-label', tr(titulo)); d.append(s, botao('Pôr', 'texto', () => ({ acao: 'texto', oque, n: s.value }))); const w = el('div'); w.append(el('small', '', titulo), d); return w; };
  cartao('texto', 'Texto animado', 'linhas', 'Anima as letras do clipe de texto selecionado. Precisa do efeito Text Motion instalado', 'texto',
    doTipo('entrada', 'Entrada', 'entra'), doTipo('entrada', 'Saída', 'sai'), doTipo('continuo', 'Contínuo', 'continuo'), doTipo('quique', 'Quique', 'quique'), botao('Tirar a animação', 'texto', { acao: 'texto', oque: 'tirar' }, 'largo'));
  cartao('puppet', 'Puppet', 'alfinete', 'Com o Puppet Prime escolhido no Effect Controls: clicar no monitor cria um pino, arrastar move, e Option + clique tira. Precisa do efeito Puppet Prime instalado', 'puppet',
    botao('Pôr o Puppet no clipe', 'puppet', { acao: 'puppet-por' }, 'largo'), botao('Ligar o cronômetro dos pinos', 'puppet', { acao: 'puppet-animar' }, 'largo'));

  const props = el('select'), conta = el('textarea', 'caixa'), poe = botao('Aplicar', 'expressoes', () => ({ acao: 'expressao-por', p: lista[props.value], texto: conta.value }), 'forte'), tira = botao('Tirar', 'expressoes', () => ({ acao: 'expressao-tirar', p: lista[props.value] }));
  let lista = [], quanto = 10;
  props.setAttribute('aria-label', tr('Propriedade')); conta.setAttribute('aria-label', tr('Expressão')); conta.spellcheck = false; conta.maxLength = 4000;
  const ver = () => { if (lista[props.value]) fazer({ acao: 'expressao-ver', p: lista[props.value] }, (d) => { conta.value = d.texto || ''; quanto = d.quanto || 10; }); };
  props.onchange = ver;
  const lerClipe = botao('Ler o clipe selecionado', 'expressoes', {}, 'largo');
  lerClipe.onclick = () => fazer({ acao: 'propriedades' }, (d) => {
    lista = d.l || []; props.textContent = ''; conta.value = '';
    let efeito = null, g = null;
    lista.forEach((p, i) => {
      const e = p.efeito + (p.total > 1 ? ' ' + (p.vez + 1) : '');
      if (e !== efeito) { efeito = e; g = document.createElement('optgroup'); g.label = e; props.append(g); }
      const o = dela('option', '', p.nome + (p.iguais > 1 ? ' ' + (p.qual + 1) : '') + (p.mexe ? ' •' : '')); o.value = i; g.append(o);
    });
    editor.hidden = !lista.length;
    if (lista.length) setTimeout(ver, 0);
  });
  // Os mesmos do menu do Windows (mods/premiere-expressoes/mod.cpp).
  const PRONTAS = [['Tremer', () => 'wiggle(3, ' + quanto + ')'], ['Tremer em saltos', () => 'posterizeTime(8);\nwiggle(8, ' + quanto + ')'], ['Repetir a animação', () => 'loopOut("cycle")'], ['Repetir em vai e volta', () => 'loopOut("pingpong")'], ['Repetir somando', () => 'loopOut("offset")'], ['Quicar no fim', () => 'quicar(15)']];
  const editor = el('div', 'editor'); editor.hidden = true;
  editor.append(props, fileira(...PRONTAS.map(([n, f]) => { const b = el('button', 'menor', n); b.onclick = () => { conta.value = f(); }; return b; })), conta, dupla(poe, tira));
  cartao('expressoes', 'Expressões', 'expressao', 'O Premiere não calcula expressão: aqui se faz a conta e se gravam keyframes. Esticou o clipe? Aplique de novo. No Mac não dá para trocar keyframes que você já fez, e cor fica de fora', 'expressoes', lerClipe, editor);

  // ------------------------------------------------------------ projeto
  grupo('Projeto');
  cartao('cor', 'Cor automática', 'etiqueta', 'Pinta os itens do painel Projeto pelo tipo. Os clipes que já estão na timeline não mudam de cor no Mac', 'cor',
    ...opcoes('cor-automatica', ['auto']), botao('Colorir tudo o que está no projeto', 'cor', { acao: 'cor-tudo' }, 'largo'), el('h3', '', 'Cores'), ...opcoes('cor-automatica', ['nest', 'ajuste', 'imagem', 'video', 'audio']));
  const medir = botao('Medir a sequência', 'raiox', {}, 'largo'), parar = el('button', 'menor largo', 'Parar'), peso = el('div');
  medir.onclick = () => { recado(''); pede('raiox', { oque: 'medir' }).catch((e) => recado(e.message, 'ruim')); };
  parar.onclick = () => pede('raiox', { oque: 'parar' }).catch(() => {});
  cartao('raiox', 'Raio-X do peso', 'lupa', 'Cronometra alguns quadros e mostra quais clipes e efeitos pesam. Nada do projeto muda', 'raiox', medir, parar, peso, ...opcoes('raio-x'));
  let mostrado = '';
  pintam.push((e) => {
    const r = e.raiox, mede = !!r && r.estado === 'medindo', como = JSON.stringify(r || null);
    medir.hidden = mede; parar.hidden = !mede;
    if (como === mostrado) return;
    mostrado = como; peso.textContent = '';
    if (!r) return;
    if (mede) { peso.append(el('p', 'baixo', r.total ? 'Medindo ' + r.feitos + ' de ' + r.total : 'Lendo a sequência')); return; }
    peso.append(dela('p', r.estado === 'erro' ? 'motivo' : 'baixo', r.texto)); // já vem no idioma
    for (const c of r.clipes) {
      const b = el('button', 'peso'), l = el('span'), barra = el('div', 'barra'), i = el('i');
      l.append(dela('b', '', c.nome), dela('em', '', 'V' + c.faixa + ' · ' + c.ms + ' ms')); i.style.width = Math.max(2, Math.min(100, c.barra)) + '%'; barra.append(i);
      b.append(l, dela('small', '', c.motivo), barra); b.title = tr('Ir ao clipe');
      b.onclick = () => pede('raiox', { oque: 'ir', n: c.n }).catch((x) => recado(x.message, 'ruim'));
      peso.append(b);
    }
    if (r.efeitos.length) peso.append(el('h3', '', 'Efeitos'));
    for (const f of r.efeitos) { const l = el('div', 'linha'); l.append(dela('span', 'cresce', f.nome + ' × ' + f.vezes), dela('output', '', f.parte + '%')); peso.append(l); }
  });
  const so = el('p', 'so-windows', 'Só no Windows');
  so.append(dica('Tema, gestos, arrastar nas faixas, ícones, selos, minimapa, miniaturas, menus, tocar sem parar e os mods de desempenho mudam o Premiere por dentro, e isso só existe no Windows'));
  tela.append(so);
  $('#volta').onclick = () => fazer({ acao: 'desfazer' });

  // O agente abre junto com o Premiere. Se não respondeu, o painel o chama uma vez.
  (async () => {
    desenhar();
    for (let mudo = 0; ;) {
      try { chegou(await pede('estado', {}, 4000)); mudo = 0; } catch (e) {
        if (++mudo === 2 && cep.requestOpenExtension) try { cep.requestOpenExtension('com.threshold.modspremiere.agente', ''); } catch (x) { /* o recado conta */ }
        if (mudo === 4) { E = null; desenhar(); recado(e.message, 'ruim'); }
      }
      await new Promise((f) => setTimeout(f, E ? 15000 : 1500));
    }
  })();
})();
