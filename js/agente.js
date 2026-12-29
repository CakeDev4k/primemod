// Roda escondido: põe os mods no Premiere quando ele abre e atende o menu da timeline.
'use strict';
(async function () {
  const fs = require('fs'), path = require('path');
  const pedidos = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'pedidos');
  try { fs.mkdirSync(pedidos, { recursive: true }); } catch (e) { return; }
  const reg = await Sistema.ler();
  await Sistema.primeiraVez(reg);
  const agora = await Sistema.ler();
  // Sem mod ligado, nada entra no Premiere: o painel chama o carregador ao ligar o primeiro.
  if (Mods.CATALOGO.some((c) => (agora['Config\\' + c.id] || {}).Ligado === '1')) for (let i = 0; i < 5 && (await Sistema.carregar()); i++) await new Promise((f) => setTimeout(f, 4000));

  // O script do nest é carregado na hora: fica fora do host.jsx, que todo painel relê.
  const aninhar = path.join(decodeURIComponent(Base.cep.getSystemPath('extension').replace(/^file:\/\/\/?/, '')), 'jsx', 'aninhar.jsx');
  const escapado = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  const nest = Aninhar.criar({
    espera: (ms) => new Promise((f) => setTimeout(f, ms)),
    avisa: (t) => { console.log(t); Base.cep.evalScript('$.thresholdAninhar.avisar(' + escapado({ texto: t }) + ')', () => {}); },
    // Por outro nome e trocado no fim: a janela nunca lê metade.
    conta: (t) => { const f = path.join(pedidos, '..', 'aninhar-' + Sistema.pid() + '.txt'); try { fs.writeFileSync(f + '.novo', t); fs.renameSync(f + '.novo', f); } catch (e) { /* a janela segue sem os nomes */ } },
    // Um arquivo por comando: a janela nativa apaga cada um ao cumprir.
    faz: (c) => { const f = path.join(pedidos, '..', 'aninhar-' + Sistema.pid() + '-' + c + '.fazer'); try { fs.writeFileSync(f, ''); } catch (e) { /* o passo seguinte percebe */ } },
    chama: (nome, d) => new Promise((ok, ruim) => Base.cep.evalScript('$.thresholdAninhar || $.evalFile(' + escapado(aninhar) + '); $.thresholdAninhar.' + nome + '(' + escapado(d || {}) + ')', (r) => {
      let v;
      try { v = JSON.parse(r); } catch (e) { return ruim(new Error('O Premiere não respondeu')); }
      if (v.ok) ok(v); else ruim(new Error(v.erro));
    })),
  });
  nest.conhecer();
  const atributos = Atributos.criar({
    host: Base.host, ligados: () => window.Vivo.ligados(), soltar: (s, f) => window.Vivo.soltar(s, f), espera: Gravador.dormir,
    avisa: (t) => Base.cep.evalScript('$.thresholdAninhar || $.evalFile(' + escapado(aninhar) + '); $.thresholdAninhar.avisar(' + escapado({ texto: t }) + ')', () => {}),
    conta: (t) => { const f = path.join(pedidos, '..', 'atributos-' + Sistema.pid() + '.txt'); try { fs.writeFileSync(f + '.novo', t); fs.renameSync(f + '.novo', f); } catch (e) { /* o botão fica apagado */ } },
  });

  // Lido a cada uso: é raro, e assim um arquivo novo vale sem reabrir o Premiere. O script mostra o próprio aviso.
  const duplicarNest = (dentro) => new Promise((f) => Base.cep.evalScript('$.evalFile(' + escapado(path.join(path.dirname(aninhar), 'duplicar-nest.jsx')) + '); $.thresholdNest.duplicar({ dentro: ' + dentro + ' })', f));

  let ocupado = false;
  async function atender() {
    if (ocupado) return;
    ocupado = true;
    try {
      if (!Sistema.pid() && fs.readdirSync(pedidos).length) await Sistema.carregar();
      for (const f of fs.readdirSync(pedidos)) {
        const m = /^duplicar-(?:nest-)?(\d+)-\d+$/.exec(f), c = path.join(pedidos, f);
        const an = /^aninhar-(abriu|mover|deixar|nada)-(\d+)-\d+$/.exec(f);
        if (an) {
          const novo = Date.now() - fs.statSync(c).mtimeMs < 15000;
          if (novo && an[2] !== Sistema.pid()) continue;
          const [abrir, prefixo, nome] = fs.readFileSync(c, 'utf8').split('\t');
          fs.unlinkSync(c);
          if (novo) { if (an[1] === 'abriu') nest.abriu(prefixo); else nest.fechou(an[1], prefixo, abrir === '1', nome || ''); }
          continue;
        }
        const at = /^atributos-(abriu|tirar)-(\d+)-\d+$/.exec(f);
        if (at) {
          const novo = Date.now() - fs.statSync(c).mtimeMs < 15000;
          if (novo && at[2] !== Sistema.pid()) continue;
          fs.unlinkSync(c);
          if (novo) atributos[at[1]]();
          continue;
        }
        if (f === 'acordar') { fs.unlinkSync(c); await Sistema.carregar(); ligarCano(); continue; }
        if (!m) continue;
        const velho = Date.now() - fs.statSync(c).mtimeMs > 15000;
        if (!velho && m[1] !== Sistema.pid()) continue;
        fs.unlinkSync(c);
        if (velho) continue; // pedido de um Premiere que já fechou
        const op = (await Sistema.ler())['Config\\premiere-duplicar-sequencia\\Opcoes'] || {};
        if (f.startsWith('duplicar-nest-')) { await duplicarNest(op.dentro !== 'false'); continue; }
        await Base.host('duplicar', { abrir: op.abrir !== 'false' });
      }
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

  fs.watch(pedidos, () => setTimeout(atender, 30));
  atender();
})();
