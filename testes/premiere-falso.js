// O pedaço do Premiere que o host.jsx usa. Serve ao Node e ao navegador.
'use strict';
(function (raiz) {
  const TPS = 254016000000, Q = TPS / 30;
  class Time { constructor() { this._t = 0; } get ticks() { return String(this._t); } set ticks(v) { this._t = Number(v); } get seconds() { return this._t / TPS; } set seconds(v) { this._t = Math.round(v * TPS); } }
  const T = (t) => { const x = new Time(); x.ticks = t; return x; };
  const copia = (v) => (Array.isArray(v) ? v.slice() : v);
  class Prop {
    constructor(nome, v, chaves, px) { this.displayName = nome; this.v = v; this.k = (chaves || []).map(([t, x]) => ({ t: t * Q, v: x, tipo: 5 })); this.anim = !!chaves; this.px = px; this.tipo = {}; }
    isTimeVarying() { return this.anim; }
    setTimeVarying(a) { if (Prop.alcas.junto) { Prop.alcas.fazer(() => { this.anim = a; return () => { this.anim = !a; }; }); return true; } Prop.pilha.i++; this.anim = a; if (a) this.k = [{ t: Prop.agulha, v: copia(this.v), tipo: 0 }]; else this.k = []; return true; }
    getValue() { return copia(this.v); }
    setValue(v) { if (Prop.alcas.junto) { Prop.alcas.fazer(() => { const antes = this.v; this.v = copia(v); return () => { this.v = antes; }; }); return; } Prop.pilha.i++; this.v = copia(v); }
    getKeys() { return this.anim ? this.k.map((k) => T(k.t)) : null; }
    acha(t) { const k = this.k.find((x) => x.t === t._t); if (!k) throw new Error('sem keyframe em ' + t._t); return k; }
    getValueAtKey(t) { const k = this.acha(t); Prop.alcas.passou(k); return copia(k.v); }
    addKey(t) { Prop.pilha.i++; if (!this.k.some((x) => x.t === t._t)) { this.k.push({ t: t._t, v: this.getValueAtTime(t), tipo: 0 }); this.k.sort((a, b) => a.t - b.t); } }
    removeKey(t) { Prop.pilha.i++; const k = this.acha(t); Prop.alcas.fazer(() => { this.k = this.k.filter((x) => x.t !== t._t); return () => this.poe(k); }); }
    poe(n) { this.k = this.k.filter((x) => x.t !== n.t).concat(n).sort((a, b) => a.t - b.t); }
    setValueAtKey(t, v, ve) { if (ve) Prop.telas = (Prop.telas || 0) + 1;
      Prop.pilha.i++;
      const k = this.acha(t), m = Prop.alcas.mudou();
      if (!m) { k.v = copia(v); return; }
      const n = { ...k, t: m.t, tipo: m.tipo, a: m.a, v: m.cru === undefined ? copia(v) : 0, cru: m.cru };
      // Como no Premiere: desfazer "adicionar" apaga o keyframe daquele tempo.
      Prop.alcas.fazer(() => { this.poe(n); return () => { this.k = this.k.filter((x) => x.t !== n.t); }; });
    }
    setInterpolationTypeAtKey(t, i, ve) { if (ve) Prop.telas = (Prop.telas || 0) + 1; if (i > 5) throw new Error('tipo 6 fecha o Premiere'); const k = this.acha(t), novo = Prop.alcas.passou(k); Prop.alcas.fazer(() => { const v = { ...k }; k.tipo = i; if (novo) k.a = novo; return () => Object.assign(k, v); }); }
    getValueAtTime(t) {
      const x = t._t, k = this.k;
      if (!k.length) return copia(this.v);
      if (x <= k[0].t) return copia(k[0].v);
      for (let i = 1; i < k.length; i++) if (x <= k[i].t) { const f = (x - k[i - 1].t) / (k[i].t - k[i - 1].t), a = k[i - 1].v, b = k[i].v; return Array.isArray(a) ? a.map((v, n) => v + (b[n] - v) * f) : a + (b - a) * f; }
      return copia(k[k.length - 1].v);
    }
  }
  // O motor (nativo/src/alcas.rs): um pedido por keyframe, e gravações juntas numa troca de nome.
  Prop.alcas = {
    pedido: null, lido: null, muda: null, volta: [], junto: null, levar: null, levadas: 0, historico: 0, recusar: false,
    passou(k) { const p = this.pedido; this.pedido = null; if (!p || this.recusar) return null; k.a = k.a || [0, 1 / 6, 0, 1 / 6]; this.lido = `{"tempo":"${k.t}","modo":${k.tipo},"extra":0,"alcas":[${k.a}],"cru":"${k.cru || ''}","classe":"x"}`; return p.v; },
    mudou() { const m = this.muda; this.muda = null; if (!m || this.recusar) return null; this.lido = '{}'; return m; },
    desfazer() { this.volta.reverse().forEach((f) => f()); this.volta = []; },
    fazer(f) { if (this.junto) this.junto.push(f); else f(); },
    nome() { if (!this.levar) return false; this.levadas = this.levar.length; this.volta = this.levar.map((f) => f()); this.levar = null; this.historico++; return true; },
    thAlcas(t) {
      const [c, ...n] = t.split(' ');
      if (c === 'ler' || c === 'gravar') { this.lido = null; this.pedido = { v: c === 'gravar' ? n.map(Number) : null }; return '{}'; }
      if (c === 'mudar') { this.lido = null; this.muda = { t: Number(n[0]), tipo: Number(n[1]), a: n.slice(2, 6).map(Number), cru: n[6] }; return '{}'; }
      if (c === 'fim') { this.muda = null; const r = this.lido; this.lido = this.pedido = null; return r || 'null'; }
      if (c === 'juntar') { this.junto = []; this.levadas = 0; return '{}'; }
      if (c === 'levar') { this.levar = this.junto.length ? this.junto : null; const m = this.junto.length; this.junto = null; return String(m); }
      if (c === 'pronto') { this.junto = this.levar = null; return String(this.levadas); }
    },
  };
  Prop.pilha = { i: 0 }; Prop.agulha = 0;
  const lista = (a, n) => Object.assign(a, { [n]: a.length });
  function clipe(id, nome, ini, dur, m, extra, entrada) {
    m = m || {};
    const mov = lista([m.pos || new Prop('Position', [0.5, 0.5]), m.esc || new Prop('Scale', 100), new Prop('Scale Width', 100), new Prop('', true), m.rot || new Prop('Rotation', 0), new Prop('Anchor Point', [0.5, 0.5])], 'numItems');
    const e = entrada || 0;
    return { nodeId: id, get name() { return nome; }, set name(v) { if (!Prop.alcas.nome()) nome = v; }, duration: T(dur * Q), start: T(ini * Q), end: T((ini + dur) * Q), inPoint: T(e * Q), components: lista([{ displayName: 'Opacity', matchName: 'AE.ADBE Opacity', properties: lista([new Prop('Opacity', 100)], 'numItems') }, { displayName: 'Motion', matchName: 'AE.ADBE Motion', properties: mov }].concat(extra || []), 'numItems') };
  }
  function premiere(clipes) {
    const s = { sequenceID: 'seq-1', name: 'Teste', timebase: String(Q), frameSizeHorizontal: 1920, frameSizeVertical: 1080, sel: [], getSelection() { return this.sel; }, getPlayerPosition: () => T(Prop.agulha), setPlayerPosition(t) { Prop.agulha = Number(t); },
      videoTracks: lista([{ clips: lista(clipes, 'numItems') }], 'numTracks'), audioTracks: lista([], 'numTracks'),
      clone() { sequences.push({ sequenceID: 'seq-' + (sequences.length + 1), name: this.name + ' Copy' }); sequences.numSequences++; return true; } };
    const sequences = lista([s], 'numSequences');
    const app = { enableQE() {}, abertas: [], project: { activeSequence: s, sequences, openSequence(id) { app.abertas.push(id); } } };
    return { app, seq: s, qe: { project: { undoStackIndex() { return Prop.pilha.i; }, undo() { Prop.pilha.i--; } } } };
  }
  const api = { Time, Prop, clipe, premiere, TPS, Q, T };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Falso = api;
})(typeof window !== 'undefined' ? window : globalThis);
