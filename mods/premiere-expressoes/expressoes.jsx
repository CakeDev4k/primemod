// Le e grava os keyframes das expressoes, em qualquer efeito. ES3 e so ASCII. Tempos sao ticks em texto; valores, listas.
// Cor: vermelho, verde e azul de 0 a 1. Liga/desliga: 0 ou 1.
$.thresholdExpressoes = (function () {
  function txt(v) { return '"' + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + '"'; }
  function json(v) {
    var i, p = [];
    if (v === null || v === undefined) return "null";
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    if (v instanceof Array) { for (i = 0; i < v.length; i++) p.push(json(v[i])); return "[" + p.join(",") + "]"; }
    if (typeof v === "object") { for (i in v) if (v.hasOwnProperty(i)) p.push(txt(i) + ":" + json(v[i])); return "{" + p.join(",") + "}"; }
    return txt(v);
  }
  function publica(f) { return function (q) { try { var r = f(q || {}) || {}; r.ok = true; return json(r); } catch (e) { return json({ ok: false, erro: String(e.message || e) }); } }; }
  function tempo(t) { var x = new Time(); x.ticks = String(t); return x; }
  function limpo(t) { return String(t).replace(/^\s+|\s+$/g, ""); }
  function lista(v) { return v && typeof v === "object" && v.length === 2 ? [Number(v[0]), Number(v[1])] : [Number(v)]; }
  function solto(v, tipo) { if (tipo === "liga") return v[0] >= 0.5; return v.length > 1 ? v : v[0]; }
  function aberta() { var s = app.project && app.project.activeSequence; if (!s) throw new Error("Abra uma sequ\u00eancia"); return s; }
  function motor() { var m = $.thresholdMods && $.thresholdMods.curvas; if (!m || !m.pronta()) throw new Error("O motor do PrimeMod ainda n\u00e3o respondeu. Tente de novo"); return m; }

  // O clipe, guardado entre uma chamada e outra: procurar numa sequencia grande a cada bloco pesa.
  var achei = null;
  function clipe(q) {
    var s = aberta(), g, l, t, i, cl;
    if (String(s.sequenceID) !== q.seq) throw new Error("A sequ\u00eancia aberta mudou");
    try { if (achei && String(achei.nodeId) === q.id) return achei; } catch (e) {}
    for (g = 0; g < 2; g++) for (l = g ? s.audioTracks : s.videoTracks, t = 0; t < l.numTracks; t++) for (cl = l[t].clips, i = 0; i < cl.numItems; i++) if (String(cl[i].nodeId) === q.id) return (achei = cl[i]);
    throw new Error("O clipe sumiu");
  }
  function qual(q) {
    var c = clipe(q).components[q.c], p = c && c.properties[q.p];
    if (!p || String(c.matchName) + "|" + q.p !== q.alvo) throw new Error("Os efeitos do clipe mudaram. Abra a express\u00e3o de novo");
    return p;
  }
  // Ate o 2023 o volume de um clipe se diz animado mesmo sem keyframe nenhum, e a lista deles vem undefined.
  var ANTIGO = parseInt(app.version, 10) < 24;
  function animado(p) { var k; try { return !!p.isTimeVarying() && (!ANTIGO || (!!(k = p.getKeys()) && k.length > 0)); } catch (e) { return false; } }
  // Sem cronometro no painel. O 27 recusa calado; o 24.0 aceita e poe keyframes que ninguem ve, e nele a Mesclagem existe duas vezes: a
  // segunda, escondida, tem o mesmo nome.
  var SEM = "O Premiere n\u00e3o deixa animar esta propriedade: ela n\u00e3o tem cron\u00f4metro", SEM_CRONOMETRO = { "AE.ADBE Opacity|1": 1, "AE.ADBE Opacity|2": 1, "AE.ADBE Motion|3": 1 };
  function corDe(p) { try { var c = p.getColorValue(); return c && c.length === 4 ? c : null; } catch (e) { return null; } }
  function tipoDe(p) {
    var v = p.getValue();
    if (corDe(p)) return "cor";
    if (typeof v === "boolean") return "liga";
    if (v && typeof v === "object" && v.length === 2) return "ponto";
    if (typeof v === "number") return "numero";
    throw new Error("Esta propriedade n\u00e3o aceita express\u00e3o");
  }

  // A cor de um keyframe nao cabe num numero do script: vai em texto, pelo motor.
  function hex(n) { return ("000" + Math.round(Math.max(0, Math.min(1, n)) * 65535).toString(16)).slice(-4); }
  function cru(v) { return "ffff" + hex(v[0]) + hex(v[1]) + hex(v[2]); }
  function descru(t) { return [parseInt(t.substr(4, 4), 16) / 65535, parseInt(t.substr(8, 4), 16) / 65535, parseInt(t.substr(12, 4), 16) / 65535]; }
  function porCor(p, t, v, modo, a, ve) {
    var al = new ExternalObject("lib:" + $.thresholdMotor), r = al.thAlcas("mudar " + t.ticks + " " + modo + " " + a.join(" ") + " " + cru(v));
    if (r.indexOf("\"erro\"") > 0) throw new Error("O Premiere n\u00e3o aceitou a cor");
    try { p.setValueAtKey(t, 0, ve); } finally { r = al.thAlcas("fim"); }
    if (r === "null") throw new Error("O Premiere n\u00e3o aceitou a cor");
  }
  function outro(v, tipo) { var r = [], i; for (i = 0; i < v.length; i++) r.push(tipo === "liga" ? 1 - v[i] : (v[i] ? v[i] / 2 : 0.5)); return r; }
  function deixaCor(p, a, troca) { var i, c = []; for (i = 0; i < 3; i++) { c.push(Math.round(a.v[i] * 255)); if (troca) c[i] = 255 - c[i]; } p.setColorValue(a.alfa === undefined ? 255 : a.alfa, c[0], c[1], c[2], !troca); }
  function valorDaChave(p, k, tipo) { return tipo === "cor" ? descru(motor().ler(p, k).cru) : lista(p.getValueAtKey(k)); }
  function parado(p, tipo) { var c; if (tipo !== "cor") return lista(p.getValue()); c = corDe(p); return [c[1] / 255, c[2] / 255, c[3] / 255]; }

  function ficha(s, c) {
    return { seq: String(s.sequenceID), quadro: String(s.timebase), id: String(c.nodeId), nome: String(c.name), ini: String(c.start.ticks), fim: String(c.end.ticks), inp: String(c.inPoint.ticks), normal: Number(c.getSpeed()) === 1 && !c.isSpeedReversed() };
  }
  // Pontos vem de 0 a 1. A Posicao do Movimento anda no quadro da sequencia; os dos efeitos, na imagem do clipe.
  function medida(s, c, alvo) {
    var m = null;
    if (alvo !== "AE.ADBE Motion|0") try { m = /VideoInfo(?:>|=")\s*(\d+)\D+(\d+)/.exec(String(c.projectItem.getProjectMetadata())); } catch (e) {}
    return m ? [Number(m[1]), Number(m[2])] : [Number(s.frameSizeHorizontal), Number(s.frameSizeVertical)];
  }

  return {
    // Da linha do Effect Controls para a propriedade. O painel so da nomes e ordem: na duvida, erro, e nada muda.
    achar: publica(function (q) {
      var s = aberta(), sel = s.getSelection(), cs = [], ps = [], i, k, c, x, l, r, p, meu;
      for (i = 0; sel && i < sel.length && i < 4; i++) for (k = 0; sel[i] && sel[i].components && k < sel[i].components.numItems; k++) if (limpo(sel[i].components[k].displayName) === limpo(q.efeito)) cs.push([sel[i], k]);
      if (cs.length !== q.total) throw new Error("Selecione o clipe na timeline e tente de novo");
      // O painel mostra os efeitos na ordem em que foram postos; o script, do ultimo para o primeiro (medido no 27.0.1).
      i = q.total - 1 - q.vez; c = cs[i][0]; k = cs[i][1]; x = c.components[k]; l = x.properties;
      for (i = 0; i < l.numItems; i++) if (limpo(l[i].displayName) === limpo(q.nome)) ps.push(i);
      // Caixinhas e linhas de titulo tem nome de um lado so: ali vale a ordem, se o outro lado nao diz outro nome.
      meu = q.indice >= 0 && q.indice < l.numItems ? limpo(l[q.indice].displayName) : null;
      if (meu !== null && meu === limpo(q.nome)) i = q.indice;
      else if (ps.length && ps.length === q.iguais) i = ps[q.qual];
      else if (meu !== null && (!meu || !limpo(q.nome))) i = q.indice;
      else throw new Error("N\u00e3o reconheci esta propriedade no clipe");
      p = l[i]; achei = c; r = ficha(s, c); r.rotulo = limpo(p.displayName) || limpo(q.nome);
      if (!r.rotulo) throw new Error("Esta linha n\u00e3o \u00e9 uma propriedade");
      if (p.areKeyframesSupported && !p.areKeyframesSupported()) throw new Error("Esta propriedade n\u00e3o aceita keyframes, e sem eles n\u00e3o h\u00e1 express\u00e3o");
      r.c = k; r.p = i; r.alvo = String(x.matchName) + "|" + i; r.tipo = tipoDe(p); r.valor = parado(p, r.tipo);
      l = r.tipo === "ponto" ? medida(s, c, r.alvo) : [Number(s.frameSizeHorizontal), Number(s.frameSizeVertical)]; r.W = l[0]; r.H = l[1];
      return { p: r };
    }),
    // Das propriedades em q.alvos, as animadas no clipe selecionado, com os keyframes. vez: na ordem do painel, como em achar.
    animadas: publica(function (q) {
      var s = app.project && app.project.activeSequence, sel = s ? s.getSelection() : null, r = [], conta = {}, i, k, j, x, a, p, vez, n, ks, tipo, l;
      for (i = 0; sel && i < sel.length && i < 4; i++) for (k = 0; sel[i] && sel[i].components && k < sel[i].components.numItems; k++) {
        x = sel[i].components[k]; a = "e" + limpo(x.displayName); vez = conta[a] = conta[a] === undefined ? 0 : conta[a] + 1;
        for (j = 0; j < x.properties.numItems; j++) {
          if (!q.alvos[String(x.matchName) + "|" + j]) continue;
          p = x.properties[j];
          if (!animado(p)) continue;
          ks = p.getKeys() || []; tipo = tipoDe(p); l = [];
          for (n = 0; n < ks.length; n++) l.push([String(ks[n].ticks), valorDaChave(p, ks[n], tipo)]);
          r.push({ ficha: ficha(s, sel[i]), c: k, p: j, alvo: String(x.matchName) + "|" + j, efeito: a.substr(1), vez: vez, nome: limpo(p.displayName), tipo: tipo, chaves: l });
        }
      }
      for (i = 0; i < r.length; i++) { r[i].total = conta["e" + r[i].efeito] + 1; r[i].vez = r[i].total - 1 - r[i].vez; }
      return { l: r };
    }),
    // Tempo e valor de cada keyframe.
    chaves: publica(function (q) {
      var p = qual(q), ks = animado(p) ? p.getKeys() || [] : [], tipo = tipoDe(p), r = [], i;
      for (i = 0; i < ks.length; i++) r.push([String(ks[i].ticks), valorDaChave(p, ks[i], tipo)]);
      return { l: r };
    }),
    valores: publica(function (q) {
      var p = qual(q), r = [], i, a = animado(p), tipo = tipoDe(p);
      for (i = 0; i < q.ts.length; i++) r.push(a && tipo !== "cor" ? lista(p.getValueAtTime(tempo(q.ts[i]))) : parado(p, tipo));
      return { l: r };
    }),
    // Como a propriedade esta, com as alcas, para devolver depois.
    guardar: publica(function (q) {
      var p = qual(q), tipo = tipoDe(p), ks, m, r = [], i, k;
      if (SEM_CRONOMETRO[q.alvo]) throw new Error(SEM);
      if (!animado(p)) return { antes: { v: parado(p, tipo), alfa: tipo === "cor" ? corDe(p)[0] : 0 } };
      m = motor(); ks = p.getKeys() || [];
      for (i = 0; i < ks.length; i++) { k = m.ler(p, ks[i]); r.push([String(ks[i].ticks), tipo === "cor" ? descru(k.cru) : lista(k.v), k.modo, [Number(k.a[0]), Number(k.a[1]), Number(k.a[2]), Number(k.a[3])]]); }
      return { antes: { k: r } };
    }),
    // Tipo e alcas so dos keyframes em q.ts.
    modos: publica(function (q) {
      var p = qual(q), m = motor(), r = {}, i, k;
      for (i = 0; i < q.ts.length; i++) { k = m.ler(p, tempo(q.ts[i])); r[q.ts[i]] = [k.modo, [Number(k.a[0]), Number(k.a[1]), Number(k.a[2]), Number(k.a[3])]]; }
      return { l: r };
    }),
    // Um bloco de keyframes, retos ou, em liga/desliga, parados. O redesenho custa caro: so no ultimo.
    por: publica(function (q) {
      var p = qual(q), tipo = tipoDe(p), i, j, t, ks, tem = {}, vai = {}, sobra = [], ve;
      if (tipo === "cor") motor();
      if (!animado(p)) {
        p.setTimeVarying(true);
        // Sem cronometro no painel, o Premiere aceita calado e nada muda (medido no 27.0.1).
        if (!p.isTimeVarying()) throw new Error(SEM);
        // Ligar o relogio pode deixar um keyframe na agulha: ele nao e nosso.
        ks = p.getKeys() || [];
        for (i = 0; i < q.l.length; i++) vai[q.l[i][0]] = 1;
        for (i = 0; i < ks.length; i++) if (!vai[ks[i].ticks]) sobra.push(ks[i]);
      }
      ks = p.getKeys() || [];
      for (j = 0; j < ks.length; j++) tem[ks[j].ticks] = 1;
      for (i = 0; i < q.l.length; i++) {
        t = tempo(q.l[i][0]); ve = !!q.fim && i === q.l.length - 1;
        if (!tem[q.l[i][0]]) p.addKey(t);
        if (tipo === "cor") { porCor(p, t, q.l[i][1], 0, [0, 1 / 6, 0, 1 / 6], ve); continue; }
        p.setValueAtKey(t, solto(q.l[i][1], tipo), false);
        $.thresholdMods.porTipo(p, t, tipo === "liga" ? 4 : 0, ve);
      }
      for (i = 0; i < sobra.length; i++) p.removeKey(sobra[i], false);
    }),
    // Tira os keyframes da expressao e devolve o que era. antes: null quando nada da pessoa mudou.
    tirar: publica(function (q) {
      var p = qual(q), tipo = tipoDe(p), a = q.antes, eram = {}, tem = {}, ks, i, k, m, t, modo;
      if (a && a.k) { m = motor(); for (i = 0; i < a.k.length; i++) eram[a.k[i][0]] = 1; }
      ks = animado(p) ? p.getKeys() || [] : [];
      for (i = 0; i < ks.length; i++) tem[ks[i].ticks] = 1;
      // Os da pessoa entram antes de os nossos sairem: sem nenhum keyframe a propriedade pularia.
      if (a && a.k) for (i = 0; i < a.k.length; i++) {
        k = a.k[i]; t = tempo(k[0]); modo = k[2] === 0 || k[2] === 4 ? k[2] : 5;
        if (!tem[k[0]]) p.addKey(t);
        if (tipo === "cor") { porCor(p, t, k[1], modo, k[3], false); continue; }
        p.setValueAtKey(t, solto(k[1], tipo), false);
        m.gravar(p, t, modo, k[3], false);
      }
      for (i = 0; i < q.ts.length; i++) if (tem[q.ts[i]] && !eram[q.ts[i]]) { tem[q.ts[i]] = 0; p.removeKey(tempo(q.ts[i]), i === q.ts.length - 1); }
      if (a && a.v && !(p.getKeys() || []).length) {
        p.setTimeVarying(false);
        // O painel so se atualiza quando o valor muda: com o mesmo, o cronometro continuaria aceso (medido no 27.0.1).
        if (tipo === "cor") { deixaCor(p, a, 1); deixaCor(p, a, 0); }
        else { p.setValue(solto(outro(a.v, tipo), tipo), false); p.setValue(solto(a.v, tipo), true); }
      }
    })
  };
})();
