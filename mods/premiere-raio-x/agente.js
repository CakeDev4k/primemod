// O Raio-X: lê a sequência, cronometra os quadros e conta à janela (mod.cpp) o que achou. Nada do projeto muda.
//
// raiox-<pid>.txt: na primeira linha, "medindo|feitos|total", "erro|texto" ou "pronto|resumo". Depois de pronto:
// "c|número|ms|barra 0-1000|faixa|nome|motivo" por clipe e "e|parte em %|vezes|nome" por efeito.
'use strict';
Agente.mod('premiere-raio-x', (A) => {
  // O idioma da janela vem no pedido: 0 inglês ou outro, 1 português, 2 espanhol, como em menu.h. Os textos estão em idiomas.json.
  let lingua = 'pt';
  const tr = (t) => A.t(t, lingua);
  const material = (t) => tr(t.replace(/^(vídeo|imagem)(?= )/, tr));  // "vídeo 4K"
  const C = PesoContas, chama = A.script('raiox.jsx', 'thresholdRaioX');
  let vez = 0, feito = null;
  // Um quadro que o Premiere já montou sai da memória dele, e pareceria leve. Por isso cada análise olha outros, perto do meio do
  // trecho: quem mede, tira um efeito e mede de novo compara tempos de verdade.
  const andou = (p, n) => { const cabe = Math.floor(p.dura / 4); return p.q + (cabe ? (n * 2) % (cabe * 2) - cabe : 0); };
  const limpo = (t) => String(t).replace(/[\x00-\x1f|]/g, ' ').trim().slice(0, 90);
  const diz = (...linhas) => A.escrever('raiox-' + A.pid() + '.txt', linhas.join('\n') + '\n');

  async function analisar() {
    const eu = ++vez, vale = () => eu === vez;
    feito = null;
    try {
      diz('medindo|0|0');
      const s = await chama('comecar'), cs = [];
      let r;
      do { r = await chama('ler'); for (const [id, v, ini, fim, nome, tipo, px, veloz, efeitos] of r.l) if (fim > ini) cs.push({ id, v, ini, fim, nome, tipo, px, veloz, efeitos }); if (r.falta) await A.espera(40); if (!vale()) return; } while (r.falta);
      if (!cs.length) throw new Error('Esta sequência não tem clipe de vídeo ligado');
      for (const c of cs) c.chute = C.chute(c);
      const o = await A.opcoes(), ps = C.pontos(cs, Math.min(60, Math.max(4, Number(o.pontos) || 24))), medidos = [], nome = 'raiox-quadro-' + A.pid();
      const mede = async (q) => { const m = await chama('medir', { seq: s.seq, quadro: q, nome }); if (m.tocando) throw new Error('Pare o vídeo para medir'); return m.ms; };
      await mede(ps[0].q + Math.floor(ps[0].dura / 4));  // o primeiro paga por acordar o Premiere: não conta, e nenhuma análise olha este quadro
      for (const { quem, dura, q: meio } of ps) {
        if (!vale()) return;
        const q = andou({ q: meio, dura }, eu);
        diz(`medindo|${medidos.length}|${ps.length}`);
        await A.espera(60);  // entre um quadro e outro o Premiere respira
        // Dois quadros vizinhos, e vale o menor: o primeiro ainda abre o arquivo.
        const a = await mede(q); await A.espera(30); if (!vale()) return;
        const b = dura > 1 ? await mede(q + (dura > 2 ? 1 : -1)) : a, bons = [a, b].filter((x) => x >= 0);
        if (bons.length) medidos.push({ quem, q, ms: Math.min(...bons) });
      }
      if (!vale()) return;
      if (!medidos.length) throw new Error('O Premiere não deixou gerar os quadros desta sequência');
      const { clipes, efeitos } = C.resumo(cs, C.culpa(cs, medidos), 8, material), ms = medidos.map((m) => m.ms), pior = Math.max(...ms), leve = Math.min(...ms);
      // Aonde o clique leva: o quadro medido mais lento em que o clipe aparece.
      const onde = (i) => { const m = medidos.filter((x) => x.quem.includes(i)).sort((a, b) => b.ms - a.ms)[0]; return m ? m.q : cs[i].ini; };
      feito = { seq: s.seq, l: clipes.map((x) => ({ id: cs[x.i].id, quadro: onde(x.i) })) };
      diz(`pronto|${clipes.length ? `${tr('Quadro mais lento: ')}${pior}${tr(' ms. Mais leve: ')}${leve} ms` : tr('Nada pesado: todos os quadros levam quase o mesmo tempo')}`,
        ...clipes.map((x, n) => `c|${n}|${Math.round(x.ms)}|${Math.round(x.barra * 1000)}|${cs[x.i].v + 1}|${limpo(cs[x.i].nome)}|${limpo(x.motivo)}`),
        ...efeitos.map((e) => `e|${Math.round(e.parte * 100)}|${e.n}|${limpo(e.nome)}`));
    } catch (e) { if (vale()) diz('erro|' + limpo(tr(e.message))); }
  }
  return {
    // Sem esperar: a medição leva segundos, e os pedidos dos outros mods são atendidos um de cada vez.
    'raiox-medir': (texto) => { lingua = { 0: A.lingua && !/^(pt|es)$/.test(A.lingua()) ? A.lingua() : 'en', 2: 'es' }[texto] || 'pt'; analisar(); },
    'raiox-parar': () => { vez++; },
    'raiox-ir': async (texto) => { const c = feito && feito.l[Number(texto)]; if (c) await chama('ir', { seq: feito.seq, ...c }).catch((e) => A.ferramentas.avisa(tr(e.message))); },
  };
});
