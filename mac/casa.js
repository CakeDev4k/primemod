// O chão do Mac: onde ficam os arquivos e as opções. Vem antes de todos os outros scripts, nas duas páginas.
// Esta pasta (mac/) só entra no pacote do Mac: o montar-mac.ps1 a leva, e a lista do pacote do Windows não a tem.
'use strict';
window.Casa = (function () {
  const fs = require('fs'), path = require('path'), os = require('os');
  const suporte = path.join(os.homedir(), 'Library', 'Application Support'), pasta = path.join(suporte, 'ThresholdMods'), arquivo = path.join(pasta, 'opcoes.json');
  // Os scripts dos mods montam os caminhos por esta variável, que só o Windows tem. Vale só nesta página.
  process.env.LOCALAPPDATA = suporte;
  try { fs.mkdirSync(pasta, { recursive: true }); } catch (e) { console.log('casa: ' + e.message); }
  const local = window.__adobe_cep__.getSystemPath('extension'), raiz = /^file:/.test(local) ? decodeURIComponent(local.replace(/^file:\/\//, '')) : local;

  // Opções que no Mac começam diferente. Colorir sozinho: aqui não há o liga e desliga de cada mod, e ninguém pediu ainda.
  const COMECO = { 'premiere-cor-automatica': { auto: 'false' } };
  function guardadas() { try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')) || {}; } catch (e) { return {}; } }
  function opcoes(m) {
    const r = {};
    for (const o of m.opcoes) if (o.chave) r[o.chave] = o.padrao;
    return Object.assign(r, COMECO[m.id], guardadas()[m.id]);
  }
  function porOpcao(id, chave, valor) {
    const t = guardadas();
    t[id] = Object.assign({}, t[id], { [chave]: String(valor) });
    fs.writeFileSync(arquivo + '.novo', JSON.stringify(t)); fs.renameSync(arquivo + '.novo', arquivo);
  }
  const versao = JSON.parse(window.__adobe_cep__.getHostEnvironment()).appVersion;
  // '25.6' <= '27.0.1'
  function desde(v) { const a = String(v).split('.').map(Number), b = versao.split('.').map(Number); for (let i = 0; i < a.length; i++) if ((b[i] || 0) !== a[i]) return (b[i] || 0) > a[i]; return true; }
  return { pasta, raiz, opcoes, porOpcao, versao, desde };
})();
// Os scripts de base pedem o número do Premiere aberto a quem carrega as DLLs. Aqui não há DLL: serve o desta página, que é só um nome de arquivo.
window.Sistema = { pid: () => String(process.pid) };
