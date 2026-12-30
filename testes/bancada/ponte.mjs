// Bancada do Parenting no Premiere de verdade. Fala com ele pela Ponte Claude (servidor MCP,
// painel aberto) e com o gravador pelos mesmos arquivos do agente. Só mexe em projeto cujo
// nome começa com "teste-parent".
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
const require = createRequire(import.meta.url), aqui = path.dirname(fileURLToPath(import.meta.url));
export const dormir = (ms) => new Promise((f) => setTimeout(f, ms));
export const raiz = path.join(aqui, '..', '..');

// Quem roda os scripts no Premiere é a Ponte Claude, à parte deste projeto. PONTE_CLAUDE diz onde ela está.
const servidor = process.env.PONTE_CLAUDE || path.join(raiz, '..', 'ponteclaude', 'mcp', 'servidor.mjs');

export function abrir() {
  if (!fs.existsSync(servidor)) throw new Error('Não achei a Ponte Claude em ' + servidor + '. Ponha em PONTE_CLAUDE o caminho do servidor.mjs dela');
  const p = spawn(process.execPath, [servidor], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  const espera = new Map();
  let n = 0, resto = '';
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', (d) => {
    const ls = (resto + d).split('\n');
    resto = ls.pop();
    for (const l of ls) { let m; try { m = JSON.parse(l); } catch { continue; } const f = espera.get(m.id); if (f) { espera.delete(m.id); f(m); } }
  });
  const pedir = (method, params) => new Promise((ok, ruim) => { const id = ++n; espera.set(id, (m) => (m.error ? ruim(new Error(m.error.message)) : ok(m.result))); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const pronto = pedir('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'bancada-parent', version: '1' } }).then(() => { p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n'); });
  // Corpo de função em ES3. A guarda do projeto vai junto de cada chamada.
  async function js(codigo) {
    await pronto;
    const r = await pedir('tools/call', { name: 'executar_script', arguments: { descricao: 'Bancada do Parenting (projeto teste-parent)', codigo: 'if(String(app.project.name).indexOf("teste-parent")!==0)throw new Error("Outro projeto ativo: "+app.project.name);' + codigo } });
    const t = r.content.map((c) => c.text || '').join('');
    if (r.isError) throw new Error(t);
    return JSON.parse(t).resultado;
  }
  async function host(nome, dados) {
    const r = JSON.parse(await js('return $.thresholdMods.' + nome + '(' + JSON.stringify(dados || {}).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)) + ');'));
    if (!r.ok) throw new Error(r.erro);
    return r;
  }
  return { js, host, fechar: () => p.kill() };
}

// Falha em segundos, e não depois do prazo de 15 minutos da Ponte, se o Premiere está ocupado ou o projeto é outro.
export async function noTeste(P, prazo = 20000) {
  let t;
  const tarde = new Promise((_, ruim) => { t = setTimeout(() => ruim(new Error('O Premiere não respondeu em ' + prazo / 1000 + ' s: está ocupado ou com uma janela aberta')), prazo); });
  try { await Promise.race([P.js('return 1;'), tarde]); } finally { clearTimeout(t); }
}

// Pedindo "x.png", o 24.0 grava x.png e o 27 grava x.png.png. Devolve f, com o segundo nome, quando o arquivo para de crescer.
export async function exportado(f, voltas = 80) {
  const curto = f.replace(/\.png\.png$/, '.png');
  for (let i = 0, a = -1; i < voltas; i++) {
    await dormir(150);
    const g = [f, curto].find((x) => fs.existsSync(x)), n = g ? fs.statSync(g).size : 0;
    if (n && n === a) { if (g !== f) fs.renameSync(g, f); break; }
    a = n;
  }
  return f;
}

// O agente aberto também escreve em pedido.json: se o meu foi coberto antes de ser lido, vai de novo.
const pasta = path.join(os.homedir(), 'AppData', 'Roaming', 'ThresholdMods', 'parenting');
let n = 0, fila = Promise.resolve();
async function um(cmd, dados, prazo) {
  const id = 'b' + Date.now() + '-' + ++n, ate = Date.now() + prazo, f = path.join(pasta, 'pedido.json'), t = JSON.stringify({ id, cmd, dados, ate });
  fs.writeFileSync(f, t);
  for (let i = 0; Date.now() < ate; i++) {
    let m = null;
    try { m = JSON.parse(fs.readFileSync(path.join(pasta, 'resposta.json'), 'utf8')); } catch { /* escrevendo */ }
    if (m && m.id === id) { if (m.r.erro) throw Object.assign(new Error(m.r.erro), { gravou: !!m.r.gravou }); return m.r; }
    if (i % 40 === 39) { let q = ''; try { q = fs.readFileSync(f, 'utf8'); } catch { /* ocupado */ } if (q && q !== t) { pede.cobertos++; fs.writeFileSync(f, t); } }
    await dormir(4);
  }
  throw new Error('gravador mudo: ' + cmd);
}
export const pede = (cmd, dados, prazo) => { const r = fila.then(() => um(cmd, dados, prazo || 20000)); fila = r.catch(() => {}); return r; };
pede.cobertos = 0;
export const conta = (l) => { const s = [...l].sort((a, b) => a - b), q = (p) => +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(1); return { n: s.length, min: q(0), mediana: q(0.5), p95: q(0.95), max: q(1) }; };
export { require, fs, path };
