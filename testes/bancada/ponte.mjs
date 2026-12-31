// Bancada do Parenting no Premiere de verdade. Fala com ele pela Ponte Claude (servidor MCP,
// painel aberto) e com o gravador pelos mesmos arquivos do agente. Só mexe em projeto cujo
// nome começa com "teste-parent".
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import { criar as criarFila } from './fila.mjs';
const require = createRequire(import.meta.url), aqui = path.dirname(fileURLToPath(import.meta.url));
export const dormir = (ms) => new Promise((f) => setTimeout(f, ms));
export const raiz = path.join(aqui, '..', '..');

// Quem roda os scripts no Premiere é a Ponte Claude, à parte deste projeto. PONTE_CLAUDE diz onde ela está.
// O arquivo ponte.local, ao lado deste e fora do git, guarda o caminho em cada PC.
function lerLocal() { try { return fs.readFileSync(new URL('./ponte.local', import.meta.url), 'utf8').trim(); } catch { return ''; } }
const servidor = process.env.PONTE_CLAUDE || lerLocal();

// A ponte de testes (ponte-cep/), que existe em todo Premiere do 2020 em diante e deixa escolher com qual falar.
// TH_PREMIERE=14 escolhe pela versão. Sem ela, vale a ponte do único Premiere aberto; sem ponte nenhuma, a Ponte Claude.
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
export function pontes() {
  const d = path.join(process.env.LOCALAPPDATA || '', 'ThresholdMods', 'bancada');
  return (fs.existsSync(d) ? fs.readdirSync(d) : []).map((f) => { try { return { ...JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')), f: path.join(d, f) }; } catch { return null; } }).filter((p) => {
    if (p && vivo(p.pid)) return true;
    if (p) fs.rmSync(p.f, { force: true });
    return false;
  }).filter((p) => !process.env.TH_PREMIERE || p.versao.startsWith(process.env.TH_PREMIERE + '.')).sort((a, b) => b.desde - a.desde);
}
const GUARDA = 'if(String(app.project&&app.project.name).indexOf("teste-parent")!==0)throw new Error("Outro projeto ativo: "+(app.project&&app.project.name));';
const FIM14 = 'function __fim(c,z){var l=app.project.sequences,i,t,k,s=null,id=String(c.nodeId);l=[app.project.activeSequence].concat((function(){var r=[],i;for(i=0;i<app.project.sequences.numSequences;i++)r.push(app.project.sequences[i]);return r;})());'
  + 'for(i=0;i<l.length&&!s;i++)for(t=0;l[i]&&t<l[i].videoTracks.numTracks&&!s;t++)for(k=0;k<l[i].videoTracks[t].clips.numItems;k++)if(String(l[i].videoTracks[t].clips[k].nodeId)===id){s=l[i];break;}$.thresholdMods.porFim(s,c,Number(z.ticks));}';
// livre: sem conferir o projeto. Só para abrir o de teste, quando ainda não há nenhum.
export async function direto(p, codigo, livre) {
  // O 2020 não deixa mudar o fim de um clipe direto; quem sabe esticar lá é a base (porFim, em jsx/host.jsx). O tipo de um keyframe também é com ela (porTipo).
  if (p.versao.startsWith('14.')) codigo = FIM14 + codigo.replace(/([\w$.[\]-]+)\.end=([^;=][^;]*);/g, '__fim($1,$2);').replace(/([\w$.[\]]+)\.setInterpolationTypeAtKey\(/g, '$.thresholdMods.porTipo($1,');
  // Uma conexão por pedido: a página fecha a que fica parada, e reaproveitar essa derrubava a prova no meio.
  // TH_CONTA=1 mostra cada pedido e quanto demorou: diz em que ponto uma prova parou.
  const conta = process.env.TH_CONTA ? performance.now() : 0; if (conta) console.error('>', codigo.replace(FIM14, '').slice(0, 140).replace(/\s+/g, ' '));
  const r = JSON.parse(await new Promise((ok, ruim) => {
    const q = http.request({ host: '127.0.0.1', port: p.porta, method: 'POST', agent: false, headers: { 'x-senha': p.senha } }, (s) => { const l = []; s.on('data', (d) => l.push(d)); s.on('end', () => ok(Buffer.concat(l).toString('utf8'))); s.on('error', ruim); });
    q.on('error', ruim); q.end((livre ? '' : GUARDA) + codigo);
  }));
  if (conta) console.error('<', Math.round(performance.now() - conta) + ' ms', r.ok ? JSON.stringify(r.r === undefined ? null : r.r).slice(0, 80) : 'ERRO ' + r.erro + '\n' + codigo.replace(FIM14, ''));
  if (!r.ok) throw new Error(r.erro + (r.linha ? ' (linha ' + r.linha + ')' : ''));
  return r.r;
}

export function abrir() {
  const propria = pontes()[0];
  if (propria) {
    const vez = criarFila().entrar(path.basename(process.argv[1] || 'prova'), { diz: (t) => console.error(t) });
    const js = async (c) => { await vez; return direto(propria, c); };
    return { js, host: porHost(js), vez, versao: propria.versao, pid: propria.pid, fechar: () => {} };
  }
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
  // Uma prova por vez, entre todas as conversas: a segunda espera aqui.
  const vez = criarFila().entrar(path.basename(process.argv[1] || 'prova'), { diz: (t) => console.error(t) });
  const pronto = vez.then(() => pedir('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'bancada-parent', version: '1' } })).then(() => { p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n'); });
  // Corpo de função em ES3. A guarda do projeto vai junto de cada chamada.
  async function js(codigo) {
    await pronto;
    const r = await pedir('tools/call', { name: 'executar_script', arguments: { descricao: 'Bancada do Parenting (projeto teste-parent)', codigo: 'if(String(app.project.name).indexOf("teste-parent")!==0)throw new Error("Outro projeto ativo: "+app.project.name);' + codigo } });
    const t = r.content.map((c) => c.text || '').join('');
    if (r.isError) throw new Error(t);
    return JSON.parse(t).resultado;
  }
  return { js, host: porHost(js), vez, fechar: () => p.kill() };
}
const porHost = (js) => async (nome, dados) => {
  const r = JSON.parse(await js('return $.thresholdMods.' + nome + '(' + JSON.stringify(dados || {}).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)) + ');'));
  if (!r.ok) throw new Error(r.erro);
  return r;
};

