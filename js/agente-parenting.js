// A parte do Parenting no agente escondido. Vale mesmo sem nenhum mod ligado.
'use strict';
window.Vivo = (function () {
  let ultima = '', paraTela = null, tela = null;
  // Dentro do Premiere, no idioma dele. Só frases: nome de clipe que seja uma palavra nossa fica como está.
  const naLingua = (l) => (window.Idioma ? l.split(/([\t\n])/).map((x) => (/[ …]/.test(x) ? Idioma.t(x) : x)).join('') : l);
  const paraGrafico = (l) => tela(naLingua(l));
  function avisa() {
    if (paraTela) paraTela(seg.estado());
    // Antes do 25.6 a linha não existe: o Premiere não aceita o plugin que grava.
    if (!tela || velho) return;
    const l = seg.linha();
    if (l !== ultima) { ultima = l; paraGrafico(l); }
  }
  const seg = Seguidor.criar({ host: Base.host, pede: Gravador.pede, espera: Gravador.dormir, avisa, alerta: (l) => { if (tela && !velho) paraGrafico(l); } });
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
    // Com o vídeo tocando ou o Premiere minimizado, a conferência dos vínculos fica mais espaçada.
    ritmo(p) { seg.ritmo(() => (p.fora() ? 1200 : p.tocando() ? 450 : 150)); },
    grafico(f) { ultima = ''; tela = f; if (!f) seg.pedido('PX', () => {}); else if (window.Oficina) Oficina.ligou(); },
    pedido: (l) => (window.Oficina && Oficina.pedido(l)) || seg.pedido(l, (r) => { if (tela) paraGrafico(r); }),
    ligados: () => (seg.estado().linhas || []).map((l) => l.f),
    soltar: (s, f) => { if (velho) throw new Error('Precisa do Premiere 25.6 ou mais novo'); return seg.soltar(s, f); },
    olha() { if (window.Oficina) Oficina.selecionou(); if (!velho) { seg.preparar(); seg.selecao(); } },
    // Para js/agente-ferramentas.js.
    velho,
    estado: seg.estado, ligar: seg.ligar, manda: (l) => { if (tela) paraGrafico(l); },
    aviso: (botao, titulo, detalhe, tipo) => { if (!tela) return false; paraGrafico(seg.recado(botao, titulo, detalhe, tipo)); return true; },
  };
})();
