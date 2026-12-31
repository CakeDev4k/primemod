// Duplicar o nest escolhido na timeline. ES3 e so ASCII. Fica fora do host.jsx: o agente carrega na hora de usar.
//
// O clipe continua onde esta, com corte, velocidade, efeitos e keyframes. So a origem dele e trocada, por
// uma copia da sequencia. Clipes escolhidos que usam o mesmo nest dividem a mesma copia, e o audio ligado
// vai junto. Se a troca mudar algo no clipe, ele volta para o nest de antes.
$.thresholdNest = (function () {
  function num(v) { return Number(v); }
  function chave(it) { return "_" + String(it.nodeId); }
  function seqs() { var r = {}, q = app.project.sequences, i; for (i = 0; i < q.numSequences; i++) r[chave(q[i].projectItem)] = q[i]; return r; }
  function eNest(c) { var it = c && c.projectItem; try { return !!(it && it.isSequence()); } catch (e) { return false; } }

  // Tudo o que nao pode mudar no clipe.
  function retrato(c) {
    var r = [c.start.ticks, c.end.ticks, c.inPoint.ticks, c.outPoint.ticks, c.getSpeed(), c.isSpeedReversed()], i, j, k, n, p, x;
    for (i = 0; i < c.components.numItems; i++) {
      x = c.components[i];
      r.push(String(x.matchName));
      for (j = 0; j < x.properties.numItems; j++) {
        p = x.properties[j];
        try { k = p.isTimeVarying() && p.getKeys(); if (k && k.length) { for (n = 0; n < k.length; n++) r.push(k[n].ticks + "=" + p.getValueAtKey(k[n])); } else r.push(String(p.getValue())); } catch (e) { r.push("?"); }
      }
    }
    return r.join("|");
  }
  // Ao trocar a origem, o Premiere recomeca o clipe no In marcado do item novo, ou no zero. Por isso o In do
  // corte e marcado antes. Cada marca e um Ctrl+Z a mais: so marca se precisar, uma vez para os clipes com o
  // mesmo In (video e audio ligados), e as marcas que a copia herdou voltam todas no fim, em devolver.
  var marcas = {};
  function marcar(it, ini) {
    var m = marcas[chave(it)], b;
    if (!m) m = marcas[chave(it)] = { it: it, a: it.getInPoint(), agora: num(it.getInPoint().ticks), b: null };
    if (m.agora === num(ini.ticks)) return;
    b = it.getOutPoint();
    if (num(b.ticks) <= num(ini.ticks)) { m.b = b; it.clearOutPoint(); }
    if (num(ini.ticks)) it.setInPoint(ini.seconds, 4); else it.clearInPoint();
    m.agora = num(ini.ticks);
  }
  function devolver() {
    var k, m;
    for (k in marcas) if (marcas.hasOwnProperty(k)) {
      m = marcas[k];
      if (m.agora !== num(m.a.ticks)) { if (num(m.a.ticks)) m.it.setInPoint(m.a.seconds, 4); else m.it.clearInPoint(); }
      if (m.b) m.it.setOutPoint(m.b.seconds, 4);
    }
    marcas = {};
  }
  function trocar(c, it) { marcar(it, c.inPoint); c.projectItem = it; }
  function passar(c, novo) {
    var velho = c.projectItem, era = retrato(c), nome = String(c.name), erro = "";
    try {
      trocar(c, novo);
      if (chave(c.projectItem) !== chave(novo)) erro = "O Premiere n\u00e3o trocou a origem do clipe";
      else if (retrato(c) !== era) erro = "A troca mudaria o corte ou um efeito do clipe";
    } catch (e) { erro = String(e.message || e); }
    if (erro) { if (chave(c.projectItem) !== chave(velho)) trocar(c, velho); throw new Error(erro); }
    // Nome que a pessoa deu ao clipe fica; o que era so o nome do nest acompanha a copia.
    if (nome === String(velho.name)) { if (String(c.name) !== String(novo.name)) c.name = String(novo.name); } else if (String(c.name) !== nome) c.name = nome;
  }

  function copiar(s) {
    var antes = seqs(), k, d;
    if (s.clone() === false) throw new Error("O Premiere n\u00e3o duplicou o nest");
    d = seqs();
    for (k in d) if (d.hasOwnProperty(k) && !antes[k]) return d[k];
    throw new Error("O Premiere n\u00e3o duplicou o nest");
  }
  // feitas: um nest usado em varios lugares ganha uma copia so. Ela entra antes de olhar para dentro.
  function copia(item, feitas, dentro) {
    var k = chave(item), s = feitas[k], q, t, i, j, l, tipos;
    if (s) return s;
    q = seqs()[k];
    if (!q) throw new Error("N\u00e3o achei a sequ\u00eancia deste nest");
    s = feitas[k] = copiar(q); feitas.lista.push(s);
    if (dentro) for (tipos = [s.videoTracks, s.audioTracks], t = 0; t < 2; t++) for (i = 0; i < tipos[t].numTracks; i++) {
      for (l = [], j = 0; j < tipos[t][i].clips.numItems; j++) l.push(tipos[t][i].clips[j]);
      for (j = 0; j < l.length; j++) if (eNest(l[j])) passar(l[j], copia(l[j].projectItem, feitas, true).projectItem);
    }
    return s;
  }
  // Os nests escolhidos, com o audio ou video ligado a cada um.
  function escolhidos(s) {
    var sel = s.getSelection(), r = [], vi = {}, i, j, g;
    function poe(c) { if (eNest(c) && !vi["_" + c.nodeId]) { vi["_" + c.nodeId] = 1; r.push(c); } }
    for (i = 0; sel && i < sel.length; i++) if (eNest(sel[i])) {
      poe(sel[i]);
      try { g = sel[i].getLinkedItems(); } catch (e) { g = null; }
      for (j = 0; g && j < (g.numItems || g.length || 0); j++) if (g[j] && eNest(g[j]) && chave(g[j].projectItem) === chave(sel[i].projectItem)) poe(g[j]);
    }
    return r;
  }

  function duplicar(q) {
    var s = app.project && app.project.activeSequence, feitas = { lista: [] }, prontos = [], l, i, c, k, erro;
    if (!s) throw new Error("Abra uma sequ\u00eancia");
    l = escolhidos(s);
    marcas = {};
    if (!l.length) throw new Error("Selecione um nest na timeline");
    for (i = 0; i < l.length; i++) if (l[i].projectItem.isMulticamClip && l[i].projectItem.isMulticamClip()) throw new Error("N\u00e3o funciona com multic\u00e2mera");
    try {
      for (i = 0; i < l.length; i++) { c = l[i].projectItem; passar(l[i], copia(c, feitas, q.dentro !== false).projectItem); prontos.push([l[i], c]); }
      devolver();
    } catch (e) {
      erro = e;
      // Nada pela metade: os clipes voltam, e so entao as copias saem, da ultima para a primeira.
      // Um que nao volta nao segura os outros; e copia ainda usada por um clipe fica, porque apaga-la tiraria o clipe da timeline.
      for (i = prontos.length - 1; i >= 0; i--) try { passar(prontos[i][0], prontos[i][1]); } catch (e2) {}
      try { devolver(); } catch (e3) {}
      for (c = {}, i = 0; i < l.length; i++) if (l[i].projectItem) c[chave(l[i].projectItem)] = 1;
      for (k = true, i = 0; i < feitas.lista.length; i++) if (c[chave(feitas.lista[i].projectItem)]) k = false;
      for (i = 0; k && i < feitas.lista.length; i++) app.project.deleteSequence(feitas.lista[i]);
    }
    if (String(app.project.activeSequence.sequenceID) !== String(s.sequenceID)) app.project.openSequence(s.sequenceID);
    if (erro) throw erro;
    return { nome: String(l[0].projectItem.name), n: feitas.lista.length, clipes: l.length };
  }
  function txt(v) { return '"' + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + '"'; }
  return { duplicar: function (q) {
    var r;
    try { r = duplicar(q || {}); return '{"ok":true,"nome":' + txt(r.nome) + ',"n":' + r.n + ',"clipes":' + r.clipes + "}"; }
    catch (e) { return '{"ok":false,"erro":' + txt(e.message || e) + "}"; }
  } };
})();
