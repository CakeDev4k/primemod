// Conta à DLL (mod.cpp) que clipes têm vínculo de Parent e onde eles estão. Os vínculos são os do Parenting; aqui só se lê.
//
// selos-<pid>.txt: "<versão> <fps> <zero> <pula>" e, por selo, "<faixa> <início> <fim> <f|p|x> <cor> <filhos> <nome do pai>".
// f é filho, p é pai, x é filho que perdeu o pai. Um clipe no meio da corrente tem os dois.
'use strict';
Agente.mod('premiere-selos-parent', (A) => {
  const chama = A.script('selos.jsx', 'thresholdSelos'), CORES = 8;
  const cores = new Map();  // a cor de um pai não muda quando outro vínculo entra ou sai
  let dito = null, versao = 0, mexeu = 0, olhou = 0, visto = '', adiou = false;

  function corDe(pai) {
    if (!cores.has(pai)) {
      const usadas = new Array(CORES).fill(0);
      for (const c of cores.values()) usadas[c]++;
      cores.set(pai, usadas.indexOf(Math.min(...usadas)));
    }
    return cores.get(pai);
  }
  const limpo = (t) => String(t || '').replace(/[\x00-\x1f]/g, ' ').trim().slice(0, 80);
  function dizer(cabeca, linhas) {
    const t = linhas.length ? cabeca + '\n' + linhas.join('\n') + '\n' : '0 0 0\n';
    if (t === dito) return;
    A.escrever('selos-' + A.pid() + '.txt', `${++versao} ${t}`);
    dito = t;
  }
  async function passo(p) {
    const e = A.parenting ? A.parenting.estado() : {}, ls = (e && e.linhas) || [];
    if (!ls.length) { visto = ''; return dizer('', []); }
    // Cada clipe lido deixa objetos na memória do Premiere. Só lê de novo quando o projeto ou os vínculos mudam, logo depois de um gesto
    // ou, como o histórico às vezes trava, a cada 15 s.
    const aqui = JSON.stringify([p.seq, p.hist, e.seq, ls.map((l) => [l.f, l.p, l.orfao, l.pai])]);
    if (Date.now() - mexeu > 2500 && Date.now() - olhou < (adiou ? 1200 : aqui === visto ? 15000 : 0)) return;
    olhou = Date.now(); visto = ''; adiou = false;
    const ids = [...new Set(ls.flatMap((l) => (l.orfao ? [l.f] : [l.f, l.p])))], r = await chama('onde', { seq: e.seq, ids });
    if (!r.seq) return dizer('', []);
    const lugar = new Map(r.l.map(([i, ...x]) => [ids[i], x.join(' ')])), filhos = new Map(), linhas = [];
    for (const l of ls) {
      if (!l.orfao) filhos.set(l.p, (filhos.get(l.p) || 0) + 1);
      if (lugar.has(l.f)) linhas.push(`${lugar.get(l.f)} ${l.orfao ? 'x' : 'f'} ${l.orfao ? 0 : corDe(l.p)} 0 ${limpo(l.pai)}`);
    }
    for (const [p, n] of filhos) if (lugar.has(p)) linhas.push(`${lugar.get(p)} p ${corDe(p)} ${n} `);
    dizer(`${r.fps} ${r.zero} ${r.pula}`, linhas); visto = aqui; adiou = !!r.adiou;
  }
  A.relogio(250, passo);
  return {
    'selos-mexeu': () => { mexeu = Date.now(); },
    // O mod ligou agora: ele ainda não tem nada para mostrar.
    'selos-tudo': () => { dito = null; mexeu = Date.now(); },
  };
});
