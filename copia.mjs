// Uma cópia do projeto por conversa: cada uma com o seu ramo, a sua montagem e os seus testes, sem ver o que as outras mexem.
//   node copia.mjs                 as cópias que existem, o ramo de cada uma e o que falta registrar ou juntar
//   node copia.mjs nova <nome>     cria a cópia, no ramo de mesmo nome, já montada. Ramo que já existe continua de onde parou
//        --de <ramo ou commit>     de onde ela nasce; sem isto, do último commit da pasta principal
//        --sem-montar              não roda o build.ps1
//   node copia.mjs tirar <nome>    apaga a cópia. Recusa se algo dela se perderia
// Por quê: com todo mundo na mesma pasta, um conserto pronto só sai junto com o que as outras conversas deixaram pela metade.
// Para provar uma cópia no Premiere de verdade: node bancada.mjs, de dentro dela.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const RAIZ = path.dirname(fileURLToPath(import.meta.url));
// O da loja primeiro: chamado por um app empacotado, ele sai da bolha e vê o registro e o AppData de verdade.
const DA_LOJA = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'pwsh.exe'), PWSH = fs.existsSync(DA_LOJA) ? DA_LOJA : 'pwsh.exe';
const NOME = /^[a-z0-9][a-z0-9-]{1,30}$/;
// O que o build.ps1 não monta: os efeitos pedem os SDKs da Adobe, e o do Mac vem do GitHub.
const PRONTOS = ['efeito', 'efeito-texto', 'efeito-mac', 'mac'];

export function git(onde, ...a) {
  const r = spawnSync('git', ['-C', onde, '-c', 'core.quotepath=off', ...a], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 });
  if (r.status) throw new Error((r.stderr || (r.error && r.error.message) || 'git falhou').trim());
  return r.stdout.replace(/\s+$/, '');
}
// A pasta principal é sempre a primeira da lista do git, de qualquer cópia que se pergunte.
export function copias(raiz = RAIZ) {
  return git(raiz, 'worktree', 'list', '--porcelain').split(/\r?\n\r?\n/).filter(Boolean).map((b) => {
    const v = (n) => (new RegExp('^' + n + ' (.+)$', 'm').exec(b) || [])[1];
    return { pasta: path.resolve(v('worktree')), commit: v('HEAD'), ramo: (v('branch') || '').replace('refs/heads/', ''), sumiu: /^prunable/m.test(b) };
  });
}
export const casa = (principal) => path.resolve(process.env.PRIMEMOD_COPIAS || path.join(principal, '..', '_copias'));
const mesma = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

// Só deste PC e fora do git: sem eles a cópia não tem as regras do projeto nem acha a ponte.
export const soDaqui = (raiz) => git(raiz, 'ls-files', '-o', '-i', '--exclude-standard', '--directory').split(/\r?\n/).filter((f) => f && !f.endsWith('/') && (/^CLAUDE\.md$/.test(f) || /\.local(\.[^/]*)?$/.test(f)));

// fs.cpSync derruba o Node com "Extensões" no caminho. A data vai junto: o cargo decide por ela o que compilar de novo.
export function copiar(de, para) {
  const s = fs.lstatSync(de);
  if (s.isSymbolicLink()) return;
  if (s.isDirectory()) { fs.mkdirSync(para, { recursive: true }); for (const n of fs.readdirSync(de)) copiar(path.join(de, n), path.join(para, n)); return; }
  fs.mkdirSync(path.dirname(para), { recursive: true }); fs.copyFileSync(de, para); fs.utimesSync(para, s.atime, s.mtime);
}

// A pasta de compilação do motor. Se a principal a guarda em outro disco, a da cópia fica ao lado dela. Nunca a mesma: duas cópias
// compilando juntas trocariam o motor uma da outra no meio.
function alvo(principal, pasta, nome) {
  const de = path.join(principal, 'nativo', 'target'), para = path.join(pasta, 'nativo', 'target');
  if (!fs.existsSync(de)) return;
  let onde = para;
  if (fs.lstatSync(de).isSymbolicLink()) { onde = fs.realpathSync(de) + '-' + nome; fs.mkdirSync(onde, { recursive: true }); fs.mkdirSync(path.dirname(para), { recursive: true }); fs.symlinkSync(onde, para, 'junction'); }
  // As bibliotecas já compiladas servem às duas; o motor em si é refeito.
  for (const n of ['.fingerprint', 'build', 'deps']) { const d = path.join(de, 'release', n); if (fs.existsSync(d)) copiar(d, path.join(onde, 'release', n)); }
}

