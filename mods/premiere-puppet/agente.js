// O botão do Puppet (mod.cpp) pede; aqui o script põe o efeito no clipe e a resposta volta por arquivo.
'use strict';
Agente.mod('premiere-puppet', (A) => {
  const chama = A.script('puppet.jsx', 'thresholdPuppet');
  const dizer = (vez, texto) => A.escrever(`puppet-${A.pid()}.txt`, `${vez}|${texto}`);
  // O .jsx só pode ter ASCII: os acentos entram aqui.
  const FALAS = { 'Abra uma sequencia primeiro': 'Abra uma sequência primeiro', 'Escolha um clipe so': 'Escolha um clipe só', 'Escolha um clipe de video ou ponha a agulha em cima de um': 'Escolha um clipe de vídeo ou ponha a agulha em cima de um', 'O Premiere nao aceitou o efeito neste clipe': 'O Premiere não aceitou o efeito neste clipe' };
  return {
    // Sem resposta: se não der, o pino só fica sem o cronômetro.
    'puppet-animar': async (texto, idade) => { if (idade > 2000) return; /* esperou na fila: o clipe escolhido já pode ser outro */ try { await chama('animar', { novos: Number(texto.split(' ')[0]) || 0, liga: / 1$/.test(texto) }); } catch (e) { /* trocou de clipe no meio */ } },
    'puppet-ligar': async (texto) => {
      const vez = String(texto).trim();
      try { await chama('ligar', {}); dizer(vez, ''); } catch (e) { dizer(vez, A.t(FALAS[e.message] || e.message)); }
    },
  };
});
