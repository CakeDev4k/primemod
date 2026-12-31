// Atende a janela de aninhar (mod.cpp): conta a ela o que está
// selecionado e, na saída, faz o que foi escolhido por aninhar.jsx.
'use strict';
(function (raiz) {
  // chama(nome, dados): roda no script. conta(texto): escreve o que a janela mostra.
  // faz(comando): pede à janela nativa um comando do Premiere que não existe em script.
  function criar({ chama, espera, conta, avisa, faz, t = (s) => s }) {
    let antes = null, varios = false; // varios: o "Deixar" parte do nest do Premiere
    const limpo = (t) => String(t || '').replace(/[\t\r\n]/g, ' ');
    // Guardado também sem a janela: se o Premiere só responder depois dela, a resposta já traz o nest novo.
    let base = null;
    async function conhecer(prefixo) { try { base = (await chama('estado', { prefixo: prefixo || 'Nested Sequence ' })).ids; } catch (e) { /* sem projeto */ } }
    let vez = 0, fila = Promise.resolve(); // fila: um nest por vez. Dois ao mesmo tempo dividiriam as anotações do script.
    function abriu(prefixo) {
      const eu = ++vez;
      antes = null; varios = false;
      return fila.then(() => chama('estado', { prefixo })).then((r) => { if (eu !== vez) return; antes = r.ids; conta([limpo(r.nome), limpo(r.clipe), limpo(t(r.impede)), r.varios ? '1' : ''].join('\t')); varios = !!r.varios; }, (e) => { if (eu === vez) conta(['', '', limpo(e.message)].join('\t')); });
    }
    // O Premiere ignora o comando se ainda estiver carregando a mídia. O passo diz com certeza se ele
    // pegou, então vai de novo enquanto não pegar.
    async function ate(comando, passo, erro) {
      for (let i = 0; i < 48; i++) {
        if (i % 12 === 0) faz(comando);
        await espera(i % 12 ? 120 : 280);
        const r = await chama(passo);
        if (!r.espera) return r;
      }
      throw new Error(erro);
    }
    async function copia() {
      let r;
      try {
        await ate('copiar', 'preparada', 'o Premiere não copiou o clipe');
        r = await ate('trocar', 'trocada', 'o Premiere não trocou a origem do clipe');
      } catch (e) { await chama('desistir'); faz('foco'); throw e; }
      faz('foco'); await espera(400);
      await chama('terminar');
      return r;
    }
    // modo: mover, deixar ou nada (cancelou)
    async function fechou(modo, prefixo, abrir, nome) {
      vez++;
      const certo = !!antes, de = antes || base, juntos = varios, outro = fila;
      let r = null, solta;
      fila = new Promise((f) => { solta = f; });
      await outro;
      try {
        if (modo === 'mover' || (modo === 'deixar' && juntos)) { if (de) for (let i = 0; i < 12; i++) {
          await espera(i ? 250 : certo ? 60 : 1000);
          r = await chama(modo === 'mover' ? 'mover' : 'juntar', { antes: de, abrir, nome });
          if (!r.espera) break;
          r = null;
        } } else if (modo === 'deixar') { r = await chama('deixar', { prefixo, abrir, nome }); if (r.copia) r = await copia(); }
      } catch (e) { avisa('Aninhar: ' + e.message); }
      await conhecer(prefixo);
      solta();
      return r;
    }
    return { conhecer, abriu, fechou };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { criar };
  raiz.Aninhar = { criar };
})(typeof window !== 'undefined' ? window : globalThis);
