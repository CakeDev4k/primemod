// Tira a foto de um clipe sozinho, com o fundo transparente: e assim que se sabe onde o texto esta, porque o Premiere nao conta o tamanho dele.
// As outras faixas de video somem so durante a foto e voltam pelo desfazer, sem deixar passo no historico.
// ES3 e ASCII: o motor de script do Premiere e antigo.
$.thresholdAlinhar = (function () {
  function dois(n) { return (n < 10 ? "0" : "") + n; }
  // O codigo de tempo do quadro, como a sequencia o mostra. O exportFrame so aceita assim.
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
  function fotografar(d) {
    var s = app.project.activeSequence, h, q, vs, t, i, dele = -1, mudos = [], era, p, l, f, qual = -1, erro = null;
    if (!s || String(s.sequenceID) !== d.seq) throw new Error("A sequ\u00eancia aberta mudou");
    app.enableQE();
    q = qe.project.getActiveSequence();
    if (!q || (q.player && q.player.isPlaying)) throw new Error("Pare o v\u00eddeo e tente de novo");
    vs = s.videoTracks;
    for (t = 0; t < vs.numTracks && dele < 0; t++) for (i = 0; i < vs[t].clips.numItems; i++) if (String(vs[t].clips[i].nodeId) === d.id) { dele = t; break; }
    if (dele < 0) throw new Error("Este clipe n\u00e3o est\u00e1 mais na sequ\u00eancia");
    if (vs[dele].isMuted()) return "{\"ok\":true,\"escondida\":true}";
    p = (d.pasta || String($.getenv("LOCALAPPDATA")) + "\\ThresholdMods\\") + d.nome;  // pasta: so no Mac
    l = [p + ".tif", p, p + ".tiff", p + ".tif.tif"];  // conforme a versao, a extensao e posta por ele ou nao
    limpar(l);
    era = Number(qe.project.undoStackIndex());
    try {
      for (t = 0; t < vs.numTracks; t++) if (t !== dele && !vs[t].isMuted()) { mudos.push(t); vs[t].setMute(1); }
      q.exportFrameTIFF(codigo(s, d.quadro), p);
      qual = gravado(l, 5000, 100);  // antes de mostrar as outras faixas de novo
    } catch (e) { erro = e; }
    // So enquanto o numero desce: com ele travado, repetir apagaria o trabalho da pessoa.
    for (i = 0, h = Number(qe.project.undoStackIndex()); i <= mudos.length && h > era; i++) { t = h; qe.project.undo(); h = Number(qe.project.undoStackIndex()); if (h >= t) break; }
    // Versao em que esconder a faixa nao entra no historico, ou o desfazer nao pegou: volta na mao.
    for (i = 0; i < mudos.length; i++) if (vs[mudos[i]].isMuted()) vs[mudos[i]].setMute(0);
    if (erro) throw erro;
    return "{\"ok\":true,\"arquivo\":\"" + (qual < 0 ? "" : d.nome + l[qual].slice(p.length)) + "\"}";
  }
  function publica(f) {
    return function (d) {
      try { return f(d); } catch (e) { return "{\"ok\":false,\"erro\":\"" + String(e.message || e).replace(/["\\\r\n]/g, " ") + "\"}"; }
    };
  }
  return { fotografar: publica(fotografar) };
})();
