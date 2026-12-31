// Atende "Animar texto" do botão direito: escolhe o preset e deixa o texto.jsx pôr o efeito e os keyframes.
'use strict';
Agente.mod('premiere-texto-animado', (A) => {
  const { lista, neutro, parado, semQuique } = TextoPresets, chama = A.script('texto-animado.jsx', 'thresholdTexto');
  // O .jsx só pode ter ASCII: os acentos entram aqui.
  const FALAS = { 'A sequencia aberta mudou': 'A sequência aberta mudou', 'O Premiere nao aceitou o efeito neste clipe': 'O Premiere não aceitou o efeito neste clipe' };
  async function animar(texto) {
    const [oque, n] = texto.trim().split(' '), s = await A.host('parSelecao'), ids = s.clipes.map((c) => c.id);
    if (!ids.length) throw new Error('Escolha um clipe de texto na timeline');
    if (oque === 'tirar') return chama('tirar', { seq: s.seq, ids });
    const p = lista[Number(n)];
    if (oque === 'quique') return p && p.tipo === 'quique' ? chama('quicar', { seq: s.seq, ids, ajustes: { ...semQuique, ...p.a }, liga: Object.keys(p.a).length > 0, oque: 'entra', dura: lista[0].dura, base: { ...neutro, ...lista[0].a } }) : undefined;
    if (!p || p.tipo === 'quique' || (oque === 'continuo') !== (p.tipo === 'continuo')) return undefined;
    const ajustes = p.tipo === 'continuo' ? { ...parado, ...(p.a.por && { por: p.a.por }), ...p.a } : { ...neutro, ...p.a };
    // Na saída a ordem é a mesma da entrada: a primeira letra a chegar é a primeira a ir.
    return chama('por', { seq: s.seq, ids, oque, dura: p.dura, ajustes });
  }
  return { texto: (t) => animar(t).catch((e) => A.ferramentas.avisa(FALAS[e.message] || e.message)) };
});
