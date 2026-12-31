// Um Mac de mentira com um Premiere de mentira: abre a página do agente do pacote do Mac, roda nela os .jsx de verdade, e o teste aperta os
// botões pelo mesmo canal do painel. Nada aqui prova o Premiere de Mac. Roda também no Node 12, o do Premiere 2020.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');
const F = require('./premiere-falso.js'), Q = F.Q, Prop = F.Prop, T = F.T, TPS = F.TPS;
const dormir = (ms) => new Promise((f) => setTimeout(f, ms));
const lista = (l, n) => { Object.defineProperty(l, n || 'numItems', { get() { return this.length; }, configurable: true }); return l; };

// ------------------------------------------------------------ o Premiere
const TEXTO = ['In', 'Out', 'Animate By', 'Order', 'Stagger', 'Easing', 'Exit', 'Position X', 'Position Y', 'Scale', 'Scale Width', 'Rotation', 'Rotation X', 'Rotation Y', 'Opacity', 'Blur', 'Spread', 'Swirl', 'Randomize', 'Anchor', 'Reveal Mask',
  'Trail', 'Tint', 'Tint Color', 'Wave', 'Swing', 'Pulse', 'Shake', 'Speed', 'Offset per Item', 'Bounce Amount', 'Bounce Type', 'Bounce Speed', 'Bounce Decay', 'Bounce Height', 'Squash', 'Bounce Position', 'Bounce Scale', 'Bounce Rotation'];
