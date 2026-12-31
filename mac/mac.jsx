// O que so o painel do Mac pede ao Premiere: no Windows quem faz isto sao as DLLs dos mods. ES3 e so ASCII.
$.thresholdMac = (function () {
  var PUPPET = "AE.THRESHOLD PuppetPrime";
  function txt(v) { return '"' + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + '"'; }
  function json(v) {
    var i, p = [];
    if (v === null || v === undefined) return "null";
    if (typeof v === "number") return isFinite(v) ? String(v) : "null";
    if (typeof v === "boolean") return String(v);
    if (v instanceof Array) { for (i = 0; i < v.length; i++) p.push(json(v[i])); return "[" + p.join(",") + "]"; }
    if (typeof v === "object") { for (i in v) if (v.hasOwnProperty(i)) p.push(txt(i) + ":" + json(v[i])); return "{" + p.join(",") + "}"; }
    return txt(v);
  }
  function publica(f) { return function (q) { try { var r = f(q || {}) || {}; r.ok = true; return json(r); } catch (e) { return json({ ok: false, erro: String(e.message || e) }); } }; }
  function num(v) { return Number(v); }
  function limpo(t) { return String(t).replace(/^\s+|\s+$/g, ""); }
  function tempo(t) { var x = new Time(); x.ticks = String(Math.round(t)); return x; }
  function aberta(id) {
    var s = app.project && app.project.activeSequence;
    if (!s) throw new Error("Abra uma sequ\u00eancia");
    if (id && String(s.sequenceID) !== id) throw new Error("A sequ\u00eancia aberta mudou");
    return s;
  }

  // ------------------------------------------------------------ expressoes
  // As propriedades que aceitam expressao no clipe escolhido, com o endereco que expressoes.jsx (achar) entende: nome do efeito, qual
  // deles, quantos sao, nome da propriedade e o lugar dela. No Windows quem monta isto e a linha do Effect Controls.
  // Cor fica de fora: gravar cor em keyframe precisa do motor.
  function eCor(p) { try { var c = p.getColorValue(); return !!(c && c.length === 4); } catch (e) { return false; } }
  function propriedades() {
    var s = aberta(), sel = s.getSelection(), cs = [], r = [], videos = 0, i, k, j, n, vem, total, x, ps, p, v, nome, iguais, qual;
    for (i = 0; sel && i < sel.length && i < 4; i++) {
      if (String(sel[i].mediaType) === "Video") videos++;
      for (k = 0; sel[i].components && k < sel[i].components.numItems; k++) cs.push({ c: sel[i], k: k, nome: limpo(sel[i].components[k].displayName) });
    }
    if (!cs.length) throw new Error("Selecione um clipe na timeline");
    if (videos > 1 || sel.length > 4) throw new Error("Selecione um clipe s\u00f3");
    for (i = 0; i < cs.length; i++) {
      for (total = 0, vem = 0, n = 0; n < cs.length; n++) if (cs[n].nome === cs[i].nome) { if (n < i) vem++; total++; }
      ps = cs[i].c.components[cs[i].k].properties;
      for (j = 0; j < ps.numItems; j++) {
        p = ps[j]; nome = limpo(p.displayName);
        if (!nome) continue;
        try {
          if (p.areKeyframesSupported && !p.areKeyframesSupported()) continue;
          if (eCor(p)) continue;
          v = p.getValue();
          if (typeof v !== "number" && typeof v !== "boolean" && !(v && typeof v === "object" && v.length === 2)) continue;
          for (iguais = 0, qual = 0, n = 0; n < ps.numItems; n++) if (limpo(ps[n].displayName) === nome) { if (n < j) qual++; iguais++; }
          // achar conta os efeitos do ultimo para o primeiro.
          r.push({ efeito: cs[i].nome, vez: total - 1 - vem, total: total, nome: nome, qual: qual, iguais: iguais, indice: j, mexe: !!p.isTimeVarying() });
        } catch (e) {}
      }
    }
    return { clipe: String(cs[0].c.name), l: r };
  }
  // No lugar da leitura de curvas do motor, so enquanto uma funcao das expressoes roda. Serve para saber se um keyframe mudou; gravar
  // curva nao da, e mac/agente.js recusa antes a expressao que precisaria disso.
  var curvas = {
    pronta: function () { return true; },
    ler: function (p, k) { return { v: p.getValueAtKey(k), modo: 0, a: [0, 0, 0, 0], cru: "" }; },
    gravar: function () { throw new Error("O Mac n\u00e3o grava curva de keyframe"); }
  };
  function comCurvas(f) {
    var m = $.thresholdMods, era = m.curvas;
    m.curvas = curvas;
    try { return f(); } finally { m.curvas = era; }
  }

  // ------------------------------------------------------------ puppet
  // Quais pinos existem e ainda estao com o cronometro desligado: um bit por pino, como puppet.jsx (animar) espera. No Windows o
  // cronometro liga sozinho quando o pino nasce, porque o mod ouve o clique.
  function pinos() {
    var s = aberta(), sel = s.getSelection(), c = null, i, k, ps = null, r = 0, tem = 0;
    for (i = 0; sel && i < sel.length; i++) if (String(sel[i].mediaType) === "Video") { if (c) throw new Error("Selecione um clipe s\u00f3"); c = sel[i]; }
    if (!c) throw new Error("Selecione o clipe do Puppet na timeline");
    for (k = 0; k < c.components.numItems && !ps; k++) if (String(c.components[k].matchName) === PUPPET) ps = c.components[k].properties;
    if (!ps) throw new Error("Este clipe n\u00e3o tem o Puppet");
    for (i = 0; i < 16; i++) if (ps[5 + 3 * i].getValue()) { tem++; if (!ps[3 + 3 * i].isTimeVarying()) r |= 1 << i; }
    return { novos: r, tem: tem };
  }

  // ------------------------------------------------------------ J-Cut e L-Cut
  // Andar com o corte de uma faixa so, como puxar a beirada com o Alt. O Premiere guarda quatro numeros por clipe, e mudar um por script
  // nao acerta os outros: aqui os quatro sao postos e conferidos, e se algum nao ficar, tudo volta.
  function medidas(c) { return { ini: num(c.start.ticks), fim: num(c.end.ticks), de: num(c.inPoint.ticks), ate: num(c.outPoint.ticks) }; }
  function perto(a, b) { return Math.abs(a - b) <= 1000; }
  function certo(c, m) { var a = medidas(c); return perto(a.ini, m.ini) && perto(a.fim, m.fim) && perto(a.de, m.de) && perto(a.ate, m.ate); }
  function por(c, m) {
    for (var i = 0; i < 4 && !certo(c, m); i++) {
      if (!perto(num(c.start.ticks), m.ini)) c.start = tempo(m.ini);
      if (!perto(num(c.end.ticks), m.fim)) c.end = tempo(m.fim);
      if (!perto(num(c.inPoint.ticks), m.de)) c.inPoint = tempo(m.de);
      if (!perto(num(c.outPoint.ticks), m.ate)) c.outPoint = tempo(m.ate);
    }
    return certo(c, m);
  }
  function achar(cs, id) { for (var i = 0; i < cs.numItems; i++) if (String(cs[i].nodeId) === id) return cs[i]; return null; }
  function faixa(s, f) { return f < 0 ? s.audioTracks[-1 - f] : s.videoTracks[f]; }
  function temTransicao(t, em) { try { for (var i = 0; i < t.transitions.numItems; i++) if (num(t.transitions[i].start.ticks) <= em && num(t.transitions[i].end.ticks) >= em) return true; } catch (e) {} return false; }
  // l: [{ faixa, a, b (nodeId), era: [medidas de a, medidas de b], vai: [idem] }]. Encolher primeiro: o outro cresce no lugar que sobrou.
  function aplicar(s, l, qual) {
    var i, x, t, a, b, ok = true;
    for (i = 0; i < l.length; i++) {
      x = l[i]; t = faixa(s, x.faixa).clips; a = achar(t, x.a); b = achar(t, x.b);
      if (!a || !b) { ok = false; continue; }
      if (x[qual][0].fim < medidas(a).fim) ok = por(a, x[qual][0]) && por(b, x[qual][1]) && ok; else ok = por(b, x[qual][1]) && por(a, x[qual][0]) && ok;
    }
    return ok;
  }
  // cortes: [[faixa, quadro]], de cortes.jsx (ver); faixa de audio e negativa. n: quadros, para tras ou para a frente.
  function andar(q) {
    var s = aberta(q.seq), tb = num(s.timebase), l = [], i, j, t, cs, em, a, b, ma, mb, d = q.n * tb;
    for (i = 0; i < q.cortes.length; i++) {
      t = faixa(s, q.cortes[i][0]); cs = t.clips; em = null; a = b = null;
      try { if (t.isLocked()) throw new Error("A faixa est\u00e1 travada"); } catch (e) { if (/travada/.test(String(e.message))) throw e; }
      for (j = 1; j < cs.numItems; j++) if (Math.round(num(cs[j].start.ticks) / tb) === q.cortes[i][1] && num(cs[j - 1].end.ticks) === num(cs[j].start.ticks)) { a = cs[j - 1]; b = cs[j]; em = num(b.start.ticks); break; }
      if (!a) throw new Error("O corte mudou de lugar. Selecione os dois clipes de novo");
      if (temTransicao(t, em)) throw new Error("H\u00e1 uma transi\u00e7\u00e3o neste corte. Tire a transi\u00e7\u00e3o antes");
      if (num(a.getSpeed()) !== 1 || num(b.getSpeed()) !== 1 || a.isSpeedReversed() || b.isSpeedReversed()) throw new Error("S\u00f3 funciona em clipes com a velocidade normal");
      ma = medidas(a); mb = medidas(b);
      if (em + d <= ma.ini || em + d >= mb.fim) throw new Error("O clipe \u00e9 curto demais para andar tanto");
      if (mb.de + d < 0) throw new Error("O segundo clipe n\u00e3o tem sobra no come\u00e7o do arquivo");
      l.push({ faixa: q.cortes[i][0], a: String(a.nodeId), b: String(b.nodeId), era: [ma, mb],
        vai: [{ ini: ma.ini, fim: ma.fim + d, de: ma.de, ate: ma.de + ma.fim + d - ma.ini }, { ini: mb.ini + d, fim: mb.fim, de: mb.de + d, ate: mb.de + mb.fim - mb.ini }] });
    }
    if (!l.length) throw new Error("Selecione os dois clipes de um corte");
    var ok = false, erro = null;
    try { ok = aplicar(s, l, "vai"); } catch (e2) { erro = e2; }
    if (!ok) {
      ok = false;
      try { ok = aplicar(s, l, "era"); } catch (e3) {}
      if (!ok) throw new Error("O Premiere mudou o corte de outro jeito, e n\u00e3o consegui p\u00f4r de volta. Confira os dois clipes");
      throw new Error(erro ? "O Premiere recusou a mudan\u00e7a. Nada mudou" : "O clipe n\u00e3o tem sobra no arquivo para andar tanto. Nada mudou");
    }
    return { antes: l };
  }
  // Volta o ultimo andar, se os clipes ainda estao como ele deixou.
  function voltar(q) {
    var s = aberta(q.seq), i, x, a, b;
    for (i = 0; i < q.antes.length; i++) {
      x = q.antes[i]; a = achar(faixa(s, x.faixa).clips, x.a); b = achar(faixa(s, x.faixa).clips, x.b);
      if (!a || !b || !certo(a, x.vai[0]) || !certo(b, x.vai[1])) throw new Error("O clipe mudou depois disso, e desfazer apagaria a mudan\u00e7a");
    }
    if (!aplicar(s, q.antes, "era")) throw new Error("N\u00e3o consegui p\u00f4r o corte de volta. Confira os dois clipes");
  }
  return { propriedades: publica(propriedades), comCurvas: comCurvas, pinos: publica(pinos), andar: publica(andar), voltar: publica(voltar) };
})();
