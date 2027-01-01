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
  // Só ícone: o nome aparece ao parar o mouse, e quem usa leitor de tela ouve.
  function icone(nome, texto, faz, classe) {
    const b = el('button', 'icone' + (classe ? ' ' + classe : ''));
    b.append(Icones.icone(nome)); b.title = tr(texto); b.setAttribute('aria-label', b.title); b.onclick = faz;
    return b;
  }
  // A linha de cima: na lista, a versão do Premiere e o que vale para o painel todo; numa tela de dentro, voltar e o que vale para ela.
  function barra(titulo, acoes, inicio) {
    const a = $('#acoes');
    $('#titulo').textContent = titulo ? tr(titulo) : ''; $('#voltar').hidden = !!inicio; $('#premiere').hidden = !inicio;
    a.textContent = ''; a.append(...(acoes || []));
  }
  // "Premiere 27.0.1" com o ícone no lugar do nome.
  function comPr(tag, v, resto) { const e = el(tag, 'diz-pr'); e.append(Icones.icone('premiere'), el('span', '', v + (resto ? ' ·\u00a0' : '')), el('span', 'cresce', resto || '')); return e; }
  const quadro = (m, ligado, classe) => { const q = el('span', 'quadro' + (ligado ? ' ligado' : '') + (classe ? ' ' + classe : '')); q.append(Icones.icone(Icones.doMod(m).icone)); return q; };

  function aviso(m) {
    const v = el('div', 'aviso');
    v.append(Icones.icone('aviso'), el('span', 'cresce', m.aviso));
    if (m.acao) { const [t, faz] = { windhawk: ['Passar para cá', windhawk], religar: ['Religar', () => religar(m)], mesmo: ['Usar assim mesmo', () => insistir(m)], barrado: ['Usar assim mesmo', () => insistir(m, 'MesmoBarrado')] }[m.acao], b = el('button', 'menor', t); b.disabled = ocupado; b.onclick = faz; v.append(b); }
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
    barra();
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
    barra('Créditos');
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
    barra();
    if (meu) c.append(abas(false, b.mod));
    capa.append(rosto('aviso', 'Relatar um problema', b.kind === 'crash' ? 'O Premiere caiu' : b.kind === 'hang' ? 'O Premiere travou' : b.mod ? nome(b.mod) : 'Vai direto para o criador'));
    const t = el('textarea', 'escreve'), ct = el('input', 'escreve'), ver = el('details', 'previa'), pre = el('pre'), manda = botao('menor forte largo', 'enviar', 'Enviar relatório');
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
    q.append(l, sozinho());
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
    const c = $('#corpo'), r = ideia, capa = el('section', 'capa'), s = el('select', 'escreve'), t = el('textarea', 'escreve'), ct = el('input', 'escreve'), manda = botao('menor forte largo', 'enviar', 'Enviar ideia');
    c.textContent = '';
    barra();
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
    capa.append(rosto('ideia', 'Sugerir uma ideia', 'Vai direto para o criador'), s, t, ct); c.append(abas(true, r.mod), capa, manda);
  }
  // ---- O teste desta versão do Premiere: o que cada mod achou nela (conferencia.js). Quem manda ajuda a consertar as que ninguém testou.
  let doTeste = null;
  const acharam = (p) => p.results.filter((r) => r.state !== 'missing').length + ' de ' + p.results.length + ' mods acharam o que precisam';
  const mandarTeste = async (t, b) => {
    b.disabled = true; recado('Enviando…');
    const deu = await t.mandar();
    if (deu !== 'ok') { b.disabled = false; return recado(deu === 'muitos' ? 'Muitos relatórios seguidos. Tente mais tarde' : 'Não consegui enviar. Confira a internet e tente de novo', 'ruim'); }
    t.foi = true; t.novo = false; doTeste = t; recado('Resultado enviado. Obrigado', 'bom'); if (!tela || tela === '#teste') desenhar();
  };
  function teste() {
    // O painel relê tudo de tempos em tempos: o que vai é o que está nesta página, e não o mais novo.
    const c = $('#corpo'), t = doTeste, p = t.pacote, capa = el('section', 'capa'), q = el('div', 'quadra'), l = el('div', 'linha'), n = el('span', 'cresce', 'Enviar os testes sozinho'), ver = el('details', 'previa'), manda = botao('menor forte', 'janela', t.foi ? 'Já enviado' : 'Enviar resultado');
    c.textContent = '';
    barra();
    capa.append(comPr('b', p.premiere, 'Teste desta versão'), el('small', '', acharam(p)));
    const ruins = p.results.filter((r) => ['missing', 'refused', 'error', 'safe'].includes(r.state));
    if (ruins.length) { const v = el('div', 'aviso'); v.append(Icones.icone('aviso'), el('span', 'cresce', 'Com problema: ' + ruins.map((r) => tr(nome(r.mod))).join(', '))); capa.append(v); }
    n.append(dica('Na primeira vez em cada versão do Premiere, cada mod confere se achou o que precisa. O resultado ajuda a consertar as versões que o criador não tem. Vai sem nome, projeto nem dados do PC'));
    l.append(n, interruptor('Enviar os testes sozinho', (registro.Config || {}).Testes === '1', async (v) => { if (!(await Sistema.gravar({ Config: { Testes: v ? '1' : '0' } }))) recado('Não consegui salvar', 'ruim'); (registro.Config = registro.Config || {}).Testes = v ? '1' : '0'; }));
    q.append(l);
    if (Sistema.atualizacao) {
      const s = el('div', 'linha'), d = el('span', 'cresce', 'Atualizar os mods sozinho');
      d.append(dica('Uma vez por dia, o PrimeMod procura versões novas. Se houver, elas entram quando você fechar o Premiere'));
      s.append(d, interruptor('Atualizar os mods sozinho', (registro.Config || {}).Atualizar !== '0', async (v) => { if (!(await Sistema.gravar({ Config: { Atualizar: v ? '1' : '0' } }))) recado('Não consegui salvar', 'ruim'); (registro.Config = registro.Config || {}).Atualizar = v ? '1' : '0'; }));
      q.append(s);
    }
    if (Sistema.novidades) {
      const s = el('div', 'linha'), d = el('span', 'cresce', 'Avisar de versão nova');
      d.append(dica('Um aviso pequeno no canto do Premiere, que some sozinho. No máximo um por dia, e uma vez só para cada versão'));
      s.append(d, interruptor('Avisar de versão nova', (registro.Config || {}).AvisarNovas !== '0', async (v) => { if (!(await Sistema.gravar({ Config: { AvisarNovas: v ? '1' : '0' } }))) recado('Não consegui salvar', 'ruim'); (registro.Config = registro.Config || {}).AvisarNovas = v ? '1' : '0'; }));
      q.append(s);
    }
    ver.append(el('summary', '', 'Ver o que vai ser enviado'), el('pre', '', Relato.emTexto(p)));
    manda.disabled = t.foi; manda.onclick = () => mandarTeste(t, manda);
    c.append(capa, q, ver, manda);
  }
  // O que a atualização sozinha fez desde a última vez, ou o que ela deixou para a pessoa. Uma linha apagada, e some com um clique.
  function contar(c) {
    const s = Sistema.atualizacao, n = s && s.nota();
    if (!n) return esperam(c);
    const feito = n.mods.length > 0 || !!n.painel, falta = Avisos.falta(n);
    if (!feito && (!falta || falta === n.dispensado)) return esperam(c);
    const a = el('div', 'caiu'), ok = el('button', 'some'), nomes = n.mods.map((m) => tr(nome(m.id)));
    a.append(el('span', 'cresce', !feito ? 'Há uma atualização para instalar pelo app PrimeMod' : !nomes.length ? 'O painel foi atualizado' : nomes.length > 3 ? nomes.length + ' mods atualizados' : 'Atualizado: ' + nomes.join(', ')));
    if (!feito) { const b = el('button', '', 'Abrir'); b.onclick = () => { if (!s.abrir()) recado('Não achei o app PrimeMod neste computador', 'ruim'); }; a.append(b); }
    else if (temMudanca(n.mods)) { doTopo(a, n.mods); a.append(oQueMudou(n.mods, 'Já instalado', () => s.viu({ mods: [], painel: '' }))); }
    ok.append(Icones.icone('limpar')); ok.setAttribute('aria-label', tr('Fechar')); ok.title = tr('Fechar');
    ok.onclick = () => { s.viu(feito ? { mods: [], painel: '' } : { dispensado: falta }); desenhar(); };
    a.append(ok); c.append(a);
    return true;
  }
  // Versão nova que ainda não entrou: a mesma linha apagada, uma vez por versão.
  const lidas = (l) => l.map((m) => Object.assign({ textos: Avisos.mudancas(Sistema.novidades && Sistema.novidades.lista(), m.id, m.para, Idioma.qual()) }, m));
  const temMudanca = (l) => lidas(l).some((m) => m.textos.length > 0);
  // Ler já vale como ter visto: ao voltar, a linha não está mais lá.
  function oQueMudou(l, quando, viu) { const b = el('button', '', 'O que mudou'); b.onclick = () => { mudou = { mods: lidas(l), quando }; viu(); ir('#mudou'); }; return b; }
  function esperam(c) {
    const N = Sistema.novidades;
    if (!N) return false;
    const l = Avisos.novas(N.lista(), Mods.CATALOGO), chave = Avisos.chaveDas(l);
    if (!chave || N.estado().dispensado === chave) return false;
    const sozinho = (registro.Config || {}).Atualizar !== '0', quando = sozinho ? 'Entra quando você fechar o Premiere' : 'Abra o app PrimeMod para atualizar', viu = () => N.anotar({ dispensado: chave });
    const a = el('div', 'caiu'), ok = el('button', 'some'), diz = el('span', 'cresce', l.length > 1 ? l.length + ' mods com versão nova' : 'Versão nova: ' + tr(nome(l[0].id)));
    diz.title = tr(quando); a.append(diz); doTopo(a, l);
    if (temMudanca(l)) a.append(oQueMudou(l, quando, viu));
    ok.append(Icones.icone('limpar')); ok.setAttribute('aria-label', tr('Fechar')); ok.title = tr('Fechar'); ok.onclick = () => { viu(); desenhar(); };
    a.append(ok); c.append(a);
    return true;
  }
  // A linha do topo ganha o ícone do mod e vira um botão só: há uma coisa a ler, e não um aviso a dispensar.
  const doTopo = (a, l) => { a.className = 'caiu novo'; a.prepend(Icones.icone(l.length === 1 ? Icones.doMod(Mods.CATALOGO.find((m) => m.id === l[0].id) || {}).icone : 'etiqueta')); };
  let mudou = { mods: [], quando: '' };
  function mudancas() {
    const c = $('#corpo'); c.textContent = '';
    barra('O que mudou');
    for (const m of mudou.mods) {
      const a = el('section', 'capa novo'), u = el('ul', 'mudou'), v = el('span', 'versoes'), t = el('div', 'topo'), x = el('div', 'cresce'), q = quadro(Mods.CATALOGO.find((k) => k.id === m.id) || {}, true, 'grande'), nova = document.createElement('b');
      nova.textContent = m.para; if (m.de) v.append(m.de, Icones.icone('abre')); v.append(nova); x.append(el('strong', '', nome(m.id)), v); t.append(q, x);
      // Já vêm no idioma da pessoa: não passam pelo tradutor.
      for (const t of m.textos) { const i = document.createElement('li'); i.textContent = t; u.append(i); }
      a.append(t); if (m.textos.length) a.append(u); c.append(a);
    }
    const q = el('div', 'quando' + (mudou.quando === 'Já instalado' ? ' foi' : '')); q.append(el('span', 'cresce', mudou.quando));
    if (mudou.quando === 'Abra o app PrimeMod para atualizar') { const b = el('button', 'menor', 'Abrir'); b.onclick = () => { if (!Sistema.atualizacao.abrir()) recado('Não achei o app PrimeMod neste computador', 'ruim'); }; q.append(b); }
    c.append(q);
  }
  // Na primeira abertura de cada versão, uma linha apagada pergunta uma vez, e aceita um não.
  function convidar(c) {
    if (!doTeste || !doTeste.novo || (registro.Config || {}).Testes === '1') return;
    const a = el('div', 'caiu'), sim = el('button', '', 'Enviar resultado'), nao = el('button', 'some'), diz = el('button', 'cresce', acharam(doTeste.pacote));
    nao.append(Icones.icone('limpar')); nao.setAttribute('aria-label', tr('Agora não')); nao.title = tr('Agora não');
    diz.onclick = () => ir('#teste'); sim.onclick = () => mandarTeste(doTeste, sim);
    nao.onclick = () => { doTeste.dispensar(); doTeste.novo = false; desenhar(); };
    a.append(diz, sim, nao); c.append(a);
  }
  // Depois de uma queda: pergunta uma vez, e aceita um não.
  function perguntar(c) {
    const q = Sistema.relatos && (registro.Config || {}).Relatos !== '1' && Relato.pendente(Sistema.quedas(), Sistema.relatos.vistos(), Date.now());
    if (!q) return contar(c) || convidar(c);
    // Uma linha apagada, e não um cartão: é um convite, e quase sempre a queda foi do próprio Premiere.
    const a = el('div', 'caiu'), sim = el('button', '', 'Relatar'), nao = el('button', 'some'), diz = el('span', 'cresce', q.codigo === 'travou' ? 'O Premiere travou' : 'O Premiere caiu');
    a.append(Icones.icone('premiere'));
    if (q.culpado) diz.append(' · ' + tr(nome(q.culpado)));
    nao.append(Icones.icone('limpar')); nao.setAttribute('aria-label', tr('Agora não')); nao.title = tr('Agora não');
    sim.onclick = () => relatar(Relato.daQueda(q), Relato.chaveQueda(q));
    nao.onclick = () => { Sistema.relatos.marcar(Relato.chaveQueda(q), 'dispensado'); desenhar(); };
    a.append(diz, sim, nao); c.append(a);
  }
  function sozinho() {
    const l = el('div', 'linha'), n = el('span', 'cresce', 'Relatar falhas sozinho');
    n.append(dica('Quando um mod falhar ou o Premiere cair, o relatório vai sem perguntar. Os dados do PC só vão se você os incluiu'));
    l.append(n, interruptor('Relatar falhas sozinho', (registro.Config || {}).Relatos === '1', async (v) => { if (!(await Sistema.gravar({ Config: { Relatos: v ? '1' : '0' } }))) recado('Não consegui salvar', 'ruim'); (registro.Config = registro.Config || {}).Relatos = v ? '1' : '0'; }));
    return l;
  }
  // Problema e ideia são a mesma conversa com o criador: uma porta só, e aqui se escolhe.
  function abas(qual, id) {
    const g = el('div', 'grupo abas'), p = botao(qual ? '' : 'ativo', 'aviso', 'Problema'), i = botao(qual ? 'ativo' : '', 'ideia', 'Ideia');
    p.setAttribute('aria-pressed', String(!qual)); i.setAttribute('aria-pressed', String(!!qual));
    p.onclick = () => { if (qual) relatar(null, null, id); }; i.onclick = () => { if (!qual) sugerir(id); };
    g.append(p, i); return g;
  }
  function rosto(icone, titulo, sub) {
    const t = el('div', 'topo'), q = el('span', 'quadro ligado'), x = el('div', 'cresce');
    q.append(Icones.icone(icone)); x.append(el('b', '', titulo), el('small', '', sub)); t.append(q, x); return t;
  }

  // ---- Apoiar: os mesmos endereços e as mesmas marcas do app (primemod-app/src-tauri/src/lib.rs).
  const APOIOS = [['livepix', 'LivePix', 'Pix, para quem está no Brasil', 'https://livepix.gg/editorthreshold'], ['kofi', 'Ko-fi', 'Cartão ou PayPal, de qualquer país', 'https://ko-fi.com/thresholdeditor']];
  let pato = null;
  function apoiar() {
    const c = $('#corpo'), capa = el('section', 'capa apoio'), g = el('div', 'marcas'), co = el('button', 'coelho'), olho = el('i'); let abre = 0, pulo = null;
    c.textContent = ''; barra();
    for (const [id, nome, diz, url] of Idioma.qual() === 'pt' ? APOIOS : APOIOS.slice().reverse()) {
      const b = el('div', id), m = el('span', 'marca'), d = el('span', 'diz');
      b.setAttribute('aria-label', nome + ': ' + tr(diz)); d.append(el('span', 'cresce', diz), Icones.icone('janela'));
      b.append(m, d); b.onclick = () => Sistema.site(url); g.append(b);
      // Não é <button>: no navegador do Premiere 2020 ele não estica o que tem dentro, e a faixa da marca saía torta.
      b.tabIndex = 0; b.setAttribute('role', 'button'); b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.onclick(); } };
    }
    co.setAttribute('aria-label', 'PrimeMod'); co.append(olho);
    // Clicar no coelho, como no app: fecha os olhos, amassa, estica e apita. Cada clique recomeça, sem empilhar som.
    co.onclick = () => {
      if (!pato) { pato = new Audio(document.querySelector('link[rel=stylesheet]').href.replace(/[^/]*$/, 'apoio/rubber_duck.mp3')); pato.volume = .1; }
      pato.currentTime = 0; const toca = pato.play(); if (toca) toca.catch(() => {});
      co.classList.add('pisca'); clearTimeout(abre); abre = setTimeout(() => co.classList.remove('pisca'), 320);
      if (pulo) pulo.cancel();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      pulo = olho.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12, .84)', offset: .18 }, { transform: 'translateY(-9px) scale(.93, 1.1) rotate(-3deg)', offset: .45 }, { transform: 'scale(1.05, .95) rotate(1deg)', offset: .72 }, { transform: 'scale(.99, 1.02)', offset: .87 }, { transform: 'scale(1)' }], { duration: 430, easing: 'ease-out' });
    };
    capa.append(co, el('b', '', 'Apoiar o projeto'), el('p', '', 'O PrimeMod é de graça. Se ele te ajuda, você pode mandar um valor e uma mensagem'), g); c.append(capa);
  }

  function lista() {
    const c = $('#corpo'), onde = c.scrollTop;
    c.textContent = '';
    perguntar(c);
    barra('', [icone('coracao', 'Apoiar o projeto', () => ir('#apoiar'), 'apoia')].concat(Sistema.relatos ? [icone('aviso', 'Relatar um problema', () => relatar())] : [], [icone('pessoa', 'Créditos', () => ir('#creditos'))]), true);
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
      h.append(Icones.icone('premiere'), el('span', 'cresce', 'Quedas do Premiere'));
      i.append(Icones.icone('aviso'));
      x.append(el('b', '', 'Última: ' + dia(qs[0].quando)), el('small', '', 'Veja o que estava ligado'));
      abre.append(i, x, Icones.icone('abre', 'seta')); abre.onclick = () => ir('#quedas');
      t.append(abre); a.append(t); q.append(a); s.append(h, q); c.append(s);
    }
    c.scrollTop = onde;
  }
  const dia = (iso) => { const d = new Date(iso); if (Idioma.qual() === 'en') return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); const n = (v) => String(v).padStart(2, '0'); return `${n(d.getDate())}/${n(d.getMonth() + 1)}, ${n(d.getHours())}:${n(d.getMinutes())}`; };
  const nome = (id) => (daLista(id) || { nome: id === 'motor' ? 'motor dos mods' : id }).nome;

  function quedas() {
    const c = $('#corpo'), qs = Sistema.quedas(), h = el('p', 'nota', 'Veja o que estava ligado');
    c.textContent = '';
    barra('Quedas do Premiere');
    h.append(dica('Estar ligado não quer dizer que causou. Se os mesmos mods aparecem sempre, desligue um de cada vez'));
    c.append(h);
    if (!qs.length) c.append(el('p', 'vazio', 'Nenhuma queda anotada'));
    for (const q of qs) {
      const a = el('section', 'capa'), b = botao('menor', 'copiar', 'Copiar para pedir ajuda');
      a.append(el('b', '', dia(q.quando)), comPr('small', q.premiere, q.codigo === 'travou' ? 'Parou de responder' : 'Parou dentro de: ' + q.onde));
      if (q.culpado) { const v = el('div', 'aviso'); v.append(Icones.icone('aviso'), el('span', 'cresce', 'Parou dentro de: ' + nome(q.culpado))); a.append(v); }
      a.append(el('p', '', q.mods.length ? 'Ligados: ' + q.mods.map((m) => nome(m.id)).join(', ') : 'Nenhum mod ligado'));
      b.onclick = () => { copiar(tr(Quedas.emTexto(q))); recado('Copiado', 'bom'); };
      a.append(b);
      if (Sistema.relatos) { const foi = Sistema.relatos.vistos()[Relato.chaveQueda(q)] === 'enviado', r = el('button', 'menor', foi ? 'Já enviado' : 'Relatar'); r.disabled = foi; r.onclick = () => relatar(Relato.daQueda(q), Relato.chaveQueda(q)); a.append(r); }
      c.append(a);
    }
    if (qs.length) { const r = botao('texto', 'limpar', 'Limpar lista'); r.onclick = () => { if (!Sistema.esquecerQuedas()) recado('Não consegui limpar', 'ruim'); desenhar(); }; c.append(r); }
  }

  let rolagem = 0, explica = {}, verMenu = null;
  // Ao voltar, a lista reaparece onde estava.
  function ir(id) { const c = $('#corpo'); if (id && !tela) rolagem = c.scrollTop; tela = id; explica = {}; abertos = {}; Cor.fechar(); desenhar(); c.scrollTop = id ? 0 : rolagem; }

  // Grava depois de um instante parado: arrastar um controle muda muitas vezes por segundo.
  const pendentes = {};
  function mudar(id, valores, ja) {
    Object.assign(mod(id).valores, valores);
    if (verMenu) verMenu();
    if (meus && Object.keys(valores).some((k) => k.indexOf('customTheme.') === 0)) acompanharTema(id);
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
    const zera = icone('desfazer', 'Voltar ao padrão', () => { const p = {}; for (const o of cat.opcoes) if (o.chave) p[o.chave] = o.padrao; mudar(id, p, true); desenhar(); });
    barra('', (cat.opcoes.some((o) => o.chave) ? [zera] : []).concat(Sistema.relatos ? [icone('aviso', 'Relatar um problema', () => relatar(falhou(id), falhou(id) && Relato.chaveMod(falhou(id)), id))] : []));
    const capa = el('section', 'capa'), t = el('div', 'topo'), x = el('div', 'cresce');
    x.append(el('b', '', m.nome), el('small', '', m.resumo));
    t.append(quadro(Object.assign({}, cat, m), m.ligado, 'grande'), x, interruptor(m.nome, m.ligado, (v) => alternar(m, v)));
    capa.append(t);
    if (m.nota) capa.append(el('p', 'nota', m.nota));
    if (m.aviso) capa.append(aviso(m));
    c.append(capa);
    // Fica a mesma ao redesenhar a tela: mudar uma opção não corta a animação.
    if (explica.id !== id) explica = { id, e: Explica.MODS[id] && !(window.PreviaMenu && id === PreviaMenu.ID) && Explica.palco(Explica.MODS[id], m.nome), parent: id === 'premiere-curvas' && Explica.palco(Explica.MODS.parenting, 'Parenting') };
    // Nos Menus, no lugar da animação vai o próprio menu, com as escolhas de agora.
    const vivo = window.PreviaMenu && id === PreviaMenu.ID;
    verMenu = null;
    if (vivo) {
      let p = PreviaMenu.criar(m.valores);
      const d = el('details', 'menu-passos'), ol = el('ol'); ol.append(...Explica.MODS[id].passos.map((x) => el('li', '', x))); d.append(el('summary', '', 'Como usar'), ol);
      d.open = !!abertos[id + '/passos']; d.ontoggle = () => { abertos[id + '/passos'] = d.open; };
      capa.append(p, d);
      verMenu = () => { const n = PreviaMenu.criar(mod(id).valores); p.replaceWith(n); p = n; };
    } else if (explica.e) capa.append(explica.e);
    // As linhas seguidas ficam no mesmo quadro; um título ou a paleta começa outro.
    let q = null, onde2 = c;
    const linha = (l) => { if (!q) onde2.append(q = el('div', 'quadra')); q.append(l); };
    if (cat.opcoes.length && !['titulo', 'paleta'].includes(cat.opcoes[0].tipo)) c.append(el('h3', '', 'Ajustes'));
    for (const o of cat.opcoes) {
      if (o.so && m.valores[o.so[0]] !== o.so[1]) continue;
      if (o.tipo === 'titulo') {
        q = null; onde2 = c;
        if (!o.fechado) { c.append(el('h3', '', o.nome)); continue; }
        // O que quase ninguém mexe: fechado, e continua aberto se a tela se redesenhar.
        const d = el('details', 'avancado'), k = id + o.nome; d.append(el('summary', '', o.nome)); d.open = !!abertos[k]; d.ontoggle = () => { abertos[k] = d.open; };
        c.append(onde2 = d); continue;
      }
      if (o.tipo === 'paleta') { q = null; paleta(c, id, o); continue; }
      const l = el('div', 'linha'), v = m.valores[o.chave], nome = el('span', 'cresce', o.nome);
      l.append(nome);
      if (o.dica) nome.append(dica(o.dica, Explica.CENAS[id + '/' + o.chave]));
      if (o.tipo === 'liga') l.append(interruptor(o.nome, v === 'true', (x) => mudar(id, { [o.chave]: String(x) }, true)));
      if (o.tipo === 'escolha' && o.etiquetas) { etiqueta(l, id, o); linha(l); continue; }
      if (o.tipo === 'escolha') {
        const com = vivo && PreviaMenu.desenho(o.chave, o.valores[0][0]), g = el('div', 'grupo' + (o.valores.length === 3 ? ' tres' : '') + (com ? ' desenhos' + (o.valores.length === 4 ? ' quatro' : '') : ''));
        if (o.valores.length > 2) l.classList.add('embaixo');  // muitos nomes não cabem ao lado
        for (const [val, n] of o.valores) { const b = el('button', val === v ? 'ativo' : '', com ? '' : n); if (com) b.append(PreviaMenu.desenho(o.chave, val), el('span', '', n)); b.setAttribute('aria-pressed', String(val === v)); b.onclick = () => { mudar(id, { [o.chave]: val }, true); desenhar(); }; g.append(b); }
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
      if (o.tipo === 'cor') q.classList.add('duas');
    }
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

  // As cores que as etiquetas do Premiere têm de fábrica, na ordem delas.
  const ETIQUETAS = ['#a690e0', '#729acc', '#29d698', '#e384e3', '#2fbfde', '#51b858', '#f76fa4', '#eda63b', '#970097', '#3c3cff', '#2c8080', '#e732e7', '#cec195', '#1d7a21', '#8b4513', '#e2e264'];
  let abertos = {};
  function etiqueta(l, id, o) {
    const k = id + '/' + o.chave, v = mod(id).valores[o.chave], abre = el('button', 'etiqueta'), nomeDe = (o.valores.find((x) => x[0] === v) || ['', ''])[1];
    const bola = (val) => { const i = el('i', 'bola' + (ETIQUETAS[val] ? '' : ' nada')); if (ETIQUETAS[val]) i.style.background = ETIQUETAS[val]; return i; };
    abre.append(bola(v), el('span', '', nomeDe), Icones.icone('abre', 'seta'));
    abre.setAttribute('aria-expanded', String(!!abertos[k])); abre.setAttribute('aria-label', tr('Cor: ' + o.nome) + ', ' + tr(nomeDe));
    // Uma cartela por vez: abrir outra fecha a que estava.
    abre.onclick = () => { const ja = abertos[k]; for (const x of o.valores.length ? Object.keys(abertos) : []) if (x.indexOf(id + '/') === 0) delete abertos[x]; if (!ja) abertos[k] = true; desenhar(); };
    l.append(abre);
    if (!abertos[k]) return;
    const g = el('div', 'cartela'); l.classList.add('aberta');
    for (const [val, n] of o.valores) {
      const b = el('button', val === v ? 'ativo' : ''); b.append(bola(val)); b.title = tr(n); b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', String(val === v));
      b.onclick = () => { delete abertos[k]; mudar(id, { [o.chave]: val }, true); desenhar(); };
      g.append(b);
    }
    l.append(g);
  }

  // ---- Temas: os prontos e os da pessoa, que ficam guardados com nome (Sistema.temas). O que está em uso é sempre o "custom" do motor.
  let meus = null, salvaTemas = null;
  function temas(id) {
    if (meus) return meus;
    meus = (Sistema.temas && Sistema.temas.ler()) || null;
    if (!meus) {
      // Quem já tinha feito um tema, no tempo em que só cabia um, encontra ele aqui.
      const v = mod(id).valores, cs = daLista(id).opcoes.filter((o) => /^customTheme\./.test(o.chave || ''));
      meus = { atual: 0, lista: v.palette === 'custom' || cs.some((o) => v[o.chave] !== o.padrao) ? [{ nome: tr('Meu tema'), tema: Mods.temaTexto(v) }] : [] };
    }
    return meus;
  }
  function guardarTemas() { clearTimeout(salvaTemas); salvaTemas = setTimeout(() => { if (Sistema.temas && !Sistema.temas.gravar(meus)) recado('Não consegui salvar', 'ruim'); }, 200); }
  // Mexeu numa cor com um tema seu em uso: é nele que ela fica.
  function acompanharTema(id) {
    const v = mod(id).valores, m = meus && v.palette === 'custom' && meus.lista[meus.atual];
    if (m) { m.tema = Mods.temaTexto(v); guardarTemas(); }
  }
  function paleta(c, id, o) {
    const v = mod(id).valores, atual = v[o.chave], T = temas(id), prontos = window.PALETAS || [], g = el('div', 'paletas'), p = el('div', 'paletas');
    // Uma janelinha com as cores do tema: fundo, painel, borda e destaque.
    const cartao = (nome, x, ativo, faz) => {
      const b = el('button', ativo ? 'ativo' : ''), s = el('span', 'mini'), a = el('i'), d = el('i', 'traco'), n = el('small'); n.textContent = nome;
      s.style.background = x.base; s.style.borderColor = x.border || x.raised; a.style.background = x.raised; d.style.background = x.highlight || x.accent || x.text || '#888';
      s.append(a, d); b.append(s, n); b.title = nome; b.setAttribute('aria-pressed', String(ativo)); b.onclick = faz; return b;
    };
    const novo = (icone, texto, faz) => { const b = botao('novo', icone, texto); b.onclick = faz; return b; };
    const usar = (i) => { T.atual = i; guardarTemas(); mudar(id, Object.assign({ [o.chave]: 'custom' }, Mods.lerTema(T.lista[i].tema)), true); desenhar(); };
    const criar = (tema) => { let n = T.lista.length + 1; const nome = () => (n === 1 ? tr('Meu tema') : tr('Meu tema ' + n)); while (T.lista.some((x) => x.nome === nome())) n++; T.lista.push({ nome: nome(), tema }); usar(T.lista.length - 1); };
    const cores = (texto) => { const r = {}, l = Mods.lerTema(texto) || {}; for (const k of Mods.CORES) r[k] = l['customTheme.' + k]; return r; };
    T.lista.forEach((x, i) => g.append(cartao(x.nome, cores(x.tema), atual === 'custom' && i === T.atual, () => usar(i))));
    g.append(novo('mais', 'Novo tema', () => {
      const q = prontos.find((x) => x.id === atual), w = {};
      for (const k of Mods.CORES) w['customTheme.' + k] = q ? q[k] || '' : v['customTheme.' + k];
      criar(Mods.temaTexto(w));
    }), novo('colar', 'Colar tema', () => {
      const t = area(); document.execCommand('paste'); const n = Mods.lerTema(t.value); t.remove();
      if (!n) return recado('Copie um tema antes de colar', 'ruim');
      criar(Mods.temaTexto(n)); recado('Tema colado', 'bom');
    }));
    for (const x of prontos) p.append(cartao(x.id[0].toUpperCase() + x.id.slice(1), x, x.id === atual, () => { mudar(id, { [o.chave]: x.id }, true); desenhar(); }));
    c.append(el('h3', '', 'Temas prontos'), p, el('h3', '', 'Meus temas'), g);
    const eu = atual === 'custom' && T.lista[T.atual];
    if (!eu) return;
    const e = el('div', 'nome-tema'), n = el('input', 'escreve');
    n.maxLength = 40; n.value = eu.nome; n.setAttribute('aria-label', tr('Nome do tema'));
    n.onchange = () => { eu.nome = n.value.trim() || eu.nome; guardarTemas(); desenhar(); };
    e.append(n, icone('copiar', 'Copiar tema', () => { copiar(Mods.temaTexto(mod(id).valores)); recado('Tema copiado', 'bom'); }),
      icone('lixo', 'Apagar tema', () => { T.lista.splice(T.atual, 1); T.atual = 0; guardarTemas(); if (T.lista.length) usar(0); else { mudar(id, { [o.chave]: o.padrao }, true); desenhar(); } recado('Tema apagado', 'bom'); }));
    c.append(e);
  }

  const area = (texto) => { const t = el('textarea', 'fora'); t.value = texto || ''; document.body.append(t); t.focus(); t.select(); return t; };
  const copiar = (texto) => { const t = area(texto); document.execCommand('copy'); t.remove(); };

  function desenhar() { const p = parceiros.find((x) => x.id === tela); if (p) parceiro(p); else if (tela === '#quedas') quedas(); else if (tela === '#relato') relato(); else if (tela === '#teste') teste(); else if (tela === '#mudou') mudancas(); else if (tela === '#ideia') ideias(); else if (tela === '#creditos') creditos(); else if (tela === '#apoiar') apoiar(); else if (tela && mod(tela)) opcoes(tela); else lista(); }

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
    if (Sistema.teste) { doTeste = await Sistema.teste(reg); $('#premiere').disabled = !doTeste; $('#premiere').title = doTeste ? tr('Teste desta versão') : ''; }
    for (const m of mods) if (m.acao === 'barrado' && Sistema.avisos) { const p = Sistema.avisos.motivo(m.id, m.mesmo, premiereAqui(), Idioma.qual()); if (p) m.aviso = 'Desligado pelo criador: ' + p; }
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
  // Desligado pelo criador: vale só para esta versão do mod.
  async function insistir(m, onde) {
    if (!(await Sistema.gravar({ ['Config\\' + m.id]: { [onde || 'Mesmo']: m.mesmo } }))) return recado('Não consegui salvar', 'ruim');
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
  $('#premiere').onclick = () => { if (doTeste) ir('#teste'); };
  if (versao) $('#premiere').append(Icones.icone('premiere'), versao);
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
