// Os painéis de verdade, com um Windows e um Premiere de mentira. ?caso=seguro|windhawk|caiu (com previa-queda.html também)|sozinho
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
    'premiere-pro-theme': { Pid: '7', Motor: caso === 'windhawk' ? 'windhawk' : 'ligado' }, 'premiere-timeline-leve': { Pid: '7', Motor: caso || 'ligado' } };
  if (caso === 'caiu' || caso === 'sozinho') window.lista = [{ quando: new Date(Date.now() - 3600000).toISOString(), premiere: '27.0.1', motor: '0.3.0', onde: 'premiere-curvas.dll', codigo: 'c0000005', culpado: 'premiere-curvas', mods: [{ id: 'premiere-curvas', versao: '0.3.0' }, { id: 'premiere-pro-theme', versao: '1.3.2' }] }];
  if (caso === 'sozinho') reg.Config.Relatos = '1';
  window.gravou = [];
  window.Sistema = { temExtensao: () => caso === 'parceiro', site: (u) => { window.abriu = u; }, ler: async () => JSON.parse(JSON.stringify(reg)), gravar: async (m) => { gravou.push(m); for (const k in m) reg[k] = Object.assign(reg[k] || {}, m[k]); return true; }, carregar: async () => 0, esquecerQuedas: () => { window.lista = []; return true; }, quedas: () => window.lista || (caso === 'quedas' ? [
      { quando: '2026-12-29T01:00:08.031Z', premiere: '27.0.1', motor: '0.2.0', onde: 'ucrtbase.dll', codigo: 'c0000409', culpado: '', mods: ['premiere-pro-theme', 'premiere-curvas', 'premiere-timeline-leve'].map((id) => ({ id, versao: '0.1.0' })) },
      { quando: '2026-12-27T18:30:00.000Z', premiere: '27.0.1', motor: '0.2.0', onde: 'premiere-curvas.dll', codigo: 'c0000005', culpado: 'premiere-curvas', mods: [{ id: 'premiere-curvas', versao: '0.1.0' }] }] : []), acordar: () => {}, pid: () => '7', primeiraVez: async () => false,
    relatos: ['caiu', 'sozinho'].includes(caso) ? { vistos: () => window.vistos || {}, marcar: (k, v) => { (window.vistos = window.vistos || {})[k] = v; }, novoId: () => '0b9c1d2e-3f40-4a51-8b62-7c839da4eb05', versaoApp: () => '0.3.0', pc: async () => null, mandar: async (r) => { (window.mandou = window.mandou || []).push(r); return window.resposta || 'ok'; } } : undefined,
    largarWindhawk: async () => { reg['premiere-pro-theme'].Motor = reg['premiere-timeline-leve'].Motor = 'ligado'; return 'ok'; } };
})();
