// O clique acabou, e antes dele o vídeo tocava (mod.cpp). Se o Premiere parou, toca de novo de onde a agulha ficou.
'use strict';
Agente.mod('premiere-tocar-sempre', (A) => {
  const chama = A.script('tocar.jsx', 'thresholdTocar');
  let olhando = 0;
  return {
    'seguir-tocando': async () => {
      // O Gestos do mouse vira o clique em dois: o pedido mais novo toma o lugar do outro.
      const eu = ++olhando;
      // A parada pode chegar um instante depois do clique. Insistir mais que isto brigaria com quem apertou espaço.
      for (let i = 0; i < 4 && eu === olhando; i++) {
        if ((await chama('seguir')).religou) return;
        await A.espera(60);
      }
    },
  };
});
