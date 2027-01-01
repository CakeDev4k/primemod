// Os painéis de verdade, com um Windows e um Premiere de mentira. ?caso=seguro|windhawk|teste|caiu (com previa-queda.html também)|sozinho|barrado|atualizou|falta-app|novas
(function () {
  const caso = new URLSearchParams(location.search).get('caso') || '';
  const { Prop, clipe, premiere, Q } = Falso;
  const pos = new Prop('Position', [0, 0], [[0, [0.2, 0.5]], [25, [0.7, 0.4]], [60, [0.5, 0.8]]]), esc = new Prop('Scale', 100, [[0, 40], [40, 130], [60, 100]]), rot = new Prop('Rotation', 0, [[10, 0], [50, 45]]);
  const a = clipe('a', 'Personagem.png', 0, 90, { pos, esc, rot }), b = clipe('b', 'Balão de fala', 0, 90, { pos: new Prop('Position', [0.6, 0.3]) }), p = premiere([a, b]);
  p.seq.sel = caso === 'vazio' ? [] : [a];
  window.app = p.app; window.qe = p.qe; window.Time = Falso.Time; window.premiereFalso = { p, a, b };
  window.$ = {};
  window.__adobe_cep__ = { getHostEnvironment: () => JSON.stringify({ appVersion: '27.0.1', appUILocale: 'pt_BR' }), getSystemPath: () => 'file:///C:/teste', closeExtension: () => { window.fechou = true; }, requestOpenExtension: (i) => { window.abriu = i; },
    evalScript: (s, f) => { const r = (0, eval)('var $=window.$;' + s); setTimeout(() => f(r), 30); } };
  const reg = { Config: { Idioma: new URLSearchParams(location.search).get('idioma') || '' }, 'Config\\premiere-pro-theme': { Ligado: '1' }, 'Config\\premiere-pro-theme\\Opcoes': { palette: 'threshold' }, 'Config\\premiere-timeline-leve': { Ligado: '1' },
    'premiere-pro-theme': { Pid: '7', Motor: caso === 'windhawk' ? 'windhawk' : 'ligado' }, 'premiere-timeline-leve': { Pid: '7', Motor: caso === 'teste' ? 'falta' : ['atualizou', 'falta-app', 'novas'].includes(caso) ? 'ligado' : caso || 'ligado' } };
  const nota = { mods: caso === 'atualizou' ? [{ id: 'premiere-curvas', de: '0.2.9', para: '0.3.0' }, { id: 'premiere-timeline-leve', de: '0.3.0', para: '0.3.1' }] : [], painel: '', faltam: [], app: caso === 'falta-app' ? '0.3.0' : '', dispensado: '' };
  if (caso === 'caiu' || caso === 'sozinho') window.lista = [{ quando: new Date(Date.now() - 3600000).toISOString(), premiere: '27.0.1', motor: '0.3.0', onde: 'premiere-curvas.dll', codigo: 'c0000005', culpado: 'premiere-curvas', mods: [{ id: 'premiere-curvas', versao: '0.3.0' }, { id: 'premiere-pro-theme', versao: '1.3.2' }] }];
  if (caso === 'sozinho') reg.Config.Relatos = '1';
  // A lista do site, com uma versão nova do Colar arquivos. Instalado de mentira: só os da pasta "instalados" contam.
  const frases = { pt: ['Ctrl + V funciona com qualquer painel do Premiere em foco', 'Cola também quando outro programa pega a tecla antes'], en: ['Ctrl + V works with any Premiere panel in focus', 'It also pastes when another program grabs the key first'] };
  const anuncio = { anunciado: '', dispensado: '', quando: 0 }, versoes = { numero: 1, mods: { 'premiere-colar-arquivos': { versao: '9.0.0', textos: frases }, 'premiere-curvas': { versao: '0.3.0', textos: frases } } };
  window.gravou = [];
  window.Sistema = { temas: { ler: () => null, gravar: (x) => { window.temas = x; return true; } }, temExtensao: () => caso === 'parceiro', site: (u) => { window.abriu = u; }, ler: async () => JSON.parse(JSON.stringify(reg)), gravar: async (m) => { gravou.push(m); for (const k in m) reg[k] = Object.assign(reg[k] || {}, m[k]); return true; }, carregar: async () => 0, esquecerQuedas: () => { window.lista = []; return true; }, quedas: () => window.lista || (caso === 'quedas' ? [
      { quando: '2026-12-29T01:00:08.031Z', premiere: '27.0.1', motor: '0.2.0', onde: 'ucrtbase.dll', codigo: 'c0000409', culpado: '', mods: ['premiere-pro-theme', 'premiere-curvas', 'premiere-timeline-leve'].map((id) => ({ id, versao: '0.1.0' })) },
      { quando: '2026-12-27T18:30:00.000Z', premiere: '27.0.1', motor: '0.2.0', onde: 'premiere-curvas.dll', codigo: 'c0000005', culpado: 'premiere-curvas', mods: [{ id: 'premiere-curvas', versao: '0.1.0' }] }] : []), acordar: () => {}, pid: () => '7', primeiraVez: async () => false,
    // &varios: mais de um mod com versão nova.
    novidades: { lista: () => { if (caso === 'novas' && location.search.includes('varios')) { Mods.CATALOGO.find((m) => m.id === 'premiere-curvas').pasta = 'x'; versoes.mods['premiere-curvas'].versao = '9.1.0'; } if (caso === 'novas') Mods.CATALOGO.find((m) => m.id === 'premiere-colar-arquivos').pasta = 'x'; return versoes; }, buscar: async () => versoes, estado: () => anuncio, anotar: (m) => { Object.assign(anuncio, m); window.anotou = m; return true; } },
    avisos: { motivo: () => 'some com a curva ao desfazer' }, atualizacao: { nota: () => nota, viu: (m) => { Object.assign(nota, m); window.viu = m; }, abrir: () => { window.abriu = 'app'; return true; } },
    relatos: ['caiu', 'sozinho', 'teste'].includes(caso) ? { vistos: () => window.vistos || {}, marcar: (k, v) => { (window.vistos = window.vistos || {})[k] = v; }, novoId: () => '0b9c1d2e-3f40-4a51-8b62-7c839da4eb05', versaoApp: () => '0.3.0', pc: async () => null, mandar: async (r) => { (window.mandou = window.mandou || []).push(r); return window.resposta || 'ok'; } } : undefined,
    teste: caso !== 'teste' ? undefined : async () => (window.doTeste = window.doTeste || { foi: false, novo: true, dispensar: () => { window.dispensou = true; }, mandar: async () => { window.mandou = window.doTeste.pacote; return window.resposta || 'ok'; },
      pacote: { id: '0b9c1d2e-3f40-4a51-8b62-7c839da4eb05', premiere: '27.0.1', appVersion: '0.3.0', lang: 'pt_BR', results: Mods.CATALOGO.map((m) => ({ mod: m.id, version: m.versao, state: m.id === 'premiere-timeline-leve' ? 'missing' : 'ok', missing: m.id === 'premiere-timeline-leve' ? ['script:setSelected'] : [] })) } }),
    largarWindhawk: async () => { reg['premiere-pro-theme'].Motor = reg['premiere-timeline-leve'].Motor = 'ligado'; return 'ok'; } };
})();
