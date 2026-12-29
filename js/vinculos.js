// A tela do Parenting. Quem liga, solta e acompanha é o agente (seguidor.js).
'use strict';
(function () {
  const { el, dica, recado, host, $ } = Base;
  let pai = null, ocupado = false, E = { pronto: false, linhas: [] };

  function desenhar() {
    $('#pai').textContent = pai ? pai.nome : 'Nenhum';
    $('#escolher').textContent = pai ? 'Trocar' : 'Usar o selecionado';
    $('#atualizar').disabled = !E.pronto || ocupado; $('#vincular').disabled = !E.pronto || !pai || ocupado; $('#escolher').disabled = !E.pronto || ocupado;
    const c = $('#lista');
    c.textContent = '';
    for (const v of E.linhas) {
      const a = el('article', 'mod'), t = el('div', 'topo'), n = el('div', 'cresce'), b = el('button', 'menor', 'Soltar');
      n.append(el('b', '', v.nome), el('small', '', 'segue ' + v.pai));
      b.disabled = ocupado; b.onclick = () => fazer(() => soltar(v));
      t.append(n, b); a.append(t);
      if (v.aviso) a.append(el('p', 'aviso', v.aviso));
      c.append(a);
    }
    $('#sem').hidden = E.linhas.length > 0;
  }
  let antes = '';
  function chegou(e) {
    const t = JSON.stringify(e);
    if (t === antes) return;
    antes = t;
    const ruim = e.falta || e.problema, era = E.falta || E.problema;
    if (pai && e.seq && pai.seq !== e.seq) pai = null;
    E = e;
    if (ruim !== era && !ocupado) recado(ruim, 'ruim');
    desenhar();
  }
  const pede = Elo.chamar(chegou);

  async function fazer(f) {
    if (ocupado) return;
    ocupado = true; desenhar(); recado('Trabalhando…');
    try { recado(await f(), 'bom'); } catch (e) { recado(e.message, 'ruim'); }
    ocupado = false; desenhar();
  }
  async function vincular() {
    const r = await host('parSelecao'), filhos = r.clipes.filter((k) => k.id !== pai.id);
    if (r.seq !== pai.seq) throw new Error('A sequência mudou. Escolha o clipe pai de novo');
    if (!filhos.length) throw new Error('Selecione na timeline os clipes que vão seguir');
    await pede('ligar', { seq: r.seq, filhos: filhos.map((k) => k.id), pai: pai.id });
    return filhos.length === 1 ? '1 clipe vinculado' : filhos.length + ' clipes vinculados';
  }
  async function soltar(v) {
    const r = await pede('soltar', { seq: E.seq, f: v.f });
    return r.mexido ? 'Vínculo solto. O Transform que você mudou ficou no clipe' : 'O clipe voltou ao movimento dele';
  }
  $('#escolher').onclick = () => fazer(async () => {
    const r = await host('parSelecao');
    if (r.clipes.length !== 1) throw new Error('Selecione um clipe só para ser o pai');
    pai = Object.assign({ seq: r.seq }, r.clipes[0]);
    return 'Agora selecione os clipes que vão seguir';
  });
  $('#atualizar').onclick = () => fazer(async () => (await pede('atualizar', {})).texto);
  $('#vincular').onclick = () => fazer(vincular);

  // O agente avisa quando algo muda; perguntar de novo cobre o painel que abriu antes dele.
  (async () => {
    desenhar();
    for (let mudo = 0; ;) {
      try { chegou(await pede('estado', {}, 5000)); mudo = 0; } catch (e) { if (++mudo > 1) { antes = ''; chegou({ pronto: false, falta: e.message, linhas: [] }); } }
      await new Promise((f) => setTimeout(f, E.pronto ? 5000 : 1500));
    }
  })();
  $('h3').append(dica('Os filhos acompanham sozinhos quando você muda o pai, mesmo com este painel fechado. O movimento herdado fica num efeito Transform do filho, e o vínculo é salvo no projeto'));
})();
