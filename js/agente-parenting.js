// A parte do Parenting no agente escondido. Vale mesmo sem nenhum mod ligado.
'use strict';
window.Vivo = (function () {
  let ultima = '', paraTela = null, paraGrafico = null;
  function avisa() {
    if (paraTela) paraTela(seg.estado());
    // Antes do 25.6 a linha não existe: o Premiere não aceita o plugin que grava.
    if (!paraGrafico || velho) return;
    const l = seg.linha();
    if (l !== ultima) { ultima = l; paraGrafico(l); }
  }
  const seg = Seguidor.criar({ host: Base.host, pede: Gravador.pede, espera: Gravador.dormir, avisa, alerta: (l) => { if (paraGrafico && !velho) paraGrafico(l); } });
  const [maior, menor] = JSON.parse(Base.cep.getHostEnvironment()).appVersion.split('.').map(Number);
  const velho = maior < 25 || (maior === 25 && menor < 6);
  paraTela = Elo.atender(async (cmd, d) => {
    if (cmd === 'estado') { seg.preparar(); return seg.estado(); }
    if (cmd === 'ligar') return seg.ligar(d.seq, d.filhos, d.pai);
    if (cmd === 'atualizar') return { texto: await seg.atualizar() };
    if (cmd === 'soltar') return seg.soltar(d.seq, d.f);
    throw new Error('Pedido desconhecido');
  });
  if (velho) seg.versaoVelha(); else { seg.preparar(); seg.viver(); }
  return {
    grafico(f) { ultima = ''; paraGrafico = f; if (!f) seg.pedido('PX', () => {}); else if (window.Oficina) Oficina.ligou(); },
    pedido: (l) => (window.Oficina && Oficina.pedido(l)) || seg.pedido(l, (r) => { if (paraGrafico) paraGrafico(r); }),
    ligados: () => (seg.estado().linhas || []).map((l) => l.f),
    soltar: (s, f) => { if (velho) throw new Error('Precisa do Premiere 25.6 ou mais novo'); return seg.soltar(s, f); },
    olha() { if (window.Oficina) Oficina.selecionou(); if (!velho) { seg.preparar(); seg.selecao(); } },
    // Para js/agente-ferramentas.js.
    estado: seg.estado, ligar: seg.ligar, manda: (l) => { if (paraGrafico) paraGrafico(l); },
    aviso: (botao, titulo, detalhe) => { if (!paraGrafico) return false; paraGrafico(seg.recado(botao, titulo, detalhe)); return true; },
  };
})();
