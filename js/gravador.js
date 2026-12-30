// Conversa com o plugin UXP (uxp/parenting/main.js) por dois arquivos numa pasta do usuário.
'use strict';
(function (raiz) {
  const fs = require('fs'), path = require('path'), os = require('os');
  // Os dois lados partem da pasta do usuário: o UXP não enxerga as variáveis do Windows.
  // Mudou aqui, mude em uxp/parenting/main.js.
  const pasta = path.join(os.homedir(), ...(process.platform === 'darwin' ? ['Library', 'Application Support'] : ['AppData', 'Roaming']), 'ThresholdMods', 'parenting');
  // O relógio do Node: o do navegador anda a um passo por segundo numa página escondida, como a do agente.
  const dormir = (ms) => new Promise((f) => require('timers').setTimeout(f, ms));
  let n = 0, fila = Promise.resolve();

  async function um(cmd, dados, prazo) {
    const id = Date.now() + '-' + process.pid + '-' + ++n, ate = Date.now() + prazo, f = path.join(pasta, 'pedido.json');
    fs.mkdirSync(pasta, { recursive: true });
    // Direto, sem trocar de nome: o Windows recusa a troca enquanto o outro lado lê, e
    // ele já ignora pedido pela metade.
    fs.writeFileSync(f, JSON.stringify({ id, cmd, dados, ate }));
    while (Date.now() < ate + 500) {
      let m = null;
      try { m = JSON.parse(fs.readFileSync(path.join(pasta, 'resposta.json'), 'utf8')); } catch (e) { /* ainda escrevendo */ }
      if (m && m.id === id) {
        if (m.r.erro) throw Object.assign(new Error(m.r.erro), { gravou: !!m.r.gravou });
        return m.r;
      }
      await dormir(8);
    }
    throw Object.assign(new Error('O gravador do Parenting não respondeu'), { mudo: true });
  }
  // Um pedido por vez: o arquivo é um só.
  const pede = (cmd, dados, prazo) => { const r = fila.then(() => um(cmd, dados, prazo || 30000)); fila = r.catch(() => {}); return r; };
  raiz.Gravador = { pede, dormir };
})(window);
