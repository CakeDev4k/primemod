// node --test testes/bancada.test.mjs     (a bancada e as cópias, com um Premiere de mentira: nada aqui toca no de verdade)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sessao, quais, velhas, premieres, resumo, separa, naTela, CRIAR, foto } from '../bancada.mjs';
import { PROVAS } from '../testar-premiere.mjs';
import { nova, tirar, lista, copias } from '../copia.mjs';
const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url))), CLANG = 'C:\\Program Files\\Windhawk\\Compiler\\bin\\clang++.exe', FALSO = 'Premiere Falso ' + process.pid; // duas cópias podem testar juntas
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bancada é ')), dormir = (ms) => new Promise((f) => setTimeout(f, ms));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10 }));
const exe = path.join(tmp, FALSO + '.exe'), semClang = process.platform !== 'win32' || !fs.existsSync(CLANG);
if (!semClang) {
  const c = path.join(tmp, 'falso.cpp');
  // cai <ms>: morre sozinho. caifim: cai ao fechar. teima: não fecha quando pedem. demora <ms>: leva esse tempo para fechar. salvar: pergunta se salva, um
  // aviso novo a cada pedido, como o de verdade com o projeto mexido; sai com 0 só se o primeiro foi respondido antes de vir outro. sem titulo: como do
  // 2025 em diante. outro aviso: um que já estava aberto antes do pedido, e que responder faz sair com 4.
  // Com o arquivo largou-<pid> ao lado, o projeto já foi fechado pela ponte, e ele sai sem perguntar.
  fs.writeFileSync(c, `#include <windows.h>
#include <string.h>
#include <stdlib.h>
static const char* a; static int avisos; static void texto(HWND t) { CreateWindowExA(0, "STATIC", "OS_EditTextContainer", WS_CHILD | WS_VISIBLE, 0, 0, 9, 9, t, 0, 0, 0); } static LRESULT CALLBACK pergunta(HWND h, UINT m, WPARAM w, LPARAM l) { if (m == WM_KEYDOWN && w == VK_RETURN) { PostQuitMessage(avisos - 1); return 0; } return DefWindowProcA(h, m, w, l); }
static LRESULT CALLBACK f(HWND h, UINT m, WPARAM w, LPARAM l) {
  if (m == WM_TIMER && w == 2) { PostQuitMessage(0); return 0; }
  if (m == WM_TIMER) TerminateProcess(GetCurrentProcess(), 0xC0000005);
  if (m == WM_CLOSE) { if (strstr(a, "teima")) return 0; if (const char* q = strstr(a, "demora ")) { if (!avisos++) SetTimer(h, 2, atoi(q + 7), 0); return 0; }
    char n[40]; wsprintfA(n, "largou-%lu", GetCurrentProcessId()); if (GetFileAttributesA(n) != INVALID_FILE_ATTRIBUTES) { PostQuitMessage(0); return 0; }
    if (strstr(a, "salvar")) { avisos++; HWND t = CreateWindowExA(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, "#32770", strstr(a, "sem titulo") ? "" : "Adobe Premiere Pro", WS_POPUP, 0, 0, 350, 121, h, 0, 0, 0); texto(t); SetWindowLongPtrA(t, GWLP_WNDPROC, (LONG_PTR)pergunta); ShowWindow(t, SW_SHOWNA); return 0; }
    if (strstr(a, "caifim")) TerminateProcess(GetCurrentProcess(), 0xC0000005); PostQuitMessage(0); return 0; }
  return DefWindowProcA(h, m, w, l); }
static WNDPROC era; static LRESULT CALLBACK tela(HWND h, UINT m, WPARAM w, LPARAM l) { if (m == WM_KEYDOWN && w == VK_RETURN) { DestroyWindow(h); return 0; } return CallWindowProcA(era, h, m, w, l); }
int WINAPI WinMain(HINSTANCE i, HINSTANCE, LPSTR s, int) { a = s; WNDCLASSA c{}; c.lpfnWndProc = f; c.hInstance = i; c.lpszClassName = "Premiere Pro"; RegisterClassA(&c);
  HWND h = CreateWindowExA(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, "Premiere Pro", "falso", WS_POPUP, 0, 0, 40, 40, 0, 0, i, 0); ShowWindow(h, strstr(s, "pessoa") ? SW_HIDE : SW_SHOWNA);
  if (strstr(s, "comum")) { DestroyWindow(h); h = CreateWindowExA(0, "Premiere Pro", "falso", WS_OVERLAPPEDWINDOW, 200, 200, 300, 200, 0, 0, i, 0); ShowWindow(h, SW_SHOWNOACTIVATE); Sleep(900); ShowWindow(CreateWindowExA(WS_EX_NOACTIVATE, "Premiere Pro", "segunda", WS_POPUP, 600, 200, 100, 100, h, 0, i, 0), SW_SHOWNA); ShowWindow(CreateWindowExA(WS_EX_NOACTIVATE | WS_EX_LAYERED, "Premiere Pro", "de mod", WS_POPUP, 0, 0, 1, 1, h, 0, i, 0), SW_SHOWNA); }
  if (strstr(s, "redefinir")) { HWND t = CreateWindowExA(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, "#32770", "Reset options", WS_POPUP, 0, 0, 60, 60, 0, 0, i, 0); era = (WNDPROC)SetWindowLongPtrA(t, GWLP_WNDPROC, (LONG_PTR)tela); ShowWindow(t, SW_SHOWNA); }
  if (strstr(s, "outro aviso")) { HWND t = CreateWindowExA(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, "#32770", "Adobe Premiere Pro", WS_POPUP, 0, 0, 90, 90, 0, 0, i, 0); texto(t); avisos = 5; SetWindowLongPtrA(t, GWLP_WNDPROC, (LONG_PTR)pergunta); ShowWindow(t, SW_SHOWNA); }
  if (const char* q = strstr(s, "cai ")) SetTimer(h, 1, atoi(q + 4), 0); MSG m; while (GetMessageA(&m, 0, 0, 0) > 0) DispatchMessageA(&m); return 0; }`);
  const r = spawnSync(CLANG, ['-static', '-mwindows', '-target', 'x86_64-w64-mingw32', c, '-o', exe], { encoding: 'utf8', windowsHide: true, cwd: path.dirname(path.dirname(CLANG)) });
  assert.equal(r.status, 0, r.stderr);
}
let n = 0;
// Uma casa, uma pasta de extensões e uma foto, tudo de mentira. dentro: o que as provas fariam.
function monta(dentro, mais = {}) {
  const d = path.join(tmp, 'c' + ++n), ext = path.join(d, 'extensions'), casa = path.join(d, 'casa'), foto = path.join(d, 'foto'), da = path.join(d, 'da pessoa');
  for (const x of [ext, casa, da, path.join(d, 'dados'), path.join(foto, 'bin'), path.join(foto, 'testes', 'bancada', 'ponte-cep')]) fs.mkdirSync(x, { recursive: true });
  fs.writeFileSync(path.join(da, 'dela.txt'), 'da pessoa'); fs.symlinkSync(da, path.join(ext, 'com.threshold.modspremiere'), 'junction');
  const corredor = path.join(d, 'corredor.mjs');
  fs.writeFileSync(corredor, `import fs from 'node:fs';import path from 'node:path';const d=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),espera=(ms)=>new Promise((f)=>setTimeout(f,ms));
const fim=(codigo)=>fs.writeFileSync(path.join(d.pasta,'resultado.json'),JSON.stringify({codigo,versao:'99.0'}));\n${dentro}`);
  const atalho = (x) => { const f = path.join(ext, 'com.threshold.' + x); return fs.existsSync(f) ? fs.realpathSync(f) : ''; };
  const roda = (o = {}) => sessao({ ano: 2099, exe, provas: ['uma'], casa, marca: 'teste', limite: 2, ...o, mais: { foto, pedido: { ensaio: true, memoria: 0, processo: FALSO, extensoes: ext, corredor, dados: path.join(d, 'dados'), area: `PrimeModTeste${process.pid}-${n}`, ...mais, ...o.pedido } } });
  const igual = () => { assert.deepEqual(fs.readdirSync(path.join(d, 'dados')).filter((x) => x !== 'da-pessoa'), []); assert.equal(atalho('modspremiere'), fs.realpathSync(da)); assert.equal(atalho('bancada'), ''); assert.equal(fs.readFileSync(path.join(da, 'dela.txt'), 'utf8'), 'da pessoa'); assert.ok(!fs.existsSync(path.join(casa, 'atalhos.json'))); };
  return { d, ext, casa, foto, roda, igual, atalho };
}
const abertos = () => spawnSync('tasklist', ['/FI', `IMAGENAME eq ${FALSO}.exe`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true }).stdout.split('\n').filter((l) => l.includes(FALSO)).length;
const ha = async (f) => { for (let i = 0; i < 200 && !fs.existsSync(f); i++) await dormir(100); };
const dela = (...a) => spawn(exe, ['pessoa', ...a], { stdio: 'ignore' });
const op = { skip: semClang && 'precisa do compilador do Windhawk', timeout: 120000 };

