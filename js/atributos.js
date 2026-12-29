// O botão "Tirar só o Parent" do Remove Attributes (nativo/mods/premiere-aninhar.cpp). O Premiere junta
// todos os Transforms do clipe numa linha só; aqui sai apenas o que o Parent pôs, pela marca dele.
'use strict';
(function (raiz) {
  // host(nome, dados): lê do Premiere. soltar(seq, ids): o do Parenting, que serve também a clipe sem
  // vínculo guardado, como os de dentro de um nest. ligados(): os que seguem alguém. conta(texto): escreve o que o botão mostra.
  function criar({ host, ligados, soltar, conta, avisa, espera }) {
    let achado = null, vez = 0;
    async function abriu() {
      const eu = ++vez;
      achado = null;
      const busca = (async () => {
        const { seq, clipes } = await host('parSelecao'), quer = new Set(clipes.map((c) => c.id));
        const { filhos } = await host('parMarcados', { seq, pais: [] });
        // Camada de ajuste segue o pai sem ter Transform: só a lista de vínculos sabe dela.
        return { seq, ids: [...new Set(filhos.map((f) => f.id).concat(ligados()))].filter((id) => quer.has(id)) };
      })();
      achado = busca;
      try { const r = await busca; if (eu === vez) conta(String(r.ids.length)); } catch (e) { if (eu === vez) conta('0'); }
    }
    async function tirar() {
      try {
        const r = await achado;
        if (!r || !r.ids.length) return;
        await espera(80); // a janela do Premiere ainda está fechando
        const f = await soltar(r.seq, r.ids);
        if (f && f.mexido) avisa('Parent: em clipes onde você mudou o Transform dele, o efeito ficou');
      } catch (e) { avisa('Parent: ' + e.message); }
    }
    return { abriu, tirar };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { criar };
  raiz.Atributos = { criar };
})(typeof window !== 'undefined' ? window : globalThis);
