// Conta à DLL (mod.cpp) os clipes da sequência aberta e onde está a agulha, e leva a agulha aonde a pessoa clicou.
'use strict';
Agente.mod('premiere-minimapa', (A) => {
  const chama = A.script('clipes.jsx', 'thresholdMinimapa');
  const falhou = (e) => console.log('minimapa: ' + e.message);
  const fs = require('fs'), alvo = require('path').join(process.env.LOCALAPPDATA, 'ThresholdMods', 'minimapa-alvo-' + A.pid() + '.txt');
  let seguindo = false, ultimo = '', onde = null, antes = null;
  let seq = null, resumo = '', versao = 0, sujo = 0, livre = 0, dito = '', hist = -1;
  let inteiro = null, chave = '', conferiu = 0;  // o último estado perguntado, e em que ponto do projeto

  const resumir = (e) => [e.conta, e.fim, e.zero, e.pula].join(' ');
  async function lerTudo(e) {
    const ini = Date.now();
    let t = '', r;
    await chama('comecar');
    do { r = await chama('ler'); t += r.texto; if (r.falta) await A.espera(40); } while (r.falta);
    if (r.trocou) return;
    A.escrever('minimapa-' + A.pid() + '.txt', `${++versao} ${e.fps} ${e.fim} ${e.zero} ${e.pula}\n${t}`);
    seq = e.seq; resumo = resumir(e);
    // Sequência enorme demora a ler: o descanso cresce junto, e o Premiere fica com a maior parte do tempo.
    livre = Date.now() + 4 * (Date.now() - ini);
  }
  async function passo(p) {
    if (seguindo) return;
    const aqui = p.seq + '|' + p.hist;
    let e = inteiro;
    // Só a agulha andou: o relógio dos mods já trouxe onde ela está. A cada 15 s pergunta assim mesmo: o histórico às vezes trava.
    if (e && !sujo && chave === aqui && Date.now() - conferiu < 15000 && resumo === resumir(e)) e = { ...e, agulha: Math.round(Number(p.agulha) / e.tb), hora: p.hora };
    else {
      e = await chama('estado');
      if (seguindo) return;  // lida antes de a mão pegar a agulha: já não vale
      inteiro = e; chave = aqui; conferiu = Date.now();
    }
    if (!e.seq) {
      if (seq !== '') { seq = ''; A.escrever('minimapa-' + A.pid() + '.txt', `${++versao} 0 0 0 0\n`); }
      return;
    }
    const agora = Date.now(), outra = e.seq !== seq;
    // Um atalho trocado pela pessoa ou um script também edita, e a DLL não sabe: o histórico sabe.
    if (e.hist !== hist) { if (hist >= 0) sujo = agora; hist = e.hist; }
    if (outra || (agora >= livre && (resumo !== resumir(e) || (sujo && agora - sujo > 350)))) { sujo = 0; await lerTudo(e); }
    // Parou: conta mais uma vez, e é por essa leitura igual que a DLL sabe que parou.
    const d = `${versao} ${e.agulha}`;
    if (d !== dito || onde !== e.agulha) A.escrever('minimapa-agulha-' + A.pid() + '.txt', `${d} ${e.hora}\n`);
    onde = e.agulha === antes ? e.agulha : null; antes = e.agulha; dito = d;
  }
  // A mão está levando a agulha: a DLL deixa no arquivo o último lugar, e a agulha vai a ele, e ao seguinte, sem esperar outro
  // pedido, até a linha dizer que a mão soltou.
  async function seguir() {
    if (seguindo) return;
    seguindo = true;
    try {
      let visto = Date.now();
      while (Date.now() - visto < 120000) {
        let t = '';
        try { t = fs.readFileSync(alvo, 'utf8'); } catch (e) { /* a DLL está escrevendo */ }
        const m = /^\d+ (\d+) (fim|\.)\n$/.exec(t);
        if (m && t !== ultimo) { ultimo = t; visto = Date.now(); await chama('ir', { quadro: Number(m[1]) }); }
        else await A.espera(Date.now() - visto < 1000 ? 8 : 40);
        if (m && m[2] === 'fim' && t === ultimo) break;
      }
    } finally { seguindo = false; dito = ''; onde = antes = null; }
  }
  A.relogio(300, passo);
  return {
    'minimapa-mudou': () => { sujo = Date.now(); },
    // O mod ligou agora: ele ainda não tem nada para mostrar.
    'minimapa-tudo': () => { seq = null; dito = ''; },
    // Sem esperar: um arrasto comprido prenderia os pedidos dos outros mods.
    'minimapa-seguir': () => { seguir().catch(falhou); },
  };
});
