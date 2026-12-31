// Atende os itens que mod.cpp põe no botão direito do clipe. O trabalho é da base (js/ferramentas.js).
'use strict';
Agente.mod('premiere-null-ajuste', (A) => {
  // Antes do 25.6 o Parenting não acompanha a sequência aberta, e a conta das camadas pausadas depende dela: sem isto, depois de reabrir o
  // projeto o menu não mostraria o Religar, e o vídeo sairia sem os efeitos.
  if (A.parenting.velho) A.relogio(1500, (e) => { A.ferramentas.abriu(e.seq); }, Infinity);
  return { 'criar-null': () => { A.ferramentas.criarNull(); }, 'pausar-ajuste': () => { A.ferramentas.pausar(); }, 'religar-ajuste': () => { A.ferramentas.religar(); } };
});
