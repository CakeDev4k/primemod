// Onde cada clipe da sequencia aberta comeca e termina, em quadros. ES3 e so ASCII.
// Usado pelo Minimapa e pela Miniatura: a copia so muda o nome do objeto, e um teste confere.
$.thresholdMiniatura = (function () {
  var PRAZO = 20;  // ms por chamada: o Premiere para enquanto o script roda
  var lendo = null, contado = null, comQe = false;
  function agora() { return new Date().getTime(); }
  function base(s) { return Number(s.timebase); }
  // O numero do historico, ou NaN se o Premiere nao diz.
  function historico() { try { if (!comQe) { app.enableQE(); comQe = true; } return Number(qe.project.undoStackIndex()); } catch (e) { return NaN; } }
  // Cada faixa contada deixa objetos de script na memoria do Premiere, e isto e perguntado varias vezes por segundo, para sempre.
  // So conta de novo quando o historico anda ou, como ele as vezes trava, a cada 15 s.
  function conta(s, h) {
    var n = [], i, id = String(s.sequenceID), t = agora();
    if (contado && contado.id === id && contado.h === h && t >= contado.em && t - contado.em < 15000) return contado.n;
    for (i = 0; i < s.videoTracks.numTracks; i++) n.push(s.videoTracks[i].clips.numItems);
    n.push("a");
    for (i = 0; i < s.audioTracks.numTracks; i++) n.push(s.audioTracks[i].clips.numItems);
    contado = { id: id, h: h, em: t, n: n.join(".") };
    return contado.n;
  }
  // zero: o quadro em que a regua comeca. pula: 29,97 ou 59,94 com drop frame, em que a regua pula numeros.
  // hora: quando a agulha foi lida; tocando, e com ela que o Minimapa calcula onde a agulha esta entre uma leitura e outra.
  // O resumo muda quando um clipe entra ou sai. Mover um clipe nao muda: disso quem avisa e a DLL, ou hist.
  function estado() {
    var s = app.project.activeSequence, tb, h, n;
    if (!s) return "{\"ok\":true,\"seq\":\"\"}";
    tb = base(s); h = n = historico();
    if (isNaN(h)) n = -1;
    return "{\"ok\":true,\"seq\":\"" + s.sequenceID + "\",\"hora\":" + agora() + ",\"tb\":" + tb + ",\"fps\":" + Math.round(254016000000 / tb) + ",\"agulha\":" + Math.round(Number(s.getPlayerPosition().ticks) / tb) + ",\"fim\":" + Math.round(Number(s.end) / tb) + ",\"zero\":" + Math.round(Number(s.zeroPoint || 0) / tb) + ",\"pula\":" + (s.videoDisplayFormat === 102 || s.videoDisplayFormat === 106 ? 1 : 0) + ",\"hist\":" + n + ",\"conta\":\"" + conta(s, h) + "\"}";
  }
  function comecar() {
    var s = app.project.activeSequence;
    lendo = s ? { s: s, id: String(s.sequenceID), tb: base(s), som: false, t: 0, i: 0, cores: {} } : null;
    return "{\"ok\":true}";
  }
  function cor(p, cores) {
    var n;
    if (!p) return -1;
    n = String(p.nodeId);
    if (cores[n] === undefined) try { cores[n] = p.getColorLabel(); } catch (e) { cores[n] = -1; }
    return cores[n];
  }
  // Um pedaco por vez: "faixa inicio fim cor", com as faixas de audio negativas (A1 e -1).
  function ler() {
    var ini = agora(), l = lendo, r = [], fs, cs, c, falta = false;
    if (l && (!app.project.activeSequence || String(app.project.activeSequence.sequenceID) !== l.id)) return "{\"ok\":true,\"falta\":false,\"trocou\":true,\"texto\":\"\"}";
    while (l) {
      fs = l.som ? l.s.audioTracks : l.s.videoTracks;
      if (l.t >= fs.numTracks) { if (l.som) { lendo = null; break; } l.som = true; l.t = 0; l.i = 0; continue; }
      cs = fs[l.t].clips;
      if (l.i >= cs.numItems) { l.t++; l.i = 0; continue; }
      c = cs[l.i++];
      try { r.push((l.som ? -1 - l.t : l.t) + " " + Math.round(Number(c.start.ticks) / l.tb) + " " + Math.round(Number(c.end.ticks) / l.tb) + " " + cor(c.projectItem, l.cores)); } catch (e) {}
      if (agora() - ini >= PRAZO) { falta = true; break; }
    }
    return "{\"ok\":true,\"falta\":" + falta + ",\"trocou\":false,\"texto\":\"" + r.join("\\n") + (r.length ? "\\n" : "") + "\"}";
  }
  function ir(d) {
    var s = app.project.activeSequence;
    if (s) s.setPlayerPosition(String(Math.max(0, Math.round(d.quadro)) * base(s)));
    return "{\"ok\":true}";
  }
  function seguro(f) { return function (d) { try { return f(d); } catch (e) { return "{\"ok\":false,\"erro\":\"n\\u00e3o deu para ler a sequ\\u00eancia\"}"; } }; }
  return { estado: seguro(estado), comecar: seguro(comecar), ler: seguro(ler), ir: seguro(ir) };
})();
