// Toca de novo se o Premiere parou. ES3 e so ASCII.
$.thresholdTocar = (function () {
  function seguir() {
    app.enableQE();
    var s = qe.project.getActiveSequence(), p = s && s.player;
    if (!p || p.isPlaying) return "{\"ok\":true,\"religou\":false}";
    p.play();
    return "{\"ok\":true,\"religou\":true}";
  }
  return { seguir: function () { try { return seguir(); } catch (e) { return "{\"ok\":false,\"erro\":\"n\\u00e3o deu para continuar tocando\"}"; } } };
})();
