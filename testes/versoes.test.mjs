// Todos os mods em todos os Premieres instalados, do 2020 em diante, sem abrir nenhum: node --test testes/versoes.test.mjs
// Instalou outra versão ou o Premiere se atualizou? Rode de novo: o teste acha sozinho e diz o que mudou.
// Os endereços de dentro do Premiere são conferidos em nativo/tests/alcas.rs e no teste do mod Curvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { ler as catalogo } from '../catalogo.mjs';
const Conferencia = createRequire(import.meta.url)('../js/conferencia.js');

const ADOBE = 'C:\\Program Files\\Adobe', RAIZ = path.join(import.meta.dirname, '..');
const pastas = (fs.existsSync(ADOBE) ? fs.readdirSync(ADOBE) : []).filter((p) => +(/^Adobe Premiere Pro (\d{4})$/.exec(p) || [])[1] >= 2020).map((p) => path.join(ADOBE, p)).filter((p) => fs.existsSync(path.join(p, 'Adobe Premiere Pro.exe')));
const versoes = new Map(pastas.length ? spawnSync('powershell', ['-NoProfile', '-Command', pastas.map((p) => `(Get-Item '${p}\\Adobe Premiere Pro.exe').VersionInfo.ProductVersion`).join(';')], { encoding: 'utf8', windowsHide: true }).stdout.trim().split(/\r?\n/).map((v, i) => [pastas[i], v.trim()]) : []);

// O que cada mod procura nos textos do Premiere. Sem o texto no idioma, o mod não acha o menu ou a janela.
const TEXTOS = ['/NestedSequenceNameDialog/kResDLGNestedSequenceNameDialogTitle=', '/MZ/NestedSequenceNamePrefix=', '/RemoveAttributesDialog/kResRemoveAttributesDialogTitle=', '/TimelinePanelMenu/RevealSequenceInProject=',
  '/Menu/5500/Nest=', '/Menu/5501/Nest=', '/Menu/5502/Nest=', '/Menu/5500/Enable=', '/Menu/5501/Enable=', '/Menu/5502/Enable=', '/Menu/18482/TemporalInterpolation/Hold=', '/Menu/18482/TemporalInterpolation/EaseIn=', '/Menu/18482/TemporalInterpolation/Linear=', '/Libraries/UIF/EffectControls='];
// Os botões das faixas, que Arrastar, Gestos e Suave reconhecem pela imagem: os mesmos arquivos desde o 24.0.
const ICONES = { SP_SyncLock_Sm_N_D: '720f85', SP_SyncLock_Sm_S_D: '76ff77', SP_SyncLockOff_Sm_N_D: 'ed1c3b', SP_SyncLockOff_Sm_S_D: 'c812a2', SP_Visibility_Sm_N_D: '786e7b', SP_Visibility_Sm_S_D: '52e64e', SP_VisibilityOff_Sm_N_D: '6f4bd9', SP_VisibilityOff_Sm_S_D: '377271', SP_Solo_Xs_N_D: '577a4a', SP_AudioMute_Xs_N_D: 'be269d' };
// A janela dos painéis e as funções de script. Nas versões de DLLs, cada um mora na sua.
const JANELA = Buffer.from('DroverLord - TabPanel Window\0', 'utf16le');
const DENTRO = [['dvaworkspace.dll', [JANELA]],
  ['ScriptLayerPPro.dll', ['setInterpolationTypeAtKey', 'setValueAtKey', 'getValueAtKey', 'setTimeVarying', 'getSelection', 'setSelected', 'getLinkedItems', 'createNewSequenceFromClips', 'deleteSequence', 'openSequence', 'getSettings', 'setSettings', 'isAdjustmentLayer', 'overwriteClip', 'isSpeedReversed', 'setPlayerPosition']],
  ['ScriptLayerPProQE.dll', ['undoStackIndex', 'getActiveSequence', 'getVideoTrackAt', 'isPlaying', 'addTracks', 'scaleToFrameSize']]];

