// O painel do Mac de verdade no navegador, com um agente de mentira. ?versao=14.9.0&idioma=fr_FR&caso=mudo|sem-gravador&tudo=1
// Vale duas vezes: abre a página, e depois roda dentro dela no lugar do Mac.
(function () {
  const q = new URLSearchParams(location.search);
  if (!window.previaMac) {
    const x = new XMLHttpRequest(); x.open('GET', '../mac/painel.html', false); x.send();
    window.previaMac = true;
    const html = x.responseText.replace('<head>', '<head>\n  <base href="../mac/">').replace('<script src="./casa.js">', '<script src="../testes/previa-mac.js"></script>\n  <script src="./casa.js">').replace('./catalogo.js', '../bin/mods/catalogo.js');
    document.open(); document.write(html); document.close(); window.previaMac = true;
    return;
  }
  // tudo=1: abre todos os cartões e marca a página quando nenhum script falhou, para os testes do GitHub.
  if (q.get('tudo')) { let ruim = ''; window.addEventListener('error', (e) => { ruim = e.message || 'x'; }); setTimeout(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; }); document.querySelector('.editor').hidden = false;
    const presos = document.querySelectorAll('main button:disabled').length; document.documentElement.setAttribute('data-pronto', !ruim && document.querySelectorAll('.cartao').length === 15 && presos < 25 ? '1' : ruim || 'faltou'); }, 2500); }
  const versao = q.get('versao') || '27.0.1', caso = q.get('caso') || '', ouvintes = {}, IDA = 'com.threshold.mods.parenting.pede', VOLTA = 'com.threshold.mods.parenting.conta';
  window.process = { env: {}, pid: 7, platform: 'darwin' };
  window.require = (n) => ({ fs: { mkdirSync() {}, readFileSync() { throw new Error('nada'); }, writeFileSync() {}, renameSync() {} }, path: { join: (...l) => l.join('/') }, os: { homedir: () => '/Users/eu' } }[n]);
  const conta = (canal, d) => setTimeout(() => (ouvintes[VOLTA + canal] || []).forEach((f) => f({ data: encodeURIComponent(JSON.stringify(d)) })), 60);
  const desde = (v) => { const a = v.split('.').map(Number), b = versao.split('.').map(Number); return b[0] > a[0] || (b[0] === a[0] && b[1] >= a[1]); };
  const E = { versao, faltas: {}, volta: '', pausadas: 0, raiox: null, opcoes: {} };
  for (const [k, v] of [['parent', '25.6'], ['null', '25.6'], ['jl', '15.0'], ['pausar', '15.0']]) if (!desde(v)) E.faltas[k] = 'Precisa do Premiere ' + v + ' ou mais novo';
  const P = { pronto: caso !== 'sem-gravador' && desde('25.6'), falta: '', problema: '', seq: 's', linhas: [{ f: 'a', p: 'b', nome: 'Balão de fala', pai: 'Personagem com um nome bem comprido.png', aviso: '' }] };
  if (!P.pronto) { P.falta = desde('25.6') ? 'Falta o gravador do Parenting. Feche o Premiere e abra gravador.ccx, na pasta da extensão' : 'O Parenting precisa do Premiere 25.6 ou mais novo'; P.linhas = []; }
  const PROPS = [['Motion', 'Position'], ['Motion', 'Scale'], ['Motion', 'Rotation'], ['Opacity', 'Opacity'], ['Gaussian Blur', 'Blurriness']].map(([efeito, nome], i) => ({ efeito, nome, vez: 0, total: 1, qual: 0, iguais: 1, indice: i, mexe: i === 1 }));
  function responde(canal, { id, cmd, dados }) {
    window.pedidos = (window.pedidos || []).concat([[canal, cmd, dados]]);
    if (caso === 'mudo') return;
    if (!canal) return conta('', { id, r: cmd === 'estado' ? P : {} });
    if (cmd === 'estado') { for (const m of window.CATALOGO) { E.opcoes[m.id] = E.opcoes[m.id] || {}; for (const o of m.opcoes) if (o.chave && E.opcoes[m.id][o.chave] === undefined) E.opcoes[m.id][o.chave] = o.padrao; } return conta(canal, { id, r: E }); }
    if (cmd === 'opcao') { E.opcoes[dados.mod][dados.chave] = String(dados.valor); return conta(canal, { id, r: E }); }
    if (cmd === 'raiox') {
      conta(canal, { id, r: {} }); let n = 0;
      if (dados.oque === 'medir') { const anda = () => { E.raiox = n < 4 ? { estado: 'medindo', feitos: n * 6, total: 24, clipes: [], efeitos: [] } : { estado: 'pronto', texto: 'Quadro mais lento: 84 ms. Mais leve: 9 ms', clipes: [{ n: 0, ms: 71, barra: 100, faixa: '2', nome: 'Fundo com um nome bem comprido 4K.mp4', motivo: 'vídeo 4K, com 3 efeitos' }, { n: 1, ms: 22, barra: 31, faixa: '1', nome: 'Personagem.png', motivo: 'imagem 6K' }], efeitos: [{ parte: 62, vezes: 3, nome: 'Lumetri Color' }] }; conta(canal, { estado: { raiox: E.raiox } }); if (n++ < 4) setTimeout(anda, 400); }; anda(); }
      return;
    }
    const a = dados.acao, r = { texto: '', dados: null, estado: E };
    if (['ancora', 'alinhar', 'jl'].includes(a)) E.volta = { ancora: 'Ponto de âncora', alinhar: 'Alinhar e distribuir', jl: 'J-Cut e L-Cut' }[a];
    if (a === 'desfazer') { E.volta = ''; r.texto = 'Desfeito'; }
    if (a === 'pausar') { E.pausadas = 2; r.texto = '2 camadas de ajuste pausadas. Religue antes de exportar, ou o vídeo sai sem esses efeitos'; }
    if (a === 'religar') { E.pausadas = 0; r.texto = '2 camadas de ajuste religadas'; }
    if (a === 'propriedades') r.dados = { clipe: 'a', l: PROPS };
    if (a === 'expressao-ver') r.dados = { tem: false, quanto: 20, texto: '' };
    if (a === 'aninhar') return conta(canal, { id, erro: 'Este botão é para um clipe só. Para vários, use o Nest do próprio Premiere' });
    conta(canal, { id, r });
  }
  window.__adobe_cep__ = { getHostEnvironment: () => JSON.stringify({ appVersion: versao, appId: 'PPRO', appUILocale: q.get('idioma') || 'pt_BR' }), getSystemPath: () => 'file:///Users/eu/ext', getExtensionId: () => 'painel', requestOpenExtension: (i) => { window.abriu = i; },
    addEventListener: (t, f) => (ouvintes[t] = ouvintes[t] || []).push(f), dispatchEvent: (e) => { if (e.type.startsWith(IDA)) setTimeout(() => responde(e.type.slice(IDA.length), JSON.parse(decodeURIComponent(e.data))), 20); },
    evalScript: (t, f) => setTimeout(() => f(JSON.stringify({ ok: true, seq: 's', clipes: [] })), 10) };
})();
