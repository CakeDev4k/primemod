// Todas as provas no Premiere de verdade, de uma vez: node testar-premiere.mjs [prova…] [--pular-fora]
// Roda antes os testes de fora do Premiere e mostra só o que falhou, com o tempo de cada etapa.
// Precisa da Ponte Claude aberta e de um projeto "teste-parent…" ativo; em outro, recusa sem mexer em nada.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const RAIZ = path.dirname(fileURLToPath(import.meta.url)), B = path.join(RAIZ, 'testes', 'bancada');

// Uma por vez: todas mexem na mesma sequência. Prova nova entra aqui, e termina com "TUDO CERTO".
// As de Parenting precisam do gravador, que só existe do 25.6 em diante.
export const DO_PARENTING = ['corte', 'estabilidade', 'camera', 'perda', 'ferramentas'];
export const PROVAS = (sai) => ({
  versao: ['versao.mjs'],
  corte: ['corte.mjs'],
  estabilidade: ['estabilidade.mjs'],
  camera: ['camera.mjs', path.join(sai, 'camera')],
  perda: ['perda.mjs', path.join(sai, 'perda')],
  ferramentas: ['ferramentas.mjs', path.join(sai, 'ferramentas')],
  gestos: ['gestos.mjs'],
  icones: ['icones.mjs', path.join(sai, 'icones')],
  puppet: ['puppet.mjs', path.join(sai, 'puppet')],
  'duplicar-nest': ['duplicar-nest.mjs', path.join(B, 'midia'), path.join(sai, 'nest')],
});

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
export async function todas({ provas, preparar, roda, diz, tempos }) {
  const ruins = [];
  for (const [nome, args] of Object.entries(provas)) {
    try { await preparar(); } catch (e) { diz(`PAROU  ${nome}: ${e.message}`); ruins.push(nome); break; }
    const r = await roda(args), ok = passou(r);
    diz(linha(nome, ok, r.ms, tempos[nome]));
    if (ok) tempos[nome] = r.ms; else { ruins.push(nome); diz(doErro(r.saida)); }
  }
  return ruins;
}

async function principal(args) {
  const pular = args.includes('--pular-fora'), quais = args.filter((a) => a !== '--pular-fora'), sai = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-premiere-')), tem = PROVAS(sai);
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
    const provas = Object.fromEntries((quais.length ? quais : Object.keys(tem).filter((n) => !velho || !DO_PARENTING.includes(n))).map((n) => [n, tem[n]]));
    if (velho && !quais.length) console.log(`Premiere ${versao}: sem as provas de Parenting, que precisam do 25.6 ou mais novo`);
    const ruins = await todas({ provas, preparar, roda: (a) => node(a, 150000), diz: (t) => console.log(t), tempos });
    fs.writeFileSync(guarda, JSON.stringify(tempos));
    console.log(`${ruins.length ? ruins.length + ' com falha. Fotos em ' + sai : 'TUDO CERTO'} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    return ruins.length ? 1 : 0;
  } finally { P.fechar(); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(1); });
