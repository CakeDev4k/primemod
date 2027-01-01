// node --test testes/painel.test.mjs     O interruptor da página de um mod mostra sempre o que foi gravado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const ID = 'mod-a';
class El {
  constructor(tag, classe, texto) { this.tag = tag; this.className = classe || ''; this.t = texto || ''; this.filhos = []; this.at = {}; this.style = {}; this.scrollTop = 0; }
  append(...x) { this.filhos.push(...x); }
  setAttribute(k, v) { this.at[k] = v; }
  set textContent(v) { this.t = v; this.filhos = []; }
  get textContent() { return this.t; }
  *todos() { yield this; for (const f of this.filhos) if (f instanceof El) yield* f.todos(); }
}
async function painel() {
  const foi = [], tem = { vale: false };
  const reg = { Ligado: '1' }, relogios = [], ids = {}, $ = (s) => (ids[s] ||= new El('div')), el = (...a) => new El(...a);
  const Mods = { PAINEIS: [], CATALOGO: [{ id: ID, nome: 'A', resumo: '', grupo: 'edicao', opcoes: [] }], montar: () => [{ id: ID, nome: 'A', resumo: '', grupo: 'edicao', ligado: reg.Ligado === '1', valores: {}, aviso: '', nota: '' }] };
  const Sistema = { ler: async () => ({}), primeiraVez: async () => false, temExtensao: () => tem.vale, site: (u) => foi.push(u), carregar: async () => 0, acordar() {}, pid: () => '7', quedas: () => [], verQuedas: async () => [], gravar: async (m) => { Object.assign(reg, m['Config\\' + ID]); return true; } };
  const c = { console, Parceiros: createRequire(import.meta.url)('../js/parceiros.js'), Mods, Sistema, Idioma: createRequire(import.meta.url)('../js/idioma.js'), Base: { t: (s) => s, el, $, dica: el, recado() {}, cep: { requestOpenExtension: (i) => foi.push(i) } }, Icones: { icone: () => el('svg'), GRUPOS: [['edicao', 'Edição', 'x']], doMod: () => ({ grupo: 'edicao' }) }, Cor: { fechar() {} }, Explica: { MODS: {}, CENAS: {} },
    addEventListener() {}, clearTimeout() {}, setTimeout: (f) => relogios.push(f), document: { body: el('body'), documentElement: {} } };
  c.window = c;
  vm.runInNewContext(fs.readFileSync(new URL('../js/painel.js', import.meta.url), 'utf8'), c);
  // Deixa correr as leituras que o painel faz sozinho depois de cada mudança.
  const assentar = async () => { for (let i = 0; i < 12; i++) { await new Promise(setImmediate); for (const f of relogios.splice(0)) f(); } };
  const achar = (f) => [...$('#corpo').todos()].find(f), chave = () => achar((e) => e.at.role === 'switch');
  await assentar();
  return { icone: (n) => [...$('#acoes').todos()].find((e) => e.at['aria-label'] === n).onclick(), foi, tem, assentar, textos: () => [...$('#corpo').todos()].map((e) => e.t), voltar: () => $('#voltar').onclick(), clicar: (t) => achar((e) => e.onclick && [...e.todos()].some((f) => f.t === t)).onclick(), reg, chave, abrir: () => achar((e) => e.className.includes('abre') && e.onclick).onclick() };
}

for (const pagina of [false, true]) test((pagina ? 'na página do mod' : 'na lista') + ', cada clique muda a tela e o que está gravado', async () => {
  const p = await painel();
  if (pagina) { p.abrir(); await p.assentar(); }
  for (const quer of ['0', '1', '0', '1']) {
    p.chave().onclick();
    await p.assentar();
    assert.equal(p.reg.Ligado, quer, 'gravado');
    assert.equal(p.chave().at['aria-checked'], String(quer === '1'), 'na tela');
  }
});

