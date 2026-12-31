// Aninhar como o Pre-compor do After. ES3 e so ASCII. Fica fora do host.jsx: o agente carrega na hora de usar.
//
//  - mover: e o nest do proprio Premiere, do tamanho da sequencia e com tudo dentro. Aqui so nome e abrir.
//  - deixar: o clipe continua na timeline com Movimento, efeitos, opacidade e keyframes. So a origem dele
//    e trocada, por uma sequencia nova do tamanho da midia. A troca e conferida; se algo mudou, volta.
//    Template, texto e varios clipes vao por outro caminho (copiar, preparada, trocada): o arquivo de origem
//    nao tem o que foi escolhido no clipe, entao a sequencia nova sai de uma copia do proprio clipe.
$.thresholdAninhar = (function () {
  var CAPSULA = "AE.ADBE Capsule", A = null;
  function num(v) { return Number(v); }
  function tempo(t) { var x = new Time(); x.ticks = String(Math.round(t)); return x; }
  function sequencia() { var s = app.project && app.project.activeSequence; if (!s) throw new Error("Abra uma sequ\u00eancia"); return s; }
  function ids() { var r = {}, q = app.project.sequences, i; for (i = 0; i < q.numSequences; i++) r[String(q[i].sequenceID)] = 1; return r; }
  function nova(antes) { var q = app.project.sequences, i, m = null, n = -1, v;
    // Se houver mais de uma, a mais nova.
    for (i = 0; i < q.numSequences; i++) if (!antes[String(q[i].sequenceID)]) { v = parseInt(String(q[i].projectItem.nodeId), 16); if (!m || v > n) { m = q[i]; n = v; } }
    return m;
  }
  function videos(s) { var l = s.getSelection(), r = [], i; for (i = 0; l && i < l.length; i++) if (l[i] && l[i].components && String(l[i].mediaType) === "Video") r.push(l[i]); return r; }
  // O proximo numero, como o Premiere conta. O prefixo vem do dicionario dele.
  function sugestao(p) {
    var q = app.project.sequences, i, n = 0, t;
    for (i = 0; i < q.numSequences; i++) { t = String(q[i].name); if (t.indexOf(p) === 0 && /^\d+$/.test(t.substr(p.length))) n = Math.max(n, num(t.substr(p.length))); }
    return p + (n < 9 ? "0" : "") + (n + 1);
  }
  function tamanho(c) {
    var it = c.projectItem, i, q, x;
    if (!it) return null;
    if (it.isSequence()) for (q = app.project.sequences, i = 0; i < q.numSequences; i++) if (String(q[i].projectItem.nodeId) === String(it.nodeId)) return { w: num(q[i].frameSizeHorizontal), h: num(q[i].frameSizeVertical), p: 1 };
    x = /VideoInfo(?:>|=")\s*(\d+)\s*x\s*(\d+)\s*(?:\(([\d.,]+)\))?/.exec(String(it.getProjectMetadata()));
    return x ? { w: num(x[1]), h: num(x[2]), p: x[3] ? num(x[3].replace(",", ".")) : 1 } : null;
  }
  function doTamanho(c, s) { return tamanho(c) || { w: num(s.frameSizeHorizontal), h: num(s.frameSizeVertical), p: 1 }; }
  function templo(c) { return !!(c.isMGT && c.isMGT()) || !c.projectItem; }
  function movimento(c) { var i; for (i = 0; i < c.components.numItems; i++) if (String(c.components[i].matchName) === "AE.ADBE Motion") return c.components[i].properties; return null; }
  function valores(p) { var r = [], i, v; for (i = 0; i < p.numItems; i++) { try { if (p[i].isTimeVarying()) return ""; v = String(p[i].getValue()); } catch (e) { v = "?"; } r.push(v); } return r.join("|"); }
  // Varios clipes viram um so. O Movimento fica no clipe de fora, e por isso tem de ser o mesmo em todos;
  // os efeitos e a opacidade de cada um vao para dentro.
  function impedeVarios(l, s) {
    var i, t = doTamanho(l[0], s), m = movimento(l[0]), r = m ? valores(m) : "", x;
    for (i = 0; i < l.length; i++) {
      x = doTamanho(l[i], s);
      if (x.w !== t.w || x.h !== t.h) return "Os clipes t\u00eam tamanhos diferentes";
      m = movimento(l[i]);
      if (!r || !m || valores(m) !== r) return "Os clipes t\u00eam Movimento diferente, ou com keyframes";
    }
    return "";
  }
  function trilha(s, c) { var t, i, x; for (t = 0; t < s.videoTracks.numTracks; t++) for (x = s.videoTracks[t].clips, i = 0; i < x.numItems; i++) if (String(x[i].nodeId) === String(c.nodeId)) return t; return -1; }
  // Por que "deixar" nao serve para a selecao. Vazio: serve.
  function impede(l, s) {
    var i, t;
    if (!l.length) return "Selecione um clipe de v\u00eddeo";
    for (i = 0; i < l.length; i++) {
      if (l[i].isAdjustmentLayer && l[i].isAdjustmentLayer()) return "N\u00e3o funciona com camada de ajuste";
      if ((l.length > 1 || templo(l[i])) && (num(l[i].getSpeed()) !== 1 || num(l[i].isSpeedReversed()))) return "Aqui n\u00e3o funciona com a velocidade alterada";
    }
    t = doTamanho(l[0], s);
    if (t.w < 10 || t.h < 10 || t.w > 10240 || t.h > 10240) return "O Premiere n\u00e3o aceita uma sequ\u00eancia de " + t.w + "x" + t.h;
    return l.length > 1 ? impedeVarios(l, s) : "";
  }

  // solto: para comparar depois de o corte passar a contar de outro ponto. Os keyframes contam do comeco do
  // clipe, e os controles do template ficam de fora, porque vao para dentro.
  function tempos(k, de) { var r = [], i; for (i = 0; i < k.length; i++) r.push(de === null ? k[i].ticks : Math.round((num(k[i].ticks) - de) / 254016000)); return r.join("/"); }
  function retrato(c, solto) {
    var de = solto ? num(c.inPoint.ticks) : null, r = solto ? [c.start.ticks, c.end.ticks, c.getSpeed()] : [c.start.ticks, c.end.ticks, c.inPoint.ticks, c.outPoint.ticks, c.getSpeed(), c.isSpeedReversed()], i, j, k, p, x;
    for (i = 0; i < c.components.numItems; i++) {
      x = c.components[i];
      if (solto && String(x.matchName) === CAPSULA) continue;
      r.push(String(x.matchName));
      for (j = 0; j < x.properties.numItems; j++) {
        p = x.properties[j];
        try { k = p.isTimeVarying() && p.getKeys(); r.push(k && k.length ? "k" + tempos(k, de) : String(p.getValue())); } catch (e) { r.push("?"); }
      }
    }
    return r;
  }
  // Os parenteses fazem falta: o ExtendScript le a ? b : c ? d : e da esquerda para a direita.
  function mudou(a, b, solto) { var i; if (a.length !== b.length) return "a lista de efeitos"; for (i = 0; i < a.length; i++) if (String(a[i]) !== String(b[i])) return i < (solto ? 2 : 4) ? "o corte" : (i < (solto ? 3 : 6) ? "a velocidade" : "um efeito"); return ""; }
  function pasta(item) {
    var fila = [app.project.rootItem], b, i;
    while (fila.length) { b = fila.shift(); for (i = 0; i < b.children.numItems; i++) { if (String(b.children[i].nodeId) === String(item.nodeId)) return b; if (num(b.children[i].type) === 2) fila.push(b.children[i]); } }
    return app.project.rootItem;
  }
  function primeiro(s) { for (var v = 0; v < s.videoTracks.numTracks; v++) if (s.videoTracks[v].clips.numItems) return s.videoTracks[v].clips[0]; return null; }

  // As marcas de In e Out do item no projeto. Soltar devolve a funcao que as poe de volta.
  function soltar(it) {
    var a = it.getInPoint(), b = it.getOutPoint(), x, y;
    it.clearInPoint(); it.clearOutPoint(); x = it.getInPoint().ticks !== a.ticks; y = it.getOutPoint().ticks !== b.ticks;
    return function () { if (!x && !y && it.getInPoint().ticks === a.ticks) return; it.clearInPoint(); it.clearOutPoint(); if (x) it.setInPoint(a.seconds, 4); if (y) it.setOutPoint(b.seconds, 4); };
  }
  // Ao trocar a origem, o Premiere recomeca o clipe no In marcado do item novo, ou no zero se nao houver.
  // Por isso o In do corte e marcado antes, e as marcas da pessoa voltam depois.
  // Cada marca e um Ctrl+Z a mais: a sequencia nova, que ainda nao tem nenhuma, so ganha uma e a perde.
  function trocar(c, it, ini, novo) { var volta = novo ? function () { it.clearInPoint(); } : soltar(it); try { it.setInPoint(ini, 4); c.projectItem = it; } finally { volta(); } }

  // Com tone map ou compressao de gamut, o transparente de uma sequencia aninhada pode virar preto.
  function ajustar(n, t) {
    var g = n.getSettings(), igual = num(n.frameSizeHorizontal) === t.w && num(n.frameSizeVertical) === t.h;
    if (igual && !g.autoToneMapEnabled && !g.autoInputGamutCompressionEnabled) return;
    if (g.autoToneMapEnabled) g.autoToneMapEnabled = false;
    if (g.autoInputGamutCompressionEnabled) g.autoInputGamutCompressionEnabled = false;
    if (!igual) { g.videoFrameWidth = t.w; g.videoFrameHeight = t.h; g.previewFrameWidth = t.w; g.previewFrameHeight = t.h; }
    n.setSettings(g);
    if (num(n.frameSizeHorizontal) !== t.w || num(n.frameSizeVertical) !== t.h) throw new Error("O Premiere recusou o tamanho " + t.w + "x" + t.h);
  }

  function deixar(q) {
    var s = sequencia(), l = videos(s), nao = impede(l, s), c = l[0], item, antes, t, n, d, era, erro = "", falta, nome, ini, volta;
    if (nao) throw new Error(nao);
    // soDireto: no Mac nao ha a janela nativa que da os comandos de menu da copia.
    if (templo(c) && q.soDireto) throw new Error("Texto e template s\u00f3 com o Nest do pr\u00f3prio Premiere");
    if (templo(c)) return copiar(q, s, c);
    item = c.projectItem; t = tamanho(c); era = retrato(c); antes = ids(); nome = q.nome || sugestao(q.prefixo);
    ini = c.inPoint.seconds;
    // Com In e Out marcados no item, a sequencia nova sairia so com aquele trecho, e o corte apontaria para outro lugar.
    volta = soltar(item);
    try { app.project.createNewSequenceFromClips(nome, [item], pasta(s.projectItem)); } finally { volta(); }
    n = nova(antes);
    if (!n) throw new Error("O Premiere n\u00e3o criou a sequ\u00eancia");
    try {
      if (String(n.name) !== nome) n.projectItem.name = nome;
      d = primeiro(n);
      if (!d) throw new Error("A sequ\u00eancia nova ficou vazia");
      ajustar(n, t);
      // Imagem parada comeca em 1 h, e tanto faz. Video tem de comecar do zero, senao o tempo de dentro nao bate.
      if (num(d.inPoint.ticks) && d.inPoint.seconds !== 3600) throw new Error("A origem n\u00e3o come\u00e7a do zero");
      // O corte do clipe conta a partir do comeco da origem. Imagem parada pode comecar em 1 h: ela e esticada ate la.
      falta = num(c.outPoint.ticks) - num(d.end.ticks);
      if (falta > 0) { $.thresholdMods.porFim(n, d, num(c.outPoint.ticks)); if (num(d.end.ticks) < num(c.outPoint.ticks) - num(n.timebase)) throw new Error("A origem \u00e9 mais curta que o clipe");
        // Esticar nao acerta a saida, e a copia desta sequencia (Desfazer nest) sairia com ela antes da entrada.
        if (d.outPoint) $.thresholdMods.porSaida(d, num(d.inPoint.ticks) + num(d.end.ticks) - num(d.start.ticks)); }
      trocar(c, n.projectItem, ini, true);
      if (String(c.projectItem.nodeId) !== String(n.projectItem.nodeId)) erro = "O Premiere n\u00e3o trocou a origem do clipe";
      else if ((erro = mudou(era, retrato(c)))) erro = "A troca mudaria " + erro + " do clipe";
    } catch (e) { erro = String(e.message || e); }
    if (erro) {
      if (String(c.projectItem.nodeId) !== String(item.nodeId)) trocar(c, item, ini);
      app.project.openSequence(s.sequenceID);
      if (String(c.projectItem.nodeId) === String(item.nodeId)) app.project.deleteSequence(n);
      if (mudou(era, retrato(c))) erro += ". Confira o clipe: ele n\u00e3o voltou igual";
      throw new Error(erro);
    }
    if (!q.abrir) { n.close(); app.project.openSequence(s.sequenceID); }
    else app.project.openSequence(n.sequenceID);
    return { nome: nome, w: t.w, h: t.h };
  }
  // ---- o caminho da copia, em tres passos. Entre eles, a janela nativa da um comando de menu do Premiere:
  // copiar -> "Make Subsequence" -> preparada -> "Replace With Clip, From Source Monitor" -> trocada
  function copiar(q, s, c) {
    app.enableQE();
    A = { s: s, c: c, v: trilha(s, c), t: doTamanho(c, s), antes: ids(), nome: q.nome || sugestao(q.prefixo), abrir: q.abrir, de: s.getInPoint(), ate: s.getOutPoint(), n: null, era: retrato(c, true), limpou: false, un: -1 };
    // Com In e Out marcados, o comando copiaria aquele trecho, e nao a selecao.
    if (num(A.de) > -1000 || num(A.ate) > 0) { A.limpou = true; s.setInPoint(-400000); s.setOutPoint(-400000); }
    return { copia: true };
  }
  function devolverMarcas() { if (A && A.limpou) { A.limpou = false; if (num(A.de) > -1000) A.s.setInPoint(num(A.de)); if (num(A.ate) > 0) A.s.setOutPoint(num(A.ate)); } }
  function zerar(p, z) { for (var j = 0; j < z.length && j < p.numItems; j++) { if (p[j].isTimeVarying()) p[j].setTimeVarying(false); if (String(p[j].getValue()) !== String(z[j])) p[j].setValue(z[j], true); } }
  // Movimento e opacidade de um clipe recem posto na timeline.
  var PARADO = [[0.5, 0.5], 100, 100, true, 0, [0.5, 0.5], 0, 0, 0, 0, 0], CHEIA = [100, 18];
  // Dentro fica so o que o template desenha: Movimento, opacidade e efeitos continuam no clipe de fora.
  function limpar(c, q) {
    var i, m;
    for (i = q.numComponents - 1; i >= 0; i--) { m = String(q.getComponentAt(i).matchName); if (m !== CAPSULA && m !== "AE.ADBE Motion" && m !== "AE.ADBE Opacity") q.getComponentAt(i).remove(); }
    for (i = 0; i < c.components.numItems; i++) {
      m = String(c.components[i].matchName);
      if (m === "AE.ADBE Motion") zerar(c.components[i].properties, PARADO);
      else if (m === "AE.ADBE Opacity") zerar(c.components[i].properties, CHEIA);
      else if (m !== CAPSULA) throw new Error("O Premiere n\u00e3o tirou os efeitos da c\u00f3pia");
    }
  }
  function dentro(n) { var t, i, x, v = []; for (t = 0; t < n.videoTracks.numTracks; t++) for (x = n.videoTracks[t].clips, i = 0; i < x.numItems; i++) v.push({ v: t, c: x[i] }); return v; }
  // O mesmo clipe na outra API, que e a que tira efeitos.
  function naQE(v, c) { var x = qe.project.getActiveSequence().getVideoTrackAt(v), i, k; for (i = 0; i < x.numItems; i++) { k = x.getItemAt(i); if (String(k.type) === "Clip" && Math.abs(num(k.start.ticks) - num(c.start.ticks)) < 1000) return k; } throw new Error("O Premiere n\u00e3o achou o clipe"); }
  function preparada() {
    var n = nova(A.antes), t, i, x, v;
    if (!n) return { espera: true };
    A.n = n; devolverMarcas();
    if (String(n.name) !== A.nome) n.projectItem.name = A.nome;
    for (t = 0; t < n.audioTracks.numTracks; t++) for (x = n.audioTracks[t].clips, i = x.numItems - 1; i >= 0; i--) x[i].remove(false, false);
    v = dentro(n);
    if (v.length !== 1) throw new Error("O Premiere copiou " + v.length + " clipes em vez de um");
    // O comando copia o que estiver selecionado na hora: se a pessoa clicou em outro clipe, e ele que veio.
    if (String(v[0].c.name) !== String(A.c.name) || Math.abs(num(v[0].c.end.ticks) - num(v[0].c.start.ticks) - num(A.era[1]) + num(A.era[0])) > num(A.s.timebase)) throw new Error("A sele\u00e7\u00e3o mudou");
    ajustar(n, A.t);
    app.project.openSequence(n.sequenceID);
    limpar(v[0].c, naQE(v[0].v, v[0].c));
    app.project.openSequence(A.s.sequenceID);
    A.fonte = app.sourceMonitor.getProjectItem ? app.sourceMonitor.getProjectItem() : null;
    if (!app.sourceMonitor.openProjectItem(n.projectItem)) throw new Error("O Premiere n\u00e3o abriu a c\u00f3pia no monitor de origem");
    escolher([A.c]);
    A.un = num(qe.project.undoStackIndex());
    return { pronta: true };
  }
  function escolher(l) { var x = A.s.getSelection() || [], i; for (i = x.length - 1; i >= 0; i--) if (x[i]) x[i].setSelected(false, true); for (i = 0; i < l.length; i++) l[i].setSelected(true, true); }
  function achar() { var x = A.s.videoTracks[A.v].clips, i; for (i = 0; i < x.numItems; i++) if (String(x[i].start.ticks) === String(A.era[0])) return x[i]; return null; }
  function trocada() {
    var c = achar(), q, i, d;
    if (!c || !c.projectItem || String(c.projectItem.nodeId) !== String(A.n.projectItem.nodeId)) return { espera: true };
    q = naQE(A.v, c);
    for (i = q.numComponents - 1; i >= 0; i--) if (String(q.getComponentAt(i).matchName) === CAPSULA) q.getComponentAt(i).remove();
    d = mudou(A.era, retrato(achar(), true), true);
    if (d) throw new Error("A troca mudaria " + d + " do clipe");
    d = { nome: A.nome, w: A.t.w, h: A.t.h };
    monitor();
    app.project.openSequence(A.s.sequenceID);
    return d;
  }
  // Depois de o foco voltar para a timeline: antes disso, abrir uma sequencia nao a poe na frente.
  function terminar() { if (A && A.abrir) app.project.openSequence(A.n.sequenceID); A = null; return {}; }
  function monitor() { try { if (A.fonte) app.sourceMonitor.openProjectItem(A.fonte); else app.sourceMonitor.closeClip(); } catch (e) {} }
  // Desfaz ate o historico voltar a un. Se o numero nao anda, para: com ele travado, repetir apagaria o trabalho da pessoa.
  function desfazerAte(un, max) { var i, h = num(qe.project.undoStackIndex()), x; for (i = 0; i < max && h > un; i++) { qe.project.undo(); x = num(qe.project.undoStackIndex()); if (x >= h) return; h = x; } }
  function emUso(s, n) { var t, i, x; for (t = 0; t < s.videoTracks.numTracks; t++) for (x = s.videoTracks[t].clips, i = 0; i < x.numItems; i++) if (x[i].projectItem && String(x[i].projectItem.nodeId) === String(n.projectItem.nodeId)) return true; return false; }
  // Volta tudo: desfaz o que foi feito no clipe e tira a sequencia nova.
  function desistir() {
    if (!A) return {};
    devolverMarcas();
    app.project.openSequence(A.s.sequenceID);
    if (A.un >= 0) desfazerAte(A.un, 40);
    if (A.un >= 0) monitor();
    A.n = A.n || nova(A.antes);
    // Se o desfazer nao pegou, o clipe da pessoa ainda usa a sequencia nova: apagar levaria ele junto.
    if (A.n && !emUso(A.s, A.n)) app.project.deleteSequence(A.n);
    app.project.openSequence(A.s.sequenceID);
    A = null;
    return {};
  }
  // ---- varios clipes: quem aninha e o proprio Premiere. Esticar um clipe por script nao entra no Ctrl+Z, e
  // desfazer deixaria um por cima dos outros. Aqui o quadro encolhe para a midia e o Movimento passa para fora.
  var B = null;
  function anotar(l, s) {
    var p = movimento(l[0]), i;
    app.enableQE();
    B = { s: s, t: doTamanho(l[0], s), k: l.length, m: [], un: num(qe.project.undoStackIndex()) };
    for (i = 0; i < PARADO.length && i < p.numItems; i++) B.m.push(p[i].getValue());
  }
  function juntar(q) {
    var n = nova(q.antes), v, i, t, x, c = null;
    if (!B) throw new Error("A sele\u00e7\u00e3o mudou");
    if (!n) return { espera: true };
    for (t = 0; t < B.s.videoTracks.numTracks && !c; t++) for (x = B.s.videoTracks[t].clips, i = 0; i < x.numItems; i++) if (x[i].projectItem && String(x[i].projectItem.nodeId) === String(n.projectItem.nodeId)) c = x[i];
    if (!c) return { espera: true };
    try {
      if (q.nome && String(n.name) !== q.nome) n.projectItem.name = q.nome;
      v = dentro(n);
      if (v.length !== B.k) throw new Error("O Premiere aninhou " + v.length + " clipes em vez de " + B.k);
      ajustar(n, B.t);
      for (i = 0; i < v.length; i++) zerar(movimento(v[i].c), PARADO);
      zerar(movimento(c), B.m);
      if (valores(movimento(c)).split("|").slice(0, B.m.length).join("|") !== B.m.join("|")) throw new Error("O Movimento n\u00e3o passou igual");
    } catch (e) {
      desfazerAte(B.un, 80);
      B = null;
      throw e;
    }
    i = { nome: String(n.name), w: B.t.w, h: B.t.h };
    B = null;
    if (q.abrir) app.project.openSequence(n.sequenceID);
    return i;
  }
  // O Premiere ja aninhou. Sem sequencia nova, a pessoa cancelou ou ele ainda nao terminou.
  function mover(q) {
    var n = nova(q.antes);
    if (!n) return { espera: true };
    if (q.nome && String(n.name) !== q.nome) n.projectItem.name = q.nome;
    if (q.abrir) app.project.openSequence(n.sequenceID);
    return { nome: String(n.name) };
  }
  function estado(q) {
    var s = sequencia(), l = videos(s), nao = impede(l, s);
    B = null;
    if (l.length > 1 && !nao) anotar(l, s);
    return { ids: ids(), varios: B ? 1 : 0, clipe: l.length ? String(l[0].name) + (l.length > 1 ? " +" + (l.length - 1) : "") : "", impede: nao, nome: sugestao(q.prefixo) };
  }
  function avisar(q) { app.setSDKEventMessage(String(q.texto), "warning"); return {}; }
  function publica(f) {
    return function (q) {
      var r, i, j, a, p = [], v;
      try { r = f(q || {}) || {}; r.ok = true; } catch (e) { r = { ok: false, erro: String(e.message || e) }; }
      function t(x) { return "\"" + String(x).replace(/[\\"]/g, "\\$&").replace(/[\x00-\x1f\x7f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + "\""; }
      for (i in r) { v = r[i]; if (i === "ids") { a = []; for (j in v) a.push(t(j) + ":1"); v = "{" + a.join(",") + "}"; } else v = typeof v === "string" ? t(v) : String(v); p.push(t(i) + ":" + v); }
      return "{" + p.join(",") + "}";
    };
  }
  return { estado: publica(estado), deixar: publica(deixar), mover: publica(mover), preparada: publica(preparada), trocada: publica(trocada), terminar: publica(terminar), juntar: publica(juntar), desistir: publica(desistir), avisar: publica(avisar) };
})();
