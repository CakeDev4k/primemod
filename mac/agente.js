// O agente escondido no Mac. No Windows quem pede trabalho aos scripts dos mods são as DLLs, pelo menu e pelo teclado; aqui é o painel
// (mac/painel.js), e os scripts são os mesmos (mods/<id>/agente.js e .jsx). Nada é injetado no Premiere.
'use strict';
(function () {
  const fs = require('fs'), path = require('path'), os = require('os'), cep = Base.cep, MODS = window.CATALOGO || [];
  for (const m of MODS) Idioma.por(m.idiomas);
  Idioma.por(window.TEXTOS_MAC);
  Idioma.usar(Idioma.de(JSON.parse(cep.getHostEnvironment()).appUILocale));
  const mod = (id) => MODS.find((m) => m.id === id);
  const escapado = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  const MUDO = 'O Premiere não respondeu';
  // expressao: o que roda no Premiere, e devolve o texto { ok, ... } ou { ok: false, erro }.
  const roda = (expressao) => new Promise((ok, ruim) => cep.evalScript(expressao, (r) => {
    let v;
    try { v = JSON.parse(r); } catch (e) { return ruim(new Error(MUDO)); }
    if (v.ok) ok(v); else ruim(new Error(v.erro || MUDO));
  }));
  const abre = (arquivo, objeto, sempre) => (sempre ? '' : '$.' + objeto + ' || ') + '$.evalFile(' + escapado(Casa.raiz + '/' + arquivo) + ');';
  const mac = (nome, d) => roda(abre('mac/mac.jsx', 'thresholdMac') + ' $.thresholdMac.' + nome + '(' + escapado(d || {}) + ')');
  // As expressões leem as curvas dos keyframes pelo motor, que é uma DLL. mac.jsx empresta uma leitura simples só durante a chamada.
  const EMPRESTA = { 'premiere-expressoes': (chama) => abre('mac/mac.jsx', 'thresholdMac') + ' $.thresholdMac.comCurvas(function () { return ' + chama + '; })' };

  // ------------------------------------------------------------ o que cada mod recebe (mods/LEIA.md)
  const pulso = Pulso.criar({ pergunta: () => Base.host('pulso'), depois: (f, ms) => require('timers').setTimeout(f, ms), avisa: (id, e) => console.log(id + ': ' + (e.message || e)) });
  Vivo.ritmo(pulso);
  // Sem isto ninguém olharia se o vídeo está tocando, e a conferência dos vínculos seguiria na pressa de sempre.
  pulso.entra({ nome: 'parenting', vivo: () => Vivo.ligados().length > 0, ms: 450, folga: 1e9, f() {} });
  // Recado que no Windows sairia na tela do Premiere: aqui ele é a resposta do botão que a pessoa apertou.
  let recados = null;
  Vivo.aviso = (botao, titulo, detalhe, tipo) => { const r = { texto: titulo + (detalhe ? '. ' + detalhe : ''), ruim: tipo === 'erro' }; if (recados) recados.push(r); else conta({ recado: r }); return true; };
  // Onde a DLL leria um arquivo, o painel ouve daqui.
  const ouve = {};
  const kit = (m) => ({
    t: Idioma.t, lingua: Idioma.qual, pid: Sistema.pid, espera: Gravador.dormir, parenting: Vivo, ferramentas: Oficina,
    // O Ctrl+Z do Premiere não conhece mudança feita por script, e sem o motor nada a junta num passo: desfazer pelo histórico apagaria o
    // trabalho da pessoa. Quem volta é a cópia que js/agente-ferramentas.js guardou.
    host: (nome, d) => (nome === 'parDesfazer' ? Oficina.voltar() : Base.host(nome, d)),
    opcoes: async () => Casa.opcoes(m),
    escrever: (nome, texto) => {
      if (ouve[m.id] && ouve[m.id](nome, texto)) return;
      const f = path.join(Casa.pasta, nome);
      fs.writeFileSync(f + '.novo', texto); fs.renameSync(f + '.novo', f);
    },
    // pasta: onde o Premiere grava as fotos que alguns scripts tiram.
    script: (arquivo, objeto, sempre) => (nome, d) => {
      // Refazer a expressão sozinho, quando o clipe estica ou a pessoa mexe num keyframe, mexeria em keyframe dela: aqui, só quando ela pedir.
      if (nome === 'animadas') return Promise.resolve({ l: [] });
      const chama = '$.' + objeto + '.' + nome + '(' + escapado(Object.assign({ pasta: Casa.pasta + '/' }, d)) + ')';
      return roda(abre('mods/' + m.id + '/' + arquivo, objeto, sempre) + ' ' + (EMPRESTA[m.id] ? EMPRESTA[m.id](chama) : chama));
    },
    relogio: (ms, f, folga) => pulso.entra({ nome: m.id, vivo: () => Casa.opcoes(m).auto === 'true', ms, folga, f }),
  });
  const kits = {}, doMod = (id) => (kits[id] = kits[id] || kit(mod(id))), comandos = {}, fabricas = {};
  // Os scripts dos mods vêm depois deste na página, e se apresentam aqui. A cor só começa quando a pessoa a liga: ela trabalha sozinha.
  window.Agente = { mod: (id, f) => { fabricas[id] = f; if (id !== 'premiere-cor-automatica' || Casa.opcoes(mod(id)).auto === 'true') entrar(id); } };
  function entrar(id) { const f = fabricas[id]; delete fabricas[id]; if (f) Object.assign(comandos, f(doMod(id))); }

  // ------------------------------------------------------------ um botão de cada vez
  let fila = Promise.resolve(), volta = null; // volta: { nome, f }, o Desfazer do painel
  const noPrazo = (p, ms) => { let t; return Promise.race([p, new Promise((_, ruim) => { t = setTimeout(() => ruim(new Error(MUDO)), ms); })]).finally(() => clearTimeout(t)); };
  function vez(f) { const r = fila.then(() => noPrazo(f(), 90000)); fila = r.catch(() => {}); return r; }
  // Roda e devolve o que o mod diria na tela. Um recado de erro vira erro.
  async function ouvindo(f) {
    const meus = recados = [];
    let r;
    try { r = await f(); } finally { recados = null; }
    const ruim = meus.find((x) => x.ruim);
    if (ruim) throw new Error(ruim.texto);
    return meus.length ? meus[meus.length - 1].texto : typeof r === 'string' ? r : '';
  }
  const comando = (nome) => (texto) => ouvindo(() => comandos[nome](texto || '', 0));
  // Âncora e Posição mudam sem passar pelo histórico: o painel oferece o próprio Desfazer.
  async function comVolta(nome, f) { const r = await ouvindo(f); if (Oficina.temVolta()) volta = { nome, f: () => Oficina.voltar() }; return r; }

  // ------------------------------------------------------------ expressões
  let numero = 0, resposta = null;
  ouve['premiere-expressoes'] = (nome, texto) => {
    if (/^expressoes-sinais-/.test(nome)) return true; // os sinais no Effect Controls: só a DLL os desenha
    if (/^expressoes-\d+\.txt$/.test(nome)) { const i = texto.indexOf('\n'); resposta = { tipo: texto.slice(0, i).split(' ')[0], texto: texto.slice(i + 1) }; return true; }
    if (nome === 'expressoes.json') {
      // É anotada antes de o clipe mudar. antes.k: os keyframes da pessoa sairiam, e sem o motor não há como devolver as curvas deles.
      const l = JSON.parse(texto), g = l[l.length - 1];
      if (g && g.antes && g.antes.k) throw new Error('Esta expressão trocaria os seus keyframes, e no Mac não dá para devolver as curvas deles. Use numa propriedade sem keyframes, ou só repetir e quicar no fim');
    }
    return false;
  };
  async function expressao(acao, p, texto) {
    if (!p || p.efeito === undefined) throw new Error('Selecione um clipe na timeline');
    resposta = null;
    await comandos.expressao([acao, ++numero, p.efeito, p.vez, p.total, p.nome, p.qual, p.iguais, p.indice, texto || ''].join('\t'));
    if (!resposta) throw new Error(MUDO);
    if (resposta.tipo === 'erro') throw new Error(resposta.texto);
    return resposta.texto;
  }

  // ------------------------------------------------------------ Raio-X e Puppet, que respondem por arquivo
  let raiox = null, dito = '';
  ouve['premiere-raio-x'] = (nome, texto) => {
    const l = texto.trim().split('\n').map((x) => x.split('|')), r = { estado: l[0][0], clipes: [], efeitos: [] };
    if (r.estado === 'medindo') { r.feitos = Number(l[0][1]); r.total = Number(l[0][2]); } else r.texto = l[0].slice(1).join('|');
    for (const x of l.slice(1)) {
      if (x[0] === 'c') r.clipes.push({ n: Number(x[1]), ms: Number(x[2]), barra: Number(x[3]) / 10, faixa: x[4], nome: x[5], motivo: x[6] });
      if (x[0] === 'e') r.efeitos.push({ parte: Number(x[1]), vezes: Number(x[2]), nome: x[3] });
    }
    raiox = r; conta({ raiox });
    return true;
  };
  ouve['premiere-puppet'] = (nome, texto) => { dito = texto.slice(texto.indexOf('|') + 1); return true; };

  // ------------------------------------------------------------ os botões
  const ACOES = {
    ancora: (d) => comVolta('Ponto de âncora', () => Oficina.ancora(d.x, d.y)),
    alinhar: (d) => comVolta('Alinhar e distribuir', () => comandos.alinhar(String(d.jeito))),
    null: () => ouvindo(() => Oficina.criarNull()),
    pausar: () => ouvindo(() => Oficina.pausar()),
    religar: () => ouvindo(() => Oficina.religar()),
    'parent-tirar': async () => {
      let n = '0', aviso = '';
      const a = Atributos.criar({ host: Base.host, ligados: Vivo.ligados, soltar: Vivo.soltar, espera: Gravador.dormir, avisa: (t) => { aviso = t; }, conta: (t) => { n = t; } });
      await a.abriu();
      if (n === '0') throw new Error('Nenhum dos clipes selecionados segue outro');
      await a.tirar();
      if (/^Parent: (?!em clipes)/.test(aviso)) throw new Error(aviso.slice(8));
      return aviso;
    },
    duplicar: () => ouvindo(() => comandos.duplicar()),
    'duplicar-nest': () => ouvindo(() => comandos['duplicar-nest']()),
    aninhar: async (d) => {
      const chama = doMod('premiere-aninhar').script('aninhar.jsx', 'thresholdAninhar'), prefixo = 'Nested Sequence ', e = await chama('estado', { prefixo });
      if (e.varios) throw new Error('Este botão é para um clipe só. Para vários, use o Nest do próprio Premiere');
      if (e.impede) throw new Error(e.impede);
      const r = await chama('deixar', { prefixo, abrir: !!d.abrir, nome: String(d.nome || '').trim(), soDireto: true });
      return '"' + r.nome + '" criado';
    },
    'desfazer-nest': async () => {
      const chama = doMod('premiere-desfazer-nest').script('desfazer.jsx', 'thresholdDesfazer'), { ids } = await chama('olhar');
      let n = 0;
      for (const id of ids) try { await chama('comecar', { id, soDireto: true }); n++; } catch (e) { if (!n) throw e; throw new Error(n + ' de ' + ids.length + ' nests desfeitos. ' + e.message); }
      return n === 1 ? 'Nest desfeito' : n + ' nests desfeitos';
    },
    jl: async (d) => {
      const e = await doMod('premiere-jl-cut').script('cortes.jsx', 'thresholdCortes')('ver');
      const cortes = String(e.cortes || '').split('\n').filter(Boolean).map((x) => x.split(' ').map(Number)).filter((x) => (x[0] < 0) === (d.lado === 'audio'));
      if (!cortes.length) throw new Error('Selecione os dois clipes de um corte');
      const seq = e.seq, r = await mac('andar', { seq, cortes, n: d.n });
      volta = { nome: 'J-Cut e L-Cut', f: () => mac('voltar', { seq, antes: r.antes }) };
      return '';
    },
    colar: async () => {
      const temp = path.join(os.tmpdir(), 'primemod-colado-' + process.pid + '.png'), t = await Copiados.ler(require('child_process').execFile, temp);
      if (!t) throw new Error('Nada para colar: copie arquivos no Finder, ou uma imagem');
      return ouvindo(() => comandos['colar-arquivos'](t));
    },
    texto: (d) => comando('texto')(d.oque === 'tirar' ? 'tirar' : d.oque + ' ' + d.n),
    'puppet-por': async () => { dito = ''; await comandos['puppet-ligar']('1'); if (dito) throw new Error(dito); return 'Agora clique em Puppet Prime no Effect Controls, e depois no monitor'; },
    'puppet-animar': async () => {
      const r = await mac('pinos');
      if (!r.tem) throw new Error('Ponha um pino no monitor antes');
      if (!r.novos) return 'Todos os pinos já estão com o cronômetro ligado';
      await comandos['puppet-animar'](r.novos + ' 1', 0);
      if ((await mac('pinos')).novos) throw new Error('O Premiere não ligou o cronômetro de todos os pinos');
      return 'Cronômetro ligado';
    },
    propriedades: () => mac('propriedades'),
    'expressao-ver': async (d) => {
      const t = await expressao('abrir', d.p), i = t.indexOf('\n'), c = t.slice(0, i).split(' ');
      return { tem: c[0] === '1', quanto: Number(c[1]), texto: t.slice(i + 1) };
    },
    'expressao-por': async (d) => { await expressao('por', d.p, d.texto); return 'Expressão aplicada'; },
    'expressao-tirar': async (d) => { await expressao('tirar', d.p); return 'Expressão retirada'; },
    'cor-tudo': async () => {
      const m = mod('premiere-cor-automatica'), chama = doMod(m.id).script('cor.jsx', 'thresholdCor'), o = Casa.opcoes(m), cores = {};
      for (const x of m.opcoes) if (x.tipo === 'escolha') cores[x.chave] = o[x.chave] === 'nada' ? '' : o[x.chave];
      let r = await chama('tudo', { inicio: true }), n = 0;
      while (r.falta) { await Gravador.dormir(75); r = await chama('tudo'); }
      do { r = await chama('pintar', { cores }); n += r.pintou; if (r.novos) await Gravador.dormir(75); } while (r.novos);
      return n === 1 ? '1 item colorido' : n + ' itens coloridos';
    },
    desfazer: async () => { const v = volta; if (!v) return ''; volta = null; await v.f(); return 'Desfeito'; },
  };

  // Por que um botão não serve neste Premiere. A versão mínima de cada mod é a que o mod.json diz.
  const PEDE = { parent: ['null-ajuste', '25.6'], null: ['null-ajuste', '25.6'], pausar: ['null-ajuste', '15.0'], alinhar: ['alinhar'], duplicar: ['duplicar-sequencia'], aninhar: ['aninhar'], 'desfazer-nest': ['desfazer-nest', '15.0'], jl: ['jl-cut', '15.0'], colar: ['colar-arquivos'],
    texto: ['texto-animado'], puppet: ['puppet'], expressoes: ['expressoes'], cor: ['cor-automatica'], raiox: ['raio-x'] };
  function faltas() {
    const r = {};
    for (const k of Object.keys(PEDE)) {
      const m = mod('premiere-' + PEDE[k][0]), de = PEDE[k][1] || (m && (m.premiere || {}).de);
      if (!m) r[k] = 'Não veio neste pacote'; else if (de && !Casa.desde(de)) r[k] = 'Precisa do Premiere ' + de + ' ou mais novo';
    }
    return r;
  }
  const estado = () => ({ versao: Casa.versao, faltas: faltas(), volta: volta ? volta.nome : '', pausadas, raiox, opcoes: MODS.reduce((r, m) => { r[m.id] = Casa.opcoes(m); return r; }, {}) });

  let pausadas = 0;
  const manda = Vivo.manda;
  Vivo.manda = (l) => { const y = /^Y\t(\d+)/.exec(l); if (y) { pausadas = Number(y[1]); conta({ pausadas }); } manda(l); };

  const conta = Elo.atender(async (cmd, d) => {
    if (cmd === 'estado') return estado();
    if (cmd === 'opcao') {
      Casa.porOpcao(d.mod, d.chave, d.valor);
      if (d.mod === 'premiere-cor-automatica' && Casa.opcoes(mod(d.mod)).auto === 'true') entrar(d.mod);
      return estado();
    }
    // A medição leva segundos e conta sozinha como vai: não segura os outros botões.
    if (cmd === 'raiox') { await comandos['raiox-' + d.oque](d.oque === 'medir' ? { pt: '1', es: '2' }[Idioma.qual()] || '0' : String(d.n)); if (d.oque === 'parar') { raiox = null; conta({ raiox }); } return {}; }
    if (cmd === 'faz' && Object.prototype.hasOwnProperty.call(ACOES, d.acao)) {
      const r = await vez(() => ACOES[d.acao](d));
      return { texto: typeof r === 'string' ? r : '', dados: r && typeof r === 'object' ? r : null, estado: estado() };
    }
    throw new Error('Pedido desconhecido');
  }, '.mac');
})();
