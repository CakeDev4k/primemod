// Gravador do Parenting: plugin UXP sem painel, carregado junto com o Premiere.
//
// Existe porque só a API UXP grava numa transação, com Ctrl+Z, e guarda dados na
// sequência. O painel deixa um pedido numa pasta do usuário e este arquivo responde.
// Só existem os três comandos do fim; nenhum mexe em Movimento.
//
// Baseado no motor da Sinuosa, de Felix (FelyxArk), Apache 2.0. Ver AVISOS.md.
const ppro = require('premierepro'), fs = require('fs'), os = require('os');
const VERSAO = '0.1.3', CHAVE = 'threshold.parenting', EFEITO = 'AE.ADBE Geometry2';
// Parâmetros do Transform, pela posição.
const UNIFORME = 2, MARCA = 6, CAMPOS = [['pos', 1], ['esc', 3], ['rot', 7]];
// No Mac a pasta do usuário começa por barra; no Windows, pela letra do disco. Mudou aqui, mude em js/gravador.js.
const DADOS = /^\//.test(os.homedir()) ? 'Library/Application Support' : 'AppData/Roaming';
const CASA = 'file:/' + os.homedir().replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/?$/, '/') + DADOS + '/ThresholdMods/parenting/';
let pasta = '';

const tempo = (t) => ppro.TickTime.createWithTicks(String(t));
const valor = (v) => (Array.isArray(v) ? new ppro.PointF(v[0], v[1]) : v);

async function abrir(seq) {
  const p = await ppro.Project.getActiveProject(), s = p && await p.getActiveSequence();
  if (!s || s.guid.toString().toLowerCase() !== String(seq).toLowerCase()) throw new Error('A sequência mudou');
  return { p, s, dados: await ppro.Properties.getProperties(s) };
}
// Sem nenhum vínculo ainda, o Premiere diz "Unknown property". Outro erro não pode virar lista vazia.
function lerDados(d) {
  try { return String(d.getValue(CHAVE) || ''); } catch (e) {
    if (/unknown property/i.test(String((e && e.message) || e))) return '';
    throw e;
  }
}
async function acharClipe(s, i) {
  const itens = await (await s.getVideoTrack(i.v)).getTrackItems(ppro.Constants.TrackItemType.CLIP, false);
  for (const c of itens) if ((await c.getStartTime()).ticks === i.ini && (await c.getInPoint()).ticks === i.inp) return c;
  throw new Error('O clipe mudou de lugar');
}

const parado = (c, par, v) => c.addAction(par.createSetValueAction(par.createKeyframe(valor(v)), true));
// lista: [[ticks, valor]…], ou [[null, valor]] para um valor parado.
function por(c, par, lista) {
  // O Premiere recusa um intervalo que não anda ("start time should be less than stoptime"), e já devolveu a lista assim uma vez:
  // as pontas saem da comparação, e não da ordem em que ela veio.
  const ks = par.getKeyframeListAsTickTimes(), n = (t) => BigInt(t.ticks);
  let a = ks[0], b = ks[0];
  for (const k of ks) { if (n(k) < n(a)) a = k; if (n(k) > n(b)) b = k; }
  if (ks.length && n(a) === n(b)) c.addAction(par.createRemoveKeyframeAction(a, false));
  else if (ks.length) c.addAction(par.createRemoveKeyframeRangeAction(a, b, false));
  if (lista[0][0] === null) {
    if (par.isTimeVarying()) c.addAction(par.createSetTimeVaryingAction(false));
    parado(c, par, lista[0][1]);
    return;
  }
  if (!par.isTimeVarying()) c.addAction(par.createSetTimeVaryingAction(true));
  for (const [t, v] of lista) {
    const k = par.createKeyframe(valor(v));
    k.position = tempo(t);
    c.addAction(par.createAddKeyframeAction(k));
  }
}

