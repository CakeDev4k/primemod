// Poe o efeito Text Motion no texto, com os ajustes do preset e os keyframes de In ou Out. ES3 e so ASCII.
// A saida mora num segundo Text Motion: assim ela pode ser diferente da entrada. O continuo mora no da entrada.
$.thresholdTexto = (function () {
  var EFEITO = "Text Motion", MARCA = "AE.THRESHOLD TextMotion";
  // O nome de cada ajuste no painel. Os do efeito nao mudam com o idioma do Premiere.
  var NOMES = { entra: "In", sai: "Out", por: "Animate By", ordem: "Order", atraso: "Stagger", curva: "Easing", saida: "Exit", x: "Position X", y: "Position Y", escala: "Scale", escalaX: "Scale Width",
    giro: "Rotation", giroX: "Rotation X", giroY: "Rotation Y", opacidade: "Opacity", desfoque: "Blur", espaco: "Spread", redemoinho: "Swirl", sorteio: "Randomize", ancora: "Anchor", mascara: "Reveal Mask",
    rastro: "Trail", tinta: "Tint", cor: "Tint Color", ondaY: "Wave", ondaGiro: "Swing", ondaEscala: "Pulse", tremor: "Shake", ritmo: "Speed", onda: "Offset per Item",
    quique: "Bounce Amount", quiqueTipo: "Bounce Type", quiqueRitmo: "Bounce Speed", quiqueCai: "Bounce Decay", quiquePulo: "Bounce Height", quiqueAmassa: "Squash", quiquePos: "Bounce Position", quiqueEsc: "Bounce Scale", quiqueGiro: "Bounce Rotation" };
  var FALTA = "Falta o efeito Text Motion. Feche o Premiere e conserte o Texto animado no app PrimeMod";
  var MENUS = { por: 1, ordem: 1, curva: 1, saida: 1, ancora: 1, quiqueTipo: 1 };  // no script, o menu conta do zero
  function num(x) { return Number(x); }
  function tempo(t) { var r = new Time(); r.ticks = String(Math.round(t)); return r; }
  function sequencia(id) {
    var s = app.project.activeSequence;
    if (!s || String(s.sequenceID) !== id) throw new Error("A sequencia aberta mudou");
    return s;
  }
  function achar(s, id) {
    var v, i, c;
    for (v = 0; v < s.videoTracks.numTracks; v++) for (i = 0; i < s.videoTracks[v].clips.numItems; i++) {
      c = s.videoTracks[v].clips[i];
      if (String(c.nodeId) === id) return { v: v, c: c };
    }
    return null;
  }
  function prop(comp, nome) {
    var i, p = comp.properties;
    for (i = 0; i < p.numItems; i++) if (String(p[i].displayName) === nome) return p[i];
    return null;
  }
  function meus(c) {
    var r = [], i;
    for (i = 0; i < c.components.numItems; i++) if (String(c.components[i].matchName) === MARCA) r.push(c.components[i]);
    return r;
  }
  // O da saida e o que tem Out com keyframe.
  function qual(c, saida) {
    var l = meus(c), i;
    for (i = 0; i < l.length; i++) if (!!prop(l[i], "Out").isTimeVarying() === saida) return l[i];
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
  // Como cada ajuste esta: serve para reconhecer um efeito antes e depois de a lista mudar.
  function retrato(comp) {
    var r = [], i, p = comp.properties;
    for (i = 0; i < p.numItems; i++) r.push(String(p[i].getValue()) + (p[i].isTimeVarying() ? "k" : ""));
    return r.join(";");
  }
  function novo(s, a) {
    var q = naQE(s, a), e = q && qe.project.getVideoEffectByName(EFEITO), antes = meus(a.c), era = antes.length ? retrato(antes[0]) : "", l;
    if (!e || String(e.name) !== EFEITO) throw new Error(FALTA);
    q.addVideoEffect(e);
    l = meus(achar(s, String(a.c.nodeId)).c);
    if (l.length !== antes.length + 1) throw new Error("O Premiere nao aceitou o efeito neste clipe");
    // O 27 poe o novo antes dos outros. Se o primeiro de antes continua em primeiro, esta versao poe no fim.
    return antes.length && retrato(l[0]) === era ? l[l.length - 1] : l[0];
  }
  function difere(p, v) { var a = p.getValue(); return typeof v === "boolean" ? !!a !== v : Math.abs(num(a) - v) > 1e-4; }
  function ajustar(comp, l) {
    var k, p, v;
    for (k in l) {
      if (!l.hasOwnProperty(k) || !(p = prop(comp, NOMES[k]))) continue;
      v = l[k];
      if (k === "cor") { p.setColorValue(255, Math.round(v[0] * 255), Math.round(v[1] * 255), Math.round(v[2] * 255), true); continue; }
      if (MENUS[k]) v--;
      if (p.isTimeVarying()) p.setTimeVarying(false);
      if (difere(p, v)) p.setValue(v, true);
    }
  }
  function chaves(p, t0, t1) {
    var a = tempo(t0), b = tempo(t1);
    if (p.isTimeVarying()) return;  // a pessoa ja acertou o tempo: trocar de preset so troca o jeito
    p.setTimeVarying(true);
    p.addKey(a); p.setValueAtKey(a, 0, true);
    p.addKey(b); p.setValueAtKey(b, 100, true);
  }
  function um(s, id, d) {
    var a = achar(s, id), c, comp, de, ate, dura, saida = d.oque === "sai";
    if (!a) return;
    c = a.c; comp = qual(c, saida) || novo(s, a);
    ajustar(comp, d.ajustes);
    if (d.oque === "continuo") {
      // Sozinho, o efeito recem-posto nao esconde nada: In fica em 100.
      return;
    }
    // Os keyframes contam no tempo do arquivo. A animacao ocupa no maximo metade do clipe.
    de = num(c.inPoint.ticks); ate = de + num(c.end.ticks) - num(c.start.ticks);
    dura = Math.min(d.dura * 254016000000, (ate - de) / 2);
    if (saida) chaves(prop(comp, "Out"), ate - dura, ate - num(s.timebase)); else chaves(prop(comp, "In"), de, de + dura);
  }
  // Mudar um ajuste por script nao cria passo no historico: o Ctrl+Z levaria a animacao inteira junto. O motor dos mods
  // segura as mudancas e as entrega no lugar de uma troca de nome, que volta ao que era. Sem ele, so o Ctrl+Z fica pior.
  function numPasso(c, f) {
    var al, nome = String(c.name), erro = null;
    try { al = new ExternalObject("lib:" + $.thresholdMotor); if (al.thAlcas("juntar").indexOf("\"erro\"") > 0) al = null; } catch (e) { al = null; }
    if (!al) return f();
    try { f(); if (Number(al.thAlcas("levar")) > 0) c.name = nome + " "; } catch (e2) { erro = e2; }
    al.thAlcas("pronto");
    if (String(c.name) !== nome) c.name = nome;
    if (erro) throw erro;
  }
  function por(d) {
    var s = sequencia(d.seq), i, a, velhos = null;
    function todos() { for (var k = 0; k < d.ids.length; k++) um(s, d.ids[k], d); }
    // Efeito novo ja cria o passo dele. Quando so mudam ajustes, o passo e nosso.
    for (i = 0; i < d.ids.length; i++) { a = achar(s, d.ids[i]); if (!a) continue; if (!qual(a.c, d.oque === "sai")) { velhos = null; break; } velhos = a.c; }
    if (velhos) numPasso(velhos, todos); else todos();
  }
  // O bounce vale para a entrada e para a saida do clipe. Texto ainda sem animacao ganha a entrada mais simples: sem ela nao ha chegada.
  function umQuique(s, id, d) {
    var a = achar(s, id), l, i;
    if (!a) return;
    if (d.liga && !qual(a.c, true) && !((l = qual(a.c, false)) && prop(l, "In").isTimeVarying())) um(s, id, { oque: "entra", dura: d.dura, ajustes: d.base });
    l = meus(achar(s, id).c);
    for (i = 0; i < l.length; i++) {
      if (!prop(l[i], NOMES.quique)) throw new Error(FALTA);  // o efeito instalado e de antes do bounce
      ajustar(l[i], d.ajustes);
    }
  }
  function quicar(d) {
    var s = sequencia(d.seq), i, a, velho = null;
    function todos() { for (var k = 0; k < d.ids.length; k++) umQuique(s, d.ids[k], d); }
    for (i = 0; i < d.ids.length; i++) { a = achar(s, d.ids[i]); if (!a) continue; if (!meus(a.c).length) { velho = null; break; } velho = a.c; }
    if (velho) numPasso(velho, todos); else todos();
  }
  function tirar(d) {
    var s = sequencia(d.seq), i, a, q, j;
    for (i = 0; i < d.ids.length; i++) {
      a = achar(s, d.ids[i]); q = a && meus(a.c).length ? naQE(s, a) : null;
      // So o componente do QE sabe sair do clipe.
      for (j = q ? q.numComponents - 1 : -1; j >= 0; j--) if (String(q.getComponentAt(j).matchName) === MARCA) q.getComponentAt(j).remove();
    }
  }
  function publica(f) {
    return function (d) {
      try { f(d); return "{\"ok\":true}"; } catch (e) { return "{\"ok\":false,\"erro\":\"" + String(e.message || e).replace(/["\\\x00-\x1f\x7f-\uffff]/g, " ") + "\"}"; }
    };
  }
  return { por: publica(por), quicar: publica(quicar), tirar: publica(tirar) };
})();
