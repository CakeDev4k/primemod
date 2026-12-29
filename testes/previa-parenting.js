// O painel Parenting de verdade no navegador, com um Premiere de mentira. ?caso=sem-gravador
(function () {
  const le = (f) => { const x = new XMLHttpRequest(); x.open('GET', f, false); x.send(); return x.responseText; };
  const S = window.S = ParentingFalso({ host: le('../jsx/host.jsx'), motor: le('../uxp/parenting/main.js') }), caso = new URLSearchParams(location.search).get('caso');
  S.novo('Personagem.png', 1, 0, 90); S.novo('Balão de fala', 2, 0, 90, { info: null }); S.novo('Sombra do personagem com um nome comprido.png', 0, 0, 90);
  S.anima('Personagem.png', 0, [[0, [0.2, 0.5]], [60, [0.7, 0.4]]]);
  S.sel = ['Personagem.png'];
  const ouvintes = {}; // os eventos do CEP, dentro da mesma página
  window.__adobe_cep__ = { addEventListener: (t, f) => (ouvintes[t] = ouvintes[t] || []).push(f), dispatchEvent: (e) => setTimeout(() => (ouvintes[e.type] || []).forEach((f) => f(e)), 1), getHostEnvironment: () => JSON.stringify({ appVersion: '27.0.1' }), evalScript: (s, f) => { const m = /thresholdMods\.(\w+)\((.*)\)$/s.exec(s); S.host(m[1], m[2] ? JSON.parse(m[2]) : {}).then((r) => f(JSON.stringify(r)), (e) => f(JSON.stringify({ ok: false, erro: e.message }))); } };
  window.Gravador = { pede: caso === 'sem-gravador' ? async () => { throw new Error('mudo'); } : S.pede, dormir: (ms) => new Promise((f) => setTimeout(f, ms)) };
  window.Sistema = null; // só a parte do Parenting do agente roda aqui
})();
