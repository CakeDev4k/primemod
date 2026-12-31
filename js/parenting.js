// Os vínculos: ligar, soltar e refazer. Sem tela, para poder ser testado.
//
// O movimento herdado fica num efeito Transform do filho; o Movimento dele não é tocado.
// Os vínculos ficam na própria sequência, junto do projeto:
//   { f, p: números do filho e do pai; m: marca do efeito; p0: pose do pai no quadro do
//     vínculo; b: mudança que o filho já carregava; h: resumo do que foi lido; s: resumo
//     do efeito gravado; q: valores no meio dos trechos, quando ele tem curva; d: entrada menos início do filho; de: { nome, ini, inp, v } do pai;
//     c: { nome, v, ini, fim, inp } do filho, quando ele é camada de ajuste }
//
// Camada de ajuste não ganha efeito: ali o Transform moveria a imagem pronta de tudo que
// está embaixo, cortando os cantos. Ela só repassa o movimento do pai para quem a segue.
//
// Baseado no Parent link da Sinuosa, de Felix (FelyxArk), Apache 2.0. Ver AVISOS.md.
'use strict';
(function (raiz) {
  const V = raiz.Vinculo || require('./vinculo.js');
  // PASSO: keyframes por transação. Acima disso o Premiere demora muito mais que o dobro para o dobro.
  const PEDACO = 100, LIMITE = 5400, PASSO = 4000, MIN = 10000, MAX = 19999;
  const PROP = { pos: 0, esc: 1, rot: 4, anc: 5 };
  const menos = (a, b) => String(BigInt(a) - BigInt(b));

  function resumo(t) {
    let a = 5381, b = 52711;
    for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; }
    return a.toString(36) + b.toString(36);
  }
  // Tamanho do clipe em pixels da sequência com a escala em 100%. Na dúvida, recusa.
  function quadro(c) {
    const m = /^\s*(\d+)\s*x\s*(\d+)\s*\((\d+)[.,](\d+)\)/.exec(c.tam || '');
    if (c.tam === 'seq') return [c.W, c.H];
    if (!m || c.ajuste === null) throw new Error('Não consegui ler o tamanho de "' + c.nome + '"');
    if (Number(m[3] + '.' + m[4]) !== 1) throw new Error('"' + c.nome + '" não tem pixel quadrado');
    const w = +m[1], h = +m[2], f = c.ajuste ? Math.min(c.W / w, c.H / h) : 1;
    return [w * f, h * f];
  }
  const dela = (c) => ({ nome: c.nome, v: c.v, ini: c.ini, fim: c.fim, inp: c.inp }), dono = (p) => ({ nome: p.nome, ini: p.ini, inp: p.inp, v: p.v });
  // Quanto dois clipes aparecem juntos na timeline; e se usam trechos diferentes do mesmo arquivo,
  // que é o que separa um pedaço cortado de uma cópia.
  const juntos = (a, b) => { const i = [a.ini, b.ini].map(BigInt), f = [a.fim, b.fim].map(BigInt), d = (f[0] < f[1] ? f[0] : f[1]) - (i[0] > i[1] ? i[0] : i[1]); return d > 0n ? d : 0n; };
  const saida = (c) => BigInt(c.inp) + BigInt(c.fim) - BigInt(c.ini), outroTrecho = (a, b) => saida(a) <= BigInt(b.inp) || saida(b) <= BigInt(a.inp);
  const perto = (a, b) => {
    const x = a.flat(3), y = b.flat(3);
    return x.length === y.length && x.every((v, i) => Math.abs(v - y[i]) <= 2e-4 * Math.max(1, Math.abs(v)));
  };

  // o = { host(nome, dados), pede(cmd, dados), espera(ms) }
  function criar({ host, pede, espera }) {
    let seq = '', texto = '', L = [], clipes = new Map(), valores = new Map(), vistos = new Map();
    // velhos: a última leitura inteira de cada filho. alca: tipos e alças já lidos, null sem o motor.
    // curvas: vira falso se o motor não completar uma gravação. evita: propriedade que não aceitou curva.
    // lugares: onde cada filho e cada pai estava na última leitura.
    // conhecidos: números já vistos na timeline desde que ela abriu. maes: a última leitura de cada pai.
    let lugares = new Map(), velhos = new Map(), alca = new Map(), curvas = true, evita = new Set(), conhecidos = new Set(), maes = new Map();
    const esquecer = () => { clipes = new Map(); valores = new Map(); alca = new Map(); };
    const ondeEsta = (c) => (c ? [c.v, c.ini, c.fim, c.inp].join() : '');
    const doFilho = (f) => L.find((e) => e.f === f);

    async function clipe(id, filho) {
      const k = id + (filho ? '+' : '');
      if (!clipes.has(k)) { const c = (await host('parClipe', { seq, id, filho: !!filho })).clipe; clipes.set(k, c); lugares.set(id, ondeEsta(c)); if (filho) velhos.set(id, c); if (c) { conhecidos.add(id); maes.set(id, c); } }
      return clipes.get(k);
    }

    // A timeline fechou: ao abrir de novo, os clipes podem ter outros números.
    function fechou() { conhecidos = new Set(); maes = new Map(); }
    const carregar = async (s) => aceitar(s, (await pede('ler', { seq: s })).dados);
    // Depois de um Ctrl+Z: clipe apagado sai de L sem gravar nada, então o texto guardado é o mesmo quando ele volta.
    async function recarregar(s) {
      if (await carregar(s) || !texto) return;
      for (const e of JSON.parse(texto).l) if (!doFilho(e.f) && await clipe(e.f, true)) L = L.concat(e);
    }
    // Devolve true se os vínculos guardados não eram os que eu tinha.
    function aceitar(s, dados) {
      if (s === seq && dados === texto) return false;
      let j = null;
      if (dados) {
        try { j = JSON.parse(dados); } catch (e) { /* cai no erro de baixo */ }
        if (!j || j.v !== 1 || !Array.isArray(j.l)) throw new Error('Os vínculos desta sequência são de outra versão');
      }
      if (s !== seq) { lugares = new Map(); velhos = new Map(); evita = new Set(); fechou(); }
      seq = s; texto = dados; L = j ? j.l : [];
      return true;
    }

    // ---------------------------------------------------------------- leitura

    function serve(c, falta) {
      if (!c) throw new Error(falta);
      if (!c.mov) throw new Error('"' + c.nome + '" não tem Movimento');
      if (!c.normal) throw new Error('"' + c.nome + '" está com a velocidade alterada');
      if (!c.uni) throw new Error('"' + c.nome + '" usa escala separada para largura e altura. Ligue a escala uniforme');
      if (c.pixel && !/^1(\.0+)?(:1)?$/.test(c.pixel.replace(/\s/g, ''))) throw new Error('A sequência não tem pixel quadrado');
      return c;
    }
    const pai = async (e) => serve(await clipe(e.p), 'O pai não está mais nesta sequência');

    // Uma propriedade em n quadros, a partir de t0 da sequência. Fora dos keyframes o valor não muda.
    async function serie(c, nome, t0, n) {
      const p = c.mov[nome];
      if (!p.k) return Array(n).fill(p.v);
      const passo = BigInt(c.quadro), em = (i) => t0 + BigInt(i) * passo - BigInt(c.ini) + BigInt(c.inp);
      const a = BigInt(p.k[0][0]), z = p.k[p.k.length - 1], b = BigInt(z[0]), r = [];
      // O mesmo pai serve a vários filhos: cada quadro dele é lido uma vez só.
      const k = c.id + ':' + nome;
      if (!valores.has(k)) valores.set(k, new Map());
      const g = valores.get(k);
      // Trecho reto ou parado não precisa ser lido: os dois valores do meio já provam que é reta.
      const T = p.k.map((x) => Number(BigInt(x[0]) - a)), nums = (v) => [].concat(v);
      const reto = p.k.slice(1).map((x, j) => [0.27, 0.64].every((u, q) => nums(p.m[j * 2 + q]).every((v, c) => { const y = nums(p.k[j][1])[c], w = nums(x[1])[c]; return Math.abs(v - y - (w - y) * u) <= 1e-6 * Math.max(1, Math.abs(y), Math.abs(w)); })));
      let j = 0;
      for (let i = 0; i < n;) {
        const t = em(i);
        if (t <= a) { r.push(p.k[0][1]); i++; continue; }
        if (t >= b) { r.push(z[1]); i++; continue; }
        const d = Number(t - a);
        while (d >= T[j + 1]) j++;
        if (reto[j]) {
          const u = (d - T[j]) / (T[j + 1] - T[j]), y = p.k[j][1], w = p.k[j + 1][1];
          r.push(Array.isArray(y) ? y.map((x, c) => x + (w[c] - x) * u) : y + (w - y) * u); i++;
          continue;
        }
        if (!g.has(t)) {
          const ate = BigInt(p.k[j + 1][0]);
          let q = 1;
          while (q < PEDACO && i + q < n && em(i + q) < ate && !g.has(em(i + q))) q++;
          const { v } = await host('parValores', { seq, id: c.id, prop: PROP[nome], de: String(t), quadro: c.quadro, n: q });
          if (v.length !== q) throw new Error('Não consegui ler o movimento de "' + c.nome + '"');
          v.forEach((x, j) => g.set(em(i + j), x));
          await espera(0); // em pedaços, para não prender o Premiere
        }
        r.push(g.get(t)); i++;
      }
      return r;
    }
    async function poses(c, t0, n, tam) {
      const P = await serie(c, 'pos', t0, n), E = await serie(c, 'esc', t0, n), R = await serie(c, 'rot', t0, n), A = tam && await serie(c, 'anc', t0, n);
      return P.map((p, i) => Object.assign({ x: p[0] * c.W, y: p[1] * c.H, e: E[i] / 100, r: R[i] }, tam && { ax: A[i][0] * tam[0], ay: A[i][1] * tam[1] }));
    }
    // Do pai para cima: [vínculo, clipe pai].
    async function cadeia(e) {
      const r = [];
      for (let q = e; q; q = doFilho(q.p)) { if (r.length > 50) throw new Error('Os vínculos fecham um círculo'); r.push([q, await pai(q)]); }
      return r;
    }
    async function mundo(C, i, t0, n) {
      const p = await poses(C[i][1], t0, n);
      if (!C[i + 1]) return p;
      const d = await mudancas(C, i + 1, t0, n);
      return p.map((q, k) => V.noMundo(q, d[k]));
    }
    const mudancas = async (C, i, t0, n) => (await mundo(C, i, t0, n)).map((p) => V.junta(V.mudanca(p, C[i][0].p0), C[i][0].b));

    // Tempos contados a partir do filho: mover tudo junto não muda nada. Arredondado,
    // porque salvar e reabrir pode mudar a última casa de um número.
    const impressao = (f, C) => resumo(JSON.stringify([menos(f.fim, f.ini), f.inp, f.quadro, f.W, f.H, f.tam, f.ajuste, f.mov,
      C.map(([e, c]) => [e.p0, e.b || 0, menos(c.ini, f.ini), c.inp, c.mov])], (k, v) => (typeof v === 'number' ? +v.toPrecision(6) : v)));

    // As curvas de onde o movimento do filho veio, em quadros contados de i0. null: não dá para usar curva.
    async function curvasDe(cs, q0, i0, n, seg) {
      const nos = new Set([0, n - 1]), fontes = [];
      for (const c of cs) {
        if (!Object.values(c.mov).some((p) => p.k)) continue;
        if (!alca.has(c.id)) alca.set(c.id, (await host('parAlcas', { seq, id: c.id })).r);
        const r = alca.get(c.id);
        if (!r) return null;
        for (const [nome, p] of Object.entries(c.mov)) if (p.k) {
          const a = r[PROP[nome]];
          if (!a || a.length !== p.k.length) return null;
          const ks = p.k.map(([t, v], i) => ({ t: q0(t, c) - i0, v, modo: a[i][0], a: a[i].slice(1) }));
          for (const k of ks) if (k.t > 0 && k.t < n - 1) { const x = Math.round(k.t); if (Math.abs(k.t - x) > 1e-3) return null; nos.add(x); }
          fontes.push(...V.trechos(ks, seg));
        }
      }
      return { nos: [...nos].sort((a, b) => a - b), fontes };
    }
    // O efeito inteiro de um filho, e a entrada nova dele na lista.
    async function assar(e) {
      const f = serve(await clipe(e.f, true), 'O clipe sumiu'), C = await cadeia(e), tam = quadro(f), passo = BigInt(f.quadro), ini = BigInt(f.ini);
      const ultimo = Math.max(0, Number((BigInt(f.fim) - ini) / passo) - 1);
      const q0 = (t, c) => Number(BigInt(t) - BigInt(c.inp) + BigInt(c.ini) - ini) / Number(passo);
      let a = Infinity, b = -Infinity;
      for (const c of [f, ...C.map((x) => x[1])]) for (const p of Object.values(c.mov)) if (p.k) {
        a = Math.min(a, q0(p.k[0][0], c)); b = Math.max(b, q0(p.k[p.k.length - 1][0], c));
      }
      const cabe = (v) => Math.min(ultimo, Math.max(0, v)), i0 = a === Infinity ? 0 : cabe(Math.floor(a)), n = (a === Infinity ? 0 : cabe(Math.ceil(b))) - i0 + 1;
      if (n > LIMITE) throw new Error('O movimento é longo demais: o limite é de ' + LIMITE + ' quadros');
      const t0 = ini + BigInt(i0) * passo, r = V.assar(await mudancas(C, 0, t0, n), await poses(f, t0, n, tam), tam[0], tam[1]);
      // Até 0,02 pixel no quadro do filho, e o equivalente num clipe grande para escala e giro.
      const lista = (l, tol, viz) => (l.length > 1 ? V.enxuga(l, tol, viz).map(([i, v]) => [String(BigInt(f.inp) + BigInt(i0 + i) * passo), v]) : [[null, l[0]]]);
      const pos = lista(r.pos, [0.02 / tam[0], 0.02 / tam[1]], true), esc = lista(r.esc, 0.002), rot = lista(r.rot, 0.001);
      const resume = (ls) => ls.map((l) => (l[0][0] !== null ? [l.length, ...[0, 1, 2, 3, 4].map((i) => l[Math.floor((l.length - 1) * i / 4)][1])] : [0, l[0][1]]));
      const denso = { pos, esc, rot }, fica = Object.assign({}, denso), al = {}, meio = [null, null, null], provas = [], seg = Number(passo) / 254016000000;
      // Curva no lugar de um keyframe por quadro, onde ela dá no mesmo em todos os quadros.
      const fonte = curvas && [pos, esc, rot].some((l) => l.length > 2) ? await curvasDe([f, ...C.map((x) => x[1])], q0, i0, n, seg) : null;
      if (fonte) for (const [k, nome, tol, prop] of [[0, 'pos', [0.05 / tam[0], 0.05 / tam[1]], 1], [1, 'esc', 0.005, 3], [2, 'rot', 0.003, 7]]) {
        const v = r[nome], { nos } = fonte;
        if (denso[nome].length < 3 || nos.length >= denso[nome].length || evita.has(e.f + nome)) continue;
        const ts = V.encaixa(v, nos, fonte.fontes, tol);
        if (!ts) continue;
        const vs = nos.map((i) => v[i]), em = (i) => String(BigInt(f.inp) + BigInt(i0 + i) * passo);
        fica[nome] = nos.map((i, j) => [em(i), vs[j]]);
        al[nome] = V.alcas(ts, vs, nos, seg);
        if (nos.length <= 8) meio[k] = ts.flatMap((t, j) => [0.27, 0.64].map((x) => V.noTrecho(t, vs[j], vs[j + 1], x)));
        // Depois de gravar, o Premiere precisa calcular o mesmo. Com três pontos ou mais ele
        // arredonda o caminho da Posição: aí vale conferir todos os quadros.
        const pula = nome === 'pos' && nos.length > 2 ? 1 : Math.max(1, Math.floor(n / 12)), qs = v.map((_, i) => i).filter((i) => i % pula === 0);
        provas.push({ id: e.f, nome, prop, t: qs.map(em), v: qs.map((i) => v[i]), tol: [].concat(tol).map((x) => x * 2) });
      }
      const s = resume([fica.pos, fica.esc, fica.rot]), curvo = provas.length > 0;
      const p = C[0][1], novo = Object.assign({}, e, { h: impressao(f, C), s, q: curvo ? meio : undefined, d: menos(f.inp, f.ini), de: dono(p) });
      return { e: novo, item: Object.assign({ f: e.f, v: f.v, ini: f.ini, inp: f.inp, m: e.m }, fica, curvo ? { curva: { al, provas, denso, s: resume([pos, esc, rot]) } } : {}) };
    }
    // O vínculo de uma camada de ajuste: a pose do pai na hora de ligar basta.
    const semEfeito = (e, c, p) => ({ f: e.f, p: e.p, m: 0, p0: e.p0, b: e.b, c: dela(c), d: menos(c.inp, c.ini), de: dono(p) });
    // 'ok', 'sem' (o efeito saiu) ou 'mexido' (alguém mudou o efeito: regravar apagaria o trabalho dele).
    // Camada sem efeito não tem o que ser mudado à mão. A que veio de uma versão antiga ainda tem.
    const situacao = (e, c) => (e.c ? (c ? 'ok' : 'sem') : !c || !c.efeito || c.efeito.m !== e.m ? 'sem' : perto(c.efeito.s, e.s) && (!e.q || !c.efeito.q || e.q.every((q, i) => !q || (c.efeito.q[i] && perto(c.efeito.q[i], q)))) ? 'ok' : 'mexido');

    // ---------------------------------------------------------------- gravação

    const historico = async () => (await host('parEstado')).hist;
    // Um passo por vez: o desfazer só acontece depois que o script termina.
    async function voltarAte(u) {
      for (let i = 0, h = await historico(); h > u && i < 400; i++) {
        await host('parDesfazer');
        let novo = h;
        for (let k = 0; k < 40 && novo === h; k++) { novo = await historico(); if (novo === h) await espera(10); }
        if (novo >= h) return;
        h = novo;
      }
    }
    // Gravação enorme vai em partes, cada uma um passo do histórico. Em toda parte os vínculos
    // guardados combinam com os efeitos já gravados: parar no meio não deixa nada torto.
    function partes(itens, lista) {
      const r = [[]], pesa = (i) => ['pos', 'esc', 'rot'].reduce((n, k) => n + (i[k] ? i[k].length : 0), 0);
      let n = 0;
      for (const i of itens) { const p = pesa(i); if (n && n + p > PASSO) { r.push([]); n = 0; } r[r.length - 1].push(i); n += p; }
      const falta = new Set();
      return r.map((l, k) => {
        falta.clear();
        r.slice(k + 1).forEach((x) => x.forEach((i) => falta.add(i.f)));
        const agora = lista.map((e) => (falta.has(e.f) ? L.find((x) => x.f === e.f && x.m === e.m) : e)).filter(Boolean);
        return { itens: l, dados: agora.length ? JSON.stringify({ v: 1, l: agora }) : '' };
      });
    }
    // As alças vão na mesma gravação: o motor completa os keyframes enquanto o Premiere os guarda.
    // Na ordem em que o gravador os adiciona; -n pula os que ficam retos.
    function armar(itens) {
      const r = [];
      let n = 0, pula = 0;
      for (const i of itens) for (const k of ['pos', 'esc', 'rot']) {
        const l = i[k], a = i.curva && i.curva.al[k];
        if (!l || l[0][0] === null) continue;
        if (!a) { pula += l.length; continue; }
        if (pula) r.push('-' + pula);
        pula = 0; n += l.length;
        l.forEach(([t], j) => r.push([t, ...a[j]].join(' ')));
      }
      if (pula) r.push('-' + pula);
      return n ? { t: r.join(' '), n } : null;
    }
    async function mandar(p, antes, nome) {
      const arma = armar(p.itens);
      // Um motor de antes não conhece o pedido: nada foi gravado, e vai sem curva.
      if (arma) try { await host('parArma', { t: arma.t }); } catch (e) { throw Object.assign(new Error(e.message), { reto: 'todos' }); }
      let d = null;
      try { await pede('gravar', { seq, antes, dados: p.dados, itens: p.itens.map((i) => Object.assign({}, i, { curva: undefined })), nome }, 30000 + 300 * p.itens.length); }
      finally { if (arma) d = await host('parDesarma'); }
      if (arma && d.n !== arma.n) throw Object.assign(new Error('O motor de curvas não completou a gravação (' + d.viu.trim() + ')'), { gravou: true, reto: 'todos' });
    }
    // Grava com curva; se o Premiere não fizer igual, desfaz e grava como sempre, um keyframe por quadro.
    async function gravar(itens, lista, nome, velha) {
      try { return await gravarUma(itens, lista, nome, velha); } catch (e) {
        if (!e.reto || !e.voltou) throw e;
        if (e.reto === 'todos') { curvas = false; X.semCurva = e.message; } else for (const x of e.reto) evita.add(x.id + x.nome);
        const reto = new Map();
        const de = itens.map((i) => {
          if (!i.curva || (e.reto !== 'todos' && !e.reto.some((x) => x.id === i.f))) return i;
          const j = Object.assign({}, i, i.curva.denso, { curva: undefined });
          reto.set(i.f, i.curva.s);
          return j;
        });
        return gravarUma(de, lista.map((x) => (reto.has(x.f) ? Object.assign({}, x, { s: reto.get(x.f), q: undefined }) : x)), nome, velha);
      }
    }
    async function gravarUma(itens, lista, nome, velha) {
      const u = await historico(), minha = L;
      if (velha) L = velha;
      const ps = partes(itens, lista), dados = ps[ps.length - 1].dados;
      L = minha;
      let ate;
      try {
        let antes = texto;
        for (const p of ps) { await mandar(p, antes, nome); antes = p.dados; ate = await historico(); }
        // O Movimento de ninguém mudou: só o efeito dos gravados é lido de novo.
        if (itens.every((i) => i.f)) for (const i of itens) clipes.delete(i.f + '+'); else esquecer();
        const guardado = pede('ler', { seq });
        guardado.catch(() => {});
        const provas = itens.flatMap((i) => (i.curva ? i.curva.provas : []));
        if (provas.length) {
          const ruins = (await host('parConfere', { seq, l: provas })).l;
          if (ruins.length) throw Object.assign(new Error('O Premiere desenhou outra curva'), { gravou: true, reto: ruins.map((x) => provas.find((p) => p.id === x.id && p.prop === x.prop)) });
        }
        const nao = (t) => Object.assign(new Error(t), { gravou: true });
        for (const i of itens) if (i.f) { const c = await clipe(i.f, true); if (situacao(lista.find((e) => e.f === i.f), c) !== 'ok') throw nao('O Premiere não guardou o efeito'); }
        // Lista cortada pela metade perderia vínculos sem ninguém ver.
        if ((await guardado).dados !== dados) throw nao('O Premiere não guardou os vínculos');
        texto = dados; L = lista;
        return ate;
      } catch (e) {
        esquecer(); texto = '?';
        // Só volta o que é nosso: um passo a mais no histórico pode ser uma edição da pessoa. Com o número travado não dá para
        // saber se voltou: gravar de novo poria um segundo Transform por cima do primeiro.
        const h = await historico(), gravou = e.gravou || ate !== undefined, nosso = h > u && (ate === undefined || h === ate);
        if (gravou && nosso) await voltarAte(u);
        if (e.reto && (!gravou || nosso) && await historico() === u) { e.voltou = true; texto = '?'; await carregar(seq); L = minha; }
        throw e;
      }
    }

    // varios: quem não serve fica de fora e os outros são ligados. Devolve { n, fora: [[clipe, motivo]] }.
    async function ligar(s, filhos, p, varios) {
      esquecer();
      // A mesma leitura serve aos dois: enquanto o gravador responde, o Premiere conta dos clipes.
      const sel = host('parSelecao');
      sel.catch(() => {});
      await carregar(s);
      if (!varios) for (const f of filhos) if (V.circulo(L, f, p)) throw new Error('Este clipe já é seguido pelo pai escolhido');
      const agulha = BigInt((await sel).agulha), usadas = new Set(L.map((e) => e.m));
      const antes = L, itens = [], fora = [];
      let n = 0, camadas = 0;
      async function um(f) {
          const bruto = await clipe(f, true), velho = doFilho(f);
          if (varios && bruto) {
            const q = await clipe(p);
            if (V.circulo(antes, f, p)) throw new Error('"' + bruto.nome + '" já é seguido pelo pai escolhido');
            if (q && !(BigInt(q.ini) < BigInt(bruto.fim) && BigInt(q.fim) > BigInt(bruto.ini))) throw new Error('"' + bruto.nome + '" não aparece junto com o pai');
            if (velho && velho.p === p && situacao(velho, bruto) === 'ok') return; // já segue: nada a gravar
          }
          const c = serve(bruto, 'O clipe sumiu'), tam = c.camada && !c.efeito ? null : quadro(c), passo = BigInt(c.quadro), ini = BigInt(c.ini);
          if (velho && situacao(velho, c) === 'mexido') throw new Error('O Transform de "' + c.nome + '" foi mudado à mão. Solte antes de ligar de novo');
          let q = (agulha - ini) / passo;
          const fim = (BigInt(c.fim) - ini) / passo - 1n;
          q = q < 0n ? 0n : q > fim ? fim : q;
          const t = ini + q * passo, e = { f, p, m: 0 };
          if (!c.camada) { do e.m = MIN + Math.floor(Math.random() * (MAX - MIN + 1)); while (usadas.has(e.m)); usadas.add(e.m); }
          // Camada trocando de pai: parte da mudança que ela já carregava.
          if (velho && velho.c) e.b = (await mudancas(await cadeia(velho), 0, t, 1))[0];
          // Já tem o nosso efeito (troca de pai, ou cópia de um filho): parte de onde ele está.
          if (c.efeito) {
            const [eu] = await poses(c, t, 1, tam), le = async (prop) => (await host('parValores', { seq, id: f, efeito: true, prop, de: String(t - ini + BigInt(c.inp)), quadro: c.quadro, n: 1 })).v[0];
            const pos = await le(1);
            if (Math.abs(eu.e) < 1e-6) throw new Error('"' + c.nome + '" está com escala 0 neste quadro');
            e.b = V.doEfeito(eu, { x: pos[0], y: pos[1], e: await le(3), r: await le(7) }, tam[0], tam[1]);
          }
          L = L.filter((x) => x.f !== f).concat(e);
          e.p0 = (await mundo(await cadeia(e), 0, t, 1))[0];
          if (!(Math.abs(e.p0.e) > 1e-6)) throw new Error('O pai está com escala 0 neste quadro');
          if (c.camada) {
            const s = semEfeito(e, c, await pai(e));
            L = L.map((x) => (x === e ? s : x)); camadas++;
            if (c.efeito) itens.unshift({ v: c.v, ini: c.ini, inp: c.inp, c: c.efeito.c, tira: true });
            return;
          }
          const a = await assar(e);
          L = L.map((x) => (x === e ? a.e : x));
          itens.push(Object.assign(a.item, c.efeito ? { c: c.efeito.c } : { novo: true }));
      }
      try {
        for (const f of filhos) {
          const de = L;
          try { await um(f); n++; } catch (e) { if (!varios) throw e; L = de; fora.push([f, e.message]); }
        }
        const lista = L;
        L = antes;
        if (varios && !itens.length && !camadas) { if (!n) throw new Error(fora.length ? fora[0][1] : 'Nenhum clipe para ligar'); return { n, fora }; }
        const ate = await gravar(itens, lista, 'Parenting: seguir');
        return varios ? { n, fora, ate } : ate;
      } catch (e) { L = antes; throw e; }
    }

    // O movimento inteiro de p passa para os filhos e o vínculo não fica: serve a quem vai apagar p em seguida (Desfazer nest).
    // p0: a pose de p em que ele não mexeria em nada. Os vínculos guardados na sequência ficam como estão.
    // onde: em que lugar da lista de cada filho está o Transform vazio que recebe o movimento. Quem o põe é quem chama.
    async function herdar(s, filhos, p, p0, nome, onde) {
      esquecer(); await carregar(s);
      const minha = L, u = await historico();
      const montar = async () => {
        const itens = [];
        for (const f of filhos) {
          serve(await clipe(f, true), 'O clipe sumiu');
          const e = { f, p, m: 0, p0 };
          L = minha.filter((x) => x.f !== f).concat(e);
          try { itens.push(Object.assign((await assar(e)).item, { c: onde[f] })); } finally { L = minha; }
        }
        return itens;
      };
      const itens = await montar();
      const uma = async (l) => {
        await mandar({ itens: l, dados: texto }, texto, nome);
        const provas = l.flatMap((i) => (i.curva ? i.curva.provas.map((q) => Object.assign({ c: i.c }, q)) : []));
        if (provas.length && (await host('parConfere', { seq, l: provas })).l.length) throw Object.assign(new Error('O Premiere desenhou outra curva'), { gravou: true, reto: true });
      };
      // Em partes, como em gravar: transação enorme trava o Premiere.
      const reto = (i) => Object.assign({}, i, i.curva && i.curva.denso, { curva: undefined });
      for (const de of [itens, itens.map(reto)]) try {
        for (const q of partes(de, minha)) await uma(q.itens);
        esquecer();
        return itens.length;
      } catch (e) {
        esquecer();
        if (e.gravou || await historico() > u) await voltarAte(u);
        if (!e.reto || de !== itens) throw e;
      }
    }

    // Um clipe ou uma lista deles, num passo só do histórico.
    async function soltar(s, fs) {
      esquecer(); await carregar(s);
      const itens = [], sai = new Set();
      let mexido = false;
      for (const f of [].concat(fs)) {
        const e = doFilho(f), c = await clipe(f, true), st = e ? situacao(e, c) : c && c.efeito ? 'ok' : 'sem';
        if (e) sai.add(e);
        if (st !== 'sem' && c.efeito) itens.push({ v: c.v, ini: c.ini, inp: c.inp, c: c.efeito.c, [st === 'ok' ? 'tira' : 'larga']: true });
        mexido = mexido || st === 'mexido';
      }
      if (!itens.length && !sai.size) return { mexido: false };
      return { ate: await gravar(itens, L.filter((x) => !sai.has(x)), 'Parenting: soltar'), mexido };
    }

    // A camada não tem marca: vale o número dela. Outro número (projeto reaberto) se acha pelo nome,
    // entrada e lugar; pedaço cortado está na mesma faixa, dentro do espaço que ela ocupava.
    function daCamada(e, todos, ids, novos, sabia) {
      // Sumiu agora há pouco: outra que já estava na timeline não é ela.
      const eu = todos.find((x) => x.camada && x.id === e.f), livres = todos.filter((x) => x.camada && x.nome === (eu || e.c).nome && !ids.has(x.id) && (eu || !sabia.has(e.f) || !sabia.has(x.id)));
      if (!eu) {
        // Camadas costumam ter todas o mesmo nome: o pai não pode ser confundido com o filho.
        const iguais = livres.filter((x) => x.inp === e.c.inp && x.id !== e.p && !(x.v === e.de.v && x.ini === e.de.ini)), x = iguais.find((y) => y.ini === e.c.ini && y.v === e.c.v) || (iguais.length === 1 ? iguais[0] : null);
        // O começo foi apagado: sobram pedaços de dentro do que ela era.
        const l = x ? [x] : livres.filter((y) => y.v === e.c.v && y.id !== e.p && BigInt(y.inp) > BigInt(e.c.inp) && saida(y) <= saida(e.c));
        for (const y of l) { ids.add(y.id); if (!x) pedacos.add(y.id); }
        if (l.length) novos.set(e.f, l[0].id);
        return l.map((y) => Object.assign({}, e, { f: y.id }));
      }
      // Nome e lugar em dia: vão para o projeto na próxima gravação, sem pedir uma só para isso.
      const r = [JSON.stringify(dela(eu)) === JSON.stringify(e.c) ? e : Object.assign({}, e, { c: dela(eu) })], ini = BigInt(eu.ini), d = menos(eu.inp, eu.ini), dura = BigInt(e.c.fim) - BigInt(e.c.ini);
      for (const x of livres) if (x.v === eu.v && x.id !== e.p && (menos(x.inp, x.ini) === d ? BigInt(x.ini) > ini && BigInt(x.ini) < ini + dura
        : BigInt(x.inp) > BigInt(e.c.inp) && saida(x) <= saida(e.c) && outroTrecho(x, eu))) { // buraco fechado: ela andou
        ids.add(x.id); pedacos.add(x.id);
        r.push(Object.assign({}, e, { f: x.id }));
      }
      return r;
    }
    let pedacos = new Set(), soltos = 0; // soltos: com o nosso Transform, mas sem pai
    // Acha pedaços cortados e clipes que ganharam outro número ao reabrir o projeto.
    // amplo: a pessoa apertou Atualizar. Vai atrás também do que, sozinho, seria palpite demais.
    async function conferir(amplo) {
      const { filhos, pais } = await host('parMarcados', { seq, camadas: L.filter((e) => e.c).map((e) => e.f), pais: [...new Set(L.flatMap((e) => (e.c ? [e.de.nome, e.c.nome] : [e.de.nome])))] }), novos = new Map(), r = [], ids = new Set(L.map((e) => e.f)), sabia = new Set(conhecidos);
      for (const x of [...pais, ...filhos]) conhecidos.add(x.id);
      for (const e of L) {
        if (e.c) { r.push(...daCamada(e, pais, ids, novos, sabia)); continue; }
        const meus = filhos.filter((x) => x.m === e.m), eu = meus.find((x) => x.id === e.f), d = eu ? menos(eu.inp, eu.ini) : e.d;
        // Cópia em outro ponto da timeline não entra: duplicar pai e filho juntos prenderia a cópia ao pai antigo.
        // Pedaço que já tem o vínculo dele fica com o seu: com o do irmão, seria regravado à toa.
        for (const x of meus) if ((x === eu || !doFilho(x.id)) && (x === eu || menos(x.inp, x.ini) === d) && !r.some((y) => y.f === x.id)) {
          if (!eu && !novos.has(e.f)) novos.set(e.f, x.id);
          r.push(x === eu ? e : Object.assign({}, e, { f: x.id }));
        }
      }
      // Cortou e fechou o buraco: o pedaço andou, mas usa outro trecho do mesmo clipe. A cópia usa o mesmo.
      const lugar = new Map([...pais, ...filhos].map((x) => [x.id, x])), chegou = new Set();
      for (const x of filhos) if (!r.some((y) => y.f === x.id)) {
        const irmaos = r.filter((y) => !y.c && y.m === x.m).map((y) => lugar.get(y.f)), e = L.find((y) => !y.c && y.m === x.m), era = e && velhos.get(e.f);
        // Pai e filho andaram juntos, e o projeto foi reaberto: o único com esta marca é ele. Sem o pai ao lado, fica como está.
        const unico = e && !sabia.has(e.f) && filhos.filter((y) => y.m === x.m).length === 1;
        if (!e || (irmaos.length ? !irmaos.every((y) => outroTrecho(x, y)) : era ? era.inp === x.inp : !amplo && !unico)) continue;
        if (!irmaos.length) novos.set(e.f, x.id);
        r.push(Object.assign({}, e, { f: x.id })); chegou.add(x.id);
      }
      for (const e of r) {
        const eu = lugar.get(e.f), dele = pais.find((x) => x.id === e.p), troca = (x) => { r[r.indexOf(e)] = Object.assign({}, e, { p: x.id }); if (e.c) pedacos.add(e.f); };
        // O pai também pode ter sido cortado: cada filho fica com o pedaço que aparece junto com ele.
        const pedaco = () => pais.filter((x) => x.id !== e.f && x.nome === (dele || e.de).nome && x.v === (dele || e.de).v && (dele ? outroTrecho(x, dele) : BigInt(x.inp) > BigInt(e.de.inp)) && eu && juntos(x, eu) > 0n)
          .sort((a, b) => (juntos(a, eu) < juntos(b, eu) ? 1 : -1))[0];
        // Pedaço de um corte se mexe igual ao resto. Se não, é outro clipe do mesmo arquivo, e o filho mudaria de animação.
        const igual = async (x, era) => !!era && JSON.stringify((await clipe(x.id)).mov) === JSON.stringify(era.mov);
        if (dele) {
          const com = eu ? juntos(dele, eu) : 1n, x = com === 0n || amplo ? pedaco() : null;
          if (x && juntos(x, eu) > com && await igual(x, await clipe(e.p))) troca(x);
          continue;
        }
        // Um pai que também é filho já foi achado pela marca; os outros, pelo nome, entrada e lugar. O lugar conta com o que os dois
        // andaram juntos. O mesmo arquivo repetido na timeline não serve: com o pai apagado, o filho fica sem pai, e a pessoa é avisada.
        const aqui = sabia.has(e.p), anda = eu && e.d !== undefined ? BigInt(eu.ini) - BigInt(eu.inp) + BigInt(e.d) : 0n;
        const iguais = pais.filter((x) => x.nome === e.de.nome && x.inp === e.de.inp && x.id !== e.f && !(e.c && x.v === e.c.v) && !(aqui && sabia.has(x.id))), lugares = iguais.filter((x) => BigInt(x.ini) === BigInt(e.de.ini) + anda);
        const parte = pedaco(), certo = novos.has(e.p) ? novos.get(e.p) : (lugares.find((x) => x.v === e.de.v) || (parte && (!aqui || await igual(parte, maes.get(e.p))) && parte) || (lugares.length === 1 && lugares[0]) || ((aqui || amplo) && iguais.length === 1 ? iguais[0] : {})).id;
        if (certo) troca({ id: certo });
      }
      // Pedaço que não aparece com pai nenhum fica como está.
      const fim = r.filter((e) => { const p = chegou.has(e.f) && lugar.get(e.p); return !chegou.has(e.f) || (p && juntos(p, lugar.get(e.f)) > 0n); });
      soltos = filhos.filter((x) => !fim.some((e) => e.f === x.id)).length;
      return fim;
    }

    // leve: uma edição só muda clipe selecionado ou que saiu do lugar. Os outros filhos valem como
    // na última leitura; a conferência inteira, de tempos em tempos, pega o que escapar.
    // Devolve true se um filho ou pai saiu do lugar: um corte pode apagar uns clipes e dividir
    // outros sem mudar a quantidade deles, e aí é preciso procurar os pedaços.
    let reuso = new Set();
    async function aproveitar() {
      reuso = new Set();
      const ids = [...new Set(L.flatMap((e) => [e.f, e.p]))], { l, sel } = await host('parOnde', { seq, ids });
      const tocados = new Set(sel);
      ids.forEach((id, i) => { const c = velhos.get(id); if (c && !tocados.has(id) && l[i] && l[i] === ondeEsta(c)) { clipes.set(id + '+', c); reuso.add(id); } });
      return ids.some((id, i) => lugares.has(id) && lugares.get(id) !== l[i]);
    }

    // Regrava só o que mudou. { ate } se gravou; { denovo } se alguém mexeu enquanto eu lia.
    // voltando: o histórico subiu para um ponto onde já esteve. Se o que está lá é o que
    // eu tinha visto antes de regravar, é um refazer da pessoa, e gravar agora o apagaria.
    // mudo: o número do histórico travou (o Premiere faz isso quando o projeto é fechado e
    // reaberto em seguida). Aí quem separa edição de Ctrl+Z são os vínculos guardados.
    // ronda: conferência com esse número parado; achar mudança nela prova que ele travou.
    async function refazer(s, varre, voltando, { mudo = false, ronda = null, leve = false, amplo = false } = {}) {
      if (s !== seq) vistos = new Map();
      esquecer(); reuso = new Set();
      if (leve && s === seq && L.length && await aproveitar()) varre = true;
      // Quase sempre os vínculos guardados são os que já tenho: leio junto com os clipes e
      // confiro antes de gravar. Se mudaram (um Ctrl+Z, por exemplo), começo de novo.
      let lendo = null;
      if (!mudo && ronda === null && s === seq && L.length) { lendo = pede('ler', { seq: s }); lendo.catch(() => {}); } else await carregar(s);
      const mudaram = async () => { const l = lendo; lendo = null; return !!l && aceitar(s, (await l).dados); };
      const erros = new Map(), antes = L, e0 = await host('parEstado'), u = JSON.stringify(e0);
      if (!L.length) return { erros, n: 0 };
      pedacos = new Set();
      if (varre) L = await conferir(amplo);
      const itens = [], achado = [];
      let camadas = 0;
      let lista = L.slice();
      try {
        for (const e of L) {
          try {
            const c = await clipe(e.f, true), st = situacao(e, c);
            if (st === 'sem') continue;
            if (st === 'mexido') throw new Error('O Transform foi mudado à mão');
            // Camada de ajuste: nada a regravar. Só guarda o pedaço novo, ou tira o Transform de uma versão antiga.
            if (e.c ? pedacos.has(e.f) : c.camada) {
              const novo = semEfeito(e, await clipe(e.f, true), await pai(e));
              if (c.efeito) itens.unshift({ v: c.v, ini: c.ini, inp: c.inp, c: c.efeito.c, tira: true });
              achado.push('c' + e.f); camadas++;
              lista = lista.map((x) => (x === e ? novo : x));
              continue;
            }
            if (e.c) continue;
            serve(c);
            if (impressao(c, await cadeia(e)) === e.h) continue;
            // Vai regravar: agora o filho precisa estar em dia.
            if (reuso.has(e.f)) { clipes.delete(e.f + '+'); reuso.delete(e.f); }
            const d = await clipe(e.f, true), h = impressao(serve(d, 'O clipe sumiu'), await cadeia(e));
            if (situacao(e, d) !== 'ok') throw new Error('O Transform foi mudado à mão');
            if (h === e.h) continue;
            achado.push(e.f + h);
            const a = await assar(e);
            itens.push(Object.assign(a.item, { c: d.efeito.c }));
            lista = lista.map((x) => (x === e ? a.e : x));
          } catch (x) { erros.set(e.f, x.message); }
        }
      } catch (e) { L = antes; throw e; }
      if (lendo) { const meus = L; L = antes; if (await mudaram()) return refazer(s, varre, voltando, { mudo, ronda, leve: false, amplo }); L = meus; }
      if (!itens.length && !camadas) return { erros, n: 0 };
      if (JSON.stringify(await host('parEstado')) !== u) { L = antes; return { erros, n: 0, denovo: true }; }
      // Os vínculos de antes da regravação mais o que eu tinha lido: isso só se repete num Ctrl+Z.
      const chave = 's' + texto, eu = achado.join();
      if ((voltando && vistos.get(e0.hist) === eu) || ((mudo || ronda !== null) && vistos.get(chave) === eu)) return { erros, n: 0, mudo };
      vistos.set(e0.hist, eu); vistos.set(chave, eu);
      const ate = await gravar(itens, lista, 'Parenting: acompanhar o pai', antes);
      return { erros, n: itens.length || camadas, ate, mudo: ate <= e0.hist };
    }

    // O botão Atualizar: relê tudo e religa os pedaços. novos: quantos ganharam vínculo ou trocaram de pedaço do pai.
    async function atualizar(s) {
      await carregar(s);
      const antes = new Map(L.map((e) => [e.f, e.p]));
      let r;
      for (let i = 0; i < 4; i++) { r = await refazer(s, true, false, { amplo: true }); if (!r.denovo) break; await espera(150); }
      if (r.denovo) throw new Error('A sequência mudou enquanto eu lia. Tente de novo');
      if (!L.length) soltos = (await host('parMarcados', { seq: s, pais: [] })).filhos.length;
      return Object.assign({}, r, { novos: L.filter((e) => antes.get(e.f) !== e.p).length, soltos, total: L.length });
    }

    // O que a tela mostra: só o que ainda está na timeline.
    async function listar() {
      const r = [];
      for (const e of L) {
        const f = await clipe(e.f, true), p = await clipe(e.p), st = situacao(e, f);
        if (st !== 'sem') r.push({ f: e.f, p: e.p, orfao: !p, nome: f.nome, pai: p ? p.nome + ' · V' + (p.v + 1) : e.de.nome, aviso: st === 'mexido' ? 'O Transform foi mudado à mão' : p ? '' : 'O pai não está mais nesta sequência' });
      }
      return r;
    }
    const X = { carregar, recarregar, ligar, herdar, soltar, refazer, atualizar, listar, voltarAte, tem: () => L.length > 0, vinculos: () => L, esquecer, fechou, seq: () => seq, semCurva: '' };
    return X;
  }

  // Decide quando refazer, olhando só o número do histórico.
  // Voltar nunca regrava: apagaria o refazer da pessoa e a prenderia no mesmo passo.
  function relogio() {
    let seq = null, hist = 0, clipes = 0, topo = 0;
    return {
      ve(e) {
        const outra = e.seq !== seq, subiu = e.hist > hist, varre = outra || e.clipes !== clipes, mudou = outra || e.hist !== hist || varre;
        const voltando = !outra && subiu && e.hist <= topo;
        topo = outra ? e.hist : Math.max(topo, e.hist);
        seq = e.seq; hist = e.hist; clipes = e.clipes;
        return { mudou, varre, refaz: outra || subiu, voltando };
      },
      gravou(h) { hist = topo = h; },
      outraVez() { seq = null; },
    };
  }

  const api = { criar, relogio, quadro };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Parenting = api;
})(typeof window !== 'undefined' ? window : globalThis);
