// A tela das Ferramentas.
'use strict';
(function () {
  const { el, dica, recado, host, cep, $ } = Base, fs = require('fs'), path = require('path'), os = require('os');
  const MAC = process.platform === 'darwin';
  const dados = path.join(os.homedir(), ...(MAC ? ['Library', 'Application Support'] : ['AppData', 'Roaming']), 'ThresholdMods'), arquivo = path.join(dados, 'pausas.json');
  // Um ponto transparente de 100 × 100: aparece só o contorno, quando o Movimento dele está escolhido.
  const VAZIO = 'iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAYAAABw4pVUAAAAPklEQVR42u3BMQEAAADCoPVPbQsvoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgKcBnKQAAdh7HF4AAAAASUVORK5CYII=';
  // No Windows o endereço vem como file:///C:/…; no Mac a primeira barra faz parte do caminho.
  const pasta = decodeURIComponent(cep.getSystemPath('extension').replace(/^file:\/\//, '')).replace(/^\/(?=[A-Za-z]:)/, '');
  const escapado = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  const avalia = (t) => new Promise((ok) => cep.evalScript(t, ok));
  const carregou = avalia('$.evalFile(' + escapado(pasta + '/jsx/ferramentas.jsx') + ');1');
  async function jsx(nome, d) {
    await carregou;
    let v;
    try { v = JSON.parse(await avalia('$.thresholdFerramentas.' + nome + '(' + escapado(d || {}) + ')')); } catch (e) { throw new Error('O Premiere não respondeu'); }
    if (!v.ok) throw new Error(v.erro);
    return v;
  }
  const disco = {
    ler() { try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw new Error('Não consegui ler a lista de camadas pausadas'); } },
    gravar(t) { fs.mkdirSync(dados, { recursive: true }); fs.writeFileSync(arquivo + '.novo', JSON.stringify(t)); fs.renameSync(arquivo + '.novo', arquivo); },
    // Ao lado do projeto, para ir junto quando ele mudar de lugar.
    imagem(projeto) {
      const d = path.join(path.dirname(projeto.replace(/^\\\\\?\\/, '')), 'PrimeMod'), f = path.join(d, 'null.png');
      if (!fs.existsSync(f)) { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(f, Buffer.from(VAZIO, 'base64')); }
      return f;
    },
  };

  let E = { pronto: false, linhas: [] }, ocupado = false, ver = { pausadas: 0 };
  const pede = Elo.chamar((e) => { E = e; desenhar(); });
  const F = Ferramentas.criar({ host, jsx, elo: pede, estado: () => E, disco });

  const NOMES = [['em cima, à esquerda', 'em cima, no meio', 'em cima, à direita'], ['no meio, à esquerda', 'no centro', 'no meio, à direita'], ['embaixo, à esquerda', 'embaixo, no meio', 'embaixo, à direita']];
  NOMES.forEach((l, y) => l.forEach((nome, x) => { const b = el('button'); b.setAttribute('aria-label', 'Âncora ' + nome); b.title = nome; b.onclick = () => fazer(() => F.ancora(x / 2, y / 2)); $('#pontos').append(b); }));

  function desenhar() {
    for (const b of document.querySelectorAll('#pontos button')) b.disabled = ocupado;
    $('#voltar-ancora').disabled = ocupado || !F.temVolta();
    $('#null').disabled = ocupado || !E.pronto;
    $('#falta').textContent = E.pronto ? '' : E.falta || 'Esperando o Parenting…'; $('#falta').hidden = E.pronto;
    $('#pausar').disabled = $('#religar').disabled = ocupado;
    $('#pausadas').hidden = !ver.pausadas;
    $('#pausadas span').textContent = (ver.pausadas === 1 ? '1 camada pausada' : ver.pausadas + ' camadas pausadas') + ': o vídeo exportado sairia sem ela' + (ver.pausadas === 1 ? '' : 's');
  }
  async function olhar() { try { ver = await F.verCamadas(); } catch (e) { ver = { pausadas: 0 }; } desenhar(); }
  async function fazer(f) {
    if (ocupado) return;
    ocupado = true; desenhar(); recado('Trabalhando…');
    try { recado(await f(), 'bom'); } catch (e) { recado(e.message, 'ruim'); }
    ocupado = false; await olhar();
  }
  $('#voltar-ancora').onclick = () => fazer(F.voltarAncora);
  $('#null').onclick = () => fazer(F.criarNull);
  $('#pausar').onclick = () => fazer(F.pausar);
  $('#religar').onclick = () => fazer(F.religar);
  $('#t-ancora').append(dica('Muda a âncora dos clipes selecionados sem a imagem sair do lugar, no quadro da agulha. O Ctrl+Z do Premiere não enxerga esta mudança: use Voltar'));
  $('#t-null').append(dica('Cria uma imagem invisível acima dos clipes selecionados e faz todos seguirem ela. Mova, gire ou aumente o null no Effect Controls'));
  $('#t-camadas').append(dica('Desliga as camadas de ajuste com efeito e depois religa só as que desligou. O Ctrl+Z do Premiere não enxerga esta mudança: use Religar'));

  // Perguntar custa uma volta pela timeline inteira: só quando o painel ganha o foco.
  addEventListener('focus', () => { if (!ocupado) olhar(); });
  (async () => {
    desenhar(); olhar();
    for (let mudo = 0; ;) {
      try { E = await pede('estado', {}, 5000); mudo = 0; } catch (e) { if (++mudo > 1) E = { pronto: false, falta: e.message, linhas: [] }; }
      if (!ocupado) desenhar();
      await new Promise((f) => setTimeout(f, E.pronto ? 5000 : 1500));
    }
  })();
})();