function efeito(nome) {
  if (nome === 'Text Motion') return { matchName: 'AE.THRESHOLD TextMotion', displayName: nome, properties: lista(TEXTO.map((n) => Object.assign(new Prop(n, n === 'In' ? 100 : 0), n === 'Tint Color' ? { setColorValue() {} } : {}))) };
  if (nome === 'Puppet Prime') return { matchName: 'AE.THRESHOLD PuppetPrime', displayName: nome, properties: lista(Array.from({ length: 51 }, (_, i) => new Prop('p' + i, i < 3 ? 0 : (i - 3) % 3 === 0 ? [0.5, 0.5] : (i - 3) % 3 === 2 ? false : 0))) };
  return { matchName: 'AE.' + nome, displayName: nome, properties: lista([new Prop('Amount', 10)]) };
}
function premiere(versao) {
  Prop.agulha = 30 * Q; Prop.pilha.i = 0;
  let uid = 1;
  const S = { sel: [], trava: {}, avisos: [], abertas: [], instalados: ['Puppet Prime', 'Text Motion'], versao, dlls: 0, itens: lista([]) };
  const grava = Number(versao.split('.')[0]) >= 15; // antes disso o script não muda as beiradas do clipe
  const tempo = (c, nome, v, pode) => { let t = v; Object.defineProperty(c, nome, { get: () => T(t), set(x) { if (grava && (!pode || pode(Number(x.ticks)))) t = Number(x.ticks); } }); };
  const item = (nome, x) => Object.assign({ nodeId: 'i' + uid++, name: nome, type: 1, cor: 0, getMediaPath: () => S.pasta + '/' + nome, isOffline: () => false, isSequence: () => false, getColorLabel() { return this.cor; }, setColorLabel(n) { this.cor = n; },
    getInPoint: () => T(0), getOutPoint: () => T(60 * Q), getAudioChannelMapping: () => ({ audioClipsNumber: 1 }), getProjectMetadata: () => '<VideoInfo>400 x 200 (1.0)</VideoInfo>' }, x);
  const faixa = (v, som) => ({ clips: lista([]), transitions: lista([]), isLocked: () => !!S.trava[(som ? 'A' : 'V') + v], isMuted: () => false, isTargeted: () => v === 0,
    overwriteClip(it, t) { const ini = Math.round(Number(t && t.ticks !== undefined ? t.ticks : t) / Q); novo(it.name, v, ini, 60, { som, item: it }); } });
  const V = lista([0, 1, 2].map((v) => faixa(v)), 'numTracks'), A = lista([0, 1].map((v) => faixa(v, true)), 'numTracks');
  // x: { som, entrada, sobra (quadros a mais no fim do arquivo), ajuste, efeitos, pos, esc, rot, item, vel }
  function novo(nome, v, ini, dur, x) {
    x = x || {};
    const de = (x.entrada || 0) * Q, max = de + (dur + (x.sobra || 0)) * Q, motion = [x.pos || new Prop('Position', [0.5, 0.5]), x.esc || new Prop('Scale', 100), new Prop('Scale Width', 100), new Prop('', true), x.rot || new Prop('Rotation', 0), new Prop('Anchor Point', [0.5, 0.5])];
    const c = { nodeId: 'c' + uid++, name: nome, mediaType: x.som ? 'Audio' : 'Video', disabled: false, getSpeed: () => x.vel || 1, isSpeedReversed: () => 0, isMGT: () => false, isAdjustmentLayer: () => !!x.ajuste, isSelected: () => S.sel.indexOf(c) >= 0,
      setSelected(b) { S.sel = S.sel.filter((y) => y !== c).concat(b ? [c] : []); }, projectItem: x.item || item(nome), remove() { const l = (x.som ? A : V)[v].clips; l.splice(l.indexOf(c), 1); },
      components: lista(x.som ? [{ matchName: 'ADBE Volume', displayName: 'Volume', properties: lista([]) }] : [{ matchName: 'AE.ADBE Opacity', displayName: 'Opacity', properties: lista([new Prop('Opacity', 100)]) }, { matchName: 'AE.ADBE Motion', displayName: 'Motion', properties: lista(motion) }]) };
    c.duration = T(dur * Q);
    tempo(c, 'start', ini * Q); tempo(c, 'end', (ini + dur) * Q); tempo(c, 'inPoint', de, (t) => t >= 0); tempo(c, 'outPoint', de + dur * Q, (t) => t <= max);
    for (const n of x.efeitos || []) c.components.push(efeito(n));
    const l = (x.som ? A : V)[v].clips; l.push(c); l.sort((a, b) => a.start.ticks - b.start.ticks);
    return c;
  }
  const s = { sequenceID: 'seq-1', name: 'Teste', timebase: String(Q), zeroPoint: '0', videoDisplayFormat: 100, frameSizeHorizontal: 1920, frameSizeVertical: 1080, videoTracks: V, audioTracks: A, getSettings: () => ({ videoPixelAspectRatio: '1:1' }),
    getSelection: () => S.sel.slice(), getPlayerPosition: () => T(Prop.agulha), setPlayerPosition(t) { Prop.agulha = Number(t); }, overwriteClip(it, t, v, a) { V[v].overwriteClip(it, t); A[a].overwriteClip(it, t); },
    clone() { seqs.push({ sequenceID: 'seq-' + (seqs.length + 1), name: this.name + ' Copy' }); return true; } };
  const seqs = lista([s], 'numSequences'), pasta = (nome) => ({ nodeId: 'b' + uid++, type: 2, name: nome, children: lista([]) });
  const raiz = Object.assign(pasta('raiz'), { children: S.itens, createBin(n) { const b = pasta(n); S.itens.push(b); return b; }, findItemsMatchingMediaPath: (f) => { const l = []; (function anda(p) { for (const i of p.children) if (i.type === 2) anda(i); else if (i.getMediaPath() === f) l.push(i); })(raiz); return l; } });
  const app = { version: versao, enableQE() {}, setSDKEventMessage: (t) => S.avisos.push(t), project: { documentID: 'doc', path: '', rootItem: raiz, activeSequence: s, sequences: seqs, openSequence: (id) => { S.abertas.push(id); return true; },
    importFiles(l, mudo, bin) { S.importou = (S.importou || 0) + l.length; for (const f of l) (bin || raiz).children.push(item(path.basename(f), { getMediaPath: () => (S.decompoe ? f.normalize('NFD') : f) })); return true; } } };
  const qe = { project: { undoStackIndex: () => Prop.pilha.i, undo() { S.desfez = (S.desfez || 0) + 1; }, getVideoEffectByName: (n) => ({ name: S.instalados.indexOf(n) >= 0 ? n : '' }),
    getActiveSequence: () => ({ addTracks(n) { while (n--) V.push(faixa(V.length)); }, getVideoTrackAt: (v) => ({ get numItems() { return V[v].clips.length; }, getItemAt: (i) => ({ type: 'Clip', start: V[v].clips[i].start, scaleToFrameSize: false, addVideoEffect(e) { V[v].clips[i].components.push(efeito(e.name)); } }) }) }) } };
  return Object.assign(S, { app, qe, seq: s, V, A, novo, item, T, Q, Prop });
}
const mov = (c) => c.components.find((x) => x.matchName === 'AE.ADBE Motion').properties;

