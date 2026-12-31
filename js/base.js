// Peças de tela que os três painéis dividem.
'use strict';
(function (raiz) {
  const cep = window.__adobe_cep__, t = (s) => (raiz.Idioma ? raiz.Idioma.t(s) : s);
  // O texto entra em português e sai no idioma do painel.
  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (tag === 'button') e.type = 'button';
    if (classe) e.className = classe;
    if (texto !== undefined && texto !== '') e.textContent = t(texto);
    return e;
  }
  // cena: uma animação de Explica.CENAS, tocada só enquanto o balão está aberto.
  function dica(texto, cena) {
    let toca = null;
    const b = el('button', 'dica', '?');
    b.setAttribute('aria-label', t(texto));
    const mostrar = () => {
      const d = document.getElementById('balao') || document.body.appendChild(Object.assign(el('div'), { id: 'balao' }));
      if (d.dono === b && !d.hidden) return;  // passar o mouse e clicar não recomeçam a animação
      d.dono = b;
      d.textContent = ''; d.className = cena ? 'com-cena' : '';
      if (cena) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); d.append(s); toca = Explica.tocar(s, cena); }
      d.append(el('span', '', texto)); d.hidden = false;
      const r = b.getBoundingClientRect(), w = d.offsetWidth, h = d.offsetHeight;
      d.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
      d.style.top = (r.top - h - 6 > 4 ? r.top - h - 6 : Math.max(4, Math.min(innerHeight - h - 4, r.bottom + 6))) + 'px';
    };
    const sumir = () => { if (toca) toca.para(); toca = null; const d = document.getElementById('balao'); if (d && d.dono === b) d.hidden = true; };
    b.onmouseenter = b.onfocus = b.onclick = mostrar;
    b.onmouseleave = b.onblur = sumir;
    return b;
  }
  function recado(texto, tipo) {
    const x = t(texto);
    const r = document.getElementById('recado');
    r.textContent = x || ''; r.className = tipo || ''; r.hidden = !x;
    clearTimeout(recado.t);
    if (x && tipo === 'bom') recado.t = setTimeout(() => { r.hidden = true; }, 3500);
  }
  // Chama uma função do host.jsx; a resposta é sempre { ok, ... } ou { ok: false, erro }.
  function host(nome, dados) {
    const arg = dados === undefined ? '' : JSON.stringify(dados).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
    return new Promise((ok, ruim) => cep.evalScript('$.thresholdMods.' + nome + '(' + arg + ')', (r) => {
      let v;
      try { v = JSON.parse(r); } catch (e) { return ruim(new Error('O Premiere não respondeu')); }
      if (v.ok) ok(v); else ruim(new Error(v.erro || 'O Premiere recusou'));
    }));
  }
  raiz.Base = { t, el, dica, recado, host, cep, $: (s) => document.querySelector(s) };
})(window);
