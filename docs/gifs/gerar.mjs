// Faz os GIFs de "antes e depois" do README com as cenas de cenas.js; as que faltam lá vêm do painel (js/explica.js).
//   node docs/gifs/gerar.mjs [nome…]              Precisa do Chrome (ou Edge) e do ffmpeg.
//   node docs/gifs/gerar.mjs --fotos <pasta> …    Só uns quadros de cada um, em PNG, para conferir depressa.
// O traço (mouse, sombras, menus e painéis do Premiere) está em visual.js; o fundo e a moldura, em gerar.html.
// Mudou uma cena? Rode de novo só o nome dela.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), QPS = 20, dormir = (ms) => new Promise((f) => setTimeout(f, ms));
const P = 'premiere-', G = P + 'gestos-mouse/';
// nome do arquivo: [de onde, cena, legenda do antes, legenda do depois]; sem legenda, vale a do painel.
export const GIFS = {
  'timeline-suave': ['MODS', P + 'timeline-suave'], 'timeline-leve': ['MODS', P + 'timeline-leve'], 'memoria-leve': ['MODS', P + 'memoria-leve'],
  'solo-de-video': ['CENAS', P + 'arrastar-faixas/solo', 'Para ver uma faixa, esconda as outras', 'Um S mostra só aquela faixa'],
  'jl-cut': ['MODS', P + 'jl-cut'],
  'arrastar-nas-faixas': ['MODS', P + 'arrastar-faixas'],
  'zoom-na-roda': ['CENAS', G + 'zoom', 'A roda só anda pela timeline', 'A roda dá zoom onde está o mouse'],
  'arrastar-no-meio': ['CENAS', G + 'meio', 'O botão do meio não faz nada', 'Ele arrasta a timeline com a mão'],
  'agulha-no-clique': ['CENAS', G + 'clique', 'Clicar no clipe não leva a agulha', 'A agulha vai para onde você clicou'],
  'quadro-a-quadro': ['CENAS', G + 'quadro', 'A roda no monitor não anda o vídeo', 'Um quadro por giro da roda'],
  'tocar-sem-parar': ['MODS', P + 'tocar-sempre'], 'curvas': ['MODS', P + 'curvas'], 'parenting': ['MODS', 'parenting'],
  'aninhar': ['MODS', P + 'aninhar'], 'expressoes': ['MODS', P + 'expressoes'], 'puppet': ['MODS', P + 'puppet'], 'texto-animado': ['MODS', P + 'texto-animado'], 'null-e-ajuste': ['MODS', P + 'null-ajuste'], 'duplicar': ['MODS', P + 'duplicar-sequencia'], 'desfazer-nest': ['MODS', P + 'desfazer-nest'], 'tema': ['MODS', P + 'pro-theme'],
  'cor-automatica': ['MODS', P + 'cor-automatica'], 'icones-nas-faixas': ['MODS', P + 'icones-faixas'], 'minimapa': ['MODS', P + 'minimapa'], 'miniatura': ['MODS', P + 'miniatura'],
  'selos-do-parent': ['MODS', P + 'selos-parent'], 'alinhar': ['MODS', P + 'alinhar'], 'colar-arquivos': ['MODS', P + 'colar-arquivos'], 'inserir': ['MODS', P + 'inserir'], 'raio-x': ['MODS', P + 'raio-x'], 'menus': ['MODS', P + 'menus'],
};

const navegador = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((f) => f && fs.existsSync(f));

const FOTOS = 12;
async function fazer(porta, nome, fotos) {
  const alvo = await (await fetch(`http://127.0.0.1:${porta}/json/new?${pathToFileURL(path.join(AQUI, 'gerar.html')).href}`, { method: 'PUT' })).json();
  const ws = new WebSocket(alvo.webSocketDebuggerUrl), espera = new Map();
  let n = 0;
  await new Promise((f, r) => { ws.onopen = f; ws.onerror = r; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data), f = espera.get(d.id); if (f) { espera.delete(d.id); f(d); } };
  const pede = (method, params = {}) => new Promise((ok, ruim) => { espera.set(++n, (d) => (d.error ? ruim(new Error(d.error.message)) : ok(d.result))); ws.send(JSON.stringify({ id: n, method, params })); });
  const roda = async (expression) => { const r = await pede('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(nome + ': ' + (r.exceptionDetails.exception || {}).description); return r.result.value; };
  await pede('Emulation.setDeviceMetricsOverride', { width: 960, height: 616, deviceScaleFactor: 1, mobile: false });
  for (let i = 0; i < 100 && !(await roda('typeof window.pintar === "function"')); i++) await dormir(50);
  const dura = await roda(`abrir(${[nome, ...GIFS[nome]].map((x) => JSON.stringify(x)).join(',')})`), sai = path.join(AQUI, nome + '.gif');
  if (fotos) {
    for (let i = 0; i < FOTOS; i++) { await roda(`pintar(${(dura - .05) * (i + .5) / FOTOS})`); fs.writeFileSync(path.join(fotos, `${nome}-${String(i).padStart(2, '0')}.png`), Buffer.from((await pede('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    ws.close(); await fetch(`http://127.0.0.1:${porta}/json/close/${alvo.id}`); return;
  }
  // Uma paleta só para o GIF todo: as cores não piscam, e o fundo parado não ocupa espaço.
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(QPS), '-i', '-',
    '-vf', 'split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', '-loop', '0', sai], { stdio: ['pipe', 'inherit', 'inherit'] });
  const fim = new Promise((f) => ff.on('close', f));
  for (let q = 0; q < Math.round(dura * QPS); q++) {
    await roda(`pintar(${q / QPS})`);
    const { data } = await pede('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((f) => ff.stdin.once('drain', f));
  }
  ff.stdin.end();
  const erro = await fim;
  ws.close();
  await fetch(`http://127.0.0.1:${porta}/json/close/${alvo.id}`);
  if (erro) throw new Error(nome + ': o ffmpeg falhou');
  console.log(`${nome}.gif  ${dura.toFixed(1)} s  ${(fs.statSync(sai).size / 1048576).toFixed(2)} MB`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), fotos = args[0] === '--fotos' ? path.resolve(args.splice(0, 2)[1]) : '', quais = args.length ? args : Object.keys(GIFS), ruim = quais.filter((x) => !GIFS[x]);
  if (ruim.length || !navegador) { console.error(ruim.length ? 'Não conheço: ' + ruim.join(', ') : 'Não achei o Chrome nem o Edge'); process.exit(1); }
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'gifs-'));
  const p = spawn(navegador, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + perfil, '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
  try {
    const f = path.join(perfil, 'DevToolsActivePort');
    for (let i = 0; i < 200 && !fs.existsSync(f); i++) await dormir(50);
    const porta = fs.readFileSync(f, 'utf8').split('\n')[0], fila = quais.slice();
    await Promise.all(Array.from({ length: 3 }, async () => { for (let x; (x = fila.shift());) await fazer(porta, x, fotos); }));
  } finally { p.kill(); await dormir(500); try { fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* o Windows limpa a pasta temporária */ } }
}
