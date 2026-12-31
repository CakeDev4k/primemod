// Responde à DLL (mod.cpp): os cortes que se podem arrastar e, ao soltar, os keyframes que acompanham a beirada.
'use strict';
Agente.mod('premiere-jl-cut', (A) => {
  const chama = A.script('cortes.jsx', 'thresholdCortes'), liga = (v) => String(v) === 'true' || String(v) === '1';
  const fs = require('fs'), casa = require('path').join(process.env.LOCALAPPDATA, 'ThresholdMods'), listas = ['expressoes.json', 'expressoes-antigas.txt'].map((n) => casa + '\\' + n);
  let vez = 0, selo = '', marcas = [];
  // Os keyframes que uma expressão pôs não são da pessoa, e o mod das Expressões os refaz quando a beirada anda. Mudados de lugar
  // aqui, ele não os reconheceria mais, e o que era da pessoa ficaria perdido. Vai um resumo: [propriedade, primeiro, último, quantos].
  function expressoes() {
    const novo = listas.map((f) => { try { const s = fs.statSync(f); return s.mtimeMs + ' ' + s.size; } catch (e) { return ''; } }).join();
    if (novo === selo) return marcas;
    const ja = {};
    for (const f of listas) try {
      const t = fs.readFileSync(f, 'utf8');
      for (const g of f.endsWith('.txt') ? t.split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch (e) { return []; } }) : JSON.parse(t)) {
        const ts = g.postos.map((p) => Number(p[0]));
        if (ts.length) { const m = [g.alvo, String(ts.reduce((a, b) => Math.min(a, b))), String(ts.reduce((a, b) => Math.max(a, b))), new Set(ts).size]; ja[m.join()] = m; }
      }
    } catch (e) { if (e.code !== 'ENOENT') console.log('jl-cut: ' + e.message); }
    selo = novo;
    return marcas = Object.values(ja);
  }
  // O Premiere termina a edição um pouco depois de o botão subir. Se nada mudou, foi só um clique.
  async function levar(eu) {
    const o = await A.opcoes(), d = { inicio: liga(o.inicio), fim: liga(o.fim), expressoes: expressoes() };
    for (const ms of [40, 120, 300, 600]) { await A.espera(ms); if (eu !== vez || (await chama('depois', d)).mudou) return; }
  }
  return {
    'jl-ver': async (pedido) => {
      const e = await chama('ver');
      if (e.seq) A.escrever('jl-cut-' + A.pid() + '.txt', `${parseInt(pedido, 10) || 0} ${e.fps} ${e.zero} ${e.pula}\n${e.cortes}\n`);
    },
    // "quadro folga": onde o mouse apertou, e quantos quadros cabem na pontaria.
    'jl-antes': async (pedido) => {
      vez++;
      const [quadro, folga] = pedido.trim().split(' ').map(Number);
      if (Number.isFinite(quadro) && Number.isFinite(folga)) await chama('antes', { quadro, folga });
    },
    // Sem esperar: enquanto isso, o agente atende os outros mods.
    'jl-depois': async () => { levar(++vez).catch((e) => console.log('jl-depois: ' + e.message)); },
  };
});
