// Prepara o que o instalador vai distribuir, a partir do que o build.ps1 montou. Não publica nada.
//   node empacotar.mjs --nova-chave <arquivo.pem>    uma vez só; pede uma senha e troca chave-publica.txt
//   node empacotar.mjs <pasta vazia> <arquivo.pem> [painel assinado] [instalador do app]
//       painel/, mods/<id>/ e lista.json. O painel assinado é a pasta de um ZXP extraído: sem ela, o app não instala o painel.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ler, paletas, marcaDoEfeito } from './catalogo.mjs';
const { COMECO, sha, conferir, lerLacre } = createRequire(import.meta.url)('./js/instalados.js');
const RAIZ = path.dirname(fileURLToPath(import.meta.url));
// Escolhido um a um: o que não está aqui não sai deste PC.
const PAINEL = ['CSXS', 'js', 'jsx', 'styles', 'uxp', 'index.html', 'agente.html', 'aplicar.ps1', 'instalar-gravador.cmd', 'instalar-gravador.ps1',
  'AVISOS.md', 'LICENCA', 'chave-publica.txt', 'bin/motor.dll', 'bin/motor.sha256', 'bin/carregar.exe'];

const hash = (b) => sha(crypto, b);
const assinar = (k, b) => crypto.sign('sha256', b, { key: k, dsaEncoding: 'ieee-p1363' });
export const publica = (k) => { const j = crypto.createPublicKey(k).export({ format: 'jwk' }); return Buffer.concat([j.x, j.y].map((v) => Buffer.from(v, 'base64url'))).toString('hex'); };

function novaChave(arquivo, senha, raiz = RAIZ) {
  const f = path.resolve(arquivo);
  if (!path.relative(raiz, f).startsWith('..') && !path.isAbsolute(path.relative(raiz, f))) throw new Error('A chave não pode ficar dentro do projeto: ele vai ser público');
  if (senha.length < 12) throw new Error('A senha precisa de pelo menos 12 letras');
  const { privateKey: k } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  // "wx": nunca por cima de uma chave que já existe. Sem ela, ninguém que instalou recebe atualização.
  fs.writeFileSync(f, k.export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase: senha }), { flag: 'wx' });
  fs.writeFileSync(path.join(raiz, 'chave-publica.txt'), publica(k) + '\n');
}

