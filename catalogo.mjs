// Lê mods/<id>/mod.json, confere, e grava em bin/mods o que o painel (catalogo.js) e o motor (<id>.padroes e <id>.ficha) usam.
//   node catalogo.mjs --lista [pasta dos mods]          o que o build.ps1 compila
//   node catalogo.mjs <pasta de saída> [pasta dos mods] [só a ficha deste mod]
//   node catalogo.mjs --efeito <pasta em efeitos/>      a marca do código de um efeito, que o montar.ps1 dele guarda
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { NOMES, GRUPOS } = createRequire(import.meta.url)('./js/icones.js');
const { SCRIPT, JANELA } = createRequire(import.meta.url)('./js/conferencia.js');

export const PASTA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'mods');

// De que código um efeito saiu. O empacotar.mjs compara com a que ficou ao lado do .aex: um efeito velho não vai no pacote.
export function marcaDoEfeito(pasta, raiz = path.dirname(PASTA)) {
  const src = path.join(raiz, 'efeitos', pasta, 'src'), h = createHash('sha256');
  for (const f of fs.readdirSync(src).sort()) h.update(f + '\0' + fs.readFileSync(path.join(src, f), 'latin1').replace(/\r/g, '') + '\0', 'latin1');
  return h.digest('hex');
}

// O bloco de opções de um mod que também instala no Windhawk.
export function padroes(fonte) {
  const bloco = /==WindhawkModSettings==\s*\/\*([\s\S]*?)\*\/\s*\/\/ ==\/WindhawkModSettings==/.exec(fonte.replace(/\r/g, ''));
  if (!bloco) return null;
  const r = {};
  let grupo = '', opcoes = false;
  for (const l of bloco[1].split('\n')) {
    const m = /^( *)- ([\w-]+):(.*)$/.exec(l);
    if (!m) {
      if (/^\s*\$options:/.test(l)) opcoes = true;
      else if (/^\s*\$/.test(l)) opcoes = false;
      continue;
    }
    const v = m[3].trim();
    if (!m[1]) { opcoes = false; grupo = v ? '' : m[2]; if (v) r[m[2]] = v.replace(/^"(.*)"$/, '$1'); }
    else if (grupo && !opcoes) r[grupo + '.' + m[2]] = v.replace(/^"(.*)"$/, '$1');
  }
  return r;
}

// As cores de cada paleta do Tema, para o painel mostrar e para começar um tema próprio de qualquer uma.
export function paletas(fonte) {
  const ini = fonte.indexOf('kPalettes[] = {');
  if (ini < 0) return [];
  const bloco = fonte.slice(ini, fonte.indexOf('\n};', ini));
  const nomes = ['base', 'panel', 'surface', 'raised', 'border', 'text', 'disabledText', 'accent', 'highlight', 'monitor'];
  return bloco.split(/\{L"/).slice(1).map((b) => {
    const cores = [...b.matchAll(/RGB\(0x(..), 0x(..), 0x(..)\)|CLR_INVALID/g)].map((m) => (m[1] ? '#' + m[1] + m[2] + m[3] : ''));
    const r = { id: b.slice(0, b.indexOf('"')) };
    nomes.forEach((n, i) => { r[n] = cores[i] || ''; });
    return r;
  });
}

// ---------------------------------------------------------------- conferir

