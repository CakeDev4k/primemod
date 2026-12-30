// Âncora, null de controle e pausa das camadas de ajuste, atendidas pelo agente escondido.
// Quem pede: a grade do Effect Controls e a lista Parent (mod Curvas) e o botão direito do clipe (mod Null e camadas de ajuste).
'use strict';
window.Oficina = (function () {
  if (process.platform === 'darwin') return null; // os mods que chamam isto são DLLs do Windows
  const fs = require('fs'), path = require('path'), os = require('os'), cep = Base.cep;
  const dados = path.join(os.homedir(), 'AppData', 'Roaming', 'ThresholdMods'), arquivo = path.join(dados, 'pausas.json');
  // Um ponto transparente de 100 × 100: aparece só o contorno, quando o Movimento dele está escolhido.
  const VAZIO = 'iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAYAAABw4pVUAAAAPklEQVR42u3BMQEAAADCoPVPbQsvoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgKcBnKQAAdh7HF4AAAAASUVORK5CYII=';
  const pasta = decodeURIComponent(cep.getSystemPath('extension').replace(/^file:\/\/\/?/, ''));
  const escapado = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  const avalia = (t) => new Promise((ok) => cep.evalScript(t, ok));
  let carregou = null;
  async function jsx(nome, d) {
    await (carregou = carregou || avalia('$.evalFile(' + escapado(pasta + '/jsx/ferramentas.jsx') + ');1'));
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
  const F = Ferramentas.criar({ host: Base.host, jsx, elo: (cmd, d) => Vivo.ligar(d.seq, d.filhos, d.pai), estado: Vivo.estado, disco });

  // botao: 0 nenhum, 2 Religar. Sem o Curvas ligado não há onde desenhar: vai para o painel Events do Premiere.
  const avisa = (titulo, detalhe, botao) => { if (!Vivo.aviso(botao || 0, titulo, detalhe || '')) jsx('avisar', { texto: titulo + (detalhe ? '. ' + detalhe : '') }).catch(() => {}); };

  // Quantas camadas estão pausadas na sequência aberta: o Curvas avisa na exportação, e o menu mostra o Religar.
  let pausadas = -1, seq = '';
  const nota = () => path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'pausadas-' + Sistema.pid() + '.txt');
  function conta(n) {
    pausadas = n;
    Vivo.manda('Y\t' + n);
    try { if (n) fs.writeFileSync(nota(), String(n)); else fs.unlinkSync(nota()); } catch (e) { /* não havia */ }
  }
  async function conferir() {
    const s = Vivo.estado().seq;
    if (s === seq) return;
    seq = s;
    // Olhar todos os clipes só quando há algo anotado para esta sequência.
    const tem = s && Object.keys(disco.ler()).some((k) => k.endsWith('|' + s));
    conta(tem ? (await F.verCamadas()).pausadas : 0);
  }
  setInterval(() => { conferir().catch(() => {}); }, 2000);

  let fila = Promise.resolve();
  const faz = (f) => (fila = fila.then(f).catch((e) => avisa(e.message)));
  const camadas = (f, botao, detalhe) => faz(async () => { const t = await f(); conta((await F.verCamadas()).pausadas); avisa(t, detalhe, botao); });
  const pausar = () => camadas(F.pausar, 2, 'Religue antes de exportar, ou o vídeo sai sem esses efeitos'), religar = () => camadas(F.religar);
  const criarNull = () => faz(F.criarNull);

  let movimento = '';
  return {
    pausar, religar, criarNull,
    // A tela do Curvas abriu agora: não sabe de nada ainda.
    ligou() { if (movimento) Vivo.manda('G\t' + movimento); if (pausadas > 0) Vivo.manda('Y\t' + pausadas); },
    async selecionou() { if (movimento) return; try { movimento = (await jsx('nomeMovimento')).nome; } catch (e) { return; } if (movimento) Vivo.manda('G\t' + movimento); },
    // Devolve true se o pedido era daqui.
    pedido(l) {
      const c = l.split('\t');
      if (c[0] === 'PA') faz(() => F.ancora(Number(c[1]) / 2, Number(c[2]) / 2));
      else if (c[0] === 'PN') criarNull();
      else if (c[0] === 'PY') religar();
      else return false;
      return true;
    },
  };
})();
