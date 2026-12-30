// As tres ferramentas do painel Ferramentas. ES3 e so ASCII. Conta nenhuma aqui: quem decide e js/ferramentas-contas.js.
// Mudar propriedade ou desligar clipe por script nao entra no Ctrl+Z (medido no 27.0.1): cada funcao devolve como era.
$.thresholdFerramentas = (function () {
  var MOV = "AE.ADBE Motion", FIXOS = { "AE.ADBE Motion": 1, "AE.ADBE Opacity": 1, "AE.ADBE Time Remapping": 1 };
  function txt(v) { return '"' + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + '"'; }
  function json(v) {
    var i, p = [];
    if (v === null || v === undefined) return "null";
    if (typeof v === "number") return isFinite(v) ? String(v) : "null";
    if (typeof v === "boolean") return String(v);
    if (typeof v === "string") return txt(v);
    if (v instanceof Array) { for (i = 0; i < v.length; i++) p.push(json(v[i])); return "[" + p.join(",") + "]"; }
    for (i in v) if (v.hasOwnProperty(i)) p.push(txt(i) + ":" + json(v[i]));
    return "{" + p.join(",") + "}";
  }
  function publica(f) {
    return function (q) {
      try { var r = f(q || {}) || {}; r.ok = true; return json(r); }
      catch (e) { return json({ ok: false, erro: String(e.message || e) }); }
    };
  }
  function num(v) { return Number(v); }
  function tempo(t) { var x = new Time(); x.ticks = String(Math.round(num(t))); return x; }
  function seq(id) {
    var s = app.project && app.project.activeSequence;
    if (!s) throw new Error("Abra uma sequ\u00eancia");
    if (id && String(s.sequenceID) !== id) throw new Error("A sequ\u00eancia mudou. Tente de novo");
    return s;
  }
  function achar(s, id) {
    var t, i, cl;
    for (t = 0; t < s.videoTracks.numTracks; t++) for (cl = s.videoTracks[t].clips, i = 0; i < cl.numItems; i++) if (String(cl[i].nodeId) === id) return { c: cl[i], v: t };
    throw new Error("O clipe sumiu");
  }
  function movimento(c) {
    for (var i = 0; i < c.components.numItems; i++) if (String(c.components[i].matchName) === MOV) return c.components[i].properties;
    throw new Error("\"" + c.name + "\" n\u00e3o tem Movimento");
  }
  function animado(p) { try { return !!p.isTimeVarying(); } catch (e) { return false; } }
  function par(v) { return v instanceof Array ? [num(v[0]), num(v[1])] : num(v); }
  // O instante da agulha no relogio do clipe, preso dentro dele.
  function agora(s, c) {
    var t = num(s.getPlayerPosition().ticks), a = num(c.start.ticks), b = num(c.end.ticks) - num(s.timebase);
    return tempo(Math.max(a, Math.min(b, t)) - a + num(c.inPoint.ticks));
  }
  function em(p, t) { return par(animado(p) ? p.getValueAtTime(t) : p.getValue()); }

  // ------------------------------------------------------------ ancora
  function ancLer(q) {
    var s = seq(q.seq), c = achar(s, q.id).c, p = movimento(c), t = agora(s, c), mexe = animado(p[0]) || animado(p[1]) || animado(p[2]) || animado(p[4]);
    if (animado(p[5])) throw new Error("\"" + c.name + "\" tem a \u00e2ncora animada");
    if (mexe && (num(c.getSpeed()) !== 1 || c.isSpeedReversed())) throw new Error("\"" + c.name + "\" tem anima\u00e7\u00e3o e velocidade alterada");
    return { W: num(s.frameSizeHorizontal), H: num(s.frameSizeVertical), ex: em(p[p[3].getValue() ? 1 : 2], t) / 100, ey: em(p[1], t) / 100, r: em(p[4], t), anc: par(p[5].getValue()),
      gira: animado(p[1]) || animado(p[2]) || animado(p[4]) };
  }
  function posicoes(p) {
    if (!animado(p)) return { v: par(p.getValue()) };
    var ks = p.getKeys(), r = { k: [], m: [] }, i, a, b;
    for (i = 0; i < ks.length; i++) {
      r.k.push([String(ks[i].ticks), par(p.getValueAtKey(ks[i]))]);
      if (i + 1 < ks.length) { a = num(ks[i].ticks); b = num(ks[i + 1].ticks); r.m.push(par(p.getValueAtTime(tempo(a + (b - a) * 0.27))), par(p.getValueAtTime(tempo(a + (b - a) * 0.64)))); }
    }
    return r;
  }
  function gravar(p, era) {
    var i;
    if (era.v) { p.setValue(era.v, true); return; }
    for (i = 0; i < era.k.length; i++) p.setValueAtKey(tempo(era.k[i][0]), era.k[i][1], i === era.k.length - 1);
  }
  function somada(era, d) {
    function s(v) { return [v[0] + d[0], v[1] + d[1]]; }
    if (era.v) return { v: s(era.v) };
    var r = { k: [], m: [] }, i;
    for (i = 0; i < era.k.length; i++) r.k.push([era.k[i][0], s(era.k[i][1])]);
    for (i = 0; i < era.m.length; i++) r.m.push(s(era.m[i]));
    return r;
  }
  function longe(a, b) { return !(Math.abs(a[0] - b[0]) <= 1e-4 && Math.abs(a[1] - b[1]) <= 1e-4); }
  function difere(x, y) {
    var i;
    if (x.v || y.v) return !x.v || !y.v || longe(x.v, y.v);
    if (x.k.length !== y.k.length) return true;
    for (i = 0; i < x.k.length; i++) if (x.k[i][0] !== y.k[i][0] || longe(x.k[i][1], y.k[i][1])) return true;
    for (i = 0; i < x.m.length; i++) if (longe(x.m[i], y.m[i])) return true;
    return false;
  }
  // anc: ancora nova; d: quanto somar na Posicao. Se o Premiere mudar a curva no caminho, volta tudo.
  function ancPor(q) {
    var c = achar(seq(q.seq), q.id).c, p = movimento(c), era = posicoes(p[0]), anc = par(p[5].getValue()), quer = somada(era, q.d), erro = null;
    try { p[5].setValue(q.anc, false); gravar(p[0], quer); if (longe(par(p[5].getValue()), q.anc) || difere(posicoes(p[0]), quer)) erro = new Error("O Premiere mudou a anima\u00e7\u00e3o de \"" + c.name + "\". Deixei como estava"); } catch (e) { erro = e; }
    if (erro) { p[5].setValue(anc, false); gravar(p[0], era); throw erro; }
    return { volta: { id: q.id, anc: anc, pos: era, ficouAnc: q.anc, ficou: quer } };
  }
  function ancVolta(q) {
    var c = achar(seq(q.seq), q.v.id).c, p = movimento(c);
    if (animado(p[5]) || longe(par(p[5].getValue()), q.v.ficouAnc) || difere(posicoes(p[0]), q.v.ficou)) throw new Error("\"" + c.name + "\" foi mudado depois. N\u00e3o mexi");
    p[5].setValue(q.v.anc, false); gravar(p[0], q.v.pos);
  }

  // ------------------------------------------------------------ null
  function projeto() { return { caminho: String(app.project.path || "") }; }
  function itemDe(no, arquivo, nivel) {
    var i, x, r, igual = function (a) { return String(a).replace(/^\\\\\?\\/, "").replace(/\\/g, "/").toLowerCase(); };
    for (i = 0; no && no.children && i < no.children.numItems; i++) {
      x = no.children[i];
      if (num(x.type) === 2) { if (nivel < 20 && (r = itemDe(x, arquivo, nivel + 1))) return r; continue; }
      try { if (igual(x.getMediaPath()) === igual(arquivo)) return x; } catch (e) {}
    }
    return null;
  }
  // Faixa acima de todos os escolhidos e vazia dali em diante: a imagem entra com a duracao padrao
  // do Premiere, que cobriria o que viesse depois dela.
  function faixaLivre(s, acima, ini) {
    var t, i, cl, livre;
    for (t = acima + 1; t < s.videoTracks.numTracks; t++) {
      try { if (s.videoTracks[t].isLocked()) continue; } catch (e) {}
      for (livre = true, cl = s.videoTracks[t].clips, i = 0; livre && i < cl.numItems; i++) if (num(cl[i].end.ticks) > ini) livre = false;
      if (livre) return t;
    }
    app.enableQE();
    t = s.videoTracks.numTracks;
    qe.project.getActiveSequence().addTracks(1, t, 0);
    if (s.videoTracks.numTracks !== t + 1) throw new Error("O Premiere n\u00e3o criou a faixa para o null");
    return t;
  }
  function nullPor(q) {
    var s = seq(q.seq), i, g, ini = Infinity, fim = -Infinity, topo = 0, x = 0, y = 0, p, item, t, cl, c = null;
    for (i = 0; i < q.ids.length; i++) {
      g = achar(s, q.ids[i]); p = em(movimento(g.c)[0], agora(s, g.c));
      ini = Math.min(ini, num(g.c.start.ticks)); fim = Math.max(fim, num(g.c.end.ticks)); topo = Math.max(topo, g.v); x += p[0] / q.ids.length; y += p[1] / q.ids.length;
    }
    item = itemDe(app.project.rootItem, q.arquivo, 0);
    if (!item) { app.project.importFiles([q.arquivo], true, app.project.rootItem, false); item = itemDe(app.project.rootItem, q.arquivo, 0); }
    if (!item) throw new Error("O Premiere n\u00e3o importou a imagem do null");
    t = faixaLivre(s, topo, ini);
    s.videoTracks[t].overwriteClip(item, String(ini));
    for (cl = s.videoTracks[t].clips, i = 0; i < cl.numItems; i++) if (Math.abs(num(cl[i].start.ticks) - ini) < num(s.timebase) / 2) c = cl[i];
    if (!c) throw new Error("O Premiere n\u00e3o p\u00f4s o null na timeline");
    try {
      c.end = tempo(fim);
      if (Math.abs(num(c.end.ticks) - fim) > num(s.timebase) / 2) throw new Error("O Premiere n\u00e3o deixou o null do tamanho dos clipes");
      c.name = "Null"; movimento(c)[0].setValue([x, y], true);
    } catch (e) { c.remove(false, false); throw e; }
    return { id: String(c.nodeId), v: t };
  }
  function nullTira(q) { achar(seq(q.seq), q.id).c.remove(false, false); }
  function selecionar(q) {
    var s = seq(q.seq), l = s.getSelection(), i;
    for (i = 0; l && i < l.length; i++) l[i].setSelected(false, false);
    achar(s, q.id).c.setSelected(true, true);
  }

  // ------------------------------------------------------------ camadas de ajuste
  function camadas(q) {
    var s = seq(q.seq), r = [], t, i, j, cl, c, n, sel = false;
    for (t = 0; t < s.videoTracks.numTracks; t++) for (cl = s.videoTracks[t].clips, i = 0; i < cl.numItems; i++) {
      c = cl[i]; sel = false;
      try { if (!c.isAdjustmentLayer()) continue; } catch (e) { continue; }
      for (n = 0, j = 0; j < c.components.numItems; j++) if (!FIXOS[String(c.components[j].matchName)]) n++;
      try { sel = !!c.isSelected(); } catch (e2) {}
      r.push({ id: String(c.nodeId), nome: String(c.name), v: t, ini: String(c.start.ticks), inp: String(c.inPoint.ticks), n: n, fora: !!c.disabled, sel: sel });
    }
    return { seq: String(s.sequenceID), projeto: String(app.project.path || ""), l: r };
  }
  function desligar(q) {
    var s = seq(q.seq), i, c, n = 0;
    for (i = 0; i < q.ids.length; i++) { c = achar(s, q.ids[i]).c; if (!!c.disabled !== !!q.fora) c.disabled = !!q.fora; if (!!c.disabled === !!q.fora) n++; }
    return { n: n };
  }
  return { ancLer: publica(ancLer), ancPor: publica(ancPor), ancVolta: publica(ancVolta), projeto: publica(projeto), nullPor: publica(nullPor), nullTira: publica(nullTira), selecionar: publica(selecionar), camadas: publica(camadas), desligar: publica(desligar) };
})();
