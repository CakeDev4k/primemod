// Atende o "Desfazer nest" do botão direito (mod.cpp).
'use strict';
Agente.mod('premiere-desfazer-nest', (A) => {
  const fs = require('fs'), path = require('path');
  const nome = (c) => 'desfazer-nest-' + A.pid() + '-' + c + '.fazer', arquivo = (c) => path.join(process.env.LOCALAPPDATA, 'ThresholdMods', nome(c));
  const [maior, menor] = JSON.parse(Base.cep.getHostEnvironment()).appVersion.split('.').map(Number);
  const P = maior > 25 || (maior === 25 && menor >= 6) ? Parenting.criar({ host: A.host, pede: Gravador.pede, espera: A.espera }) : null;
  const D = DesfazerNest.criar({
    chama: A.script('desfazer.jsx', 'thresholdDesfazer'), espera: A.espera,
    faz: (c) => A.escrever(nome(c), ''), feito: (c) => !fs.existsSync(arquivo(c)), largar: (c) => { try { fs.unlinkSync(arquivo(c)); } catch (e) { /* já foi */ } },
    herdar: P && ((seq, filhos, pai, p0, onde) => P.herdar(seq, filhos, pai, p0, 'Desfazer nest', onde)),
  });
  let ocupado = false;
  return {
    'desfazer-nest': async (texto) => {
      if (ocupado) return;
      ocupado = true;
      let r;
      try { r = await D.desfazer(/desligado/.test(texto)); if (r.avisos.length) A.ferramentas.avisa('Nest desfeito', r.avisos.map(A.t).join('. ')); }
      catch (e) { r = { erro: e.message }; A.ferramentas.avisa('Desfazer nest: ' + e.message, e.detalhe, 0, 'erro'); }
      // Para as provas da bancada: o recado na tela não dá para ler de fora.
      try { A.escrever('desfazer-nest-' + A.pid() + '.txt', JSON.stringify(r)); } catch (e) { /* tanto faz */ }
      ocupado = false;
    },
  };
});
