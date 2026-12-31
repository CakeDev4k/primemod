// Seletor de cor próprio: o do navegador abre a janela antiga do Windows.
'use strict';
(function (raiz) {
  const { el, t: tr } = raiz.Base;
  function hsv(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), x = Math.max(r, g, b), d = x - Math.min(r, g, b);
    let h = 0;
    if (d) h = x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, x ? d / x : 0, x];
  }
  function hex(h, s, v) {
    const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return '#' + [5, 3, 1].map((n) => ('0' + Math.round(f(n) * 255).toString(16)).slice(-2)).join('').toUpperCase();
  }
  let aberto = null;
  function fechar() { if (aberto) { aberto.remove(); aberto = null; removeEventListener('mousedown', fora, true); removeEventListener('keydown', esc, true); } }
  function fora(e) { if (aberto && !aberto.contains(e.target)) fechar(); }
  function esc(e) { if (e.key === 'Escape') fechar(); }

  function arrastar(alvo, mover) {
    alvo.onpointerdown = (e) => {
      alvo.setPointerCapture(e.pointerId);
      const f = (ev) => { const r = alvo.getBoundingClientRect(); mover(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))); };
      f(e);
      alvo.onpointermove = f;
      alvo.onpointerup = alvo.onpointercancel = () => { alvo.onpointermove = null; };
    };
  }

  function abrir(ancora, valor, mudou) {
    fechar();
    let [h, s, v] = hsv(raiz.Mods.normalizarCor(valor) || '#808080');
    const cx = el('div', 'cor'), sv = el('canvas', 'cor-sv'), mt = el('canvas', 'cor-h'), a = el('i', 'cor-a'), b = el('i', 'cor-b'), t = el('input', 'cor-t');
    sv.width = 44; sv.height = 30; mt.width = 180; mt.height = 1;
    t.spellcheck = false; t.maxLength = 9; t.setAttribute('aria-label', tr('Código da cor'));
    const q = el('div', 'cor-q'), f = el('div', 'cor-f');
    q.append(sv, a); f.append(mt, b); cx.append(q, f, t);
    const cm = mt.getContext('2d'), cs = sv.getContext('2d');
    for (let x = 0; x < 180; x++) { cm.fillStyle = 'hsl(' + x * 2 + ',100%,50%)'; cm.fillRect(x, 0, 1, 1); }
    function pintar(texto) {
      for (let x = 0; x < 44; x++) for (let y = 0; y < 30; y++) { cs.fillStyle = hex(h, x / 43, 1 - y / 29); cs.fillRect(x, y, 1, 1); }
      a.style.left = s * 100 + '%'; a.style.top = (1 - v) * 100 + '%'; b.style.left = h / 3.6 + '%';
      if (texto) t.value = hex(h, s, v);
    }
    const avisar = () => { pintar(true); mudou(hex(h, s, v)); };
    arrastar(q, (x, y) => { s = x; v = 1 - y; avisar(); });
    arrastar(f, (x) => { h = Math.min(359.9, x * 360); avisar(); });
    t.oninput = () => { const c = raiz.Mods.normalizarCor(t.value); t.classList.toggle('ruim', !c); if (c) { const n = hsv(c); if (n[1]) h = n[0]; s = n[1]; v = n[2]; pintar(false); mudou(c); } };
    document.body.append(cx);
    const r = ancora.getBoundingClientRect();
    cx.style.left = Math.max(6, Math.min(innerWidth - cx.offsetWidth - 6, r.right - cx.offsetWidth)) + 'px';
    cx.style.top = Math.max(6, r.bottom + 6 + cx.offsetHeight < innerHeight ? r.bottom + 6 : r.top - cx.offsetHeight - 6) + 'px';
    pintar(true);
    aberto = cx;
    addEventListener('mousedown', fora, true); addEventListener('keydown', esc, true);
    t.focus(); t.select();
  }
  raiz.Cor = { abrir, fechar, hsv, hex };
})(window);
