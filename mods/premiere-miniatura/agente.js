// Responde à DLL (mod.cpp): primeiro onde estão os clipes e a agulha, depois o quadro do ponto em que o mouse parou.
'use strict';
Agente.mod('premiere-miniatura', (A) => {
  const clipes = A.script('clipes.jsx', 'thresholdMiniatura'), quadro = A.script('quadro.jsx', 'thresholdMiniaturaQuadro');
  let seq = null, resumo = '', texto = '', sujo = false, vez = 0, livre = 0, lentos = 0;
  const resumir = (e) => [e.conta, e.fim, e.zero, e.pula, e.hist].join(' ');
  // Gravar um quadro prende o Premiere inteiro. Num projeto pesado isso acontecia a cada parada do mouse: agora o descanso é
  // 10 vezes o que a última levou, e três de mais de 2 s seguidas acabam com as tentativas até o Premiere reabrir.
  function custou(ms) {
    lentos = ms > 2000 ? lentos + 1 : 0;
    if (lentos >= 3) livre = Infinity; else if (ms > 350) livre = Date.now() + 10 * ms;
  }
  return {
    // "número mudou": mudou diz se a pessoa mexeu em algo desde o último pedido.
    'miniatura-dados': async (pedido) => {
      const [numero, mudou] = pedido.trim().split(' ');
      if (mudou === '1') sujo = true;
      if (Date.now() < livre) return;
      const e = await clipes('estado');
      if (!e.seq) return;
      if (sujo || e.seq !== seq || resumir(e) !== resumo) {
        let t = '', r;
        await clipes('comecar');
        do { r = await clipes('ler'); t += r.texto; if (r.falta) await A.espera(30); } while (r.falta);
        if (r.trocou) return;
        texto = t; seq = e.seq; resumo = resumir(e); sujo = false;
      }
      A.escrever('miniatura-' + A.pid() + '.txt', `${numero} ${e.fps} ${e.fim} ${e.agulha} ${e.zero} ${e.pula}\n${texto}`);
    },
    'miniatura-quadro': async (pedido) => {
      const [numero, q] = pedido.trim().split(' ').map(Number);
      if (!Number.isFinite(q) || Date.now() < livre) return;
      // Os clipes daquele instante, pela lista que já está aqui: perguntar um por um ao Premiere travaria a tela.
      const quais = [], vez1 = {};
      for (const l of texto.split('\n')) {
        const [faixa, ini, fim] = l.split(' ').map(Number);
        if (!l) continue;
        const i = vez1[faixa] = faixa in vez1 ? vez1[faixa] + 1 : 0;
        if (q >= ini && q < fim) quais.push([faixa, i, ini]);
      }
      // Dois nomes em rodízio: o anterior ainda pode estar aberto na tela.
      const r = await quadro('tirar', { quadro: q, quais, nome: 'miniatura-quadro-' + A.pid() + '-' + (vez = 1 - vez) });
      if (r.ms) custou(r.ms);
      if (r.arquivo) A.escrever('miniatura-pronta-' + A.pid() + '.txt', `${numero} ${r.arquivo}\n${r.tempo}\n${r.clipes}\n`);
    },
  };
});
