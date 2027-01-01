// A bancada: prova esta cópia do projeto no Premiere de verdade, sem ninguém precisar abrir, segurar ou fechar nada.
//   node bancada.mjs provar [prova…]    monta o que estiver velho, testa fora do Premiere, espera a vez, prova e diz o resultado
//        --premiere 2020,2027 | todos   em quais; sem isto, no mais novo instalado. Cada um é uma vez na fila
//        --mudou                        só as provas do que mudou desde que passaram
//        --pular-fora                   sem os testes de fora do Premiere
//        --minutos 40                   quanto uma vez pode durar
//        --visivel | --escondido        sem isto ninguém vê o Premiere: ele abre noutra área ou, quando a prova lê a imagem do 2025 em diante,
//                                       invisível na área da pessoa. --visivel mostra; --escondido é sempre noutra área
//   node bancada.mjs                    quem está usando, quem espera e os últimos resultados
//   node bancada.mjs parar              fecha a prova de agora e passa a vez
//   node bancada.mjs arrumar            devolve os atalhos que uma prova interrompida deixou trocados
// O que vai provado é uma foto da cópia, tirada na hora do pedido: dá para continuar mexendo enquanto espera a vez.
// Enquanto prova, o atalho da extensão aponta para a foto. Se a pessoa abrir o Premiere, a bancada fecha o dela e devolve tudo.
// PRIMEMOD_PREMIERES: pasta com cópias do Premiere (2020\, 2024\…), para provar um efeito que não está instalado.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { criar as criarFila, quanto } from './testes/bancada/fila.mjs';
import { copiar, copias, git, mexidos, soDaqui } from './copia.mjs';
const RAIZ = path.dirname(fileURLToPath(import.meta.url)), EU = fileURLToPath(import.meta.url), ABRIR = path.join(RAIZ, 'testes', 'bancada', 'abrir.ps1');
// Fora do AppData: o que um app empacotado grava lá, o Premiere pode não ver.
export const CASA = process.env.PRIMEMOD_BANCADA || path.join(os.homedir(), 'PrimeMod-bancada');
// O da loja primeiro: chamado por um app empacotado, ele sai da bolha e vê o registro e o AppData de verdade.
const DA_LOJA = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'pwsh.exe'), PWSH = fs.existsSync(DA_LOJA) ? DA_LOJA : 'pwsh.exe';
const dormir = (ms) => new Promise((f) => setTimeout(f, ms));
const le = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// Uma pasta que não sai agora não pode esconder o resultado: a limpeza de outra vez a leva.
const apaga = (f) => { try { fs.rmSync(f, { recursive: true, force: true, maxRetries: 3 }); } catch { /* fica para a limpeza */ } };
const minutos = (ms) => (ms < 90000 ? Math.round(ms / 1000) + ' s' : Math.round(ms / 60000) + ' min');
export const maior = (ano) => (ano === 2020 ? 14 : ano - 2000);

export function premieres(pasta = process.env.PRIMEMOD_PREMIERES, adobe = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Adobe')) {
  const r = [], por = (d, rx) => { for (const n of fs.existsSync(d) ? fs.readdirSync(d) : []) { const m = rx.exec(n), exe = path.join(d, n, 'Adobe Premiere Pro.exe'); if (m && fs.existsSync(exe)) r.push({ ano: Number(m[1]), exe }); } };
  if (pasta) por(pasta, /^(20\d\d)$/); else por(adobe, /^Adobe Premiere Pro (20\d\d)$/);
  return r.sort((a, b) => a.ano - b.ano);
}
export function quais(pedido, tem) {
  if (!tem.length) throw new Error('Não achei nenhum Premiere instalado');
  if (!pedido) return [tem.at(-1)];
  if (pedido === 'todos') return tem;
  return pedido.split(',').map((a) => { const p = tem.find((t) => t.ano === Number(a)); if (!p) throw new Error(`Não achei o Premiere ${a}. Tem: ${tem.map((t) => t.ano).join(', ')}`); return p; });
}

