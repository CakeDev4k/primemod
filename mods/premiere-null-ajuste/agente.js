// Atende os itens que mod.cpp põe no botão direito do clipe. O trabalho é da base (js/ferramentas.js).
'use strict';
Agente.mod('premiere-null-ajuste', (A) => ({
  'criar-null': () => { A.ferramentas.criarNull(); }, 'pausar-ajuste': () => { A.ferramentas.pausar(); }, 'religar-ajuste': () => { A.ferramentas.religar(); },
}));
