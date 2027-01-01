// Desligar um mod à distância: um arquivo pequeno, assinado com a chave do PrimeMod, diz que versão de que mod está com problema.
// O painel escondido o busca, confere e escreve a regra no registro; quem tira o mod do Premiere é o motor (nativo/src/ficha.rs, barrada).
// O pedido não leva nada de quem usa. Sem internet, ou com um arquivo que não confere, fica tudo como estava.
'use strict';
(function (raiz) {
  const ONDE = { host: 'www.threshold-editor.com', pasta: '/primemod/versoes/' }, MAIOR = 256 * 1024;
  const VERSAO = /^(\d{1,6}(\.\d{1,6}){0,3})?$/, ID = /^[a-z][a-z0-9-]{0,59}$/, LINGUA = /^[a-z]{2}$/;

  // Nada se a assinatura não confere, ou se é mais velho que o último visto: um aviso antigo ligaria de novo o que já foi desligado.
  // Uma entrada que esta versão não entende fica de fora; as outras valem.
  function ler(conferir, crypto, chave, texto, assinatura, ultimo) {
    if (!conferir(crypto, chave, texto, assinatura)) return null;
    let a;
    try { a = JSON.parse(texto.toString('utf8')); } catch (e) { return null; }
    if (!a || a.tipo !== 'primemod-avisos' || !Number.isInteger(a.numero) || a.numero < (ultimo || 0) || !Array.isArray(a.barrados)) return null;
    const l = [];
    for (const b of a.barrados) {
      if (!b || typeof b !== 'object' || !ID.test(b.id)) continue;
      const p = b.premiere || {}, r = [b.de || '', b.ate || '', p.de || '', p.ate || ''], m = {};
      if (!r.every((v) => typeof v === 'string' && VERSAO.test(v))) continue;
      for (const k of Object.keys(b.motivo || {})) if (LINGUA.test(k) && typeof b.motivo[k] === 'string') m[k] = b.motivo[k].replace(/\s+/g, ' ').trim().slice(0, 200);
      l.push({ id: b.id, regra: r.join(','), motivo: m });
    }
    return { numero: a.numero, barrados: l };
  }

  // A mesma conta do motor: só as partes escritas no limite são comparadas.
  const partes = (v) => (v ? v.split('.').map(Number) : []);
  function compara(v, lim) { for (let i = 0; i < lim.length && i < v.length; i++) if (v[i] !== lim[i]) return v[i] - lim[i]; return 0; }
  function bate(regras, versao, premiere) {
    if (!versao || !VERSAO.test(versao)) return false;
    return String(regras || '').split(';').some((r) => {
      const c = r.split(',');
      if (c.length !== 4 || !c.every((v) => VERSAO.test(v))) return false;
      const l = c.map(partes), v = partes(versao), p = partes(premiere);
      return compara(v, l[0]) >= 0 && compara(v, l[1]) <= 0 && compara(p, l[2]) >= 0 && compara(p, l[3]) <= 0;
    });
  }
  // Por que o mod está desligado, no idioma da pessoa; em inglês se faltar; '' se ninguém escreveu.
  function motivo(aviso, id, versao, premiere, lingua) {
    const b = ((aviso && aviso.barrados) || []).find((x) => x.id === id && bate(x.regra, versao, premiere));
    return b ? b.motivo[lingua] || b.motivo.en || b.motivo.pt || '' : '';
  }

  // O que muda no registro. Vale também para mod que ainda não está instalado, e apaga a regra de quem saiu do aviso.
  function noRegistro(reg, aviso) {
    const quer = {}, m = {};
    for (const b of aviso.barrados) quer[b.id] = quer[b.id] ? quer[b.id] + ';' + b.regra : b.regra;
    for (const id of Object.keys(reg)) if (ID.test(id) && reg[id].Barrado && !quer[id]) m[id] = { Barrado: '' };
    for (const id of Object.keys(quer)) if ((reg[id] || {}).Barrado !== quer[id]) m[id] = { Barrado: quer[id] };
    return m;
  }

  // O site responde com o endereço do GitHub, e ele com o de onde o arquivo está. null: não deu. Nunca lança.
  function baixar(https, nome, prazo, maior) {
    return new Promise((ok) => {
      let q = null, acabou = false;
      const fim = (v) => { if (acabou) return; acabou = true; clearTimeout(t); if (!v && q) { q.on('error', () => {}); if (q.destroy) q.destroy(); else q.abort(); } ok(v); };
      const t = setTimeout(() => fim(null), prazo || 20000);
      const pede = (url, voltas) => {
        try {
          if (new URL(url).protocol !== 'https:' || voltas > 5) return fim(null);
          q = https.get(url, { headers: { 'User-Agent': 'PrimeMod' } }, (r) => {
            if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.resume(); return pede(new URL(r.headers.location, url).href, voltas + 1); }
            if (r.statusCode !== 200) { r.resume(); return fim(null); }
            const b = []; let n = 0;
            r.on('data', (d) => { b.push(d); if ((n += d.length) > (maior || MAIOR)) fim(null); }); r.on('end', () => fim(Buffer.concat(b))); r.on('error', () => fim(null));
          });
          q.on('error', () => fim(null));
        } catch (e) { fim(null); }
      };
      pede('https://' + ONDE.host + ONDE.pasta + nome, 0);
    });
  }

  // O último aviso que valeu, com a assinatura junto: quem lê confere de novo.
  function guardado(conferir, fs, crypto, arquivo, chave) {
    try { const g = JSON.parse(fs.readFileSync(arquivo, 'utf8')); return ler(conferir, crypto, chave, Buffer.from(g.texto, 'base64'), Buffer.from(g.assinatura, 'base64'), 0); } catch (e) { return null; }
  }
  // Busca e guarda. Devolve o aviso que vale agora, ou null se não chegou nada novo que confira.
  async function buscar({ conferir, fs, https, crypto, arquivo, chave, prazo }) {
    const velho = guardado(conferir, fs, crypto, arquivo, chave), texto = await baixar(https, 'avisos.json', prazo);
    if (!texto) return null;
    const assinatura = await baixar(https, 'avisos.assinatura', prazo), a = assinatura && ler(conferir, crypto, chave, texto, assinatura, velho && velho.numero);
    if (!a) return null;
    try { fs.writeFileSync(arquivo + '.novo', JSON.stringify({ texto: texto.toString('base64'), assinatura: assinatura.toString('base64') })); fs.renameSync(arquivo + '.novo', arquivo); } catch (e) { /* vale mesmo assim; busca de novo depois */ }
    return a;
  }

  // ---- O que a atualização sozinha deixou escrito (primemod-app, nucleo.rs, Atualizado).
  function lerNota(fs, arquivo) {
    try { const n = JSON.parse(fs.readFileSync(arquivo, 'utf8')), l = (v) => (Array.isArray(v) ? v.filter((m) => m && typeof m.id === 'string') : []); return Object.assign({}, n, { mods: l(n.mods), faltam: l(n.faltam), painel: String(n.painel || ''), app: String(n.app || ''), dispensado: String(n.dispensado || '') }); } catch (e) { return null; }
  }
  // O que falta a pessoa fazer pelo app, num texto só: se ela dispensou este, só outro volta a aparecer.
  const falta = (n) => n.faltam.map((m) => m.id + ' ' + m.para).concat(n.app ? 'app ' + n.app : []).join(';');

  // ---- Versão nova de um mod, e o que mudou nela. Vem da mesma lista assinada que o app lê (modspremiere/empacotar.mjs), e só para contar:
  // quem troca os arquivos é o app, que confere tudo de novo.
  const maior = (a, b) => { const x = partes(a), y = partes(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  function lerLista(conferir, crypto, chave, texto, assinatura, ultimo) {
    if (!conferir(crypto, chave, texto, assinatura)) return null;
    let l;
    try { l = JSON.parse(texto.toString('utf8')); } catch (e) { return null; }
    if (!l || l.tipo !== 'primemod-lista' || !Number.isInteger(l.numero) || l.numero < (ultimo || 0) || !Array.isArray(l.mods)) return null;
    const mods = {};
    for (const m of l.mods) {
      if (!m || !ID.test(m.id) || !m.versao || !VERSAO.test(m.versao)) continue;
      const t = {}, u = m.mudou && m.mudou.versao === m.versao && m.mudou.textos || {};
      for (const k of Object.keys(u)) if (LINGUA.test(k) && Array.isArray(u[k])) t[k] = u[k].filter((x) => typeof x === 'string' && x.trim()).slice(0, 5).map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 200));
      mods[m.id] = { versao: m.versao, textos: t };
    }
    return { numero: l.numero, mods };
  }
  const abrirLista = (conferir, crypto, chave, g, ultimo) => { try { return lerLista(conferir, crypto, chave, Buffer.from(g.texto, 'base64'), Buffer.from(g.assinatura, 'base64'), ultimo); } catch (e) { return null; } };
  function listaGuardada(conferir, fs, crypto, arquivo, chave) { try { return abrirLista(conferir, crypto, chave, JSON.parse(fs.readFileSync(arquivo, 'utf8')), 0); } catch (e) { return null; } }
  async function buscarLista({ conferir, fs, https, crypto, arquivo, chave, prazo }) {
    const velha = listaGuardada(conferir, fs, crypto, arquivo, chave), texto = await baixar(https, 'lista.json', prazo, 2 * 1024 * 1024);
    if (!texto) return null;
    const assinatura = await baixar(https, 'lista.assinatura', prazo), g = assinatura && { texto: texto.toString('base64'), assinatura: assinatura.toString('base64') };
    const l = g && abrirLista(conferir, crypto, chave, g, velha && velha.numero);
    if (!l) return null;
    try { fs.writeFileSync(arquivo + '.novo', JSON.stringify(g)); fs.renameSync(arquivo + '.novo', arquivo); } catch (e) { /* busca de novo depois */ }
    return l;
  }
  // Os mods que a pessoa tem e que já têm versão nova. Os da pasta de quem desenvolve não contam.
  const novas = (lista, catalogo) => (lista ? catalogo.filter((m) => m.pasta && lista.mods[m.id] && maior(lista.mods[m.id].versao, m.versao)).map((m) => ({ id: m.id, de: m.versao, para: lista.mods[m.id].versao })) : []);
  const chaveDas = (l) => l.map((m) => m.id + ' ' + m.para).sort().join(';');
  // O que mudou naquela versão, no idioma da pessoa; [] se ninguém escreveu, ou se a lista já fala de outra.
  function mudancas(lista, id, versao, lingua) {
    const m = lista && lista.mods[id];
    return m && m.versao === versao ? m.textos[lingua] || m.textos.en || m.textos.pt || [] : [];
  }
  // Um aviso no Premiere por vez: nunca a mesma versão de novo, e nunca dois no mesmo dia.
  const podeAnunciar = (estado, chave, agora) => !!chave && estado.anunciado !== chave && estado.dispensado !== chave && !(agora - (estado.quando || 0) < 20 * 3600000 && agora >= (estado.quando || 0));

  const api = { ONDE, ler, bate, motivo, noRegistro, baixar, guardado, buscar, lerNota, falta, maior, lerLista, listaGuardada, buscarLista, novas, chaveDas, mudancas, podeAnunciar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Avisos = api;
})(typeof window !== 'undefined' ? window : globalThis);
