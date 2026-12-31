// Os mods instalados: uma pasta cada um em %LOCALAPPDATA%\ThresholdMods\instalados, com lacre e assinatura.
// O motor confere de novo por conta própria (nativo/src/lacre.rs). A montagem usa este mesmo arquivo.
'use strict';
(function (raiz) {
  const COMECO = 'primemod-mod 1\n';
  const sha = (crypto, b) => crypto.createHash('sha256').update(b).digest('hex');

  // chave: X e Y em hexadecimal, de chave-publica.txt. Só zeros = nenhuma chave escolhida.
  function conferir(crypto, chave, texto, assinatura) {
    const xy = String(chave).trim();
    if (!/^[0-9a-f]{128}$/i.test(xy) || /^0+$/.test(xy) || assinatura.length !== 64) return false;
    try {
      const der = Buffer.from('3059301306072a8648ce3d020106082a8648ce3d03010703420004' + xy, 'hex');
      return crypto.verify('sha256', texto, { key: crypto.createPublicKey({ key: der, format: 'der', type: 'spki' }), dsaEncoding: 'ieee-p1363' }, assinatura);
    } catch (e) { return false; }
  }

  function lerLacre(texto) {
    if (!texto.startsWith(COMECO)) return null;
    const r = { arquivos: {} };
    for (const l of texto.slice(COMECO.length).split('\n')) {
      const i = l.indexOf('='), n = l.slice(0, i);
      if (i < 1) continue;
      if (n.startsWith('arquivo:')) r.arquivos[n.slice(8)] = l.slice(i + 1); else r[n] = l.slice(i + 1);
    }
    return r;
  }

  // { mods, paletas }. Uma pasta que não confere aparece com o nome dela e sem opções, para a pessoa saber.
  function ler({ fs, path, crypto, pasta, chave }) {
    const mods = [];
    let paletas = null, nomes = [];
    try { nomes = fs.readdirSync(pasta); } catch (e) { /* nada instalado */ }
    for (const id of nomes) {
      const aqui = path.join(pasta, id);
      if (!/^[a-z][a-z0-9-]*$/.test(id) || !fs.existsSync(path.join(aqui, 'lacre.txt'))) continue;
      try {
        const t = fs.readFileSync(path.join(aqui, 'lacre.txt'));
        if (!conferir(crypto, chave, t, fs.readFileSync(path.join(aqui, 'lacre.assinatura')))) throw new Error('assinatura');
        const l = lerLacre(t.toString('utf8'));
        if (!l || l.id !== id) throw new Error('lacre');
        const m = { ...JSON.parse(arquivo({ fs, path, crypto }, { pasta: aqui, arquivos: l.arquivos }, 'mod.json').toString('utf8')), id, pasta: aqui, arquivos: l.arquivos };
        if (l.arquivos['paletas.js']) { const p = arquivo({ fs, path, crypto }, m, 'paletas.js').toString('utf8'); paletas = JSON.parse(p.slice(p.indexOf('['), p.lastIndexOf(']') + 1)); }
        mods.push(m);
      } catch (e) { mods.push({ id, nome: id, resumo: 'Arquivos incompletos ou trocados', versao: '', premiere: {}, opcoes: [] }); }
    }
    mods.sort((a, b) => (a.ordem == null ? 1000 : a.ordem) - (b.ordem == null ? 1000 : b.ordem) || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { mods, paletas };
  }

  // O conteúdo de um arquivo do mod, conferido na hora de usar.
  function arquivo({ fs, path, crypto }, m, nome) {
    const certo = Object.prototype.hasOwnProperty.call(m.arquivos, nome) && m.arquivos[nome], b = fs.readFileSync(path.join(m.pasta, nome));
    if (!certo || sha(crypto, b) !== certo) throw new Error(nome + ' foi trocado');
    return b;
  }

  // A lista do que há para instalar. Lista mais antiga que a última vista não vale: traria de volta um mod retirado.
  function lerLista(crypto, chave, texto, assinatura, ultima) {
    if (!conferir(crypto, chave, texto, assinatura)) return null;
    const l = JSON.parse(texto.toString('utf8'));
    return l.tipo === 'primemod-lista' && Number.isInteger(l.numero) && l.numero >= (ultima || 0) ? l : null;
  }

  // Junta ao que foi montado na pasta do painel, que só existe no PC de quem desenvolve e vale mais.
  function juntar(daqui, achados) { return daqui.concat(achados.filter((m) => !daqui.some((d) => d.id === m.id))); }

  const api = { COMECO, sha, conferir, lerLacre, ler, arquivo, lerLista, juntar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Instalados = api;
  if (typeof window === 'undefined' || !window.__adobe_cep__ || process.platform === 'darwin') return;
  try {
    const fs = require('fs'), path = require('path'), crypto = require('crypto');
    const painel = decodeURIComponent(window.__adobe_cep__.getSystemPath('extension').replace(/^file:\/\/\/?/, ''));
    api.ferramentas = { fs, path, crypto };
    const r = ler({ ...api.ferramentas, pasta: path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'instalados'), chave: fs.readFileSync(path.join(painel, 'chave-publica.txt'), 'utf8') });
    window.CATALOGO = juntar(window.CATALOGO || [], r.mods);
    window.PALETAS = window.PALETAS || r.paletas || [];
  } catch (e) { console.log('instalados: ' + e.message); }
})(typeof window !== 'undefined' ? window : globalThis);
