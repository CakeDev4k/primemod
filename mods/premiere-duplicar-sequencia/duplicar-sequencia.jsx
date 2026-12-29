// Duplicar a sequencia aberta. ES3 e so ASCII.
$.thresholdDuplicar = (function () {
  function txt(v) { return '"' + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + '"'; }
  function duplicar(q) {
    var s = app.project && app.project.activeSequence, antes = {}, i, sq = app.project.sequences;
    if (!s) throw new Error("Abra uma sequ\u00eancia.");
    for (i = 0; i < sq.numSequences; i++) antes[String(sq[i].sequenceID)] = 1;
    if (s.clone() === false) throw new Error("O Premiere n\u00e3o duplicou a sequ\u00eancia.");
    for (i = 0; i < sq.numSequences; i++) if (!antes[String(sq[i].sequenceID)]) {
      if (q.abrir) app.project.openSequence(sq[i].sequenceID);
      return String(sq[i].name);
    }
    throw new Error("O Premiere n\u00e3o duplicou a sequ\u00eancia.");
  }
  return { duplicar: function (q) {
    try { return '{"ok":true,"nome":' + txt(duplicar(q || {})) + "}"; }
    catch (e) { return '{"ok":false,"erro":' + txt(e.message || e) + "}"; }
  } };
})();
