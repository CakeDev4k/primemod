// Âncora, null de controle e pausa das camadas de ajuste, sem tela. o = { host, jsx, elo(cmd, dados), estado(), disco }
//   host: funções de jsx/host.jsx; jsx: de jsx/ferramentas.jsx; elo: pedidos ao Parenting (seguidor.js);
//   nativo: só no 2020, o "Ativar" do menu do Premiere, para o que está escolhido na timeline: { ligado(), trocar() };
//   estado: o dele agora; disco: { ler(), gravar(objeto), imagem(caminho do projeto) }.
'use strict';
(function (raiz) {
  const C = raiz.Contas || require('./ferramentas-contas.js'), P = raiz.Parenting || require('./parenting.js');
  const q = (n, um, mais) => n + ' ' + (n === 1 ? um : mais);

  function criar({ host, jsx, elo, estado, disco, nativo, espera = (ms) => new Promise((f) => setTimeout(f, ms)) }) {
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
      const s = await escolhidos(50, 'Selecione na timeline os clipes que vão mudar'), itens = [];
      await semFilhos(s.seq, s.clipes);
      // Tudo é lido e conferido antes de mudar o primeiro.
      for (const k of s.clipes) {
        const c = (await host('parClipe', { seq: s.seq, id: k.id, filho: true })).clipe;
        if (!c) throw new Error('"' + k.nome + '" sumiu');
        if (c.pixel && !/^1(\.0+)?(:1)?$/.test(c.pixel.replace(/\s/g, ''))) throw new Error('A sequência não tem pixel quadrado');
        const [w, h] = P.quadro(c);
        itens.push({ id: k.id, ...C.ancora(await jsx('ancLer', { seq: s.seq, id: k.id }), w, h, fx, fy) });
      }
      if ((await jsx('ancPor', { seq: s.seq, itens })).torto) throw new Error('O Premiere mudou a animação do clipe no caminho. Desfiz a mudança');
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

    const chave = (c) => c.projeto.replace(/^\\\\\?\\/, '') + '|' + c.seq;
    // Depois de "Salvar como", o projeto tem outro caminho e as camadas continuam desligadas: sem isto elas ficariam esquecidas, e a
    // exportação sairia sem os efeitos.
    const anotadas = (t, c) => t[chave(c)] || t[c.projeto + '|' + c.seq] || t[Object.keys(t).reverse().find((k) => k.endsWith('|' + c.seq))] || [];
    // Uma camada que a pessoa religou não conta.
    // No 2020 só se descobre escolhendo cada uma, e isto é perguntado de tempos em tempos: vale a anotação.
    async function verCamadas() {
      const c = await jsx('camadas');
      return { pausadas: C.minhas(anotadas(disco.ler(), c), c.l).achadas.filter((x) => x.fora !== false).length };
    }
    // O script do 2020 não lê nem muda se um clipe está ligado. O menu do Premiere faz as duas coisas, com o que está escolhido: a escolha
    // da pessoa volta no fim. As camadas trocam todas juntas, num Ctrl+Z só.
    async function comEscolha(c, f) {
      if (c.sabe) return f();
      const { ids } = await jsx('escolhidos', { seq: c.seq });
      try { return await f(); } finally { await jsx('escolher', { seq: c.seq, ids }).catch(() => {}); }
    }
    const escolher = (c, l) => jsx('escolher', { seq: c.seq, ids: l.map((x) => x.id) });
    async function olhar(c, l) { if (!c.sabe) for (const x of l) { await escolher(c, [x]); const v = await nativo.ligado(); x.fora = v === null ? null : !v; } }
    async function desligar(c, l, fora) {
      if (c.sabe) {
        const ids = l.map((x) => x.id), pede = async (v) => (await jsx('desligar', { seq: c.seq, ids, fora: v })).n >= ids.length, antes = (await host('pulso')).hist, deu = await pede(fora);
        if (!deu || !nativo || (await host('pulso')).hist !== antes) return deu;
        // No 24.0 a mudança do script não entra no histórico: o Ctrl+Z desfaria outra coisa da pessoa, e as camadas continuariam pausadas.
        // Volta atrás e usa o menu, que entra. Sem menu, vale o script.
        await pede(!fora);
        const era = await jsx('escolhidos', { seq: c.seq });
        try {
          await escolher(c, l);
          await nativo.trocar();
          for (let i = 0; i < 60; i++) { await espera(50); if ((await jsx('camadas')).l.filter((x) => ids.includes(x.id) && x.fora === fora).length === ids.length) return true; }
        } catch (e) { /* o script resolve */ } finally { await jsx('escolher', { seq: c.seq, ids: era.ids }).catch(() => {}); }
        return pede(fora);
      }
      await escolher(c, l);
      const { hist } = await host('pulso');
      await nativo.trocar();
      for (let i = 0; i < 60; i++) { await espera(50); if ((await host('pulso')).hist !== hist) return true; }
      return false;
    }
    async function pausar() {
      const c = await jsx('camadas');
      return comEscolha(c, () => pausarEstas(c));
    }
    async function pausarEstas(c) {
      await olhar(c, C.paraPausar(c.l));
      const vai = C.paraPausar(c.l).filter((x) => x.fora === false);
      if (!vai.length) throw new Error(c.l.length ? 'Nenhuma camada de ajuste ligada e com efeito' : 'Esta sequência não tem camada de ajuste');
      const t = disco.ler(), k = chave(c), era = t[k], antes = C.minhas(anotadas(t, c), c.l).achadas.filter((x) => x.fora !== false);
      // Anotadas antes de desligar: se algo parar no meio, ainda dá para religar.
      t[k] = antes.concat(vai).map(({ id, nome, v, ini, inp }) => ({ id, nome, v, ini, inp }));
      disco.gravar(t);
      if (!(await desligar(c, vai, true)) && !c.sabe) {
        // Lá a anotação é a única prova: ficando, o menu diria que há camadas pausadas.
        if (era) t[k] = era; else delete t[k];
        disco.gravar(t);
        throw new Error('O Premiere recusou');
      }
      return q(vai.length, 'camada de ajuste pausada', 'camadas de ajuste pausadas');
    }
    async function religar() {
      const c = await jsx('camadas');
      return comEscolha(c, () => religarEstas(c));
    }
    async function religarEstas(c) {
      const t = disco.ler(), k = chave(c), m = C.minhas(anotadas(t, c), c.l);
      await olhar(c, m.achadas);
      const vai = m.achadas.filter((x) => x.fora);
      if (!vai.length && !m.sumidas.length && (c.sabe || !m.achadas.length)) {
        // A pessoa já religou todas: a anotação velha faria uma que ela desligasse depois contar como pausada por aqui.
        if (m.achadas.length) { delete t[k]; delete t[c.projeto + '|' + c.seq]; disco.gravar(t); }
        throw new Error('Nenhuma camada pausada por aqui');
      }
      // A anotação só sai com todas ligadas: sem ela, não haveria como lembrar das que ficaram.
      if ((vai.length && !(await desligar(c, vai, false))) || m.achadas.some((x) => x.fora === null)) throw new Error('Nem todas as camadas religaram. Veja se a faixa está travada');
      delete t[k]; delete t[c.projeto + '|' + c.seq]; disco.gravar(t);
      return q(vai.length, 'camada de ajuste religada', 'camadas de ajuste religadas') + (m.sumidas.length ? '. ' + q(m.sumidas.length, 'não foi achada: confira', 'não foram achadas: confira') + ' na timeline' : '');
    }
    return { ancora, criarNull, verCamadas, pausar, religar };
  }
  const api = { criar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Ferramentas = api;
})(typeof window !== 'undefined' ? window : globalThis);
