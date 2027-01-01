// Desliga um mod em todos os computadores, ou o libera. Os três primeiros só mexem em avisos.json, daqui; nada sai do PC até o "publicar".
//   node avisos.mjs ver
//   node avisos.mjs desligar <id> --ate <versão> [--de <versão>] [--premiere-de 27.0] [--premiere-ate 27.0] --pt "o que acontece" [--en "..."]
//   node avisos.mjs liberar <id>
//   node avisos.mjs publicar [chave.pem]      só o dono: pede a senha da chave, mostra o que vai e pergunta antes de enviar
// Fica numa página de versões só dos avisos, fora da "mais nova". Quem recebe: js/avisos.js e nativo/src/ficha.rs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import readline from 'node:readline/promises';
import crypto from 'node:crypto';
import https from 'node:https';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ler as catalogo } from './catalogo.mjs';
import { pedirSenha, publica } from './empacotar.mjs';
const exige = createRequire(import.meta.url), { conferir } = exige('./js/instalados.js'), A = exige('./js/avisos.js');
const RAIZ = path.dirname(fileURLToPath(import.meta.url)), FONTE = path.join(RAIZ, 'avisos.json');

const onde = (b) => [b.id, (b.premiere || {}).de || '', (b.premiere || {}).ate || ''].join('|');
export function mudar(a, { oque, id, de, ate, premiere, motivo }) {
  const l = a.barrados || [];
  if (oque === 'liberar') {
    if (!l.some((b) => b.id === id)) throw new Error(`${id} não está desligado`);
    return { barrados: l.filter((b) => b.id !== id) };
  }
  // Sem dizer até onde, a versão consertada também nasceria desligada.
  if (!ate) throw new Error('Diga até que versão do mod: --ate 0.3.1');
  if (!motivo || !motivo.pt) throw new Error('Diga o motivo: é o que a pessoa vai ler no painel');
  const novo = { id, ...(de && { de }), ate, ...(premiere && (premiere.de || premiere.ate) && { premiere }), motivo };
  return { barrados: l.filter((b) => onde(b) !== onde(novo)).concat(novo) };
}
export function assinarAvisos(a, k, chave, agora = Math.floor(Date.now() / 1000)) {
  if (publica(k) !== chave.trim()) throw new Error('Esta não é a chave de chave-publica.txt: ninguém aceitaria o aviso');
  const texto = Buffer.from(JSON.stringify({ tipo: 'primemod-avisos', numero: agora, barrados: a.barrados }, null, 1)), assinatura = crypto.sign('sha256', texto, { key: k, dsaEncoding: 'ieee-p1363' });
  // Lido como o painel vai ler: uma entrada que ele deixaria de fora é um mod que continuaria ligado.
  const r = A.ler(conferir, crypto, chave, texto, assinatura, 0);
  if (!r || r.barrados.length !== a.barrados.length) throw new Error('Há um aviso que não se entende. Confira os nomes e as versões');
  return { texto, assinatura };
}

// Só num terminal: é a prova de que tem alguém lendo.
export async function confirmar(texto, palavra) {
  if (!process.stdin.isTTY) throw new Error('Rode num terminal: quem publica é você');
  const r = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return (await r.question(`${texto}\nPara enviar, escreva ${palavra}: `)).trim() === palavra; } finally { r.close(); }
}
// No repositório do app, com os arquivos da atualização: a página de download mostra só os instaladores.
export const REPO = 'CakeDev4k/primemod-app', gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const existe = (chama, ...a) => { try { chama(...a); return true; } catch (e) { if (/release not found|404/i.test(String(e.stderr || e.message))) return false; throw e; } };
// A etiqueta é fixa. "prerelease" e --latest=false: ela nunca pode ser a versão mais nova, que é de onde saem o instalador e as atualizações.
export function enviarAvisos({ texto, assinatura }, chama = gh) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'primemod-avisos-')), f = [path.join(d, 'avisos.json'), path.join(d, 'avisos.assinatura')];
  try {
    fs.writeFileSync(f[0], texto); fs.writeFileSync(f[1], assinatura);
    if (!existe(chama, 'release', 'view', 'avisos', '--repo', REPO)) chama('release', 'create', 'avisos', '--repo', REPO, '--prerelease', '--latest=false', '--title', 'Avisos', '--notes', 'Mods desligados à distância por causa de um defeito. O PrimeMod lê este arquivo sozinho.');
    chama('release', 'upload', 'avisos', ...f, '--repo', REPO, '--clobber');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}

const lerFonte = () => (fs.existsSync(FONTE) ? JSON.parse(fs.readFileSync(FONTE, 'utf8')) : { barrados: [] });
function mostrar(a) {
  if (!a.barrados.length) return console.log('Nenhum mod desligado à distância.');
  for (const b of a.barrados) { const p = b.premiere || {}; console.log(`${b.id}: ${b.de ? 'da ' + b.de + ' ' : ''}até a ${b.ate}${p.de || p.ate ? `, no Premiere ${[p.de && 'de ' + p.de, p.ate && 'até ' + p.ate].filter(Boolean).join(' ')}` : ''}: ${b.motivo.pt}`); }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2), tira = (n) => { const i = args.indexOf('--' + n); return i < 0 ? '' : args.splice(i, 2)[1] || ''; };
    const o = { de: tira('de'), ate: tira('ate'), premiere: { de: tira('premiere-de'), ate: tira('premiere-ate') }, motivo: Object.fromEntries(['pt', 'en', 'es', 'fr', 'de', 'it', 'ja', 'ko', 'ru', 'zh'].map((l) => [l, l === 'de' ? '' : tira(l)]).filter((x) => x[1])) };
    const [oque, id] = args;
    if (oque === 'ver') mostrar(lerFonte());
    else if (oque === 'publicar') {
      const fonte = lerFonte(), pem = id || path.join(os.homedir(), 'PrimeMod-chaves', 'primemod.pem');
      mostrar(fonte);
      if (!process.stdin.isTTY) throw new Error('Rode num terminal: quem publica é você');
      const a = assinarAvisos(fonte, crypto.createPrivateKey({ key: fs.readFileSync(pem), passphrase: await pedirSenha('Senha da chave: ') }), fs.readFileSync(path.join(RAIZ, 'chave-publica.txt'), 'utf8'));
      if (!await confirmar('\nIsto vale para todo mundo que tem o PrimeMod, em até três horas ou na próxima vez que abrir o Premiere.', 'publicar')) { console.log('Nada foi enviado.'); process.exit(0); }
      enviarAvisos(a);
      // Pelo mesmo caminho de quem usa.
      const chegou = await A.baixar(https, 'avisos.json', 20000);
      console.log(chegou && chegou.equals(a.texto) ? 'Enviado, e já chega pelo site.' : 'Enviado. Pelo site ainda não chega o novo: espere um minuto e confira em https://' + A.ONDE.host + A.ONDE.pasta + 'avisos.json');
    } else if ((oque === 'desligar' || oque === 'liberar') && id) {
      const m = catalogo().find((x) => x.id === id);
      if (!m) throw new Error('Não conheço o mod ' + id + '. Mods: ' + catalogo().map((x) => x.id).join(', '));
      const a = mudar(lerFonte(), { oque, id, ...o });
      fs.writeFileSync(FONTE, JSON.stringify(a, null, 1) + '\n'); mostrar(a); console.log('Só neste PC. Para valer: node avisos.mjs publicar');
    } else throw new Error('Uso: node avisos.mjs ver | desligar <id> --ate <versão> --pt "motivo" | liberar <id> | publicar');
  } catch (e) { console.error(e.message); process.exit(1); }
}
