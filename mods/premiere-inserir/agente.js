// Atende o menu do espaço vazio da timeline (mod.cpp), e deixa pronto para ele o que só o Premiere sabe.
'use strict';
Agente.mod('premiere-inserir', (A) => {
  const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
  const modelo = A.script('modelo.jsx', 'thresholdInserirModelo'), chama = A.script('inserir.jsx', 'thresholdInserir');
  const SOM = /\.(wav|mp3|m4a|aac|aiff?|flac|ogg|wma)$/i, IMAGEM = /\.(png|jpe?g|jfif|gif|bmp|dib|tiff?|tga|psd|ai|eps|webp|heic|heif|exr|dpx|svg|avif)$/i;
  const NAO = /\.(prproj|prin|aep|aepx|aet|mogrt|xml|edl|aaf|omf|exe|msi|bat|cmd|ps1|lnk|url|zip|rar|7z|txt|docx?|pdf)$/i;
  const casa = path.join(process.env.LOCALAPPDATA, 'ThresholdMods'), guardado = path.join(casa, 'inserir.json'), daCasa = decodeURIComponent(Base.cep.getSystemPath('hostApplication').replace(/^file:\/\/\/?/, ''));
  const premiere = path.dirname(daCasa), dois = (n) => String(n).padStart(2, '0');
  const agora = (d = new Date()) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())} ${dois(d.getHours())}.${dois(d.getMinutes())}.${dois(d.getSeconds())}`;
  let cores = [], usados = [], projeto = null, cena = null, ultimo = '', hist = null, temModelo = null;
  try { const g = JSON.parse(fs.readFileSync(guardado, 'utf8')); if (Array.isArray(g.cores)) cores = g.cores.filter((c) => /^[0-9A-F]{6}$/.test(c)).slice(0, 6); } catch (e) { /* ainda não há */ }

  // ---- o que o menu mostra
  const limpo = (s) => String(s).replace(/[\t\r\n]+/g, ' ');
  function deixar() {
    if (!cena) return;
    const t = [`C ${cena.fps} ${cena.zero} ${cena.pula}`, ...cores.map((c) => '#' + c), ...usados.map((u) => `U\t${u.id}\t${limpo(u.nome)}`)].join('\n') + '\n';
    if (t !== ultimo) A.escrever('inserir-' + A.pid() + '.txt', ultimo = t);
  }
  function usou(itens) { for (const i of itens.slice().reverse()) usados = [i, ...usados.filter((u) => u.id !== i.id)].slice(0, 12); }
  // Quem acabou de entrar na timeline fica selecionado: se o histórico andou, é ele. Só clicar num clipe não conta.
  A.relogio(1000, async (e) => {
    const andou = hist !== null && e.hist !== hist;
    hist = e.hist;
    const c = await chama('cena', { selecao: andou });
    if (!c.seq) return;
    if (c.projeto !== projeto) { projeto = c.projeto; usados = []; }
    cena = c; usou(c.itens); deixar();
  }, 30000);

  // ---- o que o menu pede
  // Nunca por cima de um arquivo que já existe: outro clipe pode estar usando.
  function guardar(de, pasta, nome) {
    const { name, ext } = path.parse(nome);
    fs.mkdirSync(pasta, { recursive: true });
    for (let i = 1; ; i++) {
      const para = path.join(pasta, name + (i > 1 ? ' ' + i : '') + ext);
      try { fs.copyFileSync(de, para, fs.constants.COPYFILE_EXCL); return para; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
  }
  async function aoLado(...p) {
    const { caminho } = await chama('projeto');
    if (!caminho) throw new Error('Salve o projeto antes: o arquivo fica guardado ao lado dele');
    return path.join(path.dirname(caminho.replace(/^\\\\\?\\/, '')), 'PrimeMod', ...p);
  }
  // Uma imagem transparente, a mesma do "Criar null de controle" quando ela já existe.
  function vazia() {
    const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
    const parte = (nome, d) => { const t = Buffer.concat([Buffer.from(nome), d]), r = Buffer.alloc(t.length + 8); r.writeUInt32BE(d.length, 0); t.copy(r, 4); r.writeUInt32BE(crc(t), t.length + 4); return r; };
    const c = Buffer.alloc(13); c.writeUInt32BE(100, 0); c.writeUInt32BE(100, 4); c[8] = 8; c[9] = 6;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), parte('IHDR', c), parte('IDAT', zlib.deflateSync(Buffer.alloc(401 * 100))), parte('IEND', Buffer.alloc(0))]);
  }
  function separar(texto) {
    const d = { arquivos: [] };
    for (const l of texto.split('\n')) { const i = l.indexOf('='); if (i < 1) continue; const k = l.slice(0, i), v = l.slice(i + 1).trim(); if (k === 'f') d.arquivos.push(v); else d[k] = v; }
    for (const k of ['quadro', 'folga', 'faixa', 'w', 'h', 'baixo']) if (d[k] !== undefined) d[k] = Number(d[k]);
    return d;
  }
  const NOVO = { ajuste: 'Camada de ajuste', cor: 'Cor sólida' };
  const tipo = (f) => (SOM.test(f) ? 'som' : IMAGEM.test(f) ? 'imagem' : 'video');
  // O tamanho e a taxa vêm da sequência aberta; o som, do modelo, e setSettings não o conserta depois. Num "mono discrete" a faixa A1 sai
  // só no canal esquerdo: serve apenas o estéreo comum, de 48 kHz.
  function estereo(f) {
    let t; try { t = fs.readFileSync(f, 'utf8'); } catch (e) { return false; }
    const v = (k) => { const m = t.match(new RegExp('<' + k + '>(\\d+)<')); return m ? Number(m[1]) : null; };
    return v('AudioChannelType') === 1 && v('AudioFrameRate') === 5292000 && !v('InitialNumberOfFiveOneTracks') && !v('InitialNumberOfMonoTracks') && (v('AdaptiveNumChannels') || 2) === 2;
  }
  function modeloDeSequencia() {
    if (temModelo) return temModelo;
    const olha = (d, n) => { let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return ''; } for (const x of l) { const p = path.join(d, x.name), r = x.isDirectory() ? n && olha(p, n - 1) : /\.sqpreset$/i.test(x.name) && estereo(p) && p; if (r) return r; } return ''; };
    const raiz = path.join(premiere, 'Settings', 'SequencePresets');
    return temModelo = olha(path.join(raiz, 'HD 1080p'), 1) || olha(path.join(raiz, 'Digital SLR'), 2) || olha(raiz, 4);
  }

  // Quem manda o comando do Premiere é a DLL: o arquivo vazio pede, e some quando ela mandou.
  async function escrever(onde) {
    const nome = `inserir-${A.pid()}-texto.fazer`, arquivo = path.join(casa, nome);
    await chama('antesDoTexto', onde);
    A.escrever(nome, '');
    for (let i = 0; fs.existsSync(arquivo); i++) { if (i === 100) { fs.unlink(arquivo, () => {}); throw new Error('O Premiere não criou o texto'); } await A.espera(30); }
    for (let i = 0; i < 60; i++) { const r = await chama('depoisDoTexto', {}); if (r.postos) return; await A.espera(50); }
    throw new Error('O Premiere não criou o texto');
  }

  async function inserir(texto) {
    const d = separar(texto), onde = { quadro: d.quadro, folga: d.folga, faixa: d.faixa }, fora = [];
    let r;
    if (d.o === 'falhou') throw new Error('Não consegui ler o que foi copiado');
    if (d.o === 'link') {
      const ha = JSON.parse(window.__adobe_cep__.getExtensions(JSON.stringify(['com.threshold.primedrop.panel'])) || '[]');
      if (!ha.length) throw new Error('O PrimeDrop não está instalado');
      return void Base.cep.requestOpenExtension('com.threshold.primedrop.panel', '');
    }
    if (d.o === 'sequencia') {
      const m = modeloDeSequencia();
      if (!m) throw new Error('Não achei os modelos de sequência do Premiere');
      await chama('sequencia', { nome: d.nome || `${A.t('Sequência')} ${agora()}`, modelo: m, w: d.w, h: d.h });
      return;
    }
    if (d.o === 'texto') return escrever(onde);
    if (NOVO[d.o]) {
      await modelo('pronto');
      r = await chama('por', { ...onde, o: d.o, cor: d.cor, baixo: d.baixo, nome: A.t(NOVO[d.o]) });
      if (d.o === 'cor' && !/^(000000|FFFFFF)$/.test(d.cor)) { cores = [d.cor, ...cores.filter((c) => c !== d.cor)].slice(0, 6); fs.writeFileSync(guardado + '.novo', JSON.stringify({ cores })); fs.renameSync(guardado + '.novo', guardado); }
    } else if (d.o === 'null') {
      const p = await aoLado(), f = path.join(p, 'null.png');
      if (!fs.existsSync(f)) { fs.mkdirSync(p, { recursive: true }); fs.writeFileSync(f, vazia()); }
      r = await chama('por', { ...onde, o: 'arquivos', nome: 'Null', itens: [{ f, tipo: 'imagem' }] });
    } else if (d.o === 'item') {
      r = await chama('por', { ...onde, o: 'item', id: d.id });
      if (!r.postos) { usados = usados.filter((u) => u.id !== d.id); fora.push(d.nome); }
    } else {
      let vao = [];
      if (d.o === 'imagem') { const f = d.arquivos[0]; try { vao = [guardar(f, await aoLado('Colados'), `Colado ${agora()}.png`)]; } finally { fs.unlink(f, () => {}); } } else {
        const temp = os.tmpdir().toLowerCase() + path.sep;
        for (const f of d.arquivos) {
          let s = null;
          try { s = fs.statSync(f); } catch (e) { /* sumiu */ }
          if (!s || !s.isFile() || NAO.test(f)) fora.push(path.basename(f));
          // O que está na pasta temporária some sozinho um dia, e o clipe ficaria offline.
          else vao.push(f.toLowerCase().startsWith(temp) ? guardar(f, await aoLado('Colados'), path.basename(f)) : f);
        }
      }
      if (vao.length) { r = await chama('por', { ...onde, o: 'arquivos', itens: vao.map((f) => ({ f, tipo: tipo(f) })) }); fora.push(...r.falhas.map((i) => path.basename(vao[i]))); }
    }
    if (r) { usou(r.itens); deixar(); }
    if (fora.length) throw new Error('Não deu para inserir: ' + fora.slice(0, 3).join(', ') + (fora.length > 3 ? ` e mais ${fora.length - 3}` : ''));
    if (r && !r.postos) throw new Error('Não deu para inserir aqui: confira se a faixa está travada');
  }
  let fila = Promise.resolve();
  return { inserir: (texto) => (fila = fila.then(() => inserir(texto)).catch((e) => A.ferramentas.avisa(e.message))) };
});
