// Conta à DLL (mod.cpp) o tipo de cada faixa da sequência aberta, e guarda o que a pessoa escolheu no ícone.
//
// icones-faixas-<pid>.txt: "<versão> <língua>\nV<um tipo por faixa>\nA<idem>\n", da V1 e da A1 em diante; '.' é sem ícone, e
// maiúscula é escolha da pessoa. Pedido: "<versão> <V ou A><número> <tipo ou ->", com - para voltar ao automático.
'use strict';
Agente.mod('premiere-icones-faixas', (A) => {
  const T = (typeof window !== 'undefined' ? window : globalThis).IconesTipos, chama = A.script('faixas.jsx', 'thresholdIcones');
  const fs = require('fs'), GUARDADO = 'icones-faixas.json', arquivo = require('path').join(process.env.LOCALAPPDATA, 'ThresholdMods', GUARDADO);
  let escolhas = {}, seq = null, resumo = '', lingua = '', faixas = [[], []], versao = 0, livre = 0, rever = 0, dito = '';
  try { escolhas = JSON.parse(fs.readFileSync(arquivo, 'utf8')) || {}; } catch (e) { /* nada escolhido ainda */ }

  function guardar() {
    // As mexidas há mais tempo saem: projeto velho não pode fazer o arquivo crescer para sempre.
    const l = Object.entries(escolhas).filter(([, g]) => g.some((x) => Object.keys(x.tipos).length)).slice(-300);
    escolhas = Object.fromEntries(l);
    A.escrever(GUARDADO, JSON.stringify(escolhas));
  }
  function dizer() {
    const g = escolhas[seq];
    const linha = (k) => faixas[k].map((f, i) => (g && g[k].tipos[i] && f.clipes.length ? g[k].tipos[i].t.toUpperCase() : T.tipo(f, !!k) || '.')).join('');
    const t = `${lingua}\nV${linha(0)}\nA${linha(1)}\n`;
    if (t + seq === dito) return;
    dito = t + seq;
    A.escrever('icones-faixas-' + A.pid() + '.txt', `${++versao} ${t}`);
  }
  async function lerTudo(e) {
    const ini = Date.now(), novas = [[], []];
    let r;
    await chama('comecar');
    do {
      r = await chama('ler');
      for (const [k, n, nome, clipes] of r.partes) { const f = novas[k][n] || (novas[k][n] = { nome, clipes: [] }); f.clipes.push(...clipes); }
      if (r.falta) await A.espera(40);
    } while (r.falta);
    if (r.trocou) return;
    seq = e.seq; resumo = e.resumo; faixas = novas;
    if (escolhas[seq]) {
      const antes = JSON.stringify(escolhas[seq]);
      escolhas[seq] = escolhas[seq].map((g, k) => T.acertar(g, faixas[k]));
      if (JSON.stringify(escolhas[seq]) !== antes) guardar();
    }
    // Projeto grande demora a ler: o descanso cresce junto. A releitura lenta pega o que o resumo não vê, como um clipe trocado por outro.
    const custo = Date.now() - ini;
    livre = Date.now() + 4 * custo; rever = Date.now() + Math.max(20000, 60 * custo);
    dizer();
  }
  async function passo() {
    const e = await chama('estado'), agora = Date.now();
    lingua = /^[a-z]{2}/i.test(e.lingua) ? e.lingua.slice(0, 2).toLowerCase() : 'en';
    if (!e.seq) { if (seq !== '') { seq = ''; faixas = [[], []]; resumo = ''; dizer(); } return; }
    if (e.seq !== seq || (agora >= livre && (e.resumo !== resumo || agora >= rever))) await lerTudo(e);
    else if (e.resumo !== resumo) ja();  // ainda no descanso: a mudança não pode esperar a folga
  }
  function escolher(texto) {
    const m = /^(\d+) ([VA])(\d+) ([a-z]|-)$/.exec(texto.trim());
    // De outra versão: a sequência ou as faixas mudaram com o menu aberto, e o número pode já ser de outra.
    if (!m || Number(m[1]) !== versao || !seq) return;
    const k = m[2] === 'A' ? 1 : 0, n = Number(m[3]) - 1, f = faixas[k][n];
    if (!f) return;
    const g = escolhas[seq] || faixas.map((l) => ({ faixas: l.length, tipos: {} }));
    if (m[4] === '-') delete g[k].tipos[n]; else g[k].tipos[n] = { t: m[4], m: T.marcas(f) };
    delete escolhas[seq]; escolhas[seq] = g;  // a mais nova vai para o fim
    guardar(); dizer();
  }
  // Olhar todas as faixas só quando o projeto muda. A folga é para o que o histórico não conta.
  const ja = A.relogio(700, passo, 5000);
  return {
    'icones-faixas-tipo': escolher,
    // O mod ligou agora: ele ainda não sabe nada.
    'icones-faixas-tudo': () => { seq = null; dito = ''; ja(); },
  };
});