test('bancada', { ...op, timeout: 400000 }, async (t) => {
  await t.test('o Premiere lê a foto pedida, e no fim o atalho da pessoa volta', async () => {
    const b = monta(`const f=path.join(d.extensoes,'com.threshold.modspremiere');console.log('li '+fs.readFileSync(path.join(f,'bin','copia.txt'),'utf8'));console.log('puppet '+fs.existsSync(path.join(d.dados,'puppet-registrar')));console.log('ponte '+fs.existsSync(path.join(d.extensoes,'com.threshold.bancada')));console.log('versao '+process.env.TH_PREMIERE+' pid '+(Number(process.env.PRIMEMOD_PREMIERE)>0));fim(0);`);
    const r = await b.roda();
    assert.equal(r.certo, true, JSON.stringify(r)); assert.equal(r.saiu, '0x0'); assert.match(r.saida, new RegExp('li ' + r.id)); assert.match(r.saida, /ponte true/); assert.match(r.saida, /puppet true/); assert.match(r.saida, /versao 99 pid true/);
    b.igual(); assert.equal(abertos(), 0); assert.ok(!fs.existsSync(path.join(r.pasta, 'copia')));
    assert.equal(JSON.parse(fs.readFileSync(path.join(b.casa, 'historico.jsonl'), 'utf8')).id, r.id); assert.match(resumo(r), /^ok .*2099.*uma.*teste/);
  });
  await t.test('prova que falha reprova, e a saída vem inteira', async () => {
    const b = monta(`console.log('FALHOU ção');fim(1);`), r = await b.roda(); assert.equal(r.certo, false); assert.equal(r.vale, true); assert.match(r.saida, /FALHOU ção/); b.igual();
  });
  await t.test('a tela de redefinição, que abre com uma tecla abaixada, é respondida sozinha', async () => {
    const b = monta(`await espera(5000);fim(0);`, { argumentos: 'redefinir' }), r = await b.roda(), j = fs.readFileSync(path.join(r.pasta, 'janelas.txt'), 'utf8');
    assert.equal(r.certo, true, JSON.stringify(r)); assert.match(j, /Reset options/); assert.match(j, /nenhum\s*$/); b.igual();
  });
  await t.test('o que escondido não dá para provar aparece no resultado, e não vira falha', async () => {
    const b = monta(`fs.writeFileSync(path.join(d.pasta,'resultado.json'),JSON.stringify({codigo:0,versao:'27.0',tela:['menus']}));`), r = await b.roda();
    assert.equal(r.certo, true); assert.deepEqual(r.tela, ['menus']); assert.match(resumo(r), /^ok .*falta ver sem --escondido: menus/); b.igual();
  });
  await t.test('invisível na área da pessoa: toda janela desenha sem aparecer e o mouse atravessa; a de mod que já é transparente fica como era', async () => {
    const olha = `Add-Type 'using System;using System.Text;using System.Runtime.InteropServices;public class V{public delegate bool D(IntPtr h,IntPtr l);public struct P{public int x,y;}[DllImport("user32.dll")]static extern bool EnumWindows(D d,IntPtr l);[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int p);[DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr h);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")]static extern IntPtr Ge(IntPtr h,int i);[DllImport("user32.dll")]static extern bool GetLayeredWindowAttributes(IntPtr h,out uint c,out byte a,out uint f);[DllImport("user32.dll")]static extern IntPtr WindowFromPoint(P p);static int De(int x,int y){P p;p.x=x;p.y=y;int i;GetWindowThreadProcessId(WindowFromPoint(p),out i);return i;}public static string Ve(int pid){var s="";EnumWindows((h,l)=>{int p;GetWindowThreadProcessId(h,out p);if(p!=pid||!IsWindowVisible(h))return true;var t=new StringBuilder(99);GetWindowText(h,t,99);uint c,f;byte a;var ok=GetLayeredWindowAttributes(h,out c,out a,out f);s+=t+" atravessa="+(((long)Ge(h,-20)&0x80020)==0x80020)+" alfa="+(ok?a.ToString():"dela")+"\\n";return true;},IntPtr.Zero);return s+"mouse pega="+(De(300,300)==pid||De(650,250)==pid);}}'; [V]::Ve([int]$env:PRIMEMOD_PREMIERE)`;
    const b = monta(`import {spawnSync} from 'node:child_process';await espera(2500);console.log(spawnSync('pwsh',['-NoProfile','-Command',${JSON.stringify(olha)}],{encoding:'utf8',windowsHide:true}).stdout);fim(0);`, { argumentos: 'comum' }), r = await b.roda({ visivel: true, vidro: true });
    assert.equal(r.certo, true, JSON.stringify(r)); assert.match(r.saida, /falso atravessa=True alfa=0/); assert.match(r.saida, /segunda atravessa=True alfa=0/); assert.match(r.saida, /de mod atravessa=False alfa=dela/); assert.match(r.saida, /mouse pega=False/); assert.match(r.teclado, /^\d+ \d+ \d+$/); b.igual(); assert.equal(abertos(), 0);
  });
  await t.test('o Premiere cai no meio: para logo, reprova e devolve tudo', async () => {
    const b = monta(`await espera(60000);fim(0);`, { argumentos: 'cai 2500' }), t0 = Date.now(), r = await b.roda();
    assert.equal(r.certo, false); assert.equal(r.vale, true); assert.match(r.motivo, /fechou no meio/); assert.equal(r.saiu, '0xc0000005'); assert.ok(Date.now() - t0 < 30000); b.igual();
  });
  await t.test('cair ao fechar também reprova', async () => { const b = monta('fim(0);', { argumentos: 'caifim' }), r = await b.roda(); assert.equal(r.certo, false); assert.match(r.motivo, /ao fechar/); b.igual(); });
  await t.test('com um Premiere da pessoa aberto não mexe em nada, e guarda a foto', async () => {
    const b = monta('fim(0);'), p = dela(); await dormir(700);
    try { const r = await b.roda(); assert.equal(r.ocupado, true); assert.ok(fs.existsSync(path.join(r.foto, 'bin'))); b.igual(); assert.equal(abertos(), 1); } finally { p.kill(); }
  });
  await t.test('sem memória no PC não abre nada, e diz por quê', async () => {
    const b = monta('fim(0);', { memoria: 1e6 }), r = await b.roda(); assert.equal(r.ocupado, true); assert.match(r.motivo, /Falta memoria/); assert.ok(fs.existsSync(path.join(r.foto, 'bin'))); b.igual(); assert.equal(abertos(), 0);
  });
  await t.test('a pessoa abre o Premiere durante a prova: o dela fica, o da bancada sai, e o resultado não vale', async () => {
    const b = monta(`fs.writeFileSync(path.join(d.casa,'comecou'),'');await espera(60000);fim(0);`), q = b.roda(); let p;
    try {
      for (let i = 0; i < 200 && !fs.existsSync(path.join(b.casa, 'comecou')); i++) await dormir(100);
      p = dela(); const r = await q; assert.equal(r.certo, false); assert.equal(r.vale, false); assert.match(r.motivo, /Outro Premiere/); b.igual(); assert.equal(abertos(), 1); assert.equal(p.exitCode, null);
    } finally { if (p) p.kill(); }
  });
  // O Premiere da pessoa lê o atalho uns segundos depois de abrir. Ele tem de já estar de volta, e não esperar o da bancada sair.
  const voltou = async (b) => { for (let i = 0; i < 600 && abertos() > 1; i++) { if (b.atalho('modspremiere').endsWith('da pessoa') && !b.atalho('bancada')) return abertos(); await dormir(50); } return 1; };
  await t.test('a pessoa abre o Premiere durante a prova: os atalhos voltam antes de o da bancada fechar', async () => {
    const b = monta(`fs.writeFileSync(path.join(d.casa,'comecou'),'');await espera(60000);fim(0);`, { argumentos: 'demora 6000' }), q = b.roda(); let p;
    try { await ha(path.join(b.casa, 'comecou')); p = dela(); assert.equal(await voltou(b), 2); b.igual(); const r = await q; assert.equal(r.vale, false); assert.equal(r.saiu, '0x0'); b.igual(); assert.equal(abertos(), 1); } finally { if (p) p.kill(); }
  });
  await t.test('a pessoa abre o Premiere com o da bancada já fechando: os atalhos voltam na hora, e o que passou continua valendo', async () => {
    const b = monta(`fim(0);fs.writeFileSync(path.join(d.casa,'acabou'),'');`, { argumentos: 'demora 8000' }), q = b.roda(); let p;
    try { await ha(path.join(b.casa, 'acabou')); await dormir(1500); p = dela(); assert.equal(await voltou(b), 2); const r = await q; assert.equal(r.certo, true, JSON.stringify(r)); b.igual(); assert.equal(abertos(), 1); } finally { if (p) p.kill(); }
  });
  for (const [de, argumentos, titulo] of [['do 2020 e do 2024', 'salvar', 'Adobe Premiere Pro'], ['do 2025 em diante', 'salvar sem titulo', '']]) await t.test(`o projeto de teste mexido: o aviso de salvar ${de} é respondido, sem empilhar outro e sem encerrar à força`, async () => {
    const b = monta(`fs.writeFileSync(path.join(d.casa,'comecou'),'');await espera(60000);fim(0);`, { argumentos }), q = b.roda(); let p;
    try { await ha(path.join(b.casa, 'comecou')); const t0 = Date.now(); p = dela(); const r = await q; assert.equal(r.saiu, '0x0', JSON.stringify(r)); assert.ok(Date.now() - t0 < 20000); assert.match(r.janelas, new RegExp('fechando: #32770 350x121 ?' + titulo + '$')); b.igual(); assert.equal(abertos(), 1); } finally { if (p) p.kill(); }
  });
  for (const [como, muda] of [['larga o projeto antes de fechar, e ninguém pergunta nada', false], ['não responde: segue sem ela e responde ao aviso', true]]) await t.test('o projeto de teste mexido, e a ponte de testes ' + como, async () => {
    const pedidos = [], s = http.createServer((q, r) => { let c = ''; q.on('data', (x) => { c += x; }); q.on('end', () => { pedidos.push([q.headers['x-senha'], c]); if (!muda) { fs.writeFileSync(path.join(tmp, 'largou-' + fs.readFileSync(path.join(b.casa, 'comecou'), 'utf8')), ''); r.end('{"ok":true,"r":1}'); } }); });
    await new Promise((f) => s.listen(0, '127.0.0.1', f));
    const b = monta(`const p=process.env.PRIMEMOD_PREMIERE,f=path.join(d.dados,'bancada');fs.mkdirSync(f);fs.writeFileSync(path.join(f,'de-outro.json'),JSON.stringify({pid:4,porta:1,senha:'nao'}));fs.writeFileSync(path.join(f,'nosso.json'),JSON.stringify({pid:+p,porta:d.ponte,senha:'segredo'}));fs.writeFileSync(path.join(d.casa,'comecou'),p);await espera(60000);fim(0);`, { argumentos: 'salvar sem titulo', ponte: s.address().port }), q = b.roda(); let p;
    try {
      await ha(path.join(b.casa, 'comecou')); await dormir(300); const t0 = Date.now(); p = dela(); const r = await q; assert.equal(r.saiu, '0x0', JSON.stringify(r)); assert.ok(Date.now() - t0 < 25000); assert.equal(pedidos.length, 1); assert.equal(pedidos[0][0], 'segredo'); assert.match(pedidos[0][1], /teste-parent.*closeDocument\(0,0\)/);
      assert[muda ? 'match' : 'doesNotMatch'](r.janelas, /fechando: #32770/); fs.rmSync(path.join(b.d, 'dados', 'bancada'), { recursive: true }); b.igual(); assert.equal(abertos(), 1);
    } finally { if (p) p.kill(); s.closeAllConnections(); s.close(); }
  });
  await t.test('o aviso que já estava aberto antes de fechar fica sem resposta: pode perguntar outra coisa', async () => {
    const b = monta('await espera(1500);fim(0);', { argumentos: 'outro aviso' }), r = await b.roda(); assert.equal(r.certo, true, JSON.stringify(r)); assert.equal(r.saiu, '0x0'); assert.doesNotMatch(r.janelas, /fechando/); b.igual();
  });
  // As opções de verdade ficam em HKCU\\Software\\ThresholdMods. Aqui, numa chave só do teste.
  const comOpcoes = async (argumentos, outro) => {
    const R = `HKCU\\Software\\PrimeModTeste${process.pid}-${n + 1}`, ps = (c) => new Promise((f) => { const x = spawn('pwsh', ['-NoProfile', '-Command', c.replaceAll('$R', R)], { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; x.stdout.on('data', (d) => { s += d; }); x.on('close', () => f(s.trim())); });
    const tem = () => ps(`(Get-ItemPropertyValue 'registry::$R\\Config\\mod' Ligado),(Get-ItemPropertyValue 'registry::$R\\Config\\mod' Cor),(Get-ItemPropertyValue 'registry::$R\\mod' Estado) -join ' '`);
    await ps(`reg add '$R\\Config\\mod' /v Ligado /d 1 /f; reg add '$R\\Config\\mod' /v Cor /d dela /f; reg add '$R\\mod' /v Estado /d ligado /f`); let p;
    try {
      const b = monta(`import {spawnSync} from 'node:child_process';for(const [k,v,x] of [['\\\\Config\\\\mod','Ligado','0'],['\\\\mod','Estado','seguro']])spawnSync('reg',['add',d.registro+k,'/v',v,'/d',x,'/f']);fs.writeFileSync(path.join(d.casa,'comecou'),'');await espera(${outro ? 60000 : 300});fim(0);`, { argumentos, registro: R }), q = b.roda(); let visto = '';
      if (outro) {
        // Assim que a opção volta, a pessoa muda outra no painel dela.
        await ha(path.join(b.casa, 'comecou')); const olha = ps(`'pronto'; $t = [Diagnostics.Stopwatch]::StartNew(); while ($t.Elapsed.TotalSeconds -lt 30 -and (Get-ItemPropertyValue 'registry::$R\\Config\\mod' Ligado) -ne '1') { Start-Sleep -Milliseconds 100 }; "$(@(Get-Process '${FALSO}').Count) abertos"; [void](reg add '$R\\Config\\mod' /v Cor /d mudada /f)`); await dormir(900); p = dela(); visto = await olha;
      }
      const r = await q; b.igual(); return { r, visto, fim: await tem() };
    } finally { if (p) p.kill(); await ps(`reg delete '$R' /f`); }
  };
  await t.test('as opções e o modo seguro da pessoa voltam no fim', async () => { const { r, fim } = await comOpcoes('', false); assert.equal(r.certo, true, JSON.stringify(r)); assert.equal(fim, '1 dela ligado'); });
  await t.test('a pessoa abre o Premiere e o da bancada demora a fechar: as opções voltam sem esperar por ele, e o que ela mudar depois fica', async () => {
    const { r, visto, fim } = await comOpcoes('demora 14000', true); assert.match(visto, /2 abertos/); assert.equal(r.saiu, '0x0', JSON.stringify(r)); assert.match(fim, /^1 mudada /);
  });
  await t.test('a pessoa abre o Premiere e o da bancada fecha logo: as opções voltam depois dele, para o motor não religar nada enquanto fecha', async () => {
    const { visto, fim } = await comOpcoes('', true); assert.match(visto, /1 abertos/); assert.match(fim, /^1 mudada /);
  });
  await t.test('alguém lendo o estado.json na hora da troca: insiste, e a prova vale', async () => {
    const b = monta(`fs.writeFileSync(path.join(d.casa,'comecou'),'');await espera(1500);fim(0);`), q = b.roda(); await ha(path.join(b.casa, 'comecou')); await dormir(600);
    const s = path.join(b.casa, 'sessoes'), f = fs.openSync(path.join(s, fs.readdirSync(s)[0], 'estado.json'), 'r'); try { await dormir(2200); } finally { fs.closeSync(f); }
    const r = await q; assert.equal(r.certo, true, JSON.stringify(r)); b.igual();
  });
  await t.test('quem pediu morre: o Premiere fecha e o atalho volta mesmo assim', async () => {
    const dono = spawn(process.execPath, ['-e', 'setTimeout(()=>{},60000)'], { stdio: 'ignore' }), b = monta(`fs.writeFileSync(path.join(d.casa,'comecou'),'');await espera(60000);`, { dono: dono.pid }), q = b.roda();
    for (let i = 0; i < 200 && !fs.existsSync(path.join(b.casa, 'comecou')); i++) await dormir(100);
    dono.kill(); const r = await q; assert.match(r.motivo, /Quem pediu saiu/); b.igual(); assert.equal(abertos(), 0);
  });
  await t.test('uma sessão cortada no meio: a próxima devolve antes de trocar, e arrumar devolve sozinho', async () => {
    const b = monta('fim(0);'), f = path.join(b.ext, 'com.threshold.modspremiere'), era = fs.readlinkSync(f).replace(/[\\/]$/, ''), guarda = JSON.stringify([{ nome: 'com.threshold.modspremiere', era }, { nome: 'com.threshold.bancada', era: '' }]);
    const corta = () => { fs.writeFileSync(path.join(b.casa, 'atalhos.json'), guarda); fs.rmdirSync(f); fs.symlinkSync(b.casa, f, 'junction'); fs.symlinkSync(b.casa, path.join(b.ext, 'com.threshold.bancada'), 'junction'); };
    corta(); const r = await b.roda(); assert.equal(r.certo, true, JSON.stringify(r)); b.igual();
    const arruma = () => spawnSync('pwsh', ['-NoProfile', '-Command', `$env:APPDATA='${path.join(b.d, 'roaming')}'; & '${path.join(RAIZ, 'testes', 'bancada', 'abrir.ps1')}' -Arrumar -Casa '${b.casa}'; exit $LASTEXITCODE`], { encoding: 'utf8', windowsHide: true });
    const cep = path.join(b.d, 'roaming', 'Adobe', 'CEP'); fs.mkdirSync(cep, { recursive: true }); fs.renameSync(b.ext, path.join(cep, 'extensions'));
    const g = path.join(cep, 'extensions', 'com.threshold.modspremiere'); fs.writeFileSync(path.join(b.casa, 'atalhos.json'), guarda); fs.rmdirSync(g); fs.symlinkSync(b.casa, g, 'junction');
    const s = arruma(); if (/Premiere aberto/.test(s.stdout)) { assert.equal(fs.realpathSync(g), fs.realpathSync(b.casa)); return; } // há um de verdade aberto agora: recusar é o certo
    assert.equal(s.status, 0, s.stdout + s.stderr); assert.equal(fs.realpathSync(g), fs.realpathSync(era)); assert.match(arruma().stdout, /Nada para arrumar/);
  });
  await t.test('extensão instalada de verdade, e não atalho: recusa sem apagar', async () => {
    const b = monta('fim(0);'), f = path.join(b.ext, 'com.threshold.modspremiere'); fs.rmdirSync(f); fs.mkdirSync(f); fs.writeFileSync(path.join(f, 'instalado.txt'), 'x');
    const r = await b.roda(); assert.equal(r.certo, false); assert.match(r.motivo, /pasta de verdade/); assert.equal(fs.readFileSync(path.join(f, 'instalado.txt'), 'utf8'), 'x'); assert.equal(abertos(), 0);
  });
});

test('escondido do 2025 em diante não roda o que lê a imagem da tela; no 2024, e na tela, roda tudo', () => {
  const tem = PROVAS(''), l = ['versao', 'menus', 'curvas', 'gestos', 'exportar'], s = (m, v) => separa(l, m, v, tem);
  assert.deepEqual(s(27, false), { roda: ['versao', 'curvas', 'exportar'], tela: ['menus', 'gestos'] }); for (const r of [s(24, false), s(14, false), s(27, true)]) assert.deepEqual(r, { roda: l, tela: [] });
  const t = (nomes, ano, modo = {}) => naTela(nomes, ano, modo, tem);
  assert.deepEqual([t(['versao'], 2027), t(['versao', 'menus'], 2027), t([], 2025), t([], 2024), t(['menus'], 2020), t(['menus'], 2027, { escondido: true }), t(['versao'], 2020, { visivel: true })], [false, true, true, false, false, false, true]);
  // A lista sai do texto das provas: se uma ferramenta mudar de nome, isto avisa.
  assert.ok(separa(Object.keys(tem), 25, false, tem).tela.length >= 14);
});

test('criar o projeto de teste não lê app.project: sem projeto aberto, o 2020 e o 2024 dão erro só de ler', () => {
  const roda = (nomes, mais) => { const feitos = [], projects = { numProjects: nomes.length, ...nomes.map((name) => ({ name })) }, app = { projects, get project() { throw new Error('Unknown error exception'); }, ...mais(feitos) };
    return { r: new Function('app', 'qe', CRIAR('"C:/x/teste-parent-bancada.prproj"'))(app, { newProject: (f) => { feitos.push('qe ' + f); return true; } }), feitos }; };
  const novo = (l) => ({ newProject: (f) => { l.push('app ' + f); return true; } });
  assert.deepEqual(roda([], novo), { r: 'true', feitos: ['app C:/x/teste-parent-bancada.prproj'] }); assert.deepEqual(roda(['teste-parent-1.prproj'], () => ({})).feitos, ['qe C:/x/teste-parent-bancada.prproj']);
  assert.throws(() => roda(['cliente.prproj'], novo), /Outro projeto aberto: cliente/);
});

test('quais Premieres: o mais novo, uma lista ou todos', () => {
  const d = path.join(tmp, 'adobe'); for (const a of [2027, 2020, 2024]) { fs.mkdirSync(path.join(d, 'Adobe Premiere Pro ' + a), { recursive: true }); fs.writeFileSync(path.join(d, 'Adobe Premiere Pro ' + a, 'Adobe Premiere Pro.exe'), ''); }
  const l = premieres('', d), anos = (p) => quais(p, l).map((x) => x.ano);
  assert.deepEqual(anos(''), [2027]); assert.deepEqual(anos('todos'), [2020, 2024, 2027]); assert.deepEqual(anos('2024,2020'), [2024, 2020]); assert.throws(() => anos('2021'), /2021.*2020, 2024, 2027/); assert.throws(() => quais('', []), /nenhum/);
});

test('o que está velho: só o mod mexido, ou tudo quando muda o que é de todos', () => {
  const d = path.join(tmp, 'velhas'), por = (f, h) => { const x = path.join(d, f); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.writeFileSync(x, ''); fs.utimesSync(x, h, h); };
  for (const m of ['premiere-a', 'premiere-b']) { por(`mods/${m}/mod.cpp`, 100); por(`bin/mods/${m}.dll`, 200); } por('nativo/src/lib.rs', 100); por('nativo/compat/x.h', 100); por('bin/motor.dll', 200); por('mods/_modelo/mod.cpp', 900);
  assert.deepEqual(velhas(d), []); por('mods/premiere-a/teste.cpp', 300); assert.deepEqual(velhas(d), []); por('mods/premiere-a/achar.h', 300); assert.deepEqual(velhas(d), ['premiere-a']);
  por('nativo/compat/x.h', 300); assert.equal(velhas(d), 'tudo'); por('nativo/compat/x.h', 100); por('nativo/src/lib.rs', 300); assert.equal(velhas(d), 'tudo');
});

test('cópias: nasce do commit com o que é só deste PC, e só sai quando nada se perde', (t) => {
  const d = path.join(tmp, 'repo é'), p = path.join(d, 'principal'), cache = path.join(d, 'cache', 'target'), antes = process.env.PRIMEMOD_COPIAS; fs.mkdirSync(path.join(p, 'nativo'), { recursive: true }); process.env.PRIMEMOD_COPIAS = path.join(d, 'copias');
  t.after(() => { if (antes === undefined) delete process.env.PRIMEMOD_COPIAS; else process.env.PRIMEMOD_COPIAS = antes; });
  const g = (o, ...a) => { const r = spawnSync('git', ['-C', o, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); }, por = (f, x) => { fs.mkdirSync(path.dirname(path.join(p, f)), { recursive: true }); fs.writeFileSync(path.join(p, f), x); };
  por('.gitignore', '/bin/\n/testes/bancada/projeto/\nnativo/target\n/CLAUDE.local.md\n*.log\nponte.local\n'); por('a.txt', 'um'); por('CLAUDE.local.md', 'regras'); por('x.log', 'não vai'); por('t/ponte.local', 'aqui'); por('bin/efeito/e.aex', 'efeito'); por('bin/motor.dll', 'de outro código');
  fs.mkdirSync(path.join(cache, 'release', 'deps'), { recursive: true }); fs.writeFileSync(path.join(cache, 'release', 'deps', 'lib'), 'pronta'); fs.symlinkSync(cache, path.join(p, 'nativo', 'target'), 'junction');
  g(p, 'init', '-q', '-b', 'main'); g(p, 'add', '.'); g(p, 'commit', '-qm', 'um'); por('a.txt', 'de outra conversa');
  const ditos = [], o = { raiz: p, montar: false, diz: (x) => ditos.push(x) };
  assert.throws(() => nova('Com Espaço', o), /minúsculas/); const c = nova('curvas', o), le = (f) => fs.readFileSync(path.join(c, f), 'utf8');
  assert.equal(le('a.txt'), 'um'); assert.equal(le('CLAUDE.local.md'), 'regras'); assert.equal(le('t/ponte.local'), 'aqui'); assert.equal(le('bin/efeito/e.aex'), 'efeito'); assert.ok(!fs.existsSync(path.join(c, 'x.log'))); assert.ok(!fs.existsSync(path.join(c, 'bin', 'motor.dll')));
  assert.equal(le('nativo/target/release/deps/lib'), 'pronta'); assert.equal(fs.realpathSync(path.join(c, 'nativo', 'target')), fs.realpathSync(cache) + '-curvas'); assert.match(ditos.join('\n'), /1 arquivos sem registro/);
  assert.throws(() => nova('curvas', o), /Já existe/); assert.equal(copias(c)[0].pasta, fs.realpathSync(p)); assert.match(lista(p), /curvas {2}ramo curvas {2}tudo registrado/);
  fs.writeFileSync(path.join(c, 'a.txt'), 'dois'); assert.throws(() => tirar('curvas', o), /1 arquivos sem registro/); g(c, 'commit', '-qam', 'dois'); assert.match(lista(p), /1 commits só aqui/);
  // A foto de uma cópia leva os projetos prontos que só a principal tem, e nada do que o Premiere deixa ao lado.
  const j = 'testes/bancada/projeto/'; for (const f of ['teste-parent.prproj', '14/teste-parent-14.prproj', '14/teste-parent-pesado.prproj', '14/cliente.prproj', '14/Adobe Premiere Pro Auto-Save/teste-parent-14.prproj']) por(j + f, f);
  fs.mkdirSync(path.join(c, 'bin'), { recursive: true }); const ft = path.join(d, 'foto'); foto(c, ft, 'x1'); assert.deepEqual(fs.readdirSync(path.join(ft, j), { recursive: true }).map((x) => x.replaceAll('\\', '/')).sort(), ['14', '14/teste-parent-14.prproj', '14/teste-parent-pesado.prproj', 'teste-parent.prproj']); assert.equal(fs.readFileSync(path.join(ft, 'bin', 'copia.txt'), 'utf8'), 'x1');
  tirar('curvas', o); assert.ok(!fs.existsSync(c)); assert.ok(!fs.existsSync(cache + '-curvas')); assert.equal(fs.readFileSync(path.join(cache, 'release', 'deps', 'lib'), 'utf8'), 'pronta'); assert.match(ditos.at(-1), /continua guardado, com 1 commits/);
  nova('curvas', o); assert.equal(le('a.txt'), 'dois'); g(p, 'checkout', '-q', '--', 'a.txt'); g(p, 'merge', '-q', 'curvas'); tirar('curvas', o); assert.match(ditos.at(-1), /saiu junto/); assert.equal(g(p, 'branch', '--format=%(refname:short)'), 'main');
  assert.throws(() => tirar('curvas', o), /Não achei/); assert.throws(() => tirar('', o), /Não achei/);
});
