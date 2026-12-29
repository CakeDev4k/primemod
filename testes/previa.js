// Os painéis de verdade, com um Windows e um Premiere de mentira. ?caso=seguro|windhawk
(function () {
  const caso = new URLSearchParams(location.search).get('caso') || '';
  const { Prop, clipe, premiere, Q } = Falso;
  const pos = new Prop('Position', [0, 0], [[0, [0.2, 0.5]], [25, [0.7, 0.4]], [60, [0.5, 0.8]]]), esc = new Prop('Scale', 100, [[0, 40], [40, 130], [60, 100]]), rot = new Prop('Rotation', 0, [[10, 0], [50, 45]]);
  const a = clipe('a', 'Personagem.png', 0, 90, { pos, esc, rot }), b = clipe('b', 'Balão de fala', 0, 90, { pos: new Prop('Position', [0.6, 0.3]) }), p = premiere([a, b]);
  p.seq.sel = caso === 'vazio' ? [] : [a];
  window.app = p.app; window.qe = p.qe; window.Time = Falso.Time; window.premiereFalso = { p, a, b };
  window.$ = {};
  window.__adobe_cep__ = { getHostEnvironment: () => JSON.stringify({ appVersion: '27.0.1' }), getSystemPath: () => 'file:///C:/teste', requestOpenExtension: (i) => { window.abriu = i; },
    evalScript: (s, f) => { const r = (0, eval)('var $=window.$;' + s); setTimeout(() => f(r), 30); } };
  const reg = { 'Config\\premiere-pro-theme': { Ligado: '1' }, 'Config\\premiere-pro-theme\\Opcoes': { palette: 'threshold' }, 'Config\\premiere-timeline-leve': { Ligado: '1' },
    'premiere-pro-theme': { Pid: '7', Motor: caso === 'windhawk' ? 'windhawk' : 'ligado' }, 'premiere-timeline-leve': { Pid: '7', Motor: caso || 'ligado' } };
  window.gravou = [];
  window.Sistema = { ler: async () => JSON.parse(JSON.stringify(reg)), gravar: async (m) => { gravou.push(m); for (const k in m) reg[k] = Object.assign(reg[k] || {}, m[k]); return true; }, carregar: async () => 0, acordar: () => {}, pid: () => '7', primeiraVez: async () => false,
    padroes: () => ({ 'premiere-pro-theme': { strength: '100', ceiling: '28', highlight: 'true', dvauiHook: 'true', brushHook: 'true', menuHook: 'true', nativeDarkMode: 'true', gdiHook: 'true', monitorBand: 'false', uxpPanels: 'false', 'customTheme.base': '#050505' } }),
    largarWindhawk: async () => { reg['premiere-pro-theme'].Motor = reg['premiere-timeline-leve'].Motor = 'ligado'; return 'ok'; } };
})();
