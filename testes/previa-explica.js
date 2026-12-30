// Todas as animações das opções lado a lado, paradas num ponto. ?p=0.6 (de 0 a 1), ?lado=0 ou 1, ?de=0 (a partir de qual)
(function () {
  const q = new URLSearchParams(location.search), p = Number(q.get('p') || .6), lado = q.get('lado') !== '0', c = document.querySelector('#corpo');
  c.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px;align-content:start';
  Object.entries(Explica.CENAS).slice(Number(q.get('de') || 0)).slice(0, 16).forEach(([id, x]) => {
    const d = document.createElement('div'), com = lado && x.dura.length > 1;
    d.innerHTML = '<svg viewBox="0 0 320 180" font-family="Segoe UI">' + Explica.quadro(x, x.dura[+com] * p, com) + '</svg>'; d.append(id.replace('premiere-', '')); c.append(d);
  });
})();
