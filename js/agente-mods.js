// Os scripts de cada mod no agente escondido (mods/<id>/agente.js) e os pedidos que as DLLs deixam para eles.
'use strict';
(function (raiz) {
  // Pedido: um arquivo "<comando>-<pid do Premiere>-<número>" na pasta de pedidos.
  const PEDIDO = /^([a-z][a-z-]*)-(\d+)-\d+$/;

  // Grava com outro nome e troca no fim: quem lê nunca pega metade. O Windows recusa a troca enquanto alguém está com o arquivo aberto, e a DLL
  // do mod o lê várias vezes por segundo. Sem insistir, a expressão entrava no clipe e o campo dizia que deu erro: com um leitor no ritmo da DLL, 1 ou 2 em
  // cada 100. Quase sempre solta em até 100 ms; com o processador cheio, como num render, passou de 300 (medido em 02/01/2027).
  // Espera parado, e não por promessa: quem chama conta com o arquivo já no lugar quando a função volta.
  const EM_USO = ['EPERM', 'EACCES', 'EBUSY'];
  function gravar(fs, arquivo, texto, prazo = 2000) {
    fs.writeFileSync(arquivo + '.novo', texto);
    for (const t = Date.now(); ;) try { return fs.renameSync(arquivo + '.novo', arquivo); } catch (e) { if (!EM_USO.includes(e.code) || Date.now() - t >= prazo) throw e; }
  }

  // carregar(id, arquivo): põe um script na página. kit(mod): o que o mod recebe.
  // disco: { nomes(), idade(nome) em ms, texto(nome), apagar(nome) }.
  function criar({ catalogo, carregar, kit, disco, avisa, pulso, prazo = 60000 }) {
    const fabricas = {}, entrou = {}, comandos = {}, vivos = {};
    // Um mod desligado continua com o script na página até o Premiere reabrir: os relógios dele param aqui.
    const relogio = (m) => (ms, f, folga) => pulso.entra({ nome: m.id, vivo: () => !!vivos[m.id], ms, folga, f });

    // Só mods ligados. Um que falha fica de fora sozinho, e não é tentado de novo até reabrir.
    async function iniciar(ligado) {
      for (const m of catalogo) vivos[m.id] = !!ligado(m.id);
      for (const m of catalogo) {
        if (!m.agente || entrou[m.id] || !ligado(m.id)) continue;
        entrou[m.id] = true;
        try {
          for (const a of m.agente) await carregar(m.id, a);
          if (!fabricas[m.id]) throw new Error('agente.js não chamou Agente.mod');
          const c = fabricas[m.id](Object.assign({ relogio: relogio(m) }, kit(m)));
          const repetido = Object.keys(c).find((k) => comandos[k]);
          if (repetido) throw new Error('o pedido "' + repetido + '" já é de outro mod');
          Object.assign(comandos, c);
        } catch (e) { avisa(m.id + ': ' + (e.message || e)); }
      }
    }

    // Quando cada pedido foi visto pela primeira vez. O que chegou enquanto outro era atendido não é velho: a pessoa pediu, e espera.
    const chegou = new Map();
    function anotar() {
      const l = disco.nomes();
      for (const f of chegou.keys()) if (!l.includes(f)) chegou.delete(f);
      for (const f of l) if (PEDIDO.test(f) && !chegou.has(f)) try { chegou.set(f, disco.idade(f)); } catch (e) { /* já foi */ }
      return l;
    }
    // Uma resposta do Premiere que se perde não pode calar os outros mods para sempre: passado o prazo, a fila anda.
    const noPrazo = (p) => { let t; return Promise.race([p, new Promise((_, ruim) => { t = setTimeout(() => ruim(new Error('demorou demais')), prazo); })]).finally(() => clearTimeout(t)); };
    // Um pedido de outro Premiere fica para o agente dele; com muito tempo, o Premiere dele já fechou.
    async function atender(pid, tentar) {
      for (const f of anotar()) {
        const p = PEDIDO.exec(f);
        if (!p) continue;
        let idade, texto;
        try { idade = disco.idade(f); } catch (e) { continue; }
        if (p[2] === pid ? chegou.get(f) >= 15000 : idade >= 2 * prazo) { disco.apagar(f); continue; }
        if (p[2] !== pid) continue;
        if (!comandos[p[1]]) await tentar(); // mod ligado agora há pouco
        const faz = comandos[p[1]];
        if (!faz) continue;
        try { texto = disco.texto(f); disco.apagar(f); } catch (e) { continue; }
        try { await noPrazo(Promise.resolve(faz(texto, idade))); } catch (e) { avisa(p[1] + ': ' + (e.message || e)); }
      }
    }
    return { mod: (id, f) => { fabricas[id] = f; }, iniciar, atender, anotar };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { criar, gravar };
  raiz.AgenteMods = { criar, gravar };
})(typeof window !== 'undefined' ? window : globalThis);
