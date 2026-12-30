// Le e muda o olho das faixas de video da sequencia aberta. ES3 e so ASCII.
$.thresholdSolo = (function () {
  function txt(v) { return '"' + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + '"'; }
  function aberta() { var s = app.project && app.project.activeSequence; if (!s) throw new Error("Abra uma sequ\u00eancia."); return s; }
  function ler(s) { var r = [], i, t = s.videoTracks; for (i = 0; i < t.numTracks; i++) r.push(t[i].isMuted() ? 1 : 0); return r; }
  function resposta(s) { return '{"ok":true,"seq":' + txt(s.sequenceID) + ',"mudas":[' + ler(s).join(",") + "]}"; }
  function seguro(f) { return function (q) { try { return f(q || {}); } catch (e) { return '{"ok":false,"erro":' + txt(e.message || e) + "}"; } }; }
  return {
    ler: seguro(function () { return resposta(aberta()); }),
    // seq: a pessoa pode ter trocado de aba entre um pedido e outro.
    por: seguro(function (q) {
      var s = aberta(), t = s.videoTracks, i, quer;
      if (String(s.sequenceID) !== q.seq) throw new Error("A sequ\u00eancia aberta mudou.");
      for (i = 0; i < t.numTracks && i < q.mudas.length; i++) {
        quer = q.mudas[i] ? 1 : 0;
        if ((t[i].isMuted() ? 1 : 0) !== quer) t[i].setMute(quer);
        if ((t[i].isMuted() ? 1 : 0) !== quer) throw new Error("O Premiere n\u00e3o mudou o olho da V" + (i + 1) + ".");
      }
      return resposta(s);
    })
  };
})();
