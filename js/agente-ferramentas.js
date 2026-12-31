// Âncora, null de controle e pausa das camadas de ajuste, atendidas pelo agente escondido.
// Quem pede: a grade do Effect Controls e a lista Parent (mod Curvas) e o botão direito do clipe (mod Null e camadas de ajuste).
// No Mac quem pede é o painel (mac/agente.js), e o agente do Windows nunca roda lá.
'use strict';
window.Oficina = (function () {
  const MAC = process.platform === 'darwin';
  if (MAC && !window.Casa) return null; // sem mac/casa.js não há quem peça
  const fs = require('fs'), path = require('path'), os = require('os'), cep = Base.cep;
  const dados = MAC ? Casa.pasta : path.join(os.homedir(), 'AppData', 'Roaming', 'ThresholdMods'), arquivo = path.join(dados, 'pausas.json');
  // Um ponto transparente de 100 × 100: aparece só o contorno, quando o Movimento dele está escolhido.
  const VAZIO = 'iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAYAAABw4pVUAAAAPklEQVR42u3BMQEAAADCoPVPbQsvoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgKcBnKQAAdh7HF4AAAAASUVORK5CYII=';
  const pasta = MAC ? Casa.raiz : decodeURIComponent(cep.getSystemPath('extension').replace(/^file:\/\/\/?/, ''));
  const escapado = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  const avalia = (t) => new Promise((ok) => cep.evalScript(t, ok));
  let carregou = null, guardado = null;
  async function jsx(nome, d) {
    // No Mac não há o motor que junta tudo num Ctrl+Z: o script grava direto e devolve como estava, para o voltar() daqui.
    if (MAC && nome === 'ancPor') d = { ...d, direto: true };
    await (carregou = carregou || avalia('$.evalFile(' + escapado(pasta + '/jsx/ferramentas.jsx') + ');1'));
    let v;
    try { v = JSON.parse(await avalia('$.thresholdFerramentas.' + nome + '(' + escapado(d || {}) + ')')); } catch (e) { throw new Error('O Premiere não respondeu'); }
    if (!v.ok) throw new Error(v.erro);
    if (v.antes) guardado = v.torto ? null : { seq: d.seq, itens: v.antes };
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
  // O "Ativar" do menu do Premiere, para o que está escolhido: quem o alcança é a DLL do mod (mods/premiere-null-ajuste/mod.cpp). Um
  // arquivo vazio é o pedido; ele some quando foi atendido.
  const daDll = (nome) => path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'null-ajuste-' + Sistema.pid() + nome);
  async function menu(qual) {
    const pedido = daDll('-' + qual + '.fazer');
    fs.writeFileSync(pedido, '');
    for (let i = 0; i < 200; i++) { await Gravador.dormir(20); if (!fs.existsSync(pedido)) return; }
    try { fs.unlinkSync(pedido); } catch (e) { return; }
    throw new Error('O Premiere não respondeu');
  }
  const nativo = {
    async ligado() { await menu('ver'); const r = fs.readFileSync(daDll('.txt'), 'utf8'); return r === '1' ? true : r === '0' ? false : null; },
    trocar: () => menu('trocar'),
  };
  const F = Ferramentas.criar({ nativo, espera: Gravador.dormir, host: Base.host, jsx, elo: (cmd, d) => Vivo.ligar(d.seq, d.filhos, d.pai), estado: Vivo.estado, disco });

  // botao: 0 nenhum, 2 Religar. Sem o Curvas ligado não há onde desenhar: vai para o painel Events do Premiere.
  // tipo: 'erro', 'bom', 'atencao' ou '' (o Curvas escolhe). Recado de uma linha só, sem dizer o tipo, é sempre um motivo de não ter dado.
  const avisa = (titulo, detalhe, botao, tipo = detalhe || botao ? '' : 'erro') => { if (!Vivo.aviso(botao || 0, titulo, detalhe || '', tipo)) jsx('avisar', { texto: Idioma.t(titulo + (detalhe ? '. ' + detalhe : '')) }).catch(() => {}); };

  // Quantas camadas estão pausadas na sequência aberta: o Curvas avisa na exportação, e o menu mostra o Religar.
  // aberta: antes do 25.6 o Parenting não anda, e quem diz qual sequência está aberta é o mod (abriu).
  let pausadas = -1, seq = '', aberta = '';
  const nota = () => path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'pausadas-' + Sistema.pid() + '.txt');
  function conta(n) {
    pausadas = n;
    Vivo.manda('Y\t' + n);
    try { if (n) fs.writeFileSync(nota(), String(n)); else fs.unlinkSync(nota()); } catch (e) { /* não havia */ }
  }
  async function conferir() {
    const s = Vivo.velho ? aberta : Vivo.estado().seq;
    if (s === seq) return;
    seq = s;
    // Olhar todos os clipes só quando há algo anotado para esta sequência.
    const tem = s && Object.keys(disco.ler()).some((k) => k.endsWith('|' + s));
    conta(tem ? (await F.verCamadas()).pausadas : 0);
  }
  setInterval(() => { conferir().catch(() => {}); }, 2000);

  let fila = Promise.resolve();
  const faz = (f) => (fila = fila.then(f).catch((e) => avisa(e.message)));
  // A conta também muda quando não deu: depois de um Ctrl+Z o menu ainda oferecia "Religar (1)", e clicar nele não o tirava de lá.
  const camadas = (f, botao, detalhe) => faz(async () => { let t; try { t = await f(); } finally { conta((await F.verCamadas()).pausadas); } avisa(t, detalhe, botao, botao ? '' : 'bom'); });
  const pausar = () => camadas(F.pausar, 2, 'Religue antes de exportar, ou o vídeo sai sem esses efeitos'), religar = () => camadas(F.religar);
  const criarNull = () => faz(F.criarNull), ancora = (fx, fy) => faz(() => F.ancora(fx, fy));

  let movimento = '';
  return {
    pausar, religar, criarNull, ancora,
    // Só no Mac: põe a Âncora e a Posição como estavam antes da última gravação. Devolve false se não havia o que voltar.
    async voltar() { const g = guardado; guardado = null; if (!g) return false; await jsx('ancPor', g); guardado = null; return true; },
    temVolta: () => !!guardado,
    abriu(s) { aberta = s; },
    // Para os mods que mexem no Movimento: as funções de jsx/ferramentas.jsx, e o recado na tela.
    jsx, avisa,
    // A tela do Curvas abriu agora: não sabe de nada ainda.
    ligou() { if (movimento) Vivo.manda('G\t' + movimento); if (pausadas > 0) Vivo.manda('Y\t' + pausadas); },
    async selecionou() { if (movimento) return; try { movimento = (await jsx('nomeMovimento')).nome; } catch (e) { return; } if (movimento) Vivo.manda('G\t' + movimento); },
    // Devolve true se o pedido era daqui.
    pedido(l) {
      const c = l.split('\t');
      if (c[0] === 'PA') ancora(Number(c[1]) / 2, Number(c[2]) / 2);
      else if (c[0] === 'PN') criarNull();
      else if (c[0] === 'PY') religar();
      else return false;
      return true;
    },
  };
})();