test('extensão de outra pessoa: o crédito aparece, baixa do autor e, instalada, abre', async () => {
  const p = await painel();
  p.icone('Créditos');
  for (const n of ['Better Premiere', '@noaeditor', 'Zen Mods', '@Zengane_', 'Timeline Tweaks', '@hugoeditor_', 'Sinuosa', '@Felyxeditor']) p.clicar(n);
  assert.deepEqual(p.foi.splice(0), ['https://plugins.noaeditor.pro/', 'https://x.com/noaeditor', 'https://zengane.gumroad.com/l/zenmods', 'https://x.com/Zengane_', 'https://github.com/mechugo/timeline-tweaks', 'https://x.com/hugoeditor_', 'https://github.com/FelyxArk/sinuosa', 'https://x.com/Felyxeditor']);
  p.voltar();
  p.clicar('MultiCam Switch');
  assert.ok(p.textos().includes('Criado por GPiason'));
  p.clicar('@GuiPiason'); p.clicar('GitHub: GPiason/MultiCam-Switch'); p.clicar('Baixar');
  assert.deepEqual(p.foi.splice(0), ['https://x.com/GuiPiason', 'https://github.com/GPiason/MultiCam-Switch', 'https://github.com/GPiason/MultiCam-Switch/releases/tag/v5.0.0']);
  p.tem.vale = true; await p.assentar(); p.voltar(); p.clicar('MultiCam Switch'); p.clicar('Abrir');
  assert.deepEqual(p.foi, ['br.gpiason.duocam.panel']);
});

// A tela do Tema de verdade, com os temas da pessoa num arquivo de mentira.
test('temas: guarda vários, troca, renomeia, e mexer numa cor fica no que está em uso', async () => {
  const M = createRequire(import.meta.url)('../js/mods.js'), f = fs.readFileSync(new URL('../js/painel.js', import.meta.url), 'utf8');
  const corpo = f.slice(f.indexOf('  let meus = null'), f.indexOf('  const area = (texto)')), T = 'premiere-pro-theme', salvos = [], c = new El('main');
  const v = { palette: 'onyx' }, cat = { opcoes: M.CORES.map((k) => ({ chave: 'customTheme.' + k, padrao: '' })) }; for (const o of cat.opcoes) v[o.chave] = '';
  const el = (...a) => new El(...a), relogio = [];
  const ctx = { Mods: M, window: { PALETAS: [{ id: 'onyx', ...Object.fromEntries(M.CORES.map((k) => [k, '#111111'])) }] }, Sistema: { temas: { ler: () => null, gravar: (x) => salvos.push(JSON.parse(JSON.stringify(x))) } }, tr: (s) => s, el, mod: () => ({ valores: v }), daLista: () => cat,
    botao: (cl, i, t) => new El('button', cl, t), icone: (i, t, faz) => Object.assign(new El('button', 'icone', t), { onclick: faz }), clearTimeout() {}, setTimeout: (g) => relogio.push(g), recado() {}, copiar() {}, area() {}, document: {},
    desenhar() { c.filhos = []; ctx.paleta(c, T, { chave: 'palette', padrao: 'onyx' }); } };
  ctx.mudar = (id, x) => { Object.assign(v, x); if (Object.keys(x).some((k) => k.startsWith('customTheme.'))) ctx.acompanharTema(id); };
  vm.runInNewContext(corpo + '\nthis.paleta = paleta; this.acompanharTema = acompanharTema;', ctx);
  const acha = (t) => [...c.todos()].find((e) => e.onclick && [...e.todos()].some((x) => x.t === t)), nomes = () => salvos[salvos.length - 1].lista.map((x) => x.nome), grava = () => { for (const g of relogio.splice(0)) g(); };
  ctx.desenhar(); acha('Novo tema').onclick(); assert.equal(v.palette, 'custom'); assert.equal(v['customTheme.base'], '#111111', 'começa das cores que estavam na tela');
  acha('Novo tema').onclick(); grava(); assert.deepEqual(nomes(), ['Meu tema', 'Meu tema 2']);
  ctx.mudar(T, { 'customTheme.base': '#222222' }); acha('Meu tema').onclick(); assert.equal(v['customTheme.base'], '#111111'); acha('Meu tema 2').onclick(); assert.equal(v['customTheme.base'], '#222222');
  const n = [...c.todos()].find((e) => e.tag === 'input'); n.value = 'Noite'; n.onchange(); acha('Onyx').onclick(); assert.equal(v.palette, 'onyx');
  acha('Noite').onclick(); acha('Apagar tema').onclick(); grava(); assert.deepEqual(nomes(), ['Meu tema']); assert.equal(v['customTheme.base'], '#111111');
});
