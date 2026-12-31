// As expressões do Effect Controls (mod.cpp). O Premiere não calcula expressão: aqui se faz a conta e se gravam keyframes.
//
// O que é da pessoa fica guardado em expressoes.json antes de gravar. Mudança por script não entra no Ctrl+Z, então quem
// desfaz é o botão Tirar.
'use strict';
Agente.mod('premiere-expressoes', (A) => {
  const fs = require('fs'), path = require('path'), vm = require('vm'), C = window.ContasExpressoes, chama = A.script('expressoes.jsx', 'thresholdExpressoes');
  const TPS = 254016000000, BLOCO = 200, MAXIMO = 7200;
  const arquivo = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'expressoes.json');
  // As das primeiras versões guardavam só o nome da propriedade.
  const ANTIGOS = { posicao: 'AE.ADBE Motion|0', escala: 'AE.ADBE Motion|1', rotacao: 'AE.ADBE Motion|4', opacidade: 'AE.ADBE Opacity|0' };
  function ler() {
    try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')).map((g) => (ANTIGOS[g.alvo] ? { ...g, alvo: ANTIGOS[g.alvo], texto: g.texto.replace('quique(', 'quicar(') } : g)); }
    catch (e) { if (e.code === 'ENOENT') return []; throw new Error('Não consegui ler a lista de expressões'); }
  }
  // As mais velhas vão para outro arquivo, uma por linha, que só cresce: nelas está o que era da pessoa, e sem isso o Tirar
  // de um projeto antigo não teria o que devolver. O de uso diário continua pequeno, porque é relido a toda hora.
  const guardadas = path.join(path.dirname(arquivo), 'expressoes-antigas.txt');
  let antigas = [], lidas = -1;
  function velhas() {
    let n = 0;
    try { n = fs.statSync(guardadas).size; } catch (e) { if (e.code !== 'ENOENT') throw new Error('Não consegui ler a lista de expressões'); }
    // Uma linha pela metade, de uma queda no meio da escrita, não pode levar as outras junto.
    if (n !== lidas) { antigas = n ? fs.readFileSync(guardadas, 'utf8').split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch (e) { return []; } }) : []; lidas = n; }
    return antigas;
  }
  const todas = () => [...velhas(), ...ler()];
  function gravar(l) {
    const saem = l.slice(0, -400);
    if (saem.length) fs.appendFileSync(guardadas, saem.map((g) => JSON.stringify(g) + '\n').join(''));
    A.escrever('expressoes.json', JSON.stringify(l.slice(-400)));
  }
  // De que expressão é cada propriedade, desde que o Premiere abriu. O número do clipe só vale nesta sessão, então não vai a disco.
  const donas = new Map(), casa = (k) => [k.seq, k.id, k.c, k.alvo].join('|');
  const seg = (t) => Number(t) / TPS, onde = (k) => ({ seq: k.seq, id: k.id, c: k.c, p: k.p, alvo: k.alvo });

  async function valores(k, ts) { const r = []; for (let i = 0; i < ts.length; i += 1000) r.push(...(await chama('valores', { ...onde(k), ts: ts.slice(i, i + 1000) })).l); return r; }
  async function por(k, l) { for (let i = 0; i < l.length; i += BLOCO) await chama('por', { ...onde(k), l: l.slice(i, i + BLOCO), fim: i + BLOCO >= l.length }); }
  const chaves = async (k) => (await chama('chaves', onde(k))).l;
  // Sobra algum pedaço que o Premiere calcula diferente do pedido? Fora do que a propriedade aceita, vale ele ter parado no limite.
  // Tudo no mesmo valor não é limite: é que nada foi gravado.
  async function fiel(k, tudo, tol) {
    const v = k.tipo === 'cor' ? null : await valores(k, tudo.map((x) => x[0]));
    if (!v) { const l = (await chaves(k)).map(([t, x]) => [Number(t), x]); return tudo.every(([t, x]) => C.entre(l, Number(t)).every((n, i) => Math.abs(n - x[i]) <= tol[i] * 4)); }
    const lim = tol.map((_, i) => v.reduce(([a, b], x) => [Math.min(a, x[i]), Math.max(b, x[i])], [Infinity, -Infinity]));
    return v.every((x, j) => x.every((n, i) => { const q = tudo[j][1][i]; return Math.abs(n - q) <= tol[i] * 4 || (lim[i][1] > lim[i][0] && ((n === lim[i][1] && q > n) || (n === lim[i][0] && q < n))); }));
  }

  // Lê e faz a conta, sem mudar nada. e: { texto, semente, origem (ticks em que o tempo da expressão começa) }.
  async function calcular(k, e) {
    const passo = Number(k.quadro), inp = Number(k.inp), n = Math.round((Number(k.fim) - Number(k.ini)) / passo), fator = k.tipo === 'ponto' ? [k.W, k.H] : null;
    if (n > MAXIMO) throw new Error('O clipe é longo demais para uma expressão. Corte em partes menores');
    const dentro = (v) => (fator ? v.map((x, i) => x * fator[i]) : v), fora = (v) => (fator ? v.map((x, i) => x / fator[i]) : v);
    const cs = await chaves(k), ks = cs.map((x) => Number(x[0])), t0 = Number(e.origem), rel = (t) => (t - t0) / TPS;
    const ts = [...new Set([...Array.from({ length: n }, (_, i) => inp + i * passo), ...ks])].sort((a, b) => a - b);
    const base = k.tipo === 'cor' && cs.length ? ts.map((t) => C.entre(cs.map(([a, v]) => [Number(a), v]), t)) : cs.length ? await valores(k, ts.map(String)) : ts.map(() => k.valor);
    const b = base.map(dentro), r = C.avaliar(vm, { texto: e.texto, ts: ts.map(rel), base: ts.map((t, i) => [rel(t), b[i]]), chaves: cs.map(([t, v]) => [rel(Number(t)), dentro(v)]), dims: b[0].length, W: k.W, H: k.H, quadro: passo / TPS, dura: rel(inp + n * passo), semente: e.semente, degrau: k.tipo === 'liga' });
    const conta = k.tipo === 'cor' ? r.map((v) => v.map((x) => Math.max(0, Math.min(1, x)))) : k.tipo === 'liga' ? r.map((v) => [v[0] >= .5 ? 1 : 0]) : r;
    const tol = C.tolerancia(k.tipo, conta), igual = (i) => conta[i].every((x, j) => Math.abs(x - b[i][j]) <= tol[j]);
    // Só muda depois do último keyframe (repetir, quicar): os da pessoa ficam como estão.
    const ultima = ks.length ? ks[ks.length - 1] : -Infinity, depois = ks.length > 1 && ts.every((t, i) => t > ultima || igual(i));
    const usa = ts.map((t, i) => [t, conta[i], i]).filter(([t]) => !depois || t > ultima);
    if (!usa.length) throw new Error('Os keyframes vão até o fim do clipe: não sobra espaço para a expressão');
    const era = (await chama('guardar', onde(k))).antes, antes = depois ? null : era, meus = new Set(ks);
    // A curva da pessoa em poucos pontos: se ela mexer num keyframe, é daqui que se parte.
    const curva = antes && cs.length ? C.enxuga(ts.map((t, i) => [seg(t), b[i], String(t)]), tol).map(([, v, t]) => [t, fora(v)]) : undefined;
    const linha = usa.map(([t, v]) => [seg(t), v, String(t)]);
    const curto = k.tipo === 'liga' ? C.degraus(linha) : C.enxuga(linha, tol, usa.map(([t], i) => (meus.has(t) ? i : -1)).filter((i) => i >= 0));
    // No liga/desliga, os da pessoa que não mudam nada também entram: senão continuariam com o valor velho.
    const poucos = k.tipo === 'liga' ? linha.filter((x) => curto.includes(x) || meus.has(Number(x[2]))) : curto;
    const pronto = (l) => l.map(([, v, t]) => [t, fora(v)]);
    return { antes, base: curva, meus: depois ? era.k : undefined, tudo: pronto(linha), poucos: pronto(poucos), tol: fora(tol) };
  }
  const tirar = (k, g) => chama('tirar', { ...onde(k), ts: g.postos.map((p) => p[0]), antes: g.antes });

  async function escrever(k, e, r, avisa) {
    const g = { alvo: k.alvo, seq: k.seq, nome: k.nome, ...e, inp: k.inp, dura: String(Number(k.fim) - Number(k.ini)), antes: r.antes, base: r.base, meus: r.meus, degrau: k.tipo === 'liga' || undefined, postos: r.poucos };
    // Anotada antes de gravar: se o Premiere fechar no meio, ainda dá para devolver.
    const outras = ler(); gravar([...outras, g]);
    if (avisa) await avisa(r);
    try {
      await por(k, r.poucos);
      if (!(await fiel(k, r.tudo, r.tol))) {
        // Um caminho curvo no monitor entorta o trecho entre dois keyframes: um por quadro não deixa espaço para isso.
        g.postos = r.tudo; gravar([...outras, g]);
        await por(k, r.tudo);
        if (!(await fiel(k, r.tudo, r.tol))) throw new Error('O Premiere não gravou a expressão como pedido. Devolvi o que era');
      }
      // O que ficou de verdade: um valor que parou no limite não pode parecer, depois, uma mudança da pessoa.
      const meus = new Set(g.postos.map((p) => p[0])), ficou = (await chaves(k)).filter(([t]) => meus.has(t));
      if (ficou.length === g.postos.length && ficou.some(([, v], i) => v.some((x, j) => x !== g.postos[i][1][j]))) { g.postos = ficou; gravar([...outras, g]); }
      donas.set(casa(k), C.marca(g));
    } catch (x) {
      const tudo = { ...g, postos: [...r.poucos, ...r.tudo] };
      try { await tirar(k, tudo); gravar(outras); }
      // Trocaram de sequência no meio, e o clipe ficou pela metade. A ficha fica: ele volta ao que era quando for visto de novo.
      catch (y) { gravar([...outras, { ...tudo, meio: true }]); donas.set(casa(k), C.marca(g)); }
      throw x;
    }
  }

  // A expressão que já está nesta propriedade, ou null.
  const atual = async (k) => { const l = todas().filter((g) => g.alvo === k.alvo); return l.length ? C.daqui(l, k.alvo, await chaves(k), donas.get(casa(k))) : null; };
  // O que a expressão muda parte sempre do que era da pessoa: a velha sai antes, e volta se a nova não servir.
  async function trocar(k, texto, velha, avisa) {
    if (!k.normal) throw new Error('Este clipe está com a velocidade mudada. Aninhe o clipe e ponha a expressão no nest');
    if (velha) { await tirar(k, velha); if (velha.antes && velha.antes.v) k = { ...k, valor: velha.antes.v }; }
    try {
      const e = { texto, semente: velha ? velha.semente : Math.floor(Math.random() * 1e9), origem: velha ? velha.origem : k.inp };
      await escrever(k, e, await calcular(k, e), avisa);
    } catch (x) { if (velha) await por(k, velha.postos); throw x; }
  }
  // Quem segue um pai tem um Transform só do Parent, refeito a cada mudança.
  function livre(k) {
    let e = null;
    try { e = A.parenting && A.parenting.estado(); } catch (x) { /* ainda abrindo */ }
    if (k.alvo.startsWith('AE.ADBE Geometry2|') && e && (e.linhas || []).some((l) => l.f === k.id)) throw new Error('Este clipe segue um Parent, que usa o Transform. Solte o Parent antes, ou use o Motion');
  }

  // Quanto tremer, para a sugestão já fazer sentido em cada propriedade.
  function quanto(k) {
    if (k.tipo === 'ponto') return 20;
    if (k.tipo === 'cor') return .2;
    if (k.alvo === ANTIGOS.rotacao) return 4;
    if (k.alvo === ANTIGOS.escala) return 5;
    const v = Math.abs(k.valor[0]) * .2;
    return v ? Number(v.toPrecision(2)) : 10;
  }

  // A pessoa mexeu nos keyframes dela? Devolve a expressão como se tivesse sido posta em cima da mudança, ou null.
  async function mexeu(k, g) {
    const postos = new Set(g.postos.map((p) => p[0])), tem = new Set(k.chaves.map((c) => c[0]));
    if (!g.antes) {
      if (!g.meus) return null;
      const dela = k.chaves.filter(([t]) => !postos.has(t)), m = (await chama('modos', { ...onde(k), ts: dela.map((c) => c[0]) })).l;
      return C.outros(dela.map(([t, v]) => [t, v, ...m[t]]), g.meus) ? g : null;
    }
    const dela = (g.antes.k || []).map((c) => c[0]).filter((t) => tem.has(t));
    const antes = C.mexida(g, k.chaves, dela.length ? (await chama('modos', { ...onde(k), ts: dela })).l : {});
    return antes && { ...g, antes, postos: k.chaves };
  }

  const naTela = (f, l) => l.map((t) => String(Number(t) - Number(f.inp) + Number(f.ini))).join();
  // O sinal sai antes dos keyframes: se chegasse depois, eles apareceriam acesos até lá. O painel olha o arquivo a cada 60 ms.
  async function antecipar(k, efeito, vez, r) {
    const eu = [efeito, vez, k.p].join('\t') + '\t', ts = (r.antes ? r.antes.k : r.meus) || [], cab = ['clipe', k.ini, k.fim].join('\t') + '\n';
    const outras = (dito || '').startsWith(cab) ? dito.slice(cab.length).split('\n').filter((l) => l && !l.startsWith(eu)).map((l) => l + '\n').join('') : '';
    A.escrever('expressoes-sinais-' + A.pid() + '.txt', dito = cab + outras + eu + (r.antes ? 0 : 1) + '\t' + naTela(k, ts.map((c) => c[0])) + '\n');
    await new Promise((f) => setTimeout(f, 130));
  }

  // As linhas do painel com expressão levam o sinal, com os keyframes que são da pessoa: os outros ficam apagados.
  // Esticou o clipe, cortou, ou mexeu num keyframe: a mesma expressão, com a mesma semente, por cima do que mudou.
  const falhou = new Set();
  let dito = null;
  async function sinais(forcar, denovo) {
    const l = todas(), linhas = [];
    let refez = false;
    if (l.length) {
      const r = (await chama('animadas', { alvos: Object.fromEntries(l.map((g) => [g.alvo, 1])) })).l;
      if (r.length) linhas.push(['clipe', r[0].ficha.ini, r[0].ficha.fim].join('\t') + '\n');
      for (const x of r) {
        const k = { ...x.ficha, ...x }, g = C.daqui(l, k.alvo, k.chaves, donas.get(casa(k)));
        if (!g) continue;
        if (g.meio) {
          try { await tirar(k, g); donas.delete(casa(k)); gravar(ler().filter((q) => !q.meio || C.marca(q) !== C.marca(g))); refez = true; } catch (e) { console.log('expressoes: ' + e.message); }
          continue;
        }
        const certa = donas.has(casa(k)) || C.segura(g, x.ficha.seq, x.ficha.nome);
        if (certa) donas.set(casa(k), C.marca(g));
        const f = x.ficha, dura = String(Number(f.fim) - Number(f.ini)), marca = JSON.stringify([f.id, x.alvo, f.inp, dura, x.chaves]), postos = new Set(g.postos.map((p) => p[0]));
        linhas.push([x.efeito, x.vez, x.p, g.antes ? 0 : 1, naTela(f, g.antes ? (g.antes.k || []).map((c) => c[0]) : k.chaves.map((c) => c[0]).filter((t) => !postos.has(t)))].join('\t') + '\n');
        // Uma vez por mudança: se não deu, não fica tentando.
        if (denovo || falhou.has(marca) || !g.inp || !certa) continue;
        try {
          const velha = (await mexeu(k, g)) || (g.inp !== f.inp || g.dura !== dura ? g : null);
          if (!velha) continue;
          falhou.add(marca);
          const p = (await chama('achar', { efeito: x.efeito, vez: x.vez, total: x.total, nome: x.nome, qual: 0, iguais: -1, indice: x.p })).p;
          livre(p); await trocar(p, g.texto, velha); refez = true;
        } catch (e) { console.log('expressoes: ' + e.message); }
      }
    }
    if (refez) return sinais(true, true);
    const t = linhas.join('');
    if (t !== dito || forcar) A.escrever('expressoes-sinais-' + A.pid() + '.txt', dito = t);
  }

  const responde = (tipo, n, texto) => A.escrever('expressoes-' + A.pid() + '.txt', [tipo, n].join(' ') + '\n' + (texto || ''));
  // "acao\tnúmero\tefeito\tvez\ttotal\tpropriedade\tqual\tiguais\tíndice\ttexto". A expressão pode ter linhas e tabulações.
  async function pedir(linha) {
    const p = linha.split('\t');
    if (p[0] === 'ver') return sinais(p[1] === '1').catch((e) => console.log('expressoes: ' + e.message));
    const n = Number(p[1]);
    try {
      const k = (await chama('achar', { efeito: p[2], vez: Number(p[3]), total: Number(p[4]), nome: p[5], qual: Number(p[6]), iguais: Number(p[7]), indice: Number(p[8]) })).p, g = await atual(k);
      if (p[0] === 'abrir') { if (!g) livre(k); return responde('abriu', n, (g ? 1 : 0) + ' ' + quanto(k) + ' ' + k.rotulo + '\n' + (g ? g.texto : '')); }
      if (p[0] === 'tirar') { if (g) await tirar(k, g); donas.delete(casa(k)); }
      else { livre(k); await trocar(k, p.slice(9).join('\t').replace(/\r\n?/g, '\n').trim(), g, (r) => antecipar(k, p[2], p[3], r)); }
      responde('ok', n);
      await sinais(true);
    } catch (e) { responde('erro', n, A.t(e.message)); await sinais(true).catch(() => {}); }
  }
  let fila = Promise.resolve();
  return { expressao: (texto) => (fila = fila.then(() => pedir(texto))) };
});
