// Atende os itens de menu "Duplicar sequência" e "Duplicar nest" (mod.cpp).
'use strict';
Agente.mod('premiere-duplicar-sequencia', (A) => {
  // Lidos a cada uso: é raro, e assim um arquivo novo vale sem reabrir o Premiere.
  const sequencia = A.script('duplicar-sequencia.jsx', 'thresholdDuplicar', true), nest = A.script('duplicar-nest.jsx', 'thresholdNest', true);
  return {
    duplicar: async () => sequencia('duplicar', { abrir: (await A.opcoes()).abrir !== 'false' }),
    'duplicar-nest': async () => { try { return await nest('duplicar', { dentro: (await A.opcoes()).dentro !== 'false' }); } catch (e) { A.ferramentas.avisa('Duplicar nest: ' + e.message); } },
  };
});
