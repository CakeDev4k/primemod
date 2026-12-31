// Abre o painel do Mac num Chromium escolhido (o 74 é o do Premiere 2020), confere que ele montou, aperta botões e fotografa.
//   node testes/mac-tela.mjs <chrome> <endereço da pasta do projeto> <pasta das fotos>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
const [chrome, base, fotos] = process.argv.slice(2), dormir = (ms) => new Promise((f) => setTimeout(f, ms));
const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'tela-')), p = spawn(chrome, ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=9333', '--user-data-dir=' + perfil, 'about:blank'], { stdio: 'ignore' });
let ruins = 0;
try {
  let alvo; for (let i = 0; i < 60 && !alvo; i++) { await dormir(250); try { alvo = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.type === 'page'); } catch { /* ainda abrindo */ } }
  const ws = new WebSocket(alvo.webSocketDebuggerUrl); await new Promise((ok) => { ws.onopen = ok; });
  let n = 0; const espera = new Map(), erros = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { espera.get(d.id)(d); espera.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') erros.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  const cdp = (method, params = {}) => new Promise((ok, ruim) => { const id = ++n; espera.set(id, (d) => (d.error ? ruim(new Error(method + ': ' + d.error.message)) : ok(d.result))); ws.send(JSON.stringify({ id, method, params })); });
  const vale = async (e) => { const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await cdp('Page.enable'); await cdp('Runtime.enable');
  for (const [nome, q, largura] of [['pt', '', 360], ['de-2020-estreito', '&versao=14.9.0&idioma=de_DE', 280], ['ja', '&idioma=ja_JP', 360]]) {
    erros.length = 0; await cdp('Emulation.setDeviceMetricsOverride', { width: largura, height: 3400, deviceScaleFactor: 1, mobile: false });
    await cdp('Page.navigate', { url: 'about:blank' }); await dormir(300); // senão a marca de pronta seria a da página anterior
    await cdp('Page.navigate', { url: base + '/testes/previa-mac.html?tudo=1' + q });
    let pronto; for (let i = 0; i < 40 && !pronto; i++) { await dormir(250); pronto = await vale("document.documentElement.getAttribute('data-pronto')").catch(() => null); }
    const lado = await vale('document.documentElement.scrollWidth');
    // Um botão de cada jeito: a ida até o agente e a volta do recado.
    const disse = await vale(`(async () => { const b = document.querySelector('.ancoras button'), S = (ms) => new Promise((f) => setTimeout(f, ms)); const v = document.querySelector('#volta'), ate = async (f) => { for (let i = 0; i < 100 && !f(); i++) await S(50); }; b.click(); await ate(() => !v.hidden); const r = [window.pedidos[window.pedidos.length - 1][2].acao, document.querySelector('#recado').className, v.hidden]; v.click(); await ate(() => v.hidden); return r.concat(v.hidden, document.querySelector('.ancoras button').offsetWidth); })()`);
    fs.writeFileSync(path.join(fotos, nome + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
    const certo = pronto === '1' && lado === largura && !erros.length && JSON.stringify(disse.slice(0, 4)) === '["ancora","bom",false,true]'; if (!certo) ruins++;
    console.log((certo ? 'ok   ' : 'ERRO ') + nome, JSON.stringify({ pronto, lado, disse, erros }), await vale('navigator.userAgent.replace(/.*(Chrome\\/[\\d.]+).*/, "$1").replace(/.*(HeadlessChrome\\/[\\d.]+).*/, "$1")'));
  }
} catch (e) { console.log('ERRO', e.stack); ruins++; }
p.kill(); process.exit(ruins ? 1 : 0);