export function nova(nome, { de = '', montar = true, raiz = RAIZ, diz = console.log } = {}) {
  if (!NOME.test(nome || '')) throw new Error('O nome leva só letras minúsculas sem acento, números e hífen. Exemplo: curvas-2025');
  const l = copias(raiz), principal = l[0].pasta, pasta = path.join(casa(principal), nome);
  if (fs.existsSync(pasta)) throw new Error('Já existe uma cópia com esse nome: ' + pasta);
  let ja = true; try { git(principal, 'rev-parse', '--verify', '-q', 'refs/heads/' + nome); } catch { ja = false; }
  if (ja && de) throw new Error(`O ramo ${nome} já existe. Tire o --de para continuar nele, ou escolha outro nome`);
  const outra = l.find((c) => c.ramo === nome); if (outra) throw new Error(`O ramo ${nome} já está aberto em ${outra.pasta}`);
  fs.mkdirSync(path.dirname(pasta), { recursive: true });
  git(principal, 'worktree', 'add', ...(ja ? [pasta, nome] : ['-b', nome, pasta, de || 'HEAD']));
  for (const f of soDaqui(principal)) copiar(path.join(principal, f), path.join(pasta, f));
  for (const n of PRONTOS) { const d = path.join(principal, 'bin', n); if (fs.existsSync(d)) copiar(d, path.join(pasta, 'bin', n)); }
  alvo(principal, pasta, nome);
  diz(`Cópia em ${pasta}\nRamo ${nome}, ${ja ? 'continuando de' : 'a partir de'} ${git(pasta, 'log', '-1', '--format=%h %s')}`);
  const fora = git(principal, 'status', '--porcelain').split(/\r?\n/).filter(Boolean).length;
  if (fora && !ja && !de) diz(`A pasta principal tem ${fora} arquivos sem registro. Eles não vieram: a cópia nasce do último commit`);
  if (montar) {
    diz('Montando o motor e os mods…');
    const r = spawnSync(PWSH, ['-NoProfile', '-File', path.join(pasta, 'build.ps1')], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 26 });
    if (r.status) throw new Error('A cópia foi criada, mas não montou:\n' + (r.error ? r.error.message : (r.stdout + r.stderr).trim().slice(-3000)));
    diz('Montada');
  }
  return pasta;
}

// Commits daqui que nenhum outro ramo tem, nem no GitHub.
export const soNela = (raiz, ramo) => Number(git(raiz, 'rev-list', '--count', ramo, '--not', `--exclude=${ramo}`, '--branches', `--exclude=*/${ramo}`, '--remotes'));
export const mexidos = (pasta) => git(pasta, 'status', '--porcelain').split(/\r?\n/).filter(Boolean).length;

// Os atalhos pelos quais o Premiere chega à extensão. Apagar o destino de um deles deixaria o Premiere sem os mods.
function emUso(pasta) {
  const d = path.join(process.env.APPDATA || '', 'Adobe', 'CEP', 'extensions');
  for (const n of fs.existsSync(d) ? fs.readdirSync(d) : []) { let r; try { r = fs.realpathSync(path.join(d, n)); } catch { continue; } if ((r + path.sep).toLowerCase().startsWith((fs.realpathSync(pasta) + path.sep).toLowerCase())) return n; }
  return '';
}
export function tirar(nome, { raiz = RAIZ, diz = console.log } = {}) {
  const l = copias(raiz), principal = l[0].pasta, c = l.find((x) => mesma(x.pasta, path.join(casa(principal), nome || '?')));
  if (!c) throw new Error(`Não achei a cópia "${nome}" em ${casa(principal)}`);
  const n = mexidos(c.pasta); if (n) throw new Error(`Há ${n} arquivos sem registro em ${c.pasta}. Faça o commit, ou desfaça, antes de tirar`);
  const s = c.ramo ? soNela(principal, c.ramo) : 0;
  const u = emUso(c.pasta); if (u) throw new Error(`O Premiere ainda chega aos mods por esta cópia (${u}). Rode antes: node bancada.mjs arrumar`);
  // O git entra nos atalhos de pasta ao apagar, e levaria o cache junto.
  const t = path.join(c.pasta, 'nativo', 'target');
  if (fs.existsSync(t) && fs.lstatSync(t).isSymbolicLink()) {
    const onde = fs.realpathSync(t); fs.rmdirSync(t);
    if (path.basename(onde).endsWith('-' + nome)) fs.rmSync(onde, { recursive: true, force: true });
  }
  git(principal, 'worktree', 'remove', c.pasta);
  fs.rmSync(path.join(process.env.PRIMEMOD_TEMP || os.tmpdir(), 'primemod-' + nome), { recursive: true, force: true });
  let ramo = `O ramo ${c.ramo} continua guardado${s ? `, com ${s} commits que só ele tem` : ''}`;
  if (c.ramo && !s) { try { git(principal, 'branch', '-d', c.ramo); ramo = `O ramo ${c.ramo} já estava todo em outro e saiu junto`; } catch { /* juntado em outro ramo que não o principal: fica */ } }
  diz(`Cópia ${nome} apagada. ${ramo}`);
}

export function lista(raiz = RAIZ) {
  return copias(raiz).map((c, i) => {
    if (c.sumiu || !fs.existsSync(c.pasta)) return `${c.pasta}\n    a pasta não existe mais. Para limpar: git worktree prune`;
    const n = mexidos(c.pasta), s = c.ramo ? soNela(raiz, c.ramo) : 0;
    return `${i ? path.basename(c.pasta) : 'principal'}  ramo ${c.ramo || '(nenhum)'}  ${n ? n + ' sem registro' : 'tudo registrado'}${s ? `, ${s} commits só aqui` : ''}\n    ${c.pasta}`;
  }).join('\n');
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), i = a.indexOf('--de'), de = i < 0 ? '' : a.splice(i, 2)[1] || '', montar = !a.includes('--sem-montar'), [oque, nome] = a.filter((x) => x !== '--sem-montar');
  try {
    if (!oque) console.log(lista());
    else if (oque === 'nova') nova(nome, { de, montar });
    else if (oque === 'tirar') tirar(nome);
    else throw new Error('Uso: node copia.mjs [nova <nome> [--de <ramo>] [--sem-montar] | tirar <nome>]');
  } catch (e) { console.error(e.message); process.exit(1); }
}