const texto = (v) => typeof v === 'string' && v.trim() !== '' && !/[\r\n]/.test(v);
const versao = (v) => typeof v === 'string' && /^\d+(\.\d+){0,2}$/.test(v);
const CAMPOS = ['nome', 'resumo', 'autor', 'versao', 'licenca', 'comunidade', 'icone', 'grupo', 'ordem', 'premiere', 'bibliotecas', 'agente', 'efeito', 'opcoes'];
const DE_TODAS = ['tipo', 'chave', 'nome', 'padrao', 'dica', 'so', 'painel'];
// O que cada tipo de opção tem a mais, e o que o padrão dela precisa ser.
const TIPOS = {
  titulo: [['fechado'], (o) => o.fechado === undefined || o.fechado === true],
  liga: [[], (o) => o.padrao === 'true' || o.padrao === 'false'],
  cor: [['opcional'], (o) => (o.padrao === '' && o.opcional) || /^#[0-9A-F]{6}$/.test(o.padrao)],
  escolha: [['valores', 'etiquetas'], (o) => Array.isArray(o.valores) && o.valores.every((v) => Array.isArray(v) && v.length === 2 && v.every(texto)) && o.valores.some((v) => v[0] === o.padrao)],
  faixa: [['min', 'max', 'un'], (o) => [o.min, o.max].every(Number.isFinite) && typeof o.un === 'string' && texto(o.padrao) && Number(o.padrao) >= o.min && Number(o.padrao) <= o.max],
  paleta: [[], (o) => texto(o.padrao)],
};

// Todos os erros de uma vez, com o nome da opção: quem escreve um mod não precisa caçar um por um.
export function erros(id, m, arquivos, fonte) {
  const r = [], falta = (certo, t) => { if (!certo) r.push(t); };
  falta(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id), 'o nome da pasta só pode ter letras minúsculas, números e hífen');
  if (!m || typeof m !== 'object' || Array.isArray(m)) return r.concat('mod.json precisa ser um objeto');
  for (const k of Object.keys(m)) falta(CAMPOS.includes(k), `campo desconhecido "${k}"`);
  for (const k of ['nome', 'resumo', 'autor']) falta(texto(m[k]), `falta "${k}"`);
  falta(typeof m.versao === 'string' && /^\d+\.\d+\.\d+$/.test(m.versao), '"versao" precisa ser como 0.1.0');
  falta(m.licenca === undefined || texto(m.licenca), '"licenca" vazia');
  // Mod de quem contribui: não precisa de animação no painel nem de GIF no README.
  falta(m.comunidade === undefined || m.comunidade === true, '"comunidade" só pode ser true');
  falta(m.icone === undefined || NOMES.includes(m.icone), `"icone" não existe em js/icones.js: ${m.icone}`);
  falta(m.grupo === undefined || GRUPOS.some((g) => g[0] === m.grupo), `"grupo" é um destes: ${GRUPOS.map((g) => g[0]).join(', ')}`);
  falta(m.ordem === undefined || Number.isFinite(m.ordem), '"ordem" precisa ser um número');
  const p = m.premiere;
  falta(p && typeof p === 'object' && !Array.isArray(p) && Object.keys(p).every((k) => (k === 'firme' ? p.firme === true : ['de', 'ate'].includes(k) && versao(p[k]))), '"premiere" diz em que versões foi testado: { "de": "27.0", "ate": "27.0" }, ou {} se não depende da versão');
  // Vão para a linha do compilador: nada além do nome.
  falta(Array.isArray(m.bibliotecas) && m.bibliotecas.every((b) => typeof b === 'string' && /^[a-z0-9]+$/.test(b)), '"bibliotecas" é uma lista de nomes, como "gdi32"');
  falta(arquivos.includes('mod.cpp'), 'falta mod.cpp');
  if (m.agente !== undefined) {
    falta(Array.isArray(m.agente) && m.agente.length > 0, '"agente" é uma lista de arquivos .js');
    for (const a of [].concat(m.agente)) falta(typeof a === 'string' && /^[\w-]+\.js$/.test(a) && arquivos.includes(a), `"agente": não achei ${a} na pasta do mod`);
  }
  // Vira nome de pasta e de arquivo dentro da pasta de efeitos da Adobe: nada além de letras e números.
  falta(m.efeito === undefined || (typeof m.efeito === 'string' && /^[a-z][a-z0-9-]*\/[A-Za-z0-9]{1,40}$/.test(m.efeito)), '"efeito" é a pasta em efeitos/ e o nome do .aex, como "puppet/PuppetPrime"');
  falta(m.efeito === undefined || !m.comunidade, '"efeito" pede administrador para instalar: só em mod do projeto');
  if (!Array.isArray(m.opcoes)) return r.concat('falta "opcoes" (pode ser [])');
  const chaves = m.opcoes.map((o) => o && o.chave).filter(Boolean);
  m.opcoes.forEach((o, i) => {
    const t = o && Object.hasOwn(TIPOS, o.tipo) ? TIPOS[o.tipo] : null, q = `opção ${(o && (o.chave || o.nome)) || i + 1}: `;
    if (!t) { r.push(q + `tipo desconhecido "${o && o.tipo}"`); return; }
    for (const k of Object.keys(o)) falta(DE_TODAS.concat(t[0]).includes(k), q + `campo desconhecido "${k}"`);
    falta(texto(o.nome), q + 'falta "nome"');
    if (o.tipo !== 'titulo') {
      falta(typeof o.chave === 'string' && /^[\w-]+(\.[\w-]+)?$/.test(o.chave), q + '"chave" inválida');
      falta(chaves.indexOf(o.chave) === chaves.lastIndexOf(o.chave), q + 'chave repetida');
      falta(typeof o.padrao === 'string' && !/[\r\n]/.test(o.padrao) && t[1](o), q + `"padrao" não serve (${JSON.stringify(o.padrao)})`);
    }
    falta(o.so === undefined || (Array.isArray(o.so) && o.so.length === 2 && chaves.includes(o.so[0])), q + '"so" é [chave de outra opção, valor]');
  });
  const wh = fonte === undefined ? null : padroes(fonte);
  if (wh && !r.length) {
    const n = doMotor(m);
    for (const k of new Set([...Object.keys(wh), ...Object.keys(n)])) falta(wh[k] === n[k], `opção ${k}: mod.json diz ${JSON.stringify(n[k])} e o bloco do Windhawk em mod.cpp diz ${JSON.stringify(wh[k])}`);
  }
  const v = fonte && /^\/\/ @version +(\S+)/m.exec(fonte);
  if (v) falta(v[1] === m.versao, `mod.json diz versão ${m.versao} e mod.cpp diz ${v[1]}`);
  return r;
}