// O programa de um arquivo só tem 750 MB: vai aos pedaços, e cada nome para de ser procurado quando aparece.
function faltam(arquivo, nomes) {
  const f = fs.openSync(arquivo, 'r'), b = Buffer.alloc(32 << 20);
  let falta = nomes.map((n) => (Buffer.isBuffer(n) ? n : Buffer.from(n + '\0', 'latin1'))), em = 0, n;
  try { while (falta.length && (n = fs.readSync(f, b, 0, b.length, em)) > 64) { const p = b.subarray(0, n); falta = falta.filter((x) => p.indexOf(x) < 0); em += n - 64; } } finally { fs.closeSync(f); }
  return falta.map((x) => x.toString('latin1').replaceAll('\0', ''));
}

if (!pastas.length) test('nenhum Premiere do 2020 em diante nesta máquina', { skip: true }, () => {});
for (const p of pastas) {
  const v = versoes.get(p), nome = `Premiere ${v}`;
  test(`${nome}: todo mod aceita`, () => {
    const n = v.split('.').map(Number), partes = (t) => t.split('.').map(Number);
    const compara = (t) => { for (const [i, x] of partes(t).entries()) if ((n[i] || 0) !== x) return (n[i] || 0) - x; return 0; }; // como em nativo/src/ficha.rs
    const fora = catalogo().filter(({ premiere: { de, ate } }) => (de && compara(de) < 0) || (ate && compara(ate) > 0)).map((m) => m.nome);
    // Os selos mostram os vínculos do Parenting, que só existe do 25.6 em diante: antes disso o painel diz que não funciona.
    const semParent = compara('25.6') < 0 ? ['Selos do Parent'] : [];
    assert.deepEqual(fora, semParent, 'confira estes mods nesta versão e aumente o "ate" do mod.json');
  });
  // A mesma conferência que roda no PC das pessoas. Se ela barrar um mod aqui, barra lá também: conserte o mod, ou a conferência.
  test(`${nome}: a conferência ao abrir não barra ninguém, em nenhum idioma, e acha o que não existe`, () => {
    const exe = path.join(p, 'Adobe Premiere Pro.exe'), mods = catalogo(), F = { fs, path, crypto: { createHash } };
    for (const i of [...fs.readdirSync(path.join(p, 'Dictionaries')).filter((x) => /^[a-z]{2}_[A-Z]{2}$/.test(x)), 'xx_XX']) assert.deepEqual(Conferencia.conferir(F, exe, i, mods), {}, i);
    assert.deepEqual(Conferencia.nomesQueFaltam(fs, fs.existsSync(path.join(p, 'ScriptLayerPPro.dll')) ? path.join(p, 'ScriptLayerPPro.dll') : exe, ['setValueAtKey', 'funcaoQueNaoExiste']), ['funcaoQueNaoExiste']);
  });
  test(`${nome}: os textos dos menus, em todos os idiomas`, () => {
    const d = path.join(p, 'Dictionaries'), ruins = [];
    const idiomas = fs.readdirSync(d).filter((i) => fs.existsSync(path.join(d, i, `zdictionary_PPRO_${i}.dat`)));
    assert.ok(idiomas.length >= 9);
    for (const i of idiomas) { const b = fs.readFileSync(path.join(d, i, `zdictionary_PPRO_${i}.dat`)); for (const t of TEXTOS) { const x = b.indexOf(t); if (x < 0 || b[x + t.length] === 34) ruins.push(i + ' ' + t); } }
    // O Curvas procura o menu das timelines pelo nome escrito, em cada idioma.
    const lista = fs.readFileSync(path.join(RAIZ, 'mods/premiere-curvas/mod.cpp'), 'utf8').split('kTimelines[] = {')[1].split('};')[0], nomes = [...lista.matchAll(/L("[^"]+")/g)].map((m) => JSON.parse(m[1]));
    for (const i of idiomas) { const n = /\/Premiere\/Libraries\/UIF\/Timelines=([^"\r\n]+)/.exec(fs.readFileSync(path.join(d, i, `zdictionary_PPRO_${i}.dat`), 'utf8'))?.[1].replace('&', ''); if (!nomes.includes(n)) ruins.push(`${i} Timelines: ${n}`); }
    assert.deepEqual(ruins, []);
  });
  test(`${nome}: os botões da timeline têm o desenho conhecido`, () => {
    for (const [n, h] of Object.entries(ICONES)) assert.equal(createHash('md5').update(fs.readFileSync(path.join(p, 'PNG', n + '.png'))).digest('hex').slice(0, 6), h, n);
  });
  test(`${nome}: a janela dos painéis e as funções de script`, () => {
    const juntos = new Map();
    for (const [dll, nomes] of DENTRO) { const f = [dll, 'Adobe Premiere Pro.exe'].map((x) => path.join(p, x)).find((x) => fs.existsSync(x)); juntos.set(f, [...(juntos.get(f) || []), ...nomes]); }
    for (const [f, nomes] of juntos) assert.deepEqual(faltam(f, nomes), [], path.basename(f));
  });
}

// No Premiere de DLLs o Tema acha cada cor pelo nome. No de um arquivo só, quem confere é o teste do próprio Tema.
const cores = [...fs.readFileSync(path.join(RAIZ, 'mods/premiere-pro-theme/mod.cpp'), 'utf8').replace(/"\s*\n\s*"/g, '').split('kColorSymbols[] = {')[1].split('\n};')[0].matchAll(/\{"(\?[^"]+)",\s*L"([^"]+)"(?:,\s*(?:"(\?[^"]+)"|nullptr))?(?:,\s*"(\?[^"]+)")?\}/g)];
// As funções que o 2020 não tem. A cor delas sai do tema ou do pincel, que o Tema pega lá também.
const SEM_NO_2020 = ['ApplicationDNAModel::GetColor', 'GetListBoxBackgroundColor', 'GetListBoxBorderColor', 'GetTabBackgroundColor', 'design::GetSpectrumColor', 'dna::GetSpectrumColor', 'dna::GrayBackgroundColor', 'dna::GrayBorderColor'];
const p2020 = path.join(ADOBE, 'Adobe Premiere Pro 2020');
if (fs.existsSync(path.join(p2020, 'dvaui.dll'))) test('Premiere 2020: as cores do Tema', () => {
  assert.equal(cores.length, 26);
  const sem = new Set(faltam(path.join(p2020, 'dvaui.dll'), cores.flatMap((c) => [c[1], c[3], c[4]].filter(Boolean))));
  assert.deepEqual(cores.filter((c) => [c[1], c[3], c[4]].every((n) => !n || sem.has(n))).map((c) => c[2]).sort(), SEM_NO_2020);
});
for (const p of pastas.filter((x) => x !== p2020 && fs.existsSync(path.join(x, 'dvaui.dll')))) test(`Premiere ${versoes.get(p)}: as cores do Tema`, () => {
  assert.ok(cores.length > 25, 'a lista de cores do Tema mudou de forma');
  const sem = new Set(faltam(path.join(p, 'dvaui.dll'), cores.flatMap((c) => [c[1], c[3]].filter(Boolean))));
  const fora = cores.filter((c) => sem.has(c[1]) && (!c[3] || sem.has(c[3])));
  // Antes do 2025 não há a família "dna", e essas superfícies seguem as outras cores.
  assert.deepEqual(fora.map((c) => c[1]).filter((n) => !/@dna@/.test(n)), []);
});

test('nenhum texto de menu usado num mod ficou fora da lista daqui', () => {
  for (const m of fs.readdirSync(path.join(RAIZ, 'mods'))) {
    const f = path.join(RAIZ, 'mods', m, 'mod.cpp');
    if (!fs.existsSync(f)) continue;
    for (const [, t] of fs.readFileSync(f, 'utf8').matchAll(/"(\/(?:Menu|MZ|[A-Z]\w+Dialog|\w+PanelMenu)\/[\w/]+=)"/g)) assert.ok(TEXTOS.includes(t), `${m}: ${t}`);
  }
});
