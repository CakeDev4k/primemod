// Todas as provas no Premiere de verdade, de uma vez: node testar-premiere.mjs [prova…] [--pular-fora] [--mudou]
// --mudou: só as provas do que mudou desde a última vez que passaram, mais a "versao". Antes de publicar, rode sem ele.
// Roda antes os testes de fora do Premiere e mostra só o que falhou, com o tempo de cada etapa.
// Precisa da Ponte Claude aberta e de um projeto "teste-parent…" ativo; em outro, recusa sem mexer em nada.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { ler as catalogo } from './catalogo.mjs';
const RAIZ = path.dirname(fileURLToPath(import.meta.url)), B = path.join(RAIZ, 'testes', 'bancada');

// Uma por vez: todas mexem na mesma sequência. Prova nova entra aqui, e termina com "TUDO CERTO".
// As de Parenting precisam do gravador, que só existe do 25.6 em diante.
export const DO_PARENTING = ['corte', 'estabilidade', 'camera', 'perda', 'selos'];
export const PROVAS = (sai) => ({
  versao: ['versao.mjs'],
  curvas: ['passar.mjs'],
  preset: ['preset.mjs'],
  corte: ['corte.mjs'],
  estabilidade: ['estabilidade.mjs'],
  camera: ['camera.mjs', path.join(sai, 'camera')],
  perda: ['perda.mjs', path.join(sai, 'perda')],
  ferramentas: ['ferramentas.mjs', path.join(sai, 'ferramentas')],
  ajuste: ['ajuste.mjs', path.join(sai, 'ajuste')],
  alinhar: ['quatro.mjs', 'alinhar', path.join(sai, 'quatro')],
  'raio-x': ['quatro.mjs', 'raio-x', path.join(sai, 'quatro')],
  menus: ['quatro.mjs', 'menus', path.join(sai, 'quatro')],
  selos: ['quatro.mjs', 'selos', path.join(sai, 'quatro')],
  solo: ['solo.mjs'],
  tocar: ['tocar.mjs'],
  aninhar: ['aninhar-tudo.mjs', path.join(sai, 'aninhar')],
  gestos: ['gestos.mjs'],
  ima: ['ima.mjs'],
  'jl-cut': ['jl-cut.mjs'],
  novos: ['novos.mjs', path.join(sai, 'novos')],
  icones: ['icones.mjs', path.join(sai, 'icones')],
  'texto-animado': ['texto-animado.mjs'],
  puppet: ['puppet.mjs', path.join(sai, 'puppet')],
  expressoes: ['expressoes.mjs', path.join(sai, 'expressoes')],
  'desfazer-nest': ['desfazer-nest.mjs', path.join(B, 'midia'), path.join(sai, 'desfazer-nest')],
  'desfazer-salvo': ['desfazer-nest.mjs', path.join(B, 'midia'), path.join(sai, 'desfazer-salvo'), '--salvar'],
  'duplicar-nest': ['duplicar-nest.mjs', path.join(B, 'midia'), path.join(sai, 'nest')],
  exportar: ['exportar.mjs', path.join(sai, 'exportar')],
});

// O que a prova precisa ligado ou desligado, seja qual for a escolha da pessoa no painel. No fim tudo volta ao que era.
// O Menus desenha o texto dos itens por conta própria, e de fora eles se leem vazios.
export const PRECISA = { novos: { '1': ['premiere-minimapa', 'premiere-arrastar-faixas', 'premiere-cor-automatica'], '0': ['premiere-menus'] }, ajuste: { '1': ['premiere-null-ajuste', 'premiere-arrastar-faixas'], '0': ['premiere-menus'] }, ...Object.fromEntries(['alinhar', 'raio-x', 'menus', 'selos', 'solo'].map((n) => [n, { '1': ['premiere-arrastar-faixas'] }])), tocar: { '1': ['premiere-tocar-sempre', 'premiere-arrastar-faixas'] }, icones: { '1': ['premiere-icones-faixas', 'premiere-arrastar-faixas'], '0': ['premiere-menus'] } };
// Deixa como a prova precisa e devolve a função que desfaz. reg(id): { ler, gravar } do trocar.mjs.
export async function ajeitar(quer, reg) {
  const mexidos = [];
  const por = async (id, v) => { const r = reg(id); await r.gravar(0, 0, v); for (let i = 0; i < 100; i++) { if (((await r.ler())[id].Motor === 'ligado') === (v === '1')) return; await new Promise((f) => setTimeout(f, 50)); } };
  const volta = async () => { let ruim; for (const [id, era] of mexidos.splice(0).reverse()) await por(id, era).catch((e) => { ruim = e; }); if (ruim) throw ruim; };  // um que não responde não segura os outros
  try { for (const v of ['1', '0']) for (const id of (quer && quer[v]) || []) { const era = (await reg(id).ler())['Config\\' + id].Ligado === '1' ? '1' : '0'; if (era !== v) { mexidos.push([id, era]); await por(id, v); } } } catch (e) { await volta().catch(() => {}); throw e; }
  return volta;
}

