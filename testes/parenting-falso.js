// Um Premiere de mentira para o Parenting: DOM do ExtendScript, API UXP, dados na
// sequência e um histórico só para os dois. Roda o host.jsx e o main.js de verdade.
// Baseado em testes/sim-pai.js da Sinuosa, de Felix (FelyxArk), Apache 2.0.
'use strict';
(function (raiz) {
  const TPS = 254016000000, Q = TPS / 30, MOV = 'AE.ADBE Motion', OPA = 'AE.ADBE Opacity', EFE = 'AE.ADBE Geometry2';
  const NOVO = { [MOV]: () => [[0.5, 0.5], 100, 100, true, 0, [0.5, 0.5]], [OPA]: () => [100], [EFE]: () => [[0.5, 0.5], [0.5, 0.5], true, 100, 100, 0, 0, 0] };
  const copia = (x) => JSON.parse(JSON.stringify(x));
  function criar({ host, motor }) {
    let uid = 1;
    const S = { Q, TPS, agulha: 0, sel: [], i: 0, passos: [], refeitos: [], leituras: 0, falha: '', disco: {}, st: { seq: 'SEQ-1', dados: null, trilhas: [[], [], [], []] } };
    const comp = (m) => ({ u: uid++, m, p: NOVO[m]().map((v) => ({ v, k: null })) });
    const todos = () => S.st.trilhas.flat(), porU = (u) => todos().flatMap((c) => c.co).find((c) => c.u === u);
    const clip = S.clip = (id) => todos().find((c) => c.id === id);
    // Uma mudança no histórico. O índice conta ações, e não passos.
    S.muda = (f, n) => { S.passos.push([copia(S.st), S.i]); S.refeitos = []; f(); S.i += n || 1; };
    S.volta = () => { const h = S.passos.pop(); if (h) { S.refeitos.push([S.st, S.i]); [S.st, S.i] = h; } };
    S.refaz = () => { const h = S.refeitos.pop(); if (h) { S.passos.push([S.st, S.i]); [S.st, S.i] = h; } };
    S.novo = (id, v, de, ate, x) => { x = x || {}; const c = Object.assign({ id, nome: id, v, ini: String(de * Q), fim: String(ate * Q), inp: String((x.entrada || 0) * Q), info: '1920 x 1080 (1,0)', ajuste: false, vel: 1, co: [comp(OPA), comp(MOV)] }, x); S.st.trilhas[v].push(c); return c; };
    S.mov = (id) => clip(id).co.find((c) => c.m === MOV).p;
    S.efeitos = (id) => clip(id).co.filter((c) => c.m === EFE);
    // k: [[quadro da sequência, valor]…]
    S.anima = (id, i, k) => { const c = clip(id); S.mov(id)[i].k = k && k.map(([q, v, a]) => [String(BigInt(q * Q) - BigInt(c.ini) + BigInt(c.inp)), v].concat(a ? [a] : [])); };
    S.val = (p, t) => {
      const k = p.k;
      t = Number(t);
      if (!k || !k.length) return p.v;
      if (t <= Number(k[0][0])) return k[0][1];
      const j = k.findIndex((x) => Number(x[0]) > t);
      if (j < 0) return k[k.length - 1][1];
      const a = k[j - 1], b = k[j], u = (t - a[0]) / (b[0] - a[0]);
      let s = p.suave ? u * u * (3 - 2 * u) : u;
      // Alças de verdade: [tipo, entrada: velocidade, influência, saída: idem].
      if (a[2] || b[2]) {
        const A = a[2] || [0], B = b[2] || [0], T = (b[0] - a[0]) / TPS, D = Array.isArray(a[1]) ? Math.hypot(b[1][0] - a[1][0], b[1][1] - a[1][1]) : b[1] - a[1];
        const [x1, y1] = A[0] === 5 ? [A[4], A[3] * A[4] * T / D] : [1 / 3, 1 / 3], [x2, y2] = B[0] === 5 ? [1 - B[2], 1 - B[1] * B[2] * T / D] : [2 / 3, 2 / 3];
        const c = (p1, p2, w) => 3 * (1 - w) * (1 - w) * w * p1 + 3 * (1 - w) * w * w * p2 + w * w * w;
        let lo = 0, hi = 1; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (c(x1, x2, m) < u) lo = m; else hi = m; }
        s = A[0] === 4 ? 0 : D ? c(y1, y2, lo) : 0;
        if (S.torto && Array.isArray(a[1])) s += S.torto * u * (1 - u);
      }
      const l = (x, y) => x + (y - x) * s;
      return Array.isArray(a[1]) ? [l(a[1][0], b[1][0]), l(a[1][1], b[1][1])] : l(a[1], b[1]);
    };
    const T = (s) => ({ ticks: String(s), seconds: Number(s) / TPS });
    const lista = (l) => Object.assign([...l], { numItems: l.length, numTracks: l.length });

    // ---- ExtendScript. O Array de lá é outro: devolve cópias.
    const prop = (f) => ({ isTimeVarying: () => !!f().k, getKeys: () => f().k.map((k) => T(k[0])), getValue: () => copia(f().v), getValueAtKey: (t) => { const x = f().k.find((q) => q[0] === t.ticks); if (S.lendo) { const h = x[2] || [0, 0, 1 / 6, 0, 1 / 6]; S.lido = '{"modo":' + h[0] + ',"alcas":[' + h.slice(1) + '],"cru":""}'; S.lendo = false; } return copia(x[1]); }, getValueAtTime: (t) => { S.leituras++; return copia(S.val(f(), t.ticks)); } });
    const dom = (c) => ({ nodeId: c.id, get name() { return c.nome; }, start: T(c.ini), end: T(c.fim), inPoint: T(c.inp), getSpeed: () => c.vel, setSelected: (b) => { S.sel = S.sel.filter((x) => x !== c.id).concat(b ? [c.id] : []); }, isSpeedReversed: () => 0, isMGT: () => !!c.mgt, isAdjustmentLayer: () => !!c.camada,
      projectItem: c.info ? { nodeId: 'item' + c.id + c.info, getProjectMetadata: () => '<x:Column.Intrinsic.VideoInfo>' + c.info + '</x:Column.Intrinsic.VideoInfo>' } : null,
      get components() { return lista(c.co.map((q) => ({ matchName: q.m, displayName: q.m === EFE ? 'Transform' : q.m, properties: lista(q.p.map((_, i) => prop(() => porU(q.u).p[i]))) }))); } });
    const seq = { get sequenceID() { return S.st.seq; }, timebase: String(Q), frameSizeHorizontal: 1920, frameSizeVertical: 1080, getSettings: () => ({ videoPixelAspectRatio: S.pixel || '1:1' }), getSelection: () => S.sel.map(clip).filter(Boolean).map(dom), getPlayerPosition: () => T(S.agulha), setPlayerPosition: (t) => { S.agulha = Number(t); }, get videoTracks() { S.lidas = (S.lidas || 0) + 1; return lista(S.st.trilhas.map((t) => ({ clips: lista(t.map(dom)) }))); } };
    const app = { enableQE() {}, project: { get activeSequence() { return S.fechado ? null : seq; } } };
    // O desfazer do QE só acontece depois que o script termina.
    const qe = { project: { undoStackIndex: () => (S.travado == null ? S.i : S.travado), undo: () => { setTimeout(S.volta, 3); }, getActiveSequence: () => ({ getVideoTrackAt: (v) => { const l = S.st.trilhas[v]; return { numItems: l.length, getItemAt: (i) => ({ type: 'Clip', start: { ticks: l[i].ini }, scaleToFrameSize: l[i].ajuste }) }; } }) } };
    class Time { constructor() { this.t = 0; } get ticks() { return String(this.t); } set ticks(v) { this.t = Number(v); } get seconds() { return this.t / TPS; } }
    const $es = {};
    // O motor das alças. S.motor: 'mudo' não completa a gravação.
    S.motor = ''; let arma = null, feitas = 0;
    const Ext = function () { return { thAlcas(t) {
      if (t === 'ler') { S.lendo = true; S.lido = 'null'; return '{}'; }
      if (t === 'fim') { S.lendo = false; const r = S.lido || 'null'; S.lido = 'null'; return r; }
      if (t.startsWith('arma ') && S.motor === 'antigo') return '{"erro":"pedido desconhecido"}';
      if (t.startsWith('arma ')) { feitas = 0; arma = []; const p = t.slice(5).split(' '); while (p.length) { const x = p.shift(); if (x[0] === '-') for (let i = -x; i > 0; i--) arma.push(null); else arma.push([x, p.splice(0, 5).map(Number)]); } return '{}'; }
      if (t === 'desarma') { arma = null; return '{"n":' + feitas + ',"viu":"x"}'; }
      return '{}';
    } }; };
    S.completa = (ks) => { if (!arma || S.motor === 'mudo' || !ks.length || ks.length !== arma.length || arma.some((a, i) => a && a[0] !== ks[i][0])) return; arma.forEach((a, i) => { if (a) { ks[i][2] = a[1]; feitas++; } }); };
    new Function('$', 'app', 'qe', 'Time', 'File', 'ExternalObject', host)($es, app, qe, Time, class { constructor() { this.exists = true; } }, Ext);
    if (criar.curvas) $es.thresholdMods.motor({ dll: 'x.dll' });
    S.host = (nome, d) => new Promise((ok, ruim) => setTimeout(() => { if (S.antesDe) S.antesDe(nome); (S.pedidos = S.pedidos || []).push(nome); const r = JSON.parse($es.thresholdMods[nome](copia(d || {}))); if (r.ok) ok(r); else ruim(new Error(r.erro)); }, 0));

    // ---- UXP. As ações só valem no fim da transação; números viram float.
    const f32 = (v) => (Array.isArray(v) ? v.map(Math.fround) : typeof v === 'number' ? Math.fround(v) : v), cru = (v) => (v && v.x !== undefined ? [v.x, v.y] : v);
    const param = (u, i) => {
      const p = () => { const c = porU(u); if (!c) throw new Error('Invalid parameter.'); return c.p[i]; };
      return { isTimeVarying: () => !!p().k, getKeyframeListAsTickTimes: () => { const l = (p().k || []).map((k) => T(k[0])); return S.baralha ? l.reverse() : l; }, createKeyframe: (v) => ({ v: cru(v) }),
        createSetTimeVaryingAction: (b) => () => { p().k = b ? p().k || [] : null; }, createSetValueAction: (k) => () => { if (S.falha !== 'valor') p().v = f32(k.v); },
        createAddKeyframeAction: (k) => { const q = [k.position.ticks, f32(k.v)]; return Object.assign(() => { if (S.falha === 'keyframe') return; p().k.push([...q]); p().k.sort((a, b) => a[0] - b[0]); }, { q }); },
        createRemoveKeyframeAction: (t) => () => { p().k = p().k.filter((k) => k[0] !== t.ticks); }, createRemoveKeyframeRangeAction: (a, b) => { if (Number(a.ticks) >= Number(b.ticks)) throw new Error('start time should be less than stoptime'); return () => { p().k = p().k.filter((k) => Number(k[0]) < Number(a.ticks) || Number(k[0]) > Number(b.ticks)); }; } };
    };
    const item = (id) => ({ getStartTime: async () => T(clip(id).ini), getInPoint: async () => T(clip(id).inp), getComponentChain: async () => ({ getComponentCount: () => clip(id).co.length, getComponentAtIndex: (i) => { const u = clip(id).co[i].u; return { u, getMatchName: async () => porU(u).m, getParam: (n) => param(u, n) }; },
      createAppendComponentAction: (x) => () => { clip(id).co.push(comp(x.solto)); }, createRemoveComponentAction: (x) => () => { clip(id).co = clip(id).co.filter((q) => q.u !== x.u); } }) });
    const dados = { getValue: (k) => { if (S.st.dados === null) throw new Error('Unknown property: ' + k); return S.st.dados; }, createSetValueAction: (k, v) => () => { S.st.dados = S.falha === 'dados' ? v.slice(0, 50) : v; }, createClearValueAction: () => () => { S.st.dados = null; } };
    const projeto = { getActiveSequence: async () => ({ guid: { toString: () => S.st.seq }, getVideoTrack: async (v) => ({ getTrackItems: async () => S.st.trilhas[v].map((c) => item(c.id)) }) }), lockedAccess: (f) => f(),
      executeTransaction: (f) => { const a = []; f({ addAction: (x) => a.push(x) }); if (S.falha === 'recusa' || (S.falha === 'segunda' && S.efeitoEntrou)) return false; S.completa(a.filter((x) => x.q).map((x) => x.q)); S.muda(() => a.forEach((x) => x()), 1 + a.length % 3); S.efeitoEntrou = true; return true; } };
    const ppro = { Project: { getActiveProject: async () => projeto }, Constants: { TrackItemType: { CLIP: 1 }, PropertyType: { PERSISTENT: 1 } }, TickTime: { createWithTicks: T }, PointF: function (x, y) { this.x = x; this.y = y; }, VideoFilterFactory: { createComponent: async (m) => ({ solto: m }) }, Properties: { getProperties: async () => dados } };
    const CASA = 'C:\\Users\\João da Silva', D = 'file:/C:/Users/João da Silva/AppData/Roaming/ThresholdMods/parenting/';
    const fsp = { readFile: async (f) => { if (!(f in S.disco)) throw new Error('não existe'); return S.disco[f]; }, writeFile: async (f, t) => { S.disco[f] = t; } };
    new Function('require', motor)((n) => ({ premierepro: ppro, os: { homedir: () => CASA }, fs: fsp }[n]));
    S.ppro = ppro;
    let n = 0;
    S.pede = async (cmd, d, prazo) => {
      if (S.antesDe) S.antesDe(cmd);
      const id = 'n' + ++n, ate = Date.now() + (prazo || 5000);
      S.disco[D + 'pedido.json'] = JSON.stringify({ id, cmd, dados: d, ate });
      while (Date.now() < ate) { const r = JSON.parse(S.disco[D + 'resposta.json'] || '{}'); if (r.id === id) { if (r.r.erro) throw Object.assign(new Error(r.r.erro), { gravou: !!r.r.gravou }); return r.r; } await new Promise((f) => setTimeout(f, 1)); }
      throw new Error('sem resposta');
    };
    return S;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = criar;
  raiz.ParentingFalso = criar;
})(typeof window !== 'undefined' ? window : globalThis);
