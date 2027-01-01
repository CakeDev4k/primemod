// Cria ou importa, e poe no lugar do clique, sem passar por cima de nenhum clipe. ES3 e so ASCII. As contas de faixa e de arquivo sao as
// do Colar arquivos.
$.thresholdInserir = (function () {
  var TICKS = 254016000000, BIN = "PrimeMod";
  function txt(v) { return "\"" + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + "\""; }
  function num(v) { return Number(v); }
  function tempo(t) { var z = new Time(); z.ticks = String(t); return z; }
  function igual(a) { return String(a).replace(/^\\\\\?\\/, "").replace(/\\/g, "/").toLowerCase(); }
  function aberta() { var s = app.project.activeSequence; if (!s) throw new Error("Abra uma sequ\u00eancia antes"); return s; }

  // O que a DLL precisa para ler a regua, e os itens do clipe escolhido: quem acabou de entrar na timeline fica selecionado.
  function cena(d) {
    var s = app.project.activeSequence, q, fps, drop = false, l, i, r = [], it;
    if (!s) return "{\"ok\":true,\"seq\":\"\"}";
    q = num(s.timebase); fps = Math.round(TICKS / q);
    try { i = num(s.videoDisplayFormat); drop = i === 102 || i === 106; } catch (e) {}
    if (d.selecao) try {
      l = s.getSelection();
      for (i = 0; l && i < l.length && i < 6; i++) { it = l[i].projectItem; if (it && it.nodeId) r.push("{\"id\":" + txt(it.nodeId) + ",\"nome\":" + txt(it.name) + "}"); }
    } catch (e) {}
    return "{\"ok\":true,\"seq\":" + txt(s.sequenceID) + ",\"fps\":" + fps + ",\"zero\":" + Math.round(num(s.zeroPoint) / q) + ",\"pula\":" + (drop ? 1 : 0) + ",\"projeto\":" + txt(app.project.path || "") + ",\"itens\":[" + r.join(",") + "]}";
  }

  // ---- os itens do projeto
  function pasta() {
    var r = app.project.rootItem, i, x;
    for (i = 0; i < r.children.numItems; i++) { x = r.children[i]; if (num(x.type) === 2 && String(x.name) === BIN) return x; }
    return r.createBin(BIN);
  }
  function naPasta(nome) { var b = pasta(), i; for (i = 0; i < b.children.numItems; i++) if (String(b.children[i].name) === nome) return b.children[i]; return null; }
  function marcas(b) { var r = {}, i; for (i = 0; i < b.children.numItems; i++) r["_" + b.children[i].nodeId] = 1; return r; }
  function novo(b, era) { var i; for (i = b.children.numItems - 1; i >= 0; i--) if (!era["_" + b.children[i].nodeId]) return b.children[i]; return null; }
  function formato(s) {
    var c = s.getSettings(), p = String(c.videoPixelAspectRatio).split(":"), v = num(p[0]), f = { width: num(c.videoFrameWidth), height: num(c.videoFrameHeight), frameTicks: String(s.timebase), parNum: 1, parDen: 1 }, l = [[10, 11], [40, 33], [4, 3], [3, 2], [2, 1], [14587, 10000]], i;
    if (p.length > 1) v = v / num(p[1]);
    for (i = 0; i < l.length; i++) if (Math.abs(v - l[i][0] / l[i][1]) < 0.005) { f.parNum = l[i][0]; f.parDen = l[i][1]; }
    return f;
  }
  // A pasta que a importacao cria leva o nome do arquivo; o item sai dela, e ela so e apagada vazia.
  function importado(cor, f) {
    var a = $.thresholdInserirModelo.gravar(cor, f, "PrimeMod"), r = app.project.rootItem, era, b, x;
    if (!a) return null;
    era = marcas(r);
    try { app.project.importFiles([a.fsName], true, r, false); } finally { try { a.remove(); } catch (e) {} }
    b = novo(r, era);
    if (!b) return null;
    if (num(b.type) !== 2) { b.moveBin(pasta()); return b; }
    x = b.children.numItems ? b.children[0] : null;
    if (x) x.moveBin(pasta());
    if (!b.children.numItems) try { b.deleteBin(); } catch (e) {}
    if (x && f.parNum !== f.parDen) try { x.setOverridePixelAspectRatio(f.parNum, f.parDen); } catch (e) {}
    return x;
  }
  function criado(s, d) {
    var f = formato(s), fps = TICKS / num(s.timebase), nome = d.nome + (d.o === "cor" ? " #" + d.cor : "") + " " + f.width + "x" + f.height + " " + Math.round(fps * 100) / 100, x = naPasta(nome);
    if (x) return x;
    x = importado(d.o === "cor" ? d.cor : "", f);
    if (x) x.name = nome;
    return x;
  }
  // O arquivo que ja esta no projeto e reaproveitado: importar de novo encheria o projeto de copias.
  function acha(f) {
    var l = app.project.rootItem.findItemsMatchingMediaPath(f, 1), i;
    for (i = 0; l && i < l.length; i++) try { if (igual(l[i].getMediaPath()) === igual(f) && !l[i].isOffline()) return l[i]; } catch (e) {}
    return null;
  }
  function traz(f) {
    var x = acha(f), b, era;
    if (x) return x;
    b = pasta(); era = marcas(b);
    app.project.importFiles([f], true, b, false);
    return acha(f) || novo(b, era);
  }
  function porId(b, id) {
    var i, x, r;
    for (i = 0; i < b.children.numItems; i++) {
      x = b.children[i];
      if (String(x.nodeId) === id) return x;
      if (num(x.type) === 2) { r = porId(x, id); if (r) return r; }
    }
    return null;
  }

  // ---- o lugar
  // O primeiro clipe que comeca em t ou depois. As faixas vem em ordem de tempo, e podem ter milhares de clipes.
  function desde(cl, t) { var a = 0, b = cl.numItems, m; while (a < b) { m = (a + b) >> 1; if (num(cl[m].start.ticks) < t) a = m + 1; else b = m; } return a; }
  function travada(f) { try { return !!f.isLocked(); } catch (e) { return false; } }
  // Quanto cabe a partir de ini; 0 se ha um clipe ali.
  function cabe(f, ini) { var cl = f.clips, i = desde(cl, ini + 1); if (i > 0 && num(cl[i - 1].end.ticks) > ini) return 0; return i < cl.numItems ? num(cl[i].start.ticks) - ini : Infinity; }
  // n: quantas seguidas. Video com varias faixas de som ocupa uma para cada, e cobriria o que estivesse nelas.
  function livre(ts, de, ini, dura, n) { var t, k = 0; for (t = de; t < ts.numTracks; t++) { k = travada(ts[t]) || cabe(ts[t], ini) < dura ? 0 : k + 1; if (k === n) return t - n + 1; } return -1; }
  function alvo(ts) { for (var t = 0; t < ts.numTracks; t++) try { if (ts[t].isTargeted()) return t; } catch (e) {} return 0; }
  function faixa(s, som, ini, dura, quantas, de) {
    var ts = som ? s.audioTracks : s.videoTracks, n = ts.numTracks, t, q;
    if (de < 0 || de >= n) de = alvo(ts);
    t = livre(ts, de, ini, dura, quantas);
    if (t >= 0) return t;
    app.enableQE(); q = qe.project.getActiveSequence();
    if (som) q.addTracks(0, 0, quantas, 1, n); else q.addTracks(1, n, 0);
    ts = som ? s.audioTracks : s.videoTracks;
    return ts.numTracks <= n ? -1 : livre(ts, de, ini, dura, quantas);
  }
  function sons(item) { var n = 0; try { n = num(item.getAudioChannelMapping().audioClipsNumber); } catch (e) {} return n > 1 && n <= 32 ? n : 1; }
  function tem(item, que) { try { return new RegExp(que + "Info(>|=\")\\s*\\d").test(String(item.getProjectMetadata())); } catch (e) { return null; } }
  function clipeEm(f, ini, s) { var i = desde(f.clips, ini - num(s.timebase) / 2); return i < f.clips.numItems && Math.abs(num(f.clips[i].start.ticks) - ini) <= num(s.timebase) ? f.clips[i] : null; }
  // f: a faixa do clique, 0 e V1 e -1 e A1; null quando nao se sabe.
  function poe(s, item, tipo, ini, f) {
    var dura = 0, v = -1, a = -1, c, entra, sai, vao, curto = false, minimo = 10 * num(s.timebase), ondeV = f !== null && f >= 0 ? f : -1, ondeA = f !== null && f < 0 ? -f - 1 : -1;
    try { entra = num(item.getInPoint().ticks); sai = num(item.getOutPoint().ticks); dura = sai - entra; } catch (e) {}
    if (!(dura > 0)) dura = 5 * TICKS;
    // No buraco do clique ele entra mesmo que nao caiba inteiro: sai do tamanho do buraco.
    c = tipo === "som" ? (ondeA >= 0 ? s.audioTracks[ondeA] : null) : (ondeV >= 0 ? s.videoTracks[ondeV] : null);
    if (c && !travada(c)) { vao = cabe(c, ini); if (vao >= minimo && vao < dura && sai > entra) { dura = vao; curto = true; } }
    if (tipo !== "som" && (v = faixa(s, false, ini, dura, 1, ondeV)) < 0) return null;
    if (tipo === "som" || tipo === "video") if ((a = faixa(s, true, ini, dura, sons(item), ondeA)) < 0) return null;
    if (curto) item.setOutPoint((entra + dura) / TICKS, 4);
    try {
      if (tipo === "som") s.audioTracks[a].overwriteClip(item, String(ini));
      else if (a < 0) s.videoTracks[v].overwriteClip(item, String(ini));
      else s.overwriteClip(item, tempo(ini), v, a);
    } finally { if (curto) item.setOutPoint(sai / TICKS, 4); }
    return clipeEm(tipo === "som" ? s.audioTracks[a] : s.videoTracks[v], ini, s);
  }
  // O clipe que esta embaixo do clique, na faixa mais alta que tiver um.
  function debaixo(s, ini, f) {
    var t, cl, i;
    for (t = Math.min(f === null || f < 0 ? s.videoTracks.numTracks : f + 1, s.videoTracks.numTracks) - 1; t >= 0; t--) { cl = s.videoTracks[t].clips; i = desde(cl, ini + 1) - 1; if (i >= 0 && num(cl[i].end.ticks) > ini) return { v: t, ini: num(cl[i].start.ticks), fim: num(cl[i].end.ticks) }; }
    return null;
  }
  // A camada com o comeco e o fim do clipe, na primeira faixa livre acima dele.
  function cobre(s, item, b) {
    var sai = num(item.getOutPoint().ticks), entra = num(item.getInPoint().ticks), v = faixa(s, false, b.ini, b.fim - b.ini, 1, b.v + 1);
    // Sem faixa acima, a procura comeca na faixa alvo, e pode dar uma abaixo do clipe.
    if (v >= 0 && v <= b.v) { app.enableQE(); qe.project.getActiveSequence().addTracks(1, s.videoTracks.numTracks, 0); v = s.videoTracks.numTracks - 1; }
    if (v <= b.v) return null;
    item.setOutPoint((entra + b.fim - b.ini) / TICKS, 4);
    try { s.videoTracks[v].overwriteClip(item, String(b.ini)); } finally { item.setOutPoint(sai / TICKS, 4); }
    return clipeEm(s.videoTracks[v], b.ini, s);
  }
  // Clicou quase encostado no clipe anterior: comeca junto dele, sem deixar uma fresta.
  function encosta(s, ini, f, folga) {
    var l, i, e;
    if (f === null || !(folga > 0)) return ini;
    l = f >= 0 ? s.videoTracks[f] : s.audioTracks[-f - 1];
    if (!l) return ini;
    i = desde(l.clips, ini + 1) - 1; e = i >= 0 ? num(l.clips[i].end.ticks) : 0;
    return ini >= e && ini - e <= folga * num(s.timebase) ? e : ini;
  }
  function tipoDe(item) { var v = tem(item, "Video"), a = tem(item, "Audio"); if (a && v === false) return "som"; return v && a === false ? "imagem" : "video"; }
  // O texto e o do proprio Premiere, feito pelo comando de menu dele, que a DLL manda. Ele nasce na agulha, na faixa livre mais baixa; com
  // algo selecionado entraria como mais uma camada do que esta selecionado.
  var texto = null;
  function antesDoTexto(d) {
    var s = aberta(), f = d.faixa === undefined || d.faixa === null ? null : num(d.faixa), q = num(s.timebase), ini = num(d.quadro) >= 0 && d.quadro !== null ? encosta(s, Math.round(num(d.quadro)) * q, f, num(d.folga)) : num(s.getPlayerPosition().ticks), l = s.getSelection(), t;
    for (t = 0; l && t < l.length; t++) l[t].setSelected(false, false);
    texto = { seq: s.sequenceID, ini: ini, f: f, era: [] };
    for (t = 0; t < s.videoTracks.numTracks; t++) texto.era[t] = !!clipeEm(s.videoTracks[t], ini, s);
    s.setPlayerPosition(String(ini));
    return "{\"ok\":true}";
  }
  function depoisDoTexto() {
    var s = aberta(), ts = s.videoTracks, q = num(s.timebase), v = -1, a, t, c, i, x, l, ini, cabem, fim;
    if (!texto || s.sequenceID !== texto.seq) throw new Error("A sequ\u00eancia mudou no meio");
    ini = texto.ini;
    for (t = 0; t < ts.numTracks && v < 0; t++) if (!texto.era[t] && clipeEm(ts[t], ini, s)) v = t;
    if (v < 0) return "{\"ok\":true,\"postos\":0}";
    c = clipeEm(ts[v], ini, s); ini = num(c.start.ticks); a = texto.f !== null && texto.f >= 0 && texto.f < ts.numTracks ? texto.f : v;
    cabem = Infinity;
    if (a !== v) { cabem = travada(ts[a]) ? 0 : cabe(ts[a], ini); if (!(cabem >= q)) a = v; }
    if (a === v) { i = desde(ts[v].clips, ini + 1); cabem = i < ts[v].clips.numItems ? num(ts[v].clips[i].start.ticks) - ini : Infinity; }
    fim = ini + Math.min(Math.round(5 * TICKS / q) * q, cabem);
    if (num(c.end.ticks) > fim) c.end = tempo(fim);
    if (a !== v) {
      app.enableQE(); l = qe.project.getActiveSequence().getVideoTrackAt(v);
      for (i = 0; i < l.numItems; i++) { x = l.getItemAt(i); if (x && String(x.type) !== "Empty" && num(x.start.ticks) === ini) break; x = null; }
      // O tempo aqui e quanto anda, e nao para onde vai.
      if (x) x.moveToTrack(a - v, 0, "00:00:00:00", false);
      c = clipeEm(ts[a], ini, s) || clipeEm(ts[v], ini, s);
    }
    if (c && num(c.end.ticks) < fim) c.end = tempo(fim);
    if (c) c.setSelected(true, true);
    texto = null;
    return "{\"ok\":true,\"postos\":1}";
  }
  function por(d) {
    var s = aberta(), falhas = [], novos = [], ids = [], i, x, b, c, l, n, f = d.faixa === undefined || d.faixa === null ? null : num(d.faixa), ini = num(d.quadro) >= 0 && d.quadro !== null ? Math.round(num(d.quadro)) * num(s.timebase) : num(s.getPlayerPosition().ticks);
    if (num(d.quadro) >= 0) ini = encosta(s, ini, f, num(d.folga));
    n = d.o === "arquivos" ? d.itens.length : 1;
    for (i = 0; i < n; i++) {
      c = null; x = null;
      try {
        if (d.o === "arquivos") { x = traz(d.itens[i].f); if (x && d.nome) { x.name = d.nome; try { x.setOutPoint(num(x.getInPoint().ticks) / TICKS + 5, 4); } catch (e2) {} } if (x) c = poe(s, x, d.itens[i].tipo === "video" && tem(x, "Audio") === false ? "imagem" : d.itens[i].tipo, ini, f); }
        else if (d.o === "item") { x = porId(app.project.rootItem, String(d.id)); if (x) c = poe(s, x, tipoDe(x), ini, f); }
        else { x = criado(s, d); b = x && d.baixo ? debaixo(s, ini, f) : null; if (b) c = cobre(s, x, b); else if (x) c = poe(s, x, "imagem", ini, f); }
      } catch (e) { if (n === 1) throw e; }
      if (c) { novos.push(c); ini = num(c.end.ticks); if (x) ids.push("{\"id\":" + txt(x.nodeId) + ",\"nome\":" + txt(x.name) + "}"); } else falhas.push(i);
    }
    if (novos.length) {
      l = s.getSelection();
      for (i = 0; l && i < l.length; i++) l[i].setSelected(false, false);
      for (i = 0; i < novos.length; i++) novos[i].setSelected(true, i === novos.length - 1);
    }
    return "{\"ok\":true,\"postos\":" + novos.length + ",\"falhas\":[" + falhas.join(",") + "],\"itens\":[" + ids.join(",") + "]}";
  }
  // Uma sequencia nova com tudo igual a aberta, menos o tamanho quando ele vem em d.
  function sequencia(d) {
    var s = aberta(), c = s.getSettings(), era = s.sequenceID, n, i;
    app.enableQE();
    qe.project.newSequence(d.nome, d.modelo);
    n = app.project.activeSequence;
    if (!n || n.sequenceID === era) throw new Error("O Premiere n\u00e3o criou a sequ\u00eancia");
    if (d.w) { c.videoFrameWidth = d.w; c.videoFrameHeight = d.h; c.previewFrameWidth = d.w; c.previewFrameHeight = d.h; }
    // Multicanal (3) nao se copia: as faixas sao as do modelo, estereo, e o som sairia de um lado so.
    i = n.getSettings(); if (num(c.audioChannelType) === 3) { c.audioChannelType = i.audioChannelType; c.audioChannelCount = i.audioChannelCount; }
    n.setSettings(c);
    c = n.getSettings();
    return "{\"ok\":true,\"w\":" + num(c.videoFrameWidth) + ",\"h\":" + num(c.videoFrameHeight) + ",\"tb\":" + num(n.timebase) + "}";
  }
  function projeto() { return "{\"ok\":true,\"caminho\":" + txt((app.project && app.project.path) || "") + "}"; }
  function seguro(f) { return function (d) { try { return f(d || {}); } catch (e) { return "{\"ok\":false,\"erro\":" + txt(e.message || e) + "}"; } }; }
  return { cena: seguro(cena), por: seguro(por), antesDoTexto: seguro(antesDoTexto), depoisDoTexto: seguro(depoisDoTexto), sequencia: seguro(sequencia), projeto: seguro(projeto) };
})();
