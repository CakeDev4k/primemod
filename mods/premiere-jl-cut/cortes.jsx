// Os cortes entre clipes selecionados, e os keyframes que acompanham a beirada do clipe. ES3 e so ASCII.
$.thresholdCortes = (function () {
  var MAX = 60, TPS = 254016000000, foto = null;
  function num(x) { return Number(x); }
  function texto(s) { return "\"" + String(s).replace(/["\\\x00-\x1f\x7f-\uffff]/g, " ") + "\""; }
  function seq() { return app.project && app.project.activeSequence; }
  function faixas(s) {
    var r = [], i;
    for (i = 0; i < s.videoTracks.numTracks; i++) r.push([i, s.videoTracks[i].clips]);
    for (i = 0; i < s.audioTracks.numTracks; i++) r.push([-1 - i, s.audioTracks[i].clips]);
    return r;
  }
  // O primeiro clipe que comeca em t ou depois. Os clipes de uma faixa vem em ordem.
  function busca(cs, t) {
    var a = 0, b = cs.numItems, m;
    while (a < b) { m = (a + b) >> 1; if (num(cs[m].start.ticks) < t) a = m + 1; else b = m; }
    return a;
  }
  // "faixa quadro" de cada corte com os dois lados selecionados. Audio e negativo: A1 e -1.
  function ver() {
    var s = seq(), sel, tb, r = [], quem = {}, ts = [], ja = {}, i, j, t, fs, cs, k;
    if (!s) return "\"seq\":\"\"";
    tb = num(s.timebase);
    sel = s.getSelection() || [];
    if (sel.length > 1 && sel.length <= MAX) {
      for (i = 0; i < sel.length; i++) if (sel[i] && sel[i].start) {
        quem[String(sel[i].nodeId)] = 1; t = num(sel[i].start.ticks);
        if (!ja[t]) { ja[t] = 1; ts.push(t); }
      }
      fs = faixas(s);
      for (i = 0; i < fs.length; i++) for (cs = fs[i][1], j = 0; j < ts.length; j++) {
        k = busca(cs, ts[j]);
        if (k < 1 || k >= cs.numItems || num(cs[k].start.ticks) !== ts[j] || num(cs[k - 1].end.ticks) !== ts[j]) continue;
        if (quem[String(cs[k].nodeId)] && quem[String(cs[k - 1].nodeId)]) r.push(fs[i][0] + " " + Math.round(ts[j] / tb));
      }
    }
    return "\"seq\":" + texto(s.sequenceID) + ",\"fps\":" + Math.round(TPS / tb) + ",\"zero\":" + Math.round(num(s.zeroPoint || 0) / tb) + ",\"pula\":" + (s.videoDisplayFormat === 102 || s.videoDisplayFormat === 106 ? 1 : 0) + ",\"cortes\":\"" + r.join("\\n") + "\"";
  }
  function medidas(c) { return { ini: num(c.start.ticks), fim: num(c.end.ticks), de: num(c.inPoint.ticks), ate: num(c.outPoint.ticks) }; }
  // Como estao os clipes com uma beirada perto do quadro em que o mouse apertou.
  function antes(d) {
    var s = seq(), tb, t, folga, fs, i, k, j, c, l = [];
    foto = null;
    if (!s) return "";
    tb = num(s.timebase); t = d.quadro * tb; folga = Math.max(1, d.folga) * tb; fs = faixas(s);
    for (i = 0; i < fs.length; i++) for (k = busca(fs[i][1], t - folga) - 1, j = 0; j < 12 && k < fs[i][1].numItems; j++, k++) {
      if (k < 0) continue;
      c = fs[i][1][k];
      if (num(c.start.ticks) > t + folga) break;
      if (Math.abs(num(c.start.ticks) - t) <= folga || Math.abs(num(c.end.ticks) - t) <= folga) l.push({ faixa: i, id: String(c.nodeId), m: medidas(c) });
    }
    foto = { seq: String(s.sequenceID), l: l };
    return "\"n\":" + l.length;
  }

  // ------------------------------------------------------------ quais keyframes andam
  // ts em ordem. Devolve quantos, do primeiro em diante, sao do comeco do clipe.
  // Tudo antes da metade: a animacao de entrada inteira. Passou da metade: anda junto ate o maior intervalo, se o ultimo ja e
  // da saida; uma animacao que nao para nunca (intervalos parecidos) anda inteira, porque parti-la mudaria o ritmo.
  function doComeco(ts, de, ate) {
    var n = ts.length, meio = (de + ate) / 2, i, g, maior = 0, onde = n, segundo = 0;
    if (!n || ts[0] >= meio) return 0;
    if (ts[n - 1] < de + (ate - de) * 0.85) return n;
    for (i = 1; i < n; i++) { g = ts[i] - ts[i - 1]; if (g > maior) { segundo = maior; maior = g; onde = i; } else if (g > segundo) segundo = g; }
    return n > 2 && maior < segundo * 1.5 ? n : onde;
  }
  function espelho(ts) { var r = [], i; for (i = ts.length - 1; i >= 0; i--) r.push(0 - ts[i]); return r; }
  // Onde cada keyframe fica; null se nada muda. anda: quanto a beirada andou no tempo do arquivo.
  function novos(ts, m, anda, saida) {
    var n, r = [], i;
    if (saida) { r = novos(espelho(ts), { de: -m.ate, ate: -m.de }, -anda, false); return r && espelho(r); }
    n = doComeco(ts, m.de, m.ate);
    if (!n) return null;
    // Encolheu tanto que os do comeco passariam dos outros: vao todos, sem perder nenhum.
    if (n < ts.length && ts[n - 1] + anda >= ts[n]) n = ts.length;
    for (i = 0; i < ts.length; i++) r.push(ts[i] + (i < n ? anda : 0));
    return r;
  }

  // ------------------------------------------------------------ gravar
  function pede(al, t) { var r = al.thAlcas(t), e = /"erro":"([^"]*)"/.exec(r); if (e) throw new Error(e[1]); return r; }
  function lerChave(al, p, k) {
    var v, r, m;
    pede(al, "ler");
    try { v = p.getValueAtKey(k); } finally { r = al.thAlcas("fim"); }
    m = /"modo":(-?\d+).*"alcas":\[([^\]]*)\],"cru":"([^"]*)"/.exec(r);
    return m ? { v: v, modo: num(m[1]), a: m[2].split(","), cru: m[3] } : null;
  }
  function serve(v) { return typeof v === "number" || typeof v === "boolean" || (v && v.length === 2 && isFinite(num(v[0])) && isFinite(num(v[1]))); }
  function tempo(t) { var x = new Time(); x.ticks = String(Math.round(t)); return x; }
  // O Transform do Parent se refaz sozinho; o remapeamento de tempo muda a duracao do clipe.
  function fora(x) {
    var n = String(x.matchName), p = x.properties, v;
    if (/Time ?Remap/i.test(n) || /Time ?Remap/i.test(String(x.displayName))) return true;
    if (n !== "AE.ADBE Geometry2") return false;
    try { if (p[6].isTimeVarying() || p[5].isTimeVarying() || p[5].getValue() !== 0) return false; v = p[6].getValue(); return v >= 10000 && v <= 19999 && v === Math.floor(v); } catch (e) { return false; }
  }
  // Os keyframes desta propriedade sao de uma expressao? l: [propriedade, primeiro, ultimo, quantos] de cada uma (agente.js).
  function deExpressao(l, alvo, ts) {
    var i, j, a, b, n, pontas;
    for (i = 0; l && i < l.length; i++) {
      if (l[i][0] !== alvo) continue;
      a = num(l[i][1]); b = num(l[i][2]); n = 0; pontas = {};
      for (j = 0; j < ts.length; j++) if (ts[j] >= a && ts[j] <= b) { n++; pontas[ts[j]] = 1; }
      if (pontas[a] && pontas[b] && n * 2 >= l[i][3]) return true;
    }
    return false;
  }
  // Tudo se le antes de gravar: um keyframe que o script nao sabe ler (mascara, texto) deixa a propriedade como esta.
  function planejar(al, c, m, anda, saida, faz, exps) {
    var i, j, k, p, ks, ts, nv, l, q, pulou = 0;
    for (i = 0; i < c.components.numItems; i++) {
      if (fora(c.components[i])) continue;
      for (j = 0; j < c.components[i].properties.numItems; j++) {
        p = c.components[i].properties[j];
        try { if (!p.isTimeVarying()) continue; ks = p.getKeys() || []; } catch (e) { continue; }
        if (!ks || !ks.length || ks.length > 2000) continue;
        for (ts = [], k = 0; k < ks.length; k++) ts.push(num(ks[k].ticks));
        if (deExpressao(exps, String(c.components[i].matchName) + "|" + j, ts)) continue;
        nv = novos(ts, m, anda, saida);
        if (!nv) continue;
        for (l = [], k = 0; k < ks.length; k++) if (nv[k] !== ts[k]) {
          q = nv[k] < 0 ? null : lerChave(al, p, ks[k]);
          if (!q || (!q.cru && !serve(q.v))) break;
          l.push({ de: ks[k], era: ts[k], vai: nv[k], q: q });
        }
        if (k < ks.length) { pulou++; continue; }
        if (l.length) faz.push({ p: p, l: l, ts: ts });
      }
    }
    return pulou;
  }
  function gravar(al, f) {
    var i, x, ha = {}, fica = {};
    for (i = 0; i < f.ts.length; i++) ha[f.ts[i]] = 1;
    for (i = 0; i < f.l.length; i++) {
      x = f.l[i]; fica[x.vai] = 1;
      // Em cima de um que existe, tira antes de por: senao o Ctrl+Z apagaria os dois.
      if (ha[x.vai]) f.p.removeKey(tempo(x.vai), false);
      pede(al, "mudar " + x.vai + " " + (x.q.modo === 0 || x.q.modo === 4 ? x.q.modo : 5) + " " + x.q.a.join(" ") + (x.q.cru ? " " + x.q.cru : ""));
      try { f.p.setValueAtKey(x.de, x.q.cru ? 0 : x.q.v, false); } finally { x = al.thAlcas("fim"); }
      if (x === "null") throw new Error("Keyframe recusado");
    }
    for (i = 0; i < f.l.length; i++) if (!fica[f.l[i].era]) f.p.removeKey(f.l[i].de, false);
  }
  // Compara com a foto e leva os keyframes. mudou: 0 quando a edicao ainda nao apareceu, ou nao houve.
  function depois(d) {
    var s = seq(), fs, i, k, c, cs, a, b, al = null, faz = [], mudou = 0, pulou = 0, n = 0, dono = null, nome, guardou = 0, levou = 0, erro = null;
    if (!foto || !s || String(s.sequenceID) !== foto.seq) return "\"mudou\":0,\"n\":0";
    fs = faixas(s);
    for (i = 0; i < foto.l.length; i++) {
      a = foto.l[i]; cs = fs[a.faixa] && fs[a.faixa][1]; c = null;
      if (!cs) continue;
      // O clipe esta perto de onde estava: um dos lados dele nao andou, ou andou pouco.
      for (k = Math.max(0, busca(cs, a.m.ini) - 3); k < cs.numItems && num(cs[k].start.ticks) <= a.m.fim; k++) if (String(cs[k].nodeId) === a.id) { c = cs[k]; break; }
      if (!c) continue;
      b = medidas(c);
      if (b.de === a.m.de && b.ate === a.m.ate) continue;
      mudou++;
      // Os dois lados juntos e a ferramenta Deslizar: ali quem anda e a imagem, e nao a beirada.
      if (b.de !== a.m.de && b.ate !== a.m.ate) continue;
      if (b.de !== a.m.de ? !d.inicio : !d.fim) continue;
      if (!$.thresholdMotor) throw new Error("O motor dos mods nao respondeu");
      if (!al) al = new ExternalObject("lib:" + $.thresholdMotor);
      pulou += planejar(al, c, a.m, b.de !== a.m.de ? b.de - a.m.de : b.ate - a.m.ate, b.de === a.m.de, faz, d.expressoes);
      if (faz.length && !dono) dono = c;
    }
    if (mudou) foto = null;
    if (faz.length) {
      // Um passo so no historico: as gravacoes entram no lugar de uma troca de nome, que volta ao que era.
      nome = String(dono.name);
      try {
        pede(al, "juntar");
        for (i = 0; i < faz.length; i++) { gravar(al, faz[i]); n += faz[i].l.length; }
        guardou = num(al.thAlcas("levar"));
        if (guardou > 0) dono.name = nome + " ";
      } catch (e) { erro = e; }
      levou = num(al.thAlcas("pronto"));
      if (String(dono.name) !== nome) dono.name = nome;
      if (erro) throw erro;
      if (!levou) throw new Error("O Premiere nao aceitou os keyframes. Nada mudou");
    }
    return "\"mudou\":" + mudou + ",\"n\":" + n + ",\"pulou\":" + pulou;
  }
  function publica(f) { return function (d) { try { var r = f(d || {}); return "{\"ok\":true" + (r ? "," + r : "") + "}"; } catch (e) { return "{\"ok\":false,\"erro\":" + texto(e.message || e) + "}"; } }; }
  return { ver: publica(ver), antes: publica(antes), depois: publica(depois), novos: novos };
})();
