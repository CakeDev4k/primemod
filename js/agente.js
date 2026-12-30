// Roda escondido: põe os mods no Premiere quando ele abre e atende o menu da timeline.
'use strict';
(async function () {
  if (Mods.MAC) return; // o Parenting já começou, em agente-parenting.js
  const fs = require('fs'), path = require('path');
  const pedidos = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'pedidos');
  try { fs.mkdirSync(pedidos, { recursive: true }); } catch (e) { return; }
  const reg = await Sistema.ler();
  await Sistema.primeiraVez(reg);
  try { await Sistema.verQuedas(); } catch (e) { console.log('quedas: ' + e.message); }
  const agora = await Sistema.ler();
  // Sem mod ligado, nada entra no Premiere: o painel chama o carregador ao ligar o primeiro.
  if (Mods.CATALOGO.some((c) => (agora['Config\\' + c.id] || {}).Ligado === '1')) for (let i = 0; i < 5 && (await Sistema.carregar()); i++) await new Promise((f) => setTimeout(f, 4000));

  const raiz = decodeURIComponent(Base.cep.getSystemPath('extension').replace(/^file:\/\/\/?/, '')), dados = path.dirname(pedidos);
  const escapado = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  // Mod instalado: cada arquivo é conferido na hora de usar. Na pasta do painel só há mods de quem desenvolve.
  const onde = (m, arquivo) => { if (!m.pasta) return path.join(raiz, 'mods', m.id, arquivo); Instalados.arquivo(Instalados.ferramentas, m, arquivo); return path.join(m.pasta, arquivo); };
  // O que cada mod recebe em Agente.mod(id, (A) => ...). Descrito em mods/LEIA.md.
  const kit = (m) => ({
    pid: Sistema.pid, espera: Gravador.dormir, host: Base.host, parenting: window.Vivo, ferramentas: window.Oficina,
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
  const mods = window.Agente = AgenteMods.criar({
    catalogo: Mods.CATALOGO, kit, avisa: (t) => console.log(t),
    carregar: (id, arquivo) => new Promise((ok, ruim) => {
      const s = document.createElement('script'), m = Mods.CATALOGO.find((c) => c.id === id);
      if (m.pasta) { s.textContent = Instalados.arquivo(Instalados.ferramentas, m, arquivo).toString('utf8'); document.body.append(s); return ok(); }
      s.src = './mods/' + id + '/' + arquivo; s.onload = ok; s.onerror = () => ruim(new Error('não abriu ' + arquivo));
      document.body.append(s);
    }),
    disco: { nomes: () => fs.readdirSync(pedidos), idade: (f) => Date.now() - fs.statSync(path.join(pedidos, f)).mtimeMs, texto: (f) => fs.readFileSync(path.join(pedidos, f), 'utf8'), apagar: (f) => fs.unlinkSync(path.join(pedidos, f)) },
  });
  const iniciar = async () => { const r = await Sistema.ler(); await mods.iniciar((id) => (r['Config\\' + id] || {}).Ligado === '1'); };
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

  let ocupado = false;
  async function atender() {
    if (ocupado) return;
    ocupado = true;
    try {
      const l = fs.readdirSync(pedidos);
      // Script de um mod mudou (trocar.mjs): a página escondida começa de novo. O cano antigo prenderia o lugar do novo.
      if (l.includes('recarregar')) { fs.unlinkSync(path.join(pedidos, 'recarregar')); vigia.close(); if (cano) cano.destroy(); location.reload(); return; }
      for (const f of l) if (/^troca-\d+$/.test(f)) await trocar(f);
      if (!Sistema.pid() && l.length) await Sistema.carregar();
      if (l.includes('acordar')) { fs.unlinkSync(path.join(pedidos, 'acordar')); await Sistema.carregar(); ligarCano(); await iniciar(); }
      await mods.atender(Sistema.pid(), iniciar);
    } catch (e) { /* o próximo aviso tenta de novo */ }
    ocupado = false;
  }
  // Diz ao script onde está o motor: o PrimeSearch grava as alças dos presets por ele.
  let avisado = '';
  async function avisarMotor() {
    const pid = Sistema.pid();
    if (!pid || pid === avisado) return;
    avisado = pid;
    try { await Base.host('motor', { dll: path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'exec', 'motor-' + pid + '.dll') }); } catch (e) { avisado = ''; }
  }
  setInterval(avisarMotor, 2000);
  avisarMotor();
  // O gráfico do Effect Controls vive no Premiere e pede tudo por aqui.
  let cano = null, resto = '', fila = Promise.resolve(), vivo = null;
  const responder = (s) => { if (cano) cano.write(s + '\n.\n'); };
  async function pedido(l) {
    if (l[0] === 'V') { if (vivo !== l) return; vivo = null; }
    const dll = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'exec', 'motor-' + Sistema.pid() + '.dll');
    try {
      const r = await Base.host('grafico', { linha: l, dll });
      if (r.texto) responder(r.texto);
    } catch (e) { responder((l[0] === 'L' ? 'A\t' : 'E\t') + String(e.message || e).replace(/[\r\n\t]/g, ' ')); }
  }
  async function ligarCano() {
    if (cano || !Sistema.pid()) return;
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
