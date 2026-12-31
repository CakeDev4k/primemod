// Importa os arquivos e os poe na agulha, um depois do outro, na primeira faixa livre. ES3 e so ASCII.
$.thresholdColar = (function () {
  var TICKS = 254016000000, BIN = "Colados";
  function txt(v) { return "\"" + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + "\""; }
  function num(v) { return Number(v); }
  function tempo(t) { var z = new Time(); z.ticks = String(t); return z; }
  function igual(a) { return String(a).replace(/^\\\\\?\\/, "").replace(/\\/g, "/").toLowerCase(); }
  function projeto() { return "{\"ok\":true,\"caminho\":" + txt((app.project && app.project.path) || "") + "}"; }
  function pasta() {
    var r = app.project.rootItem, i, x;
    for (i = 0; i < r.children.numItems; i++) { x = r.children[i]; if (num(x.type) === 2 && String(x.name) === BIN) return x; }
    return r.createBin(BIN);
  }
  // O arquivo que ja esta no projeto e reaproveitado: importar de novo encheria o projeto de copias.
  function acha(f) {
    var l = app.project.rootItem.findItemsMatchingMediaPath(f, 1), i;
    for (i = 0; l && i < l.length; i++) try { if (igual(l[i].getMediaPath()) === igual(f) && !l[i].isOffline()) return l[i]; } catch (e) {}
    return null;
  }
  function traz(f) {
    var x = acha(f), b, i, era = {}, acento = /[^\x00-\x7f]/.test(f);
    if (x) return x;
    b = pasta();
    if (acento) for (i = 0; i < b.children.numItems; i++) era["_" + b.children[i].nodeId] = 1;
    app.project.importFiles([f], true, b, false);
    if ((x = acha(f))) return x;
    // No Mac o caminho pode voltar com o acento escrito de outro jeito: vale o item que acabou de entrar.
    if (acento) for (i = 0; i < b.children.numItems; i++) if (!era["_" + b.children[i].nodeId] && num(b.children[i].type) !== 2) return b.children[i];
    return null;
  }
  // O primeiro clipe que comeca em t ou depois. As faixas vem em ordem de tempo, e podem ter milhares de clipes.
  function desde(cl, t) {
    var a = 0, b = cl.numItems, m;
    while (a < b) { m = (a + b) >> 1; if (num(cl[m].start.ticks) < t) a = m + 1; else b = m; }
    return a;
  }
  // n: quantas seguidas. Video com varias faixas de som (gravacao do OBS) ocupa uma para cada, e cobriria o que estivesse nelas.
  function livre(ts, de, ini, fim, n) {
    var t, cl, i, seguidas = 0;
    for (t = de; t < ts.numTracks; t++) {
      seguidas++;
      try { if (ts[t].isLocked()) { seguidas = 0; continue; } } catch (e) {}
      cl = ts[t].clips; i = desde(cl, ini);
      if ((i > 0 && num(cl[i - 1].end.ticks) > ini) || (i < cl.numItems && num(cl[i].start.ticks) < fim)) { seguidas = 0; continue; }
      if (seguidas === n) return t - n + 1;
    }
    return -1;
  }
  // A faixa que a pessoa deixou como alvo, como no colar do Premiere. Nenhuma: a de baixo.
  function alvo(ts) {
    for (var t = 0; t < ts.numTracks; t++) try { if (ts[t].isTargeted()) return t; } catch (e) {}
    return 0;
  }
  function faixa(s, som, ini, fim, quantas) {
    var ts = som ? s.audioTracks : s.videoTracks, n = ts.numTracks, t = livre(ts, alvo(ts), ini, fim, quantas), q;
    if (t >= 0) return t;
    app.enableQE();
    q = qe.project.getActiveSequence();
    if (som) q.addTracks(0, 0, quantas, 1, n); else q.addTracks(1, n, 0);
    ts = som ? s.audioTracks : s.videoTracks;
    if (ts.numTracks <= n) return -1;
    return livre(ts, alvo(ts), ini, fim, quantas);
  }
  function sons(item) { var n = 0; try { n = num(item.getAudioChannelMapping().audioClipsNumber); } catch (e) {} return n > 1 && n <= 32 ? n : 1; }
  function mudo(item) {
    try { var m = String(item.getProjectMetadata()); return /VideoInfo(>|=")\s*\d/.test(m) && !/AudioInfo(>|=")\s*\d/.test(m); } catch (e) { return false; }
  }
  // Devolve o clipe posto, ou null.
  function poe(s, item, tipo, ini) {
    var dura = 0, v = -1, a = -1, cl, i;
    try { dura = num(item.getOutPoint().ticks) - num(item.getInPoint().ticks); } catch (e) {}
    if (!(dura > 0)) dura = 5 * TICKS;
    if (tipo !== "som" && (v = faixa(s, false, ini, ini + dura, 1)) < 0) return null;
    if (tipo === "som" || (tipo === "video" && !mudo(item))) if ((a = faixa(s, true, ini, ini + dura, sons(item))) < 0) return null;
    if (tipo === "som") s.audioTracks[a].overwriteClip(item, String(ini));
    else if (a < 0) s.videoTracks[v].overwriteClip(item, String(ini));
    else s.overwriteClip(item, tempo(ini), v, a);
    cl = (tipo === "som" ? s.audioTracks[a] : s.videoTracks[v]).clips;
    i = desde(cl, ini - num(s.timebase) / 2);
    if (i < cl.numItems && Math.abs(num(cl[i].start.ticks) - ini) <= num(s.timebase)) return cl[i];
    return null;
  }
  function colar(d) {
    var s = app.project.activeSequence, falhas = [], novos = [], i, item, c, ini, l;
    if (!s) throw new Error("Abra uma sequ\u00eancia para colar");
    ini = num(s.getPlayerPosition().ticks);
    for (i = 0; i < d.itens.length; i++) {
      c = null;
      try { item = traz(d.itens[i].f); if (item) c = poe(s, item, d.itens[i].tipo, ini); } catch (e) {}
      if (c) { novos.push(c); ini = num(c.end.ticks); } else falhas.push(i);
    }
    // Como no colar do Premiere: o que entrou fica selecionado, e a agulha vai para o fim.
    if (novos.length) {
      l = s.getSelection();
      for (i = 0; l && i < l.length; i++) l[i].setSelected(false, false);
      for (i = 0; i < novos.length; i++) novos[i].setSelected(true, i === novos.length - 1);
      s.setPlayerPosition(String(ini));
    }
    return "{\"ok\":true,\"postos\":" + novos.length + ",\"falhas\":[" + falhas.join(",") + "]}";
  }
  function seguro(f) { return function (d) { try { return f(d || {}); } catch (e) { return "{\"ok\":false,\"erro\":" + txt(e.message || e) + "}"; } }; }
  return { projeto: seguro(projeto), colar: seguro(colar) };
})();
