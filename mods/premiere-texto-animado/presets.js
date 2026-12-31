// Os presets do "Animar texto". Uma fonte só: daqui saem o menu (presets.h), as traduções dele e o teste do efeito.
// Um preset novo é uma linha aqui, os nomes dele em idiomas.json, e: node efeitos/texto/ferramentas/presets.mjs
// tipo entrada: de onde as letras vêm; na saída é para onde vão. dura: segundos. x, y e desfoque em % da altura da linha.
// por 1 letra 2 palavra 3 linha 4 tudo | ordem 1 normal 2 inversa 3 do meio 4 das pontas 5 sorteada
// curva 1 suave 2 linear 3 passa 4 quica 5 elástico 6 seco | ancora 1 meio 2 base 3 topo 4 esquerda 5 direita
'use strict';
(function (g) {
  const lista = [
    { nome: 'Surgir', tipo: 'entrada', dura: 0.9, a: { y: 60, opacidade: 0 } },
    { nome: 'Surgir por palavra', tipo: 'entrada', dura: 0.9, a: { por: 2, y: 60, opacidade: 0 } },
    { nome: 'Pulo', tipo: 'entrada', dura: 1.0, a: { escala: 0, curva: 3, opacidade: 0, ancora: 2, atraso: 75 } },
    { nome: 'Elástico', tipo: 'entrada', dura: 1.5, a: { escala: 0, giro: -25, curva: 5, atraso: 60 } },
    { nome: 'Queda com quique', tipo: 'entrada', dura: 1.4, a: { y: -260, curva: 4, opacidade: 0, atraso: 65 } },
    { nome: 'Máscara de baixo', tipo: 'entrada', dura: 0.9, a: { y: 130, mascara: true, curva: 6, atraso: 65 } },
    { nome: 'Máscara de cima, por palavra', tipo: 'entrada', dura: 0.9, a: { por: 2, y: -130, mascara: true, curva: 6, atraso: 60 } },
    { nome: 'Desfoque', tipo: 'entrada', dura: 1.1, a: { desfoque: 45, opacidade: 0, escala: 130, atraso: 70 } },
    { nome: 'Foco de cinema', tipo: 'entrada', dura: 1.6, a: { desfoque: 30, opacidade: 0, espaco: 45, atraso: 0 } },
    { nome: 'Máquina de escrever', tipo: 'entrada', dura: 1.4, a: { atraso: 100, curva: 2 } },
    { nome: 'Impacto', tipo: 'entrada', dura: 0.8, a: { por: 2, escala: 420, opacidade: 0, desfoque: 18, curva: 6, atraso: 80 } },
    { nome: 'Cartas 3D', tipo: 'entrada', dura: 1.1, a: { giroY: 95, opacidade: 0, ancora: 4, atraso: 75 } },
    { nome: 'Dominó', tipo: 'entrada', dura: 1.1, a: { giroX: -95, ancora: 2, curva: 3, atraso: 75 } },
    { nome: 'Redemoinho', tipo: 'entrada', dura: 1.3, a: { x: 220, redemoinho: 220, giro: 180, escala: 20, opacidade: 0, atraso: 70 } },
    { nome: 'Explosão', tipo: 'entrada', dura: 1.2, a: { x: 500, y: 350, giro: 160, escala: 30, opacidade: 0, sorteio: 100, atraso: 20, curva: 6, rastro: 5 } },
    { nome: 'Chuva sorteada', tipo: 'entrada', dura: 1.3, a: { y: -180, opacidade: 0, ordem: 5, atraso: 80, rastro: 6 } },
    { nome: 'Do meio para fora', tipo: 'entrada', dura: 1.0, a: { escala: 0, ordem: 3, curva: 3, atraso: 70 } },
    { nome: 'Cometa', tipo: 'entrada', dura: 1.1, a: { x: -450, opacidade: 0, curva: 6, rastro: 10, atraso: 60 } },
    { nome: 'Brasa', tipo: 'entrada', dura: 1.3, a: { y: 40, opacidade: 0, desfoque: 12, tinta: 100, cor: [1, 0.35, 0.05], atraso: 75 } },
    { nome: 'Esticado', tipo: 'entrada', dura: 1.0, a: { escalaX: 500, opacidade: 0, curva: 6, atraso: 70 } },
    { nome: 'Linha por linha', tipo: 'entrada', dura: 1.0, a: { por: 3, x: -300, opacidade: 0, sorteio: 0, curva: 6, atraso: 50 } },
    { nome: 'Onda', tipo: 'continuo', dura: 0, a: { ondaY: 18, ritmo: 0.8, onda: 35 } },
    { nome: 'Gangorra', tipo: 'continuo', dura: 0, a: { ondaGiro: 9, ritmo: 0.9, onda: 60 } },
    { nome: 'Respirar', tipo: 'continuo', dura: 0, a: { por: 4, ondaEscala: 6, ritmo: 0.5 } },
    { nome: 'Batida', tipo: 'continuo', dura: 0, a: { por: 2, ondaEscala: 12, ritmo: 1.6, onda: 50 } },
    { nome: 'Tremor', tipo: 'continuo', dura: 0, a: { tremor: 7, ritmo: 1 } },
    // tipo quique: o bounce de quando a letra chega, somado à animação que já está no texto. quique em % do caminho, quiquePulo em % da linha.
    { nome: 'Leve', tipo: 'quique', dura: 0.9, a: { quique: 12, quiqueRitmo: 2.5, quiqueCai: 7, quiquePulo: 5 } },
    { nome: 'Médio', tipo: 'quique', dura: 0.9, a: { quique: 22, quiqueRitmo: 2.5, quiqueCai: 5, quiquePulo: 10 } },
    { nome: 'Forte', tipo: 'quique', dura: 0.9, a: { quique: 40, quiqueRitmo: 2.8, quiqueCai: 4, quiquePulo: 18 } },
    { nome: 'Borracha', tipo: 'quique', dura: 0.9, a: { quique: 30, quiqueRitmo: 4, quiqueCai: 3, quiquePulo: 10, quiqueAmassa: 18 } },
    { nome: 'Gelatina', tipo: 'quique', dura: 0.9, a: { quique: 8, quiqueRitmo: 3, quiqueCai: 3, quiqueAmassa: 35 } },
    { nome: 'Bola', tipo: 'quique', dura: 0.9, a: { quiqueTipo: 2, quiqueRitmo: 2.2, quiqueCai: 3.5, quiquePulo: 45, quiqueAmassa: 15 } },
    { nome: 'Sem bounce', tipo: 'quique', dura: 0.9, a: {} },
  ];
  // O que volta ao neutro ao trocar de preset: nada do anterior sobra.
  const neutro = { por: 1, ordem: 1, atraso: 70, curva: 1, saida: 1, x: 0, y: 0, escala: 100, escalaX: 100, giro: 0, giroX: 0, giroY: 0, opacidade: 100, desfoque: 0, espaco: 0, redemoinho: 0, sorteio: 0, ancora: 1, mascara: false, rastro: 0, tinta: 0 };
  const parado = { ondaY: 0, ondaGiro: 0, ondaEscala: 0, tremor: 0, ritmo: 1, onda: 20 };
  // Trocar de preset não mexe no bounce, como não mexe no contínuo.
  const semQuique = { quique: 0, quiqueTipo: 1, quiqueRitmo: 2.5, quiqueCai: 5, quiquePulo: 0, quiqueAmassa: 0, quiquePos: true, quiqueEsc: true, quiqueGiro: true };
  const api = { lista, neutro, parado, semQuique };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.TextoPresets = api;  // no painel há module e window: os dois
})(typeof window !== 'undefined' ? window : globalThis);
