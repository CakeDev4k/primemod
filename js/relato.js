// O relatório de problema: o que vai, para onde vai e o que já foi. Nada sai sem a pessoa apertar Enviar, ou ligar o envio sozinho.
'use strict';
(function (raiz) {
  const ONDE = { host: 'www.threshold-editor.com', caminho: '/api/v1/report' }, UMA_SEMANA = 7 * 86400000;

  // O nome da pessoa está em todo caminho do Windows e do Mac, e mensagem de erro traz caminho. O site limpa de novo.
  const semNome = (t) => String(t || '').replace(/([\\/](?:Users|Usu[aá]rios|home)[\\/]+)[^\\/\r\n"'<>|]+/gi, '$1...');
  const curto = (t, n) => semNome(t).slice(0, n);

  const chaveQueda = (q) => 'queda|' + q.quando;
  const daQueda = (q) => ({
    kind: q.codigo === 'travou' ? 'hang' : 'crash', mod: q.culpado || '', modVersion: ((q.mods || []).find((m) => m.id === q.culpado) || {}).versao || '',
    appVersion: q.motor || '', premiere: q.premiere || '', place: q.onde || '', code: q.codigo || '', mods: q.mods || [],
  });
  // Um mod ligado que não entrou. "Não funciona nesta versão" fica de fora: isso o painel já sabia, e não é defeito.
  const FALHA = ['erro', 'recusado', 'arquivo'];
  const chaveMod = (f) => ['mod', f.mod, f.modVersion, f.premiere, f.code].join('|');
  function falhas(reg, catalogo, aberto, premiere, app) {
    if (!aberto) return [];
    const ligados = catalogo.filter((c) => (reg['Config\\' + c.id] || {}).Ligado === '1'), mods = ligados.map((c) => ({ id: c.id, versao: c.versao || '' }));
    return ligados.filter((c) => { const s = reg[c.id] || {}; return String(s.Pid) === String(aberto) && FALHA.indexOf(s.Motor) >= 0; })
      .map((c) => ({ kind: 'mod', mod: c.id, modVersion: c.versao || '', appVersion: app, premiere, place: '', code: reg[c.id].Motor, mods }));
  }

  // O pacote que vai. pc nulo: a pessoa não deixou, e o campo nem existe.
  function montar(base, { id, mensagem, contato, pc }) {
    const r = {
      id, kind: base.kind, mod: curto(base.mod, 80), modVersion: curto(base.modVersion, 40), appVersion: curto(base.appVersion, 40), premiere: curto(base.premiere, 40),
      place: curto(base.place, 120), code: curto(base.code, 40), message: curto(mensagem, 2000).trim(), mods: (base.mods || []).slice(0, 60).map((m) => ({ id: m.id, version: m.versao || '' })),
    };
    if (contato && contato.trim()) r.contact = contato.trim().slice(0, 120);
    if (pc) r.specs = pc;
    return r;
  }
  // Exatamente o que vai, para ler antes de mandar.
  const emTexto = (r) => JSON.stringify(r, null, 1).replace(/^[{}]\n?/gm, '').replace(/^ /gm, '').trim();

  // Queda de até uma semana que ainda não foi enviada nem dispensada.
  const pendente = (quedas, vistos, agora) => (quedas || []).find((q) => !vistos[chaveQueda(q)] && agora - Date.parse(q.quando) < UMA_SEMANA) || null;
  // Só as que o Windows pôs dentro de um mod nosso: são as que abrem a janela de aviso.
  const deUmMod = (quedas, vistos, agora, ids) => pendente((quedas || []).filter((q) => ids.indexOf(q.culpado) >= 0), vistos, agora);
  function lerVistos(fs, f) { try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
  function marcar(fs, f, chave, como) {
    const v = lerVistos(fs, f); v[chave] = como;
    const ks = Object.keys(v); for (const k of ks.slice(0, Math.max(0, ks.length - 200))) delete v[k];
    try { fs.writeFileSync(f + '.novo', JSON.stringify(v)); fs.renameSync(f + '.novo', f); return true; } catch (e) { return false; }
  }

  // Número do relatório: mandar de novo o mesmo não conta duas vezes no site.
  function novoId(crypto) {
    const b = crypto.randomBytes(16); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    return b.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  }
  // 'ok', 'muitos' ou 'erro'. Nunca lança: mandar relatório não pode criar outro problema.
  function mandar(https, r, prazo, caminho) {
    return new Promise((ok) => {
      let q;
      const corpo = Buffer.from(JSON.stringify(r), 'utf8'), fim = (v) => { clearTimeout(t); ok(v); }, t = setTimeout(() => { fim('erro'); if (q) q.destroy ? q.destroy() : q.abort(); }, prazo || 15000);
      try {
        q = https.request({ host: ONDE.host, path: caminho || ONDE.caminho, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': corpo.length } }, (p) => { p.resume(); fim(p.statusCode === 200 ? 'ok' : p.statusCode === 429 ? 'muitos' : 'erro'); });
        q.on('error', () => fim('erro')); q.end(corpo);
      } catch (e) { fim('erro'); }
    });
  }

  const api = { ONDE, semNome, chaveQueda, daQueda, falhas, chaveMod, montar, emTexto, pendente, deUmMod, lerVistos, marcar, novoId, mandar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Relato = api;
})(typeof window !== 'undefined' ? window : globalThis);
