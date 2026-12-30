// Cenas só dos GIFs do README, em 640 x 360: no painel a mesma função é um desenho menor e mais simples (js/explica.js).
// Cada uma: { f(t, com), dura: [sem, com] }, sempre igual para o mesmo instante. O nome é o do GIF.
'use strict';
window.Cenas = (() => {
  const { VERM, ROSA, PR, COR, lim, mix, vai, solto, passeio, n, ret, bola, txt, linha, g, mouse, menu, clip, linhaDoTempo, monitor, controles, pilula, balao, mao, ferramentas, solta, corpo, coroa, filme, foto, fundo, recortada, FCOELHO, FCOROA, CAB, TOPO, COL, onda, codigo, meio } = Demo.PECAS;
  const L = 640, A = 360, FX = 28, X0 = FX + CAB, tela = ret(0, 0, L, A, '#000'), some = (t, a, b) => vai(t, a, a + .18) * (1 - vai(t, b - .18, b));
  const boneco = (x, y, k = 1, r = 0, d = corpo()) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(r)}) scale(${n(k)})">${d}</g>`;
  const TITULO = recortada('<text x="32" y="23" font-size="14" font-weight="800" fill="#fff" text-anchor="middle">Aa</text>');
  // A onda estica com o zoom, em vez de ser sorteada de novo a cada largura.
  const som = (x, y, w, h, nome = 'música.wav', cor = COR.som, tinta = COR.onda) => ret(x, y, w, h, cor, 2.5, 'stroke="#111" stroke-width=".8"') + `<path transform="translate(${n(x)} ${n(y + h * .36)}) scale(${n(w / 600)} 1)" d="${onda(600, Math.round(h * .62), 5)}" fill="${tinta}"/>` + linha(`M${n(x)} ${n(y + h * .52)}H${n(x + w)}`, '#e9f3df', .8) + txt(nome, x + 6, y + 12, 10.5, '#fff');
  // [faixa, começo, duração, nome, cor, miniatura], em segundos.
  const SEQ = [['V2', 1, 3, 'coelho.png', COR.imagem, FCOELHO], ['V2', 6, 2.4, 'Título', COR.titulo, TITULO], ['V2', 10, 3, 'coroa.png', COR.imagem, FCOROA], ['V1', 0, 3.5, 'neon.mp4', COR.video, foto('')], ['V1', 3.5, 2.5, 'raios.mp4', COR.video, foto('', 'raios')], ['V1', 6, 4, 'ondas.mp4', COR.video, foto('', 'ondas')], ['V1', 10, 4, 'vórtice.mp4', COR.video, foto('', 'vortice')]];
  // A timeline ocupando o painel de y até embaixo. z: pontos por segundo; de: o tempo na borda esquerda.
  function tempo(z, de, ag, o = {}) {
    const y = o.y || 0, X = (s) => X0 + (s - de) * z, seq = o.seq || SEQ, passo = [.2, .5, 1, 2, 5, 10].find((p) => p * z > 74) || 20;
    return ret(0, y, L, A - y, '#000') + ferramentas(0, y, A - y) + linhaDoTempo('c', FX, y, L - FX, A - y, { agora: ag == null ? 0 : ag, t0: de, pps: z, passo, faixas: o.faixas || [['V3', 42, { alvo: false }], ['V2', 62, { alvo: false }], ['V1', 62], ['A1', 56], ['A2', 40]], agulha: ag == null ? null : (ag - de) * z, clipes: (Y) =>
      seq.map(([f, a, d, nome, cor, im, cs]) => { const x = X(a), w = d * z - 1, h = (o.alt || { V1: 62, V2: 62, V3: 42 })[f] - 1; return x > L || x + w < X0 ? '' : clip(x, Y[f], w, h, nome, cor, { foto: im, sel: cs || o.sel === nome }); }).join('') + (Y.A1 && o.som !== false ? som(X(0), Y.A1, 14 * z, (o.altSom || 56) - 1) : '') + (o.mais ? o.mais(Y, X) : '') }).s;
  }

  // ------------------------------------------------------------ rolagem e zoom
  const EASE = (u) => { u = lim(u); return u * u * (3 - 2 * u); };
  function suave(t, com) {
    const anda = (ini) => { let r = 0; for (let i = 0; i < 4; i++) { const u = (t - ini - i * .34) / (com ? .5 : .001); r += com ? EASE(u) : u > 0 ? 1 : 0; } return r; };
    const rola = anda(.5), zoom = anda(2.7), z = 58 * 1.15 ** zoom, M = 230, de = rola * .55 + M / 58 - M / z, gira = lim((t - .5) / 1.36) + lim((t - 2.7) / 1.36), mexe = (t > .45 && t < 1.9) || (t > 2.65 && t < 4.1);
    return tela + tempo(z, de, 5) + mouse(X0 + M, 150, t) + mao(330, 296, t < 2.4 ? 'Rolando a timeline' : 'Dando zoom', { gira: gira * 4, aceso: mexe });
  }
  function zoom(t, com) {
    const M = 256, mx = passeio(t, [[0, 560, 330], [.6, X0 + M, 160]]), gira = vai(t, .8, 2.5), alt = com ? vai(t, 3.3, 4.7) : 0, z0 = 42, z = com ? z0 * mix(1, 2.7, gira) : z0, alvo = M / z0, de = com ? alvo - M / z + alt * 2.6 : gira * 3;
    const guia = com && t > .6 && t < 2.9 ? g(linha(`M${X0 + M} ${TOPO}V285`, '#fff', 1.2, 'stroke-dasharray="4 4"'), .7 * some(t, .6, 2.9)) : '';
    return tela + tempo(z, de, com ? 5 : 5) + guia + mouse(...mx, t) + mao(330, 296, !com ? 'Girar a roda só anda' : t < 3 ? 'Girar a roda dá zoom no mouse' : 'Anda pela timeline', { gira: (gira + alt) * 4, aceso: (t > .8 && t < 2.5) || (alt > 0 && alt < 1), tecla: com && t >= 3 ? 'Alt' : '' });
  }
  function meioBotao(t, com) {
    const p = vai(t, .9, 2.5), dx = 250 * p, preso = t > .8 && t < 2.6, x = 520 - dx, pega = passeio(t, [[0, 600, 330], [.7, 520, 150]]), y = 150 + 6 * Math.sin(p * Math.PI);
    return tela + tempo(58, com ? dx / 58 : 0, 7) + (com && preso ? linha(`M520 150H${n(x + 16)}`, '#fff', 1.6, 'stroke-dasharray="5 5" opacity=".7"') : '') + mouse(...(t < .8 ? pega : [x, y]), t, com ? [.8] : [], com && preso) + mao(330, 296, com ? 'Segure o meio e puxe a timeline' : 'O botão do meio não faz nada', { preso });
  }
  function clique(t, com) {
    const X = 486, foi = t > 1.2, ag = com ? mix(2, (X - X0) / 42, vai(t, 1.2, 1.32, solto)) : 2;
    return tela + tempo(42, 0, ag, { sel: foi ? 'ondas.mp4' : '' }) + (com ? '' : foi ? balao('A agulha ficou aqui', X0 + 84, 306, false, vai(t, 1.6, 1.8)) : '') + mouse(...passeio(t, [[0, 590, 330], [1.05, X, 195], [2.1, X, 195], [3, 520, 300]]), t, [1.2]) + (com ? balao('A agulha veio junto', X, 306, true, vai(t, 1.6, 1.8)) : '');
  }
  function porQuadro(t, com) {
    const gira = lim((t - .8) / 2.1), q = com ? Math.floor(gira * 8 + .001) : 0, seg = 4 + q / 24 + .004, u = q / 8;
    let s = tela + monitor(0, 0, 420, 254, `${filme(q / 15)}${boneco(70 + u * 180, 132 - Math.sin(u * Math.PI) * 34, .9, u * 14)}`, seg) + ret(424, 0, 216, 254, PR.painel) + txt('Quadro', 532, 92, 13, PR.tx, 500, meio) + txt(String(q + 1), 532, 156, 64, com && q ? ROSA : '#fff', 700, meio);
    for (let i = 0; i <= 8; i++) s += ret(446 + i * 19.4, 184, 16, 11, i === q ? VERM : i < q ? '#5a2022' : '#333', 2);
    // A mesma agulha, com a timeline bem de perto: cada risco é um quadro.
    s += ret(0, 258, L, 102, PR.painel) + ret(0, 296, L, 44, COR.video) + `<svg x="4" y="300" width="64" height="36" viewBox="0 0 64 36">${foto('')}</svg>` + txt('neon.mp4', 76, 322, 11, '#fff');
    for (let i = 0; i < 32; i++) s += linha(`M${20 + i * 20} 294v${i % 6 ? -6 : -12}`, i % 6 ? '#6a6a6a' : '#a8a8a8', 1) + (i % 6 ? '' : txt(codigo(4.004 + (i - 6) / 24), 20 + i * 20, 276, 9.5, PR.tx, 400, meio));
    s += Demo.PECAS.agulha(140 + q * 20, 290, 340);
    return s + mouse(...passeio(t, [[0, 330, 230], [.6, 262, 120]]), t) + mao(494, 294, com ? 'Um quadro por giro' : 'O vídeo não anda', { gira: gira * 4, aceso: gira > 0 && gira < 1, tecla: 'Shift' });
  }
  // Monitor em cima e timeline embaixo: onde o que importa é o vídeo.
  const ALTO = 196, BAIXO = { y: 200, faixas: [['V2', 34, { alvo: false }], ['V1', 34], ['A1', 30]], alt: { V2: 34, V1: 34 }, altSom: 30 };
  const lateral = (texto, sub, com) => ret(0, 0, 146, ALTO, PR.painel) + txt(texto, 73, 96, 21, com ? ROSA : '#fff', 700, meio) + txt(sub, 73, 118, 11.5, PR.tx, 400, meio);
  function tocar(t, com) {
    const X = 470, z = 42, foi = t > 1.4, onde = (X - X0) / z, ag = !foi ? 1 + t * .9 : onde + (com ? (t - 1.4) * .9 : 0), anda = foi && !com ? 1.4 : t, b = Math.sin(anda * 4);
    const est = foi && !com ? 'Parou' : 'Tocando', ic = foi && !com ? ret(60, 44, 9, 26, '#fff', 2) + ret(76, 44, 9, 26, '#fff', 2) : `<path d="M62 42l25 15-25 15Z" fill="${foi ? ROSA : '#fff'}"/>`;
    return tela + lateral(est, foi ? (com ? 'do ponto clicado' : 'por causa do clique') : 'você deu play', foi && com) + ic + monitor(150, 0, 490, ALTO, filme(anda) + boneco(160 + b * 60, 130 - Math.abs(Math.cos(anda * 4)) * 16, .95, b * 8), ag) + tempo(z, 0, ag, BAIXO) + mouse(...passeio(t, [[0, 590, 180], [1.25, X, 318], [2.2, X, 318], [3, 600, 262]]), t, [1.4]);
  }

  // ------------------------------------------------------------ solo
  function solo(t, com) {
    const ligado = com && t > 1.2 && t < 3.3, alt = 66, W = 412, Y = (i) => TOPO + alt * (i + .5), cl = com ? [1.2, 3.3] : [1, 2, 3.5, 4.4];
    const fora = [0, 1, 2].map((i) => (com ? ligado && i !== 1 : i === 0 ? t > 1 && t < 3.5 : i === 2 ? t > 2 && t < 4.4 : false)), est = (i) => ({ olho: !fora[i], alvo: i === 2, solo: com ? ligado && i === 1 : null }), sobra = (i, d) => (fora[i] ? '' : d);
    let s = tela + linhaDoTempo('s', 0, 0, W, A, { agora: 2.4, pps: 46, faixas: [['V3', alt, est(0)], ['V2', alt, est(1)], ['V1', alt, est(2)], ['A1', 60], ['A2', 34]], agulha: 112, clipes: (y) =>
      g(clip(172, y.V3, 170, alt - 1, 'Título', COR.titulo, { foto: TITULO }), fora[0] ? .38 : 1) + clip(158, y.V2, 230, alt - 1, 'coelho.png', COR.imagem, { foto: FCOELHO }) + g(clip(142, y.V1, 270, alt - 1, 'neon.mp4', COR.video, { foto: foto('') }), fora[2] ? .38 : 1) + som(142, y.A1, 330, 59) }).s;
    s += monitor(416, 0, 224, 192, '<rect width="320" height="180" fill="#000"/>' + sobra(2, filme(t)) + boneco(214, 126, .95) + sobra(0, txt('MEU', 30, 86, 34, '#fff', 800) + txt('VÍDEO', 30, 120, 34, '#fff', 800)), 2.4) + ret(416, 196, 224, 164, PR.painel);
    const feitos = cl.filter((q) => t > q).length, so = fora[0] && fora[2];
    s += txt(feitos, 528, 276, 62, com && feitos ? ROSA : '#fff', 700, meio) + txt(feitos === 1 ? 'clique' : 'cliques', 528, 298, 13, PR.tx, 500, meio) + txt(so ? 'só o coelho aparece' : feitos === cl.length ? 'tudo de volta' : '', 528, 326, 13, '#fff', 600, meio);
    const S = COL[4], O = COL[3];
    return s + mouse(...passeio(t, com ? [[0, 300, 330], [1.05, S + 1, Y(1) + 1], [3.4, S + 1, Y(1) + 1], [4.2, 230, 320]] : [[0, 300, 330], [.9, O + 1, Y(0)], [1.2, O + 1, Y(0)], [1.9, O + 1, Y(2)], [2.6, O + 1, Y(2)], [3.4, O + 1, Y(0)], [3.6, O + 1, Y(0)], [4.3, O + 1, Y(2)]]), t, cl);
  }

  // ------------------------------------------------------------ Expressões
  function expressoes(t, com) {
    const z = 42, T1 = 2.7, p = Math.max(0, t - T1), i = com && t > T1 ? Math.min(2, Math.floor(p / 1.9)) : -1, u = p - Math.max(0, i) * 1.9, w1 = lim(t / 1.2), nomes = ['Tremer posição', 'Repetir em vai e volta', 'Girar sem parar'];
    let px = 160, py = 126, r = 0;
    if (!com) px = mix(80, 235, EASE(w1)); else if (i === 0) { px += 13 * Math.sin(u * 17) * Math.cos(u * 7); py += 10 * Math.sin(u * 13 + 1); } else if (i === 1) { const v = (u / .75) % 2; px = mix(80, 240, EASE(v > 1 ? 2 - v : v)); } else if (i === 2) r = u * 200;
    const desenho = i === 2 ? `<g transform="translate(160 95) rotate(${n(r)}) translate(0 26) scale(.95)">${corpo()}</g>` : boneco(px, py);
    let s = tela + controles(0, 0, 216, ALTO, 'Sequence 01 - coelho.png', [['Motion'], ['Position', `${n(px * 6).toFixed(0)}  ${n(py * 4.3).toFixed(0)}`, !com || i === 0 || i === 1], ['Scale', '100,0'], ['Rotation', i === 2 ? n(r).toFixed(0) + '°' : '0,0', i === 2], ['Opacity'], ['Opacity', '100 %']]) + monitor(220, 0, 420, ALTO, fundo('neon') + desenho, com ? 1.4 + p * .42 : 2 + t * .5);
    s += tempo(z, 0, com ? 1.4 + p * .42 : 2 + t * .5, { ...BAIXO, sel: 'coelho.png' });
    if (!com) return s + balao(w1 < 1 ? 'Anda uma vez' : 'E para', 430, 150, false, vai(t, .2, .4));
    const mx = X0 + 90, my = 128, ab = some(t, .75, 2.6), sub = some(t, 1.45, 2.6), sx = mx + 146, sy = my + 21;
    s += g(menu(mx, my, 148, ['Nest...', 'Expressões', 'Speed/Duration...', 'Rename...'], 1, t > 1.3 ? 1 : -1, 1), ab) + g(menu(sx, sy, 162, ['Tremer posição', 'Tremer escala', 'Repetir animação', 'Repetir em vai e volta', 'Girar sem parar'], 0, t > 2 ? 0 : -1), sub);
    s += t < 3.3 ? g(mouse(...passeio(t, [[0, 600, 330], [.65, mx, 272], [.85, mx, 272], [1.35, mx + 104, my + 37], [1.6, mx + 104, my + 37], [2.15, sx + 66, sy + 17], [2.6, sx + 66, sy + 17], [3.3, 560, 340]]), t, [.7, 2.35]), 1 - vai(t, 3, 3.3)) : '';
    return s + (i >= 0 ? balao(nomes[i], 430, 148, true, Math.min(vai(u, 0, .2), i < 2 ? 1 - vai(u, 1.75, 1.9) : 1)) : '');
  }

  // ------------------------------------------------------------ Null e ajuste
  const TRES = [['V3', 1, 4, 'coroa.png', COR.imagem, FCOROA], ['V2', 1, 4, 'coelho.png', COR.imagem, FCOELHO], ['V1', 0, 10, 'neon.mp4', COR.video, foto('')]], FTRES = [['V4', 28, { alvo: false }], ['V3', 28, { alvo: false }], ['V2', 28, { alvo: false }], ['V1', 17]], ATRES = { V4: 28, V3: 28, V2: 28, V1: 17 };
  function nulo(t, com) {
    const cria = com ? vai(t, 2.6, 2.85) : 0, a = com ? lim((t - 3.9) / 2.2) : lim((t - .6) / 1.6), dx = Math.sin(a * 6.28) * 56, r = com ? Math.sin(a * 6.28) * 15 : 0;
    const cena = com ? `<g transform="translate(${n(160 + dx)} 96) rotate(${n(r)})">${boneco(0, 36)}${boneco(0, 36, 1, 0, coroa())}${cria ? g(ret(-52, -66, 104, 124, 'none', 0, `stroke="${ROSA}" stroke-width="2.500" stroke-dasharray="7 5"`) + linha('M-9 0h18M0-9v18', ROSA, 2.5), cria) : ''}</g>` : boneco(160 + dx, 132) + boneco(160, 132, 1, 0, coroa());
    const y4 = ALTO + 4 + TOPO, sel = com && t < 2.6, o = { y: 200, faixas: FTRES, alt: ATRES, som: false, seq: TRES.map((c, i) => [...c, i < 2 && (sel || (!com && i === 1))]), mais: (Y, X) => (cria ? g(clip(X(1), Y.V4, 4 * 42 - 1, 27, 'Null', '#7a1c1e', { sel: true }), cria) + g(linha(`M${X(5) + 6} ${Y.V4 + 14}h9V${Y.V2 + 14}M${X(5) + 15} ${Y.V3 + 14}h-9M${X(5) + 15} ${Y.V2 + 14}h-9`, ROSA, 1.6) + txt('seguem o Null', X(5) + 22, Y.V3 + 18, 11, ROSA, 600), cria) : '') };
    let s = tela + lateral(com ? (cria ? 'Um null' : 'Dois clipes') : 'Um por vez', com ? (cria ? 'move os dois' : 'selecionados') : 'a coroa fica para trás', cria > .5) + monitor(150, 0, 490, ALTO, fundo('neon') + cena, 2) + tempo(42, 0, 2.6, o);
    if (!com) return s;
    const mx = X0 + 100, my = 176;
    s += g(menu(mx, my, 176, ['Nest...', 'Criar null de controle', 'Label', 'Rename...'], 1, t > 1.75 ? 1 : -1), some(t, 1, 2.6));
    return s + (t < 3.6 ? g(mouse(...passeio(t, [[0, 600, 340], [.85, mx, y4 + 42], [1.15, mx, y4 + 42], [1.9, mx + 88, my + 37], [2.7, mx + 88, my + 37], [3.6, 560, 330]]), t, [.95, 2.35]), 1 - vai(t, 3.3, 3.6)) : '');
  }
  function pausa(t) {
    const fora = t > 1.9 && t < 4.2, volta = t > 2.6, passo = fora ? 25 : 6, q = Math.floor(t * passo) / passo, b = Math.sin(q * 3);
    const cena = filme(q) + boneco(160 + b * 74, 130 - Math.abs(Math.cos(q * 3)) * 18, 1, b * 10) + (fora ? '' : ret(0, 0, 320, 180, '#e0701a', 0, 'opacity=".34"') + ret(0, 0, 320, 20, '#000') + ret(0, 160, 320, 20, '#000'));
    const seq = [['V2', 1, 3, 'coelho.png', COR.imagem, FCOELHO], ['V1', 0, 10, 'neon.mp4', COR.video, foto('')]], mx = X0 + 210, my = 176;
    let s = tela + lateral(fora ? 'Leve' : 'Pesado', fora ? 'ajuste pausado' : 'com os efeitos', fora) + monitor(150, 0, 490, ALTO, cena, 2 + t * .4) + tempo(42, 0, 2 + t * .4, { ...BAIXO, faixas: [['V3', 34, { alvo: false }], ['V2', 34, { alvo: false }], ['V1', 34]], alt: { V3: 34, V2: 34, V1: 34 }, som: false, seq, mais: (Y, X) => g(clip(X(.5), Y.V3, 8 * 42, 33, fora ? 'Ajuste (pausada)' : 'Ajuste', fora ? '#3a3a3a' : '#9d62b4', { sel: true }), fora ? .75 : 1) });
    s += g(menu(mx, my, 202, ['Nest...', volta ? 'Religar camadas de ajuste (1)' : 'Pausar camadas de ajuste', 'Label', 'Rename...'], 1, (t > 1.3 && !volta) || t > 3.9 ? 1 : -1), volta ? some(t, 3.25, 4.4) : some(t, .65, 2));
    return s + mouse(...passeio(t, [[0, 560, 330], [.5, mx, 276], [.75, mx, 276], [1.4, mx + 90, my + 37], [2, mx + 90, my + 37], [3, mx, 276], [3.3, mx, 276], [3.95, mx + 90, my + 37], [4.6, mx + 90, my + 37], [5.3, 580, 340]]), t, [.6, 1.8, 3.15, 4.15]);
  }

  // ------------------------------------------------------------ Cor automática
  const TIPO = { video: '#4f78ab', imagem: '#b95abb', texto: '#d04f82', nest: '#3c8f43', ajuste: '#a8a838', audio: '#1f9a6d' }, IGUAL = '#4b5563';
  function cores(t, com) {
    const foi = (i) => (com ? vai(t, 2.6 + i * .15, 2.85 + i * .15) : 0), pinta = (tipo, i) => { const p = foi(i); return p <= 0 ? IGUAL : TIPO[tipo]; };
    const C = [['V3', .4, 3.4, 'Título', 'texto', TITULO], ['V3', 4.4, 4.2, 'Ajuste', 'ajuste', ''], ['V2', 1, 3.6, 'coroa.png', 'imagem', FCOROA], ['V2', 5.2, 4, 'Nest 01', 'nest', FCOELHO], ['V1', 0, 9.6, 'neon.mp4', 'video', foto('')]], sel = com && t < 2.6;
    const mx = 372, my = 142;
    let s = tela + tempo(44, 0, 4, { faixas: [['V3', 58, { alvo: false }], ['V2', 58, { alvo: false }], ['V1', 58], ['A1', 58], ['A2', 30]], alt: { V3: 58, V2: 58, V1: 58 }, som: false, seq: C.map(([f, a, d, nome, tipo, im], i) => [f, a, d, nome, pinta(tipo, i), im, sel]), mais: (Y, X) => som(X(0), Y.A1, 9.6 * 44, 57, 'trilha.wav', pinta('audio', 5), foi(5) ? '#a7efd2' : '#8b95a5') });
    if (!com) return s + balao('Tudo parece a mesma coisa', 380, 334, false, vai(t, .5, .7));
    s += g(menu(mx, my, 158, ['Nest...', 'Colorir por tipo', 'Label', 'Rename...'], 1, t > 1.65 ? 1 : -1), some(t, .9, 2.45));
    const L1 = [['Texto', 'texto'], ['Ajuste', 'ajuste'], ['Imagem', 'imagem'], ['Nest', 'nest'], ['Vídeo', 'video'], ['Áudio', 'audio']], k = vai(t, 3.5, 3.8);
    s += k ? g(solta(ret(186, 318, 438, 32, '#19191c', 16, 'stroke="#3c3c42"')) + L1.map(([a, b], i) => bola(206 + i * 72, 334, 5.5, TIPO[b]) + txt(a, 216 + i * 72, 338.2, 11.5, '#fff', 500)).join(''), k, `translate(0 ${n((1 - k) * 8)})`) : '';
    return s + (t < 3.4 ? g(mouse(...passeio(t, [[0, 590, 340], [.75, mx, my], [1.05, mx, my], [1.8, mx + 76, my + 37], [2.6, mx + 76, my + 37], [3.4, 590, 330]]), t, [.85, 2.25]), 1 - vai(t, 3.1, 3.4)) : '');
  }

  // ------------------------------------------------------------ Minimapa e Miniatura
  // Um minuto de vídeo, cheio: a tela mostra 11 s dele.
  const FIMV = 60, LONGA = []; { const t = [['neon.mp4', 'neon'], ['raios.mp4', 'raios'], ['ondas.mp4', 'ondas'], ['vórtice.mp4', 'vortice']]; let s = 0; for (let i = 0; s < FIMV; i++) { const d = Math.min(FIMV - s, 2.4 + (i * 7 % 5) * .8), [a, b] = t[i % 4]; LONGA.push(['V1', s, d, a, COR.video, foto('', b)]); if (i % 3 !== 1) LONGA.push(['V2', s + .5, d - .7, i % 2 ? 'coroa.png' : 'coelho.png', COR.imagem, i % 2 ? FCOROA : FCOELHO]); if (i % 4 === 2) LONGA.push(['V3', s + .3, d + .6, 'Título', COR.titulo, '']); s += d; } }
  function mapa(t, com) {
    const W = L - X0, z = W / 11, y1 = 3, h1 = 21, X = (s) => X0 + s / FIMV * W, A1 = 41, A2 = 16, p = com ? vai(t, 2.8, 4.4) : 0;
    const ag = com ? (t < 1.4 ? 3 : mix(A1, A2, p)) : 3 + t * .4, desliza = com ? vai(t, 1.4, 1.65) : 0, de = com ? (t < 1.4 ? 0 : mix(mix(0, A1 - 5.5, desliza), A2 - 5.5, p)) : 0;
    let s = tela + tempo(z, de, ag, { seq: LONGA, faixas: [['V3', 46, { alvo: false }], ['V2', 62, { alvo: false }], ['V1', 62], ['A1', 56], ['A2', 38]], alt: { V3: 46, V2: 62, V1: 62 }, som: false, mais: (Y, XX) => som(XX(0), Y.A1, FIMV * z, 55) });
    if (!com) return s + balao('E o resto do vídeo?', 560, 334, false, vai(t, .7, .9));
    s += ret(X0, y1, W, h1, '#2a2a2c', 2) + LONGA.map(([f, a, d, , cor]) => ret(X(a), y1 + 1.5 + { V3: 0, V2: 1, V1: 2 }[f] * 4.8, Math.max(1, d / FIMV * W - .8), 4, cor)).join('') + ret(X0, y1 + 16, W, 3.6, COR.onda, 0, 'opacity=".6"');
    s += ret(X(de), y1 - 1, 11 / FIMV * W, h1 + 2, '#fff', 3, 'fill-opacity=".14" stroke="#fff" stroke-width="1.600"') + ret(X(ag) - 1, y1, 2, h1, PR.dest) + g(ret(X0 - 2, y1 - 2.5, W + 1, h1 + 5, 'none', 4, `stroke="${VERM}" stroke-width="2"`), 1 - vai(t, 1.1, 1.4));
    const ms = t < 2.8 ? passeio(t, [[0, 560, 300], [1.25, X(A1), 14]]) : [X(mix(A1, A2, p)), 14 + 5 * Math.sin(p * Math.PI)], preso = t > 2.7 && t < 4.5;
    return s + mouse(...ms, t, [1.4, 2.7], preso) + balao(t < 1.4 ? 'O vídeo inteiro, aqui em cima' : t < 2.6 ? 'Um clique leva até lá' : 'Ou arraste', 420, 334, true, t < 1.4 ? some(t, .15, 1.4) : t < 2.6 ? some(t, 1.55, 2.6) : vai(t, 2.75, 2.95));
  }
  function miniatura(t, com) {
    const pts = [[1, 300, 190], [3.3, 505, 190]], i = t < 2.7 ? 0 : 1, chega = pts[i][0] + .45, k = com ? vai(t, chega, chega + .16, solto) * (i ? 1 : 1 - vai(t, 2.55, 2.65)) : 0, z = 42, w = 208, h = 117;
    const cena = (s) => (s < 6 ? fundo('neon') + boneco(110 + s * 14, 130, 1, -6) : fundo('ondas') + boneco(170, 132, 1.05, 8) + boneco(170, 132, 1.05, 8, coroa())), sg = (pts[i][1] - X0) / z, cx = Math.min(L - w - 8, Math.max(X0, pts[i][1] - w / 2)), cy = 190 - h - 40;
    const ag = com ? 1 : mix(1, sg, i ? 1 : 0) + 0;
    let s = tela + tempo(z, 0, 1);
    if (k) s += g(solta(ret(cx - 3, cy - 3, w + 6, h + 24, '#181818', 6, 'stroke="#6a6a6a"'), 10, 14, .7) + `<svg x="${n(cx)}" y="${n(cy)}" width="${w}" height="${h}" viewBox="0 0 320 180">${cena(sg)}</svg>` + txt(codigo(sg), cx + w / 2, cy + h + 14, 11, '#fff', 600, meio), k, `translate(0 ${n((1 - k) * 6)})`);
    s += mouse(...passeio(t, [[0, 590, 330], ...pts]), t);
    return s + (com ? balao('A agulha nem se mexeu', X0 + 92, 334, true, vai(t, 1.7, 1.9)) : balao('Que quadro é este?', i ? 505 : 300, 150, false, i ? vai(t, 3.4, 3.6) : some(t, 1.1, 2.7)));
  }

  return {
    'timeline-suave': { f: suave, dura: [4.4, 4.8] }, 'zoom-na-roda': { f: zoom, dura: [3, 5.2] }, 'arrastar-no-meio': { f: meioBotao, dura: [2.8, 3.2] }, 'agulha-no-clique': { f: clique, dura: [2.8, 3.2] },
    'quadro-a-quadro': { f: porQuadro, dura: [2.9, 3.4] }, 'tocar-sem-parar': { f: tocar, dura: [3, 4.2] }, 'solo-de-video': { f: solo, dura: [5, 4.6] }, 'expressoes': { f: expressoes, dura: [2.2, 8.4] },
    'null-e-ajuste': { f: (t, com) => (!com ? nulo(t, false) : t < 6.4 ? nulo(t, true) : pausa(t - 6.4)), dura: [2.6, 12] }, 'cor-automatica': { f: cores, dura: [1.8, 5] }, 'minimapa': { f: mapa, dura: [2.2, 5.2] }, 'miniatura': { f: miniatura, dura: [4.4, 5.2] },
  };
})();
