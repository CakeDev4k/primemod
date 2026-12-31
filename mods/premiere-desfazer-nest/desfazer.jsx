// Desfazer nest. ES3 e so ASCII. Fica fora do host.jsx: o agente carrega na hora de usar.
//
// Quem leva os clipes e o Copiar e Colar do Premiere, para nada se perder. Antes disso, tudo o que era do nest
// (Movimento, opacidade, mesclagem, efeitos, volume) passa para eles numa copia da sequencia, ja cortada no
// tamanho do clipe. O nest da pessoa e a timeline dela so mudam no fim, com a copia pronta e conferida.
//
//   comecar -> [pai -> copiar, colar -> paiChegou -> herdar (parenting.js) -> semPai] -> tudo -> copiar -> voltar -> colar -> chegou
//
// Nest com um arquivo so, inteiro e sem mudanca: basta trocar a origem do clipe, e nada mais e tocado (direto).
$.thresholdDesfazer = (function () {
  var MOV = "AE.ADBE Motion", OPA = "AE.ADBE Opacity", CAPSULA = "AE.ADBE Capsule", TRANS = "AE.ADBE Geometry2", TPS = 254016000000, ZERO = 0.17782793939114;
  var PARADO = [[0.5, 0.5], 100, 100, true, 0, [0.5, 0.5], 0, 0, 0, 0, 0], A = null;
  function num(v) { return Number(v); }
  function tempo(t) { var x = new Time(); x.ticks = String(Math.round(t)); return x; }
  function chave(it) { return "_" + String(it.nodeId); }
  function sequencia() { var s = app.project && app.project.activeSequence; if (!s) throw new Error("Abra uma sequ\u00eancia"); return s; }
  function deItem(it) { var q = app.project.sequences, i; for (i = 0; i < q.numSequences; i++) if (chave(q[i].projectItem) === chave(it)) return q[i]; return null; }
  function porId(id) { var q = app.project.sequences, i; for (i = 0; i < q.numSequences; i++) if (String(q[i].sequenceID) === id) return q[i]; return null; }
  function ids() { var r = {}, q = app.project.sequences, i; for (i = 0; i < q.numSequences; i++) r[String(q[i].sequenceID)] = 1; return r; }
  function eNest(c) { var it = c && c.projectItem; try { return !!(it && it.isSequence()); } catch (e) { return false; } }
  function eVideo(c) { return String(c.mediaType) === "Video"; }
  function historico() { app.enableQE(); return num(qe.project.undoStackIndex()); }
  // Todos os clipes de uma sequencia: { v: faixa, video, c }.
  function clipes(s) {
    var r = [], q, t, i, n, l, tipos = [s.videoTracks, s.audioTracks];
    for (q = 0; q < 2; q++) for (t = 0, n = tipos[q].numTracks; t < n; t++) for (l = tipos[q][t].clips, i = 0; i < l.numItems; i++) r.push({ v: t, video: q === 0, c: l[i] });
    return r;
  }
  function achar(s, id) { var l = clipes(s), i; for (i = 0; i < l.length; i++) if (String(l[i].c.nodeId) === id) return l[i]; return null; }
  function comp(c, m) { var i; for (i = 0; i < c.components.numItems; i++) if (String(c.components[i].matchName) === m) return c.components[i]; return null; }
  // Ate o 2023 o volume de um clipe se diz animado mesmo sem keyframe nenhum, e a lista deles vem undefined.
  var ANTIGO = parseInt(app.version, 10) < 24;
  function animado(p) { var k; try { return !!p.isTimeVarying() && (!ANTIGO || (!!(k = p.getKeys()) && k.length > 0)); } catch (e) { return false; } }
  // O mesmo clipe na outra API, que e a que poe e tira efeitos. So vale com a sequencia aberta.
  function naQE(a) {
    var x = qe.project.getActiveSequence(), i, k; x = a.video ? x.getVideoTrackAt(a.v) : x.getAudioTrackAt(a.v);
    for (i = 0; i < x.numItems; i++) { k = x.getItemAt(i); if (String(k.type) === "Clip" && Math.abs(num(k.start.ticks) - num(a.c.start.ticks)) < 1000) return k; }
    throw new Error("O Premiere n\u00e3o achou o clipe");
  }
  function perto(a, b) { var i; a = [].concat(a); b = [].concat(b); if (a.length !== b.length) return false; for (i = 0; i < a.length; i++) if (typeof a[i] === "number" && typeof b[i] === "number" ? Math.abs(a[i] - b[i]) > 1e-4 * Math.max(1, Math.abs(a[i])) : String(a[i]) !== String(b[i])) return false; return true; }
  function neutro(m) { var i, p = m.properties; for (i = 0; i < PARADO.length && i < p.numItems; i++) if (i !== 3 && (animado(p[i]) || !perto(p[i].getValue(), PARADO[i]))) return false; return true; }
  function mudaMovimento(m) { var i, p = m.properties; for (i = 0; i < 6; i++) if (animado(p[i])) return true; return false; }

  // ---- alcas: o motor dos mods le e grava a curva inteira. Sem ele, o keyframe fica com o tipo que o Premiere der.
  function curvas() { var k = $.thresholdMods && $.thresholdMods.curvas; return k && k.pronta() ? k : null; }
  // Os keyframes de um ajuste para outro, ou para ele mesmo. passo: quanto o relogio anda; f: o que fazer com cada
  // valor; g: quanto a velocidade muda (num ponto, ela e medida trecho a trecho). Tudo e lido antes de gravar.
  // Se a curva sair diferente, vai um keyframe por quadro.
  function anda(a, b) { return Math.sqrt((num(a[0]) - num(b[0])) * (num(a[0]) - num(b[0])) + (num(a[1]) - num(b[1])) * (num(a[1]) - num(b[1]))); }
  function chaves(de, para, passo, f, g) {
    var ks = de.getKeys(), k = curvas(), i, t, n, q, l = [], a, provas = [], quadros = [], certo = true;
    for (i = 0; i < ks.length; i++) { t = num(ks[i].ticks) + passo; a = de.getValueAtKey(ks[i]); l.push({ t: t, c: a, v: f(a), q: k ? k.ler(de, ks[i]) : null }); }
    // Antes do comeco do arquivo o Premiere nao guarda keyframe: os de fora viram um so, no comeco, com o valor daquela hora.
    n = 0; while (n < l.length && l[n].t < 0) n++;
    if (n) { q = f(de.getValueAtTime(tempo(-passo))); l = l.slice(n); if (!l.length || l[0].t > 0) l.unshift({ t: 0, v: q, q: null }); }
    for (i = 0; i + 1 < l.length; i++) for (n = 1; n < 6; n++) { t = l[i].t + (l[i + 1].t - l[i].t) * n / 6; provas.push([t, f(de.getValueAtTime(tempo(t - passo)))]); }
    q = (l[l.length - 1].t - l[0].t) / A.quadro;
    for (i = 0; i <= q; i++) { t = l[0].t + i * A.quadro; quadros.push([t, f(de.getValueAtTime(tempo(t - passo)))]); }
    function ritmo(i, j) { var x; if (!(l[i].v instanceof Array)) return g; if (!l[j] || !l[j].c || !l[i].c) return 1; x = anda(l[i].c, l[j].c); return x > 1e-9 ? anda(l[i].v, l[j].v) / x : 1; }
    if (animado(para)) para.setTimeVarying(false);
    para.setTimeVarying(true);
    for (i = 0; i < l.length; i++) { t = tempo(l[i].t); para.addKey(t); para.setValueAtKey(t, l[i].v, false); }
    if (k) for (i = 0; i < l.length; i++) if (l[i].q) {
      a = l[i].q.a; q = l[i].q.modo;
      k.gravar(para, tempo(l[i].t), q === 0 || q === 4 ? q : 5, [num(a[0]) * ritmo(i, i - 1), num(a[1]), num(a[2]) * ritmo(i, i + 1), num(a[3])], false);
    }
    for (i = 0; i < provas.length; i++) if (!parecido(provas[i][1], para.getValueAtTime(tempo(provas[i][0])))) certo = false;
    if (certo) return true;
    if (quadros.length > 5400) return false;
    para.setTimeVarying(false); para.setTimeVarying(true);
    for (i = 0; i < quadros.length; i++) if (!i || i === quadros.length - 1 || !perto(quadros[i][1], quadros[i - 1][1]) || !perto(quadros[i][1], quadros[i + 1][1])) { t = tempo(quadros[i][0]); para.addKey(t); para.setValueAtKey(t, quadros[i][1], false); }
    for (i = 0; i < quadros.length; i += 3) if (!parecido(quadros[i][1], para.getValueAtTime(tempo(quadros[i][0])))) return false;
    return true;
  }
  // Num ponto, 0,0003 e meio pixel da tela.
  function parecido(a, b) { var i, tol = a instanceof Array ? 3e-4 : 3e-3; a = [].concat(a); b = [].concat(b); for (i = 0; i < a.length; i++) if (typeof a[i] === "number" ? Math.abs(a[i] - b[i]) > tol * Math.max(1, Math.abs(a[i])) : String(a[i]) !== String(b[i])) return false; return true; }

  // Multiplica um ajuste do clipe pelo do nest: opacidade (cheio = 100) e volume (cheio = 0 dB, com teto).
  function multiplicar(pai, filho, passo, cheio, teto, ini, fim, quadro) {
    var pv, t, l = [], i, certo = true;
    function vezes(n) { return function (v) { v = num(v) * n; return teto ? Math.min(teto, v) : v; }; }
    if (!animado(pai)) {
      pv = num(pai.getValue()) / cheio;
      if (Math.abs(pv - 1) < 1e-6) return;
      if (animado(filho)) certo = chaves(filho, filho, 0, vezes(pv), pv); else filho.setValue(vezes(pv)(filho.getValue()), false);
    } else if (!animado(filho)) { pv = num(filho.getValue()) / cheio; certo = chaves(pai, filho, passo, vezes(pv), pv); }
    else {
      // Os dois animados: o produto de duas curvas nao e uma curva, entao vai um keyframe por quadro onde ele muda.
      for (t = ini; t < fim; t += quadro) l.push([t, vezes(num(pai.getValueAtTime(tempo(t - passo))) / cheio)(filho.getValueAtTime(tempo(t)))]);
      filho.setTimeVarying(false); filho.setTimeVarying(true);
      for (i = 0; i < l.length; i++) if (!i || i === l.length - 1 || Math.abs(l[i][1] - l[i - 1][1]) > 1e-4 || Math.abs(l[i][1] - l[i + 1][1]) > 1e-4) { t = tempo(l[i][0]); filho.addKey(t); filho.setValueAtKey(t, l[i][1], false); }
    }
    if (!certo) throw new Error("O Premiere desenhou outra curva ao passar a anima\u00e7\u00e3o do nest");
  }

  // ---- efeitos do nest. Cada um e posto de novo no clipe, com os mesmos ajustes. O que o script nao le (mascara,
  // curva de cor, texto) nao passaria inteiro: ai nada e desfeito, e o recado diz qual efeito e.
  function legivel(v) { var i; if (typeof v === "number" || typeof v === "boolean") return true; if (v instanceof Array) { for (i = 0; i < v.length; i++) if (typeof v[i] !== "number") return false; return v.length > 0; } return false; }
  function cor(p) { var c; try { c = p.getColorValue(); } catch (e) { return null; } return c && c.length === 4 ? [num(c[0]), num(c[1]), num(c[2]), num(c[3])] : null; }
  function extras(c, video) {
    var r = [], i, m, fixos = video ? { "AE.ADBE Motion": 1, "AE.ADBE Opacity": 1, "AE.ADBE Capsule": 1 } : { "Internal Volume Stereo": 1, "Internal Volume Mono": 1, "Internal Channel Volume Stereo": 1, "Internal Panner": 1 };
    for (i = 0; i < c.components.numItems; i++) { m = String(c.components[i].matchName); if (!fixos[m] && !/^Internal (Volume|Channel Volume|Pan)/.test(m)) r.push(c.components[i]); }
    return r;
  }
  function naoPassa(x) { return new Error("O efeito \"" + x.displayName + "\" do nest n\u00e3o passa inteiro para os clipes. Tire ele do nest e desfa\u00e7a de novo"); }
  function conferirEfeito(x) {
    var j, p, v;
    for (j = 0; j < x.properties.numItems; j++) {
      p = x.properties[j];
      try { v = p.getValue(); } catch (e) { v = null; }
      // Titulo de grupo e botao vem vazios e sem nome: nao ha o que copiar.
      if (v === null || v === undefined || v === "") { if (String(p.displayName) && !/^\s*$/.test(String(p.displayName)) && animado(p)) throw naoPassa(x); continue; }
      if (!legivel(v)) throw naoPassa(x);
      if (animado(p) && grande(v)) throw naoPassa(x);
    }
  }
  // Cor vem como um numero de 64 bits. Animada, o script nao consegue gravar igual.
  function grande(v) { return typeof v === "number" && Math.abs(v) > 4294967295; }
  function porEfeito(a, x, passo) {
    var m = String(x.matchName), e = null, antes = {}, i, n = null, j, p, o, v, c, q = naQE(a), video = a.video;
    try { e = video ? qe.project.getVideoEffectByName(m, true) : null; } catch (e1) { e = null; }
    if (!e || !String(e.name)) e = video ? qe.project.getVideoEffectByName(String(x.displayName)) : qe.project.getAudioEffectByName(String(x.displayName));
    if (!e || !String(e.name)) throw naoPassa(x);
    n = a.c.components.numItems;
    if (video) q.addVideoEffect(e); else q.addAudioEffect(e);
    a = achar(A.t, String(a.c.nodeId));
    if (!a || a.c.components.numItems !== n + 1) throw naoPassa(x);
    // O 27 poe o novo antes dos outros; versoes antigas, no fim. O que ainda nao foi preenchido por nos e o novo.
    for (n = null, i = 0; i < a.c.components.numItems; i++) if (String(a.c.components[i].matchName) === m && (n === null || i < n)) n = i;
    if (n === null) throw naoPassa(x);
    n = a.c.components[n];
    for (j = 0; j < x.properties.numItems && j < n.properties.numItems; j++) {
      p = n.properties[j]; o = x.properties[j];
      try { v = o.getValue(); } catch (e2) { continue; }
      if (v === null || v === undefined || v === "") continue;
      if (animado(o)) { if (!chaves(o, p, passo, function (z) { return z; }, 1)) throw naoPassa(x); continue; }
      if (perto(v, p.getValue())) continue;
      c = grande(v) ? cor(o) : null;
      if (c) p.setColorValue(c[0], c[1], c[2], c[3], false); else p.setValue(v, false);
      if (!perto(v, p.getValue())) throw naoPassa(x);
    }
    return a;
  }

  // ---- o que nao da para desfazer, e o que muda de jeito
  function ligados(c) { var r = [], g, i; try { g = c.getLinkedItems(); } catch (e) { g = null; } for (i = 0; g && i < (g.numItems || g.length || 0); i++) if (g[i] && eNest(g[i]) && chave(g[i].projectItem) === chave(c.projectItem) && String(g[i].nodeId) !== String(c.nodeId)) r.push(g[i]); return r; }
  function olhar() {
    var s = sequencia(), l = s.getSelection(), r = [], i;
    for (i = 0; l && i < l.length; i++) if (eNest(l[i]) && eVideo(l[i])) r.push(String(l[i].nodeId));
    if (!r.length) throw new Error("Selecione um nest na timeline");
    return { seq: String(s.sequenceID), ids: r };
  }
  function impede(s, a, au) {
    var c = a.c, i, l = [c].concat(au), m = comp(c, MOV), p = m && m.properties;
    if (c.projectItem.isMulticamClip && c.projectItem.isMulticamClip()) return "N\u00e3o funciona com multic\u00e2mera";
    if (!m) return "O nest n\u00e3o tem Movimento";
    for (i = 0; i < l.length; i++) if (num(l[i].getSpeed()) !== 1 || num(l[i].isSpeedReversed())) return "O nest est\u00e1 com a velocidade alterada";
    if (comp(c, "AE.ADBE Time Remapping") && animado(comp(c, "AE.ADBE Time Remapping").properties[0])) return "O nest est\u00e1 com a velocidade alterada";
    try { if (s.videoTracks[a.v].isLocked()) return "A faixa do nest est\u00e1 travada"; } catch (e) {}
    return "";
  }
  function cortado(p) { for (var i = 7; i < PARADO.length && i < p.numItems; i++) if (animado(p[i]) || Math.abs(num(p[i].getValue())) > 1e-6) return true; return false; }

  // ---- direto: o nest tem um arquivo so. A origem do clipe passa a ser esse arquivo, e o resto do clipe nao e tocado.
  function tamanho(it) { var x = /VideoInfo(?:>|=")\s*(\d+)\s*x\s*(\d+)\s*(?:\(([\d.,]+)\))?/.exec(String(it.getProjectMetadata())); return x && (!x[3] || num(x[3].replace(",", ".")) === 1) ? { w: num(x[1]), h: num(x[2]) } : null; }
  // Imagem solta nao tem duracao nos dados do item; sequencia numerada de imagens tem, e e video.
  // Nao serve olhar a saida do item: ela so passa de 12 h na imagem que ja perdeu a marca que o Premiere poe ao importar.
  function parada(k) { return /\.(png|jpe?g|psd|tiff?|bmp|webp|heic|ai|eps|svg)$/i.test(String(k.projectItem.getMediaPath())) && !/MediaDuration(?:>|=")\s*\d/.test(String(k.projectItem.getProjectMetadata())); }
  function simples(s, a, au) {
    var n = deItem(a.c.projectItem), l = clipes(n), i, k = null, c = a.c, de = num(c.inPoint.ticks), ate = de + num(c.end.ticks) - num(c.start.ticks), t, x, q;
    for (i = 0; i < l.length; i++) if (num(l[i].c.start.ticks) < ate && num(l[i].c.end.ticks) > de) { if (k || !l[i].video) return null; k = l[i].c; q = l[i]; }
    if (!k || !k.projectItem || k.isMGT() || (eNest(k) && !num(k.projectItem.isSequence())) || (k.isAdjustmentLayer && k.isAdjustmentLayer()) || !$.thresholdMods.sabeDesligar(k) || k.disabled || n.videoTracks[q.v].isMuted()) return null;
    if (num(k.start.ticks) > de || num(k.end.ticks) < ate || num(k.getSpeed()) !== 1 || num(k.isSpeedReversed()) || extras(k, true).length || !neutro(comp(k, MOV))) return null;
    x = comp(k, OPA).properties;
    if (animado(x[0]) || num(x[0].getValue()) !== 100 || (x.numItems > 1 && num(x[1].getValue()) !== num(padraoMescla()))) return null;
    if (n.videoTracks[q.v].transitions && n.videoTracks[q.v].transitions.numItems) return null;
    x = eNest(k) ? deItem(k.projectItem) : null; t = x ? { w: num(x.frameSizeHorizontal), h: num(x.frameSizeVertical) } : tamanho(k.projectItem);
    if (!t || t.w !== num(n.frameSizeHorizontal) || t.h !== num(n.frameSizeVertical)) return null;
    t = num(k.inPoint.ticks) - num(k.start.ticks) + de;
    return { c: k, ini: t, img: !eNest(k) && parada(k) };
  }
  function padraoMescla() { return 18; }
  // Os keyframes contam a partir da entrada: quando ela muda com a origem, o Premiere os leva junto.
  function retrato(c) {
    var de = num(c.inPoint.ticks), r = [c.start.ticks, c.end.ticks], i, j, k, n, p;
    for (i = 0; i < c.components.numItems; i++) for (r.push(String(c.components[i].matchName)), p = c.components[i].properties, j = 0; j < p.numItems; j++) try {
      if (animado(p[j])) { k = p[j].getKeys(); for (n = 0; n < k.length; n++) r.push(Math.round((num(k[n].ticks) - de) / 254016000) + "=" + p[j].getValueAtKey(k[n])); } else r.push(String(p[j].getValue()));
    } catch (e) { r.push("?"); }
    return r.join("|");
  }
  // O Premiere recomeca o clipe no In marcado do item novo: ele e marcado antes, e a marca da pessoa volta depois.
  // Cada marca e um Ctrl+Z, e quem desfaz para quando o nest volta: o que foi marcado antes da troca fica no arquivo.
  // Por isso so mexe no que precisa: nada se o In ja serve, e no Out so quando ele fica antes do In.
  function trocar(c, it, ini) {
    var a = it.getInPoint(), b = it.getOutPoint(), fora = num(b.ticks) <= ini;
    if (num(a.ticks) === ini) { c.projectItem = it; return; }
    try { if (fora) it.clearOutPoint(); it.setInPoint(ini / TPS, 4); c.projectItem = it; } finally { if (num(a.ticks)) it.setInPoint(a.seconds, 4); else it.clearInPoint(); if (fora) it.setOutPoint(b.seconds, 4); }
  }
  // Imagem comeca em qualquer ponto: sem marca, um Ctrl+Z so volta tudo e o arquivo da pessoa nao e tocado.
  function porOrigem(c, it, ini, img) { if (img) c.projectItem = it; else trocar(c, it, ini); }
  function direto(a, q) {
    var c = a.c, velho = c.projectItem, era = retrato(c), nome = String(c.name), de = num(c.inPoint.ticks), erro = "";
    try { porOrigem(c, q.c.projectItem, q.ini, q.img); if (chave(c.projectItem) !== chave(q.c.projectItem) || retrato(c) !== era || (!q.img && Math.abs(num(c.inPoint.ticks) - q.ini) > 1000)) erro = "x"; } catch (e) { erro = "x"; }
    if (erro) { if (chave(c.projectItem) !== chave(velho)) trocar(c, velho, de); return false; }
    if (nome === String(velho.name) && String(c.name) !== String(q.c.name)) c.name = String(q.c.name);
    return true;
  }

  // ---- 1. a copia da sequencia, com tudo do nest ja nos clipes
  function comecar(d) {
    var s = sequencia(), a = achar(s, d.id), au, nao, n, q, m, k, i, l, antes, x, y, u, audio = {};
    A = null;
    if (!a) throw new Error("O clipe sumiu");
    au = ligados(a.c); nao = impede(s, a, au);
    if (nao) throw new Error(nao);
    // O 2020 nao conta ao script se o clipe esta desligado: quem viu foi o menu, pela marca em "Ativar".
    if (d.desligado && !$.thresholdMods.sabeDesligar(a.c)) throw new Error("O nest est\u00e1 desligado. Ligue-o em Ativar, no bot\u00e3o direito, e desfa\u00e7a de novo");
    n = deItem(a.c.projectItem);
    if (!n) throw new Error("N\u00e3o achei a sequ\u00eancia deste nest");
    m = comp(a.c, MOV); u = historico();
    if (!au.length || !temSom(n)) { q = simples(s, a, au); if (q && direto(a, q)) {
      // O audio de um nest sem som e um clipe mudo, e ainda presente seria um nest pela metade.
      for (i = 0; i < au.length; i++) au[i].remove(false, false);
      return { direto: true, un: u, avisos: "" };
    } }
    // soDireto: no Mac nao ha quem de o Copiar e o Colar do Premiere. Para aqui, antes de criar qualquer copia.
    if (d.soDireto) throw new Error("No Mac s\u00f3 d\u00e1 para desfazer o nest que guarda um arquivo s\u00f3, inteiro e sem mudan\u00e7a nele");
    if (cortado(m.properties)) throw new Error("O nest est\u00e1 com o corte do Movimento ligado. Zere o corte e desfa\u00e7a de novo");
    l = extras(a.c, true);
    for (i = 0; i < l.length; i++) conferirEfeito(l[i]);
    for (k = 0; k < au.length; k++) for (x = extras(au[k], false), i = 0; i < x.length; i++) conferirEfeito(x[i]);
    A = { doc: String(app.project.documentID), s: s, id: String(s.sequenceID), nest: d.id, v: a.v, item: a.c.projectItem, ini: num(a.c.start.ticks), fim: num(a.c.end.ticks), inp: num(a.c.inPoint.ticks), au: [], un: u, t: null, avisos: [], agulha: String(s.getPlayerPosition().ticks), quadro: num(s.timebase), n: n };
    for (i = 0; i < au.length; i++) { x = achar(s, String(au[i].nodeId)); if (x) A.au.push({ id: String(au[i].nodeId), v: x.v }); }
    // A subsequencia sai cortada no In e no Out da sequencia. As marcas da pessoa voltam logo depois.
    antes = ids(); x = n.getInPoint(); y = n.getOutPoint();
    n.setInPoint(A.inp / TPS); n.setOutPoint((A.inp + A.fim - A.ini) / TPS);
    try { A.t = n.createSubsequence(true); } finally { n.setInPoint(num(x) > -1000 ? num(x) : -400000); n.setOutPoint(num(y) > -1000 ? num(y) : -400000); }
    if (!A.t || !A.t.sequenceID) for (q = app.project.sequences, i = 0; i < q.numSequences; i++) if (!antes[String(q[i].sequenceID)]) A.t = q[i];
    if (!A.t || antes[String(A.t.sequenceID)]) throw new Error("O Premiere n\u00e3o copiou a sequ\u00eancia do nest");
    return arrumar(a, au, l);
  }
  function temSom(n) { for (var i = 0; i < n.audioTracks.numTracks; i++) if (n.audioTracks[i].clips.numItems) return true; return false; }
  function arrumar(a, au, l) {
    var t = A.t, n = A.n, c = a.c, m = comp(c, MOV), W = num(A.s.frameSizeHorizontal), H = num(A.s.frameSizeVertical), w = num(n.frameSizeHorizontal), h = num(n.frameSizeVertical), cl, i, j, x, o = comp(c, OPA), p, q, passo, camadas = 0, juntos = 0, vol, meu;
    app.project.openSequence(t.sequenceID);
    cl = clipes(t);
    if (!cl.length) throw new Error("O nest est\u00e1 vazio neste trecho");
    for (i = 0; i < cl.length; i++) saida(cl[i].c);
    // Faixa escondida ou muda no nest: na timeline ela estaria ligada, entao o clipe e que fica desligado. O nest desligado, idem.
    // O 2020 nao deixa desligar um clipe pelo script: ali o da faixa escondida sai da copia, e o nest continua no projeto com ele.
    for (i = cl.length - 1; i >= 0; i--) if ((cl[i].video ? c : au[0] || c).disabled || (cl[i].video ? n.videoTracks : n.audioTracks)[cl[i].v].isMuted()) {
      if ($.thresholdMods.sabeDesligar(cl[i].c)) cl[i].c.disabled = true;
      else { cl[i].c.remove(false, false); cl.splice(i, 1); if (String(A.avisos).indexOf("escondida") < 0) A.avisos.push("escondida"); }
    }
    if (!cl.length) throw new Error("O nest est\u00e1 vazio neste trecho");
    if (W !== w || H !== h) quadroNovo(t, cl, w, h, W, H);
    for (i = 0; i < cl.length; i++) {
      x = cl[i]; if (!x.video) continue;
      for (j = 0; j < i; j++) if (cl[j].video && num(cl[j].c.start.ticks) < num(x.c.end.ticks) && num(cl[j].c.end.ticks) > num(x.c.start.ticks)) juntos++;
      if (x.c.isAdjustmentLayer && x.c.isAdjustmentLayer()) camadas++;
      // Do relogio do nest para o do clipe. A copia comeca em zero, que no nest e o In.
      passo = num(x.c.inPoint.ticks) - num(x.c.start.ticks) - A.inp;
      for (j = 0; j < l.length; j++) x = porEfeito(x, l[j], passo);
      p = o.properties; q = comp(x.c, OPA); q = q && q.properties;
      if (!q) continue;
      multiplicar(p[0], q[0], passo, 100, 0, num(x.c.inPoint.ticks), num(x.c.inPoint.ticks) + num(x.c.end.ticks) - num(x.c.start.ticks), num(t.timebase));
      if (p.numItems > 1 && num(p[1].getValue()) !== padraoMescla()) { if (num(q[1].getValue()) !== padraoMescla()) A.avisos.push("mescla"); else q[1].setValue(p[1].getValue(), false); }
    }
    for (i = 0; i < cl.length; i++) {
      x = cl[i]; if (x.video) continue;
      if (!A.au.length) { x.c.remove(false, false); continue; }
      passo = num(x.c.inPoint.ticks) - num(x.c.start.ticks) - A.inp;
      for (q = extras(au[0], false), j = 0; j < q.length; j++) x = porEfeito(x, q[j], passo);
      vol = volume(au[0]); meu = volume(x.c);
      if (vol && meu) multiplicar(vol, meu, passo, ZERO, 1, num(x.c.inPoint.ticks), num(x.c.inPoint.ticks) + num(x.c.end.ticks) - num(x.c.start.ticks), num(t.timebase));
    }
    if (juntos && (l.length || animado(o.properties[0]) || num(o.properties[0].getValue()) !== 100 || (o.properties.numItems > 1 && num(o.properties[1].getValue()) !== padraoMescla()))) A.avisos.push("juntos");
    if (camadas) A.avisos.push("ajuste");
    if (!neutro(m) || W !== w || H !== h) A.avisos.push("borda");
    if (transicao(A.s, A.v)) A.avisos.push("transicao");
    p = m.properties;
    if (neutro(m) || (!mudaMovimento(m) && parados(cl, p, w, h, W, H))) return pronto(false);
    return pronto(true);
  }
  // Imagem esticada sem acertar a saida sai da copia do Premiere com a saida antes da entrada. Salvo assim, ao reabrir ele troca
  // as duas, e a animacao passa a comecar em outro ponto.
  function saida(c) {
    var quer = num(c.inPoint.ticks) + num(c.end.ticks) - num(c.start.ticks), fim = num(c.end.ticks);
    if (!c.outPoint || num(c.getSpeed()) !== 1 || num(c.isSpeedReversed()) || Math.abs(num(c.outPoint.ticks) - quer) < A.quadro / 2) return;
    if ($.thresholdMods.porSaida(c, quer) && Math.abs(num(c.end.ticks) - fim) > A.quadro / 2) $.thresholdMods.porFim(A.t, c, fim);
  }
  function volume(c) { var i, m; for (i = 0; i < c.components.numItems; i++) { m = String(c.components[i].matchName); if (/^Internal Volume/.test(m)) return c.components[i].properties[1]; } return null; }
  function transicao(s, v) { var l, i; try { l = s.videoTracks[v].transitions; for (i = 0; i < l.numItems; i++) if (num(l[i].end.ticks) > A.ini && num(l[i].start.ticks) < A.fim) return true; } catch (e) {} return false; }
  function pronto(movel) {
    var l = clipes(A.t), i, r = [], p = achar(A.s, A.nest), v, W = num(A.s.frameSizeHorizontal), H = num(A.s.frameSizeVertical), n = A.n, a;
    for (i = 0; i < l.length; i++) if (l[i].video && !(l[i].c.isAdjustmentLayer && l[i].c.isAdjustmentLayer())) r.push(String(l[i].c.nodeId));
    a = comp(p.c, MOV).properties[5];
    if (movel && animado(a)) throw new Error("A \u00e2ncora do nest est\u00e1 animada");
    v = a.getValue();
    // A pose em que o nest nao mexeria em nada: a ancora em cima do ponto dela, com os dois quadros pelo centro.
    A.p0 = { x: W / 2 + (num(v[0]) - 0.5) * num(n.frameSizeHorizontal), y: H / 2 + (num(v[1]) - 0.5) * num(n.frameSizeVertical), e: 1, r: 0 };
    return { movel: movel, t: String(A.t.sequenceID), filhos: r, x: A.p0.x, y: A.p0.y };
  }
  // A copia fica do tamanho da timeline, com o quadro do nest no centro.
  function quadroNovo(t, cl, w, h, W, H) {
    var g = t.getSettings(), i, m, p, era = [], v, f;
    for (i = 0; i < cl.length; i++) { m = cl[i].video && comp(cl[i].c, MOV); era.push(m ? foto(m.properties) : null); }
    g.videoFrameWidth = W; g.videoFrameHeight = H; g.previewFrameWidth = W; g.previewFrameHeight = H;
    t.setSettings(g);
    if (num(t.frameSizeHorizontal) !== W || num(t.frameSizeVertical) !== H) throw new Error("O Premiere recusou o tamanho " + W + "x" + H);
    f = function (z) { return [0.5 + (num(z[0]) - 0.5) * w / W, 0.5 + (num(z[1]) - 0.5) * h / H]; };
    for (i = 0; i < cl.length; i++) if (era[i]) {
      p = comp(cl[i].c, MOV).properties;
      // A preferencia de escalar o Movimento junto com a sequencia pode estar ligada: tudo volta ao que era antes.
      for (v = 1; v < 3; v++) if (!animado(p[v])) { if (!perto(p[v].getValue(), era[i][v])) p[v].setValue(era[i][v], false); } else if (!perto(p[v].getValueAtKey(p[v].getKeys()[0]), era[i][v])) throw new Error("O tamanho do nest \u00e9 diferente do da timeline, e a escala de um clipe est\u00e1 animada");
      if (!animado(p[0])) p[0].setValue(f(era[i][0]), false);
      else if (!chaves(p[0], p[0], 0, f, 1)) throw new Error("O Premiere desenhou outra curva ao passar a anima\u00e7\u00e3o do nest");
    }
  }
  function foto(p) { var r = [], i; for (i = 0; i < 3; i++) r.push(animado(p[i]) ? p[i].getValueAtKey(p[i].getKeys()[0]) : p[i].getValue()); return r; }
  // Nest parado e clipes parados: os dois Movimentos viram um so, sem nenhum efeito a mais. Se um nao couber, nenhum muda.
  function parados(cl, n, w, h, W, H) {
    var i, m, p, l = [], uni = !!n[3].getValue(), sy = num(n[1].getValue()) / 100, sx = uni ? sy : num(n[2].getValue()) / 100, g = num(n[4].getValue()), a = g * Math.PI / 180, co = Math.cos(a), se = Math.sin(a), np = n[0].getValue(), na = n[5].getValue(), v, x, y, u;
    for (i = 0; i < cl.length; i++) {
      if (!cl[i].video || (cl[i].c.isAdjustmentLayer && cl[i].c.isAdjustmentLayer())) continue;
      m = comp(cl[i].c, MOV); if (!m) return false;
      p = m.properties;
      if (mudaMovimento(m) || (Math.abs(sx - sy) > 1e-9 && num(p[4].getValue()) % 180)) return false;
      l.push(p);
    }
    for (i = 0; i < l.length; i++) {
      p = l[i]; v = p[0].getValue(); u = !!p[3].getValue();
      x = (num(v[0]) - 0.5) * W - (num(na[0]) - 0.5) * w; y = (num(v[1]) - 0.5) * H - (num(na[1]) - 0.5) * h;
      x *= sx; y *= sy;
      v = [num(p[1].getValue()), u ? num(p[1].getValue()) : num(p[2].getValue()), num(p[4].getValue())];
      if (Math.abs(sx - sy) > 1e-9 && u) p[3].setValue(false, false);
      p[1].setValue(v[0] * sy, false); if (!p[3].getValue()) p[2].setValue(v[1] * sx, false);
      p[4].setValue(v[2] + g, false);
      p[0].setValue([num(np[0]) + (x * co - y * se) / W, num(np[1]) + (x * se + y * co) / H], false);
    }
    return true;
  }

  // ---- 2. o nest entra na copia, por cima, so para o Parenting ler o movimento dele
  function escolher(s, l) { var x = s.getSelection() || [], i; for (i = x.length - 1; i >= 0; i--) if (x[i]) x[i].setSelected(false, true); for (i = 0; i < l.length; i++) l[i].setSelected(true, i === l.length - 1); }
  function mirar(s, v, a) { var i; for (i = 0; i < s.videoTracks.numTracks; i++) s.videoTracks[i].setTargeted(i === v, true); for (i = 0; i < s.audioTracks.numTracks; i++) s.audioTracks[i].setTargeted(i === a, true); }
  function pai() {
    app.project.openSequence(A.s.sequenceID);
    escolher(A.s, [achar(A.s, A.nest).c]);
    return {};
  }
  function lugarDoPai() {
    app.project.openSequence(A.t.sequenceID); app.enableQE();
    A.topo = A.t.videoTracks.numTracks; faixas(1, A.topo, 0, 0);
    mirar(A.t, A.topo, -1); A.t.setPlayerPosition("0");
    A.eram = ate(A.t);
    return {};
  }
  function ate(s) { var l = clipes(s), r = {}, i; for (i = 0; i < l.length; i++) r["_" + l[i].c.nodeId] = lugar(l[i]); return r; }
  function lugar(x) { return [x.video ? "v" : "a", x.v, x.c.start.ticks, x.c.end.ticks, x.c.inPoint.ticks].join(); }
  // Os clipes que ja estavam continuam todos onde estavam.
  function intacta(s, eram) { var l = clipes(s), n = 0, i, q; for (i in eram) if (eram.hasOwnProperty(i)) n++; for (i = 0; i < l.length; i++) { q = eram["_" + l[i].c.nodeId]; if (q) { if (q !== lugar(l[i])) return false; n--; } } return n === 0; }
  function novos(s, eram) { var l = clipes(s), r = [], i; for (i = 0; i < l.length; i++) if (!eram["_" + l[i].c.nodeId]) r.push(l[i]); return r; }
  function paiChegou() {
    var l = novos(A.t, A.eram), i, p = null, c;
    if (!l.length) return { espera: true };
    for (i = 0; i < l.length; i++) if (l[i].video && l[i].c.projectItem && chave(l[i].c.projectItem) === chave(A.item)) p = l[i].c;
    if (!p) throw new Error("O Premiere colou outra coisa");
    A.pai = String(p.nodeId);
    if (num(p.start.ticks)) throw new Error("O Premiere colou fora do lugar");
    return { pai: A.pai };
  }
  // O Premiere aplica a lista de efeitos do fim para o comeco: o Transform do nest tem de ficar na frente de todos, para
  // agir por ultimo. No texto, atras dele nao faria nada. O gravador so sabe por no fim, entao quem poe e o QE.
  function comTransform(d) {
    var r = [], i, j, a, n, e = qe.project.getVideoEffectByName(TRANS, true);
    if (!e || !String(e.name)) e = qe.project.getVideoEffectByName("Transform");
    for (i = 0; i < d.filhos.length; i++) {
      a = achar(A.t, d.filhos[i]); n = a.c.components.numItems; naQE(a).addVideoEffect(e); a = achar(A.t, d.filhos[i]);
      for (j = 0; j < a.c.components.numItems && String(a.c.components[j].matchName) !== TRANS; j++);
      if (a.c.components.numItems !== n + 1 || j === n + 1) throw new Error("O Premiere n\u00e3o aceitou o Transform num clipe");
      a.c.components[j].properties[2].setValue(true, false);
      r.push(j);
    }
    return { onde: r };
  }
  function semPai() { var l = novos(A.t, A.eram), i; for (i = l.length - 1; i >= 0; i--) l[i].c.remove(false, false); return {}; }

  // ---- 3. da copia para a timeline
  function tudo() {
    var l = clipes(A.t), i, x = [], p = achar(A.s, A.nest);
    app.project.openSequence(A.t.sequenceID);
    A.vai = []; A.nv = 0; A.na = 0; A.base = null; A.baseA = null; A.de = Infinity;
    for (i = 0; i < l.length; i++) {
      x.push(l[i].c); A.de = Math.min(A.de, num(l[i].c.start.ticks));
      if (l[i].video) { A.nv = Math.max(A.nv, l[i].v); A.base = A.base === null ? l[i].v : Math.min(A.base, l[i].v); }
      else { A.na = Math.max(A.na, l[i].v); A.baseA = A.baseA === null ? l[i].v : Math.min(A.baseA, l[i].v); }
      A.vai.push({ video: l[i].video, v: l[i].v, a: num(l[i].c.start.ticks), b: num(l[i].c.end.ticks), i: num(l[i].c.inPoint.ticks), r: miudo(l[i].c) });
    }
    if (!p) throw new Error("O nest sumiu da timeline");
    escolher(A.t, x);
    return { n: x.length };
  }
  function miudo(c) { var r = [], i; for (i = 0; i < c.components.numItems; i++) r.push(String(c.components[i].matchName)); return r.sort().join(); }
  // nv faixas de video depois da faixa v, na de audio depois da a.
  function faixas(nv, v, na, a) { if (nv || na) qe.project.getActiveSequence().addTracks(nv, v, na, 1, a, 0, 1); }
  function alvos(ts) { var r = [], i; for (i = 0; i < ts.numTracks; i++) r.push(ts[i].isTargeted()); return r; }
  // A agulha e as faixas alvo da pessoa.
  function ajeitar() {
    var q, i, ts;
    for (q = 0; A.alvos && q < 2; q++) for (ts = q ? A.s.audioTracks : A.s.videoTracks, i = 0; i < ts.numTracks && i < A.alvos[q].length; i++) ts[i].setTargeted(!!A.alvos[q][i], true);
    A.s.setPlayerPosition(A.agulha);
  }
  // Quantas faixas vazias no trecho existem logo acima.
  function livres(ts, v, max) {
    var n = 0, t, i, l;
    for (t = v + 1; t < ts.numTracks && n < max; t++, n++) for (l = ts[t].clips, i = 0; i < l.numItems; i++) if (num(l[i].start.ticks) < A.fim && num(l[i].end.ticks) > A.ini) return n;
    return n;
  }
  function voltar() {
    var quer = A.nv - A.base, tem, som = A.au.length ? A.na - A.baseA : 0, temA = 0, va = -1, i, x;
    app.project.openSequence(A.s.sequenceID); app.enableQE();
    // Os clipes ja estao na area de transferencia. A copia sai agora para o Ctrl+Z da pessoa nao a trazer de volta.
    app.project.deleteSequence(A.t); A.t = null; A.meu = historico();
    if (A.baseA === null) som = 0; else if (A.au.length) va = A.au[0].v;
    tem = livres(A.s.videoTracks, A.v, quer); if (va >= 0) temA = livres(A.s.audioTracks, va, som);
    faixas(quer - tem, A.v + tem + 1, va >= 0 ? som - temA : 0, va + temA + 1);
    for (i = 0; i < A.au.length; i++) { x = achar(A.s, A.au[i].id); if (x) x.c.remove(false, false); }
    x = achar(A.s, A.nest); if (x) x.c.remove(false, false);
    A.eram = ate(A.s); A.va = va;
    A.alvos = [alvos(A.s.videoTracks), alvos(A.s.audioTracks)];
    mirar(A.s, A.v, va); A.s.setPlayerPosition(String(A.ini + A.de));
    return {};
  }
  function chegou() {
    var l = novos(A.s, A.eram), i, j, q, x, k, usado = {}, solto, falta = [];
    if (l.length < A.vai.length) return { espera: true, n: l.length };
    // Som com mais canais do que a faixa aceita (um nest de 16 canais, numa faixa comum) o Premiere poe na proxima que serve, e o
    // script nao sabe dizer o que cada faixa aceita. Vale, contanto que nada da pessoa tenha saido do lugar.
    for (solto = 0; solto < 2; solto++) for (i = 0; i < A.vai.length; i++) {
      q = A.vai[i]; k = null;
      if (solto && !falta[i]) continue;
      for (j = 0; j < l.length; j++) { x = l[j]; if (!usado[j] && x.video === q.video && (solto || x.v - (q.video ? A.v - A.base : A.va - A.baseA) === q.v) && Math.abs(num(x.c.start.ticks) - q.a - A.ini) <= A.quadro && Math.abs(num(x.c.end.ticks) - q.b - A.ini) <= A.quadro && miudo(x.c) === q.r) { k = j; break; } }
      if (k === null && !solto && !q.video && intacta(A.s, A.eram)) { falta[i] = true; continue; }
      if (k === null) throw new Error("O Premiere colou os clipes em outro lugar");
      usado[k] = 1;
    }
    return { n: l.length };
  }
  function terminar() {
    var r = { n: A.vai.length, avisos: A.avisos.join(), un: historico() - A.meu };
    ajeitar();
    A = null;
    return r;
  }
  // Volta tudo ao que era. O desfazer do QE so vale depois que o script acaba: o agente repete ate chegar.
  function desistir() {
    if (!A) return { falta: 0 };
    if (String(app.project.documentID) !== A.doc) { A = null; return { falta: 0, sumiu: true }; }
    app.enableQE();
    var n = historico() - A.un, la;
    // Enquanto o numero nao anda, nao se pede outro: com ele travado, cada pedido apagaria mais um passo da pessoa.
    if (n > 0) { if (A.pedi !== n) { A.pedi = n; qe.project.undo(); } return { falta: n }; }
    if (A.t) { try { if (porId(String(A.t.sequenceID))) app.project.deleteSequence(A.t); } catch (e) {} }
    app.project.openSequence(A.s.sequenceID); ajeitar();
    la = achar(A.s, A.nest);
    A = null;
    return la ? { falta: 0 } : { falta: 0, sumiu: true };
  }

  function txt(v) { return '"' + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + '"'; }
  function json(v) { var i, r = []; if (v instanceof Array) { for (i = 0; i < v.length; i++) r.push(json(v[i])); return "[" + r.join(",") + "]"; } return typeof v === "string" ? txt(v) : String(v); }
  function publica(f) {
    return function (q) {
      var r, i, p = [];
      try { r = f(q || {}) || {}; r.ok = true; } catch (e) { r = { ok: false, erro: String(e.message || e) }; }
      for (i in r) if (r.hasOwnProperty(i)) p.push(txt(i) + ":" + json(r[i]));
      return "{" + p.join(",") + "}";
    };
  }
  return { olhar: publica(olhar), comecar: publica(comecar), pai: publica(pai), lugarDoPai: publica(lugarDoPai), paiChegou: publica(paiChegou), comTransform: publica(comTransform), semPai: publica(semPai), tudo: publica(tudo), voltar: publica(voltar), chegou: publica(chegou), terminar: publica(terminar), desistir: publica(desistir) };
})();
