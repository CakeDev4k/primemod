// Confere um mod antes de mandar, ou os mods de um pull request. Não monta nem roda nada do mod: só lê.
//   node conferir.mjs <id>…             estes mods
//   node conferir.mjs --desde <commit>  os que mudaram desde ele, e se a versão subiu
// "Erro" reprova. "Olhar" não reprova: é o que quem revisa precisa ler com calma.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ler, erros, PASTA } from './catalogo.mjs';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const SERVE = /^(LICENCA|LICENSE|.+\.(cpp|h|js|mjs|jsx|json|ps1|md|txt|png|gif))$/i;
const OLHAR = [
  [/InternetOpen|WinHttp|URLDownload|WSAStartup|\bfetch\s*\(|XMLHttpRequest|WebSocket|require\(['"](node:)?(https?|net|dgram|dns|tls)['"]\)|new Socket\b/, 'fala com a internet'],
  [/CreateProcess|ShellExecute|WinExec|\bsystem\s*\(|child_process|system\.callSystem/, 'abre outro programa'],
  [/\bReg(Set|Create|Delete)\w*\s*\(/, 'escreve no registro do Windows'],
  [/OpenProcess|WriteProcessMemory|CreateRemoteThread|SetWindowsHookEx/, 'mexe em outro processo'],
  [/\beval\s*\(|new Function\s*\(|\$\.evalFile/, 'roda código montado na hora'],
  [/DeleteFile|RemoveDirectory|\brm(dir)?Sync|unlinkSync/, 'apaga arquivos'],
];
const partes = (v) => String(v).split('.').map(Number);
export const maior = (a, b) => { const x = partes(a), y = partes(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

// antes: o mod.json de antes da mudança, se já existia. outros: { id: { arquivo: texto } } dos demais mods.
export function conferir(id, { pasta = PASTA, antes = null, outros = {} } = {}) {
  const erro = [], olhar = [], aqui = path.join(pasta, id);
  if (!/^[a-z0-9-]+$/.test(id) || !fs.existsSync(path.join(aqui, 'mod.json'))) return { id, erro: ['não achei mods/' + id + '/mod.json'], olhar };
  const lista = fs.readdirSync(aqui, { withFileTypes: true }), nomes = lista.map((f) => f.name), t = {};
  for (const f of lista) {
    if (f.isSymbolicLink()) { erro.push(`${f.name}: atalho não é aceito`); continue; }
    if (f.isDirectory()) { erro.push(`${f.name}: ponha os arquivos direto na pasta do mod`); continue; }
    if (!SERVE.test(f.name)) { erro.push(`${f.name}: só código, texto e imagem. DLL e EXE prontos não entram: quem monta é o projeto`); continue; }
    if (!/\.(png|gif)$/i.test(f.name)) t[f.name] = fs.readFileSync(path.join(aqui, f.name), 'utf8');
  }
  let m = null;
  try { m = JSON.parse(t['mod.json']); } catch (e) { return { id, erro: erro.concat('mod.json: ' + e.message), olhar }; }
  erro.push(...erros(id, m, nomes, t['mod.cpp']));
  if (m && (m.resumo === 'O que ele muda, em uma frase' || m.autor === 'Seu nome' || m.nome === 'Meu mod')) erro.push('mod.json ainda tem o texto do modelo');
  if (m && Array.isArray(m.opcoes) && m.opcoes.some((o) => o && o.chave === 'exemplo')) olhar.push('a opção "exemplo" do modelo continua aqui');
  if (antes && m && !maior(m.versao, antes.versao)) erro.push(`suba a "versao": já era ${antes.versao}. Sem isso, quem usa não recebe a mudança`);
  if (antes && m && antes.autor !== m.autor) olhar.push(`o autor mudou de "${antes.autor}" para "${m.autor}"`);
  if (t['mod.cpp'] && !/\bTh_SemTrava\b/.test(t['mod.cpp'])) olhar.push('mod.cpp não exporta Th_SemTrava: ele precisa cuidar do próprio modo seguro');
  for (const [f, x] of Object.entries(t)) {
    if (/\.jsx$/i.test(f)) {
      if (/[^\x00-\x7f]/.test(x)) erro.push(`${f}: só ASCII. Troque acento por \\u00e1 e parecidos`);
      if (/\bapp\.bind\s*\(/.test(x)) erro.push(`${f}: app.bind cala o aviso das outras extensões`);
      for (const [, o] of x.matchAll(/^\s*\$\.(\w+)\s*=/gm)) for (const [outro, fs2] of Object.entries(outros)) if (Object.entries(fs2).some(([n, y]) => /\.jsx$/i.test(n) && new RegExp('^\\s*\\$\\.' + o + '\\s*=', 'm').test(y))) erro.push(`${f}: $.${o} já é do mod ${outro}`);
    }
    if (/(?:C:\\+Users\\+|\/Users\/|\/home\/)(?!(?:me|user|usuario|default|public)\b)\w/i.test(x)) erro.push(`${f}: tem o caminho de uma pasta pessoal`);
    if (/\.(cpp|h|js|jsx)$/i.test(f)) x.split('\n').forEach((l, i) => { const c = l.replace(/^\s*(\/\/|\*).*$/, ''); for (const [r, oque] of OLHAR) if (r.test(c)) olhar.push(`${f}:${i + 1} ${oque}`); });
    if (/\.(ps1|test\.mjs)$/i.test(f)) olhar.push(`${f} roda no computador de quem testa: leia antes de rodar`);
  }
  if (!nomes.some((f) => f === 'teste.ps1' || f.endsWith('.test.mjs'))) olhar.push('não tem teste');
  return { id, erro, olhar };
}

const git = (...a) => execFileSync('git', ['-C', RAIZ, ...a], { encoding: 'utf8' });
// O que mudou desde um commit: os mods, e o que há fora da pasta deles.
export function separar(arquivos) {
  const mods = new Set(), fora = [];
  for (const f of arquivos) { const m = /^mods\/([^/_][^/]*)\/./.exec(f); if (m) mods.add(m[1]); else fora.push(f); }
  return { mods: [...mods].sort(), fora };
}
export function relatorio(rs, fora = []) {
  const s = ['# Conferência dos mods', ''];
  if (!rs.length) s.push('Nenhum mod mudou.', '');
  for (const r of rs) {
    s.push(`## ${r.id}: ${r.erro.length ? 'falta corrigir' : 'certo'}`, '');
    if (r.erro.length) s.push(...r.erro.map((e) => '- **Erro:** ' + e), '');
    if (r.olhar.length) s.push('Quem revisa precisa olhar:', '', ...r.olhar.map((e) => '- ' + e), '');
  }
  if (fora.length && rs.length) s.push('## Fora da pasta do mod', '', 'Um mod não precisa mexer em mais nada. Se for mesmo preciso, explique no pedido:', '', ...fora.map((f) => '- `' + f + '`'), '');
  return s.join('\n');
}

function principal(args) {
  let ids = args, fora = [], base = '';
  if (args[0] === '--desde') {
    base = args[1] || '';
    if (!/^[\w./~^-]+$/.test(base) || base.startsWith('-')) throw new Error('Uso: node conferir.mjs --desde <commit>');
    base = git('merge-base', base, 'HEAD').trim();
    ({ mods: ids, fora } = separar(git('diff', '--name-only', '-z', '--no-renames', base, 'HEAD').split('\0').filter(Boolean)));
    ids = ids.filter((id) => { const ha = fs.existsSync(path.join(PASTA, id)); if (!ha) fora.push(`mods/${id} (apagado)`); return ha; });
  } else if (!ids.length) throw new Error('Uso: node conferir.mjs <id>… ou node conferir.mjs --desde <commit>');
  const todos = {};
  for (const d of fs.readdirSync(PASTA, { withFileTypes: true })) if (d.isDirectory() && !d.name.startsWith('_')) todos[d.name] = Object.fromEntries(fs.readdirSync(path.join(PASTA, d.name)).filter((f) => f.endsWith('.jsx')).map((f) => [f, fs.readFileSync(path.join(PASTA, d.name, f), 'utf8')]));
  const rs = ids.map((id) => {
    let antes = null;
    if (base) try { antes = JSON.parse(execFileSync('git', ['-C', RAIZ, 'show', `${base}:./mods/${id}/mod.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { /* mod novo */ }
    const { [id]: _, ...outros } = todos;
    return conferir(id, { antes, outros });
  });
  const t = relatorio(rs, fora);
  console.log(t);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, t + '\n');
  if (rs.some((r) => r.erro.length)) process.exit(1);
  if (!base) console.log('Falta montar e testar: pwsh build.ps1 -So <id> e pwsh testar.ps1 -So <id>\nFuncionou no Premiere? Mande para o PrimeMod, para entrar na versão oficial com o seu nome: CONTRIBUTING.md');
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) try { principal(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