// Falha em segundos, e não depois do prazo de 15 minutos da Ponte, se o Premiere está ocupado ou o projeto é outro.
export async function noTeste(P, prazo = 20000) {
  await P.vez; // a espera na fila não conta no prazo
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

// Vai logo depois de um exportFrame…, no mesmo script: no 2020 a imagem é gravada depois que a chamada volta, e ninguém a abre até lá.
export const GRAVOU = (f) => `for(var g_=0,n_=0,t_=0;g_<400;g_++){var f_=new File(${JSON.stringify(f)}),k_=f_.exists&&f_.length>0&&f_.open("r")?f_.length:0;if(k_)f_.close();n_=k_&&k_===t_?n_+1:0;t_=k_;if(k_&&(n_>5||parseInt(app.version,10)>23))break;$.sleep(20);}`;
// Copia a sequência "de" com o nome "para" e a abre. O nome que o Premiere dá à cópia muda com o idioma: a cópia é a que não existia.
export const COPIAR = (de, para) => `var q=app.project.sequences,i,s=null,ja={};for(i=0;i<q.numSequences;i++){ja[String(q[i].sequenceID)]=1;if(String(q[i].name)===${JSON.stringify(de)})s=q[i];}if(!s)throw new Error("falta a sequencia ${de}");
s.clone();s=null;for(i=0;i<q.numSequences;i++)if(!ja[String(q[i].sequenceID)])s=q[i];if(!s)throw new Error("a copia nao apareceu");s.name=${JSON.stringify(para)};app.project.openSequence(s.sequenceID);return 1;`;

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
