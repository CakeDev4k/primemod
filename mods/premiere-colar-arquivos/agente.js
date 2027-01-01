// Ctrl + V na timeline (mod.cpp): guarda a imagem ao lado do projeto e põe na agulha o que foi copiado.
'use strict';
Agente.mod('premiere-colar-arquivos', (A) => {
  const fs = require('fs'), path = require('path'), os = require('os');
  const chama = A.script('colar.jsx', 'thresholdColar');
  const SOM = /\.(wav|mp3|m4a|aac|aiff?|flac|ogg|wma)$/i, IMAGEM = /\.(png|jpe?g|jfif|gif|bmp|dib|tiff?|tga|psd|ai|eps|webp|heic|heif|exr|dpx|svg)$/i;
  // Abririam outra janela ou trariam um projeto inteiro. O avif o Premiere não abre, e leva uns 40 s para dizer isso.
  const NAO = /\.(prproj|prin|aep|aepx|aet|mogrt|xml|edl|aaf|omf|exe|msi|bat|cmd|ps1|lnk|url|zip|rar|7z|txt|docx?|pdf|avif)$/i;
  const dois = (n) => String(n).padStart(2, '0');
  const agora = (d = new Date()) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())} ${dois(d.getHours())}.${dois(d.getMinutes())}.${dois(d.getSeconds())}`;
  let fila = Promise.resolve();

  // Nunca por cima de um arquivo que já existe: outro clipe pode estar usando.
  function guardar(de, pasta, nome) {
    const { name, ext } = path.parse(nome);
    fs.mkdirSync(pasta, { recursive: true });
    for (let i = 1; ; i++) {
      const para = path.join(pasta, name + (i > 1 ? ' ' + i : '') + ext);
      try { fs.copyFileSync(de, para, fs.constants.COPYFILE_EXCL); return para; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
  }
  async function colar(texto) {
    const [tipo, ...l] = texto.split('\n').map((x) => x.trim()).filter(Boolean);
    if (tipo !== 'imagem' && tipo !== 'arquivos') throw new Error('Não consegui ler a imagem copiada');
    const pastaDe = async () => {
      const { caminho } = await chama('projeto');
      if (!caminho) throw new Error('Salve o projeto antes de colar: a imagem fica guardada ao lado dele');
      return path.join(path.dirname(caminho.replace(/^\\\\\?\\/, '')), 'PrimeMod', 'Colados');
    };
    let vao = [];
    const fora = [];
    if (tipo === 'imagem') {
      try { vao = [guardar(l[0], await pastaDe(), `Colado ${agora()}.png`)]; } finally { fs.unlink(l[0], () => {}); }
    } else {
      const temp = os.tmpdir().toLowerCase() + path.sep;
      for (const f of l) {
        let s = null;
        try { s = fs.statSync(f); } catch (e) { /* sumiu */ }
        if (!s || !s.isFile() || NAO.test(f)) fora.push(path.basename(f));
        // O que está na pasta temporária some sozinho um dia, e o clipe ficaria offline.
        else vao.push(f.toLowerCase().startsWith(temp) ? guardar(f, await pastaDe(), path.basename(f)) : f);
      }
      vao.sort((a, b) => path.basename(a).localeCompare(path.basename(b), undefined, { numeric: true }));
    }
    if (vao.length) {
      const r = await chama('colar', { itens: vao.map((f) => ({ f, tipo: SOM.test(f) ? 'som' : IMAGEM.test(f) ? 'imagem' : 'video' })) });
      fora.push(...r.falhas.map((i) => path.basename(vao[i])));
    }
    if (fora.length) throw new Error('Não deu para colar: ' + fora.slice(0, 3).join(', ') + (fora.length > 3 ? ` e mais ${fora.length - 3}` : ''));
  }
  // Um de cada vez, na ordem em que foram pedidos: cada um começa onde o anterior acabou.
  return { 'colar-arquivos': (texto) => (fila = fila.then(() => colar(texto)).catch((e) => A.ferramentas.avisa(e.message))) };
});
