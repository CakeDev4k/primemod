// Prepara o que o instalador vai distribuir, a partir do que o build.ps1 montou. Não publica nada.
//   node empacotar.mjs --nova-chave <arquivo.pem>    uma vez só; pede uma senha e troca chave-publica.txt
//   node empacotar.mjs <pasta vazia> <arquivo.pem> [painel assinado] [instalador do app]
//       painel/, mods/<id>/ e lista.json. O painel assinado é a pasta de um ZXP extraído: sem ela, o app não instala o painel.
//   node empacotar.mjs --mac <pasta vazia> <arquivo.pem> <pasta do montar-mac.ps1> [painel assinado] [.dmg do app]
//       o mesmo, para o Mac: o painel do Parenting, o gravador e os efeitos (.plugin) que houver ali. Efeito que falta fica de fora.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ler, lerMudou, paletas, marcaDoEfeito } from './catalogo.mjs';
const { COMECO, sha, conferir, lerLacre } = createRequire(import.meta.url)('./js/instalados.js');
const RAIZ = path.dirname(fileURLToPath(import.meta.url));
// Escolhido um a um: o que não está aqui não sai deste PC.
const PAINEL = ['CSXS', 'js', 'jsx', 'styles', 'uxp', 'index.html', 'agente.html', 'queda.html', 'aplicar.ps1', 'instalar-gravador.cmd', 'instalar-gravador.ps1',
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
  porAssinatura(painel, assinado, leva);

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
    const mudou = lerMudou(m, path.join(raiz, 'mods'));
    mods.push({ id: m.id, nome: m.nome, resumo: m.resumo, autor: m.autor, versao: m.versao, ...(mudou && { mudou }), grupo: m.grupo || '', icone: m.icone || '', premiere: m.premiere, ...(efeito && { efeito }), ...(m.idiomas && { idiomas: Object.fromEntries(Object.entries(m.idiomas).map(([l, t]) => [l, Object.fromEntries([m.nome, m.resumo].filter((k) => t[k]).map((k) => [k, t[k]]))])) }), lacre });
  }
  fechar({ tipo: 'primemod-lista', pasta: raiz, painel, mods, app, nome: 'PrimeMod_<versão>_x64-setup.exe', k, chave, saida, por });
  return mods;
}

// Assinar não pode ter mudado nada do que foi montado aqui; só entra o que a Adobe pede.
function porAssinatura(painel, assinado, leva) {
  if (!assinado) return;
  const tem = arquivosDe(assinado);
  for (const [f, h] of Object.entries(painel)) if (!tem.includes(f) || hash(fs.readFileSync(path.join(assinado, f))) !== h) throw new Error(`O painel assinado não é este: ${f} é diferente`);
  if (!tem.includes('META-INF/signatures.xml')) throw new Error('O painel assinado não tem assinatura');
  for (const f of tem) if (!painel[f]) { if (!/^(META-INF\/signatures\.xml|mimetype)$/.test(f)) throw new Error('O painel assinado tem um arquivo a mais: ' + f); leva(path.join(assinado, f), f); }
}
const arquivosDe = (p) => fs.readdirSync(p, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name !== '.DS_Store').map((f) => path.relative(p, path.join(f.parentPath, f.name)).replace(/\\/g, '/'));

function fechar({ tipo, pasta, painel, ferramentas, mods, app, nome, k, chave, saida, por }) {
  const versao = /ExtensionBundleVersion="([^"]+)"/.exec(fs.readFileSync(path.join(pasta, 'CSXS', 'manifest.xml'), 'utf8'))[1];
  let doApp;
  if (app) {
    const v = new RegExp('^' + nome.replace(/\./g, '\\.').replace('<versão>', '(\\d+\\.\\d+\\.\\d+)') + '$').exec(path.basename(app));
    if (!v) throw new Error('O instalador do app precisa se chamar ' + nome);
    doApp = { versao: v[1], arquivo: v[0], sha256: por(v[0], fs.readFileSync(app)) };
  }
  const lista = Buffer.from(JSON.stringify({ tipo, numero: Math.floor(Date.now() / 1000), painel: { versao, arquivos: painel, ferramentas }, mods, app: doApp }, null, 1));
  por('lista.json', lista); por('lista.assinatura', assinar(k, lista));
  if (!conferir(crypto, chave, lista, fs.readFileSync(path.join(saida, 'lista.assinatura')))) throw new Error('A assinatura não conferiu');
}

