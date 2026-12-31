'use strict';
(function () {
  const { t: tr, el, dica, recado, $, cep } = Base;
  const host = (() => { try { return JSON.parse(cep.getHostEnvironment()); } catch (e) { return {}; } })();
  const versao = ((host.appVersion || '').match(/^\d+\.\d+(\.\d+)?/) || [''])[0];
  let mods = [], tela = '', ocupado = false, espera = null;

  const daLista = (id) => Mods.CATALOGO.find((c) => c.id === id);
  const mod = (id) => mods.find((m) => m.id === id);

  function interruptor(nome, ligado, mudou) {
    const b = el('button', 'chave');
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(ligado)); b.setAttribute('aria-label', tr(nome));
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
    if (m.acao) { const [t, faz] = { windhawk: ['Passar para cá', windhawk], religar: ['Religar', () => religar(m)], mesmo: ['Usar assim mesmo', () => insistir(m)] }[m.acao], b = el('button', 'menor', t); b.disabled = ocupado; b.onclick = faz; v.append(b); }
    const f = Sistema.relatos && falhou(m.id);
    if (f) { const b = el('button', 'menor', 'Relatar'); b.onclick = () => relatar(f, Relato.chaveMod(f)); v.append(b); }
    return v;
  }

  function item(m) {
    const a = el('article', 'item'), t = el('div', 'topo'), abre = el('button', 'cresce abre'), x = el('span', 'cresce'), s = el('small', '', m.nota || m.resumo);
    s.title = tr(m.resumo);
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
    s.title = tr(p.resumo);
    x.append(el('b', '', p.nome), s);
    abre.append(quadro(p, false), x, Icones.icone('janela', 'seta'));
    abre.setAttribute('aria-label', tr('Abrir o painel ' + p.nome));
    abre.onclick = () => cep.requestOpenExtension(p.id, '');
    t.append(abre); a.append(t);
    return a;
  }

  // Extensão de outra pessoa: aqui só o crédito e o caminho até ela.
  const parceiros = Mods.MAC ? [] : Parceiros.LISTA;
  function doOutro(p) {
    const a = el('article', 'item'), t = el('div', 'topo'), abre = el('button', 'cresce abre'), x = el('span', 'cresce'), s = el('small', '', p.resumo);
    s.title = tr(p.resumo);
    x.append(el('b', '', p.nome), s, el('small', '', 'Criado por ' + p.autor));
    abre.append(quadro(p, false), x, Icones.icone('abre', 'seta')); abre.onclick = () => ir(p.id);
    t.append(abre); a.append(t);
    return a;
  }
  function parceiro(p) {
    const c = $('#corpo'), capa = el('section', 'capa'), t = el('div', 'topo'), x = el('div', 'cresce'), tem = Sistema.temExtensao(p.id), serve = Parceiros.serve(p, versao);
    c.textContent = '';
    $('#titulo').textContent = 'PrimeMod'; $('#voltar').hidden = false; $('#premiere').hidden = true;
    x.append(el('b', '', p.nome), el('small', '', 'Criado por ' + p.autor));
    t.append(quadro(p, false, 'grande'), x);
    capa.append(t, el('p', '', p.resumo), el('p', 'nota', !serve ? 'Precisa do Premiere ' + p.desde + ' ou mais novo' : tem ? p.usar : p.instala));
    if (tem || serve) { const b = botao('menor forte', 'janela', tem ? 'Abrir' : 'Baixar'); b.onclick = () => (tem ? cep.requestOpenExtension(p.painel, '') : Sistema.site(p.baixar)); capa.append(b); }
    const l = el('div', 'creditos'), eu = botao('menor', 'coracao', p.arroba), cod = botao('menor', 'expressao', 'GitHub: ' + p.projeto);
    eu.title = p.perfil; eu.onclick = () => Sistema.site(p.perfil); cod.title = p.codigo + ' (' + p.licenca + ')'; cod.onclick = () => Sistema.site(p.codigo);
    l.append(eu, cod); capa.append(l); c.append(capa);
  }

  function inspirou(p) {
    const a = el('article', 'item'), t = el('div', 'topo'), abre = el('button', 'cresce abre'), x = el('span', 'cresce'), eu = el('button', 'menor', p.arroba);
    x.append(el('b', '', p.nome), el('small', '', 'Criado por ' + p.autor));
    if (p.ideias) x.append(el('small', '', p.ideias.map(tr).join(' · ')));
    abre.append(x, Icones.icone('janela', 'seta')); abre.title = p.codigo; abre.onclick = () => Sistema.site(p.codigo);
    eu.title = p.perfil; eu.onclick = () => Sistema.site(p.perfil);
    t.append(abre, eu); a.append(t);
    return a;
  }

  function creditos() {
    const c = $('#corpo');
    c.textContent = '';
    $('#titulo').textContent = 'PrimeMod'; $('#voltar').hidden = false; $('#premiere').hidden = true;
    for (const [nome, icone, quais] of [['Pioneiro dos mods em apps da Adobe', 'bandeira', Parceiros.PIONEIROS], ['Ideias de mods inspiradas em', 'coracao', Parceiros.INSPIRA], ['Mods de outros autores', 'peca', parceiros]]) {
      if (!quais.length) continue;
      const s = el('section', 'secao'), h = el('h2'), q = el('div', 'quadra');
      h.append(Icones.icone(icone), el('span', 'cresce', nome)); q.append(...quais.map(inspirou)); s.append(h, q); c.append(s);
    }
  }

  // ---- Relatar um problema
  let sobre = null, rascunho = null, registro = {};
  const premiereAqui = () => (registro.Motor || {}).Premiere || versao;
  const falhou = (id) => Relato.falhas(registro, Mods.CATALOGO, Sistema.pid(), premiereAqui(), Sistema.relatos.versaoApp()).find((f) => f.mod === id);
  // base: a queda ou a falha, já montada. Sem ela, a pessoa conta com as palavras dela.
  function relatar(base, chave, id) {
    const m = id && daLista(id), ligados = mods.filter((x) => x.ligado).map((x) => ({ id: x.id, versao: (daLista(x.id) || {}).versao || '' }));
    sobre = { base: base || { kind: 'manual', mod: id || '', modVersion: (m && m.versao) || '', appVersion: Sistema.relatos.versaoApp(), premiere: premiereAqui(), mods: ligados }, chave };
    rascunho = { id: Sistema.relatos.novoId(), mensagem: '', contato: '', pc: null, comPc: (registro.Config || {}).RelatosPc === '1' };
    ir('#relato');
  }
  function relato() {
    const c = $('#corpo'), b = sobre.base, r = rascunho, meu = b.kind === 'manual', capa = el('section', 'capa'), q = el('div', 'quadra');
    c.textContent = '';
    $('#titulo').textContent = 'PrimeMod'; $('#voltar').hidden = false; $('#premiere').hidden = true;
    capa.append(el('b', '', 'Relatar um problema'), el('small', '', b.kind === 'crash' ? 'O Premiere caiu' : b.kind === 'hang' ? 'O Premiere travou' : b.mod ? nome(b.mod) : 'Vai direto para o criador'));
    const t = el('textarea', 'escreve'), ct = el('input', 'escreve'), ver = el('details', 'previa'), pre = el('pre'), manda = botao('menor forte', 'janela', 'Enviar relatório');
    t.maxLength = 2000; t.rows = 5; t.value = r.mensagem; t.placeholder = tr(meu ? 'O que aconteceu?' : 'O que você estava fazendo? (se quiser contar)'); t.setAttribute('aria-label', t.placeholder);
    ct.maxLength = 120; ct.value = r.contato; ct.placeholder = tr('Discord ou e-mail, se quiser resposta'); ct.setAttribute('aria-label', ct.placeholder);
    const pacote = () => Relato.montar(b, { id: r.id, mensagem: r.mensagem, contato: r.contato, pc: r.comPc ? r.pc : null });
    const mostrar = () => { pre.textContent = Relato.emTexto(pacote()); };
    // A prévia mostra o PC antes de ele ir: sem ter lido, não manda.
    const lerPc = async () => { if (r.comPc && !r.pc) { manda.disabled = true; try { r.pc = await Sistema.relatos.pc(); } catch (e) { r.comPc = false; } manda.disabled = false; } mostrar(); };
    t.oninput = () => { r.mensagem = t.value; mostrar(); }; ct.oninput = () => { r.contato = ct.value; mostrar(); };
    const l = el('div', 'linha'), n = el('span', 'cresce', 'Incluir dados do PC');
    n.append(dica('Processador, memória, placa de vídeo, tela e versão do Windows. Nenhum nome, arquivo ou projeto'));
    l.append(n, interruptor('Incluir dados do PC', r.comPc, (v) => { r.comPc = v; lerPc(); Sistema.gravar({ Config: { RelatosPc: v ? '1' : '0' } }); }));
    q.append(l);
    ver.append(el('summary', '', 'Ver o que vai ser enviado'), pre);
    manda.onclick = async () => {
      if (meu && !r.mensagem.trim()) return recado('Conte o que aconteceu', 'ruim');
      manda.disabled = true; recado('Enviando…');
      const deu = await Sistema.relatos.mandar(pacote());
      manda.disabled = false;
      if (deu !== 'ok') return recado(deu === 'muitos' ? 'Muitos relatórios seguidos. Tente mais tarde' : 'Não consegui enviar. Confira a internet e tente de novo', 'ruim');
      if (sobre.chave) Sistema.relatos.marcar(sobre.chave, 'enviado');
      recado('Relatório enviado. Obrigado', 'bom');
      if (tela === '#relato') ir('');
    };
    capa.append(t, ct); c.append(capa, q, ver, manda);
    lerPc();
  }
  // ---- Sugerir uma ideia: um mod novo, ou melhorar o que já existe. Vai pelo mesmo caminho, sem nada do PC.
  let ideia = null;
  function sugerir(id) { ideia = { id: Sistema.relatos.novoId(), mod: id || '', nova: !id, mensagem: '', contato: '' }; ir('#ideia'); }
  function ideias() {
    const c = $('#corpo'), r = ideia, capa = el('section', 'capa'), s = el('select', 'escreve'), t = el('textarea', 'escreve'), ct = el('input', 'escreve'), manda = botao('menor forte', 'janela', 'Enviar ideia');
    c.textContent = '';
    $('#titulo').textContent = 'PrimeMod'; $('#voltar').hidden = false; $('#premiere').hidden = true;
    for (const [v, n] of [['+', 'Um mod novo'], ['', 'O PrimeMod em geral']].concat(Mods.CATALOGO.map((m) => [m.id, m.nome]))) { const o = el('option', '', n); o.value = v; s.append(o); }
    s.value = r.nova ? '+' : r.mod; s.setAttribute('aria-label', tr('Sobre o que é a ideia'));
    const pede = () => { t.placeholder = tr(r.nova ? 'O que o mod faria?' : 'O que você melhoraria?'); t.setAttribute('aria-label', t.placeholder); };
    s.onchange = () => { r.nova = s.value === '+'; r.mod = r.nova ? '' : s.value; pede(); };
    t.maxLength = 2000; t.rows = 6; t.value = r.mensagem; t.oninput = () => { r.mensagem = t.value; }; pede();
    ct.maxLength = 120; ct.value = r.contato; ct.placeholder = tr('Discord ou e-mail, se quiser resposta'); ct.setAttribute('aria-label', ct.placeholder); ct.oninput = () => { r.contato = ct.value; };
    manda.onclick = async () => {
      if (!r.mensagem.trim()) return recado('Conte a ideia', 'ruim');
      manda.disabled = true; recado('Enviando…');
      const base = { kind: 'idea', mod: r.mod, modVersion: (daLista(r.mod) || {}).versao || '', appVersion: Sistema.relatos.versaoApp(), premiere: premiereAqui(), code: r.nova ? 'novo' : 'melhoria' };
      const deu = await Sistema.relatos.mandar(Relato.montar(base, { id: r.id, mensagem: r.mensagem, contato: r.contato, pc: null }));
      manda.disabled = false;
      if (deu !== 'ok') return recado(deu === 'muitos' ? 'Muitos relatórios seguidos. Tente mais tarde' : 'Não consegui enviar. Confira a internet e tente de novo', 'ruim');
      recado('Ideia enviada. Obrigado', 'bom');
      if (tela === '#ideia' && ideia === r) ir('');
    };
    capa.append(el('b', '', 'Sugerir uma ideia'), el('small', '', 'Vai direto para o criador'), s, t, ct); c.append(capa, manda);
  }
  // Depois de uma queda: pergunta uma vez, e aceita um não.
  function perguntar(c) {
    if (!Sistema.relatos || (registro.Config || {}).Relatos === '1') return;
    const q = Relato.pendente(Sistema.quedas(), Sistema.relatos.vistos(), Date.now());
    if (!q) return;
    // Uma linha apagada, e não um cartão: é um convite, e quase sempre a queda foi do próprio Premiere.
    const a = el('div', 'caiu'), sim = el('button', '', 'Relatar'), nao = el('button', 'some'), diz = el('span', 'cresce', q.codigo === 'travou' ? 'O Premiere travou' : 'O Premiere caiu');
    if (q.culpado) diz.append(' · ' + tr(nome(q.culpado)));
    nao.append(Icones.icone('limpar')); nao.setAttribute('aria-label', tr('Agora não')); nao.title = tr('Agora não');
    sim.onclick = () => relatar(Relato.daQueda(q), Relato.chaveQueda(q));
    nao.onclick = () => { Sistema.relatos.marcar(Relato.chaveQueda(q), 'dispensado'); desenhar(); };
    a.append(diz, sim, nao); c.append(a);
  }
  function rodapeRelatos(c) {
    if (!Sistema.relatos) return;
    const q = el('div', 'quadra solta'), l = el('div', 'linha'), n = el('span', 'cresce', 'Relatar falhas sozinho');
    n.append(dica('Quando um mod falhar ou o Premiere cair, o relatório vai sem perguntar. Os dados do PC só vão se você os incluiu'));
    l.append(n, interruptor('Relatar falhas sozinho', (registro.Config || {}).Relatos === '1', async (v) => { if (!(await Sistema.gravar({ Config: { Relatos: v ? '1' : '0' } }))) recado('Não consegui salvar', 'ruim'); (registro.Config = registro.Config || {}).Relatos = v ? '1' : '0'; }));
    q.append(l); c.append(q);
    const b = botao('texto', 'aviso', 'Relatar um problema'); b.onclick = () => relatar(); c.append(b);
    const i = botao('texto', 'ideia', 'Sugerir uma ideia'); i.onclick = () => sugerir(); c.append(i);
  }

  function lista() {
    const c = $('#corpo'), onde = c.scrollTop;
    c.textContent = '';
    perguntar(c);
    $('#titulo').textContent = 'PrimeMod'; $('#voltar').hidden = true; $('#premiere').hidden = false;
    for (const [g, nome, icone] of Icones.GRUPOS) {
      const daqui = mods.map((m) => Object.assign({}, daLista(m.id), m)).filter((m) => Icones.doMod(m).grupo === g), paineis = Mods.PAINEIS.filter((p) => Icones.doMod(p).grupo === g), outros = parceiros.filter((p) => Icones.doMod(p).grupo === g);
      if (!daqui.length && !paineis.length && !outros.length) continue;
      const s = el('section', 'secao'), h = el('h2'), q = el('div', 'quadra');
      h.append(Icones.icone(icone), el('span', 'cresce', nome));
      if (daqui.length) h.append(el('small', '', daqui.filter((m) => m.ligado).length + ' de ' + daqui.length + (daqui.length === 1 ? ' ligado' : ' ligados')));
      q.append(...daqui.map((m) => item(mod(m.id))), ...paineis.map(atalho), ...outros.map(doOutro));
      s.append(h, q); c.append(s);
    }
    const qs = Sistema.quedas();
    if (qs.length) {
      const s = el('section', 'secao'), h = el('h2'), q = el('div', 'quadra'), a = el('article', 'item'), t = el('div', 'topo'), abre = el('button', 'cresce abre'), x = el('span', 'cresce'), i = el('span', 'quadro');
      h.append(Icones.icone('aviso'), el('span', 'cresce', 'Quedas do Premiere'));
      i.append(Icones.icone('aviso'));
      x.append(el('b', '', 'Última: ' + dia(qs[0].quando)), el('small', '', 'Veja o que estava ligado'));
      abre.append(i, x, Icones.icone('abre', 'seta')); abre.onclick = () => ir('#quedas');
      t.append(abre); a.append(t); q.append(a); s.append(h, q); c.append(s);
    }
    rodapeRelatos(c);
    const cr = botao('texto', 'coracao', 'Créditos'); cr.onclick = () => ir('#creditos'); c.append(cr);
    c.scrollTop = onde;
  }
  const dia = (iso) => { const d = new Date(iso); if (Idioma.qual() === 'en') return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); const n = (v) => String(v).padStart(2, '0'); return `${n(d.getDate())}/${n(d.getMonth() + 1)}, ${n(d.getHours())}:${n(d.getMinutes())}`; };
  const nome = (id) => (daLista(id) || { nome: id === 'motor' ? 'motor dos mods' : id }).nome;

  function quedas() {
    const c = $('#corpo'), qs = Sistema.quedas(), h = el('h3', '', 'Quedas do Premiere');
    c.textContent = '';
    $('#titulo').textContent = 'PrimeMod'; $('#voltar').hidden = false; $('#premiere').hidden = true;
    h.append(dica('Estar ligado não quer dizer que causou. Se os mesmos mods aparecem sempre, desligue um de cada vez'));
    c.append(h);
    if (!qs.length) c.append(el('p', 'vazio', 'Nenhuma queda anotada'));
    for (const q of qs) {
      const a = el('section', 'capa'), b = botao('menor', 'copiar', 'Copiar para pedir ajuda');
      a.append(el('b', '', dia(q.quando)), el('small', '', q.codigo === 'travou' ? `Premiere ${q.premiere}, parou de responder` : `Premiere ${q.premiere}, parou em ${q.onde}`));
      if (q.culpado) { const v = el('div', 'aviso'); v.append(Icones.icone('aviso'), el('span', 'cresce', 'Parou dentro de: ' + nome(q.culpado))); a.append(v); }
      a.append(el('p', '', q.mods.length ? 'Ligados: ' + q.mods.map((m) => nome(m.id)).join(', ') : 'Nenhum mod ligado'));
      b.onclick = () => { copiar(tr(Quedas.emTexto(q))); recado('Copiado', 'bom'); };
      a.append(b);
      if (Sistema.relatos) { const foi = Sistema.relatos.vistos()[Relato.chaveQueda(q)] === 'enviado', r = el('button', 'menor', foi ? 'Já enviado' : 'Relatar'); r.disabled = foi; r.onclick = () => relatar(Relato.daQueda(q), Relato.chaveQueda(q)); a.append(r); }
      c.append(a);
    }
    if (qs.length) { const r = botao('texto', 'limpar', 'Limpar lista'); r.onclick = () => { if (!Sistema.esquecerQuedas()) recado('Não consegui limpar', 'ruim'); desenhar(); }; c.append(r); }
  }

  let rolagem = 0, explica = {};
  // Ao voltar, a lista reaparece onde estava.
  function ir(id) { const c = $('#corpo'); if (id && !tela) rolagem = c.scrollTop; tela = id; explica = {}; Cor.fechar(); desenhar(); c.scrollTop = id ? 0 : rolagem; }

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
    $('#titulo').textContent = 'PrimeMod'; $('#voltar').hidden = false; $('#premiere').hidden = true;
    const capa = el('section', 'capa'), t = el('div', 'topo'), x = el('div', 'cresce');
    x.append(el('b', '', m.nome), el('small', '', m.ligado ? 'Ligado' : 'Desligado'));
    t.append(quadro(Object.assign({}, cat, m), m.ligado, 'grande'), x, interruptor(m.nome, m.ligado, (v) => alternar(m, v)));
    capa.append(t, el('p', '', m.resumo));
    if (m.nota) capa.append(el('p', 'nota', m.nota));
    if (m.aviso) capa.append(aviso(m));
    c.append(capa);
    // Fica a mesma ao redesenhar a tela: mudar uma opção não corta a animação.
    if (explica.id !== id) explica = { id, e: Explica.MODS[id] && Explica.palco(Explica.MODS[id], m.nome), parent: id === 'premiere-curvas' && Explica.palco(Explica.MODS.parenting, 'Parenting') };
    if (explica.e) capa.append(explica.e);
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
      if (o.dica) nome.append(dica(o.dica, Explica.CENAS[id + '/' + o.chave]));
      if (o.tipo === 'liga') l.append(interruptor(o.nome, v === 'true', (x) => mudar(id, { [o.chave]: String(x) }, true)));
      if (o.tipo === 'escolha') {
        const g = el('div', 'grupo');
        if (o.valores.length > 2) l.classList.add('embaixo');  // muitos nomes não cabem ao lado
        for (const [val, n] of o.valores) { const b = el('button', val === v ? 'ativo' : '', n); b.onclick = () => { mudar(id, { [o.chave]: val }, true); desenhar(); }; g.append(b); }
        l.append(g);
      }
      if (o.tipo === 'faixa') {
        const f = el('input'), n = el('output', '', v + o.un);
        f.type = 'range'; const cx = el('span', 'faixa'), enche = () => cx.style.setProperty('--f', (f.value - o.min) / (o.max - o.min) * 100 + '%'); f.min = o.min; f.max = o.max; f.value = v; f.setAttribute('aria-label', tr(o.nome));
        enche();
        f.oninput = () => { enche(); n.textContent = f.value + o.un; mudar(id, { [o.chave]: f.value }); };
        cx.append(f);
        l.append(cx, n);
      }
      if (o.tipo === 'cor') cor(l, id, o);
      linha(l);
    }
    const r = botao('texto', 'desfazer', 'Voltar ao padrão');
    r.onclick = () => { const p = {}; for (const o of cat.opcoes) if (o.chave) p[o.chave] = o.padrao; mudar(id, p, true); desenhar(); };
    if (cat.opcoes.length) c.append(r);
    if (Sistema.relatos) { const b = botao('texto', 'aviso', 'Relatar um problema'); b.onclick = () => relatar(falhou(id), falhou(id) && Relato.chaveMod(falhou(id)), id); const i = botao('texto', 'ideia', 'Sugerir uma ideia'); i.onclick = () => sugerir(id); c.append(b, i); }
    // O Parent mora no gráfico das Curvas e não tem tela própria.
    if (explica.parent) { const s = el('section', 'capa'); s.append(el('b', '', 'Parent'), el('small', '', 'Dentro do gráfico de Curvas'), explica.parent); c.append(s); }
    c.scrollTop = onde;
  }

  function cor(l, id, o) {
    const b = el('button', 'amostra'), t = el('code');
    const pintar = () => { const v = Mods.normalizarCor(mod(id).valores[o.chave]); b.style.background = v || 'transparent'; b.classList.toggle('vazia', !v); t.textContent = v || tr('automático'); limpar.hidden = !o.opcional || !v; };
    const limpar = el('button', 'icone'); limpar.append(Icones.icone('limpar')); limpar.setAttribute('aria-label', tr('Voltar ' + o.nome + ' ao automático'));
    limpar.onclick = () => { mudar(id, { [o.chave]: '' }, true); pintar(); };
    b.setAttribute('aria-label', tr('Cor: ' + o.nome));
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
    copia.onclick = () => { copiar(Mods.temaTexto(mod(id).valores)); recado('Tema copiado', 'bom'); };
    cola.onclick = () => { const t = area(); document.execCommand('paste'); const n = Mods.lerTema(t.value); t.remove(); if (!n) return recado('Copie um tema antes de colar', 'ruim'); mudar(id, n, true); desenhar(); recado('Tema colado', 'bom'); };
    l.append(copia, cola);
    c.append(l);
  }

  const area = (texto) => { const t = el('textarea', 'fora'); t.value = texto || ''; document.body.append(t); t.focus(); t.select(); return t; };
  const copiar = (texto) => { const t = area(texto); document.execCommand('copy'); t.remove(); };

  function desenhar() { const p = parceiros.find((x) => x.id === tela); if (p) parceiro(p); else if (tela === '#quedas') quedas(); else if (tela === '#relato') relato(); else if (tela === '#ideia') ideias(); else if (tela === '#creditos') creditos(); else if (tela && mod(tela)) opcoes(tela); else lista(); }

  // O idioma é o escolhido no app; sem escolha, o do Premiere.
  let idioma = '';
  function falar(reg) {
    const l = (reg.Config || {}).Idioma, quer = Idioma.vale(l) ? l : Idioma.de(host.appUILocale);
    if (quer === idioma) return false;
    Idioma.usar(idioma = quer); explica = {};
    document.documentElement.lang = quer === 'pt' ? 'pt-BR' : quer; $('#voltar').setAttribute('aria-label', tr('Voltar'));
    return true;
  }

  async function ler() {
    const reg = registro = await Sistema.ler(), trocou = falar(reg);
    const antes = mods;
    mods = Mods.montar(reg, versao, Sistema.pid());
    // O que ainda não foi gravado vale mais do que o que está no disco.
    for (const m of mods) if (pendentes[m.id]) Object.assign(m.valores, pendentes[m.id]);
    if (!tela || !antes.length || (trocou && tela !== '#relato' && tela !== '#ideia')) desenhar();
  }

  async function alternar(m, v) {
    // Cada leitura troca os objetos da lista, e a página do mod não se redesenha: o m do botão pode ser um antigo.
    const marcar = () => { const x = mod(m.id) || m; x.ligado = v; x.aviso = ''; };
    marcar();
    if (!(await Sistema.gravar({ ['Config\\' + m.id]: { Ligado: v ? '1' : '0' } }))) return recado('Não consegui salvar', 'ruim');
    marcar();  // uma leitura pode ter entrado no meio
    desenhar();
    if (v) await entrar();
    await acompanhar();
  }
  async function entrar() {
    const r = await Sistema.carregar();
    if (!r) Sistema.acordar();
    if (r) recado(r === 3 ? 'O Premiere ainda está abrindo. Tente de novo em instantes' : r === 6 ? 'O motor dos mods está incompleto. Instale os mods de novo' : 'Os mods não entraram no Premiere (' + r + ')', 'ruim');
    return !r;
  }
  // O motor responde em menos de um segundo; o Tema pode levar um pouco mais.
  async function acompanhar() { for (const t of [350, 900, 1800]) { await new Promise((f) => setTimeout(f, t)); await ler(); } }

  async function religar(m) {
    await Sistema.gravar({ [m.id]: { Estado: 'desligado', Motivo: '' }, Config: { Pulso: String(Date.now()) } });
    await acompanhar();
  }
  // Vale só para esta versão do Premiere. Se ele cair logo depois, o modo seguro segura o mod.
  async function insistir(m) {
    if (!(await Sistema.gravar({ ['Config\\' + m.id]: { Mesmo: m.mesmo } }))) return recado('Não consegui salvar', 'ruim');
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

  // Os mods pedem tudo ao painel escondido. Se ele caiu, o CEP não o abre de novo, nem pedindo: só resta contar à pessoa. Um minuto de
  // silêncio, porque o Premiere pode só estar ocupado abrindo um projeto.
  async function conferirEscondido() {
    if (Mods.MAC || !window.Elo || !cep.addEventListener) return;
    const chama = Elo.chamar(() => {}, '.vivo');
    for (let i = 0; i < 6; i++) { await new Promise((f) => setTimeout(f, 3000)); try { await chama('vivo', {}, 7000); return; } catch (e) { /* de novo */ } }
    if (mods.some((m) => m.ligado)) recado('Os Mods não responderam. Reabra o Premiere', 'ruim');
  }

  $('#voltar').append(Icones.icone('voltar'));
  $('#voltar').onclick = () => { ir(''); ler(); };
  addEventListener('focus', () => { if (parceiros.some((p) => p.id === tela)) desenhar(); if (!ocupado) ler(); });
  $('#premiere').textContent = versao ? 'Premiere ' + versao : '';
  for (const m of Mods.CATALOGO) Idioma.por(m.idiomas);
  falar({});
  (async () => {
    if (!Mods.CATALOGO.length) { desenhar(); return recado(Mods.MAC ? 'No Mac, por enquanto só o Parenting funciona' : 'Nenhum mod instalado'); }
    await Sistema.primeiraVez(await Sistema.ler());
    await ler();
    conferirEscondido();
    if (mods.some((m) => m.ligado)) await entrar();
    await acompanhar();
  })().catch(() => recado('Não consegui ler os mods', 'ruim'));
})();