const comandos = {
  async oi() { return { versao: VERSAO }; },
  async ler({ seq }) { return { dados: lerDados((await abrir(seq)).dados) }; },

  // itens: [{ v, ini, inp } do clipe, c (posição do efeito) ou novo, m (marca),
  //          pos, esc, rot | tira (remove o efeito) | larga (só apaga a marca)]
  // Tudo numa transação. Efeito novo pede uma antes: ele só aceita keyframes depois de entrar no clipe.
  async gravar({ seq, antes, dados, itens, nome }) {
    const { p, s, dados: d } = await abrir(seq);
    if (lerDados(d) !== antes) return { erro: 'Os vínculos mudaram. Tente de novo' };
    const L = [];
    for (const i of itens) {
      const cadeia = await (await acharClipe(s, i)).getComponentChain();
      const q = { i, cadeia, efeito: null, novo: null };
      if (i.novo) q.novo = await ppro.VideoFilterFactory.createComponent(EFEITO);
      else {
        q.efeito = i.c < cadeia.getComponentCount() ? cadeia.getComponentAtIndex(i.c) : null;
        if (!q.efeito || await q.efeito.getMatchName() !== EFEITO) return { erro: 'O efeito do vínculo mudou de lugar' };
      }
      L.push(q);
    }
    // gravou: diz ao painel se há algo nosso no histórico para desfazer.
    let ok = true, gravou = false;
    try {
      p.lockedAccess(() => {
        const novos = L.filter((q) => q.novo);
        if (novos.length) {
          ok = p.executeTransaction((c) => novos.forEach((q) => c.addAction(q.cadeia.createAppendComponentAction(q.novo))), nome);
          gravou = ok;
          if (ok) novos.forEach((q) => { q.efeito = q.cadeia.getComponentAtIndex(q.cadeia.getComponentCount() - 1); });
        }
        if (!ok) return;
        ok = p.executeTransaction((c) => {
          for (const { i, cadeia, efeito, novo } of L) {
            if (i.tira) { c.addAction(cadeia.createRemoveComponentAction(efeito)); continue; }
            if (i.larga) { parado(c, efeito.getParam(MARCA), 0); continue; }
            if (novo) parado(c, efeito.getParam(UNIFORME), true);
            parado(c, efeito.getParam(MARCA), i.m);
            for (const [k, n] of CAMPOS) por(c, efeito.getParam(n), i[k]);
          }
          c.addAction(dados ? d.createSetValueAction(CHAVE, dados, ppro.Constants.PropertyType.PERSISTENT) : d.createClearValueAction(CHAVE));
        }, nome);
        gravou = gravou || ok;
      });
    } catch (e) { return { erro: String((e && e.message) || e), gravou }; }
    if (!ok) return { erro: 'O Premiere recusou a gravação', gravou };
    // O Premiere às vezes aceita calado e não grava.
    for (const { i, efeito } of L) if (!i.tira && !i.larga) for (const [k, n] of CAMPOS) {
      const par = efeito.getParam(n), tem = par.isTimeVarying() ? par.getKeyframeListAsTickTimes().length : 0;
      if (tem !== (i[k][0][0] === null ? 0 : i[k].length)) return { erro: 'O Premiere não gravou o movimento inteiro', gravou };
    }
    return {};
  },
};

(async () => {
  const ler = async (f) => JSON.parse(await fs.readFile(pasta + f, { encoding: 'utf-8' }));
  let ultimo = null, quente = 0;
  for (;;) {
    try {
      // Pasta com espaço ou acento: vale a forma do endereço que este Premiere aceitar.
      if (!pasta) for (const f of [CASA, encodeURI(CASA)]) {
        try { await fs.readFile(f + 'pedido.json', { encoding: 'utf-8' }); pasta = f; break; } catch (e) { /* tenta a outra */ }
      }
      if (pasta) {
        const m = await ler('pedido.json');
        if (m.id !== ultimo) {
          ultimo = m.id;
          // Pedido vencido: o painel já desistiu dele, e atender agora mexeria no projeto fora de hora.
          if (Date.now() < m.ate) {
            let r;
            try { r = Object.prototype.hasOwnProperty.call(comandos, m.cmd) ? await comandos[m.cmd](m.dados || {}) : { erro: 'Pedido desconhecido' }; } catch (e) { r = { erro: String((e && e.message) || e) }; }
            await fs.writeFile(pasta + 'resposta.json', JSON.stringify({ id: m.id, r }), { encoding: 'utf-8' });
            quente = Date.now();
          }
        }
      }
    } catch (e) { /* arquivo pela metade: a próxima volta lê de novo */ }
    const faz = Date.now() - quente;
    await new Promise((f) => setTimeout(f, faz < 1500 ? 12 : faz < 30000 ? 60 : 400));
  }
})();