// ------------------------------------------------------------ Mac
// Lá não há mods: eles são DLLs do Windows. O que funciona é o painel do Parenting e os efeitos, que cada pessoa põe pelo menu de efeitos.
const NO_MAC = {
  PuppetPrime: { id: 'efeito-puppet', nome: 'Puppet Prime', icone: 'alfinete', resumo: 'Efeito: deforma a imagem puxando pinos no monitor' },
  TextMotion: { id: 'efeito-texto', nome: 'Text Motion', icone: 'linhas', resumo: 'Efeito: anima o texto letra por letra' },
};
const FALAS = {
  'Efeito: deforma a imagem puxando pinos no monitor': { en: 'Effect: bends the image by pulling pins in the monitor', es: 'Efecto: deforma la imagen tirando de pines en el monitor', fr: 'Effet : déforme l\'image en tirant des coins dans le moniteur', de: 'Effekt: verformt das Bild durch Ziehen von Pins im Monitor', it: 'Effetto: deforma l\'immagine tirando dei pin nel monitor', ja: 'エフェクト：モニターでピンを引っ張って画像を変形します', ko: '효과: 모니터에서 핀을 당겨 이미지를 변형합니다', ru: 'Эффект: деформирует изображение, если тянуть за булавки на мониторе', zh: '效果：在监视器中拖动图钉来使图像变形' },
  'Efeito: anima o texto letra por letra': { en: 'Effect: animates text letter by letter', es: 'Efecto: anima el texto letra por letra', fr: 'Effet : anime le texte lettre par lettre', de: 'Effekt: animiert Text Buchstabe für Buchstabe', it: 'Effetto: anima il testo lettera per lettera', ja: 'エフェクト：テキストを一文字ずつ動かします', ko: '효과: 텍스트를 글자 하나씩 움직입니다', ru: 'Эффект: анимирует текст по буквам', zh: '效果：逐字为文本制作动画' },
};
// Chip Apple e Intel no mesmo arquivo, e assinado: sem uma das duas coisas o Premiere de parte das pessoas não abre o efeito.
function conferirPlugin(d, nome) {
  const b = fs.readFileSync(path.join(d, 'Contents', 'MacOS', nome)), n = b.readUInt32BE(0) === 0xcafebabe ? b.readUInt32BE(4) : 0, tipos = Array.from({ length: n }, (_, i) => b.readUInt32BE(8 + i * 20));
  for (const [t, q] of [[0x0100000c, 'Apple'], [0x01000007, 'Intel']]) if (!tipos.includes(t)) throw new Error(`${nome}: falta a parte do Mac com chip ${q}`);
  if (!fs.existsSync(path.join(d, 'Contents', '_CodeSignature', 'CodeResources'))) throw new Error(nome + ': o efeito não tem nem a assinatura simples, e o Mac com chip Apple não o abriria');
}
function plugins(d) { return fs.readdirSync(d, { withFileTypes: true }).filter((f) => f.isDirectory()).flatMap((f) => (f.name.endsWith('.plugin') ? [path.join(d, f.name)] : f.name === 'com.threshold.modspremiere' ? [] : plugins(path.join(d, f.name)))); }

