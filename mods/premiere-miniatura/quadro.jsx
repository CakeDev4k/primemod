// Grava um quadro da sequencia aberta, como o Premiere mostra, sem mexer na agulha. ES3 e so ASCII.
$.thresholdMiniaturaQuadro = (function () {
  function dois(n) { return (n < 10 ? "0" : "") + n; }
  function codigo(s, quadro) {
    var tb = Number(s.timebase), t = quadro * tb + (Number(s.zeroPoint) || 0), v, um, fps, q, g;
    try {
      v = new Time(); um = new Time();
      v.ticks = String(t); um.ticks = String(tb);
      g = v.getFormatted(um, s.videoDisplayFormat);
      if (/^\d+[:;]\d\d[:;]\d\d[:;]\d+$/.test(g)) return g;
    } catch (e) {}
    fps = Math.max(1, Math.round(254016000000 / tb)); q = Math.round(t / tb);
    return dois(Math.floor(q / fps / 3600)) + ":" + dois(Math.floor(q / fps / 60) % 60) + ":" + dois(Math.floor(q / fps) % 60) + ":" + dois(q % fps);
  }
  function limpo(t) {
    return String(t).replace(/[\x00-\x1f]/g, " ").replace(/["\\\x7f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); });
  }
  // Os clipes daquele ponto: "faixa|comeco|ultimo quadro|duracao|nome". d.quais: [faixa, lugar nela, comeco em quadros].
  function info(s, d) {
    var r = [], i, a, f, c, tb = Number(s.timebase), ini, fim, zero = Math.round((Number(s.zeroPoint) || 0) / tb);
    for (i = 0; i < d.quais.length; i++) try {
      a = d.quais[i];
      f = a[0] >= 0 ? s.videoTracks[a[0]] : s.audioTracks[-1 - a[0]];
      c = f.clips[a[1]];
      ini = Math.round(Number(c.start.ticks) / tb); fim = Math.round(Number(c.end.ticks) / tb);
      // A lista pode ter envelhecido: clipe em outro lugar nao e o que esta embaixo do mouse.
      if (ini === a[2]) r.push([a[0], codigo(s, ini), codigo(s, fim - 1), codigo(s, fim - ini - zero), limpo(c.name)].join("|"));
    } catch (e) {}
    return "\"tempo\":\"" + codigo(s, d.quadro) + "\",\"clipes\":\"" + r.join("\\n") + "\"";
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
  function tirar(d) {
    var s = app.project.activeSequence, q, p, l, i, f, t;
    app.enableQE();
    q = qe.project.getActiveSequence();
    if (!s || !q || (q.player && q.player.isPlaying)) return "{\"ok\":true,\"arquivo\":\"\"}";
    p = String($.getenv("LOCALAPPDATA")) + "\\ThresholdMods\\" + d.nome;
    // Conforme a versao, a extensao e posta por ele ou nao.
    l = [p + ".jpg", p, p + ".jpg.jpg"];
    limpar(l);
    // O Premiere para enquanto grava o quadro: quem pediu precisa saber por quanto tempo, tambem quando nao deu certo.
    t = new Date().getTime();
    try { q.exportFrameJPEG(codigo(s, d.quadro), p); i = gravado(l, 1500, 100); } catch (e) { i = -1; }
    t = new Date().getTime() - t;
    if (i >= 0) return "{\"ok\":true,\"ms\":" + t + ",\"arquivo\":\"" + d.nome + l[i].slice(p.length) + "\"," + info(s, d) + "}";
    return "{\"ok\":true,\"ms\":" + t + ",\"arquivo\":\"\"}";
  }
  return { tirar: function (d) { try { return tirar(d); } catch (e) { return "{\"ok\":false,\"erro\":\"n\\u00e3o deu para gerar o quadro\"}"; } } };
})();