export function empacotar(saida, k, { raiz = RAIZ, bin = path.join(raiz, 'bin'), chave = fs.readFileSync(path.join(raiz, 'chave-publica.txt'), 'utf8'), assinado, app } = {}) {
  if (publica(k) !== chave.trim()) throw new Error('Esta não é a chave de chave-publica.txt: o painel recusaria tudo');
  if (fs.existsSync(saida) && fs.readdirSync(saida).length) throw new Error('A pasta de saída precisa estar vazia');
  const por = (nome, b) => { const f = path.join(saida, nome); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); return hash(b); };
  const dll = fs.readFileSync(path.join(bin, 'motor.dll'));
  if (hash(dll) !== fs.readFileSync(path.join(bin, 'motor.sha256'), 'utf8').trim() || !dll.includes(chave.trim())) throw new Error('O motor não foi montado com esta chave. Rode build.ps1');

  const painel = {}, leva = (de, nome) => {
    if (fs.statSync(de).isDirectory()) for (const f of fs.readdirSync(de)) leva(path.join(de, f), nome + '/' + f);
    else painel[nome] = por('painel/' + nome, nome === 'chave-publica.txt' ? Buffer.from(chave.trim() + '\n') : fs.readFileSync(de));
  };
  for (const n of PAINEL) leva(n.startsWith('bin/') ? path.join(bin, n.slice(4)) : path.join(raiz, n), n);

  // Assinar não pode ter mudado nada do que foi montado aqui; só entra o que a Adobe pede.
  if (assinado) {
    const tem = fs.readdirSync(assinado, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(assinado, path.join(f.parentPath, f.name)).replace(/\\/g, '/'));
    for (const [f, h] of Object.entries(painel)) if (!tem.includes(f) || hash(fs.readFileSync(path.join(assinado, f))) !== h) throw new Error(`O painel assinado não é este: ${f} é diferente`);
    if (!tem.includes('META-INF/signatures.xml')) throw new Error('O painel assinado não tem assinatura');
    for (const f of tem) if (!painel[f]) { if (!/^(META-INF\/signatures\.xml|mimetype)$/.test(f)) throw new Error('O painel assinado tem um arquivo a mais: ' + f); leva(path.join(assinado, f), f); }
  }

  const mods = [];
  for (const { bibliotecas, ...m } of ler(path.join(raiz, 'mods'))) {
    const fonte = path.join(raiz, 'mods', m.id), f = lerLacre(COMECO + fs.readFileSync(path.join(bin, 'mods', m.id + '.ficha'), 'utf8')), d = fs.readFileSync(path.join(bin, 'mods', m.id + '.dll'));
    if (hash(d) !== f.sha256 || f.versao !== m.versao) throw new Error(`${m.id}: bin não é desta versão. Rode build.ps1`);
    const vai = { 'mod.json': Buffer.from(JSON.stringify(m)), padroes: fs.readFileSync(path.join(bin, 'mods', m.id + '.padroes')) };
    for (const a of fs.readdirSync(fonte)) if (/\.jsx?$/.test(a)) vai[a] = fs.readFileSync(path.join(fonte, a));
    if (paletas(fs.readFileSync(path.join(fonte, 'mod.cpp'), 'utf8').replace(/\r/g, '')).length) vai['paletas.js'] = fs.readFileSync(path.join(bin, 'mods', 'paletas.js'));
    // O efeito viaja na pasta do mod, no mesmo lacre. Quem o põe na pasta da Adobe é o app, com a permissão de administrador.
    const efeito = m.efeito ? m.efeito.split('/')[1] : '';
    if (efeito) {
      const aex = path.join(bin, 'efeito', efeito + '.aex'), marca = path.join(bin, 'efeito', efeito + '.marca'), monte = `Rode efeitos/${m.efeito.split('/')[0]}/montar.ps1`;
      if (!fs.existsSync(aex) || !fs.existsSync(marca)) throw new Error(`${m.id}: falta o efeito ${efeito}. ${monte}`);
      const b = fs.readFileSync(aex);
      if (fs.readFileSync(marca, 'utf8').trim() !== marcaDoEfeito(m.efeito.split('/')[0], raiz) + ' ' + hash(b)) throw new Error(`${m.id}: o efeito ${efeito} não é deste código. ${monte}`);
      vai[efeito + '.aex'] = b;
    }
    const { de, ate, firme } = m.premiere;
    let t = COMECO + Object.entries({ id: m.id, versao: m.versao, ...(de && { de }), ...(ate && { ate }), ...(firme && { firme: 1 }), sha256: por(`mods/${m.id}/mod.dll`, d) }).map(([a, b]) => `${a}=${b}\n`).join('');
    for (const [a, b] of Object.entries(vai)) t += `arquivo:${a}=${por(`mods/${m.id}/${a}`, b)}\n`;
    const lacre = por(`mods/${m.id}/lacre.txt`, Buffer.from(t));
    por(`mods/${m.id}/lacre.assinatura`, assinar(k, Buffer.from(t)));
    mods.push({ id: m.id, nome: m.nome, resumo: m.resumo, autor: m.autor, versao: m.versao, grupo: m.grupo || '', icone: m.icone || '', premiere: m.premiere, ...(efeito && { efeito }), lacre });
  }
  const versao = /ExtensionBundleVersion="([^"]+)"/.exec(fs.readFileSync(path.join(raiz, 'CSXS', 'manifest.xml'), 'utf8'))[1];
  let doApp;
  if (app) {
    const v = /^PrimeMod_(\d+\.\d+\.\d+)_x64-setup\.exe$/.exec(path.basename(app));
    if (!v) throw new Error('O instalador do app precisa se chamar PrimeMod_<versão>_x64-setup.exe');
    doApp = { versao: v[1], arquivo: v[0], sha256: por(v[0], fs.readFileSync(app)) };
  }
  const lista = Buffer.from(JSON.stringify({ tipo: 'primemod-lista', numero: Math.floor(Date.now() / 1000), painel: { versao, arquivos: painel }, mods, app: doApp }, null, 1));
  por('lista.json', lista); por('lista.assinatura', assinar(k, lista));
  if (!conferir(crypto, chave, lista, fs.readFileSync(path.join(saida, 'lista.assinatura')))) throw new Error('A assinatura não conferiu');
  return mods;
}

// Sem mostrar na tela. Com --senha-stdin, quem pergunta é outro programa (primemod-app/senhas.ps1).
function pedirSenha(texto) {
  if (process.argv.includes('--senha-stdin')) return Promise.resolve(fs.readFileSync(0, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/)[0]);
  if (!process.stdin.isTTY) throw new Error('Rode num terminal: a senha é digitada por você');
  return new Promise((ok, ruim) => {
    process.stdout.write(texto); process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding('utf8');
    let s = '';
    process.stdin.on('data', function ve(d) {
      for (const c of d) {
        if (c === '\u0003') { process.stdin.setRawMode(false); return ruim(new Error('Cancelado')); }
        if (c === '\r' || c === '\n') { process.stdin.off('data', ve); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n'); return ok(s); }
        if (c === '\b' || c === '\u007f') s = s.slice(0, -1); else s += c;
      }
    });
  });
}

export { novaChave };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [a, b, assinado, app] = process.argv.slice(2).filter((x) => x !== '--senha-stdin');
    if (!a || !b) throw new Error('Uso: node empacotar.mjs --nova-chave <arquivo.pem>  ou  node empacotar.mjs <pasta vazia> <arquivo.pem>');
    if (a === '--nova-chave') {
      const s = await pedirSenha('Senha nova: ');
      if (!process.argv.includes('--senha-stdin') && s !== await pedirSenha('De novo: ')) throw new Error('As senhas são diferentes');
      novaChave(b, s);
      console.log('Pronto. Guarde uma cópia do arquivo e a senha fora deste PC, e rode build.ps1.');
    } else {
      const k = crypto.createPrivateKey({ key: fs.readFileSync(b), passphrase: await pedirSenha('Senha da chave: ') });
      for (const m of empacotar(path.resolve(a), k, { assinado, app })) console.log(`${m.id} ${m.versao}`);
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