// mods/<id>/idiomas.json: { "en": { "texto em português": "em inglês" }, ... }. Mod da comunidade pode não ter, ou ter só parte.
export const LINGUAS = createRequire(import.meta.url)('./js/idioma.js').LINGUAS.map((l) => l[0]).filter((l) => l !== 'pt');
export function errosDosIdiomas(m, t) {
  const r = [], vaos = (s) => s.split('{}').length;
  if (!t || typeof t !== 'object' || Array.isArray(t)) return ['idiomas.json precisa ser um objeto'];
  for (const [l, d] of Object.entries(t)) {
    if (!LINGUAS.includes(l)) { r.push(`idiomas.json: idioma desconhecido "${l}"`); continue; }
    for (const [k, v] of Object.entries(d)) if (typeof v !== 'string' || !v || vaos(v) !== vaos(k)) r.push(`idiomas.json: ${l}: "${k}" precisa de um texto com os mesmos {}`);
  }
  if (!m.comunidade) for (const l of LINGUAS) for (const k of [m.nome, m.resumo, ...m.opcoes.flatMap((o) => [o.nome, o.dica, ...(o.valores || []).map((v) => v[1])])]) if (k && !Object.hasOwn(t[l] || {}, k)) r.push(`idiomas.json: ${l}: falta "${k}"`);
  return r;
}

// mods/<id>/mudou.json: o que mudou na última versão, para quem atualiza. Só a última: { "versao": "0.1.2", "pt": ["..."], "en": ["..."] }.
// Fica fora do pacote do mod e vai só na lista assinada: dá para corrigir uma frase sem subir a versão. De outra versão, não conta.
export function errosDoMudou(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) return ['mudou.json precisa ser um objeto'];
  const r = [], linhas = Object.keys(t).filter((k) => k !== 'versao'), n = (t.pt || []).length;
  if (typeof t.versao !== 'string' || !/^\d+\.\d+\.\d+$/.test(t.versao)) r.push('mudou.json: "versao" precisa ser como 0.1.2');
  for (const l of ['pt', 'en']) if (!linhas.includes(l)) r.push(`mudou.json: falta "${l}"`);
  for (const l of linhas) {
    if (l !== 'pt' && !LINGUAS.includes(l)) { r.push(`mudou.json: idioma desconhecido "${l}"`); continue; }
    if (!Array.isArray(t[l]) || !t[l].length || t[l].length > 5 || !t[l].every((x) => texto(x) && x.length <= 200)) r.push(`mudou.json: ${l}: de uma a cinco frases curtas`);
    else if (t[l].length !== n) r.push(`mudou.json: ${l}: precisa ter tantas frases quanto em português`);
  }
  return r;
}
export function lerMudou(m, pasta = PASTA) {
  const f = path.join(pasta, m.id, 'mudou.json');
  if (!fs.existsSync(f)) return undefined;
  let t; try { t = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error(`${m.id}: mudou.json: ${e.message}`); }
  const r = errosDoMudou(t); if (r.length) throw new Error(r.map((x) => `${m.id}: ${x}`).join('\n'));
  const { versao, ...textos } = t;
  return versao === m.versao ? { versao, textos } : undefined;
}

