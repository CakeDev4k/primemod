// As contas das expressões, sem Premiere. O tempo é em segundos desde o começo do clipe; valores são sempre listas.
'use strict';
(function (raiz) {
  const mistura = (a, b, p) => a.map((x, i) => x + (b[i] - x) * p);

  // O que a expressão enxerga: os mesmos nomes do After. Roda num mundo à parte, e recebe só __d (os dados, em texto).
  const MUNDO = `
var __d = JSON.parse(__dados), __l = __d.base, __n = __d.dims, time = 0, value, __sorte = 0, __semente = 0, __fixa = false;
var width = __d.W, height = __d.H, inPoint = 0, outPoint = __d.dura, startTime = 0, numKeys = __d.chaves.length;
var thisComp = { width: width, height: height, frameDuration: __d.quadro, duration: __d.dura, displayStartTime: 0 }, thisLayer = { inPoint: 0, outPoint: outPoint, startTime: 0, width: width, height: height };
function __lista(v) { return Array.isArray(v) ? v : [v]; }
function __solta(v) { return __n > 1 ? v : v[0]; }
function __em(t) {
  var a = 0, b = __l.length - 1, m, p;
  if (t <= __l[0][0]) return __l[0][1].slice();
  if (t >= __l[b][0]) return __l[b][1].slice();
  while (b - a > 1) { m = (a + b) >> 1; if (__l[m][0] <= t) a = m; else b = m; }
  if (__d.degrau) return __l[t >= __l[b][0] ? b : a][1].slice();
  p = (t - __l[a][0]) / (__l[b][0] - __l[a][0]);
  return __l[a][1].map(function (x, i) { return x + (__l[b][1][i] - x) * p; });
}
// Sempre o mesmo número para a mesma semente: ao refazer, a tremida não muda de desenho.
function __dado(s, i) { var h = Math.imul(s ^ Math.imul(i + 7, 0x9E3779B1), 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; return (h >>> 0) / 2147483648 - 1; }
function __ruido(s, x) {
  var i = Math.floor(x), p = x - i, a = __dado(s, i - 1), b = __dado(s, i), c = __dado(s, i + 1), d = __dado(s, i + 2);
  return Math.max(-1, Math.min(1, b + p * (c - a + p * (2 * a - 5 * b + 4 * c - d + p * (3 * (b - c) + d - a))) / 2));
}
function valueAtTime(t) { return __solta(__em(t)); }
function velocityAtTime(t) { var q = __d.quadro / 2, a = __em(t - q), b = __em(t + q); return __solta(a.map(function (x, i) { return (b[i] - x) / (2 * q); })); }
function speedAtTime(t) { return length(velocityAtTime(t)); }
function key(n) { if (!(n >= 1 && n <= numKeys)) throw new Error("não há keyframe " + n + ": esta propriedade tem " + numKeys); var k = __d.chaves[Math.round(n) - 1]; return { index: Math.round(n), time: k[0], value: __solta(k[1].slice()) }; }
function nearestKey(t) { var m = 1, i; if (!numKeys) throw new Error("esta propriedade não tem keyframes"); for (i = 2; i <= numKeys; i++) if (Math.abs(__d.chaves[i - 1][0] - t) < Math.abs(__d.chaves[m - 1][0] - t)) m = i; return key(m); }
function wiggle(f, q, oitavas, peso, t) {
  if (f === undefined || q === undefined) throw new Error("wiggle precisa de dois números: vezes por segundo e quanto");
  t = t === undefined ? time : t; oitavas = Math.min(8, Math.max(1, Math.round(oitavas || 1))); peso = peso === undefined ? .5 : peso; q = __lista(q);
  return __solta(__em(t).map(function (v, i) { var s = 0, k, a = 1, h = f; for (k = 0; k < oitavas; k++) { s += a * __ruido(__d.semente + i * 977 + k * 131, t * h); a *= peso; h *= 2; } return v + (q[i] === undefined ? q[0] : q[i]) * s; }));
}
function __volta(tipo, n, fora) {
  var c = __d.chaves, u = c.length - 1, a, b, d, x, v;
  if (u < 1) throw new Error("crie dois keyframes antes: a repetição parte deles");
  tipo = tipo === undefined ? "cycle" : String(tipo).toLowerCase(); n = Math.min(u, Math.max(0, Math.round(n || 0)));
  a = fora && n ? c[u - n][0] : c[0][0]; b = !fora && n ? c[n][0] : c[u][0]; d = b - a;
  if (fora ? time <= b : time >= a) return __solta(__em(time));
  if (tipo === "continue") { v = __lista(velocityAtTime(fora ? b - __d.quadro : a + __d.quadro)); x = fora ? b : a; return __solta(__em(x).map(function (y, i) { return y + v[i] * (time - x); })); }
  x = fora ? time - a : b - time;
  if (tipo === "cycle" || tipo === "offset") {
    v = __em(fora ? a + x % d : b - x % d);
    if (tipo === "offset") { var p = __em(a), q = __em(b), k = Math.floor(x / d) * (fora ? 1 : -1); v = v.map(function (y, i) { return y + (q[i] - p[i]) * k; }); }
    return __solta(v);
  }
  if (tipo === "pingpong") { x %= 2 * d; if (x > d) x = 2 * d - x; return __solta(__em(fora ? a + x : b - x)); }
  throw new Error('a repetição pode ser "cycle", "pingpong", "offset" ou "continue"');
}
function loopOut(tipo, n) { return __volta(tipo, n, true); }
function loopIn(tipo, n) { return __volta(tipo, n, false); }
// Não existe no After: passa do último keyframe e assenta. Pelo tamanho do último movimento, porque com ease a velocidade no fim é zero.
function quicar(forca) {
  var c = __d.chaves, u = c.length - 1;
  if (u < 1) throw new Error("crie dois keyframes antes: o quique parte deles");
  if (time <= c[u][0]) return __solta(__em(time));
  var t = time - c[u][0], k = (forca === undefined ? 15 : forca) / 100 * 1.6 * Math.sin(t * Math.PI * 4.4) * Math.exp(-4.5 * t);
  return __solta(c[u][1].map(function (v, i) { return v + (v - c[u - 1][1][i]) * k; }));
}
function clamp(v, a, b) { return Array.isArray(v) ? v.map(function (x) { return clamp(x, a, b); }) : Math.max(Math.min(a, b), Math.min(Math.max(a, b), v)); }
function __mescla(x, y, p) { return Array.isArray(x) ? x.map(function (v, i) { return v + (y[i] - v) * p; }) : x + (y - x) * p; }
function __tres(t, a, b, x, y, f) { if (b === undefined) throw new Error("faltam números: use (t, valor1, valor2) ou (t, tempo1, tempo2, valor1, valor2)"); return x === undefined ? __mescla(a, b, f(clamp(t, 0, 1))) : __mescla(x, y, f(a === b ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a), 0, 1))); }
function linear(t, a, b, x, y) { return __tres(t, a, b, x, y, function (p) { return p; }); }
function ease(t, a, b, x, y) { return __tres(t, a, b, x, y, function (p) { return p * p * (3 - 2 * p); }); }
function easeIn(t, a, b, x, y) { return __tres(t, a, b, x, y, function (p) { return p * p; }); }
function easeOut(t, a, b, x, y) { return __tres(t, a, b, x, y, function (p) { return p * (2 - p); }); }
function __pares(a, b, f) { a = __lista(a); b = __lista(b); var r = [], i; for (i = 0; i < Math.max(a.length, b.length); i++) r.push(f(a[i] || 0, b[i] || 0)); return r.length > 1 ? r : r[0]; }
function add(a, b) { return __pares(a, b, function (x, y) { return x + y; }); }
function sub(a, b) { return __pares(a, b, function (x, y) { return x - y; }); }
function mul(a, k) { return Array.isArray(a) ? a.map(function (x) { return x * k; }) : a * k; }
function div(a, k) { return mul(a, 1 / k); }
function dot(a, b) { return __lista(a).reduce(function (s, x, i) { return s + x * __lista(b)[i]; }, 0); }
function length(a, b) { return Math.sqrt(__lista(b === undefined ? a : sub(a, b)).reduce(function (s, x) { return s + x * x; }, 0)); }
function normalize(a) { return div(a, length(a) || 1); }
function degreesToRadians(x) { return x * Math.PI / 180; }
function radiansToDegrees(x) { return x * 180 / Math.PI; }
function timeToFrames(t) { return Math.round((t === undefined ? time : t) / __d.quadro); }
function framesToTime(f) { return f * __d.quadro; }
function seedRandom(s, fixa) { __semente = Math.round(s); __fixa = !!fixa; __sorte = 0; }
function __acaso() { return (__dado(__semente + __d.semente, (__fixa ? 0 : Math.round(time / __d.quadro) * 64) + __sorte++) + 1) / 2; }
function random(a, b) { if (a === undefined) return __acaso(); if (b === undefined) { b = a; a = Array.isArray(b) ? b.map(function () { return 0; }) : 0; } return Array.isArray(b) ? b.map(function (x, i) { return a[i] + (x - a[i]) * __acaso(); }) : a + (b - a) * __acaso(); }
function gaussRandom(a, b) { var g = 0, i; for (i = 0; i < 6; i++) g += __acaso() / 6; if (a === undefined) return g; if (b === undefined) { b = a; a = 0; } return a + (b - a) * g; }
function noise(x) { return __ruido(77, Array.isArray(x) ? x.reduce(function (s, v, i) { return s + v * (1 + i * 37.7); }, 0) : x); }
function posterizeTime(q) { if (!(q > 0)) throw new Error("posterizeTime precisa das imagens por segundo"); time = Math.floor(time * q + 1e-6) / q; value = __solta(__em(time)); return time; }
function __todos() {
  return JSON.stringify(__d.ts.map(function (t, i) {
    var r, l;
    time = t; value = __solta(__em(t)); __sorte = 0; __semente = 0; __fixa = false;
    r = (0, eval)(__d.texto);
    if (typeof r === "boolean") r = r ? 1 : 0;
    if (r === undefined || r === null) throw new Error("a última linha precisa dar um valor");
    if (typeof r === "string") throw new Error("não dá para somar listas com +. Use add(value, [x, y])");
    l = __lista(r).map(Number);
    if (__n > 1 && l.length < __n) throw new Error("esta propriedade precisa de " + __n + " valores: [" + ["x", "y", "z"].slice(0, __n).join(", ") + "]");
    l = l.slice(0, __n);
    if (!l.every(isFinite)) throw new Error("o resultado não é um número aos " + t.toFixed(2) + " s");
    return l;
  }));
}`;

  // O recado do JavaScript, em português.
  function claro(e) {
    const t = String((e && e.message) || e), p = /^(.+) is not defined/.exec(t);
    if (p) return `"${p[1]}" não existe aqui`;
    if (/timed out/.test(t)) return 'A expressão demora demais. Há uma repetição sem fim?';
    if (e && e.name === 'SyntaxError') return 'Erro de escrita na expressão: ' + t;
    if (/is not a function|Cannot (read|set) prop|undefined|null/.test(t)) return 'A expressão usa algo que não existe no Premiere: ' + t;
    return t[0].toUpperCase() + t.slice(1);
  }
  // d: { texto, ts, base: [[t, v]], chaves: [[t, v]], dims, W, H, quadro, dura, semente, degrau }. vm: o módulo vm do Node.
  function avaliar(vm, d) {
    if (!d.texto.trim()) throw new Error('Escreva uma expressão');
    try {
      const m = vm.createContext(Object.create(null));
      vm.runInContext('var __dados = ' + JSON.stringify(JSON.stringify(d)) + ';' + MUNDO, m, { timeout: 2000 });
      return JSON.parse(vm.runInContext('__todos()', m, { timeout: 2500 }));
    } catch (e) { throw new Error(claro(e)); }
  }

  // l: [[tempo, valor]]. O valor em t, em linha reta entre os vizinhos.
  function entre(l, t) {
    let a = 0, b = l.length - 1;
    if (t <= l[0][0]) return l[0][1];
    if (t >= l[b][0]) return l[b][1];
    while (b - a > 1) { const m = (a + b) >> 1; if (l[m][0] <= t) a = m; else b = m; }
    return mistura(l[a][1], l[b][1], (t - l[a][0]) / (l[b][0] - l[a][0]));
  }
  // Os pontos que bastam para a linha não sair mais que tol do pedido. presos: índices que ficam de qualquer jeito.
  function enxuga(l, tol, presos = []) {
    const fica = new Set([0, l.length - 1, ...presos]), nos = [...fica].sort((a, b) => a - b), pilha = nos.slice(1).map((b, i) => [nos[i], b]);
    while (pilha.length) {
      const [a, b] = pilha.pop();
      let pior = 1, qual = -1;
      for (let i = a + 1; i < b; i++) {
        const m = mistura(l[a][1], l[b][1], (l[i][0] - l[a][0]) / (l[b][0] - l[a][0])), d = Math.max(...m.map((x, k) => Math.abs(x - l[i][1][k]) / tol[k]));
        if (d > pior) { pior = d; qual = i; }
      }
      if (qual > 0) { fica.add(qual); pilha.push([a, qual], [qual, b]); }
    }
    return [...fica].sort((a, b) => a - b).map((i) => l[i]);
  }
  // Liga/desliga: só onde muda.
  const degraus = (l) => l.filter((x, i) => !i || x[1][0] !== l[i - 1][1][0]);

  // Quanto cada valor pode sair do pedido sem ninguém ver. tipo: 'ponto', 'cor', 'liga' ou 'numero'.
  function tolerancia(tipo, l) {
    return l[0].map((_, k) => {
      if (tipo === 'ponto') return .25;
      if (tipo === 'cor') return .002;
      if (tipo === 'liga') return .1;
      let a = Infinity, b = -Infinity;
      for (const v of l) { a = Math.min(a, v[k]); b = Math.max(b, v[k]); }
      return Math.max(1e-5, Math.max(Math.abs(a), Math.abs(b)) * 1e-5, Math.min(.05, (b - a) * .01));
    });
  }

  // Quem é uma expressão guardada: ao refazer, texto, semente e origem continuam os mesmos.
  const marca = (g) => [g.semente, g.origem, g.texto].join('\x1f');
  // Das expressões guardadas, a que está nesta propriedade. O número do clipe muda ao reabrir, cortar ou copiar, mas os
  // keyframes vão junto. chaves: [[ticks, valor]]. conhecida: a marca da que esta propriedade já tinha nesta sessão, ou nada.
  //
  // Sem ela, só vale ter exatamente os mesmos keyframes, sem faltar nem sobrar: toda imagem começa no mesmo tempo e muita
  // animação começa em 0, e aceitar "metade igual" já fez o mod regravar a animação de outro clipe.
  function daqui(guardadas, alvo, chaves, conhecida) {
    const tem = new Map(chaves.map(([t, v]) => [t, v])), vs = chaves.map((c) => c[1]);
    // As antigas guardavam o valor pedido, e o Premiere pode ter parado no limite da propriedade.
    const limite = (v, x, i) => vs.length >= 8 && ((v > x && vs.every((q) => q[i] <= x)) || (v < x && vs.every((q) => q[i] >= x)));
    let melhor = null, mais = 0;
    for (const g of guardadas) {
      if (g.alvo !== alvo || !g.postos.length) continue;
      const minha = conhecida !== undefined && marca(g) === conhecida;
      const n = g.postos.filter(([t, v]) => tem.has(t) && tem.get(t).every((x, i) => Math.abs(x - v[i]) <= 1e-3 * Math.max(1, Math.abs(v[i])) || (!minha && limite(v[i], x, i)))).length;
      const certo = minha ? n >= g.postos.length / 2 || g.meio : n === g.postos.length && chaves.length === n + (g.meus || []).filter((k) => tem.has(k[0]) && !g.postos.some((q) => q[0] === k[0])).length;
      // Empate: a mais nova. Refeita no mesmo lugar, ela tem os mesmos keyframes da velha.
      if (certo && (n || g.meio) && n >= mais) { melhor = g; mais = n; }
    }
    return melhor;
  }
  // Dá para refazer sozinho? Com dois ou três keyframes, ser igual ainda pode ser acaso: aí tem de ser o clipe da ficha.
  const segura = (g, seq, nome) => g.postos.length > 3 || (g.seq === seq && g.nome === nome);

  const parecidos = (a, b, r = 1e-3) => a.every((x, i) => Math.abs(x - b[i]) <= r * Math.max(1, Math.abs(b[i])));
  // A pessoa mexeu nos keyframes com a expressão ligada? Devolve a animação dela já com a mudança, ou null.
  // g.antes: o que era dela; g.base: a curva dela, em poucos pontos; g.postos: o que se gravou. chaves: como está agora.
  // modos: { ticks: [modo, alças] } dos keyframes dela, que se gravam retos: outro tipo, foi ela que mudou.
  function mexida(g, chaves, modos = {}) {
    const era = new Map((g.antes.k || []).map((k) => [k[0], k])), postos = new Map(g.postos), tem = new Map(chaves), num = (l) => l.map(([t, v]) => [Number(t), v]);
    const base = num(g.base && g.base.length ? g.base : g.antes.v ? [[0, g.antes.v]] : g.antes.k), gravado = num(g.postos);
    const novos = chaves.filter(([t]) => !postos.has(t)), sumidos = [...era.values()].filter((k) => !tem.has(k[0])), r = new Map(era);
    let mudou = false;
    // O valor anda o quanto a pessoa andou: no ponto dela, a tela mostra o que ela pôs.
    const anda = (t, v, de) => { const b = era.has(t) ? era.get(t)[1] : entre(base, Number(t)); return v.map((x, i) => b[i] + x - de[i]); };
    for (const k of sumidos) { r.delete(k[0]); mudou = true; }
    for (const [t, v] of novos) {
      const i = sumidos.findIndex((k) => parecidos(v, postos.get(k[0]) || k[1]));
      if (i >= 0) { const k = sumidos.splice(i, 1)[0]; r.set(t, [t, k[1], k[2], k[3]]); } else r.set(t, [t, anda(t, v, entre(gravado, Number(t))), 0, [0, 1 / 6, 0, 1 / 6]]);
      mudou = true;
    }
    for (const [t, v] of chaves) if (postos.has(t) && !parecidos(v, postos.get(t))) { const k = era.get(t); r.set(t, [t, anda(t, v, postos.get(t)), k ? k[2] : 0, k ? k[3] : [0, 1 / 6, 0, 1 / 6]]); mudou = true; }
    for (const [t, [modo, a]] of Object.entries(modos)) if (r.has(t) && tem.has(t) && modo !== 0 && !(g.degrau && modo === 4)) { const k = r.get(t); r.set(t, [t, k[1], modo, a]); mudou = true; }
    if (!mudou) return null;
    return r.size ? { k: [...r.values()].sort((a, b) => Number(a[0]) - Number(b[0])) } : { v: base[0][1], alfa: g.antes.alfa };
  }
  // Repetir e quicar deixam os dela como estão: mudou algum? A saída do último depende do que vem depois, e não conta.
  const outros = (a, b) => a.length !== b.length || a.some((k, i) => k[0] !== b[i][0] || !parecidos(k[1], b[i][1], 1e-6) || k[2] !== b[i][2] || !parecidos(k[3].slice(0, i < a.length - 1 ? 4 : 2), b[i][3], 1e-5));

  const api = { mexida, outros, avaliar, entre, enxuga, degraus, tolerancia, daqui, marca, segura };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.ContasExpressoes = api;
})(typeof window !== 'undefined' ? window : globalThis);