// ------------------------------------------------------------ a página do agente, e um painel que só tem o canal
// pasta: o pacote do Mac (com.threshold.modspremiere). o: { versao, lingua, depois(w): antes dos botões, copiado: o que o osascript diria }
function abrir(pasta, o) {
  o = Object.assign({ versao: '27.0.1', lingua: 'pt_BR' }, o);
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'mac de mentira ')), S = o.S || premiere(o.versao), erros = [], roubos = [];
  S.pasta = casa; if (S.app && !o.S) S.app.project.path = path.join(casa, 'Projeto do João.prproj');
  const ouvintes = {}, dados = path.join(casa, 'Library', 'Application Support', 'ThresholdMods');
  // O lado do Premiere: um global só, dividido com todas as extensões, e sem nenhuma DLL para abrir.
  // Na mesma casa do teste (e não num contexto do vm), porque os .jsx perguntam "é um Array?" ao que o Premiere devolve.
  const es = S.app ? { app: S.app, qe: S.qe, Time: F.Time, File: class { constructor(f) { this.exists = fs.existsSync(f); } }, ExternalObject: class { constructor(n) { S.dlls++; throw new Error('não há DLL no Mac: ' + n); } } } : null;
  const roda = new Function('G', 'T', 'with (G) { return eval(T); }');
  if (es) { es.$ = { evalFile: (f) => roda(es, fs.readFileSync(f, 'utf8')) }; es.$.evalFile(path.join(pasta, 'jsx/host.jsx')); }
  const avalia = o.avalia || ((t) => { try { return String(roda(es, t)); } catch (e) { roubos.push(t.slice(0, 200) + ' => ' + e.message); return 'EvalScript error.'; } });
  const cep = () => ({ addEventListener: (t, f) => (ouvintes[t] = ouvintes[t] || []).push(f), dispatchEvent: (e) => setTimeout(() => (ouvintes[e.type] || []).forEach((f) => f(e)), 1), getExtensionId: () => 'x',
    getHostEnvironment: () => JSON.stringify({ appVersion: o.versao, appId: 'PPRO', appUILocale: o.lingua }), getSystemPath: () => 'file://' + encodeURI(pasta.replace(/\\/g, '/')), evalScript: (t, f) => setTimeout(() => { const r = avalia(t); if (f) (r && r.then ? r.then(f) : f(r)); }, 0) });
  const pagina = (extra) => {
    const w = Object.assign({ console: o.console || { log() {}, warn() {}, error() {} }, setTimeout, setInterval, clearTimeout, clearInterval, Buffer, Promise, encodeURIComponent, decodeURIComponent, addEventListener() {}, CustomEvent: class {},
      process: { platform: 'darwin', env: {}, pid: process.pid }, __adobe_cep__: cep(),
      require: (n) => { if (n === 'os') return Object.assign({}, os, { homedir: () => casa }); if (n === 'child_process') return { execFile: (p, a, op, f) => { S.osascript = [p, a]; setTimeout(() => f(null, (o.copiado || '') + '\n'), 1); } }; if (/^(fs|path|timers|vm|zlib|crypto)$/.test(n)) return require(n); throw new Error('não há ' + n + ' no Mac'); } }, extra);
    w.window = w; return vm.createContext(w);
  };
  const w = pagina(), html = fs.readFileSync(path.join(pasta, 'mac/agente.html'), 'utf8'), re = /src="([^"]+)"/g;
  for (let m; (m = re.exec(html));) {
    const f = path.join(pasta, 'mac', m[1]);
    try { vm.runInContext(fs.readFileSync(f, 'utf8'), w, { filename: f }); } catch (e) { erros.push(m[1] + ': ' + e.stack); }
    if (o.depois) o.depois(m[1], w);
  }
  const p = pagina(), vistos = [];
  vm.runInContext(fs.readFileSync(path.join(pasta, 'js/elo.js'), 'utf8'), p);
  const pede = p.Elo.chamar((e) => vistos.push(e), '.mac');
  // faz(acao, dados): o que um botão manda. Devolve { texto, dados, estado }.
  const faz = (acao, d) => pede('faz', Object.assign({ acao }, d), 20000);
  return { S, w, p, es, erros, roubos, vistos, dados, casa, pede, faz, fechar() { try { (fs.rmSync || fs.rmdirSync)(casa, { recursive: true, force: true }); } catch (e) { /* o sistema limpa */ } } };
}
module.exports = { abrir, premiere, mov, dormir, efeito, Q, T, TPS, Prop };