// De que partes do Premiere o mod precisa, lido do código dele: escrita à mão, a lista ficaria para trás no primeiro conserto.
// js/conferencia.js diz o que é cada uma, e as confere na primeira abertura de cada versão.
export function precisa(pasta) {
  const vistos = new Set(), junto = (f) => {
    if (vistos.has(f) || !fs.existsSync(f)) return '';
    vistos.add(f);
    const t = fs.readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '');
    return t + [...t.matchAll(/^\s*#include "([^"]+)"/gm)].map((m) => junto(path.join(path.dirname(f), m[1]))).join('\n');
  };
  const c = junto(path.join(pasta, 'mod.cpp')), r = new Set();
  const jsx = fs.readdirSync(pasta).filter((f) => f.endsWith('.jsx')).map((f) => fs.readFileSync(path.join(pasta, f), 'utf8').replace(/^\s*\/\/.*$/gm, '')).join('\n');
  for (const m of c.matchAll(/"(\/[A-Za-z]\w*(?:\/\w+)*(?:=|\/))"/g)) r.add('menu:' + m[1].replace(/=$/, ''));
  const nomes = /kTimelines\[\] = \{([\s\S]*?)\};/.exec(c);
  if (nomes) r.add('nome:/Libraries/UIF/Timelines=' + [...nomes[1].matchAll(/L("[^"]+")/g)].map((m) => JSON.parse(m[1])).join('|'));
  if (/\bparecido\(|\bkDesenhos\b/.test(c)) r.add('botoes');
  if (c.includes('L"' + JANELA)) r.add('janela:paineis');
  for (const n of Object.values(SCRIPT).flat()) if (new RegExp('\\.' + n + '\\s*\\(').test(jsx)) r.add('script:' + n);
  return [...r];
}

// O que vai para a DLL. "painel" são as opções que só os scripts do mod leem.
const doMotor = (m) => Object.fromEntries(m.opcoes.filter((o) => o.chave && !o.painel).map((o) => [o.chave, o.padrao]));

// Pasta que começa com "_" não é mod: é modelo.
export function ler(pasta = PASTA) {
  const r = [], ruins = [];
  for (const d of fs.readdirSync(pasta, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('_')) continue;
    const aqui = path.join(pasta, d.name), arquivos = fs.readdirSync(aqui);
    let m = null;
    try { m = JSON.parse(fs.readFileSync(path.join(aqui, 'mod.json'), 'utf8')); } catch (e) { ruins.push(`${d.name}: mod.json: ${e.code === 'ENOENT' ? 'não existe' : e.message}`); continue; }
    ruins.push(...erros(d.name, m, arquivos, arquivos.includes('mod.cpp') ? fs.readFileSync(path.join(aqui, 'mod.cpp'), 'utf8') : undefined).map((e) => `${d.name}: ${e}`));
    let idiomas;
    if (arquivos.includes('idiomas.json')) { try { idiomas = JSON.parse(fs.readFileSync(path.join(aqui, 'idiomas.json'), 'utf8')); } catch (e) { ruins.push(`${d.name}: idiomas.json: ${e.message}`); } }
    if (idiomas && Array.isArray(m.opcoes)) ruins.push(...errosDosIdiomas(m, idiomas).map((e) => `${d.name}: ${e}`));
    const usa = precisa(aqui);
    r.push({ id: d.name, ...m, ...(usa.length && { precisa: usa }), ...(idiomas && { idiomas }) });
  }
  if (ruins.length) throw new Error(ruins.join('\n'));
  return r.sort((a, b) => (a.ordem ?? 1000) - (b.ordem ?? 1000) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// so: o único que acabou de ser compilado. A ficha dos outros continua valendo para a DLL que eles têm.
export function gravar(saida, pasta = PASTA, so = '') {
  const mods = ler(pasta);
  for (const m of mods) {
    const dll = path.join(saida, m.id + '.dll'), { de, ate, firme } = m.premiere;
    if ((!so || so === m.id) && fs.existsSync(dll)) {
      const f = { versao: m.versao, ...(de && { de }), ...(ate && { ate }), ...(firme && { firme: 1 }), sha256: createHash('sha256').update(fs.readFileSync(dll)).digest('hex') };
      fs.writeFileSync(path.join(saida, m.id + '.ficha'), Object.entries(f).map(([k, v]) => `${k}=${v}\n`).join(''));
    }
    fs.writeFileSync(path.join(saida, m.id + '.padroes'), Object.entries(doMotor(m)).map(([k, v]) => `${k}=${v}\n`).join(''));
    const cores = paletas(fs.readFileSync(path.join(pasta, m.id, 'mod.cpp'), 'utf8').replace(/\r/g, ''));
    if (cores.length) fs.writeFileSync(path.join(saida, 'paletas.js'), 'window.PALETAS = ' + JSON.stringify(cores) + ';\n');
  }
  fs.writeFileSync(path.join(saida, 'catalogo.js'), 'window.CATALOGO = ' + JSON.stringify(mods.map(({ bibliotecas, ordem, ...m }) => m)) + ';\n');
  return mods;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [oque, pasta, so] = process.argv.slice(2);
  try {
    if (oque === '--efeito') console.log(marcaDoEfeito(pasta));
    else if (oque === '--lista') console.log(JSON.stringify(ler(pasta).map((m) => ({ id: m.id, libs: m.bibliotecas.map((b) => '-l' + b) }))));
    else for (const m of gravar(oque, pasta, so)) console.log(`${m.id} ${m.versao}: ${m.opcoes.filter((o) => o.chave).length} opções`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
