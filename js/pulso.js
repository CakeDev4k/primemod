// Um relógio só para o que os mods perguntam ao Premiere de tempos em tempos.
//
// Toda pergunta ocupa a tela do Premiere e deixa objetos na memória dele. Aqui uma só, curta, diz em que sequência e em que ponto do
// histórico o projeto está; cada mod é chamado quando isso muda, ou na folga dele. Com o Premiere minimizado, nenhum é.
'use strict';
(function (raiz) {
  // pergunta(): { doc, seq, hist, agulha, hora, fora }. Uma por vez: exportando, o Premiere não responde, e ninguém insiste.
  function criar({ pergunta, avisa = () => {}, agora = Date.now, depois = setTimeout }) {
    const lista = [];
    let e = null, andou = -1e9, rodando = false;
    const tocando = () => agora() - andou < 900;

    async function bater() {
      const vivos = lista.filter((x) => x.vivo());
      if (!vivos.length) return 1000;
      const ini = agora();
      let n;
      try { n = await pergunta(); } catch (x) { return 2000; }
      const custo = agora() - ini;
      // A agulha andou sozinha: tocando, ou na mão da pessoa.
      if (e && n.seq === e.seq && n.agulha !== e.agulha) andou = agora();
      e = n;
      if (n.fora) return 1000;
      const onde = [n.doc, n.seq, n.hist].join('|'), t = agora();
      for (const x of vivos) {
        if (x.ocupado || t - x.em < x.ms - 20) continue;
        // Sem folga, é a cada batida. A folga pega o que o histórico não conta; tocando, ela espera.
        if (x.folga !== undefined && x.visto === onde && (t - x.em < x.folga || tocando())) continue;
        x.visto = onde; x.em = t; x.ocupado = true;
        Promise.resolve().then(() => x.f(n)).catch((erro) => { avisa(x.nome, erro); x.visto = null; x.em = agora() + 2000; }).then(() => { x.ocupado = false; });
      }
      // Projeto que demora a responder: nove décimos do tempo continuam sendo dele.
      return Math.min(3000, Math.max(Math.min(...vivos.map((x) => x.ms)), 9 * custo));
    }
    async function andar() {
      const ms = await bater();
      depois(andar, ms);
    }
    return {
      // f(e) enquanto vivo() for verdade, no máximo a cada ms. Com folga, só se algo mudou ou se ela venceu. Um f que demora não se junta
      // ao seguinte. Devolve quem o chama na próxima batida mesmo sem mudança.
      entra({ nome, vivo, ms, folga, f }) {
        const x = { nome, vivo, ms, folga, f, visto: null, em: -1e9, ocupado: false };
        lista.push(x);
        if (!rodando) { rodando = true; depois(andar, 0); }
        return () => { x.visto = null; };
      },
      bater, tocando, fora: () => !!(e && e.fora),
    };
  }
  const api = { criar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Pulso = api;
})(typeof window !== 'undefined' ? window : globalThis);