// Um mod no modo seguro não entrou no Premiere, e a prova dele reprova sem dizer por quê: uma queda provocada por outro teste já bastou para 18
// reprovarem de uma vez. Desliga e liga de novo cada um, como o "Religar" do painel.
export async function religar(ids, reg, espera = 50) {
  const eram = [];
  for (const id of ids) {
    const r = reg(id), ate = async (m) => { for (let i = 0; i < 100 && ((await r.ler())[id] || {}).Motor !== m; i++) await new Promise((f) => setTimeout(f, espera)); };
    if (((await r.ler())[id] || {}).Motor !== 'seguro') continue;
    await r.gravar(0, 0, '0'); await ate('desligado'); await r.gravar(0, 0, '1'); await ate('ligado'); eram.push(id);
  }
  return eram;
}

// Que mods e efeitos cada prova usa. As de Parenting usam só o que é de todas.
export const USA = {
  versao: ['mods/premiere-curvas'], curvas: ['mods/premiere-curvas'], preset: ['mods/premiere-curvas'], corte: [], estabilidade: [], camera: [], perda: [], ferramentas: ['mods/premiere-null-ajuste'],
  ajuste: ['mods/premiere-null-ajuste'], alinhar: ['mods/premiere-alinhar'], 'raio-x': ['mods/premiere-raio-x'], menus: ['mods/premiere-menus'], selos: ['mods/premiere-selos-parent'], solo: ['mods/premiere-arrastar-faixas'], tocar: ['mods/premiere-tocar-sempre'], aninhar: ['mods/premiere-aninhar'],
  gestos: ['mods/premiere-gestos-mouse'], ima: ['mods/premiere-gestos-mouse', 'mods/premiere-timeline-suave'], 'jl-cut': ['mods/premiere-jl-cut', 'mods/premiere-curvas'],
  novos: ['mods/premiere-cor-automatica', 'mods/premiere-minimapa', 'mods/premiere-miniatura'], icones: ['mods/premiere-icones-faixas'],
  'texto-animado': ['mods/premiere-texto-animado', 'mods/premiere-alinhar', 'efeitos/texto'], puppet: ['mods/premiere-puppet', 'efeitos/puppet'],
  expressoes: ['mods/premiere-expressoes', 'mods/premiere-curvas'], 'desfazer-nest': ['mods/premiere-desfazer-nest'], 'desfazer-salvo': ['mods/premiere-desfazer-nest'], 'duplicar-nest': ['mods/premiere-duplicar-sequencia'],
  // Ele atravessa todos os que desenham ou leem a timeline: qualquer um pode segurar uma exportação.
  exportar: ['mods/premiere-texto-animado', 'mods/premiere-puppet', 'mods/premiere-minimapa', 'mods/premiere-icones-faixas', 'mods/premiere-memoria-leve', 'mods/premiere-timeline-leve', 'efeitos/puppet', 'efeitos/texto'],
};
const DE_TODAS = ['nativo', 'js', 'jsx', 'uxp', 'agente.html', 'queda.html'], FORA = /(^|\/)(target|demo|textos|node_modules)(\/|$)|\.test\.mjs$|\/teste\.(cpp|ps1)$|\.md$/;
function arquivos(raiz, x) {
  const f = path.join(raiz, x); if (FORA.test(x) || !fs.existsSync(f)) return [];
  return fs.statSync(f).isDirectory() ? fs.readdirSync(f).sort().flatMap((n) => arquivos(raiz, x + '/' + n)) : [x];
}
// A prova e tudo o que ela chama na bancada.
function daProva(raiz, f, visto = new Set()) {
  const x = 'testes/bancada/' + f; if (visto.has(x) || !fs.existsSync(path.join(raiz, x))) return visto;
  visto.add(x);
  for (const m of fs.readFileSync(path.join(raiz, x), 'utf8').matchAll(/['"/]([\w-]+\.(?:mjs|ps1|jsx|xml))['"]/g)) daProva(raiz, m[1], visto);
  return visto;
}
// { prova: marca de tudo o que pode mudar o resultado dela }. Marca vazia: a DLL é mais velha que o código, então o Premiere ainda roda o antigo.
export function marcas(provas, versao, raiz = RAIZ, usa = USA) {
  const lido = new Map(), um = (x) => { if (!lido.has(x)) lido.set(x, createHash('sha1').update(fs.readFileSync(path.join(raiz, x))).digest('hex')); return lido.get(x); };
  const hora = (x) => { try { return fs.statSync(path.join(raiz, x)).mtimeMs; } catch { return 0; } }, comum = DE_TODAS.flatMap((x) => arquivos(raiz, x));
  const velha = (l, dll) => l.some((x) => /\.(cpp|h|rs)$/.test(x) && hora(x) > hora(dll)), motor = velha(comum.filter((x) => x.startsWith('nativo/src')), 'bin/motor.dll');
  return Object.fromEntries(Object.entries(provas).map(([nome, [f]]) => {
    if (!usa[nome]) return [nome, '']; // prova nova sem lista: roda sempre
    const seus = usa[nome].map((x) => arquivos(raiz, x)), dll = usa[nome].map((x) => `bin/${x}.dll`);
    if (motor || usa[nome].some((x, i) => x.startsWith('mods/') && velha(seus[i], dll[i]))) return [nome, ''];
    const l = [...new Set([...comum, ...seus.flat(), ...daProva(raiz, f), ...dll.filter((x) => hora(x)), 'bin/motor.dll'])].filter((x) => hora(x)).sort();
    return [nome, createHash('sha1').update(versao + '\0' + l.map((x) => x + um(x)).join('\0')).digest('hex')];
  }));
}
export const mudaram = (agora, antes) => Object.keys(agora).filter((n) => n === 'versao' || !agora[n] || agora[n] !== antes[n]);
// Mods que nenhuma prova olha: aqui o silêncio não quer dizer que estão bem.
export const semProva = (raiz = RAIZ, usa = USA) => fs.readdirSync(path.join(raiz, 'mods')).filter((x) => fs.existsSync(path.join(raiz, 'mods', x, 'mod.json')) && !x.startsWith('_') && !Object.values(usa).flat().includes('mods/' + x));

export function rodar(exe, args, prazo) {
  return new Promise((ok) => {
    const t = Date.now(), p = spawn(exe, args, { windowsHide: true });
    let s = '', fora = false;
    for (const c of [p.stdout, p.stderr]) { c.setEncoding('utf8'); c.on('data', (d) => { s += d; }); }
    const r = setTimeout(() => { fora = true; p.kill(); }, prazo);
    p.on('error', (e) => { clearTimeout(r); ok({ codigo: -1, saida: e.message, ms: Date.now() - t }); });
    p.on('close', (codigo) => { clearTimeout(r); ok({ codigo, saida: fora ? s + `\nparada depois de ${prazo / 1000} s` : s, ms: Date.now() - t, fora }); });
  });
}
// Algumas provas saem com 0 mesmo falhando: vale o que elas dizem no fim.
export const passou = (r) => r.codigo === 0 && !r.fora && /^TUDO CERTO$/m.test(r.saida);
export const doErro = (s) => { const l = s.split(/\r?\n/).filter(Boolean), f = l.filter((x) => /FALHOU|FALHA|Error|erro/i.test(x)); return (f.length ? f : l.slice(-8)).slice(0, 12).map((x) => '    ' + x.slice(0, 300)).join('\n'); };
export function linha(nome, ok, ms, antes) {
  const lento = ok && antes && ms > antes * 1.5 && ms - antes > 3000 ? `  mais lenta: antes ${(antes / 1000).toFixed(1)} s` : '';
  return `${ok ? 'ok    ' : 'FALHOU'} ${nome.padEnd(18)} ${(ms / 1000).toFixed(1).padStart(6)} s${lento}`;
}

// provas: { nome: args }. preparar(): deixa a sequência de teste ativa; se falhar, o Premiere se foi e o resto não roda.
// mouse: quantas vezes o mouse da pessoa foi visto em cima do Premiere, e esperar() até ele sair. O Premiere lê a posição de verdade
// no meio dos cliques simulados e arrasta clipes que ninguém puxou. A prova que falhou assim não diz nada sobre o mod: roda de novo, uma vez.
export async function todas({ provas, preparar, roda, diz, tempos, mouse }) {
  const ruins = [];
  for (const [nome, args] of Object.entries(provas)) {
    try { await preparar(); } catch (e) { diz(`PAROU  ${nome}: ${e.message}`); ruins.push(nome); break; }
    let visto = mouse ? mouse.visto() : 0, r = await roda(args), ok = passou(r);
    if (!ok && mouse && mouse.visto() > visto) {
      diz(`De novo ${nome}: o seu mouse passou por cima do Premiere durante a prova. Deixe-o fora da janela`);
      await mouse.esperar();
      try { await preparar(); } catch (e) { diz(`PAROU  ${nome}: ${e.message}`); ruins.push(nome); break; }
      visto = mouse.visto(); r = await roda(args); ok = passou(r);
      if (!ok && mouse.visto() > visto) diz('    O mouse passou por cima outra vez: esta falha pode ser só isso');
    }
    diz(linha(nome, ok, r.ms, tempos[nome]));
    if (ok) tempos[nome] = r.ms; else { ruins.push(nome); diz(doErro(r.saida)); }
  }
  return ruins;
}

// Um processo só olha de quem é a janela debaixo do mouse, cinco vezes por segundo. Não mexe em nada.
function vigiarMouse() {
  const p = spawn(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-Command', `Add-Type 'using System;using System.Runtime.InteropServices;public class Mo{public struct P{public int x,y;}[DllImport("user32.dll")]static extern bool GetCursorPos(out P p);[DllImport("user32.dll")]static extern IntPtr WindowFromPoint(P p);[DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out int p);public static int De(){P p;int i=0;if(GetCursorPos(out p))GetWindowThreadProcessId(WindowFromPoint(p),out i);return i;}}'
while(Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue){$l=@((Get-Process 'Adobe Premiere Pro' -ErrorAction SilentlyContinue).Id);for($i=0;$i -lt 25;$i++){$q=[Mo]::De();if($q -and $q -in $l){'x'};Start-Sleep -Milliseconds 200}}`], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  let n = 0, ultimo = 0; p.on('error', () => {}); p.stdout.on('data', (d) => { n += String(d).split('x').length - 1; ultimo = Date.now(); });
  return { visto: () => n, fim: () => p.kill(), esperar: async () => { for (const t = Date.now(); Date.now() - t < 120000 && Date.now() - ultimo < 2500;) await new Promise((f) => setTimeout(f, 250)); } };
}

async function principal(args) {
  const pular = args.includes('--pular-fora'), mudou = args.includes('--mudou'), quais = args.filter((a) => a !== '--pular-fora' && a !== '--mudou'), sai = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-premiere-')), tem = PROVAS(sai);
  const nao = quais.find((q) => !Object.hasOwn(tem, q));
  if (nao) throw new Error(`Não conheço a prova "${nao}". Tem: ${Object.keys(tem).join(', ')}`);
  const { abrir, noTeste } = await import('./testes/bancada/ponte.mjs'), P = abrir(), t0 = Date.now();
  const guarda = path.join(os.tmpdir(), 'mods-premiere-tempos.json');
  let tempos = {}; try { tempos = JSON.parse(fs.readFileSync(guarda, 'utf8')); } catch { /* primeira vez */ }
  try {
    await noTeste(P); // antes de tudo: não adianta esperar um minuto para saber que o projeto é outro
    if (!pular) {
      const r = await rodar(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', path.join(RAIZ, 'testar.ps1')], 300000);
      console.log(linha('fora do Premiere', r.codigo === 0, r.ms));
      if (r.codigo) { console.log(doErro(r.saida)); console.log('Não rodei nada no Premiere.'); return 1; }
    }
    const node = (a, prazo) => rodar(process.execPath, [path.join(B, a[0]), ...a.slice(1)], prazo);
    const abre = () => P.js('var q=app.project.sequences,i;for(i=0;i<q.numSequences;i++)if(String(q[i].name)==="Parent bancada"){app.project.openSequence(q[i].sequenceID);return 1;}return 0;');
    const preparar = async () => { await noTeste(P); if (await abre()) return; const r = await node(['cena.mjs'], 60000); if (r.codigo || !(await abre())) throw new Error('não montei a cena: ' + r.saida.slice(-300)); };
    const versao = String(await P.js('return String(app.version);')), [maior, menor] = versao.split('.').map(Number), velho = maior < 25 || (maior === 25 && menor < 6);
    let provas = Object.fromEntries((quais.length ? quais : Object.keys(tem).filter((n) => !velho || !DO_PARENTING.includes(n))).map((n) => [n, tem[n]]));
    if (velho && !quais.length) console.log(`Premiere ${versao}: sem as provas de Parenting, que precisam do 25.6 ou mais novo`);
    const passaram = path.join(os.tmpdir(), 'mods-premiere-passaram.json'), marca = marcas(provas, versao);
    let antes = {}; try { antes = JSON.parse(fs.readFileSync(passaram, 'utf8')); } catch { /* primeira vez: roda tudo */ }
    if (mudou) {
      const l = mudaram(marca, antes), fora = Object.keys(provas).filter((n) => !l.includes(n));
      provas = Object.fromEntries(l.map((n) => [n, provas[n]]));
      if (fora.length) console.log(`Sem mudança desde que passaram: ${fora.join(', ')}`);
      const velhas = l.filter((n) => !marca[n]); if (velhas.length) console.log(`Código mais novo que o montado, o Premiere ainda roda o antigo (rode build.ps1): ${velhas.join(', ')}`);
      console.log(`Sem prova no Premiere: ${semProva().join(', ')}`);
    }
    let caiu = false, ruins; const mouse = vigiarMouse(), { peloAgente } = await import('./trocar.mjs'), reg = (id) => peloAgente(id, path.join(process.env.LOCALAPPDATA, 'ThresholdMods'));
    const comOQuePrecisa = async (a) => { const nome = Object.keys(tem).find((n) => tem[n] === a), volta = await ajeitar(PRECISA[nome], reg); try { return await node(a, 200000); } finally { await volta().catch((e) => console.log('Não consegui devolver os mods como estavam: ' + e.message)); } };
    const usados = [...new Set(Object.keys(provas).flatMap((n) => [...(USA[n] || []).filter((x) => x.startsWith('mods/')).map((x) => x.slice(5)), ...((PRECISA[n] || {})['1'] || []), ...(n === 'versao' ? catalogo().map((m) => m.id) : [])]))];
    const eram = await religar(usados, reg); if (eram.length) console.log(`Estavam no modo seguro, religados: ${eram.join(', ')}`);
    try { ruins = await todas({ provas, preparar, roda: comOQuePrecisa, diz: (t) => { if (/^PAROU/.test(t)) caiu = true; console.log(t); }, tempos, mouse }); } finally { mouse.fim(); }
    fs.writeFileSync(guarda, JSON.stringify(tempos));
    // Só vale o que passou e não mudou enquanto rodava. As que falharam, e as que nem rodaram depois de uma queda, voltam na próxima.
    const fim = marcas(provas, versao), parou = Object.keys(provas).indexOf(ruins.at(-1));
    Object.keys(provas).forEach((n, i) => { if (ruins.includes(n) || !marca[n] || marca[n] !== fim[n] || (caiu && i > parou)) delete antes[n]; else antes[n] = marca[n]; });
    fs.writeFileSync(passaram, JSON.stringify(antes));
    console.log(`${ruins.length ? ruins.length + ' com falha. Fotos em ' + sai : 'TUDO CERTO'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    return ruins.length ? 1 : 0;
  } finally { P.fechar(); }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) principal(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(1); });
