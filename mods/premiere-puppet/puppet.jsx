// Poe o efeito Puppet Prime no clipe escolhido. ES3 e so ASCII.
$.thresholdPuppet = (function () {
  var EFEITO = "Puppet Prime", MARCA = "AE.THRESHOLD PuppetPrime";
  function num(x) { return Number(x); }
  function doPuppet(c) {
    var i;
    for (i = 0; i < c.components.numItems; i++) if (String(c.components[i].matchName) === MARCA) return i;
    return -1;
  }
  // O escolhido na timeline; sem nenhum, o mais alto embaixo da agulha.
  function alvo(s) {
    var v, i, c, t = num(s.getPlayerPosition().ticks), achei = null, quantos = 0;
    for (v = s.videoTracks.numTracks - 1; v >= 0; v--) for (i = 0; i < s.videoTracks[v].clips.numItems; i++) {
      c = s.videoTracks[v].clips[i];
      if (c.isSelected()) { quantos++; achei = { v: v, i: i, c: c }; }
    }
    if (quantos > 1) return "varios";
    if (achei) return achei;
    for (v = s.videoTracks.numTracks - 1; v >= 0; v--) {
      if (s.videoTracks[v].isMuted()) continue;
      for (i = 0; i < s.videoTracks[v].clips.numItems; i++) {
        c = s.videoTracks[v].clips[i];
        if (num(c.start.ticks) <= t && num(c.end.ticks) > t) return { v: v, i: i, c: c };
      }
    }
    return null;
  }
  function naQE(s, a) {
    var t, i, k;
    app.enableQE();
    t = qe.project.getActiveSequence().getVideoTrackAt(a.v);
    for (i = 0; i < t.numItems; i++) {
      k = t.getItemAt(i);
      if (String(k.type) === "Clip" && num(k.start.ticks) === num(a.c.start.ticks)) return k;
    }
    return null;
  }
  function ligar() {
    var s = app.project.activeSequence, a, e, q, t;
    if (!s) return { erro: "Abra uma sequencia primeiro" };
    a = alvo(s);
    if (a === "varios") return { erro: "Escolha um clipe so" };
    if (!a) return { erro: "Escolha um clipe de video ou ponha a agulha em cima de um" };
    t = num(s.getPlayerPosition().ticks);
    if (t < num(a.c.start.ticks) || t >= num(a.c.end.ticks)) return { erro: "Ponha a agulha em cima do clipe escolhido" };
    if (!a.c.isSelected()) a.c.setSelected(true, true);
    if (doPuppet(a.c) < 0) {
      q = naQE(s, a);
      e = q && qe.project.getVideoEffectByName(EFEITO);
      if (!e || String(e.name) !== EFEITO) return { erro: "Falta o efeito Puppet Prime. Feche o Premiere e conserte o Puppet no app PrimeMod" };
      q.addVideoEffect(e);
      if (doPuppet(s.videoTracks[a.v].clips[a.i]) < 0) return { erro: "O Premiere nao aceitou o efeito neste clipe" };
      return { novo: 1 };
    }
    return { novo: 0 };
  }
  // O pino nasce com o cronometro ligado e um keyframe na agulha, como no After. novos: um bit por pino.
  // Um lugar usado de novo pode ter keyframes do pino apagado: eles saem.
  function animar(novos, liga) {
    var s = app.project.activeSequence, a = s && alvo(s), k, i, p, v, t, quantos = 0;
    if (!a || a === "varios") return { erro: "Escolha um clipe so" };
    k = doPuppet(a.c);
    if (k < 0) return { erro: "O clipe nao tem o Puppet" };
    t = new Time();
    t.ticks = String(num(s.getPlayerPosition().ticks) - num(a.c.start.ticks) + num(a.c.inPoint.ticks));
    for (i = 0; i < 16; i++) {
      if (!liga || !(novos & (1 << i))) continue;
      p = a.c.components[k].properties[3 + 3 * i];
      if (!a.c.components[k].properties[5 + 3 * i].getValue()) continue;
      v = p.isTimeVarying() ? p.getValueAtTime(t) : p.getValue();
      if (p.isTimeVarying()) { p.setTimeVarying(false); p.setValue(v, false); }
      p.setTimeVarying(true);
      // Com a velocidade mudada a conta do tempo e outra: o primeiro keyframe fica para quando a pessoa puxar o pino.
      if (num(a.c.getSpeed()) === 1 && !a.c.isSpeedReversed()) { p.addKey(t); p.setValueAtKey(t, v, true); }
      quantos++;
    }
    // O Effect Controls so mostra a linha do pino novo (ou tira a do apagado) quando a agulha anda: vai e volta, menos de um quadro.
    v = num(s.getPlayerPosition().ticks);
    s.setPlayerPosition(String(v + 1000));
    s.setPlayerPosition(String(v));
    return { novo: quantos };
  }
  function resposta(f, d, e) {
    var r;
    try { r = f(d, e); } catch (e) { r = { erro: String(e.message || e) }; }
    if (r.erro) return "{\"ok\":false,\"erro\":\"" + r.erro.replace(/["\\\x00-\x1f\x7f-\uffff]/g, " ") + "\"}";
    return "{\"ok\":true,\"novo\":" + r.novo + "}";
  }
  return { ligar: function () { return resposta(ligar); }, animar: function (d) { return resposta(animar, Number(d.novos), !!d.liga); } };
})();
