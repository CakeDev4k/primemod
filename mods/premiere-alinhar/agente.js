// Atende "Alinhar e distribuir" do botão direito: mede cada clipe escolhido no ponto da agulha e soma o mesmo tanto na Posição.
// De imagem e vídeo o Premiere conta o tamanho. De texto e gráfico não: aí vale uma foto do clipe sozinho, com fundo transparente (texto.jsx).
// Com keyframes, o caminho inteiro anda junto. Um Ctrl+Z desfaz tudo: quem grava é jsx/ferramentas.jsx, da base.
'use strict';
Agente.mod('premiere-alinhar', (A) => {
  const C = AlinharContas, F = A.ferramentas, chama = A.script('texto.jsx', 'thresholdAlinhar'), nada = (nome) => new Error(nome + ' não aparece no ponto da agulha');
  async function foto(seq, id, quadro, nome) {
    const r = await chama('fotografar', { seq, id, quadro, nome: 'alinhar-' + A.pid() });
    if (r.escondida) throw nada(nome);
    if (!r.arquivo) throw new Error('O Premiere não gerou a imagem para medir ' + nome);
    const f = require('path').join(process.env.LOCALAPPDATA, 'ThresholdMods', r.arquivo), fs = require('fs');
    try { return C.visivel(fs.readFileSync(f)); } finally { try { fs.unlinkSync(f); } catch (e) { /* a próxima foto passa por cima */ } }
  }
  async function medirTexto(seq, id, quadro, nome, anc, W, H) {
    let v = await foto(seq, id, quadro, nome);
    if (!v) throw nada(nome);
    const d = C.empurrao(v);
    if (d) {
      const torto = (await F.jsx('ancPor', { seq, itens: [{ id, anc, d }] })).torto;
      let w;
      // Torto, o próprio ancPor já desfez: mais um Ctrl+Z levaria o que a pessoa fez antes.
      if (!torto) try { w = await foto(seq, id, quadro, nome); } finally { await A.host('parDesfazer'); }
      if (w) v = C.junta(v, w, d);
    }
    return { x0: v.x0 * W, x1: v.x1 * W, y0: v.y0 * H, y1: v.y1 * H };
  }
  async function alinhar(acao) {
    if (!C.ACOES.includes(acao)) return;
    const s = await A.host('parSelecao'), itens = [], caixas = [];
    if (!s.clipes.length) throw new Error('Selecione na timeline os clipes que vão ser alinhados');
    if (s.clipes.length > 50) throw new Error('Selecione até 50 clipes');
    let W, H;
    // Tudo é lido e conferido antes de mudar o primeiro.
    for (const k of s.clipes) {
      const c = (await A.host('parClipe', { seq: s.seq, id: k.id, filho: true })).clipe, nome = '"' + k.nome + '"';
      if (!c || !c.mov) throw new Error(nome + ' sumiu');
      // O filho anda pelo pai, num efeito que o Movimento não mostra: medir só o Movimento o poria no lugar errado.
      if (c.efeito) throw new Error(nome + ' segue outro clipe. Alinhe o pai, ou solte o Parent dele');
      if (c.camada) throw new Error(nome + ' é uma camada de ajuste, e não tem imagem para alinhar');
      if (c.pixel && !/^1(\.0+)?(:1)?$/.test(c.pixel.replace(/\s/g, ''))) throw new Error('A sequência não tem pixel quadrado');
      const l = await F.jsx('ancLer', { seq: s.seq, id: k.id }), [w, h] = Parenting.quadro(c);
      // O instante da agulha, preso dentro do clipe: o mesmo que ancLer usa para escala e rotação.
      const [t, a, b] = [s.agulha, c.ini, c.fim].map(BigInt), z = b - BigInt(c.quadro), em = t < a ? a : t > z ? z : t;
      W = l.W; H = l.H;
      if (c.tam === 'seq') { caixas.push(await medirTexto(s.seq, k.id, Number(em / BigInt(c.quadro)), nome, l.anc, W, H)); itens.push({ id: k.id, anc: l.anc }); continue; }
      let pos = c.mov.pos.v;
      if (!pos) {
        pos = (await A.host('parValores', { seq: s.seq, id: k.id, prop: 0, de: String(em - a + BigInt(c.inp)), quadro: c.quadro, n: 1 })).v[0];
      }
      caixas.push(C.caixa(l, w, h, pos)); itens.push({ id: k.id, anc: l.anc });
    }
    const o = await A.opcoes(), d = C.mover(acao, caixas, { W, H, tela: o.alvo === 'tela', margem: Number(o.margem) / 100 || 0 });
    // Quem já está no lugar não ganha uma mudança à toa.
    const vao = itens.map((x, i) => ({ ...x, d: [d[i][0] / W, d[i][1] / H] })).filter((_, i) => Math.hypot(...d[i]) > .01);
    if (!vao.length) return;
    if ((await F.jsx('ancPor', { seq: s.seq, itens: vao })).torto) throw new Error('O Premiere mudou a animação do clipe no caminho. Desfiz a mudança');
  }
  return { alinhar: (texto) => alinhar(texto.trim()).catch((e) => F.avisa(e.message)) };
});
