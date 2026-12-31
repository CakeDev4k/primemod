// Cuida dos vínculos enquanto o Premiere está aberto. Vive no agente escondido, e só
// nele: dois relógios regravando a mesma sequência apagariam o refazer um do outro.
// A linha Parent do gráfico e o painel Parenting (só no Mac) são duas telas disto aqui.
//
// O laço (escolher o pai arrastando até o clipe) segue o da Sinuosa, de Felix
// (FelyxArk), Apache 2.0: cada parada do mouse vira um clique na timeline, e quem
// ficou selecionado é o clipe que estava embaixo. Ver AVISOS.md.
'use strict';
(function (raiz) {
  const V = raiz.Vinculo || require('./vinculo.js'), P = raiz.Parenting || require('./parenting.js');
  const MAC = typeof process !== 'undefined' && process.platform === 'darwin';
  const FALTA = 'Falta o gravador do Parenting. Feche o Premiere e abra ' + (MAC ? 'gravador.ccx' : 'instalar-gravador.cmd') + ', na pasta da extensão';
  const MUITOS = 300;
  const LAMINA = 'Pegue a ferramenta de seleção (V) para ligar arrastando';

  // o = { host, pede, espera, avisa(o que mudou), alerta(linha para o aviso na tela do Premiere) }
  function criar({ host, pede, espera, avisa, agora, alerta }) {
    agora = agora || Date.now;
    const X = P.criar({ host, pede, espera }), rel = P.relogio();
    let pronto = false, tentou = -1e9, falta = '', problema = '', erros = new Map(), linhas = [], seq = '';
    // O número do histórico pode travar: visto é o último estado.
    let visto = null, mudo = false, ronda = 0, custo = 0;
    let ritmo = () => 150; // de quanto em quanto tempo olhar, com vínculos na sequência
    let falhas = 0, descansa = 0; // erros seguidos do relógio, e até quando ele espera
    // filho: o clipe selecionado. Com vários é um nome inventado ("+1", "+2"...) que o gráfico
    // só devolve, e os de verdade ficam em grupo.
    let filho = '', grupo = [], voltas = 0, copia = false, qual = '', nota = null, laco = null, fechou = false;
    let perda = null, avisos = 0; // o último aviso de clipe vinculado que saiu da timeline
    const rotulo = (k) => k.nome + ' · V' + (k.v + 1);

    // Um de cada vez: o relógio e os pedidos leem e gravam a mesma sequência.
    let fila = Promise.resolve();
    const vez = (f) => { const r = fila.then(f); fila = r.catch(() => {}); return r; };

    function estado() {
      return { pronto, falta, problema, seq, linhas: linhas.map((l) => Object.assign({}, l, { aviso: l.aviso || erros.get(l.f) || '' })) };
    }
    // Uma linha com tabulação, que o gráfico entende. ok = 0 deixa a linha apagada.
    function linha() {
      const l = linhas.find((x) => x.f === filho), limpo = (t) => String(t).replace(/[\t\r\n]/g, ' ');
      if (grupo.length > 1) {
        const ls = grupo.map((f) => linhas.find((x) => x.f === f)), tem = ls.filter(Boolean), um = tem.length === grupo.length && tem.every((x) => x.p === tem[0].p);
        const ruim = tem.map((x) => [x, x.aviso || erros.get(x.f)]).find((x) => x[1]), muitos = grupo.length > MUITOS;
        const n = !pronto ? falta : muitos ? 'Selecione até ' + MUITOS + ' clipes' : nota && nota.f === filho && nota.ate > agora() ? nota.t : ruim ? ruim[0].nome + ': ' + ruim[1] : problema || grupo.length + ' clipes selecionados';
        return ['F', pronto && !muitos ? 1 : 0, filho, um ? tem[0].p : tem.length ? '-' : '', um ? limpo(tem[0].pai) : tem.length ? 'Vários' : '', limpo(n)].join('\t');
      }
      const n = !pronto ? falta : nota && nota.f === filho && nota.ate > agora() ? nota.t : l ? l.aviso || erros.get(filho) || problema : copia ? 'Cópia: escolha o pai para ela acompanhar' : problema;
      return ['F', pronto && filho ? 1 : 0, filho, l ? l.p : copia ? '-' : '', l ? limpo(l.pai) : copia ? 'Movimento copiado' : '', limpo(n), l ? limpo(qual) : ''].join('\t');
    }
    const diz = (t, ms) => {
      const eu = nota = t ? { f: filho, t, ate: agora() + (ms || 6000) } : null;
      avisa();
      if (eu) espera(eu.ate - agora() + 50).then(() => { if (nota === eu) { nota = null; avisa(); } });
    };

    async function preparar() {
      if (pronto || fechou || agora() - tentou < 5000) return pronto;
      tentou = agora();
      try { await pede('oi', {}, 3000); pronto = true; falta = ''; } catch (e) { falta = FALTA; }
      avisa();
      return pronto;
    }
    async function listar() {
      linhas = X.seq() ? await X.listar() : [];
      // Acabou de ser ligado: qual Transform é o dele, para o gráfico travar.
      if (!laco && !varios() && !qual && linhas.some((l) => l.f === filho)) await selecao();
      avisa();
    }

    // De quem a linha está falando: os clipes selecionados.
    function escolhidos(k) {
      const ids = k.map((x) => x.id);
      if (ids.length < 2) filho = ids[0] || '';
      else if (grupo.join() !== ids.join()) filho = '+' + ++voltas;
      grupo = ids; copia = k.length === 1 && !!k[0].copia; qual = k.length === 1 && k[0].qual || '';
      avisa();
    }
    async function selecao() {
      if (laco) return;
      let k = [];
      try { k = (await host('parSelecao', { max: MUITOS + 1 })).clipes; } catch (e) { /* sem sequência aberta */ }
      if (!laco) escolhidos(k);
    }
    const varios = () => grupo.length > 1;

    // Um clipe vinculado saiu da timeline (apagado, recortado, aninhado). O Premiere não avisa antes: conto logo depois.
    const nomes = (l) => { const n = [...new Set(l)].map((x) => '"' + x + '"'); return n.length < 3 ? n.join(' e ') : n[0] + ', ' + n[1] + ' e mais ' + (n.length - 2); };
    // botao: 0 nenhum, 1 Desfazer, 2 Religar.
    const recado = (botao, titulo, detalhe, tipo) => { perda = null; return ['X', ++avisos, botao, titulo, detalhe].concat(tipo || []).map((t) => String(t).replace(/[\t\r\n]/g, ' ')).join('\t'); };
    function alertar(volta, titulo, detalhe) {
      const l = recado(volta ? 1 : 0, titulo, detalhe);
      if (alerta) alerta(l);
      return avisos;
    }
    function calar() { if (perda) { perda = null; if (alerta) alerta('X\t0'); } }
    async function perdas(era, antes, hist, preso) {
      const orfaos = era.filter((x) => !x.orfao && linhas.some((l) => l.f === x.f && l.orfao));
      let foram = [];
      if (!orfaos.length && visto.clipes < antes.clipes) {
        const l = era.filter((x) => !linhas.some((y) => y.f === x.f));
        if (l.length) { const o = (await host('parOnde', { seq, ids: l.map((x) => x.f) })).l; foram = l.filter((_, i) => !o[i]); }
      }
      const l = orfaos.length ? orfaos : foram;
      if (!l.length) return;
      const pais = nomes(l.map((x) => x.pai)), filhos = nomes(l.map((x) => x.nome)), um = l.length === 1, umPai = new Set(l.map((x) => x.p)).size === 1;
      const n = orfaos.length ? alertar(!preso, pais + (umPai ? ' saiu da timeline e era pai de ' : ' saíram da timeline e eram pais de ') + (um ? '1 clipe' : l.length + ' clipes'), filhos + (um ? ' fica com o movimento que tinha, sem pai' : ' ficam com o movimento que tinham, sem pai'))
        : alertar(!preso, filhos + (um ? ' saiu da timeline' : ' saíram da timeline'), (um ? 'Seguia ' : 'Seguiam ') + pais);
      perda = preso ? null : { n, seq, hist, antes: antes.hist, ids: [...new Set(l.map((x) => (orfaos.length ? x.p : x.f)))] };
    }
    // O botão Desfazer do aviso: volta passo a passo só até os clipes reaparecerem.
    const desfazer = (n) => vez(async () => {
      const p = perda;
      if (!p || p.n !== n) return;
      perda = null;
      let e = await host('parEstado');
      if (e.seq !== p.seq || e.hist !== p.hist) { alertar(false, 'Você já fez outra edição depois', 'Use o Ctrl+Z do Premiere para voltar até o clipe'); return; }
      while (e.hist > p.antes) {
        const h = e.hist;
        await X.voltarAte(h - 1);
        e = await host('parEstado');
        if (e.hist >= h || (await host('parOnde', { seq: p.seq, ids: p.ids })).l.every(Boolean)) break;
      }
    });

    async function passo() {
      if (laco || !pronto || agora() < descansa) return;
      try {
        // folga: de quanto em quanto tempo contar os clipes sem o histórico ter andado (host.jsx).
        const e = await host('parEstado', { folga: linhas.length ? 3000 : 15000 });
        if (e.seq !== seq) { calar(); seq = e.seq; linhas = []; erros = new Map(); }
        else if (perda && e.hist < perda.hist) calar(); // a pessoa mesma desfez
        if (!e.seq) { rel.outraVez(); X.fechou(); avisa(); return; }
        const r = rel.ve(e), mesma = visto && visto.seq === e.seq, parado = mesma && visto.hist === e.hist;
        if (!parado) mudo = false;
        else if (visto.clipes !== e.clipes) mudo = true;
        const antes = mesma && e.hist >= visto.hist ? visto : null, era = linhas;
        visto = e;
        // Nada andou: de vez em quando confere assim mesmo. Com o número travado, sem parar.
        const olha = parado && (mudo || linhas.length) && agora() - ronda >= Math.max(mudo ? 400 : 3000, custo * (mudo ? 8 : 30));
        if (!r.mudou && !olha) return;
        if (r.refaz || mudo || olha) {
          const t = agora(), f = await X.refazer(e.seq, r.varre, r.voltando, { mudo, ronda: olha ? e.hist : null, leve: r.mudou && !r.varre && !r.voltando && !mudo && !olha });
          ronda = agora(); custo = ronda - t;
          erros = f.erros; mudo = !!f.mudo || (mudo && parado);
          if (f.denovo) rel.outraVez();
          if (f.n) { rel.gravou(f.ate); visto = Object.assign({}, e, { hist: f.ate }); }
          if (!r.mudou && !f.n && !mudo && !problema) return;
        } else { X.esquecer(); await X.recarregar(e.seq); erros = new Map(); }
        problema = ''; falhas = 0;
        await listar();
        if (antes && era.length) await perdas(era, antes, visto.hist, mudo || e.hist === antes.hist);
      } catch (e) {
        // Cada tentativa que falha pode gravar e desfazer, e isso apaga o que a pessoa podia refazer: a pausa cresce até 1 minuto. Fora
        // da fila, para não segurar quem liga ou solta um vínculo.
        rel.outraVez(); problema = e.message; avisa();
        descansa = agora() + Math.min(60000, 2000 * 2 ** falhas++);
      }
    }
    // Com vínculo na sequência o filho acompanha logo; sem nenhum, só confere de vez em quando.
    async function viver() {
      while (!fechou) {
        // O gravador pode acordar depois do agente: tenta de novo sozinho (preparar segura em 5 s).
        if (!pronto) { await preparar(); await espera(500); }
        else { await vez(passo); await espera(linhas.length ? ritmo() : 1200); }
      }
    }

    async function ligar(s, filhos, pai, junto) {
      if (!await preparar()) throw new Error(falta || 'O gravador ainda está abrindo. Tente de novo');
      return vez(async () => { try { const r = await X.ligar(s, filhos, pai, junto); problema = ''; return r; } finally { await listar().catch(() => {}); } });
    }
    async function soltar(s, f) {
      if (!await preparar()) throw new Error(falta || 'O gravador ainda está abrindo. Tente de novo');
      return vez(async () => { try { const r = await X.soltar(s, f); for (const x of [].concat(f)) { erros.delete(x); if (x === filho) copia = false; } return r; } finally { await listar().catch(() => {}); } });
    }

    // Devolve o recado para a pessoa.
    async function atualizar() {
      if (!await preparar()) throw new Error(falta || 'O gravador ainda está abrindo. Tente de novo');
      return vez(async () => {
        try {
          const s = (await host('parEstado')).seq;
          if (!s) throw new Error('Abra uma sequência');
          const r = await X.atualizar(s), t = [], q = (n, um, mais) => n + ' ' + (n === 1 ? um : mais);
          erros = r.erros; problema = '';
          if (r.novos) t.push(q(r.novos, 'clipe religado', 'clipes religados'));
          else if (r.n) t.push(q(r.n, 'clipe atualizado', 'clipes atualizados'));
          if (r.erros.size) t.push(r.erros.size + ' de fora: ' + [...r.erros.values()][0]);
          if (r.soltos) t.push(q(r.soltos, 'cópia sem pai: escolha o pai dela', 'cópias sem pai: escolha o pai delas'));
          return t.join('. ') || (r.total ? 'Tudo já segue o pai certo' : 'Nenhum vínculo nesta sequência');
        } finally { await listar().catch(() => {}); }
      });
    }

    // ---------------------------------------------------------------- a linha do gráfico

    // Clipes que aparecem ao mesmo tempo que o filho e não o seguem. Com vários filhos, basta servir a um.
    async function pais(fs) {
      const r = await host('parLista', { ids: fs });
      if (r.seq !== X.seq()) await vez(async () => { X.esquecer(); await X.carregar(r.seq); });
      return { seq: r.seq, todos: r.l, l: r.l.filter((k) => fs.some((f) => !V.circulo(X.vinculos(), f, k.id))) };
    }
    const quantos = (k, fs) => rotulo(k) + (k.n < fs.length ? ' (' + k.n + ' de ' + fs.length + ')' : '');
    async function escolher(f, pai) {
      if (f !== filho) return;
      const fs = grupo.slice(), junto = fs.length > 1;
      if (fs.length > MUITOS) return;
      try {
        diz(pai ? 'Ligando…' : 'Soltando…', 60000);
        const s = (await host('parEstado')).seq, r = pai ? await ligar(s, fs, pai, junto) : await soltar(s, junto ? fs : f);
        if (junto && pai && r.fora.length) diz(r.n + ' ligados, ' + r.fora.length + ' de fora: ' + r.fora[0][1], 15000);
        else if (junto && pai) diz(r.n + ' clipes ligados');
        else diz(r && r.mexido ? 'O Transform que você mudou ficou no clipe' : '');
      } catch (e) { diz(e.message); }
    }

    function comecar(f, responde) {
      if (laco || !pronto || !f || f !== filho) { responde('W\t0\t2\t'); return; }
      const eu = laco = { f, fs: grupo, n: 0, fim: false };
      // Se o gráfico sumir no meio, a seleção da pessoa volta mesmo assim.
      eu.pronto = vez(async () => {
        // Trocar um grupo de clipes por outro nem sempre avisa o gráfico: vale o que está selecionado agora.
        if (varios()) { const k = (await host('parSelecao')).clipes; if (k.length) { escolhidos(k); eu.f = filho; eu.fs = grupo; if (nota) nota.f = filho; } }
        if (grupo.length > MUITOS) throw new Error('Selecione até ' + MUITOS + ' clipes');
        eu.g = await host('parGuarda'); if (!eu.fim) responde('W\t0\t0\t');
      })
        .then(async () => { const p = await pais(eu.fs); eu.seq = p.seq; eu.l = new Map(p.l.map((k) => [k.id, k])); eu.todos = new Set(p.todos.map((k) => k.id)); });
      eu.pronto.catch((e) => { responde('W\t0\t2\t'); largar(eu, e.message); });
      espera(65000).then(() => { if (laco === eu) largar(eu, ''); });
      diz('Solte em cima do clipe pai', 65000);
    }
    // Quem está selecionado agora, e se serve de pai. Uma lâmina corta em vez de selecionar: o histórico sobe.
    async function olhar(eu) {
      if ((await host('parEstado')).hist > eu.g.hist) return { corte: true };
      const k = (await host('parSelecao')).clipes;
      if (!k.length) return {};
      // Clicar num clipe que já fazia parte da seleção pode deixar todos selecionados.
      if (k.length > 1 && k.length === eu.fs.length && k.every((x) => eu.fs.includes(x.id))) return { nao: 'Solte em outro clipe, fora dos selecionados', eu: true };
      if (k.length > 1) return { nao: 'Este clipe está num grupo. Escolha pela lista' };
      const id = k[0].id, q = eu.l.get(id);
      if (id === eu.f) return { nao: 'Solte em outro clipe, não nele mesmo', eu: true };
      if (eu.fs.includes(id)) return { nao: 'Solte em outro clipe, fora dos selecionados' };
      if (q) return { id, nome: quantos(q, eu.fs) };
      return { nao: eu.todos.has(id) ? 'Este clipe já segue o que você quer ligar' : eu.fs.length > 1 ? 'O pai precisa aparecer ao mesmo tempo que os selecionados' : 'O pai precisa aparecer ao mesmo tempo que este clipe' };
    }
    async function largar(eu, t, pai) {
      if (eu.fim) return;
      eu.fim = true;
      try { if (eu.g) await host('parVolta'); } catch (e) { /* a sequência fechou */ }
      laco = null; diz(t);
      if (pai) await escolher(eu.f, pai);
      else await selecao();
    }
    async function cortou(eu) { await X.voltarAte(eu.g.hist); await largar(eu, LAMINA); }
    // O mouse parou em cima de algo e o gráfico clicou ali. Lê algumas vezes: o clique pode ainda estar na fila do Premiere.
    async function passou(n, responde) {
      const eu = laco;
      if (!eu) return;
      eu.n = n;
      try {
        await eu.pronto;
        for (let i = 0, visto = ''; i < 4 && eu.n === n && !eu.fim; i++) {
          const v = await olhar(eu);
          if (eu.n !== n || eu.fim) return;
          if (v.corte) { responde(['W', n, 2, ''].join('\t')); return await cortou(eu); }
          const t = [v.id ? 1 : 0, (v.nome || v.nao || '').replace(/[\t\r\n]/g, ' ')].join('\t');
          if (t !== visto) { visto = t; responde('W\t' + n + '\t' + t); }
          await espera(35);
        }
      } catch (e) { await largar(eu, e.message); }
    }
    async function soltou(n) {
      const eu = laco;
      if (!eu) return;
      eu.n = n + 0.5; // cala a leitura do passeio
      try {
        await eu.pronto;
        // Vale a resposta que se repete. "Nele mesmo" pode ser só a seleção de antes do clique.
        let a = await olhar(eu);
        for (let i = 0; i < 10 && !a.corte; i++) {
          await espera(40);
          const b = await olhar(eu), igual = JSON.stringify(a) === JSON.stringify(b);
          a = b;
          if (igual && (b.id || (b.nao && !b.eu))) break;
        }
        if (a.corte) return await cortou(eu);
        await largar(eu, a.nao || (a.id ? '' : 'Solte em cima de um clipe da timeline'), a.id);
      } catch (e) { await largar(eu, e.message); }
    }
    async function desistir(motivo) {
      const eu = laco;
      if (!eu) return;
      eu.n = -1;
      await eu.pronto.catch(() => {});
      await largar(eu, ['', 'Solte em cima de um clipe da timeline', 'Não achei a timeline. Escolha pela lista', 'Arraste até o clipe pai na timeline'][motivo] || '');
    }

    // Pedidos do gráfico, todos começados por P.
    async function pedido(l, responde) {
      const c = l.split('\t');
      if (c[0] === 'PL') {
        try {
          if (varios()) await selecao();
          if (!filho || grupo.length > MUITOS) return;
          const f = varios() ? filho : c[1], fs = varios() ? grupo : [f], r = await pais(fs);
          // O menu mostra até 200: com vários, primeiro quem serve a mais clipes.
          if (fs.length > 1) r.l.sort((a, b) => b.n - a.n);
          responde(['M\t' + f].concat(r.l.slice(0, 200).map((k) => ['O', k.id, quantos(k, fs).replace(/[\t\r\n]/g, ' ')].join('\t'))).join('\n'));
        } catch (e) { diz(e.message); }
      } else if (c[0] === 'PR') { diz('Atualizando…', 60000); try { diz(await atualizar(), 12000); } catch (e) { diz(e.message); }
      } else if (c[0] === 'PS') await escolher(c[1], c[2] || '');
      else if (c[0] === 'PI') comecar(c[1], responde);
      else if (c[0] === 'PC') await passou(Number(c[1]), responde);
      else if (c[0] === 'PF') await soltou(Number(c[1]));
      else if (c[0] === 'PU') await desfazer(Number(c[1]));
      else if (c[0] === 'PX') await desistir(Number(c[1]) || 0);
    }

    return { ritmo: (f) => { ritmo = f; }, recado, viver, passo: () => vez(passo), preparar, selecao, linha, estado, pedido, ligar, soltar, atualizar,
      versaoVelha() { fechou = true; falta = 'O Parenting precisa do Premiere 25.6 ou mais novo'; }, fechar() { fechou = true; } };
  }

  const api = { criar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Seguidor = api;
})(typeof window !== 'undefined' ? window : globalThis);
