// O que as três ferramentas fazem, sem tela. o = { host, jsx, elo(cmd, dados), estado(), disco }
//   host: funções de jsx/host.jsx; jsx: de jsx/ferramentas.jsx; elo: pedidos ao agente do Parenting;
//   estado: o último que o agente contou; disco: { ler(), gravar(objeto), imagem(caminho do projeto) }.
'use strict';
(function (raiz) {
  const C = raiz.Contas || require('./ferramentas-contas.js'), P = raiz.Parenting || require('./parenting.js');
  const q = (n, um, mais) => n + ' ' + (n === 1 ? um : mais);

  function criar({ host, jsx, elo, estado, disco }) {
    let feitas = null; // a última troca de âncora: { seq, l }

    async function escolhidos(max, falta) {
      const r = await host('parSelecao');
      if (!r.clipes.length) throw new Error(falta);
      if (r.clipes.length > max) throw new Error('Selecione até ' + max + ' clipes');
      return r;
    }

    // Trocar a âncora de um pai mudaria o ponto em que os filhos se apoiam: eles sairiam do lugar.
    async function semFilhos(seq, clipes) {
      const e = estado();
      if (e.pronto) { const l = e.linhas.find((x) => clipes.some((c) => c.id === x.p)); if (l && e.seq === seq) throw new Error('"' + l.nome + '" segue um destes clipes. Solte o Parent dele, mude a âncora e ligue de novo'); }
      if (e.pronto && e.seq === seq) return;
      if ((await host('parMarcados', { seq, pais: [] })).filhos.length) throw new Error('Há clipes vinculados aqui, e o Parenting ainda não respondeu. Tente de novo');
    }
    async function ancora(fx, fy) {
      const s = await escolhidos(50, 'Selecione na timeline os clipes que vão mudar'), vai = [], l = [];
      await semFilhos(s.seq, s.clipes);
      // Tudo é lido e conferido antes de mudar o primeiro.
      for (const k of s.clipes) {
        const c = (await host('parClipe', { seq: s.seq, id: k.id, filho: true })).clipe;
        if (!c) throw new Error('"' + k.nome + '" sumiu');
        if (c.pixel && !/^1(\.0+)?(:1)?$/.test(c.pixel.replace(/\s/g, ''))) throw new Error('A sequência não tem pixel quadrado');
        const [w, h] = P.quadro(c), a = await jsx('ancLer', { seq: s.seq, id: k.id });
        vai.push({ id: k.id, gira: a.gira, ...C.ancora(a, w, h, fx, fy) });
      }
      try { for (const v of vai) l.push((await jsx('ancPor', { seq: s.seq, id: v.id, anc: v.anc, d: v.d })).volta); }
      catch (e) { for (const v of l.reverse()) await jsx('ancVolta', { seq: s.seq, v }).catch(() => {}); throw e; }
      feitas = { seq: s.seq, l };
      return 'Âncora mudada em ' + q(l.length, 'clipe', 'clipes') + (vai.some((v) => v.gira) ? '. Escala ou giro animado agora partem do ponto novo' : '');
    }
    async function voltarAncora() {
      if (!feitas) throw new Error('Nada para voltar');
      const f = feitas, erros = [];
      feitas = null;
      for (const v of f.l) try { await jsx('ancVolta', { seq: f.seq, v }); } catch (e) { erros.push(e.message); }
      if (erros.length) throw new Error(erros[0] + (erros.length > 1 ? ' (e mais ' + (erros.length - 1) + ')' : ''));
      return 'A âncora voltou ao lugar de antes';
    }

    async function criarNull() {
      const e = estado();
      if (!e.pronto) throw new Error(e.falta || 'O Parenting ainda está abrindo. Tente de novo');
      const s = await escolhidos(50, 'Selecione na timeline os clipes que o null vai mover');
      const ja = e.seq === s.seq && e.linhas.find((l) => s.clipes.some((c) => c.id === l.f));
      if (ja) throw new Error('"' + ja.nome + '" já segue outro clipe. Solte o Parent dele antes');
      const { caminho } = await jsx('projeto');
      if (!caminho) throw new Error('Salve o projeto antes: a imagem do null fica ao lado dele');
      const n = await jsx('nullPor', { seq: s.seq, ids: s.clipes.map((c) => c.id), arquivo: disco.imagem(caminho) });
      try { await elo('ligar', { seq: s.seq, filhos: s.clipes.map((c) => c.id), pai: n.id }); }
      catch (x) { await jsx('nullTira', { seq: s.seq, id: n.id }).catch(() => {}); throw x; }
      await jsx('selecionar', { seq: s.seq, id: n.id }).catch(() => {});
      return 'Null criado na V' + (n.v + 1) + ', movendo ' + q(s.clipes.length, 'clipe', 'clipes');
    }

    const chave = (c) => c.projeto + '|' + c.seq;
    // Uma camada que a pessoa religou não conta.
    async function verCamadas() {
      const c = await jsx('camadas');
      return { pausadas: C.minhas(disco.ler()[chave(c)] || [], c.l).achadas.filter((x) => x.fora).length };
    }
    async function pausar() {
      const c = await jsx('camadas'), vai = C.paraPausar(c.l);
      if (!vai.length) throw new Error(c.l.length ? 'Nenhuma camada de ajuste ligada e com efeito' : 'Esta sequência não tem camada de ajuste');
      const t = disco.ler(), k = chave(c), antes = C.minhas(t[k] || [], c.l).achadas.filter((x) => x.fora);
      // Anotadas antes de desligar: se algo parar no meio, ainda dá para religar.
      t[k] = antes.concat(vai).map(({ id, nome, v, ini, inp }) => ({ id, nome, v, ini, inp }));
      disco.gravar(t);
      await jsx('desligar', { seq: c.seq, ids: vai.map((x) => x.id), fora: true });
      return q(vai.length, 'camada pausada', 'camadas pausadas') + '. Religue antes de exportar';
    }
    async function religar() {
      const c = await jsx('camadas'), t = disco.ler(), k = chave(c), m = C.minhas(t[k] || [], c.l), vai = m.achadas.filter((x) => x.fora);
      if (!vai.length && !m.sumidas.length) throw new Error('Nenhuma camada pausada por aqui');
      if (vai.length) await jsx('desligar', { seq: c.seq, ids: vai.map((x) => x.id), fora: false });
      delete t[k]; disco.gravar(t);
      return q(vai.length, 'camada religada', 'camadas religadas') + (m.sumidas.length ? '. ' + q(m.sumidas.length, 'não foi achada: confira', 'não foram achadas: confira') + ' na timeline' : '');
    }
    return { ancora, voltarAncora, temVolta: () => !!feitas, criarNull, verCamadas, pausar, religar };
  }
  const api = { criar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Ferramentas = api;
})(typeof window !== 'undefined' ? window : globalThis);
