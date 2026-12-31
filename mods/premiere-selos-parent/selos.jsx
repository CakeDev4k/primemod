// Onde estao, em quadros, os clipes ligados pelo Parent. ES3 e so ASCII.
$.thresholdSelos = (function () {
  var lugar = {}, varreu = 0, dona = "";  // lugar: em que faixa e posicao cada clipe estava da ultima vez
  function agora() { return new Date().getTime(); }
  function serve(vs, id) {
    var g = lugar["_" + id];
    try { if (g && String(vs[g.v].clips[g.i].nodeId) === id) return vs[g.v].clips[g.i]; } catch (e) {}
    return null;
  }
  // Uma volta so pela timeline, para todos os que mudaram de lugar.
  function varrer(vs) {
    var t, i, cs, n;
    lugar = {};
    for (t = 0; t < vs.numTracks; t++) for (cs = vs[t].clips, n = cs.numItems, i = 0; i < n; i++) lugar["_" + cs[i].nodeId] = { v: t, i: i };
    varreu = agora();
  }
  function onde(d) {
    var s = app.project.activeSequence, r = [], i, c, tb, vs, falta = false, adiou = 0, id;
    if (!s || String(s.sequenceID) !== d.seq) return "{\"ok\":true,\"seq\":\"\"}";
    vs = s.videoTracks; tb = Number(s.timebase);
    if (dona !== d.seq) { dona = d.seq; lugar = {}; varreu = 0; }
    for (i = 0; i < d.ids.length; i++) if (!serve(vs, d.ids[i])) falta = true;
    // Um clipe apagado nunca aparece: procurar por ele a cada pergunta pesaria numa sequencia grande.
    // Procurado ha pouco: quem perguntou volta daqui a pouco.
    if (falta) if (agora() - varreu > 3000 || agora() < varreu) varrer(vs); else adiou = 1;
    for (i = 0; i < d.ids.length; i++) {
      id = d.ids[i]; c = serve(vs, id);
      if (c) r.push("[" + i + "," + lugar["_" + id].v + "," + Math.round(Number(c.start.ticks) / tb) + "," + Math.round(Number(c.end.ticks) / tb) + "]");
    }
    return "{\"ok\":true,\"seq\":\"" + s.sequenceID + "\",\"fps\":" + Math.round(254016000000 / tb) + ",\"zero\":" + Math.round(Number(s.zeroPoint || 0) / tb) + ",\"pula\":" + (s.videoDisplayFormat === 102 || s.videoDisplayFormat === 106 ? 1 : 0) + ",\"adiou\":" + adiou + ",\"l\":[" + r.join(",") + "]}";
  }
  return { onde: function (d) { try { return onde(d); } catch (e) { return "{\"ok\":false,\"erro\":\"n\\u00e3o deu para ler os clipes\"}"; } } };
})();
