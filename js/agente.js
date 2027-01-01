// Roda escondido: põe os mods no Premiere quando ele abre e atende o menu da timeline.
'use strict';
(async function () {
  const local = JSON.parse(Base.cep.getHostEnvironment()).appUILocale || '';
  for (const m of Mods.CATALOGO) Idioma.por(m.idiomas);
  Idioma.usar(Idioma.de(local));
  if (Mods.MAC) return; // o Parenting já começou, em agente-parenting.js
  const fs = require('fs'), path = require('path');
  const pedidos = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'pedidos');
  try { fs.mkdirSync(pedidos, { recursive: true }); } catch (e) { return; }
  const reg = await Sistema.ler();
  // As DLLs dos mods leem daqui em que idioma escrever (nativo/compat/fala.h).
  if (local && (reg.Motor || {}).Idioma !== local) await Sistema.gravar({ Motor: { Idioma: local } });
  if (!['pt', 'en', 'es'].includes(Idioma.qual())) try {
    const f = path.join(path.dirname(pedidos), 'fala.txt');
    fs.writeFileSync(f + '.novo', Idioma.tudo(Idioma.qual()).map(([k, v]) => k + '\x1f' + v + '\x1e').join('')); fs.renameSync(f + '.novo', f);
  } catch (e) { console.log('fala: ' + e.message); }
  await Sistema.primeiraVez(reg);
  let laco = false, caiu = [];
  try { laco = Quedas.emLaco(caiu = await Sistema.verQuedas(), Sistema.quedas(), Date.now()); } catch (e) { console.log('quedas: ' + e.message); }
  const agora = await Sistema.ler();
  // Sem mod ligado, nada entra no Premiere: o painel chama o carregador ao ligar o primeiro.
  // Duas quedas seguidas logo ao abrir, sem se saber de quem: esta abertura fica sem os mods, para a pessoa chegar ao projeto dela.
  if (laco) Base.cep.evalScript('app.setSDKEventMessage(' + JSON.stringify(Idioma.t('O Premiere caiu duas vezes seguidas ao abrir. Desta vez, abriu sem os mods. Na próxima eles voltam')).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)) + ', "warning")', () => {});
  else if (Mods.CATALOGO.some((c) => (agora['Config\\' + c.id] || {}).Ligado === '1')) for (let i = 0; i < 5 && (await Sistema.carregar()); i++) await new Promise((f) => setTimeout(f, 4000));

  // Logo ao abrir, e a cada três horas: um mod com problema sério não pode esperar a pessoa abrir o Premiere de novo.
  const avisar = () => Sistema.avisos.buscar().catch((e) => console.log('avisos: ' + e.message));
  avisar(); setInterval(avisar, 3 * 3600000);
  // Versão nova de um mod da pessoa: um aviso pequeno do próprio Premiere, no canto, que some sozinho. Uma vez por versão, no máximo um por dia.
  async function anunciar() {
    try {
      const N = Sistema.novidades, c = (await Sistema.ler()).Config || {}, l = N && Avisos.novas(await N.buscar(), Mods.CATALOGO), chave = l && Avisos.chaveDas(l);
      if (!chave || c.AvisarNovas === '0' || !Avisos.podeAnunciar(N.estado(), chave, Date.now()) || !N.anotar({ anunciado: chave, quando: Date.now() })) return;
      const nome = (Mods.CATALOGO.find((m) => m.id === l[0].id) || {}).nome;
      // Cada frase por si: numa só, o nome do mod engoliria a segunda na tradução.
      const t = Idioma.t(l.length > 1 ? 'PrimeMod: ' + l.length + ' mods com versão nova' : 'PrimeMod: versão nova do mod ' + nome) + '. ' + Idioma.t(c.Atualizar === '0' ? 'Abra o app PrimeMod para atualizar' : 'Entra quando você fechar o Premiere');
      Base.cep.evalScript('app.setSDKEventMessage(' + JSON.stringify(t).replace(/[\u007f-\uffff]/g, (x) => '\\u' + ('000' + x.charCodeAt(0).toString(16)).slice(-4)) + ', "info")', () => {});
    } catch (e) { console.log('novidades: ' + e.message); }
  }
  setInterval(anunciar, 3 * 3600000);
  // Depois de o projeto abrir: procurar versão nova não tem pressa.
  setTimeout(async () => { try { Sistema.atualizacao.procurar(await Sistema.ler()); } catch (e) { console.log('atualizar: ' + e.message); } anunciar(); }, 60000);

  // O Windows disse em que mod o Premiere caiu: uma janela avisa e oferece relatar. Só nesta abertura, e depois de o projeto aparecer.
  if (Relato.deUmMod(caiu, Sistema.relatos.vistos(), Date.now(), Mods.CATALOGO.map((c) => c.id))) setTimeout(() => Base.cep.requestOpenExtension('com.threshold.modspremiere.queda', ''), 5000);

  // Como cada mod se saiu nesta versão do Premiere: só com o envio dos testes ligado, que é outra escolha.
  setTimeout(async () => {
    try {
      const r = await Sistema.ler(), t = (r.Config || {}).Testes === '1' && await Sistema.teste(r);
      if (t && t.deveIr) await t.mandar();
    } catch (e) { console.log('teste: ' + e.message); }
  }, 35000);

  // Só com o envio ligado pela pessoa no painel. Espera os mods entrarem, e cada problema vai uma vez.
  setTimeout(async () => {
    try {
      const r = await Sistema.ler(), c = r.Config || {}, R = Sistema.relatos;
      if (c.Relatos !== '1') return;
      const host = JSON.parse(Base.cep.getHostEnvironment()).appVersion || '', v = R.vistos();
      const l = caiu.map((q) => [Relato.chaveQueda(q), Relato.daQueda(q)]).concat(Relato.falhas(r, Mods.CATALOGO, Sistema.pid(), host, R.versaoApp()).map((f) => [Relato.chaveMod(f), f])).filter((x) => !v[x[0]]).slice(0, 5);
      const pc = l.length && c.RelatosPc === '1' ? await R.pc() : null;
      for (const [chave, base] of l) if ((await R.mandar(Relato.montar(base, { id: R.novoId(), mensagem: '', contato: '', pc }))) === 'ok') R.marcar(chave, 'enviado');
    } catch (e) { console.log('relato: ' + e.message); }
  }, 30000);

  const raiz = decodeURIComponent(Base.cep.getSystemPath('extension').replace(/^file:\/\/\/?/, '')), dados = path.dirname(pedidos);
  const escapado = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  // Mod instalado: cada arquivo é conferido na hora de usar. Na pasta do painel só há mods de quem desenvolve.
  const onde = (m, arquivo) => { if (!m.pasta) return path.join(raiz, 'mods', m.id, arquivo); Instalados.arquivo(Instalados.ferramentas, m, arquivo); return path.join(m.pasta, arquivo); };
  // O que cada mod recebe em Agente.mod(id, (A) => ...). Descrito em mods/LEIA.md.
  const kit = (m) => ({
    t: Idioma.t, lingua: Idioma.qual, pid: Sistema.pid, espera: Gravador.dormir, host: Base.host, parenting: window.Vivo, ferramentas: window.Oficina,
    opcoes: async () => Object.assign(Object.fromEntries(m.opcoes.filter((o) => o.chave).map((o) => [o.chave, o.padrao])), (await Sistema.ler())['Config\\' + m.id + '\\Opcoes']),
    // Por outro nome e trocado no fim: quem lê nunca pega metade.
    escrever: (nome, texto) => { const f = path.join(dados, nome); fs.writeFileSync(f + '.novo', texto); fs.renameSync(f + '.novo', f); },
    // Um .jsx da pasta do mod, que cria $.<objeto>. Entra no primeiro uso; com sempre, a cada uso.
    script: (arquivo, objeto, sempre) => (nome, d) => new Promise((ok, ruim) => Base.cep.evalScript((sempre ? '' : '$.' + objeto + ' || ') + '$.evalFile(' + escapado(onde(m, arquivo)) + '); $.' + objeto + '.' + nome + '(' + escapado(d || {}) + ')', (r) => {
      let v;
      try { v = JSON.parse(r); } catch (e) { return ruim(new Error('O Premiere não respondeu')); }
      if (v.ok) ok(v); else ruim(new Error(v.erro));
    })),
  });
  let saiu = false; // a página vai recarregar: nada dela continua
  // O relógio do Node: o do navegador anda a um passo por segundo numa página escondida, como esta.
  const pulso = Pulso.criar({ pergunta: () => Base.host('pulso'), depois: (f, ms) => (saiu ? 0 : require('timers').setTimeout(f, ms)), avisa: (id, e) => console.log(id + ': ' + (e.message || e)) });
  Vivo.ritmo(pulso);
  const mods = window.Agente = AgenteMods.criar({
    pulso,    catalogo: Mods.CATALOGO, kit, avisa: (t) => console.log(t),
    carregar: (id, arquivo) => new Promise((ok, ruim) => {
      const s = document.createElement('script'), m = Mods.CATALOGO.find((c) => c.id === id);
      if (m.pasta) { s.textContent = Instalados.arquivo(Instalados.ferramentas, m, arquivo).toString('utf8'); document.body.append(s); return ok(); }
      s.src = './mods/' + id + '/' + arquivo; s.onload = ok; s.onerror = () => ruim(new Error('não abriu ' + arquivo));
      document.body.append(s);
    }),
    disco: { nomes: () => fs.readdirSync(pedidos), idade: (f) => Date.now() - fs.statSync(path.join(pedidos, f)).mtimeMs, texto: (f) => fs.readFileSync(path.join(pedidos, f), 'utf8'), apagar: (f) => fs.unlinkSync(path.join(pedidos, f)) },
  });
  // O script de um mod desligado à distância para junto com a DLL dele.
  const aqui = (JSON.parse(Base.cep.getHostEnvironment()).appVersion || ''), barrado = (r, id) => { const v = (Mods.CATALOGO.find((c) => c.id === id) || {}).versao || ''; return Avisos.bate((r[id] || {}).Barrado, v, (r.Motor || {}).Premiere || aqui) && (r['Config\\' + id] || {}).MesmoBarrado !== v; };
  const iniciar = async () => { const r = await Sistema.ler(); await mods.iniciar((id) => (r['Config\\' + id] || {}).Ligado === '1' && !barrado(r, id)); };
  await iniciar();

  // trocar.mjs liga e desliga por aqui: o registro que um programa de fora enxerga pode ser uma cópia só dele.
  async function trocar(f) {
    let p;
    try { p = JSON.parse(fs.readFileSync(path.join(pedidos, f), 'utf8')); fs.unlinkSync(path.join(pedidos, f)); } catch (e) { return; }
    if (!Mods.CATALOGO.some((c) => c.id === p.id)) return;
    if (p.ligado !== undefined) await Sistema.gravar({ ['Config\\' + p.id]: { Ligado: p.ligado === '1' ? '1' : '0' } });
    const r = await Sistema.ler(), st = r[p.id] || {};
    const s = path.join(dados, f + '.txt');
    fs.writeFileSync(s + '.novo', JSON.stringify({ ligado: (r['Config\\' + p.id] || {}).Ligado || '0', motor: String(st.Pid) === Sistema.pid() ? st.Motor : '' })); fs.renameSync(s + '.novo', s);
  }

  let ocupado = false, denovo = false;
  async function atender() {
    // Um pedido que chega no meio de outro não pode esperar o próximo aviso do Windows, que pode não vir.
    if (ocupado) { denovo = true; try { mods.anotar(); } catch (e) { /* a pasta sumiu: o próximo aviso cria */ } return; }
    ocupado = true; denovo = false;
    try {
      const l = fs.readdirSync(pedidos);
      // Script de um mod mudou (trocar.mjs): a página escondida começa de novo. O cano antigo prenderia o lugar do novo,
      // e no CEP os relógios da página velha seguem andando depois da recarga: sem o "saiu", ela se ligaria de novo e calaria o gráfico.
      if (l.includes('recarregar')) { fs.unlinkSync(path.join(pedidos, 'recarregar')); saiu = true; vigia.close(); if (cano) cano.destroy(); location.reload(); return; }
      for (const f of l) if (/^troca-\d+$/.test(f)) await trocar(f);
      if (!Sistema.pid() && l.length) await Sistema.carregar();
      if (l.includes('acordar')) { fs.unlinkSync(path.join(pedidos, 'acordar')); await Sistema.carregar(); ligarCano(); await iniciar(); }
      // O motor avisa quando um mod entra ou sai: os relógios de quem saiu param.
      const mudou = 'mudou-' + Sistema.pid() + '-0';
      if (l.includes(mudou)) { fs.unlinkSync(path.join(pedidos, mudou)); await iniciar(); }
      await mods.atender(Sistema.pid(), iniciar);
    } catch (e) { /* o próximo aviso tenta de novo */ }
    ocupado = false;
    if (denovo && !saiu) setTimeout(atender, 0);
  }
  // Diz ao script onde está o motor: o PrimeSearch grava as alças dos presets por ele.
  let avisado = '';
  async function avisarMotor() {
    const pid = Sistema.pid();
    if (saiu || !pid || pid === avisado) return;
    avisado = pid;
    try { await Base.host('motor', { dll: path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'exec', 'motor-' + pid + '.dll') }); } catch (e) { avisado = ''; }
  }
  setInterval(avisarMotor, 2000);
  avisarMotor();
  // O gráfico do Effect Controls vive no Premiere e pede tudo por aqui.
  let cano = null, resto = '', fila = Promise.resolve(), vivo = null;
  const responder = (s) => { if (cano) cano.write(s + '\n.\n'); };
  // Uma resposta que se perde não pode calar os pedidos seguintes: a fila é uma só. Gravar em projeto grande demora mais.
  const noPrazo = (p, ms) => { let t; return Promise.race([p, new Promise((_, ruim) => { t = setTimeout(() => ruim(new Error('O Premiere não respondeu')), ms); })]).finally(() => clearTimeout(t)); };
  async function pedido(l) {
    if (l[0] === 'V') { if (vivo !== l) return; vivo = null; }
    const dll = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'exec', 'motor-' + Sistema.pid() + '.dll');
    try {
      const r = await noPrazo(Base.host('grafico', { linha: l, dll }), l[0] === 'G' ? 60000 : 6000);
      if (r.texto) responder(r.texto.replace(/^([AE]\t)([^\n\t]+)/gm, (_, a, b) => a + Idioma.t(b)));
    } catch (e) { responder((l[0] === 'L' ? 'A\t' : 'E\t') + Idioma.t(String(e.message || e)).replace(/[\r\n\t]/g, ' ')); }
  }
  async function ligarCano() {
    if (saiu || cano || !Sistema.pid()) return;
    const c = cano = require('net').connect('\\\\.\\pipe\\ThresholdMods-curvas-' + Sistema.pid());
    c.setEncoding('utf8');
    c.on('data', (d) => {
      const ls = (resto + d).split('\n');
      resto = ls.pop();
      // Do arrasto só interessa o último; gravação e leitura ficam na ordem.
      for (const l of ls) if (l) {
        if (l[0] === 'P') { Vivo.pedido(l); continue; }
        if (l === 'L' || l === 'S') Vivo.olha();
        if (l === 'S') continue;
        if (l[0] === 'V') vivo = l; fila = fila.then(() => pedido(l)); }
    });
    c.on('connect', () => Vivo.grafico(responder));
    c.on('error', () => {});
    c.on('close', () => { cano = null; resto = ''; Vivo.grafico(null); });
  }
  setInterval(ligarCano, 2000);
  ligarCano();

  const vigia = fs.watch(pedidos, () => setTimeout(atender, 30));
  atender();
})();
