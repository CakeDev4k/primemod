// Quais mods estavam ligados em cada queda do Premiere. O motor anota os mods de cada abertura
// (nativo/src/sessao.rs) e o Windows anota as quedas; aqui os dois se encontram pelo processo.
'use strict';
(function (raiz) {
  const NOME = /^(\d+)-([0-9a-f]+)\.txt$/, GUARDA = 20;
  // FILETIME (100 ns desde 1601) em milissegundos de 1970.
  const quando = (hex) => Number(BigInt('0x' + hex) / 10000n - 11644473600000n);

  function lerSessao(nome, texto) {
    const n = NOME.exec(nome), r = { pid: n && Number(n[1]), nasceu: n && n[2], premiere: '', motor: '', mods: [] };
    if (!n) return null;
    for (const l of String(texto).split(/\r?\n/)) {
      const c = l.split('\t');
      if (c[0] === 'premiere') { r.premiere = c[1] || ''; r.motor = c[2] || ''; }
      if (c[0] === '+' || c[0] === '-') r.mods = r.mods.filter((m) => m.id !== c[1]);
      if (c[0] === '+' && c[1]) r.mods.push({ id: c[1], versao: c[2] || '' });
    }
    return r;
  }

  // Saída do wevtutil. Os campos vão pela ordem: o Windows 10 não dá nome a eles.
  function lerEventos(xml) {
    const limpa = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    return (String(xml).match(/<Event[ >][\s\S]*?<\/Event>/g) || []).map((e) => {
      const d = [...e.matchAll(/<Data(?: [^>]*?)?(?:\/>|>([\s\S]*?)<\/Data>)/g)].map((m) => limpa(m[1] || '')), t = /SystemTime=['"]([^'"]+)/.exec(e);
      const hex = (s) => String(s || '').trim().toLowerCase().replace(/^0x/, '');
      return { quando: t ? t[1] : '', onde: d[3] || '', codigo: hex(d[6]), pid: parseInt(hex(d[8]), 16), nasceu: hex(d[9]).replace(/^0+/, ''), arquivo: d[11] || '' };
    });
  }

  // Só o que o Windows diz: parou dentro de um arquivo nosso.
  function culpado(ev, pid) {
    const m = /[\\/]ThresholdMods[\\/]exec[\\/]([a-z0-9-]+?)-(\d+)(?:-\d+)?\.dll$/i.exec(ev.arquivo);
    return m && Number(m[2]) === pid ? m[1] : '';
  }

  // sessoes: [{ nome, texto }]. vivo(pid): o processo ainda existe.
  // Sessão sem queda anotada fechou normalmente e sai. xml nulo: o Windows não respondeu, tudo espera.
  function cruzar(sessoes, xml, vivo) {
    const novas = [], apagar = [];
    if (xml === null) return { novas, apagar };
    const evs = lerEventos(xml);
    for (const { nome, texto } of sessoes) {
      const s = lerSessao(nome, texto);
      if (!s) continue;
      const e = evs.find((x) => x.pid === s.pid && x.nasceu === s.nasceu);
      if (!e && vivo(s.pid)) continue;
      apagar.push(nome);
      if (!e) continue;
      const c = culpado(e, s.pid);
      novas.push({ quando: e.quando, premiere: s.premiere, motor: s.motor, onde: c ? c + '.dll' : e.onde, codigo: e.codigo, mods: s.mods, culpado: c });
    }
    return { novas, apagar };
  }
  const juntar = (antes, novas) => novas.concat(Array.isArray(antes) ? antes : []).sort((a, b) => (a.quando < b.quando ? 1 : -1)).slice(0, GUARDA);

  // Para colar num pedido de ajuda: nenhum caminho nem nome de projeto.
  const emTexto = (q) => `Queda em ${q.quando.slice(0, 16).replace('T', ' ')} (UTC)\nPremiere ${q.premiere}, motor ${q.motor}\nParou em ${q.onde} (${q.codigo})\nMods ligados: ${q.mods.map((m) => m.id + ' ' + m.versao).join(', ') || 'nenhum'}`;

  // Tudo acontece antes de o motor entrar: um mod onde o Premiere caiu precisa ser barrado a tempo.
  async function ver({ fs, path, dados, rodar, wevtutil, apps, vivo }) {
    const pasta = path.join(dados, 'sessoes'), lista = path.join(dados, 'quedas.json');
    let sessoes = [];
    try { sessoes = fs.readdirSync(pasta).filter((f) => NOME.test(f)).map((nome) => ({ nome, texto: fs.readFileSync(path.join(pasta, nome), 'utf8') })); } catch (e) { return []; }
    if (!sessoes.length) return [];
    const desde = new Date(Math.min(...sessoes.map((s) => quando(NOME.exec(s.nome)[2])))).toISOString();
    const r = await rodar(wevtutil, ['qe', 'Application', `/q:*[System[Provider[@Name='Application Error'] and (EventID=1000) and TimeCreated[@SystemTime>='${desde}']] and EventData[${apps.map((a) => `Data='${a}'`).join(' or ')}]]`, '/f:xml', '/rd:true', '/c:100'], 8000);
    const { novas, apagar } = cruzar(sessoes, r.codigo === 0 ? r.out : null, vivo);
    if (novas.length) {
      const f = lista + '.novo';
      fs.writeFileSync(f, JSON.stringify(juntar(guardadas(fs, lista), novas), null, 1)); fs.renameSync(f, lista);
    }
    for (const n of apagar) try { fs.unlinkSync(path.join(pasta, n)); } catch (e) { /* fica para a próxima */ }
    return novas;
  }
  function guardadas(fs, lista) { try { const l = JSON.parse(fs.readFileSync(lista, 'utf8')); return Array.isArray(l) ? l : []; } catch (e) { return []; } }

  const api = { lerSessao, lerEventos, cruzar, juntar, emTexto, ver, guardadas };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Quedas = api;
})(typeof window !== 'undefined' ? window : globalThis);
