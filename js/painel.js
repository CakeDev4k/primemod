'use strict';
(function () {
  const { el, dica, recado, $, cep } = Base;
  const host = (() => { try { return JSON.parse(cep.getHostEnvironment()); } catch (e) { return {}; } })();
  const versao = ((host.appVersion || '').match(/^\d+\.\d+(\.\d+)?/) || [''])[0];
  let mods = [], padroes = {}, tela = '', ocupado = false, espera = null;

  const daLista = (id) => Mods.CATALOGO.find((c) => c.id === id);
  const mod = (id) => mods.find((m) => m.id === id);

  function interruptor(nome, ligado, mudou) {
    const b = el('button', 'chave');
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(ligado)); b.setAttribute('aria-label', nome);
    b.onclick = () => { ligado = !ligado; b.setAttribute('aria-checked', String(ligado)); mudou(ligado); };
    return b;
  }

  function botao(classe, icone, texto) {
    const b = el('button', classe);
    b.append(Icones.icone(icone), el('span', '', texto));
    return b;
  }
  const quadro = (m, ligado, classe) => { const q = el('span', 'quadro' + (ligado ? ' ligado' : '') + (classe ? ' ' + classe : '')); q.append(Icones.icone(Icones.doMod(m).icone)); return q; };

  function aviso(m) {
    const v = el('div', 'aviso');
    v.append(Icones.icone('aviso'), el('span', 'cresce', m.aviso));
    if (m.acao) { const b = el('button', 'menor', m.acao === 'windhawk' ? 'Passar para cá' : 'Religar'); b.disabled = ocupado; b.onclick = () => (m.acao === 'windhawk' ? windhawk() : religar(m)); v.append(b); }
    return v;
  }

  function item(m) {
    const a = el('article', 'item'), t = el('div', 'topo'), abre = el('button', 'cresce abre'), x = el('span', 'cresce'), s = el('small', '', m.nota || m.resumo);
    s.title = m.resumo;
    x.append(el('b', '', m.nome), s);
    abre.append(quadro(m, m.ligado), x, Icones.icone('abre', 'seta'));
    abre.onclick = () => ir(m.id);
    t.append(abre, interruptor(m.nome, m.ligado, (v) => alternar(m, v)));
    a.append(t);
    if (m.aviso) a.append(aviso(m));
    return a;
  }
  // Um painel à parte: não liga nem desliga, só abre.
  function atalho(p) {
    const a = el('article', 'item'), t = el('div', 'topo'), abre = el('button', 'cresce abre'), x = el('span', 'cresce'), s = el('small', '', p.resumo);
    s.title = p.resumo;
    x.append(el('b', '', p.nome), s);
    abre.append(quadro(p, false), x, Icones.icone('janela', 'seta'));
    abre.setAttribute('aria-label', 'Abrir o painel ' + p.nome);
    abre.onclick = () => cep.requestOpenExtension(p.id, '');
    t.append(abre); a.append(t);
    return a;
  }

  function lista() {
    const c = $('#corpo'), onde = c.scrollTop;
    c.textContent = '';
    $('#titulo').textContent = 'Mods'; $('#voltar').hidden = true; $('#premiere').hidden = false;
    for (const [g, nome, icone] of Icones.GRUPOS) {
      const daqui = mods.map((m) => Object.assign({}, daLista(m.id), m)).filter((m) => Icones.doMod(m).grupo === g), paineis = Mods.PAINEIS.filter((p) => Icones.doMod(p).grupo === g);
      if (!daqui.length && !paineis.length) continue;
      const s = el('section', 'secao'), h = el('h2'), q = el('div', 'quadra');
      h.append(Icones.icone(icone), el('span', 'cresce', nome));
      if (daqui.length) h.append(el('small', '', daqui.filter((m) => m.ligado).length + ' de ' + daqui.length + (daqui.length === 1 ? ' ligado' : ' ligados')));
      q.append(...daqui.map((m) => item(mod(m.id))), ...paineis.map(atalho));
      s.append(h, q); c.append(s);
    }
    c.scrollTop = onde;
  }

  let rolagem = 0;
  // Ao voltar, a lista reaparece onde estava.
  function ir(id) { const c = $('#corpo'); if (id && !tela) rolagem = c.scrollTop; tela = id; Cor.fechar(); desenhar(); c.scrollTop = id ? 0 : rolagem; }

  // Grava depois de um instante parado: arrastar um controle muda muitas vezes por segundo.
  const pendentes = {};
  function mudar(id, valores, ja) {
    Object.assign(mod(id).valores, valores);
    pendentes[id] = Object.assign(pendentes[id] || {}, valores);
    clearTimeout(espera);
    espera = setTimeout(salvar, ja ? 0 : 90);
  }
  async function salvar() {
    const m = {};
    for (const id of Object.keys(pendentes)) { m['Config\\' + id + '\\Opcoes'] = pendentes[id]; delete pendentes[id]; }
    if (Object.keys(m).length && !(await Sistema.gravar(m))) recado('Não consegui salvar', 'ruim');
  }

  function opcoes(id) {
    const m = mod(id), cat = daLista(id), c = $('#corpo'), onde = c.scrollTop;
    c.textContent = '';
    $('#titulo').textContent = 'Mods'; $('#voltar').hidden = false; $('#premiere').hidden = true;
    const capa = el('section', 'capa'), t = el('div', 'topo'), x = el('div', 'cresce');
    x.append(el('b', '', m.nome), el('small', '', m.ligado ? 'Ligado' : 'Desligado'));
    t.append(quadro(Object.assign({}, cat, m), m.ligado, 'grande'), x, interruptor(m.nome, m.ligado, (v) => alternar(m, v)));
    capa.append(t, el('p', '', m.resumo));
    if (m.nota) capa.append(el('p', 'nota', m.nota));
    if (m.aviso) capa.append(aviso(m));
    c.append(capa);
    // As linhas seguidas ficam no mesmo quadro; um título ou a paleta começa outro.
    let q = null;
    const linha = (l) => { if (!q) c.append(q = el('div', 'quadra')); q.append(l); };
    if (cat.opcoes.length && !['titulo', 'paleta'].includes(cat.opcoes[0].tipo)) c.append(el('h3', '', 'Ajustes'));
    for (const o of cat.opcoes) {
      if (o.so && m.valores[o.so[0]] !== o.so[1]) continue;
      if (o.tipo === 'titulo') { q = null; c.append(el('h3', '', o.nome)); continue; }
      if (o.tipo === 'paleta') { q = null; c.append(el('h3', '', o.nome)); paleta(c, id, o); continue; }
      const l = el('div', 'linha'), v = m.valores[o.chave], nome = el('span', 'cresce', o.nome);
      l.append(nome);
      if (o.dica) nome.append(dica(o.dica));
      if (o.tipo === 'liga') l.append(interruptor(o.nome, v === 'true', (x) => mudar(id, { [o.chave]: String(x) }, true)));
      if (o.tipo === 'escolha') {
        const g = el('div', 'grupo');
        for (const [val, n] of o.valores) { const b = el('button', val === v ? 'ativo' : '', n); b.onclick = () => { mudar(id, { [o.chave]: val }, true); desenhar(); }; g.append(b); }
        l.append(g);
      }
      if (o.tipo === 'faixa') {
        const f = el('input'), n = el('output', '', v + o.un);
        f.type = 'range'; const cx = el('span', 'faixa'), enche = () => cx.style.setProperty('--f', (f.value - o.min) / (o.max - o.min) * 100 + '%'); f.min = o.min; f.max = o.max; f.value = v; f.setAttribute('aria-label', o.nome);
        enche();
        f.oninput = () => { enche(); n.textContent = f.value + o.un; mudar(id, { [o.chave]: f.value }); };
        cx.append(f);
        l.append(cx, n);
      }
      if (o.tipo === 'cor') cor(l, id, o);
      linha(l);
    }
    const r = botao('texto', 'desfazer', 'Voltar ao padrão');
    r.onclick = () => { const p = {}; for (const o of cat.opcoes) if (o.chave) p[o.chave] = (padroes[id] || {})[o.chave] !== undefined ? padroes[id][o.chave] : o.padrao || ''; mudar(id, p, true); desenhar(); };
    if (cat.opcoes.length) c.append(r);
    c.scrollTop = onde;
  }

  function cor(l, id, o) {
    const b = el('button', 'amostra'), t = el('code');
    const pintar = () => { const v = Mods.normalizarCor(mod(id).valores[o.chave]); b.style.background = v || 'transparent'; b.classList.toggle('vazia', !v); t.textContent = v || 'automático'; limpar.hidden = !o.opcional || !v; };
    const limpar = el('button', 'icone'); limpar.append(Icones.icone('limpar')); limpar.setAttribute('aria-label', 'Voltar ' + o.nome + ' ao automático');
    limpar.onclick = () => { mudar(id, { [o.chave]: '' }, true); pintar(); };
    b.setAttribute('aria-label', 'Cor: ' + o.nome);
    b.onclick = () => Cor.abrir(b, mod(id).valores[o.chave], (v) => { mudar(id, { [o.chave]: v }); pintar(); });
    l.append(t, limpar, b);
    pintar();
  }

  function paleta(c, id, o) {
    const atual = mod(id).valores[o.chave], g = el('div', 'paletas');
    const cartao = (idp, nome, cores) => {
      const b = el('button', idp === atual ? 'ativo' : ''), s = el('span', 'cores');
      for (const x of cores) { const i = el('i'); i.style.background = x; s.append(i); }
      b.append(s, el('small', '', nome)); b.setAttribute('aria-pressed', String(idp === atual));
      return b;
    };
    const lista = window.PALETAS || [], v = mod(id).valores;
    for (const p of lista) {
      const b = cartao(p.id, p.id[0].toUpperCase() + p.id.slice(1), [p.base, p.raised, p.border, p.highlight || p.accent]);
      b.onclick = () => { mudar(id, { [o.chave]: p.id }, true); desenhar(); };
      g.append(b);
    }
    const meu = cartao('custom', 'Meu tema', ['base', 'raised', 'border', 'highlight'].map((k) => v['customTheme.' + k] || v['customTheme.accent'] || '#333333'));
    meu.onclick = () => { mudar(id, { [o.chave]: 'custom' }, true); desenhar(); };
    g.append(meu);
    c.append(g);
    if (atual !== 'custom') {
      const p = lista.find((x) => x.id === atual), b = botao('menor largo', 'lapis', 'Editar as cores desta paleta');
      b.disabled = !p;
      b.onclick = () => { const n = { [o.chave]: 'custom' }; for (const k of Mods.CORES) n['customTheme.' + k] = p[k] || ''; mudar(id, n, true); desenhar(); };
      c.append(b);
      return;
    }
    const l = el('div', 'dupla'), copia = botao('menor', 'copiar', 'Copiar tema'), cola = botao('menor', 'colar', 'Colar tema');
    const area = (texto) => { const t = el('textarea', 'fora'); t.value = texto || ''; document.body.append(t); t.focus(); t.select(); return t; };
    copia.onclick = () => { const t = area(Mods.temaTexto(mod(id).valores)); document.execCommand('copy'); t.remove(); recado('Tema copiado', 'bom'); };
    cola.onclick = () => { const t = area(); document.execCommand('paste'); const n = Mods.lerTema(t.value); t.remove(); if (!n) return recado('Copie um tema antes de colar', 'ruim'); mudar(id, n, true); desenhar(); recado('Tema colado', 'bom'); };
    l.append(copia, cola);
    c.append(l);
  }

  function desenhar() { if (tela && mod(tela)) opcoes(tela); else lista(); }

  async function ler() {
    const reg = await Sistema.ler();
    const antes = mods;
    mods = Mods.montar(reg, padroes, versao, Sistema.pid());
    // O que ainda não foi gravado vale mais do que o que está no disco.
    for (const m of mods) if (pendentes[m.id]) Object.assign(m.valores, pendentes[m.id]);
    if (!tela || !antes.length) desenhar();
  }

  async function alternar(m, v) {
    m.ligado = v; m.aviso = '';
    if (!(await Sistema.gravar({ ['Config\\' + m.id]: { Ligado: v ? '1' : '0' } }))) return recado('Não consegui salvar', 'ruim');
    desenhar();
    if (v) await entrar();
    await acompanhar();
  }
  async function entrar() {
    const r = await Sistema.carregar();
    if (!r) Sistema.acordar();
    if (r) recado(r === 3 ? 'O Premiere ainda está abrindo. Tente de novo em instantes' : 'Os mods não entraram no Premiere (' + r + ')', 'ruim');
    return !r;
  }
  // O motor responde em menos de um segundo; o Tema pode levar um pouco mais.
  async function acompanhar() { for (const t of [350, 900, 1800]) { await new Promise((f) => setTimeout(f, t)); await ler(); } }

  async function religar(m) {
    await Sistema.gravar({ [m.id]: { Estado: 'desligado' }, Config: { Pulso: String(Date.now()) } });
    await acompanhar();
  }
  async function windhawk() {
    if (ocupado) return;
    ocupado = true; desenhar();
    recado('Confirme a permissão do Windows');
    const r = await Sistema.largarWindhawk();
    if (r === 'ok') {
      // O Windhawk leva um instante para tirar as cópias dele.
      for (let i = 0; i < 8; i++) {
        await new Promise((f) => setTimeout(f, 700));
        await Sistema.gravar({ Config: { Pulso: String(Date.now()) } });
        await new Promise((f) => setTimeout(f, 500));
        await ler();
        if (!mods.some((m) => m.acao === 'windhawk')) break;
      }
      recado('Pronto: os mods não dependem mais do Windhawk', 'bom');
    } else recado(r === 'cancelado' ? 'Permissão negada: nada mudou' : 'Não consegui desligar no Windhawk', 'ruim');
    ocupado = false;
    desenhar();
  }

  $('#voltar').append(Icones.icone('voltar'));
  $('#voltar').onclick = () => { ir(''); ler(); };
  addEventListener('focus', () => { if (!ocupado) ler(); });
  $('#premiere').textContent = versao ? 'Premiere ' + versao : '';
  (async () => {
    padroes = Sistema.padroes();
    await Sistema.primeiraVez(await Sistema.ler());
    await ler();
    if (mods.some((m) => m.ligado)) await entrar();
    await acompanhar();
  })().catch(() => recado('Não consegui ler os mods', 'ruim'));
})();
