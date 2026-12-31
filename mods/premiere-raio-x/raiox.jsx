// Le os clipes e os efeitos da sequencia aberta, e cronometra um quadro por vez. So le. ES3 e so ASCII.
$.thresholdRaioX = (function () {
  var PRAZO = 25;  // ms por chamada: o Premiere para enquanto o script roda
  var FIXOS = { "AE.ADBE Motion": 1, "AE.ADBE Opacity": 1, "AE.ADBE Time Remapping": 1 };
  var IMG = /\.(png|jpe?g|jfif|gif|bmp|dib|tiff?|tga|psd|psb|ai|eps|webp|heic|heif|exr|dpx|svg|dng|cr2|nef|arw)$/i;
  var lendo = null;
  function agora() { return new Date().getTime(); }
  function txt(v) { return "\"" + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + "\""; }
  function sim(o, f) { try { return !!(o[f] && o[f]()); } catch (e) { return false; } }
  function aberta(id) {
    var s = app.project && app.project.activeSequence;
    if (!s) throw new Error("Abra uma sequ\u00eancia");
    if (id && String(s.sequenceID) !== id) throw new Error("A sequ\u00eancia aberta mudou. Comece de novo");
    return s;
  }
  function tipo(c) {
    var p = c.projectItem, a = "";
    if (sim(c, "isAdjustmentLayer")) return "ajuste";
    if (!p) return "texto";
    if (sim(p, "isSequence") || sim(p, "isMulticamClip")) return "nest";
    if (sim(c, "isMGT")) return "texto";
    try { a = String(p.getMediaPath() || ""); } catch (e) {}
    if (IMG.test(a)) return "imagem";
    if (/\.\w+$/.test(a)) return "video";
    return "outro";
  }
  // Pedir a ficha do arquivo custa uns 50 ms: uma vez por arquivo.
  function tamanho(p, fichas) {
    var id = String(p.nodeId), x;
    if (fichas[id] === undefined) {
      x = null;
      try { x = /VideoInfo(?:>|=")\s*(\d+)\s*x\s*(\d+)/.exec(String(p.getProjectMetadata())); } catch (e) {}
      fichas[id] = x ? Number(x[1]) * Number(x[2]) : 0;
    }
    return fichas[id];
  }
  // Efeito desligado nao pesa, e so o QE conta. A faixa inteira de uma vez: procurar clipe por clipe pesaria. Sem o QE, vale como ligado.
  function desligados(l, c) {
    var r = {}, q, i, k, j;
    if (l.qeFaixa !== l.t) {
      l.qeFaixa = l.t; l.qe = {};
      try { q = qe.project.getActiveSequence().getVideoTrackAt(l.t); for (i = 0; i < q.numItems; i++) { k = q.getItemAt(i); if (String(k.type) !== "Empty") l.qe["_" + k.start.ticks] = k; } } catch (e) {}
    }
    k = l.qe["_" + c.start.ticks];
    try { for (j = 0; k && j < k.numComponents; j++) if (k.getComponentAt(j).enabled === false) r["_" + k.getComponentAt(j).matchName] = 1; } catch (e2) {}
    return r;
  }
  function comecar() {
    var s = aberta();
    app.enableQE();
    lendo = { s: s, id: String(s.sequenceID), t: 0, i: 0, fichas: {} };
    return "{\"ok\":true,\"seq\":" + txt(s.sequenceID) + ",\"tb\":" + Number(s.timebase) + ",\"fim\":" + Math.round(Number(s.end) / Number(s.timebase)) + "}";
  }
  // Um pedaco por vez: [id, faixa, inicio, fim em quadros, nome, tipo, pixels, velocidade alterada, [[nome do efeito, matchName], ...]].
  function ler() {
    var ini = agora(), l = lendo, r = [], ts, cs, c, k, i, n, ef, tb, tp, fora, falta = false;
    if (!l) return "{\"ok\":true,\"falta\":false,\"l\":[]}";
    aberta(l.id); ts = l.s.videoTracks; tb = Number(l.s.timebase);
    while (l.t < ts.numTracks) {
      cs = ts[l.t].clips;
      if (sim(ts[l.t], "isMuted") || l.i >= cs.numItems) { l.t++; l.i = 0; continue; }
      c = cs[l.i++];
      try {
        if (!c.disabled) {
          ef = []; fora = null;
          for (k = c.components, i = 0, n = k.numItems; i < n; i++) if (!FIXOS[String(k[i].matchName)]) {
            if (!fora) fora = desligados(l, c);
            if (!fora["_" + k[i].matchName]) ef.push("[" + txt(k[i].displayName) + "," + txt(k[i].matchName) + "]");
          }
          tp = tipo(c);
          r.push("[" + txt(c.nodeId) + "," + l.t + "," + Math.round(Number(c.start.ticks) / tb) + "," + Math.round(Number(c.end.ticks) / tb) + "," + txt(c.name) + "," + txt(tp) + "," + (tp === "video" || tp === "imagem" ? tamanho(c.projectItem, l.fichas) : 0) + "," + (Number(c.getSpeed()) !== 1) + ",[" + ef.join(",") + "]]");
        }
      } catch (e) {}
      if (agora() - ini >= PRAZO) { falta = true; break; }
    }
    if (!falta) lendo = null;
    return "{\"ok\":true,\"falta\":" + falta + ",\"l\":[" + r.join(",") + "]}";
  }
  function dois(n) { return (n < 10 ? "0" : "") + n; }
  function codigo(s, quadro) {
    var tb = Number(s.timebase), t = quadro * tb + (Number(s.zeroPoint) || 0), v, um, fps, q, g;
    try {
      v = new Time(); um = new Time(); v.ticks = String(t); um.ticks = String(tb);
      g = v.getFormatted(um, s.videoDisplayFormat);
      if (/^\d+[:;]\d\d[:;]\d\d[:;]\d+$/.test(g)) return g;
    } catch (e) {}
    fps = Math.max(1, Math.round(254016000000 / tb)); q = Math.round(t / tb);
    return dois(Math.floor(q / fps / 3600)) + ":" + dois(Math.floor(q / fps / 60) % 60) + ":" + dois(Math.floor(q / fps) % 60) + ":" + dois(q % fps);
  }
  // A foto anterior pode estar presa por um instante, e a de agora seria confundida com ela.
  function limpar(l) {
    for (var i = 0, k, f; i < l.length; i++) for (f = new File(l[i]), k = 0; k < 25 && f.exists && !f.remove(); k++) $.sleep(20);
  }
  // Qual dos nomes o Premiere gravou, ou -1. No 27 a imagem esta pronta quando a chamada volta. No 2020 e no 24.0 ela e gravada
  // depois, por outra parte do programa, em duas vezes (a imagem, e uns 8 ms adiante os dados dela), e no meio de cada uma ninguem
  // consegue abrir o arquivo: espera ele ficar igual por "quieto" ms. Desiste em prazo ms.
  function gravado(l, prazo, quieto) {
    var i, f, h, n, qual = -1, tam = -1, desde = 0, ini = new Date().getTime(), antigo = parseInt(app.version, 10) < 26;
    for (;;) {
      h = new Date().getTime(); n = -1;
      for (i = 0; i < l.length; i++) {
        f = new File(l[i]);
        if (!f.exists) continue;
        if (!antigo) return i;
        if (f.length > 0 && f.open("r")) { n = f.length; f.close(); if (i !== qual || n !== tam) { qual = i; tam = n; desde = h; } break; }
      }
      if (n < 0) tam = -1;
      if (tam > 0 && h - desde >= quieto) return qual;
      if (!antigo || h - ini >= prazo) return -1;
      $.sleep(10);
    }
  }
  // Quanto o Premiere leva para montar e gravar aquele quadro, sem mexer na agulha. ms -1: esta tocando, ou ele nao gravou.
  function medir(d) {
    var s = aberta(d.seq), q, p, l, i, f, t, ms, achou = false;
    app.enableQE();
    q = qe.project.getActiveSequence();
    if (!q || (q.player && q.player.isPlaying)) return "{\"ok\":true,\"tocando\":true,\"ms\":-1}";
    p = (d.pasta || String($.getenv("LOCALAPPDATA")) + "\\ThresholdMods\\") + d.nome;  // pasta: so no Mac
    l = [p + ".jpg", p, p + ".jpg.jpg"];  // conforme a versao, a extensao e posta por ele ou nao
    limpar(l);
    t = agora();
    q.exportFrameJPEG(codigo(s, d.quadro), p);
    achou = gravado(l, 8000, 0) >= 0;
    ms = agora() - t;
    if (achou) gravado(l, 1000, 100);
    limpar(l);
    return "{\"ok\":true,\"ms\":" + (achou ? ms : -1) + "}";
  }
  // Leva a agulha ao clipe e o escolhe.
  function ir(d) {
    var s = aberta(d.seq), t, i, cs, l, c = null;
    for (t = 0; !c && t < s.videoTracks.numTracks; t++) for (cs = s.videoTracks[t].clips, i = 0; i < cs.numItems; i++) if (String(cs[i].nodeId) === d.id) { c = cs[i]; break; }
    if (!c) throw new Error("Este clipe n\u00e3o est\u00e1 mais na sequ\u00eancia");
    l = s.getSelection();
    for (i = 0; l && i < l.length; i++) l[i].setSelected(false, false);
    c.setSelected(true, true);
    s.setPlayerPosition(String(Math.round(d.quadro) * Number(s.timebase)));
    return "{\"ok\":true}";
  }
  function seguro(f) { return function (d) { try { return f(d || {}); } catch (e) { return "{\"ok\":false,\"erro\":" + txt(e.message || e) + "}"; } }; }
  return { comecar: seguro(comecar), ler: seguro(ler), medir: seguro(medir), ir: seguro(ir) };
})();