// O que precisa ser montado de novo: 'tudo', ou os mods cujo código é mais novo que a DLL.
export function velhas(raiz = RAIZ) {
  const hora = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  const ultimo = (d) => Math.max(0, ...fs.readdirSync(d, { withFileTypes: true }).map((e) => (e.isDirectory() ? ultimo(path.join(d, e.name)) : /^teste|\.test\.|\.md$/.test(e.name) ? 0 : hora(path.join(d, e.name)))));
  const mods = fs.readdirSync(path.join(raiz, 'mods')).filter((n) => !n.startsWith('_') && fs.existsSync(path.join(raiz, 'mods', n, 'mod.cpp'))), dll = (n) => hora(path.join(raiz, 'bin', 'mods', n + '.dll'));
  const compat = ultimo(path.join(raiz, 'nativo', 'compat'));
  if (ultimo(path.join(raiz, 'nativo', 'src')) > hora(path.join(raiz, 'bin', 'motor.dll')) || mods.some((n) => compat > dll(n))) return 'tudo';
  return mods.filter((n) => ultimo(path.join(raiz, 'mods', n)) > dll(n));
}

// A foto: o que está na pasta agora, registrado ou não, mais o que foi montado. bin/copia.txt diz ao Premiere de qual foto ele está lendo.
export function foto(raiz, para, id) {
  const lista = git(raiz, 'ls-files', '-z', '-c', '-o', '--exclude-standard').split('\0').filter((f) => f && !/^(docs|\.github)\//.test(f));
  for (const f of [...new Set([...lista, ...soDaqui(raiz)])]) if (fs.existsSync(path.join(raiz, f))) copiar(path.join(raiz, f), path.join(para, f));
  // Os projetos prontos de cada versão ficam fora do git, e só na pasta principal. Aqui vai uma cópia, sem as pastas que o Premiere cria ao lado.
  for (const d of [raiz, (copias(raiz)[0] || { pasta: raiz }).pasta]) for (const v of ['', '14', '24', '25', '26']) {
    const de = path.join(d, 'testes', 'bancada', 'projeto', v), ate = path.join(para, 'testes', 'bancada', 'projeto', v);
    for (const n of fs.existsSync(de) ? fs.readdirSync(de) : []) if (/^teste-parent(-\d+|-pesado)?\.prproj$/.test(n) && !fs.existsSync(path.join(ate, n))) copiar(path.join(de, n), path.join(ate, n));
  }
  copiar(path.join(raiz, 'bin'), path.join(para, 'bin')); fs.writeFileSync(path.join(para, 'bin', 'copia.txt'), id);
}

const pwsh = (args) => new Promise((ok) => {
  const p = spawn(PWSH, ['-NoProfile', '-File', ...args], { windowsHide: true }); let s = '';
  for (const c of [p.stdout, p.stderr]) { c.setEncoding('utf8'); c.on('data', (d) => { s += d; }); }
  p.on('error', (e) => ok({ codigo: -1, saida: e.message })); p.on('close', (codigo) => ok({ codigo, saida: s.trim() }));
});

// Uma vez na fila: uma foto, um Premiere. Devolve o que foi, ou { ocupado } se a pessoa está com um Premiere aberto.
export async function sessao({ ano, exe, provas, raiz = RAIZ, casa = CASA, mais = {}, marca = '', limite = 40, visivel = false, vidro = false, manter = false }) {
  const id = `${new Date().toISOString().replace(/\D/g, '').slice(2, 14)}-${ano}-${process.pid}`, pasta = path.join(casa, 'sessoes', id), copia = path.join(pasta, 'copia');
  fs.mkdirSync(path.join(pasta, 'projeto'), { recursive: true });
  const de = mais.foto || null; if (de) fs.renameSync(de, copia); else foto(raiz, copia, id);
  fs.writeFileSync(path.join(copia, 'bin', 'copia.txt'), id);
  const pedido = {
    id, casa, pasta, copia, ano, maior: maior(ano), exe, provas, marca, visivel, vidro, minutos: limite, dono: process.pid, node: process.execPath, corredor: path.join(copia, 'bancada.mjs'), area: 'PrimeModBancada',
    atalhos: [{ nome: 'com.threshold.modspremiere', para: copia }, { nome: 'com.threshold.bancada', para: path.join(copia, 'testes', 'bancada', 'ponte-cep') }],
    // As provas passam direto pela fila: a vez já é nossa.
    env: { TH_PREMIERE: String(maior(ano)), PRIMEMOD_FILA: process.env.PRIMEMOD_FILA || '' }, ...mais.pedido,
  };
  fs.writeFileSync(path.join(pasta, 'pedido.json'), JSON.stringify(pedido));
  const t = Date.now(), r = await pwsh([ABRIR, '-Pedido', path.join(pasta, 'pedido.json')]), e = le(path.join(pasta, 'estado.json')) || { fase: 'erro', motivo: r.saida.slice(-600) || 'o abridor não respondeu' };
  let saida = ''; try { saida = fs.readFileSync(path.join(pasta, 'saida.txt'), 'utf8').trim(); } catch { /* nem começou */ }
  if (e.fase === 'ocupado') { const volta = path.join(casa, 'fotos', id); fs.mkdirSync(path.dirname(volta), { recursive: true }); fs.renameSync(copia, volta); apaga(pasta); return { ocupado: true, foto: volta, motivo: e.motivo }; }
  const f = le(path.join(pasta, 'resultado.json')) || {}, janelas = (() => { try { return fs.readFileSync(path.join(pasta, 'janelas.txt'), 'utf8').trim(); } catch { return ''; } })();
  // Queda ao fechar também é defeito, mesmo com as provas todas certas.
  const caiu = /^0x[c8]/i.test(e.saiu || ''), certo = e.fase === 'pronto' && f.codigo === 0 && !caiu;
  const fim = { id, ano, versao: f.versao || '', marca, provas: provas.join(' ') || 'todas', certo, tela: f.tela || [], vale: e.fase === 'pronto' || e.motivo === 'O Premiere fechou no meio das provas', motivo: e.motivo || (caiu ? 'O Premiere caiu ao fechar' : ''), saiu: e.saiu, teclado: e.teclado, ms: Date.now() - t, quando: new Date().toISOString(), pasta };
  fs.appendFileSync(path.join(casa, 'historico.jsonl'), JSON.stringify(fim) + '\n');
  if (!manter) { apaga(copia); limpar(casa); }
  return { ...fim, saida, janelas };
}
// Guarda as 30 últimas: o texto de cada uma é pequeno, e é por ele que se descobre uma falha depois.
// As fotos que sobraram de um pedido que caiu saem depois de um dia: nenhum espera tanto.
function limpar(casa) { const q = path.join(casa, 'fotos'); for (const n of fs.existsSync(q) ? fs.readdirSync(q) : []) if (Date.now() - fs.statSync(path.join(q, n)).mtimeMs > 24 * 3600000) apaga(path.join(q, n));
  const d = path.join(casa, 'sessoes'), l = fs.readdirSync(d).sort(); for (const n of l.slice(0, -30)) { const e = le(path.join(d, n, 'estado.json')); if (!e || /^(pronto|parou|erro)$/.test(e.fase)) apaga(path.join(d, n)); } }

// Do 2025 em diante o Premiere desenha direto na placa de vídeo, e numa área que ninguém vê o Windows não junta essa imagem: lá o mod não acha as faixas
// nem a barra de ferramentas, e a prova reprova sem defeito nenhum. São as que usam estas quatro ferramentas. Escondido, só o 2020 e o 2024 as rodam.
// Para elas o Premiere abre na área da pessoa, mas invisível e sem o mouse pegar nele (o Vidro do abrir.ps1).
export function pelaImagem(nome, tem, raiz = RAIZ) { try { return /(clipe|gestos|puppet|expressoes)\.ps1/.test(fs.readFileSync(path.join(raiz, 'testes', 'bancada', tem[nome][0]), 'utf8')); } catch { return false; } }
export const naTela = (nomes, ano, { visivel, escondido }, tem, raiz = RAIZ) => visivel || (!escondido && separa(nomes.length ? nomes : Object.keys(tem), maior(ano), false, tem, raiz).tela.length > 0);
export const separa = (nomes, m, visivel, tem, raiz = RAIZ) => { const tela = visivel || m < 25 ? [] : nomes.filter((n) => pelaImagem(n, tem, raiz)); return { roda: nomes.filter((n) => !tela.includes(n)), tela }; };
// Sem nenhum projeto aberto, o 2020 e o 2024 dão "Unknown error exception" só de ler app.project. A lista app.projects responde em todos.
export const CRIAR = (f) => `var i,l=app.projects;for(i=0;l&&i<l.numProjects;i++)if(String(l[i].name)&&String(l[i].name).indexOf("teste-parent")!==0)throw new Error("Outro projeto aberto: "+l[i].name);return String(typeof app.newProject==="function"?app.newProject(${f}):qe.newProject(${f}));`;

// Roda na mesma área de trabalho do Premiere, chamado pelo abrir.ps1.
async function dentro(arquivo) {
  const d = le(arquivo), pid = Number(process.env.PRIMEMOD_PREMIERE), { pontes, direto } = await import('./testes/bancada/ponte.mjs'), t = Date.now();
  const diz = (x) => console.log(`[${Math.round((Date.now() - t) / 1000)} s] ${x}`), esc = (x) => JSON.stringify(x).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  let p; while (!(p = pontes().find((x) => x.pid === pid))) { if (Date.now() - t > 300000) throw new Error('O Premiere abriu e a ponte de testes não respondeu em 5 min'); await dormir(500); }
  diz('Premiere ' + p.versao);
  const js = (c, livre) => direto(p, c, livre);
  // Prova de que é esta foto que está rodando, e não a pasta de outra conversa: quem lê o arquivo é o próprio Premiere.
  const lido = await js('var f=new File(Folder.userData.fsName+"/Adobe/CEP/extensions/com.threshold.modspremiere/bin/copia.txt"),t="";if(f.open("r")){t=f.read();f.close();}return t;', true);
  if (lido !== d.id) throw new Error(`O Premiere está lendo outra pasta: esperava ${d.id}, veio "${lido}"`);
  const projeto = path.join(d.pasta, 'projeto', 'teste-parent-bancada.prproj');
  await js(CRIAR(esc(projeto)), true);
  for (let i = 0; (await js('var l=app.projects;return l&&l.numProjects?String(l[0].name):"";', true)).indexOf('teste-parent') !== 0; i++) { if (i > 60) throw new Error('O projeto de teste não abriu'); await dormir(500); }
  diz('projeto de teste pronto');
  const { ler } = await import('./catalogo.mjs'), { peloAgente } = await import('./trocar.mjs'), dados = path.join(process.env.LOCALAPPDATA, 'ThresholdMods');
  // O motor entra alguns segundos depois do Premiere. Prova que começa antes reprova sem defeito.
  let faltam = ler(); for (const ate = Date.now() + 90000; faltam.length && Date.now() < ate; await dormir(700)) {
    const resta = []; for (const m of faltam) { const v = await peloAgente(m.id, dados).ler().catch(() => null); if (!v || (v['Config\\' + m.id].Ligado === '1' && !/^(ligado|versao|falta|seguro|recusado|testar|arquivo|windhawk)$/.test(v[m.id].Motor || ''))) resta.push(m); }
    faltam = resta;
  }
  diz(faltam.length ? 'sem resposta do motor: ' + faltam.map((m) => m.nome).join(', ') : 'mods no lugar');
  const { PROVAS, DO_PARENTING } = await import('./testar-premiere.mjs'), tem = PROVAS(''), [m, menor] = p.versao.split('.').map(Number), pedidas = d.provas.filter((x) => !x.startsWith('--'));
  const { roda, tela } = separa(pedidas.length ? pedidas : Object.keys(tem).filter((x) => m > 25 || (m === 25 && menor >= 6) || !DO_PARENTING.includes(x)), m, d.visivel, tem);
  const codigo = !roda.length ? 0 : await new Promise((ok) => { const c = spawn(process.execPath, [path.join(RAIZ, 'testar-premiere.mjs'), '--pular-fora', ...d.provas.filter((x) => x.startsWith('--')), ...roda], { stdio: 'inherit', windowsHide: true }); c.on('error', () => ok(-1)); c.on('close', ok); });
  fs.writeFileSync(path.join(d.pasta, 'resultado.json'), JSON.stringify({ codigo, versao: p.versao, tela }));
  // Sem salvar e sem perguntar: o aviso de "salvar?" ficaria aberto onde ninguém vê.
  await js('try{app.project.closeDocument(0,0);}catch(e){app.project.closeDocument();}return 1;').catch(() => {});
  diz('fim');
}

const NA_TELA = 'Dependem da imagem, que escondido não existe do 2025 em diante. Repita sem --escondido: o Premiere abre invisível';
export const resumo = (r) => `${r.certo ? 'ok    ' : r.vale ? 'FALHOU' : 'NÃO VALEU'} Premiere ${r.ano}${r.versao ? ` (${r.versao})` : ''}  ${r.provas}  ${r.marca}  ${minutos(r.ms)}${r.motivo ? '  ' + r.motivo : ''}${r.tela && r.tela.length ? '  falta ver sem --escondido: ' + r.tela.join(' ') : ''}`;
function situacao() {
  const { dono, espera } = criarFila().estado(), ha = (d) => `${d.quem}, ${quanto(d)}`;
  console.log(dono ? 'Usando: ' + ha(dono) : 'Livre'); for (const e of espera) console.log('Espera: ' + ha(e));
  const a = agora(); if (a) console.log(`Na bancada: Premiere ${a.pedido.ano}, ${a.estado.fase}, ${a.pasta}`);
  if (fs.existsSync(path.join(CASA, 'atalhos.json')) && !a) console.log('Uma prova parou no meio e deixou os atalhos trocados. Rode: node bancada.mjs arrumar');
  let h = []; try { h = fs.readFileSync(path.join(CASA, 'historico.jsonl'), 'utf8').trim().split('\n').slice(-8).map((x) => JSON.parse(x)); } catch { /* nunca rodou */ }
  if (h.length) console.log('\nÚltimas:\n' + h.map((r) => `${new Date(r.quando).toLocaleString('pt-BR').slice(0, 17)}  ${resumo(r)}`).join('\n'));
}
function agora() {
  const d = path.join(CASA, 'sessoes'); for (const n of fs.existsSync(d) ? fs.readdirSync(d).sort().reverse().slice(0, 5) : []) { const estado = le(path.join(d, n, 'estado.json')), pedido = le(path.join(d, n, 'pedido.json')); if (estado && pedido && /^(comecando|aberto|provando|fechando)$/.test(estado.fase)) { try { process.kill(pedido.dono, 0); return { pasta: path.join(d, n), estado, pedido }; } catch { /* de uma que caiu */ } } }
  return null;
}

async function provar(a) {
  const tira = (n) => { const i = a.indexOf(n); return i < 0 ? '' : a.splice(i, 2)[1] || ''; }, tem = (n) => { const i = a.indexOf(n); if (i >= 0) a.splice(i, 1); return i >= 0; };
  const alvos = quais(tira('--premiere'), premieres()), limite = Number(tira('--minutos')) || 40, modo = { visivel: tem('--visivel'), escondido: tem('--escondido') }, pular = tem('--pular-fora'), manter = tem('--manter'), mudou = tem('--mudou');
  const { PROVAS, USA } = await import('./testar-premiere.mjs'), nao = a.find((q) => !Object.hasOwn(PROVAS(''), q));
  if (nao) throw new Error(`Não conheço a prova "${nao}". Tem: ${Object.keys(PROVAS('')).join(', ')}`);
  const nome = copias(RAIZ).findIndex((c) => path.resolve(c.pasta) === RAIZ) ? path.basename(RAIZ) : 'principal', n = mexidos(RAIZ), marca = `${nome} ${git(RAIZ, 'rev-parse', '--short', 'HEAD')}${n ? '+' + n : ''}`, t0 = Date.now();

  const v = velhas(); if (v.length) {
    console.log('Montando: ' + (v === 'tudo' ? 'o motor e todos os mods' : v.join(', ')));
    for (const so of v === 'tudo' ? [''] : v) { const r = await pwsh([path.join(RAIZ, 'build.ps1'), ...(so ? ['-So', so] : [])]); if (r.codigo) throw new Error('Não montou:\n' + r.saida.slice(-3000)); }
  }
  if (!pular) {
    // Com provas escolhidas, só os testes dos mods delas; sem escolher, todos.
    const mods = a.length ? [...new Set(a.flatMap((q) => USA[q] || []))].filter((x) => x.startsWith('mods/')).map((x) => x.slice(5)) : [''];
    for (const so of mods) { const r = await pwsh([path.join(RAIZ, 'testar.ps1'), ...(so ? ['-So', so] : [])]); if (r.codigo) throw new Error(`Falhou fora do Premiere, então não entrou na fila${so ? ' (' + so + ')' : ''}:\n` + r.saida.slice(-4000)); }
    console.log(`Fora do Premiere: tudo certo (${minutos(Date.now() - t0)})`);
  }

  // Uma foto por Premiere, todas tiradas agora: o que mudar na pasta depois disto não entra.
  const fotos = alvos.map((p) => { const f = path.join(CASA, 'fotos', `${Date.now()}-${process.pid}-${p.ano}`); foto(RAIZ, f, ''); return f; });
  const sobra = () => { for (const f of fotos) if (f) apaga(f); }; process.on('exit', sobra);
  let ruins = 0, faltou = 0;
  for (const [i, p] of alvos.entries()) {
    const visivel = naTela(a, p.ano, modo, PROVAS('')), vidro = visivel && !modo.visivel, so = separa(a, maior(p.ano), visivel, PROVAS(''));
    if (a.length && !so.roda.length) { faltou++; console.log(`NÃO PROVEI no Premiere ${p.ano}: ${so.tela.join(' ')}. ${NA_TELA}`); continue; }
    const desde = Date.now(); for (let avisei = ''; ;) {
      const solta = await criarFila().entrar(`${nome}: ${a.join(' ') || 'todas as provas'} no Premiere ${p.ano}`, { prazo: 12 * 3600000, desde, diz: (x) => console.log(x) });
      let r; try { console.log(`Provando no Premiere ${p.ano}, ${vidro ? 'invisível: dá para usar o PC, só não abra outro Premiere' : visivel ? 'na tela: não passe o mouse por cima nem abra outro' : 'escondido'}…`); r = await sessao({ ...p, provas: [...(mudou ? ['--mudou'] : []), ...a], marca, limite, visivel, vidro, manter, mais: { foto: fotos[i] } }); } finally { solta(); }
      if (r.ocupado) {
        // Passa a vez enquanto não dá, para quem prova no que está aberto não ficar preso atrás, e volta ao mesmo lugar da fila.
        fotos[i] = r.foto; if (avisei !== r.motivo) console.log(r.motivo + '. Passo a vez e tento de novo'); avisei = r.motivo; await dormir(30000); continue;
      }
      fotos[i] = ''; if (r.saida) console.log(r.saida.split('\n').map((x) => '  ' + x).join('\n')); if (r.janelas && !r.certo) console.log('  Avisos abertos no Premiere:\n' + r.janelas.split('\n').map((x) => '    ' + x).join('\n'));
      console.log(resumo(r)); if (r.tela && r.tela.length) { faltou++; console.log('  Não provei: ' + r.tela.join(' ') + '. ' + NA_TELA); }
      if (!r.certo) { ruins++; console.log('  Guardado em ' + r.pasta); if (r.vale && !visivel && p.ano >= 2025) console.log('  Escondido, a foto do Premiere 2025 em diante vem errada. Se a falha for de imagem, repita com --visivel antes de procurar defeito'); } break;
    }
  }
  return ruins ? 1 : faltou ? 2 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(EU)) {
  const [oque, ...a] = process.argv.slice(2);
  try {
    if (!oque) situacao();
    else if (oque === '--dentro') { await dentro(a[0]); process.exit(0); }
    else if (oque === 'provar') process.exit(await provar(a));
    else if (oque === 'parar') { const x = agora(); if (!x) throw new Error('A bancada não está provando nada'); fs.writeFileSync(path.join(x.pasta, 'parar'), ''); console.log('Pedi para parar. O Premiere dela fecha em instantes'); }
    else if (oque === 'arrumar') { const r = spawnSync(PWSH, ['-NoProfile', '-File', ABRIR, '-Arrumar', '-Casa', CASA], { encoding: 'utf8', windowsHide: true }); console.log((r.stdout + r.stderr).trim()); process.exit(r.status); }
    else throw new Error('Uso: node bancada.mjs [provar [prova…] [--premiere 2020,2027 | todos] [--mudou] [--pular-fora] [--visivel | --escondido] | parar | arrumar]');
  } catch (e) { console.error(e.message); process.exit(1); }
}
