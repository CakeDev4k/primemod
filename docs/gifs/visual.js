// O traço dos GIFs do README: por cima das peças de js/demo/demo.js, sem mexer no painel nem no app.
//
// gerar.html entrega as peças do demo.js aqui e põe de volta as que mudam: mouse, menu, timeline, monitor e controles.
// Desenhadas olhando telas do 27.0.1 no cinza de fábrica. Vermelho continua sendo só o que o mod acrescenta.
'use strict';
window.Visual = (P) => {
  const { ret, bola, txt, linha, g, n, lim, mix, seta, fx, losango, recorte, regua, faixa, codigo, meio, fim, PR, COR, VERM, ROSA, LIN } = P;
  const sombra = (y, b, op) => `style="filter:drop-shadow(0 ${y}px ${b}px rgba(0,0,0,${op}))"`;
  const solta = (dentro, y = 6, b = 10, op = .55) => `<g ${sombra(y, b, op)}>${dentro}</g>`;

  const regua1 = document.createElement('canvas').getContext('2d');
  const larg = (s, tam, peso) => { regua1.font = `${peso} ${tam}px Inter, "Segoe UI", sans-serif`; return regua1.measureText(s).width; };

  // ------------------------------------------------------------ a mão
  // Uma mão espera, sai rápido, freia aos poucos, faz um arco leve e, de longe, passa um tiquinho do ponto e volta.
  const tranco = (p) => p * p * p * (10 + p * (6 * p - 15));
  function gesto(p, longe) {
    p = lim(p);
    if (longe < 90) return tranco(Math.pow(p, .82));
    const k = .8, sobra = Math.min(.022, 5 / longe);
    return p < k ? (1 + sobra) * tranco(Math.pow(p / k, .82)) : 1 + sobra * (1 - tranco((p - k) / (1 - k)));
  }
  function passeio(t, ps) {
    let i = 0; while (i < ps.length - 1 && t >= ps[i + 1][0]) i++;
    const a = ps[i], b = ps[Math.min(i + 1, ps.length - 1)], dx = b[1] - a[1], dy = b[2] - a[2], longe = Math.hypot(dx, dy);
    if (a === b || longe < .5) return [a[1], a[2]];
    const dura = Math.min(b[0] - a[0], .34 + longe / 620), p = lim((t - (b[0] - dura)) / dura), s = gesto(p, longe);
    const arco = Math.min(22, longe * .085) * Math.sin(Math.PI * lim(s)) * (dx < 0 ? 1 : -1);
    return [a[1] + dx * s - dy / longe * arco, a[2] + dy * s + dx / longe * arco];
  }
  const SETA = 'M0 0V16.400L3.800 12.900L6.200 18.500L8.700 17.400L6.300 11.900L11.600 11.800Z';
  function mouse(x, y, t, toques = [], preso = false) {
    let s = '', p = preso ? 1 : 0;
    for (const q of toques) {
      const k = (t - q) / .5;
      if (k > 0 && k < 1) { const e = 1 - Math.pow(1 - k, 3); s += bola(x, y, 5 + 19 * e, '#fff', `opacity="${n(.22 * (1 - k))}"`) + bola(x, y, 5 + 19 * e, 'none', `stroke="#fff" stroke-width="${n(2.4 - 1.4 * k)}" opacity="${n(.9 * (1 - k))}"`); }
      // O dedo desce em 70 ms e solta em 160.
      p = Math.max(p, t < q ? lim(1 - (q - t) / .07) : lim(1 - (t - q - .05) / .16));
    }
    if (preso) s += bola(x, y, 13, '#fff', 'opacity=".16"') + bola(x, y, 13, 'none', 'stroke="#fff" stroke-width="1.300" opacity=".55"');
    return s + `<path transform="translate(${n(x)} ${n(y)}) scale(${n(1.42 - .2 * p)})" d="${SETA}" fill="#fff" stroke="#0a0a0a" stroke-width="1.100" stroke-linejoin="round" ${sombra(2, 2, .6)}/>`;
  }
  // Cartão de ajuda: o mouse de verdade, a tecla e o que a mão está fazendo.
  function mao(x, y, texto, o = {}) {
    const lt = o.tecla ? o.tecla.length * 7.4 + 20 : 0, w = 62 + (lt ? lt + 10 : 0) + larg(texto, 13, 600) + 8, h = 58, mx = x - w / 2 + 14, my = y + 7, aceso = o.aceso || o.preso; let r = '';
    for (let i = 0; i < 3; i++) { const a = ((i * 5 + (o.gira || 0) * 40) % 15 + 15) % 15; if (a > .5 && a < 12.5) r += ret(mx + 12.5, my + 7 + a, 4, 1.7, aceso ? '#fff' : '#777', .8); }
    const corpo = ret(mx, my, 29, 44, '#2b2b2e', 14.5, `stroke="${aceso ? '#fff' : '#8a8a8a'}" stroke-width="1.400"`) + linha(`M${mx + 14.5} ${my + 1}v5M${mx + 1} ${my + 21}h27`, '#55555a', 1) + ret(mx + 10.5, my + 6, 8, 15, o.preso ? VERM : '#0c0c0d', 4, aceso ? `stroke="${ROSA}" stroke-width="1.300"` : '') + (o.preso ? '' : r);
    const kx = mx + 40;
    return g(solta(ret(x - w / 2, y, w, h, '#19191c', 12, 'stroke="#3c3c42"'), 8, 12, .6) + corpo + (lt ? ret(kx, y + 18, lt, 23, '#8d8d92', 5) + ret(kx, y + 17, lt, 21, '#f4f4f5', 5) + txt(o.tecla, kx + lt / 2, y + 32, 12, '#18181a', 700, meio) : '') + txt(texto, kx + (lt ? lt + 10 : 0), y + 33.5, 13, '#fff', 600), o.op == null ? 1 : o.op);
  }

  // ------------------------------------------------------------ o Premiere
  function menu(x, y, w, itens, novo, sobre, seta1 = -1) {
    let s = solta(ret(x, y, w, itens.length * 21 + 8, '#f9f9f9', 6, 'stroke="#bdbdbd" stroke-width=".8"'), 7, 10, .5);
    itens.forEach((m, i) => {
      const a = y + 4 + i * 21, v = i === novo, s1 = i === sobre;
      s += (v ? ret(x + 4, a, w - 8, 21, s1 ? VERM : '#fbdcdc', 4) : s1 ? ret(x + 4, a, w - 8, 21, '#e3e3e3', 4) : '') + txt(m, x + 15, a + 14.6, 11, v && s1 ? '#fff' : v ? '#8f1414' : '#1a1a1a', v ? 600 : 400) + (i === seta1 ? linha(`M${x + w - 16} ${a + 7}l3.500 3.500-3.500 3.500`, v && s1 ? '#fff' : '#555', 1.3) : '');
    });
    return s;
  }
  const caixinha = (x, y, w, s, p) => ret(x, y, w, 13, '#111', 2.5, `stroke="${p.linha}"`) + txt(s, x + 6, y + 9.7, 8.5, p.tx) + linha(`M${x + w - 11} ${y + 5}l3 3 3-3`, p.tx, 1.1);
  const tresTracos = (x, y, cor) => linha(`M${x} ${y}h7M${x} ${y + 2.8}h7M${x} ${y + 5.6}h7`, cor, .9);
  // A coluna de ferramentas, com a Seleção acesa.
  function ferramentas(x, y, h, p = PR) {
    const D = ['M-5-3h6M-5 0h4M-5 3h6M3-4v8M3-4l4 4-4 4', 'M-5 0h10M-5 0l2.500-2.500M-5 0l2.500 2.500M5 0l-2.500-2.500M5 0l-2.500 2.500M0-5v10', 'M-5 1L1-5L5-1L-1 5ZM-2-2l4 4', 'M-6-5v10M6-5v10M-4 0h8M-4 0l2-2M-4 0l2 2M4 0l-2-2M4 0l-2 2', 'M-5 5l2-6 5-5 4 4-5 5ZM-5 5l4-4', 'M-5-4h10v8h-10Z', 'M-4 1v-3.500M-1.500-1v-4M1-1v-4M3.500 0v-3.500M-4 1c0 3 1.500 5 4 5s3.500-2 3.500-6', 'M-5-3v-2h10v2M0-5v10M-2 5h4'];
    let s = ret(x, y, 26, h, p.painel) + ret(x + 4, y + 7, 18, 18, '#0d66ff', 3.5) + `<path d="M${x + 10} ${y + 10.500}v11l3-2.600 5-.2Z" fill="#fff"/>`;
    for (let i = 0; i < D.length && 40 + i * 23 < h - 8; i++) s += g(linha(D[i], p.tx, 1.15), 1, `translate(${x + 13} ${y + 40 + i * 23}) scale(.92)`);
    return s;
  }
  const CAB = P.CAB, TOPO = P.TOPO;
  function linhaDoTempo(id, x, y, w, h, o, p = PR) {
    const topos = {}, nome = o.nome || 'Sequence 01', ln = larg(nome, 11, 500); let s = ret(x, y, w, h, p.painel), a = y + TOPO, tem = false;
    s += txt('×', x + 9, y + 15.5, 11, p.tx) + ret(x + 21, y + 7.5, 8, 8, '#4b5a10', 1) + txt(nome, x + 35, y + 15.5, 11, '#fff', 500) + tresTracos(x + 41 + ln, y + 9, p.tx) + linha(`M${x + 21} ${y + 20.5}h${n(ln + 27)}`, '#e8e8e8', 1.2);
    s += txt(codigo(o.agora || 0), x + 10, y + 34.5, 12, p.dest, 600);
    // Encaixar, seleção ligada, marcador e chave: na ordem da barra de verdade.
    const ico = (i, d, larg = 1.15) => g((i < 3 ? ret(-8, -7.5, 16, 15, p.alto, 3) : '') + linha(d, p.tx, larg), 1, `translate(${x + 17 + i * 19} ${y + 46.5})`);
    s += ico(0, 'M-4.500-2.500h9M-4.500 2h9M0-5v10M-4.500-4v3M4.500 .5v3') + ico(1, 'M-3.500 4v-4a3.500 3.500 0 0 1 7 0v4M-3.500 2.300h2M1.500 2.300h2', 1.7) + ico(2, 'M-5-3h5v3h-5ZM-5 2h4M1 0l1 5 1.500-2 2-.5Z') + g(`<path d="M-3-4h6v5l-3 3.500-3-3.500Z" fill="${p.tx}"/>`, 1, `translate(${x + 74} ${y + 46.5})`) + g(linha('M-4 4L1-1M1-1a3 3 0 1 0 3-3.500l-1.500 2Z', p.tx, 1.5), 1, `translate(${x + 92} ${y + 46.5})`);
    s += regua(id + 'r', x + CAB, y + TOPO - 4, w - CAB, o.t0 || 0, o.pps || 40, o.passo || 2, p) + ret(x + CAB, y + TOPO - 3, w - CAB, 1.6, '#f0e82a');
    for (const [nm, alt, est] of o.faixas) {
      if (nm[0] === 'A' && !tem) { tem = true; s += ret(x, a, w, 4, p.linha); a += 4; }
      topos[nm] = a; s += ret(x + CAB, a, w - CAB, alt, p.sel && p !== PR ? p.sel : '#212121') + ret(x, a + alt - 1, w, 1, p.linha) + faixa(x, a, alt, nm, p, est) + (est && est.solo != null ? botaoS(x + P.COL[4], a + alt / 2, est.solo) : ''); a += alt;
    }
    if (h - (a - y) > 13) { const b = y + h - 7; s += ret(x + 10, b - 3, w - 22, 6, '#2f2f2f', 3) + ret(x + 10, b - 3, (w - 22) * .6, 6, '#4a4a4a', 3) + bola(x + 12, b, 3.2, '#1d1d1d', 'stroke="#bbb" stroke-width="1.200"') + bola(x + 10 + (w - 22) * .6, b, 3.2, '#1d1d1d', 'stroke="#bbb" stroke-width="1.200"'); }
    s += linha(`M${x + CAB} ${y + TOPO}V${Math.min(a, y + h)}`, p.linha, 1);
    s += recorte(id, x + CAB, y + TOPO, w - CAB, Math.min(h, a - y) - TOPO, o.clipes(topos));
    if (o.agulha != null) s += recorte(id + 'a', x + CAB - 6, y, w - CAB + 6, h, P.agulha(x + CAB + o.agulha, y + TOPO - 8, Math.min(a, y + h), p.dest));
    return { s, topos };
  }
  // O S de solo, que o mod acrescenta às faixas de vídeo.
  const botaoS = (x, y, ligado) => ret(x - 9, y - 9, 18, 18, ligado ? VERM : '#4a1719', 4) + txt('S', x, y + 4, 11, ligado ? '#fff' : ROSA, 700, meio);
  function monitor(x, y, w, h, dentro, agora, p = PR) {
    const a = h - 58, l = a * 16 / 9 > w - 12 ? w - 12 : a * 16 / 9, alt = l * 9 / 16, ix = x + (w - l) / 2, iy = y + 24 + (a - alt) / 2, b = y + h, m = x + w / 2, cheio = w > 260;
    let s = ret(x, y, w, h, p.painel) + txt('Program: Sequence 01', x + 10, y + 15, 11, '#fff', 500) + tresTracos(x + 18 + larg('Program: Sequence 01', 11, 500), y + 8.5, p.tx) + linha(`M${x + 10} ${y + 20}h${n(15 + larg('Program: Sequence 01', 11, 500))}`, '#e8e8e8', 1.1) + `<svg x="${n(ix)}" y="${n(iy)}" width="${n(l)}" height="${n(alt)}" viewBox="0 0 320 180">${dentro}</svg>`;
    s += txt(codigo(agora), x + 10, b - 21, 10.5, p.dest, 600) + (cheio ? caixinha(x + 84, b - 31, 40, 'Fit', p) + caixinha(x + w - 122, b - 31, 44, 'Full', p) : '') + (w > 200 ? txt('00:00:14:00', x + w - 10, b - 21, 10.5, p.tx, 500, fim) : '');
    const T = (dx, d, cheia) => g(cheia ? `<path d="${d}" fill="${p.tx}"/>` : linha(d, p.tx, 1.2), 1, `translate(${n(m + dx)} ${b - 9})`);
    s += T(0, 'M-3.500-5L4.500 0L-3.500 5Z', true) + T(-20, 'M3-4L-3 0L3 4ZM4.500-4h1v8h-1Z', true) + T(20, 'M-3-4L3 0L-3 4ZM-5.500-4h1v8h-1Z', true) + (w > 150 ? T(-42, 'M-5-4v8M5 0h-7M-2 0l3-3M-2 0l3 3') + T(42, 'M5-4v8M-5 0h7M2 0l-3-3M2 0l-3 3') : '') + (cheio ? T(-66, 'M2-5h-2v4l-2 1 2 1v4h2') + T(66, 'M-2-5h2v4l2 1-2 1v4h-2') : '');
    return s;
  }
  function controles(x, y, w, h, clipeNome, linhas, p = PR) {
    let s = ret(x, y, w, h, p.painel) + txt('Effect Controls', x + 10, y + 15, 11, '#fff', 500) + tresTracos(x + 96, y + 8.5, p.tx) + linha(`M${x + 10} ${y + 20}h93`, '#e8e8e8', 1.1) + ret(x + 8, y + 25, w - 16, 17, '#2c2c2c', 3) + txt(clipeNome, x + 16, y + 37.5, 10.5, '#fff') + txt('Video', x + 10, y + 61, 10.5, p.tx);
    linhas.forEach(([nome, valor, anim, op = 1], i) => {
      const m = y + 76 + i * LIN, g0 = valor == null; if (op <= 0) return;
      const volta = w > 180 && !anim ? linha(`M${x + w - 22} ${m - 2.5}h6a2.800 2.800 0 0 1 0 5.600h-6M${x + w - 19} ${m - 5.2}l-3 2.700 3 2.700`, p.fraco, 1) : '';
      s += g((anim ? ret(x, m - 10, w, LIN, '#262626') : '') + ret(x, m + 9.5, w, 1, p.linha) + volta + (g0 ? seta(x + 12, m, true, p.tx) + fx(x + 22, m + 4, p.tx) + txt(nome, x + 37, m + 4, 10.8, '#e4e4e4') : seta(x + 24, m, false, p.tx) + bola(x + 38, m + .5, 4.2, 'none', `stroke="${anim ? p.dest : p.tx}" stroke-width="1.300"`) + linha(`M${x + 38} ${m + .5}l2-2M${x + 36.5} ${m - 5.5}h3`, anim ? p.dest : p.tx, 1.2) + txt(nome, x + 48, m + 4, 10.8, p.tx) + txt(valor, x + 108, m + 4, 10.8, p.dest) + (anim && w > 180 ? linha(`M${x + w - 38} ${m - 3}l-4 3 4 3ZM${x + w - 18} ${m - 3}l4 3-4 3Z`, p.fraco, 1) + losango(x + w - 28, m, 4.2, p.dest) : '')), op);
    });
    return s;
  }
  // Cantinhos de transição no clipe escolhido, como na timeline de verdade.
  function clip(x, y, w, h, nome, cor, o = {}) {
    if (o.foto && w < (h - 19) * 16 / 9 + 5) o = { ...o, foto: '' };  // miniatura que não cabe não sai do clipe
    if (o.sel && w > 60 && h > 30) { const q = (a) => ret(a, y + 18, 7, 7, '#cfcfcf', 1) + `<path d="M${n(a + 1)} ${n(y + 24)}l5-5v5Z" fill="#555"/>`; return P.clip(x, y, w, h, nome, cor, o) + q(x + w - 12); }
    return P.clip(x, y, w, h, nome, cor, o);
  }
  const pilula = (s, x, y, cor, letra = '#fff', l = larg(s, 11.8, 600) + 30) => solta(ret(x - l / 2, y - 13, l, 26, cor, 13), 4, 7, .5) + txt(s, x, y + 4.2, 11.8, letra, 600, meio);
  const balao = (s, x, y, com, op) => g(pilula(s, x, y, com ? VERM : '#fff', com ? '#fff' : '#111'), op, `translate(0 ${n((1 - lim(op)) * 7)})`);
  return { passeio, mouse, menu, linhaDoTempo, monitor, controles, clip, pilula, balao, mao, ferramentas, solta, botaoS };
};
