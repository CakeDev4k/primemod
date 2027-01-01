// Quais mods estavam ligados em cada queda do Premiere. O motor anota os mods de cada abertura
// (nativo/src/sessao.rs) e o Windows anota as quedas; aqui os dois se encontram pelo processo. Quando a janela de erro da Adobe trata a
// queda antes, o Windows não anota nada: aí vale a linha que o motor deixou (nativo/src/queda.rs).
'use strict';
(function (raiz) {
  const NOME = /^(\d+)-([0-9a-f]+)\.txt$/, GUARDA = 20;
  // FILETIME (100 ns desde 1601) em milissegundos de 1970.
  const quando = (hex) => Number(BigInt('0x' + hex) / 10000n - 11644473600000n);

  function lerSessao(nome, texto) {
    const n = NOME.exec(nome), r = { pid: n && Number(n[1]), nasceu: n && n[2], premiere: '', motor: '', mods: [], caiu: null };
    if (!n) return null;
    for (const l of String(texto).split(/\r?\n/)) {
      const c = l.split('\t');
      if (c[0] === 'premiere') { r.premiere = c[1] || ''; r.motor = c[2] || ''; }
      if (c[0] === '+' || c[0] === '-') r.mods = r.mods.filter((m) => m.id !== c[1]);
      if (c[0] === '+' && c[1]) r.mods.push({ id: c[1], versao: c[2] || '' });
      // A última é a que valeu. O caminho inteiro não sai daqui: é da máquina da pessoa.
      if (c[0] === 'caiu' && /^[0-9a-f]{1,8}$/.test(c[1]) && /^[0-9a-f]{12,16}$/.test(c[2])) r.caiu = { quando: new Date(quando(c[2])).toISOString(), onde: (c[3] || '').split(/[\\/]/).pop(), codigo: c[1], pid: r.pid, nasceu: r.nasceu, arquivo: c[3] || '' };
    }
    return r;
  }

  // Saída do wevtutil. Os campos vão pela ordem: o Windows 10 não dá nome a eles.
  function lerEventos(xml) {
    const limpa = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    return (String(xml).match(/<Event[ >][\s\S]*?<\/Event>/g) || []).map((e) => {
      const d = [...e.matchAll(/<Data(?: [^>]*?)?(?:\/>|>([\s\S]*?)<\/Data>)/g)].map((m) => limpa(m[1] || '')), t = /SystemTime=['"]([^'"]+)/.exec(e);
      const hex = (s) => String(s || '').trim().toLowerCase().replace(/^0x/, '');
      // 1002: parou de responder e foi fechado. São outros campos, e o Windows não diz onde.
      if (/<EventID[^>]*>1002</.test(e)) return { quando: t ? t[1] : '', onde: '', codigo: 'travou', pid: parseInt(hex(d[2]), 16), nasceu: hex(d[3]).replace(/^0+/, ''), arquivo: '' };
      return { quando: t ? t[1] : '', onde: d[3] || '', codigo: hex(d[6]), pid: parseInt(hex(d[8]), 16), nasceu: hex(d[9]).replace(/^0+/, ''), arquivo: d[11] || '' };
    });
  }

  // Só o que o Windows ou o motor viu: parou dentro de um arquivo nosso.
  function culpado(ev, pid) {
    const m = /[\\/]ThresholdMods[\\/]exec[\\/]([a-z0-9-]+?)-(\d+)(?:-\d+)?\.dll$/i.exec(ev.arquivo);
    return m && Number(m[2]) === pid ? m[1] : '';
  }

  // sessoes: [{ nome, texto }]. vivo(pid): o processo ainda existe.
  // Sessão sem queda anotada fechou normalmente e sai. xml nulo: o Windows não respondeu, tudo espera.
  function cruzar(sessoes, xml, vivo) {
    const novas = [], apagar = [];
    const evs = xml === null ? [] : lerEventos(xml);
    for (const { nome, texto } of sessoes) {
      const s = lerSessao(nome, texto);
      if (!s) continue;
      const deles = evs.filter((x) => x.pid === s.pid && x.nasceu === s.nasceu), e = deles.find((x) => x.codigo !== 'travou') || s.caiu || deles[0];
      if (!e && xml === null) continue;
      // Travou, mas ainda está aberto: pode voltar a responder. Com a nossa anotação, ainda está na janela de erro.
      if ((!e || e.codigo === 'travou' || e === s.caiu) && vivo(s.pid)) continue;
      apagar.push(nome);
      if (!e) continue;
      const c = culpado(e, s.pid);
      novas.push({ quando: e.quando, premiere: s.premiere, motor: s.motor, onde: c ? c + '.dll' : e.onde, codigo: e.codigo, mods: s.mods, culpado: c, vida: Math.round((Date.parse(e.quando) - quando(s.nasceu)) / 1000) });
    }
    return { novas, apagar };
  }
  // O Premiere caiu agora, e na vez anterior também, sempre logo depois de abrir e com mods ligados, e o Windows não disse em que mod.
  // Uma queda só, ou depois de trabalhar um tempo, o Premiere tem sozinho.
  function emLaco(novas, lista, agora) {
    const [a, b] = lista || [], logo = (q) => !!q && !q.culpado && (q.mods || []).length > 0 && q.vida >= 0 && q.vida < 180;
    return !!(novas || []).length && logo(a) && logo(b) && agora - Date.parse(a.quando) < 15 * 60000 && Date.parse(a.quando) - Date.parse(b.quando) < 15 * 60000;
  }
  // O que muda nos mods depois das quedas. O culpado espera um "Religar". Os que ainda estavam entrando iriam para o modo seguro só por
  // estarem perto: quando toda queda tem culpado, eles voltam sozinhos. Sem culpado, pode ter sido qualquer um deles, e a dúvida diz ao
  // motor que desta vez houve queda de verdade: sem ela, ele entenderia que a pessoa só fechou o Premiere, e daria outra chance.
  function depois(novas, reg, ids) {
    const m = {}, nosso = (q) => ids.includes(q.culpado);
    for (const q of novas) if (nosso(q)) m[q.culpado] = { Estado: 'seguro', Motivo: 'queda' };
    const volta = novas.every(nosso) ? { Estado: 'desligado' } : { Duvida: '1' };
    if (novas.length) for (const id of ids) if (!m[id] && (reg[id] || {}).Estado === 'carregando') m[id] = { ...volta };
    return m;
  }
  const juntar = (antes, novas) => novas.concat(Array.isArray(antes) ? antes : []).sort((a, b) => (a.quando < b.quando ? 1 : -1)).slice(0, GUARDA);

  // Para colar num pedido de ajuda: nenhum caminho nem nome de projeto.
  const emTexto = (q) => `Queda em ${q.quando.slice(0, 16).replace('T', ' ')} (UTC)\nPremiere ${q.premiere}, motor ${q.motor}\n${q.codigo === 'travou' ? 'Parou de responder' : `Parou em ${q.onde} (${q.codigo})`}\nMods ligados: ${q.mods.map((m) => m.id + ' ' + m.versao).join(', ') || 'nenhum'}`;

  // Tudo acontece antes de o motor entrar: um mod onde o Premiere caiu precisa ser barrado a tempo.
  async function ver({ fs, path, dados, rodar, wevtutil, apps, vivo }) {
    const pasta = path.join(dados, 'sessoes'), lista = path.join(dados, 'quedas.json');
    let sessoes = [];
    try { sessoes = fs.readdirSync(pasta).filter((f) => NOME.test(f)).map((nome) => ({ nome, texto: fs.readFileSync(path.join(pasta, nome), 'utf8') })); } catch (e) { return []; }
    if (!sessoes.length) return [];
    const desde = new Date(Math.min(...sessoes.map((s) => quando(NOME.exec(s.nome)[2])))).toISOString();
    const r = await rodar(wevtutil, ['qe', 'Application', `/q:*[System[Provider[@Name='Application Error' or @Name='Application Hang'] and (EventID=1000 or EventID=1002) and TimeCreated[@SystemTime>='${desde}']] and EventData[${apps.map((a) => `Data='${a}'`).join(' or ')}]]`, '/f:xml', '/rd:true', '/c:100'], 8000);
    const { novas, apagar } = cruzar(sessoes, r.codigo === 0 ? r.out : null, vivo);
    if (novas.length) {
      const f = lista + '.novo';
      fs.writeFileSync(f, JSON.stringify(juntar(guardadas(fs, lista), novas), null, 1)); fs.renameSync(f, lista);
    }
    for (const n of apagar) try { fs.unlinkSync(path.join(pasta, n)); } catch (e) { /* fica para a próxima */ }
    return novas;
  }
  function guardadas(fs, lista) { try { const l = JSON.parse(fs.readFileSync(lista, 'utf8')); return Array.isArray(l) ? l : []; } catch (e) { return []; } }

  // Cada Premiere deixa na pasta de dados uns oito arquivos com o número dele. Depois que ele fecha, ninguém mais os lê, e eles só somavam.
  // Aos poucos: quem abriu mil vezes não espera mil arquivos de uma vez.
  const DE_UM_SO = /^(?:solo-video|icones-faixas|minimapa|minimapa-agulha|minimapa-alvo|selos|expressoes|expressoes-sinais|miniatura|miniatura-quadro|miniatura-pronta|jl-cut|desfazer-nest|puppet|inserir|null-ajuste|cor-comando|troca)-(\d+)[-.]/;
  function sobras(nomes, vivo, max) {
    const vistos = {}, l = [];
    for (const n of nomes) {
      const m = DE_UM_SO.exec(n);
      if (!m) continue;
      if (vistos[m[1]] === undefined) vistos[m[1]] = vivo(Number(m[1]));
      if (!vistos[m[1]] && l.push(n) >= (max || 200)) break;
    }
    return l;
  }

  const api = { lerSessao, lerEventos, cruzar, emLaco, depois, juntar, emTexto, ver, guardadas, sobras };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Quedas = api;
})(typeof window !== 'undefined' ? window : globalThis);
