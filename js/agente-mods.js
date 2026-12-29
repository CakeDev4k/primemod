// Os scripts de cada mod no agente escondido (mods/<id>/agente.js) e os pedidos que as DLLs deixam para eles.
'use strict';
(function (raiz) {
  // Pedido: um arquivo "<comando>-<pid do Premiere>-<número>" na pasta de pedidos.
  const PEDIDO = /^([a-z][a-z-]*)-(\d+)-\d+$/;

  // carregar(id, arquivo): põe um script na página. kit(mod): o que o mod recebe.
  // disco: { nomes(), idade(nome) em ms, texto(nome), apagar(nome) }.
  function criar({ catalogo, carregar, kit, disco, avisa }) {
    const fabricas = {}, entrou = {}, comandos = {};

    // Só mods ligados. Um que falha fica de fora sozinho, e não é tentado de novo até reabrir.
    async function iniciar(ligado) {
      for (const m of catalogo) {
        if (!m.agente || entrou[m.id] || !ligado(m.id)) continue;
        entrou[m.id] = true;
        try {
          for (const a of m.agente) await carregar(m.id, a);
          if (!fabricas[m.id]) throw new Error('agente.js não chamou Agente.mod');
          const c = fabricas[m.id](kit(m));
          const repetido = Object.keys(c).find((k) => comandos[k]);
          if (repetido) throw new Error('o pedido "' + repetido + '" já é de outro mod');
          Object.assign(comandos, c);
        } catch (e) { avisa(m.id + ': ' + (e.message || e)); }
      }
    }

    // Um pedido de outro Premiere fica para o agente dele; com mais de 15 s, o Premiere dele já fechou.
    async function atender(pid, tentar) {
      for (const f of disco.nomes()) {
        const p = PEDIDO.exec(f);
        if (!p) continue;
        let velho, texto;
        try { velho = disco.idade(f) >= 15000; } catch (e) { continue; }
        if (velho) { disco.apagar(f); continue; }
        if (p[2] !== pid) continue;
        if (!comandos[p[1]]) await tentar(); // mod ligado agora há pouco
        const faz = comandos[p[1]];
        if (!faz) continue;
        try { texto = disco.texto(f); disco.apagar(f); } catch (e) { continue; }
        try { await faz(texto); } catch (e) { avisa(p[1] + ': ' + (e.message || e)); }
      }
    }
    return { mod: (id, f) => { fabricas[id] = f; }, iniciar, atender };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { criar };
  raiz.AgenteMods = { criar };
})(typeof window !== 'undefined' ? window : globalThis);