export function empacotarMac(saida, k, { pasta, raiz = RAIZ, chave = fs.readFileSync(path.join(raiz, 'chave-publica.txt'), 'utf8'), assinado, app } = {}) {
  if (publica(k) !== chave.trim()) throw new Error('Esta não é a chave de chave-publica.txt: o app recusaria tudo');
  if (fs.existsSync(saida) && fs.readdirSync(saida).length) throw new Error('A pasta de saída precisa estar vazia');
  const por = (nome, b) => { const f = path.join(saida, nome); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); return hash(b); };
  const dele = path.join(pasta, 'com.threshold.modspremiere'), painel = {};
  const leva = (de, nome) => { painel[nome] = por('painel/' + nome, fs.readFileSync(de)); };
  if (!fs.existsSync(path.join(dele, 'CSXS', 'manifest.xml'))) throw new Error('Não achei o painel do Mac. Rode montar-mac.ps1');
  for (const f of arquivosDe(dele)) if (!/^META-INF\/|^mimetype$/.test(f)) leva(path.join(dele, f), f);
  if (!painel['gravador.ccx']) throw new Error('Falta o gravador.ccx no painel do Mac. Rode montar-mac.ps1');
  porAssinatura(painel, assinado, leva);
  // O que o painel do Mac traz, para o app contar. O catálogo é o que o mac/gerar.mjs escreveu.
  const cat = path.join(dele, 'mac', 'catalogo.js'), ferramentas = !fs.existsSync(cat) ? [] : JSON.parse(fs.readFileSync(cat, 'utf8').replace(/^window\.CATALOGO = |;\s*$/g, ''))
    .map((m) => ({ nome: m.nome, idiomas: Object.fromEntries(Object.entries(m.idiomas || {}).filter(([, t]) => t[m.nome]).map(([l, t]) => [l, { [m.nome]: t[m.nome] }])) }));

  const mods = [], achados = plugins(pasta);
  for (const [nome, m] of Object.entries(NO_MAC)) {
    const d = achados.find((p) => path.basename(p) === nome + '.plugin');
    if (!d) { console.warn('Sem o efeito ' + nome + ': fica de fora deste pacote'); continue; }
    conferirPlugin(d, nome);
    const versao = /<key>CFBundleShortVersionString<\/key>\s*<string>(\d+(?:\.\d+)*)<\/string>/.exec(fs.readFileSync(path.join(d, 'Contents', 'Info.plist'), 'utf8'))?.[1];
    if (!versao) throw new Error(nome + ': não achei a versão no Info.plist');
    let t = COMECO + `id=${m.id}\nversao=${versao}\nsistema=mac\n`;
    for (const f of arquivosDe(d).sort()) t += `arquivo:${nome}.plugin/${f}=${por(`mods/${m.id}/${nome}.plugin/${f}`, fs.readFileSync(path.join(d, f)))}\n`;
    const lacre = por(`mods/${m.id}/lacre.txt`, Buffer.from(t));
    por(`mods/${m.id}/lacre.assinatura`, assinar(k, Buffer.from(t)));
    mods.push({ ...m, autor: 'Threshold Editor', versao, grupo: 'edicao', premiere: {}, efeito: nome, idiomas: Object.fromEntries(Object.entries(FALAS[m.resumo]).map(([l, x]) => [l, { [m.resumo]: x }])), lacre });
  }
  for (const p of achados) if (!NO_MAC[path.basename(p, '.plugin')]) console.warn('Não conheço o efeito ' + path.basename(p) + ': fica de fora deste pacote');
  fechar({ tipo: 'primemod-lista-mac', pasta: dele, painel, ferramentas, mods, app, nome: 'PrimeMod_<versão>_universal.dmg', k, chave, saida, por });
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

export { novaChave, pedirSenha };
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2).filter((x) => x !== '--senha-stdin'), mac = args[0] === '--mac' && args.shift(), pasta = mac && args.splice(2, 1)[0], [a, b, assinado, app] = args;
    if (!a || !b || (mac && !pasta)) throw new Error('Uso: node empacotar.mjs --nova-chave <arquivo.pem>  ou  node empacotar.mjs [--mac] <pasta vazia> <arquivo.pem>');
    if (a === '--nova-chave') {
      const s = await pedirSenha('Senha nova: ');
      if (!process.argv.includes('--senha-stdin') && s !== await pedirSenha('De novo: ')) throw new Error('As senhas são diferentes');
      novaChave(b, s);
      console.log('Pronto. Guarde uma cópia do arquivo e a senha fora deste PC, e rode build.ps1.');
    } else {
      const k = crypto.createPrivateKey({ key: fs.readFileSync(b), passphrase: await pedirSenha('Senha da chave: ') });
      for (const m of mac ? empacotarMac(path.resolve(a), k, { pasta, assinado, app }) : empacotar(path.resolve(a), k, { assinado, app })) console.log(`${m.id} ${m.versao}`);
    }
  } catch (e) { console.error(e.message); process.exit(1); }
}
