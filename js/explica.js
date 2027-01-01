// Animações das opções e funções, e quem as toca no painel. As dos mods vêm de js/demo/demo.js, cópia da do app.
//
// Cada cena é um desenho de 320 x 180, sempre igual para o mesmo instante: quadro(t, com). Com lados, mostra um e depois
// o outro. São ilustrações. Tocam sozinhas, mas só à vista e com o painel em uso: ele divide o
// processador com a edição.
'use strict';
(function (raiz) {
  const D = raiz.Demo || require('./demo/demo.js');
  const { VERM, ROSA, PR, COR, lim, mix, vai, solto, passeio, n, ret, bola, txt, linha, g, losango, seta, agulha, mouse, menu, curva, meio, fim } = D.PECAS;
  const fundo = ret(0, 0, 320, 180, '#0b0b0c'), tx = PR.tx, some = (t, a, b) => vai(t, a, a + .2) * (1 - vai(t, b - .2, b));
  const nota = (s, op = 1, y = 170, cor = '#fff') => g(txt(s, 160, y, 12, cor, 600, meio), op);
  const pequeno = (dentro, x, y, k) => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(k)})">${dentro}</g>`;
  const clipe = (x, y, w, h, cor, nome = '', mais = '') => ret(x, y, w, h, cor, 3, mais) + (w > 40 && nome ? txt(nome, x + 6, y + h / 2 + 4, 11, '#fff', 500) : '');
  const tr = (s) => (raiz.Idioma ? raiz.Idioma.t(s) : s);
  const tecla = (s, x, y, op = 1) => { const w = D.PECAS.largo(s) * 7 + 16; return g(ret(x, y, w, 20, '#f3f3f3', 4) + txt(s, x + w / 2, y + 14, 11.5, '#111', 700, meio), op); };
  // O mouse de verdade, com a roda ou o botão do meio aceso. gira: quanto a roda andou.
  function rato(x, y, gira, aceso, preso) {
    let r = ''; for (let i = 0; i < 3; i++) { const a = y + 9 + ((i * 6 + gira * 40) % 18 + 18) % 18; if (a > y + 9 && a < y + 24) r += ret(x + 15.5, a, 5, 2, aceso ? '#fff' : '#777', 1); }
    return ret(x, y, 36, 54, '#2c2c2c', 18, 'stroke="#999" stroke-width="1.500"') + ret(x + 13.5, y + 8, 9, 18, preso ? VERM : '#0c0c0d', 4.5, aceso ? `stroke="${ROSA}" stroke-width="1.500"` : '') + (preso ? '' : r);
  }
  // Uma timeline pequena: z é o zoom, de é o que ficou na borda esquerda, em segundos.
  const CL = [[0, 0, 3, COR.video, 'neon'], [0, 3, 2, COR.video, 'raios'], [0, 5, 4, COR.video, 'ondas'], [0, 9, 3, COR.video, 'vórtice'], [1, 1, 2.5, COR.imagem, 'coelho'], [1, 5.5, 2, COR.titulo, 'título'], [1, 8, 2.4, COR.imagem, 'coroa']];
  function trilhas(z, de, ag, o = {}) {
    const X = (s) => (s - de) * z, y0 = o.y || 14, h = 38; let s = ret(0, y0 - 14, 320, 16, PR.painel);
    for (let i = Math.floor(de); X(i) < 330; i++) s += linha(`M${n(X(i))} ${y0 - 1}v-6`, '#8a8a8a', 1);
    for (const [v, a, d, cor, nome] of CL) if (X(a + d) > 0 && X(a) < 320) s += clipe(X(a) + .5, y0 + 4 + (1 - v) * (h + 3), d * z - 1, h, cor, nome, o.sel === nome ? 'stroke="#fff" stroke-width="2"' : '');
    return s + (ag == null ? '' : agulha(X(ag), y0 + 1, y0 + 2 * h + 12));
  }

  // ------------------------------------------------------------ Curvas
  const mini = (x, y, w, h, cor, ks) => { const f = curva(.7, 0, .3, 1); let d = ''; for (let i = 0; i <= 24; i++) d += `${i ? 'L' : 'M'}${n(x + 12 + (w - 24) * i / 24)} ${n(y + h - 14 - (h - 28) * f(i / 24))}`; return ret(x, y, w, h, '#161617') + [1, 2, 3].map((i) => ret(x, y + h * i / 4, w, 1, '#2a2a2a')).join('') + linha(d, cor, 2.4) + (ks === false ? '' : ret(x + 9, y + h - 17, 6, 6, '#fff') + ret(x + w - 15, y + 11, 6, 6, '#fff')); };
  const lista = (x, y, w, aceso) => ['Motion', 'Position', 'Scale', 'Opacity'].map((m, i) => ret(x, y + i * 24 + 23, w, 1, PR.linha) + (i === aceso ? ret(x, y + i * 24, w, 23, '#2a2a2a') : '') + txt(m, x + (i % 3 ? 20 : 8), y + i * 24 + 16, 11.5, i % 3 ? tx : '#fff')).join('');
  const botaoCurva = (x, y, aceso) => ret(x, y, 24, 20, aceso ? '#4a1719' : PR.alto, 4) + linha(`M${x + 5} ${y + 15}c8 0 6-10 14-10`, aceso ? ROSA : VERM, 2);
  // A alça puxada para cima: solta, a curva passa do segundo keyframe; reta, ela só chega nele.
  function retas(t, com) {
    const p = vai(t, .9, 1.7), solta = com ? vai(t, 1.9, 2.1) : 0, dy = 62 * p * (1 - solta), X = [40, 210], Y = [140, 76], hx = 130, u = lim((t - 2.4) / 1.4);
    const c = (a, b, q, d, k) => (1 - k) ** 3 * a + 3 * (1 - k) ** 2 * k * b + 3 * (1 - k) * k * k * q + k ** 3 * d;
    let s = fundo + ret(6, 8, 308, 146, PR.painel) + linha(`M14 ${Y[1]}H306`, PR.linha, 1);
    s += linha(`M${X[0]} ${Y[0]}C${X[0] + 70} ${Y[0]} ${hx} ${n(Y[1] - dy)} ${X[1]} ${Y[1]}`, VERM, 2.5) + linha(`M${hx} ${n(Y[1] - dy)}L${X[1]} ${Y[1]}`, PR.dest, 1.5);
    s += bola(hx, n(Y[1] - dy), 4, PR.dest) + bola(X[0], Y[0], 5, '#fff') + bola(X[1], Y[1], 5, '#fff') + bola(270, n(c(Y[0], Y[0], Y[1] - dy, Y[1], u)), 13, COR.imagem);
    return s + (t < 2.3 ? mouse(...passeio(t, [[0, 250, 150], [.8, hx, Y[1]], [.9, hx, Y[1]], [1.7, hx, Y[1] - 62]]), t, [.9], t > .9 && t < 1.8) : '') + nota(t < 2.4 ? '' : com ? 'Chega e para no lugar' : 'Passa do ponto e volta', 1, 171);
  }
  function destaque(t) {
    const cs = [PR.dest, '#22c55e', '#d96a9b', '#f7b924'], i = Math.min(3, Math.floor(t / 1.2)), c = cs[i], a = 60 + (t * 40) % 200;
    return fundo + mini(10, 34, 300, 112, c) + agulha(a, 32, 146, c) + botaoCurva(146, 152, true) + cs.map((x, k) => bola(20 + k * 24, 17, 8, x, k === i ? 'stroke="#fff" stroke-width="2"' : '')).join('') + txt('agulha, curva e seleção', 310, 21, 11.5, tx, 400, fim);
  }
  function inteiro(t, com) {
    const p = com ? vai(t, 1, 1.5) : 0, x = mix(128, 6, p);
    return fundo + ret(6, 8, 308, 140, PR.painel) + lista(6, 30, 122) + txt('Effect Controls', 14, 23, 11.5, '#fff', 600) + mini(x, 30, 308 - x + 6, 118, VERM) + botaoCurva(148, 153, t > .9) + mouse(...passeio(t, [[0, 250, 175], [.7, 160, 164]]), t, [.9]);
  }
  function lugar(t, com) {
    const y = com ? 10 : 150, ab = vai(t, 1, 1.3) * (1 - vai(t, 2.4, 2.7));
    return fundo + ret(6, 34, 308, 112, PR.painel) + lista(6, 36, 122) + g(mini(128, 34, 186, 112, VERM), ab) + ret(6, 6, 308, 26, PR.painel) + ret(6, 148, 308, 24, PR.painel) + txt('Effect Controls', 14, 23, 11.5, '#fff', 600) + botaoCurva(com ? 190 : 148, y, ab > .5) + tecla('F1', com ? 156 : 180, y, 1) + mouse(...passeio(t, [[0, 230, 110], [.7, (com ? 190 : 148) + 12, y + 12]]), t, [.95, 2.3]);
  }
  // Dois keyframes escolhidos na lista, e as curvas prontas nascem ao lado do tempo.
  function rodape(t, com) {
    const marca = (i) => t > (i ? 1.5 : .9), fez = t > 2.9, ab = com ? vai(t, 1.55, 1.8) : 0, formas = ['M0 12L22 0', 'M0 12C9 12 13 0 22 0', 'M0 12C16 12 6 0 22 0', 'M0 12C3 0 8 0 22 0', 'M0 12C14 12 19 12 22 0'];
    let s = fundo + ret(6, 8, 308, 138, PR.painel) + lista(6, 30, 122) + txt('Effect Controls', 14, 23, 11.5, '#fff', 600) + txt('00:00:01:12', 14, 165, 11.5, PR.dest, 600);
    s += [160, 270].map((x, i) => `<path d="M${x} 53l7 7l-7 7l-7-7Z" fill="${marca(i) ? VERM : '#9a9a9a'}"/>`).join('');
    if (com) s += g(formas.map((d, i) => ret(88 + i * 32, 152, 30, 20, t > 2.4 && i === 2 ? '#333' : 'none', 4) + `<g transform="translate(${92 + i * 32} 156)">${linha(d, fez && i === 2 ? VERM : '#aaa', 1.6)}</g>`).join(''), ab);
    s += g(linha(com && fez ? 'M160 132C240 132 190 86 270 86' : 'M160 132L270 86', com && fez ? VERM : '#777', 2), 1);
    return s + mouse(...passeio(t, com ? [[0, 230, 110], [.8, 160, 60], [1.4, 270, 60], [1.8, 270, 60], [2.5, 168, 163]] : [[0, 230, 110], [.8, 160, 60], [1.4, 270, 60]]), t, com ? [.9, 1.5, 2.85] : [.9, 1.5]);
  }
  // A barra com duas curvas ou com sete.
  function quantas(t, com) {
    const N = com ? mix(2, 7, vai(t, .6, 1.8)) : 2, formas = ['M0 12C9 12 13 0 22 0', 'M0 12C3 0 8 0 22 0', 'M0 12C16 12 6 0 22 0', 'M0 12C14 12 19 12 22 0', 'M0 12L22 0', 'M0 12C8 -6 14 0 22 0', 'M0 12C8 12 14 18 22 0'];
    let s = fundo + ret(6, 8, 308, 138, PR.painel) + lista(6, 30, 122) + txt('Effect Controls', 14, 23, 11.5, '#fff', 600) + txt('00:00:01:12', 14, 165, 11.5, PR.dest, 600) + [160, 270].map((x) => `<path d="M${x} 53l7 7l-7 7l-7-7Z" fill="${VERM}"/>`).join('');
    for (let i = 0; i < N; i++) s += g(`<g transform="translate(${92 + i * 29} 156)">${linha(formas[i], '#aaa', 1.6)}</g>`, lim(N - i));
    return s + linha(`M${n(92 + N * 29)} 161l4 4l4-4`, '#aaa', 1.6);
  }
  function travar(t, com) {
    const puxa = vai(t, 1, 2.1), v = com ? 0 : puxa, dica = com ? some(t, 1.05, 2.9) : 0, sol = com ? vai(t, 3.4, 3.6) : 0;
    let s = fundo + ret(6, 8, 176, 164, PR.painel) + ret(6, 14, 176, 24, com && !sol ? '#4a1719' : '#2a2a2a') + txt(com && !sol ? 'Preso a coelho' : 'Transform', com && !sol ? 30 : 14, 30, 11.5, '#fff', 600);
    if (com && !sol) s += ret(13, 25, 11, 8, ROSA, 1.5) + linha('M15.500 25v-3a3 3 0 0 1 6 0v3', ROSA, 1.6) + txt('Soltar', 174, 30, 11.5, ROSA, 600, fim);
    s += [['Position', n(960 + v * 340).toFixed(0)], ['Scale', '100'], ['Rotation', '0']].map(([a, b], i) => ret(6, 62 + i * 26, 176, 1, PR.linha) + txt(a, 18, 56 + i * 26, 11.5, tx) + txt(b, 130, 56 + i * 26, 11.5, com && !sol ? '#777' : PR.dest)).join('');
    s += ret(190, 8, 124, 164, '#050505') + bola(230, 96, 18, COR.imagem) + pequeno(`<path d="M-12 8L-15-9L-6-2L0-13L6-2L15-9L12 8Z" fill="#f7b924"/>`, 230 + v * 50, 72 + v * 26, 1);
    s += nota(com ? (sol ? '' : dica > .1 ? 'Não deixa mexer sem querer' : '') : puxa > .9 ? 'Saiu do lugar sem querer' : '', 1, 160);
    return s + mouse(...passeio(t, com ? [[0, 150, 170], [.8, 140, 54], [1.1, 140, 54], [2.1, 175, 54], [2.6, 175, 54], [3.1, 156, 27]] : [[0, 150, 170], [.8, 140, 54], [1, 140, 54], [2.1, 176, 54]]), t, com ? [1, 3.4] : [1], t > 1 && t < 2.1);
  }

  // ------------------------------------------------------------ Duplicar
  const aba = (x, s, viva) => ret(x, 60, 104, 20, viva ? PR.painel : '#111', 3) + txt(s, x + 8, 74, 11, viva ? '#fff' : PR.fraco, viva ? 600 : 400) + (viva ? ret(x + 8, 78, 84, 1.5, VERM) : '');
  const caixa = (x, y, w, s, cor, op = 1) => g(ret(x, y, w, 26, cor, 4) + txt(s, x + w / 2, y + 17, 11.5, '#fff', 600, meio), op);
  function abrir(t, com) {
    const p = vai(t, 1.3, 1.7), nova = com && p > .5;
    let s = fundo + ret(6, 6, 308, 46, PR.painel) + txt('Projeto', 14, 20, 11, tx) + caixa(14, 24, 110, 'Sequence 01', COR.nest) + caixa(132, 24, 130, 'Sequence 01 Copy', '#7a1c1e', p);
    s += ret(6, 80, 308, 92, PR.painel) + aba(6, 'Sequence 01', !nova) + (nova ? aba(112, '01 Copy', true) : '') + clipe(20, 96, 120, 28, nova ? '#7a1c1e' : COR.video, 'neon') + clipe(142, 96, 90, 28, nova ? '#7a1c1e' : COR.video, 'raios');
    return s + nota(p < .9 ? '' : com ? 'A cópia já está aberta' : 'A cópia fica só no projeto', 1, 160) + (t < 1.5 ? mouse(150, 90, t, [.3, 1.1]) + g(tecla('Duplicar', 170, 100), some(t, .4, 1.4)) : '');
  }
  function dentro(t, com) {
    const p = vai(t, .8, 1.3), q = vai(t, 1.5, 2), m = vai(t, 2.5, 2.9), dois = com ? q : 0;
    let s = fundo + caixa(24, 30, 116, 'Nest', COR.nest) + caixa(180, 30, 116, 'Nest Copy', '#7a1c1e', p) + linha('M82 58V98', '#fff', 2);
    s += com ? g(linha('M238 58V98', VERM, 2), dois) : g(linha('M238 58C238 84 110 70 100 98', '#fff', 2), p);
    s += caixa(24, 100, 116, 'Braço', m && !com ? '#c2560a' : COR.imagem) + caixa(180, 100, 116, 'Braço Copy', m ? '#c2560a' : COR.imagem, dois);
    return s + (m ? g(ret(com ? 180 : 24, 100, 116, 26, 'none', 4, 'stroke="#fff" stroke-width="2"'), 1) : '') + nota(m < .5 ? '' : com ? 'Mudar um não muda o outro' : 'Mudou o Braço: muda nos dois', 1, 158);
  }

  // ------------------------------------------------------------ Faixas
  function solo(t, com) {
    // Sem o S, um clique por olho; com ele, um só, e outro para voltar.
    const ligado = com && t > 1 && t < 3.2, fora = [0, 1, 2].map((i) => (com ? ligado && i !== 1 : t > (i ? 2 : 1) && i !== 1)), FX = [COR.titulo, COR.imagem, COR.video];
    let s = fundo + ret(168, 14, 146, 100, '#050505') + (fora[2] ? '' : ret(168, 14, 146, 100, '#3b5a75')) + bola(236, 70, 24, COR.imagem) + (fora[0] ? '' : txt('TÍTULO', 241, 40, 18, '#fff', 800, meio));
    for (let i = 0; i < 3; i++) {
      const y = 14 + i * 34, a = ligado && i === 1, k = fora[i] ? '#666' : tx;
      s += ret(6, y, 74, 32, PR.painel) + txt('V' + (3 - i), 12, y + 20, 11.5, tx, 600) + `<path d="M34 ${y + 16}c5-7 13-7 18 0c-5 7-13 7-18 0Z" fill="none" stroke="${k}" stroke-width="1.500"/>` + bola(43, y + 16, 2.5, k) + (fora[i] ? linha(`M36 ${y + 23}l14-14`, tx, 1.6) : '');
      s += (com ? ret(58, y + 7, 18, 18, a ? '#e6c83c' : PR.alto, 3) + txt('S', 67, y + 20, 11.5, a ? '#141414' : tx, 700, meio) : '') + clipe(82, y, 80, 32, FX[i], ['título', 'coelho', 'neon'][i], fora[i] ? 'opacity=".35"' : '');
    }
    const rota = com ? [[0, 130, 160], [.8, 68, 65], [2.7, 68, 65], [3, 68, 65]] : [[0, 130, 160], [.8, 44, 31], [1.2, 44, 31], [1.8, 44, 99]];
    return s + mouse(...passeio(t, rota), t, com ? [1, 3.2] : [1, 2]) + nota(com ? (t < 1 ? '' : ligado ? 'Só a V2 aparece' : 'Outro clique: tudo volta') : t < 2 ? 'Um olho por vez' : 'E outro clique em cada, para voltar', 1, 160);
  }

  // ------------------------------------------------------------ Gestos do mouse
  function zoom(t, com) {
    const gira = vai(t, .5, 2.3), alt = com ? vai(t, 3, 4.4) : 0, M = 200, z0 = 26, z = com ? z0 * mix(1, 2.6, gira) : z0, alvo = M / z0, de = com ? alvo - M / z + alt * 3 : gira * 3;
    return fundo + trilhas(z, de, com ? alvo - .6 : 5) + (t < 2.6 ? linha(`M${M} 14V100`, '#fff', 1, 'stroke-dasharray="3 3" opacity=".5"') : '') + mouse(M, 62, t) + rato(20, 112, gira * 3 + alt * 3, (t > .5 && t < 2.3) || (alt > 0 && alt < 1)) + (com ? tecla('Alt', 68, 128, some(t, 2.7, 4.6)) : '') +
      txt(com ? (t < 2.7 ? 'Roda: zoom onde está o mouse' : 'Alt + roda: anda') : 'Roda: anda pela timeline', com && t >= 2.7 ? 116 : 68, 143, 12.5, '#fff', 600);
  }
  function meioBotao(t, com) {
    const p = vai(t, .8, 2.4), pas = com ? Math.floor(p * 7) / 7 : 0, x = mix(250, 110, p), preso = t > .7 && t < 2.5;
    return fundo + trilhas(40, pas * 3.5, 6.2) + mouse(x, 60, t, com ? [.7] : [], preso && com) + (preso && com ? linha(`M250 72H${n(x + 4)}`, ROSA, 2, 'stroke-dasharray="4 4"') : '') + rato(20, 112, 0, false, preso) + txt(com ? 'Segure o meio e puxe' : 'O botão do meio não anda', 68, 143, 12.5, '#fff', 600);
  }
  function clique(t, com) {
    const X = 176, foi = t > 1, ag = com ? mix(1.5, X / 34, vai(t, 1, 1.12, solto)) : 1.5;
    return fundo + trilhas(34, 0, ag, { sel: foi ? 'ondas' : '' }) + mouse(...passeio(t, [[0, 270, 150], [.85, X, 78]]), t, [1]) + nota(!foi ? 'Clique num clipe' : com ? 'Selecionou, e a agulha veio junto' : 'Selecionou; a agulha ficou', 1, 150);
  }
  // O clique cai um pouco ao lado do corte; com o ímã, a agulha encaixa nele.
  function ima(t, com) {
    const c = 170, X = c + 14, foi = vai(t, 1, 1.12, solto), ag = mix(50, com ? c : X, foi);
    return fundo + clipe(14, 50, c - 15, 54, COR.video, 'neon') + clipe(c, 50, 306 - c, 54, COR.imagem, 'nest') + (com ? g(linha(`M${c} 42v70`, '#fff', 4), some(t, 1.05, 1.7) * .7) : '') + agulha(ag, 34, 112) + mouse(...passeio(t, [[0, 270, 160], [.85, X, 84]]), t, [1]) + nota(com ? 'Com o ímã, exatamente no corte' : 'Sem encaixe, perto do corte', vai(t, 1.1, 1.3), 150);
  }
  function porQuadro(t, com) {
    const gira = lim((t - .7) / 1.8), q = com ? Math.floor(gira * 8) : 0;
    let s = fundo + ret(60, 8, 200, 104, '#050505', 0, `stroke="${PR.linha}"`) + bola(90 + q * 17, 74 - Math.sin(q / 8 * 3.14) * 34, 13, COR.imagem) + txt('00:00:01:' + String(4 + q).padStart(2, '0'), 66, 126, 12, PR.dest, 600);
    for (let i = 0; i <= 8; i++) s += ret(152 + i * 13, 118, 10, 8, i === q ? VERM : '#2a2a2a', 1.5);
    return s + mouse(196, 64, t) + rato(20, 122, gira * 3, gira > 0 && gira < 1) + tecla('Shift', 66, 142, 1) + txt(com ? '+ roda: 1 quadro por vez' : '+ roda: o vídeo não anda', 124, 157, 12.5, '#fff', 600);
  }
  // O mod inteiro: as três primeiras, uma depois da outra.
  function gestos(t, com) { return !com ? zoom(t, false) : t < 2.7 ? zoom(t, true) : t < 5.5 ? meioBotao(t - 2.7, true) : clique(t - 5.5, true); }

  // ------------------------------------------------------------ Memória leve
  function limpeza(t, com) {
    const vazia = lim((t - .6) / .5), volta = com ? lim((t - 1.3) / .4) : lim((t - 1.6) / 3.6) * .8; let s = fundo + txt('RAM do Premiere', 16, 24, 12.5, '#fff', 600);
    for (let i = 0; i < 70; i++) { const c = i % 14, tem = c / 14 >= vazia || (i * 29 % 70) / 70 < volta; s += ret(16 + c * 20.8, 34 + Math.floor(i / 14) * 20, 17, 16, tem ? (com && t > 1.3 ? VERM : PR.dest) : '#262626', 3); }
    if (vazia > 0 && vazia < 1) s += ret(14 + vazia * 290, 30, 4, 104, '#fff', 2);
    return s + nota(t < .5 ? '' : t < 1.3 ? 'Um programa limpou tudo' : com ? 'O que estava em uso volta na hora' : 'Volta aos poucos, engasgando', 1, 160);
  }
  function dormir(t, com) {
    const p = com ? vai(t, .8, 1.5) : 0, ac = com ? vai(t, 3, 3.3) : 0;
    return fundo + ['Painel parado', 'Outro painel', 'After escondido'].map((m, i) => { const y = 14 + i * 44, z = i === 0 ? p * (1 - ac) : p; return g(ret(16, y, 288, 36, PR.painel, 5) + txt(z > .5 ? m + ' · dormindo' : m, 28, y + 16, 12, '#fff', 500) + ret(28, y + 23, 264, 6, PR.alto, 3) + ret(28, y + 23, mix([190, 140, 240][i], 16, z), 6, z ? VERM : PR.dest, 3), 1 - z * .4); }).join('') +
      (com && t > 2.2 ? mouse(...passeio(t, [[2.2, 300, 170], [2.8, 200, 36]]), t, [2.95]) : '') + nota(com ? (ac > .5 ? 'Usou, acordou' : p > .5 ? 'Soltaram a RAM' : '') : 'Seguram RAM sem ninguém usar', 1, 164);
  }

  // ------------------------------------------------------------ Tema: uma janela do Premiere bem resumida
  const FAB = { base: '#000', panel: '#1d1d1d', surface: '#262626', raised: '#3a3a3a', border: '#303030', monitor: '#1d1d1d', text: '#1a1a1a', texto: '#c4c4c4', disabledText: '#9a9a9a', accent: '#e4e4e4', highlight: PR.dest, barra: '#f3f3f3', menu: '#f9f9f9' };
  const VIO = { base: '#0a0414', panel: '#120827', surface: '#1c0c3b', raised: '#2a1257', border: '#4b2088', monitor: '#1c0c3b', text: '#e2d4fa', texto: '#e2d4fa', disabledText: '#8a75b5', accent: '#4b2088', highlight: '#b07cff', barra: '#120827', menu: '#120827' };
  function janela(p, o = {}) {
    const c = Object.assign({}, p, o); let s = ret(0, 0, 320, 180, c.base) + ret(0, 0, 320, 20, c.barra) + ['File', 'Edit', 'Clip', 'Window'].map((m, i) => txt(m, 8 + i * 34, 14, 11, c.text)).join('');
    s += ret(3, 23, 104, 82, c.panel) + ret(9, 29, 60, 13, c.raised, 3) + ['Position', 'Scale', 'Opacity'].map((m, i) => txt(m, 9, 58 + i * 17, 10.5, c.texto) + ret(3, 62 + i * 17, 104, 1.2, c.border)).join('');
    s += ret(110, 23, 207, 82, c.panel) + ret(114, 27, 199, 74, c.monitor) + ret(158, 33, 111, 62, '#3b5a75') + bola(213, 68, 16, '#f0f0f0');
    s += ret(3, 108, 314, 69, c.panel) + ret(44, 112, 270, 62, c.surface) + [0, 1].map((i) => ret(7, 118 + i * 29, 32, 24, c.highlight, 4) + txt('V' + (2 - i), 23, 134 + i * 29, 11, '#fff', 600, meio)).join('') + clipe(60, 118, 90, 24, COR.imagem, 'coelho') + clipe(44, 147, 210, 24, COR.video, 'neon') + agulha(180, 120, 174, c.highlight);
    if (c.aberto) s += ret(40, 20, 118, 74, c.menu, 4, `stroke="${c.border}"`) + ret(44, 42, 110, 18, c.accent, 3) + [['Undo', c.text], ['Redo', c.text], ['Paste', c.disabledText]].map(([m, k], i) => txt(m, 52, 37 + i * 19, 11.5, k)).join('');
    return s;
  }
  // Onde fica cada cor, para apontar: x, y, largura, altura.
  const ONDE = { base: [0, 20, 320, 160], panel: [3, 23, 104, 82], surface: [44, 112, 270, 62], raised: [9, 29, 60, 13], border: [3, 62, 104, 36], monitor: [114, 27, 199, 74], text: [6, 3, 140, 15], disabledText: [46, 64, 104, 16], accent: [44, 42, 110, 18], highlight: [7, 118, 32, 53] };
  const pisca = (k) => (t) => {
    const p = .5 + .5 * Math.sin(t * 4.2), menuAberto = ['text', 'disabledText', 'accent'].includes(k), [x, y, w, h] = ONDE[k], forte = mistura(VIO[k], '#ff5a5a', p);
    return janela(VIO, { [k]: forte, aberto: menuAberto }) + (k === 'base' ? '' : ret(x - 2, y - 2, w + 4, h + 4, 'none', 3, 'stroke="#fff" stroke-width="2"'));
  };
  const mistura = (a, b, p) => '#' + [1, 3, 5].map((i) => { const l = (c) => (c.length === 4 ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c); return Math.round(mix(parseInt(l(a).substr(i, 2), 16), parseInt(l(b).substr(i, 2), 16), p)).toString(16).padStart(2, '0'); }).join('');
  const entre = (p) => Object.assign(Object.fromEntries(Object.keys(FAB).map((k) => [k, mistura(FAB[k], VIO[k], p)])), { text: p < .4 ? FAB.text : VIO.text });
  const barraDe = (p, s) => ret(76, 150, 168, 24, '#000', 12, 'opacity=".85"') + ret(90, 160, 100, 4, '#555', 2) + ret(90, 160, 100 * p, 4, VERM, 2) + bola(90 + 100 * p, 162, 6, '#fff') + txt(s, 236, 166, 11.5, '#fff', 600, fim);
  function intensidade(t) { const p = passeio(t, [[0, 0, 0], [.4, 0, 0], [1.6, 1, 0], [2.4, 1, 0], [3.2, .5, 0]])[0]; return janela(entre(p)) + barraDe(p, Math.round(p * 100) + '%'); }
  function teto(t) {
    const p = passeio(t, [[0, .05, 0], [.5, .05, 0], [1.6, .28, 0], [2.6, .28, 0], [3.6, .6, 0]])[0]; let s = fundo;
    for (let i = 0; i < 10; i++) { const v = (i + .5) / 10, c = Math.round(v * 255).toString(16).padStart(2, '0'), cobre = v < p; s += ret(16 + i * 29, 40, 27, 44, cobre ? mistura('#120827', '#4b2088', v) : `#${c}${c}${c}`, 3); }
    const x = 16 + p * 290; s += linha(`M${n(x)} 30V92`, VERM, 3) + txt('escuro', 16, 26, 11.5, tx) + txt('claro', 304, 26, 11.5, tx, 400, fim);
    s += ret(16, 102, 288, 30, '#120827', 4) + txt('Texto cinza do painel', 28, 121, 12.5, p > .52 ? '#2a1a4d' : '#8c8c8c', 500);
    return s + nota(p > .52 ? 'Alto demais: o texto some' : p > .2 ? 'Só os fundos escuros mudam' : 'Baixo: quase nada muda', 1, 160);
  }
  const soMuda = (chaves, aberto) => (t, com) => { const p = com ? vai(t, .5, 1.1) : 0, o = {}; for (const k of chaves) o[k] = mistura(FAB[k], VIO[k], p); return janela(Object.assign({}, chaves.includes('panel') ? FAB : VIO, Object.fromEntries(chaves.map((k) => [k, FAB[k]])), o, { aberto })); };
  function azul(t, com) { return janela(VIO, { highlight: com ? mistura(PR.dest, VIO.highlight, vai(t, .5, 1.1)) : PR.dest }); }
  function sistema(t, com) {
    const p = com ? vai(t, .5, 1.1) : 0, b = mistura('#f3f3f3', '#120827', p), l = mistura('#1a1a1a', '#e2d4fa', p);
    return janela(VIO, { barra: b, text: l }) + ret(70, 52, 180, 84, '#000', 6, 'opacity=".5"') + ret(66, 48, 180, 84, b, 6, 'stroke="#777"') + txt('Salvar o projeto?', 78, 70, 12, l, 600) + ret(120, 100, 54, 20, VERM, 4) + txt('Sim', 147, 114, 11.5, '#fff', 600, meio) + ret(182, 100, 54, 20, 'none', 4, `stroke="${l}"`) + txt('Não', 209, 114, 11.5, l, 500, meio);
  }
  function novos(t, com) {
    const p = com ? vai(t, 1.1, 1.5) : 0, f = mistura('#1d1d1d', '#120827', p), r = mistura('#3a3a3a', '#2a1257', p);
    return ret(0, 0, 320, 180, VIO.base) + ['Início', 'Importar', 'Texto', 'Exportar'].map((m, i) => ret(8 + i * 58, 8, 55, 22, i === 1 ? f : VIO.panel, 4) + txt(m, 35.5 + i * 58, 23, 11, '#fff', i === 1 ? 600 : 400, meio)).join('') + ret(8, 32, 304, 112, f) + [0, 1, 2, 3, 4, 5].map((i) => ret(20 + (i % 3) * 96, 42 + Math.floor(i / 3) * 48, 88, 40, r, 4)).join('') + nota(com ? 'Vale para o que abrir depois' : 'Continuam cinza', 1, 165);
  }

  // ------------------------------------------------------------ Timeline leve
  function modo(t, com) {
    const cada = com ? .16 : .42, q = Math.floor(t / cada); let s = fundo + txt('Pedidos de desenho', 16, 22, 12, tx);
    for (let i = 0; i < 12; i++) { const x = 16 + (i % 6) * 49, y = 34 + Math.floor(i / 6) * 50, feito = i < q, igual = i % 3 !== 0; s += ret(x, y, 43, 42, !feito ? '#1d1d1d' : com && igual ? '#2a2a2a' : COR.video, 4) + (feito ? txt(com && igual ? 'pula' : com ? 'faz' : '✓', x + 21.5, y + 26, 12, com && igual ? ROSA : '#fff', 600, meio) : ''); }
    return s + nota(com ? 'Pula o que já está pronto' : 'Faz tudo e compara: só para achar erro', 1, 160);
  }
  function juntar(t, com) {
    const gira = lim((t - .4) / 1), fim2 = com ? 1.5 : 3.4, a = Math.floor(lim((t - .4) / (fim2 - .4)) * (com ? 4 : 10)) / (com ? 4 : 10), fila = com ? 0 : Math.round(Math.max(0, gira - a) * 10);
    let s = fundo + trilhas(38, a * 4, 5.4) + rato(20, 112, gira * 5, gira > 0 && gira < 1); for (let i = 0; i < 6; i++) s += bola(76 + i * 14, 152, 4, i < fila ? ROSA : '#2c2c2c');
    return s + txt(t < 1.4 ? 'Girando' : t < fim2 ? 'A mão parou, a timeline não' : com ? 'Parou junto com a mão' : 'Só agora parou', 68, 132, 12.5, '#fff', 600) + txt(com ? 'sem fila' : 'giros na fila', 166, 156, 11.5, tx);
  }

  // ------------------------------------------------------------ âncora, null e pausa
  const LADO = 62, quad = (dentro = '') => ret(-LADO / 2, -LADO / 2, LADO, LADO, COR.imagem, 4) + `<path d="M-14 12L-18-12L-7-3L0-17L7-3L18-12L14 12Z" fill="#f7b924"/>` + dentro;
  const mirinha = (x, y) => bola(x, y, 6, 'none', 'stroke="#fff" stroke-width="2"') + linha(`M${n(x - 10)} ${n(y)}h20M${n(x)} ${n(y - 10)}v20`, '#fff', 1.5);
  // O botão fica na linha Anchor Point do Effect Controls e abre os nove pontos.
  function ancora(t) {
    const foi = vai(t, 2, 2.3), depois = t >= 2, r = Math.sin(lim((t - (depois ? 2.8 : 0)) / (depois ? 1.7 : .8)) * 6.28) * 28, cx = 236, cy = 84, d = depois ? -LADO / 2 : 0, ab = some(t, 1.1, 2.35);
    const pontos = (x, y, v, raio, cor) => { let q = ''; for (let i = 0; i < 9; i++) q += bola(x + (i % 3) * v, y + Math.floor(i / 3) * v, raio, i === (foi > .5 ? 0 : 4) ? VERM : cor); return q; };
    let s = fundo + ret(168, 8, 146, 140, '#050505') + `<g transform="translate(${n(cx + d)} ${n(cy + d)}) rotate(${n(r)}) translate(${n(-d)} ${n(-d)})">${quad()}</g>` + mirinha(cx - LADO / 2 * foi, cy - LADO / 2 * foi);
    s += ret(6, 8, 156, 140, PR.painel) + ['Motion', 'Position', 'Scale', 'Rotation', 'Anchor Point'].map((m, i) => ret(6, 27 + i * 18, 156, 1, PR.linha) + txt(m, i ? 26 : 14, 22 + i * 18, 11.5, i ? tx : '#fff')).join('') + ret(106, 82, 16, 16, PR.alto, 3) + pontos(110, 86, 4, 1.2, '#ccc');
    s += g(ret(100, 100, 54, 54, '#262626', 6, 'stroke="#777"') + pontos(112, 112, 15, 4, '#8a8a8a'), ab);
    return s + (t < 2.7 ? mouse(...passeio(t, [[0, 60, 165], [.8, 114, 90], [1.3, 114, 90], [1.8, 112, 112]]), t, [1, 1.95]) : '') + nota(t < 1 ? 'Gira pelo meio' : t < 2 ? 'Escolha um dos nove pontos' : t < 2.8 ? 'A âncora muda, a imagem fica' : 'Agora gira pelo canto', 1, 166);
  }
  function nulo(t) {
    const cria = vai(t, 1.7, 2), a = lim((t - 2.7) / 2.4), r = Math.sin(a * 6.28) * 16, dx = Math.sin(a * 6.28) * 34;
    let s = fundo + ret(110, 8, 202, 126, '#050505') + `<g transform="translate(${n(211 + dx)} 72) rotate(${n(r)})">` + [[-44, 14, COR.imagem], [0, -18, COR.titulo], [44, 14, COR.video]].map(([x, y, c]) => ret(x - 17, y - 17, 34, 34, c, 5)).join('') + (cria ? g(ret(-14, -14, 28, 28, 'none', 0, `stroke="${ROSA}" stroke-width="2" stroke-dasharray="4 3"`) + linha('M-6 0h12M0-6v12', ROSA, 2), cria) : '') + '</g>';
    s += g(clipe(8, 14, 94, 22, '#4a1719', 'Null', `stroke="${VERM}"`), cria) + [['coroa', COR.titulo], ['coelho', COR.imagem], ['neon', COR.video]].map(([m, c], i) => clipe(8, 42 + i * 26, 94, 22, c, m, t < 2.7 ? 'stroke="#fff" stroke-width="1.500"' : '')).join('') + (cria ? g(linha('M104 25h4V105M108 53h-4M108 79h-4M108 105h-4', ROSA, 1.5), cria) : '');
    s += g(menu(70, 60, 176, ['Nest...', 'Criar null de controle', 'Rename...'], 1, t > 1.2 ? 1 : -1), some(t, .75, 1.8)) + (t < 2.4 ? mouse(...passeio(t, [[0, 150, 165], [.6, 70, 60], [.9, 70, 60], [1.4, 130, 94]]), t, [.7, 1.6]) : '');
    return s + nota(t < .75 ? 'Selecione os clipes' : t < 1.75 ? 'Botão direito neles' : t < 2.7 ? 'Nasce um Null, invisível' : 'Mova só ele: todos vão junto', 1, 160);
  }
  function pausa(t) {
    const fora = t > 1.6 && t < 4, passo = fora ? 24 : 7, x = Math.floor(t * passo) / passo, volta = t > 2.4;
    let s = fundo + ret(110, 8, 202, 126, '#3b5a75') + bola(140 + (x * 62) % 150, 70, 20, '#f0f0f0') + (fora ? '' : ret(110, 8, 202, 126, '#c2560a', 0, 'opacity=".45"') + ret(110, 8, 202, 14, '#000') + ret(110, 120, 202, 14, '#000'));
    s += clipe(8, 26, 94, 26, fora ? '#2a2a2a' : '#b86fc6', 'Ajuste', fora ? 'stroke="#777" stroke-dasharray="4 3"' : '') + clipe(8, 56, 94, 26, COR.video, 'neon');
    s += g(menu(60, 44, 200, ['Nest...', volta ? 'Religar camadas de ajuste (1)' : 'Pausar camadas de ajuste', 'Rename...'], 1, (t > 1.1 && !volta) || t > 3.5 ? 1 : -1), volta ? some(t, 3.05, 4.1) : some(t, .65, 1.7));
    return s + mouse(...passeio(t, [[0, 200, 165], [.5, 60, 44], [.8, 60, 44], [1.3, 120, 78], [1.9, 120, 78], [2.8, 60, 44], [3.2, 60, 44], [3.7, 100, 78]]), t, [.6, 1.5, 3, 3.9]) + nota(fora ? 'Sem os efeitos, mais leve' : t < 1.6 ? 'Com os efeitos' : 'Religue antes de exportar', 1, 160);
  }

  // ------------------------------------------------------------ Timeline suave
  // As mesmas curvas do mod (deslize.h): a velocidade segue u^a * (1-u)^b. Somada uma vez, serve para todos os quadros.
  const ease = (a, b) => { const N = 60, s = [0]; for (let i = 0; i < N; i++) { const u = (i + .5) / N; s.push(s[i] + u ** a * (1 - u) ** b); } return (u) => { const k = lim(u) * N, i = Math.min(N - 1, Math.floor(k)); return (s[i] + (s[i + 1] - s[i]) * (k - i)) / s[N]; }; };
  const EASE = [['Leve', ease(1, 1)], ['Ease in e out', ease(3, 3)], ['Ease in e out forte', ease(6, 6)], ['Só ease out', ease(0, 2)]];
  // Quatro cliques da roda para andar, quatro para dar zoom em volta do mouse.
  function suave(t, com) {
    const anda = (ini) => { let r = 0; for (let i = 0; i < 4; i++) { const u = (t - ini - i * .32) / (com ? .5 : .001); r += com ? EASE[0][1](u) : u > 0 ? 1 : 0; } return r; };
    const rola = anda(.5), zoom = anda(2.6), z = 34 * 1.13 ** zoom, de = rola * .55 + 160 / 34 - 160 / z, gira = lim((t - .5) / 1.3) + lim((t - 2.6) / 1.3), mexe = (t > .4 && t < 1.8) || (t > 2.5 && t < 3.9);
    return fundo + trilhas(z, de, null) + rato(142, 104, gira * 3, mexe) + nota(t < 2.3 ? 'Rolagem' : 'Zoom', 1, 174);
  }
  function curvas(t) {
    return fundo + EASE.map(([nome, f], i) => { const y = 26 + i * 40, u = (t % 1.9 - .35) / 1.1, x = mix(26, 294, f(u)); return txt(nome, 14, y - 6, 11.5, tx, 600) + ret(14, y + 6, 292, 2, PR.linha, 1) + bola(x, y + 7, 7, i === 3 ? COR.titulo : i ? ROSA : COR.video); }).join('');
  }
  function duracao(t, com) {
    const dura = com ? 1.5 : .25, x = EASE[0][1]((t - .5) / dura);
    return fundo + trilhas(40, x * 2.4, null) + rato(142, 104, lim((t - .5) / .2), t > .4 && t < .8) + nota(com ? 'Mais lento, dá para ver o ease' : 'Mais rápido, quase imediato', 1, 174);
  }

  // ------------------------------------------------------------ Cor automática, Minimapa e Miniatura
  const TIPO = { video: '#729acc', imagem: '#e384e3', texto: '#f76fa4', nest: '#51b858', ajuste: '#e2e264', audio: '#29d698' }, SEM_COR = '#5a6472';
  const POR = [[12, 2, 90, 'título', 'texto'], [110, 2, 86, 'ajuste', 'ajuste'], [12, 1, 120, 'coroa.png', 'imagem'], [138, 1, 100, 'nest', 'nest'], [12, 0, 200, 'neon.mp4', 'video'], [12, -1, 226, 'trilha.wav', 'audio']];
  const porTipo = (cor) => POR.map(([x, v, w, nome, tipo], i) => clipe(x, 14 + (2 - v) * 32, w, 28, cor(tipo, i), nome)).join('');
  function cores(t, com) {
    if (!com) return fundo + porTipo(() => SEM_COR) + nota('Tudo da mesma cor', some(t, .5, 9));
    const abre = vai(t, .7, .9) * (1 - vai(t, 1.9, 2)), foi = (i) => t > 2 + i * .16;
    return fundo + porTipo((tipo, i) => (foi(i) ? TIPO[tipo] : SEM_COR)) + g(menu(150, 40, 150, ['Nest...', 'Colorir por tipo', 'Rename...'], 1, t > 1.2 ? 1 : -1), abre) + (t < 2.3 ? mouse(...passeio(t, [[0, 290, 160], [.6, 150, 60], [1.4, 200, 73]]), t, [.6, 1.7]) : '') + nota('Cada tipo, uma cor', vai(t, 3, 3.2));
  }
  function entra(t, com) {
    const nomes = [['neon.mp4', 'video'], ['coroa.png', 'imagem'], ['trilha.wav', 'audio']];
    return fundo + ret(6, 8, 308, 140, PR.painel) + txt('Projeto', 14, 24, 11.5, '#fff', 600) + nomes.map(([nome, tipo], i) => { const k = vai(t, .5 + i * .35, .8 + i * .35), y = 34 + i * 34; return g(ret(14, y, 292, 28, '#232324', 3) + ret(22, y + 8, 12, 12, com ? TIPO[tipo] : SEM_COR, 2) + txt(nome, 44, y + 18, 12, tx), k); }).join('') + nota(com ? 'Já entra com a cor do tipo' : 'Entra com a cor do Premiere', vai(t, 1.6, 1.8));
  }
  function soTexto(t) {
    const foi = t > 1.8, abre = vai(t, .6, .8) * (1 - vai(t, 1.6, 1.8));
    return fundo + clipe(20, 30, 130, 34, foi ? TIPO.texto : SEM_COR, 'título', foi ? '' : 'stroke="#fff" stroke-width="2"') + clipe(20, 70, 230, 34, TIPO.video, 'neon.mp4') + g(menu(140, 44, 150, ['Nest...', 'Colorir por tipo', 'Rename...'], 1, t > 1.1 ? 1 : -1), abre) + (t < 2.2 ? mouse(...passeio(t, [[0, 280, 160], [.5, 130, 48], [1.2, 190, 77]]), t, [.5, 1.4]) : '');
  }
  // Ícones nas faixas: os mesmos desenhos da DLL (desenhos.h), na grade de 16.
  const FIGURA = {
    v: ['#5aa9ff', (c) => ret(1.2, 4, 9.2, 8, c, 1.6) + `<path d="M11.400 7.200L14.800 4.800V11.200L11.400 8.800Z" fill="${c}"/>`],
    i: ['#c79bf2', (c) => ret(1.8, 2.8, 12.4, 10.4, 'none', 1.6, `stroke="${c}" stroke-width="1.300"`) + bola(5.3, 6.2, 1.2, c) + linha('M2.600 12L6.600 8.800L8.600 10.400L10.800 8L13.600 10.800', c, 1.3)],
    t: ['#ff85b3', (c) => linha('M3.200 5.200V3.400H12.800V5.200M8 3.400V12.800M6.200 12.800H9.800', c, 1.6)],
    z: ['#4cc9dc', (c) => ret(1.8, 2.4, 12.4, 8.4, 'none', 2.6, `stroke="${c}" stroke-width="1.300"`) + `<path d="M4 10.800H8L4.400 14.200Z" fill="${c}"/>` + linha('M5.400 5.800V7.400M8 4.800V8.400M10.600 5.800V7.400', c, 1.3)],
    u: ['#ae93f7', (c) => bola(4.6, 12, 2.1, c) + bola(11.4, 10.6, 2.1, c) + linha('M6.100 12V4.200L12.900 2.800V10.600', c, 1.4)],
    e: ['#ff9a55', (c) => `<path d="M9.800 1.200L3.200 9.200H7.200L6.200 14.800L12.800 6.600H8.800Z" fill="${c}"/>`],
    o: ['#9fb4c0', (c) => linha('M2.600 6.800V9.200M5.300 4.400V11.600M8 2.600V13.400M10.700 5V11M13.400 6.800V9.200', c, 1.5)],
  };
  const FILAS = [['V3', 't', [[96, 70, 'Título']], COR.titulo], ['V2', 'i', [[146, 70, 'coroa.png'], [230, 62, 'logo.png']], COR.imagem], ['V1', 'v', [[96, 110, 'neon.mp4'], [208, 104, 'ondas.mp4']], COR.video], ['A1', 'z', [[96, 216, '']], COR.som], ['A2', 'u', [[96, 216, '']], COR.som], ['A3', 'e', [[120, 16, ''], [190, 12, ''], [262, 18, '']], COR.som]];
  function icones(t, com, colorido = true, escolhe = true) {
    const abre = escolhe && com ? vai(t, 2.7, 2.85) * (1 - vai(t, 3.9, 4)) : 0, trocou = !escolhe || t > 3.9;
    let s = fundo;
    FILAS.forEach(([nome, tipo, cs, cor], i) => {
      const y = 6 + i * 24 + (i > 2 ? 4 : 0), f = FIGURA[tipo === 'z' && !trocou ? 'o' : tipo], k = com ? vai(t, .4 + i * .16, .6 + i * .16) : 0;
      s += ret(6, y, 82, 22, PR.painel) + txt(nome, 16, y + 15, 11.5, tx, 600) + cs.map(([x, w, c]) => clipe(x, y, w, 22, cor, c)).join('');
      if (com) s += g(pequeno(f[1](colorido ? f[0] : '#9a9a9a'), 60, y + 2, 1.15), k);
    });
    if (com && escolhe) s += g(menu(74, 62, 120, ['Automático', 'Voz', 'Música', 'Efeito sonoro'], 1, t > 3.2 ? 1 : -1), abre) + (t > 2 && t < 4.2 ? mouse(...passeio(t, [[2, 250, 168], [2.6, 70, 91], [2.9, 70, 91], [3.3, 110, 95]]), t, [2.65, 3.8]) : '');
    return s + (escolhe ? nota(!com ? 'Qual é a da música?' : t < 2.4 ? 'O ícone diz o que tem em cada uma' : t < 3.9 ? 'Errou? Clique e escolha' : 'Fica guardado', com ? 1 : some(t, .4, 9), 170) : '');
  }
  // A sequência tem 48 s; a tela mostra 9 deles, a partir de "de".
  const LONGA = Array.from({ length: 26 }, (_, i) => [i % 3, (i * 7.3) % 46, 1.6 + (i * 5 % 7) * .5, [COR.video, COR.imagem, COR.titulo][i % 3]]);
  function tiras(de, y, w, dura, h, x0 = 0) { return LONGA.map(([v, a, d, cor]) => { const x = (a - de) / dura * w, l = d / dura * w; return x + l < 0 || x > w ? '' : ret(n(x0 + Math.max(0, x)), y + (2 - v) * (h + 1), n(Math.max(1, Math.min(w, x + l) - Math.max(0, x) - .6)), h, cor, h > 9 ? 3 : 0); }).join(''); }
  function mapa(t, com, vista = true) {
    const vai1 = com ? vai(t, 1.2, 1.35) : 0, vai2 = com ? vai(t, 2.4, 3.9) : 0, ag = com ? mix(4, 34, vai1) : 4 + t * .5, de = com ? mix(mix(0, 29.5, vai1), 9.5, vai2) : 0;  // arrastar a área rola; a agulha fica
    let s = fundo + ret(0, 34, 320, 12, PR.painel) + tiras(de, 50, 320, 9, 30) + agulha((ag - de) / 9 * 320, 44, 146);
    if (com) s += ret(0, 6, 320, 24, '#1d1d1f') + tiras(0, 8, 320, 48, 6) + (vista ? `<rect x="${n(de / 48 * 320)}" y="6.5" width="60" height="23" fill="#fff" fill-opacity=".22" stroke="#fff" stroke-width="1.500"/>` : '') + ret(n(ag / 48 * 320 - 1), 6, 2, 24, '#fff');
    const x1 = 34 / 48 * 320, x2 = 14 / 48 * 320;
    return s + (com ? mouse(...passeio(t, [[0, 160, 120], [1.1, x1, 20], [2.4, x1, 20], [3.9, x2, 20]]), t, [1.2], t > 2.4 && t < 3.9) : '') + nota(com ? (t < 2.3 ? 'Clique para pular' : 'Arraste a área para rolar') : 'O resto fica fora da tela', com ? vai(t, 1.4, 1.6) : 1, 168);
  }
  // O quadro muda com o ponto: o sol anda, a coroa aparece no meio.
  const cartao = (x, y, w, k, hora, o = {}) => {
    const h = w * 9 / 16, c = o.cantos == null ? 5 : o.cantos, m = o.moldura == null ? 2 : o.moldura, rel = o.relogio === 'embaixo' ? 13 : 0, pe = rel + (o.info ? 24 : 0), cor = o.cor || '#18181b', id = 'mini' + [w, c, x, y].map((v) => Math.round(v * 10)).join('-'), clara = cor === '#ffffff';
    const sombra = [8, 5, 2].map((s) => ret(n(x - m - s), n(y - m - s + 3), n(w + 2 * (m + s)), n(h + pe + 2 * (m + s)), '#000', c + m + s, `fill-opacity="${n((o.sombra == null ? .6 : o.sombra) * .3)}"`)).join('');
    const dados = o.info ? txt(k > .5 ? 'nest' : 'neon', n(x + 5), n(y + h + rel + 9.5), 8.5, '#fff', 600) + txt('3:07', n(x + w - 5), n(y + h + rel + 9.5), 8, tx, 400, 'text-anchor="end"') + txt(k > .5 ? '00:00:05:00 – 00:00:08:06' : '00:00:00:00 – 00:00:03:06', n(x + 5), n(y + h + rel + 19.5), 6.8, '#a5a5ac') : '';
    const hora2 = o.relogio === 'nao' ? '' : rel ? txt(hora, n(x + w / 2), n(y + h + 9.5), 8.5, clara ? '#1e1e20' : tx, 600, meio) : ret(n(x + w / 2 - 28), n(y + h - 16), 56, 12, '#000', 6, 'fill-opacity=".65"') + txt(hora, n(x + w / 2), n(y + h - 7), 8.5, '#fff', 600, meio);
    return sombra + ret(n(x - m), n(y - m), n(w + 2 * m), n(h + pe + 2 * m), cor, c ? c + m : 0) + `<clipPath id="${id}"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${c}"/></clipPath><g clip-path="url(#${id})">` + ret(n(x), n(y), w, n(h), '#1b2a4a') + bola(n(x + w * (.15 + k * .7)), n(y + h * .35), n(h * .13), '#f7b924') + ret(n(x), n(y + h * .7), w, n(h * .3), '#2f6b46') + '</g>' + hora2 + dados;
  };
  const olha = (t, com, o = {}) => {
    const espera = o.espera == null ? .5 : o.espera, w = o.w || 104, pts = [[.9, 96], [3, 226]], i = t < 2.4 ? 0 : 1, chega = pts[i][0] + espera, cy = o.abaixo ? 12 : 106, my = o.abaixo ? 34 : 128, k = com ? vai(t, chega, chega + (o.suave === false ? .01 : o.lento || .16)) * (i ? 1 : 1 - vai(t, 2.3, 2.4)) : 0, X = pts[i][1];
    const x = passeio(t, [[0, 300, 170], [.9, 96, my], [2.4, 96, my], [3, 226, my]]);
    return fundo + (o.claro ? ret(4, 4, 312, 96, '#4a4a52', 4) : '') + clipe(10, cy, 148, 40, COR.video, 'neon') + clipe(160, cy, 150, 40, COR.imagem, 'nest') + agulha(24, cy - 6, cy + 46) + g(cartao(Math.min(312 - w, Math.max(8, X - w / 2)), (o.abaixo ? 78 : 94 - w * 9 / 16 - (o.relogio === 'embaixo' ? 16 : 6) - (o.info ? 24 : 0)) + (o.suave === false ? 0 : (1 - k) * 6), w, i ? .85 : .3, i ? '00:00:07:04' : '00:00:02:18', o), k * (o.opaco || 1)) + (o.aviso && k ? g(ret(X + 10, 128, 84, 46, '#f4f4f4', 2) + ['nest', 'Start: 00:00:05:00', 'End: 00:00:08:06', 'Duration: 00:00:03:07'].map((l, j) => txt(l, X + 14, 138 + j * 10.5, 7.5, '#444')).join(''), k) : '') + mouse(...x, t, []) + (com ? '' : nota('Só levando a agulha até lá', some(t, 1.2, 9), 168));
  };

  // Dois clipes com som. cv e ca: o corte do vídeo e o do áudio; k: onde estão os keyframes da entrada; kf: os da saída.
  function dupla(cv, ca, o = {}) {
    const Y = 44, H = 40, y2 = 90, L0 = 14, L1 = 306, dois = (y, c, som, sel) => clipe(L0, y, c - L0 - 1, H, som ? COR.som : COR.video, som ? '' : 'neon', sel ? 'stroke="#fff" stroke-width="1.800"' : '') + clipe(c, y, L1 - c, H, som ? COR.som : COR.imagem, som ? '' : 'nest', sel ? 'stroke="#fff" stroke-width="1.800"' : '');
    const chaves = (l) => (l ? linha(`M${n(l[0])} ${Y + 33}L${n(l[1])} ${Y + 25}`, '#fff', 1.4) + l.map((x, i) => losango(x, Y + (i ? 25 : 33), 4, '#fff')).join('') : '');
    return dois(Y, cv, false, o.v) + dois(y2, ca, true, o.a) + chaves(o.k) + chaves(o.kf);
  }
  const puxa = (t, a, b) => vai(t, a, b);
  function jl(t, com) {
    const p = puxa(t, 1, 2), q = com ? puxa(t, 3.4, 4.4) : 0, c = 140, cv = c + (com ? 60 * p : 0), ca = c - 50 * q, x = t < 2.7 ? c + 60 * p : ca, y = t < 2.7 ? 58 : 118;
    const corpo = com ? dupla(cv, ca, { v: t < 2.7, a: t >= 2.7, k: [cv + 3, cv + 30] }) : clipe(14, 44, 125, 40, COR.video, 'neon') + clipe(140 + 60 * p, 44, 166 - 60 * p, 40, COR.imagem, 'nest') + clipe(14, 90, 125, 40, COR.som) + clipe(140 + 60 * p, 90, 166 - 60 * p, 40, COR.som);
    return fundo + corpo + mouse(...(t < .8 ? passeio(t, [[0, 280, 165], [.75, c, 58]]) : t > 2.2 && t < 3.3 ? passeio(t, [[2.2, x, 58], [3.1, c, 118]]) : [x, y]), t, [], (t > .9 && t < 2.1) || (com && t > 3.3 && t < 4.5)) + nota(!com ? 'Abre um buraco' : t < 2.7 ? 'J-Cut' : 'L-Cut', com ? 1 : puxa(t, 1.8, 2));
  }
  // A beirada anda e os keyframes ficam no arquivo, ou vão junto.
  const beirada = (fim) => (t, com) => {
    const p = puxa(t, .9, 1.9), c = 150 + (fim ? -50 : 50) * p, k = fim ? [147, 118].map((x) => x - (com ? 50 * p : 0)) : [153, 182].map((x) => x + (com ? 50 * p : 0)), some1 = k.filter((x) => (fim ? x <= c : x >= c));
    const y = 62, e = fim ? clipe(14, y, c - 14, 54, COR.video, 'neon') : clipe(c, y, 306 - c, 54, COR.video, 'neon');
    return fundo + e + (some1.length > 1 ? linha(`M${n(k[0])} ${y + 44}L${n(k[1])} ${y + 34}`, '#fff', 1.6) : '') + k.map((x, i) => (some1.includes(x) ? losango(x, y + (i ? 34 : 44), 4.5, '#fff') : '')).join('') + mouse(...(t < .8 ? passeio(t, [[0, 240, 165], [.75, 150, y + 10]]) : [c, y + 10]), t, [], t > .85 && t < 2) + nota(com ? 'A animação foi junto' : 'A animação foi cortada', puxa(t, 1.7, 1.9));
  };

  const LIGA = ['Desligado', 'Ligado'], SV = 'premiere-timeline-suave/', T = 'premiere-pro-theme/', G = 'premiere-gestos-mouse/', U = 'premiere-curvas/', S = 'premiere-duplicar-sequencia/', M = 'premiere-memoria-leve/', V = 'premiere-timeline-leve/';
  const uma = (f, dura) => ({ f, dura: [dura] }), duas = (f, a, b, lados = LIGA) => ({ f, dura: [a, b], lados });
  const MI = 'premiere-miniatura/', comO = (o, lados) => duas((t, com) => olha(t, true, o(com)), 4.6, 4.6, lados);
  // Opção sem cena continua só com o texto: "Preenchimentos diretos" e "Partes antigas" do Tema mudam pedaços que variam.
  const CENAS = {
    [U + 'destaque']: uma(destaque, 4.8), [U + 'inteiro']: duas(inteiro, 2.4, 3), [U + 'botao']: duas(lugar, 3, 3, ['Embaixo', 'Em cima']), [U + 'rodape']: duas(rodape, 2.8, 4.6), [U + 'quantas']: duas(quantas, 1.6, 2.6, ['2', '7']), [U + 'retas']: duas(retas, 4.4, 4.4), [U + 'travar']: duas(travar, 3.2, 4.6), [U + 'ancora']: uma(ancora, 4.8),
    'premiere-arrastar-faixas/solo': duas(solo, 3.4, 4.4),
    'premiere-jl-cut/rolar': duas(jl, 2.8, 5), 'premiere-jl-cut/inicio': duas(beirada(false), 2.8, 2.8), 'premiere-jl-cut/fim': duas(beirada(true), 2.8, 2.8),
    [S + 'abrir']: duas(abrir, 3, 3.2), [S + 'dentro']: duas(dentro, 4.2, 4.2),
    [G + 'zoom']: duas(zoom, 2.8, 4.8), [G + 'meio']: duas(meioBotao, 2.8, 3), [G + 'clique']: duas(clique, 2.6, 2.8), [G + 'ima']: duas(ima, 2.6, 2.8), [G + 'quadro']: duas(porQuadro, 2.6, 3),
    [M + 'religar']: duas(limpeza, 5, 3.4), [M + 'dormir']: duas(dormir, 1.6, 4.4),
    [T + 'strength']: uma(intensidade, 4), [T + 'ceiling']: uma(teto, 5), [T + 'highlight']: duas(azul, 1.4, 2.4), [T + 'dvauiHook']: duas(soMuda(['base', 'panel', 'surface', 'raised', 'border', 'monitor', 'texto', 'highlight']), 1.4, 2.6),
    [T + 'menuHook']: duas(soMuda(['text', 'menu', 'accent', 'disabledText', 'barra'], true), 1.4, 2.4), [T + 'nativeDarkMode']: duas(sistema, 1.4, 2.4), [T + 'monitorBand']: duas(soMuda(['monitor']), 1.4, 2.4), [T + 'uxpPanels']: duas(novos, 1.6, 3),
    [V + 'modo']: duas(modo, 5.8, 3, ['Conferir', 'Rápido']), [V + 'juntar']: duas(juntar, 4.2, 2.8),
    'premiere-icones-faixas/cor': duas((t, com) => icones(t, true, com, false), 3, 3),
    'premiere-cor-automatica/auto': duas(entra, 2.8, 2.8), 'premiere-cor-automatica/texto': uma(soTexto, 3.2), 'premiere-minimapa/vista': duas((t, com) => mapa(t, true, com), 4.6, 4.6),
    'premiere-miniatura/espera': duas((t, com) => olha(t, true, { espera: com ? 1.1 : .2 }), 4.6, 5, ['200 ms', '1 s']), 'premiere-miniatura/tamanho': duas((t, com) => olha(t, true, { w: com ? 136 : 72 }), 4.6, 4.6, ['Menor', 'Maior']),
    [MI + 'lado']: comO((com) => ({ abaixo: com }), ['Acima', 'Abaixo']), [MI + 'info']: comO((com) => ({ w: 96, info: com })), [MI + 'nada']: duas((t, com) => olha(t, !com, { info: true, w: 96, aviso: !com }), 4.6, 4.6), [MI + 'aviso']: comO((com) => ({ info: true, w: 96, aviso: !com })), [MI + 'suave']: comO((com) => (com ? { lento: .4 } : { suave: false })),
    [MI + 'cantos']: comO((com) => ({ w: 108, cantos: com ? 14 : 0 }), ['Retos', 'Redondos']), [MI + 'moldura']: comO((com) => ({ w: 108, moldura: com ? 6 : 0, cor: '#d9272d' }), ['Sem', 'Grossa']),
    [MI + 'cor']: comO((com) => ({ w: 108, moldura: 5, cor: com ? '#ffffff' : '#18181b' }), ['Escura', 'Clara']), [MI + 'sombra']: comO((com) => ({ w: 108, sombra: com ? 1 : 0, claro: true }), ['Sem', 'Forte']),
    [MI + 'opacidade']: comO((com) => ({ w: 108, opaco: com ? 1 : .5 }), ['50%', '100%']), [MI + 'relogio']: comO((com) => ({ w: 108, relogio: com ? 'embaixo' : 'dentro' }), ['Na imagem', 'Embaixo']),
    [SV + 'curva']: uma(curvas, 3.8), [SV + 'duracao']: duas(duracao, 2, 2.8, ['50%', '300%']),
  };
  for (const k of Object.keys(ONDE)) CENAS[T + 'customTheme.' + k] = uma(pisca(k), 3);

  // O mod inteiro, na tela dele. O que o app já tem vem de lá.
  const doApp = (id) => { const d = D.MODS[id]; return { f: d.cena, dura: d.dura, lados: ['Sem', 'Com'], caixa: '0 0 640 360', imagens: D.IMAGENS, sem: d.sem, com: d.com, passos: d.passos }; };
  const MODS = Object.fromEntries(Object.keys(D.MODS).map((id) => [id, doApp(id)]));
  MODS['premiere-jl-cut'] = { f: jl, dura: [2.8, 5], lados: ['Sem', 'Com'], sem: 'Puxar o corte leva vídeo e som, e abre um buraco', com: 'Só o vídeo, ou só o som, passa por cima do vizinho',
    passos: ['Alt + clique num clipe pega só o vídeo ou só o som; Alt + Shift + clique junta o vizinho', 'Arraste o corte entre os dois', 'A animação do começo do clipe acompanha o corte'] };
  MODS['premiere-gestos-mouse'] = { f: gestos, dura: [2.8, 8.3], lados: ['Sem', 'Com'], sem: 'A roda só anda pela timeline', com: 'Zoom na roda, arraste no meio e agulha no clique',
    passos: ['Role a roda sobre a timeline para dar zoom', 'Segure o botão do meio e puxe para andar', 'Clique num clipe: a agulha vai até ali'] };

  // Tocando, o clique leva a agulha: sem o mod ela fica parada ali, com ele segue.
  function segueTocando(t, com) {
    const X = 176, foi = t > 1.2, ag = !foi ? 1 + t * .8 : X / 34 + (com ? (t - 1.2) * .8 : 0);
    return fundo + trilhas(34, 0, ag) + mouse(...passeio(t, [[0, 270, 150], [1.05, X, 78]]), t, [1.2]) + nota(!foi ? 'Tocando' : com ? 'Pulou para cá e segue tocando' : 'O vídeo parou', 1, 150);
  }
  MODS['premiere-tocar-sempre'] = { f: segueTocando, dura: [2.6, 4], lados: ['Sem', 'Com'], sem: 'O clique que leva a agulha para o vídeo', com: 'A agulha pula para o ponto e o vídeo continua',
    passos: ['Dê play', 'Clique na timeline ou na régua: o vídeo segue dali', 'Para parar, espaço, como sempre'] };
  MODS['premiere-timeline-suave'] = { f: suave, dura: [4.4, 4.8], lados: ['Sem', 'Com'], sem: 'Cada clique da roda é um pulo', com: 'A timeline desliza até o lugar',
    passos: ['Role ou dê zoom na timeline, como sempre', 'Em Movimento, escolha como ela parte e para', 'Se parecer lenta, diminua a Duração'] };
  // Expressões: Alt + clique no cronômetro, o texto se escreve, e a linha ganha o sinal de igual.
  function expressoes(t, com) {
    const palco = (dentro, nome) => ret(8, 8, 304, 134, '#050505') + dentro + nota(nome, 1, 162);
    if (!com) { const u = lim(t / 1.2); return fundo + palco(bola(mix(70, 230, u), 75, 20, COR.imagem), u < 1 ? 'Anda uma vez' : 'E para'); }
    const fala = 'wiggle(3, 20)', letras = Math.floor(lim((t - 1.5) / 1.1) * fala.length), vale = t >= 3, k = t - 3;
    let s = fundo + ret(6, 8, 176, 140, PR.painel) + ['Motion', 'Position', 'Scale', 'Rotation'].map((m, i) => { const y = 22 + i * 18, liga = i === 1 && vale; return ret(6, y + 5, 176, 1, PR.linha) + txt(m, i ? 44 : 20, y, 11.5, i ? tx : '#fff') + (i ? bola(34, y - 4, 4, 'none', `stroke="${liga ? VERM : '#999'}" stroke-width="1.300"`) + txt(['', '960  540', '100', '0'][i], 122, y, 11, ROSA) : '') + (liga ? ret(12, y - 7, 9, 2, VERM) + ret(12, y - 3, 9, 2, VERM) : ''); }).join('');
    s += ret(188, 8, 126, 140, '#050505') + bola(251 + (vale ? 16 * Math.sin(k * 17) * Math.cos(k * 7) : 0), 78 + (vale ? 12 * Math.sin(k * 13 + 1) : 0), 18, COR.imagem);
    s += g(ret(22, 52, 152, 54, '#232326', 5, 'stroke="#777"') + ret(30, 60, 136, 20, '#0c0c0d', 3, 'stroke="#555"') + txt(fala.slice(0, letras) + (t < 2.7 ? '|' : ''), 36, 74, 11.5, '#fff') + ret(114, 85, 52, 16, VERM, 3) + txt('Aplicar', 140, 96.5, 10.5, '#fff', 600, meio), some(t, 1.1, 3.1));
    return s + (t < 1.4 ? tecla('Alt', 60, 118, vai(t, .3, .5)) : '') + (t < 3.3 ? mouse(...passeio(t, [[0, 110, 165], [.8, 34, 37], [2.4, 34, 37], [2.85, 140, 94]]), t, [1, 2.95]) : '') + nota(t < 1.2 ? 'Alt + clique no cronômetro' : !vale ? 'Escreva, como no After' : 'Pronto, em qualquer efeito', 1, 166);
  }
  // Puppet: um boneco de traço grosso; os pinos são as pontas e as juntas dele.
  function puppet(t, com) {
    const acena = com ? (t < 2.6 ? 0 : t < 3.4 ? vai(t, 2.6, 3.4) : .8 + .2 * Math.cos((t - 3.4) * 5)) : 0, mx = mix(108, 118, acena), my = mix(96, 30, acena), cor = COR.imagem;
    const osso = (d, l) => `<path d="${d}" fill="none" stroke="${cor}" stroke-width="${l}" stroke-linecap="round" stroke-linejoin="round"/>`, pino = (x, y, k) => g(bola(n(x), n(y), 5, '#141414') + bola(n(x), n(y), 3.9, '#ffd11a'), k);
    let s = fundo + ret(44, 6, 270, 144, '#050505') + osso('M180 66V104', 34) + bola(180, 38, 19, cor) + osso(`M172 60Q${n(mix(138, 140, acena))} ${n(mix(70, 66, acena))} ${n(mx)} ${n(my)}`, 14) + osso('M188 60Q224 70 250 92', 14) + osso('M173 108L160 140', 15) + osso('M187 108L200 140', 15);
    if (!com) return s + nota('A imagem é dura: só anda inteira', some(t, .4, 9), 166);
    s += ret(6, 6, 30, 144, PR.painel) + [0, 1, 2, 3].map((i) => ret(14, 16 + i * 26, 14, 14, '#8a8a8a', 3)).join('') + ret(9, 119, 24, 24, t > .8 ? VERM : 'none', 4) + linha('M24 124L18 136', '#fff', 1.6) + bola(24, 126, 4, '#fff');
    s += pino(180, 100, vai(t, 1.2, 1.3)) + pino(180, 38, vai(t, 1.6, 1.7)) + pino(mx, my, vai(t, 2.1, 2.2));
    return s + mouse(...passeio(t, t < 2.6 ? [[0, 100, 168], [.7, 21, 131], [.85, 21, 131], [1.2, 180, 100], [1.6, 180, 38], [2.1, 108, 96]] : [[2.6, 108, 96], [3.4, 118, 30], [9, 118, 30]]), t, [.8, 1.2, 1.6, 2.1], t > 2.5 && t < 3.4) + nota(t < 1 ? 'Ligue nas Ferramentas' : t < 2.5 ? 'Clique para criar pinos' : 'Puxe, e a imagem dobra', 1, 166);
  }
  MODS['premiere-puppet'] = { f: puppet, dura: [2, 6], lados: ['Sem', 'Com'], sem: 'A imagem é dura: só anda inteira', com: 'Pinos na imagem, e cada parte se mexe sozinha',
    passos: ['Escolha um clipe e aperte o alfinete, embaixo das Ferramentas do Premiere', 'No monitor, clique nas partes da imagem: cada clique põe um pino', 'Puxe um pino e a imagem dobra. Os outros seguram o resto no lugar', 'Alt + clique tira um pino. Esc desliga a ferramenta'] };
  MODS['premiere-expressoes'] = { f: expressoes, dura: [2, 6], lados: ['Sem', 'Com'], sem: 'Tremer ou repetir é keyframe por keyframe', com: 'Uma linha de texto treme, repete ou gira qualquer propriedade',
    passos: ['No Effect Controls, segure Alt e clique no cronômetro da propriedade', 'Escreva a expressão ou escolha uma em Prontas. Ctrl + Enter aplica', 'O = vermelho marca a linha: clique nele para mudar ou tirar. O Ctrl+Z não desfaz', 'Os keyframes da expressão ficam meio transparentes. Mexa nos seus e ela se refaz'] };
  MODS['premiere-cor-automatica'] = { f: cores, dura: [1.6, 4.6], lados: ['Sem', 'Com'], sem: 'Tudo na mesma cor, um clipe parece o outro', com: 'Texto, nest, imagem, vídeo e áudio, cada um com a sua cor',
    passos: ['O que você importar já entra com a cor do tipo', 'Na timeline, selecione os clipes e clique com o botão direito', 'Colorir por tipo. Escolha as cores aqui embaixo'] };
  MODS['premiere-icones-faixas'] = { f: icones, dura: [2, 5.4], lados: ['Sem', 'Com'], sem: 'V1, V2, A1, A2: o nome não diz o que tem dentro', com: 'Um ícone em cada faixa: texto, imagem, vídeo, voz, música, efeito',
    passos: ['O ícone fica no cabeçalho da faixa, depois dos botões do Premiere', 'No áudio, quem diz o tipo é o nome da faixa, da pasta ou do arquivo, e a duração', 'Se ele errar, clique no ícone e escolha. Automático volta ao que era'] };
  MODS['premiere-minimapa'] = { f: mapa, dura: [2, 5], lados: ['Sem', 'Com'], sem: 'Só dá para ver o pedaço que está na tela', com: 'A sequência inteira numa faixa, e um clique leva até lá',
    passos: ['A faixa fica acima da régua da timeline', 'Clique em qualquer ponto para levar a agulha até lá', 'A área clara é o que está na tela, com as faixas à vista. Arraste-a para rolar'] };
  MODS['premiere-miniatura'] = { f: olha, dura: [3, 5], lados: ['Sem', 'Com'], sem: 'Para ver um quadro, é preciso levar a agulha', com: 'Pare o mouse e o quadro aparece, com a agulha no lugar',
    passos: ['Pare o mouse em cima de um clipe da timeline', 'O quadro daquele ponto aparece, como no monitor', 'Mexeu o mouse, ele some. Cantos, moldura, sombra e tempo se escolhem aqui embaixo'] };
  MODS['premiere-null-ajuste'] = { f: (t, com) => (!com ? nulo(Math.min(t, .3)) : t < 5.4 ? nulo(t) : pausa(t - 5.4)), dura: [1.2, 10.6], lados: ['Sem', 'Com'], sem: 'Cada clipe é movido sozinho', com: 'Um null move todos, e as camadas de ajuste pausam',
    passos: ['Selecione os clipes e clique com o botão direito', 'Criar null de controle: mova o null e todos vão junto', 'Pausar camadas de ajuste: a prévia fica leve. Religue antes de exportar'] };

  // Selos do Parent: a corrente no filho, os três pontos no pai, na cor da família.
  const AMAR = '#ffd65c', AZUL = '#7de0ff';
  const elos = (x, y) => `<g transform="translate(${n(x)} ${n(y)}) rotate(-40)">` + ret(-6.4, -2.4, 7, 4.8, 'none', 2.4, 'stroke="#16161a" stroke-width="1.500"') + ret(-.6, -2.4, 7, 4.8, 'none', 2.4, 'stroke="#16161a" stroke-width="1.500"') + '</g>';
  const familiaIc = (x, y) => linha(`M${n(x)} ${n(y - 2)}l-4 5M${n(x)} ${n(y - 2)}l4 5`, '#16161a', 1.5) + bola(n(x), n(y - 3), 2.5, '#16161a') + bola(n(x - 4), n(y + 3), 2, '#16161a') + bola(n(x + 4), n(y + 3), 2, '#16161a');
  // d: a ponta direita do selo.
  const selo = (d, y, cor, texto, pai) => { const w = texto ? 25 + D.PECAS.largo(texto) * 5.8 : 19; return ret(n(d - w), y - 8, n(w), 16, cor, 4, 'stroke="#000" stroke-opacity=".5"') + (pai ? familiaIc : elos)(d - w + 9.5, y) + (texto ? txt(texto, n(d - w + 19), y + 3.8, 10, '#16161a', 700) : ''); };
  function selos(t, com, o = {}) {
    const k = com ? vai(t, .5, .75) : 0, k2 = com ? vai(t, 2.1, 2.35) : 0, L1 = [['Controle', 14, 292, '#7a1c1e'], ['coelho', 40, 180, COR.imagem], ['coroa', 90, 214, COR.imagem], ['título', 60, 150, COR.titulo]], Y = (i) => 12 + i * 34, cor2 = o.igual ? '#f0f0f4' : AZUL, cor1 = o.igual ? '#f0f0f4' : AMAR;
    let s = fundo + L1.map(([a, x, w, c], i) => clipe(x, Y(i), w, 31, c, a)).join('');
    if (!com) return s + nota('Quem segue quem?', vai(t, .5, .7), 168);
    s += g(selo(217, Y(1) + 15.5, cor1, o.semNome ? '' : 'Controle') + selo(301, Y(2) + 15.5, cor1, o.semNome ? '' : 'Controle') + (o.semPai ? '' : selo(303, Y(0) + 15.5, cor1, '2', true)), k);
    return s + g(selo(207, Y(3) + 15.5, cor2, o.semNome ? '' : 'coroa') + (o.semPai ? '' : selo(o.semNome ? 279 : 226, Y(2) + 15.5, cor2, '1', true)), k2) + nota(t < 2.1 ? 'Os dois seguem o Controle' : 'E o título segue a coroa', k, 168);
  }
  MODS['premiere-selos-parent'] = { f: selos, dura: [2, 4.6], lados: ['Sem', 'Com'], sem: 'Na timeline não dá para saber quem segue quem', com: 'Cada clipe ligado mostra o pai, ou quantos filhos tem',
    passos: ['Ligue os clipes pelo Parent, como sempre: os selos aparecem sozinhos', 'A corrente é o filho, com o nome do pai. Os três pontos são o pai, com o número de filhos', 'A mesma cor é a mesma família. Vermelho é um filho que perdeu o pai'] };
  for (const [k, o] of [['nome', { semNome: true }], ['pai', { semPai: true }], ['familia', { igual: true }]]) CENAS['premiere-selos-parent/' + k] = duas((t, com) => selos(t, true, com ? {} : o), 3.6, 3.6);

  // Alinhar e distribuir: três figuras tortas numa tela, uma encosta e o vão se iguala.
  function alinha(t, com) {
    const T = [[60, 34, 46, 34, COR.imagem], [118, 78, 70, 30, COR.titulo], [236, 52, 40, 48, COR.video]], a = com ? vai(t, 1.5, 1.8, solto) : 0, b = com ? vai(t, 3.4, 3.7, solto) : 0, cy = 75, V = (276 - 60 - 46 - 70 - 40) / 2, alvo = [60, 60 + 46 + V, 236];
    let s = fundo + ret(20, 8, 280, 134, '#050505', 2, 'stroke="#444"') + (a ? g(linha(`M24 ${cy}H296`, ROSA, 1.2, 'stroke-dasharray="4 4"'), some(t, 1.5, 3)) : '');
    T.forEach(([x, y, w, h, c], i) => { s += ret(n(mix(x, alvo[i], b)), n(mix(y, cy - h / 2, a)), w, h, c, 3); });
    if (!com) return s + nota('Na mão, sempre sobra um pouco', vai(t, .5, .7), 164);
    if (b) s += g([[106, alvo[1]], [alvo[1] + 70, 236]].map(([p, q]) => linha(`M${n(p + 3)} 122H${n(q - 3)}M${n(p + 3)} 118v8M${n(q - 3)} 118v8`, ROSA, 1.4)).join(''), vai(t, 3.7, 3.9));
    return s + g(menu(96, 40, 152, ['Centro na vertical', 'Distribuir na horizontal'], -1, t > 2.4 ? 1 : 0), Math.max(some(t, .5, 1.5), some(t, 2.4, 3.4))) + nota(t < 1.5 ? '' : t < 3.4 ? 'Todas na mesma altura' : 'E o mesmo espaço entre elas', 1, 164);
  }
  MODS['premiere-alinhar'] = { f: alinha, dura: [2, 5.4], lados: ['Sem', 'Com'], sem: 'Alinhar é digitar números até parecer certo', com: 'Bordas, centro e o mesmo espaço entre as imagens, em dois cliques',
    passos: ['Selecione os clipes na timeline e clique com o botão direito', 'Alinhar e distribuir: um clipe se alinha com a tela, vários entre eles', 'Com keyframes, o caminho inteiro anda junto. Um Ctrl+Z desfaz', 'Texto também: ele precisa aparecer no ponto da agulha'] };
  // Animar texto: as letras chegam uma por uma.
  function letras(t, com) {
    const anda = com ? lim((t - 1.2) / 1.6) : 1, s = fundo + ret(20, 8, 280, 134, '#050505', 2, 'stroke="#444"');
    return s + [...'TEXTO'].map((c, i) => { const u = vai(anda, i * .15, i * .15 + .4, solto); return g(txt(c, 80 + i * 40, 92, 44, '#fff', 800, meio), Math.min(1, u * 2), `translate(0 ${n((1 - u) * 46)})`); }).join('') + nota(!com ? 'O texto anda inteiro, num bloco' : t < 1.2 ? '' : 'Uma letra de cada vez', vai(t, .5, .7), 164);
  }
  MODS['premiere-texto-animado'] = { f: letras, dura: [2, 4.4], lados: ['Sem', 'Com'], sem: 'O texto só anda inteiro, num bloco', com: 'Presets que animam letra por letra, com keyframes',
    passos: ['Clique no ícone do T, na linha do Text do Effect Controls, ou use o botão direito na timeline', 'Escolha uma entrada, uma saída ou um movimento contínuo. Em Bounce, dê um balanço à chegada', 'Dê curva aos keyframes In e Out, e cada letra anda por ela. Os outros ajustes ficam no Text Motion', 'Trocar de preset mantém o tempo que você já acertou'] };
  const encosta = (com, margem) => (t) => { const p = vai(t, 1, 1.3, solto), alvo = margem ? (com ? 48 : 20) : com ? 20 : 90; return fundo + ret(20, 8, 280, 134, '#050505', 2, 'stroke="#444"') + (margem && com ? ret(48, 21, 224, 108, 'none', 0, 'stroke="#777" stroke-dasharray="4 4"') : '') + (margem ? '' : ret(n(mix(90, alvo, p)), 28, 50, 36, COR.titulo, 3)) + ret(n(mix(170, alvo, p)), 80, 60, 38, COR.imagem, 3) + nota(margem ? (com ? 'Sobra 10% da borda' : 'Encosta na borda') : com ? 'Os dois vão para a borda da tela' : 'Os dois na borda do mais à esquerda', p, 164); };
  CENAS['premiere-alinhar/alvo'] = duas((t, com) => encosta(com, false)(t), 2.8, 2.8, ['Entre eles', 'Sempre a tela']);
  CENAS['premiere-alinhar/margem'] = duas((t, com) => encosta(com, true)(t), 2.8, 2.8, ['0%', '10%']);

  // Colar arquivos: copia no navegador, Ctrl + V na timeline, e a imagem nasce na agulha.
  function colaArq(t, com) {
    const u = com ? vai(t, 2.4, 2.6) : 0, ag = com && t > 2.6 ? 212 : 120;
    let s = fundo + ret(96, 8, 128, 66, '#ececf0', 5) + ret(96, 8, 128, 12, '#c9c9d2', 5) + bola(104, 14, 2.2, '#8a8a94') + bola(111, 14, 2.2, '#8a8a94') + ret(132, 26, 56, 40, COR.imagem, 3) + bola(148, 40, 5, '#fff') + `<path d="M134 64l18-16 12 10 8-6 14 12z" fill="#fff" opacity=".8"/>`;
    s += ret(0, 84, 320, 96, PR.painel) + clipe(8, 134, 304, 28, COR.video, 'gameplay') + (u ? g(clipe(120, 102, 92, 28, COR.imagem, 'imagem'), u) : '') + agulha(ag, 90, 172);
    if (!com) return s + nota(t < 1 ? 'Copiou a imagem' : 'Salvar, importar, achar, arrastar', 1, 78);
    return s + (t < 1.6 ? tecla('Ctrl + C', 236, 48, some(t, .5, 1.6)) : tecla('Ctrl + V', 236, 48, some(t, 1.9, 3.2)));
  }
  MODS['premiere-colar-arquivos'] = { f: colaArq, dura: [2.4, 4.6], lados: ['Sem', 'Com'], sem: 'A imagem copiada precisa virar arquivo e ser importada', com: 'Ctrl + V, e ela já está na timeline',
    passos: ['Copie uma imagem no navegador, um print ou arquivos de uma pasta', 'Clique na timeline e aperte Ctrl + V', 'Entra na agulha, na primeira faixa livre: nada é apagado', 'A imagem fica guardada na pasta PrimeMod, ao lado do projeto'] };

  // Inserir: botão direito no buraco entre dois clipes, e a camada nasce ali, do tamanho dele.
  function insere(t, com) {
    const pos = com && t > 3, u = pos ? vai(t, 3, 3.25) : 0;
    let s = fundo + ret(0, 84, 320, 96, PR.painel) + clipe(8, 134, 100, 28, COR.video, 'gameplay') + clipe(212, 134, 100, 28, COR.video, 'gameplay') + (u ? g(clipe(108, 134, 104, 28, COR.titulo, 'Camada'), u) : '');
    if (!com) return s + nota(t < 1.2 ? 'Criar no Projeto, achar' : 'e arrastar até o buraco', 1, 60);
    if (t > 1 && t < 3) s += ret(128, 20, 92, 40, '#1e1e20', 4, 'stroke="#46464c"') + ret(129, 21, 90, 18, '#2c2c30') + txt('Criar aqui', 136, 33, 10.5, '#fff') + txt('Importar aqui', 136, 53, 10.5, tx);
    if (t > 1.7 && t < 3) s += ret(220, 20, 92, 58, '#1e1e20', 4, 'stroke="#46464c"') + (t > 2.3 ? ret(221, 21, 90, 18, '#2c2c30') : '') + txt('Camada de ajuste', 226, 33, 10, '#fff') + txt('Null', 226, 52, 10, tx) + txt('Texto', 226, 71, 10, tx);
    return s + mouse(...passeio(t, [[.6, 150, 148], [1.5, 170, 32], [2.3, 262, 32]]), t, [.9, 2.8]);
  }
  MODS['premiere-inserir'] = { f: insere, dura: [2.4, 4.6], lados: ['Sem', 'Com'], sem: 'Criar o item no painel Projeto, achar e arrastar até o lugar', com: 'Botão direito no espaço vazio, e ele nasce ali',
    passos: ['Clique com o botão direito num espaço vazio da timeline, entre os clipes ou depois deles', 'Criar aqui: camada de ajuste, null, cor, texto ou uma sequência nova', 'Importar aqui: o que você copiou, os últimos baixados, os últimos usados ou um arquivo do PC', 'Entra no tempo e na faixa do clique. Nada é apagado: num buraco pequeno, sai do tamanho dele'] };

  // Raio-X: os quadros são cronometrados e a lista aparece, do mais pesado para o mais leve.
  const PESADOS = [['V3', 'estabilizado.mp4', 210, 1], ['V2', 'abertura', 96, .46], ['V1', 'b-roll.mp4', 12, .06]], calor = (k) => (k > .8 ? '#e8423e' : k > .3 ? '#f0ba46' : '#5cc882');
  function raiox(t, com) {
    let s = fundo + ret(0, 128, 320, 52, PR.painel) + clipe(8, 132, 90, 20, COR.video, 'b-roll') + clipe(100, 132, 84, 20, COR.titulo, 'abertura') + clipe(186, 132, 126, 20, COR.video, 'estabilizado');
    if (!com) return s + txt('Trava aqui...', 160, 66, 16, '#fff', 600, meio) + txt('mas por causa de quê?', 160, 88, 12, tx, 400, meio) + agulha(n(60 + Math.floor(t * 3) / 3 * 60), 126, 176);
    const u = lim((t - .5) / 1.7), pronto = t > 2.3;
    s += ret(40, 8, 240, 112, '#1e1e20', 6, 'stroke="#46464c"') + txt('Raio-X do peso', 52, 26, 11.5, '#fff', 700);
    if (!pronto) return s + txt('Cronometrando os quadros', 52, 54, 11, tx) + ret(52, 64, 216, 6, '#34343a', 3) + ret(52, 64, n(Math.max(6, 216 * u)), 6, VERM, 3) + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (u * 8 > i ? bola(24 + i * 39, 166, 3, ROSA) : bola(24 + i * 39, 166, 3, '#444'))).join('');
    const foi = t > 4.2;
    PESADOS.forEach(([v, nome, ms, k], i) => { const y = 34 + i * 27, p = vai(t, 2.35 + i * .15, 2.75 + i * .15); s += g((i === 0 && t > 3.7 ? ret(41, y, 238, 27, '#2c2c30') : '') + txt(v, 52, y + 14, 10.5, tx) + txt(nome, 74, y + 14, 11, '#fff', 600) + txt(`~${ms} ms`, 268, y + 14, 11, '#fff', 600, fim) + ret(52, y + 19, 216, 4, '#34343a', 2) + ret(52, y + 19, n(Math.max(4, 216 * k * p)), 4, calor(k), 2), p); });
    return s + (foi ? ret(186, 132, 126, 20, 'none', 3, 'stroke="#fff" stroke-width="2"') : '') + agulha(foi ? 250 : 60, 126, 176) + (t > 3 ? mouse(...passeio(t, [[3, 300, 170], [3.9, 150, 52]]), t, [4.2]) : '');
  }
  MODS['premiere-raio-x'] = { f: raiox, dura: [2.4, 5.6], lados: ['Sem', 'Com'], sem: 'A sequência trava, e não se sabe por quê', com: 'Uma lista dos clipes e efeitos que mais pesam',
    passos: ['Pare o vídeo e clique com o botão direito em qualquer clipe', 'Raio-X do peso: ele cronometra alguns quadros da sequência. Leva uns segundos, e nada do projeto muda', 'Clique num clipe da lista para ir até ele', 'O tempo de cada quadro é medido. Quanto é de cada clipe é uma estimativa'] };
  CENAS['premiere-raio-x/pontos'] = duas((t, com) => { const q = com ? 16 : 5, u = lim((t - .4) / (com ? 2.8 : 1)) * q; let s = fundo + clipe(8, 60, 150, 34, COR.video, 'neon') + clipe(160, 60, 30, 34, COR.titulo) + clipe(192, 60, 120, 34, COR.imagem, 'coroa'); for (let i = 0; i < q; i++) s += bola(n(8 + 304 * (i + .5) / q), 112, 4, u > i ? ROSA : '#444'); return s + nota(u >= q ? (com ? 'Demorou mais, e não escapou nenhum' : 'Rápido, mas o do meio escapou') : 'Medindo', 1, 150); }, 2.6, 4.2, ['Poucos', 'Muitos']);

  // Menus: o de sempre, comprido, e os três jeitos de arrumar.
  const ASSUNTO = { e: '#ff8a80', c: '#90b8ff', t: '#ffca66', i: '#7ed9a0', m: '#c9a4ff', p: '#ff7070', o: '#b0b0b6' };
  const LONGO = ['Cut', 'Copy', '*Paste Attributes...', 'Remove Attributes...', 'Clear', '-', 'Edit Original', '*License...', '*Replace With Clip', 'Render and Replace...', '*Restore Unrendered', '-', 'Enable', '*Unlink', '*Group', 'Nest...', '-', 'Speed/Duration...', 'Rename...'];
  const CURTO = [['e', 'Cut'], ['e', 'Copy'], ['e', 'Clear'], 0, ['c', 'Nest...'], ['c', 'Rename...'], 0, ['t', 'Speed/Duration...'], ['p', 'PrimeMod', 1], ['o', 'Mais', 1]];
  // o: { alto, raio, icones: 'cor' | 'cinza' | 'nao', fundo, sobre, em: a linha sob o mouse }
  const novoMenu = (x, y, w, l, o = {}) => {
    const h = o.alto || 15, claro = o.claro, tinta = claro ? '#18181b' : '#ececee', alt = l.reduce((a, i) => a + (i ? h : 6), 0) + 8; let s = ret(x, y, w, alt, o.fundo || '#1f1f1f', o.raio === undefined ? 6 : o.raio, 'stroke="#555" stroke-width=".8"'), a = y + 4;
    l.forEach((i, k) => { if (!i) { s += ret(x + 8, a + 2.5, w - 16, 1, claro ? '#d4d4d8' : '#3c3c3c'); a += 6; return; } const [q, nome, pasta] = i, em = o.em === k, cor = o.icones === 'cinza' ? '#a0a0a6' : ASSUNTO[q], tx0 = x + (o.icones === 'nao' ? 12 : 24), m = a + h / 2;
      if (q === '#') { s += txt(nome, x + 9, m + 3.5, 9.5, ASSUNTO[pasta], 700); a += h; return; }
      s += (em ? ret(x + 4, a, w - 8, h, o.sobre || '#3a3a3a', 4) : '') + (o.icones === 'nao' ? '' : ret(x + 10, m - 3.5, 7, 7, 'none', 2, `stroke="${cor}" stroke-width="1.500"`)) + txt(nome, tx0, m + 3.5, 10, em && o.sobre ? '#fff' : tinta) + (pasta ? linha(`M${x + w - 13} ${n(m - 3)}l3 3-3 3`, '#8a8a90', 1.3) : ''); a += h; });
    return s;
  };
  const GRUPAO = [['e', 'Cut'], ['e', 'Copy'], ['e', 'Clear'], 0, ['c', 'Clipe', 1], ['t', 'Tempo', 1], ['i', 'Imagem', 1], ['m', 'Mídia', 1], ['p', 'PrimeMod', 1]];
  const colunas = (x, y) => ret(x, y, 268, 118, '#1f1f1f', 6, 'stroke="#555" stroke-width=".8"') + [[['#', 'Editar', 'e'], ['e', 'Cut'], ['e', 'Copy'], ['#', 'Clipe', 'c'], ['c', 'Nest...'], ['c', 'Rename...']], [['#', 'Tempo', 't'], ['t', 'Speed...'], ['t', 'Frame Hold'], ['#', 'Imagem', 'i'], ['i', 'Fit to frame'], ['i', 'Fill frame']], [['#', 'Mídia', 'm'], ['m', 'Edit Original'], ['m', 'Reveal'], ['#', 'PrimeMod', 'p'], ['p', 'Colorir'], ['p', 'Alinhar']]].map((c, i) => novoMenu(x + 1 + i * 89, y + 1, 88, c, { alto: 18 }).replace('stroke="#555"', 'stroke="none"')).join('');
  const menuLongo = (x, y, op = 1) => { let s = ret(x, y, 150, 172, '#2b2b2b', 3, 'stroke="#555" stroke-width=".8"'), a = y + 4; for (const i of LONGO) { if (i === '-') { s += ret(x + 6, a + 1.5, 138, .8, '#4a4a4a'); a += 4; } else { s += txt(i.replace('*', ''), x + 14, a + 7.6, 7.6, i[0] === '*' ? '#777' : '#e4e4e4'); a += 9.9; } } return g(s, op); };
  function menus(t, com) {
    const base = fundo + clipe(10, 120, 120, 34, COR.video, 'neon.mp4', 'stroke="#fff" stroke-width="2"');
    if (!com) return base + menuLongo(140, 4, vai(t, .5, .7)) + mouse(...passeio(t, [[0, 60, 170], [.45, 80, 138], [.8, 80, 138], [2, 190, 150]]), t, [.5]) + (t > 1.6 ? txt('Cadê?', 62, 60, 14, '#fff', 700, meio) : '');
    const q = t < 2.2 ? 0 : t < 3.9 ? 1 : 2, nomes = ['Resumido', 'Em grupos', 'Em colunas'];
    return base + g(q === 0 ? novoMenu(150, 16, 140, CURTO, { em: t > 1.3 ? 4 : -1 }) : q === 1 ? novoMenu(150, 16, 130, GRUPAO, { em: 5 }) + novoMenu(192, 88, 118, [['t', 'Speed/Duration...'], ['t', 'Add Frame Hold'], ['t', 'Scene Detection']], {}) : colunas(34, 26), vai(t, [.3, 2.2, 3.9][q], [.5, 2.4, 4.1][q])) + txt(nomes[q], 62, q === 2 ? 18 : 60, 13, ROSA, 700, meio);
  }
  MODS['premiere-menus'] = { f: menus, dura: [2.4, 5.8], lados: ['Sem', 'Com'], sem: 'Mais de 40 itens iguais, e muitos nem dá para usar', com: 'Com ícones, resumido, em grupos ou em colunas',
    passos: ['Clique com o botão direito num clipe, como sempre', 'Escolha aqui em cima como ele se arruma. Nenhuma opção se perde: o que não está à vista fica em Mais ou no grupo dela', 'Os outros menus de botão direito ganham o visual e os ícones, na ordem de sempre', 'Os menus lá de cima (File, Edit...) ganham o mesmo visual, com tudo no lugar de sempre'] };
  const vista = (t, o, l = CURTO) => { const u = lim((t - .3) / 1.1) * 2.99, em = [0, 1, 2][Math.floor(u)]; return fundo + novoMenu(90, 10, 140, l, { em, ...o }) + mouse(180, n(20 + u * 15), t); };
  CENAS['premiere-menus/organizar'] = duas((t, com) => (com ? menus(t, true) : fundo + menuLongo(85, 4)), 1.6, 5.6, ['Como no Premiere', 'Arrumado']);
  CENAS['premiere-menus/esconder'] = duas((t, com) => (com ? vista(t, { icones: 'nao' }, LONGO.filter((i) => i[0] !== '*').map((i) => (i === '-' ? 0 : ['o', i])).slice(0, 11)) : fundo + menuLongo(85, 4) + mouse(200, n(20 + lim(t / 1.6) * 60), t)), 1.8, 2.4);
  CENAS['premiere-menus/borda'] = duas((t, com) => vista(t, { raio: com ? 9 : 0 }), 1.6, 2.4, ['Reta', 'Arredondada']);
  CENAS['premiere-menus/icones'] = duas((t, com) => vista(t, { icones: com ? 'cor' : 'cinza' }), 1.6, 2.4, ['Discretos', 'Coloridos']);

  function quadro(c, t, com) {
    const s = c.f(Math.max(0, t), !!com);
    if (!c.lados || c.caixa) return s;
    const r = tr(c.lados[+!!com]), w = D.PECAS.largo(r) * 6.6 + 18;
    return s + ret(316 - w, 4, w, 20, com ? VERM : '#f3f3f3', 10) + txt(r, 316 - w / 2, 18, 11.5, com ? '#fff' : '#111', 700, meio);
  }

  // Toca uma cena num <svg>, em volta. parado: espera ver(true) para começar.
  function tocar(svg, c, { avisa = () => {}, parado = false } = {}) {
    let com = false, t = 0, antes = 0, pedido = 0, vivo = false, ultimo = '', quer = true;  // quer: a pessoa não pausou
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, fimDe = () => c.dura[+com] - .02;
    svg.setAttribute('viewBox', c.caixa || '0 0 320 180'); svg.innerHTML = (c.imagens || '') + '<g></g>';
    const tela = svg.lastElementChild, pinta = () => { const q = quadro(c, t, com); if (q !== ultimo) tela.innerHTML = ultimo = q; avisa({ com, vivo, p: Math.min(1, t / c.dura[+com]) }); };
    const para = () => { vivo = false; cancelAnimationFrame(pedido); };
    function passa(agora) {
      if (!vivo || !svg.isConnected) return para();
      pedido = requestAnimationFrame(passa);
      if (agora - antes < 30) return;  // 30 por segundo bastam
      t += Math.min(.1, (agora - antes) / 1000); antes = agora;
      if (t >= c.dura[+com]) { if (c.dura.length > 1 && !com) { com = true; t = 0; } else { com = false; t = 0; } }
      pinta();
    }
    const vai1 = () => { para(); vivo = true; antes = performance.now(); pedido = requestAnimationFrame(passa); pinta(); };
    const capa = () => { com = c.dura.length > 1; t = fimDe(); pinta(); };
    const X = {
      doZero() { com = false; t = 0; vai1(); },
      lado(v) { quer = true; com = v; t = 0; vai1(); },
      alterna() { quer = !vivo; if (vivo) X.para(); else if (t >= fimDe()) X.doZero(); else vai1(); },
      ver(sim) { if (!sim) { if (vivo) X.para(); } else if (quer && !vivo) { if (t >= fimDe()) X.doZero(); else vai1(); } },
      para() { para(); pinta(); },
    };
    if (quieto) { quer = false; capa(); } else if (parado) pinta(); else X.doZero();
    return X;
  }

  // A parte do cartão de um mod: a cena e, embaixo ou ao lado, a legenda, os dois lados e como usar.
  function palco(c, nome) {
    const { el } = raiz.Base, s = el('div', 'explica'), p = el('div', 'palco'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), b = el('button', 'tocar'), anda = el('i'), fala = el('div', 'fala'), dito = el('div', 'dito'), l = el('div', 'lados'), leg = el('p', 'legenda'), como = el('details'), ol = el('ol');
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', tr('O que muda com ' + nome));
    const bs = c.lados.map((x) => { const k = el('button', '', x); l.append(k); return k; });
    ol.append(...c.passos.map((x) => el('li', '', x))); como.append(el('summary', '', 'Como usar'), ol); 
    // Fora da cena, para não cobrir nada dela.
    b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path/></svg>'; const desenho = b.querySelector('path'), junto = el('div', 'controles'); junto.append(b, l);
    p.append(svg, anda); dito.append(leg, junto); fala.append(dito); s.append(p, fala, como);
    const X = tocar(svg, { ...c, lados: c.caixa ? c.lados : null }, { parado: true, avisa({ com, vivo, p: q }) {
      desenho.setAttribute('d', vivo ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M5 3l8 5-8 5z'); b.setAttribute('aria-label', tr(vivo ? 'Pausar' : 'Continuar')); anda.style.transform = `scaleX(${q})`;
      bs.forEach((k, i) => k.setAttribute('aria-pressed', String(+com === i)));
      leg.textContent = tr(com ? c.com : c.sem);
    } });
    b.onclick = () => X.alterna(); svg.onclick = () => s.classList.toggle('grande'); // pequena no canto; o clique amplia e reduz
    bs.forEach((k, i) => { k.onclick = () => X.lado(!!i); });
    // Clicar na timeline tira o foco daqui, e a cena espera: enquanto se edita, ela não gasta nada.
    let aVista = false, usando = true;
    const decide = () => X.ver(aVista && usando && !document.hidden), olha = new IntersectionObserver((v) => { aVista = v[v.length - 1].isIntersecting; decide(); }, { threshold: .35 });
    const evento = (e) => { if (!s.isConnected) { olha.disconnect(); for (const n of ['focus', 'blur']) removeEventListener(n, evento); document.removeEventListener('visibilitychange', evento); return; } if (e.type !== 'visibilitychange') usando = e.type === 'focus'; decide(); };
    olha.observe(p); for (const n of ['focus', 'blur']) addEventListener(n, evento); document.addEventListener('visibilitychange', evento); s.onmouseenter = () => { usando = true; decide(); };
    return s;
  }

  const api = { CENAS, MODS, quadro, tocar, palco };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Explica = api;
})(typeof window !== 'undefined' ? window : globalThis);
