// Conduz o Desfazer nest: desfazer.jsx prepara e confere, e a DLL dá o Copiar e o Colar do Premiere.
'use strict';
(function (raiz) {
  // O que não tem como ficar idêntico, dito uma vez no fim.
  const AVISOS = {
    juntos: 'Os clipes se sobrepõem: o efeito, a opacidade ou a mesclagem do nest agora vale para cada um',
    mescla: 'Um clipe já tinha modo de mesclagem: o do nest não passou para ele',
    ajuste: 'A camada de ajuste que estava no nest agora pega também o que está embaixo',
    borda: 'O que passava da borda do nest agora aparece',
    transicao: 'A transição na ponta do nest saiu',
    escondida: 'O que estava em faixa escondida ou muda ficou só dentro do nest',
  };
  // chama(nome, dados): roda no script. faz, feito e largar: o pedido de um comando à DLL. herdar(seq, filhos, pai, p0, onde): passa o movimento.
  function criar({ chama, faz, feito, largar, espera, herdar }) {
    // Copia de uma sequência e cola na outra. destino prepara a que recebe; chegou confere o que entrou.
    async function levar(copia, destino, chegou, erro) {
      await chama(copia);
      await comando('copiar');
      await chama(destino);
      await comando('colar');
      for (let i = 0; i < 150; i++) {
        await espera(i ? 100 : 60);
        const r = await chama(chegou);
        if (!r.espera) return r;
      }
      throw new Error(erro);
    }
    // A DLL apaga o pedido ao cumprir. Sem ela, ou com uma janela aberta por cima, ele fica, e aqui se desiste dele.
    async function comando(c) {
      faz(c);
      for (let i = 0; i < 400; i++) { await espera(30); if (feito(c)) return; }
      largar(c);
      throw new Error('O Premiere não atendeu. Feche as janelas abertas nele e tente de novo');
    }
    async function um(id, desligado) {
      try {
        const r = await chama('comecar', desligado ? { id, desligado: true } : { id });
        if (r.direto) return { n: 1, avisos: '' };
        if (r.movel) {
          if (!herdar) throw new Error('Nest animado precisa do Premiere 25.6 ou mais novo');
          const { pai } = await levar('pai', 'lugarDoPai', 'paiChegou', 'O Premiere não copiou o nest');
          if (r.filhos.length) {
            const { onde } = await chama('comTransform', { filhos: r.filhos });
            await herdar(r.t, r.filhos, pai, { x: r.x, y: r.y, e: 1, r: 0 }, Object.fromEntries(r.filhos.map((f, i) => [f, onde[i]])));
          }
          await chama('semPai');
        }
        await levar('tudo', 'voltar', 'chegou', 'O Premiere não colou os clipes');
        return await chama('terminar');
      } catch (e) {
        // Nada pela metade: o nest volta como era. Se não voltou, a pessoa precisa saber antes de salvar.
        let voltou = false;
        try { let antes = -1, parado = 0; for (let i = 0; i < 600 && parado < 30; i++) { const r = await chama('desistir'); if (!r.falta) { voltou = !r.sumiu; break; } parado = r.falta === antes ? parado + 1 : 0; antes = r.falta; await espera(25); } } catch (x) { /* o recado de baixo já conta */ }
        if (!voltou) e.detalhe = 'O nest pode ter saído da timeline. Aperte Ctrl+Z até ele voltar';
        throw e;
      }
    }
    async function desfazer(desligado) {
      const { ids } = await chama('olhar'), avisos = new Set();
      let n = 0;
      for (const id of ids) { const r = await um(id, desligado); n += r.n; for (const a of String(r.avisos).split(',')) if (AVISOS[a]) avisos.add(AVISOS[a]); }
      return { nests: ids.length, n, avisos: [...avisos] };
    }
    return { desfazer };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { criar, AVISOS };
  raiz.DesfazerNest = { criar, AVISOS };
})(typeof window !== 'undefined' ? window : globalThis);
