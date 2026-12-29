// Premiere. ES3 e so ASCII; arroba em comentario vira diretiva. Tudo dentro de $.thresholdMods: as extensoes dividem um global so.
$.thresholdMods = (function () {
  function texto(s) {
    s = String(s);
    var r = "\"", i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      if (c === 34 || c === 92) r += "\\" + s.charAt(i);
      else if (c < 32 || c > 126) r += "\\u" + ("000" + c.toString(16)).slice(-4);
      else r += s.charAt(i);
    }
    return r + "\"";
  }
  function json(v) {
    var i, p = [];
    if (v === null || v === undefined) return "null";
    if (typeof v === "number") return isFinite(v) ? String(v) : "null";
    if (typeof v === "boolean") return String(v);
    if (typeof v === "string") return texto(v);
    if (v instanceof Array) { for (i = 0; i < v.length; i++) p.push(json(v[i])); return "[" + p.join(",") + "]"; }
    for (i in v) if (v.hasOwnProperty(i)) p.push(texto(i) + ":" + json(v[i]));
    return "{" + p.join(",") + "}";
  }
  function publica(f) {
    return function (q) {
      try { var r = f(q) || {}; r.ok = true; return json(r); }
      catch (e) { return json({ ok: false, erro: String(e.message || e) }); }
    };
  }

  function sequencia() {
    var s = app.project && app.project.activeSequence;
    if (!s) throw new Error("Abra uma sequ\u00eancia.");
    return s;
  }
  function tempo(t) { var x = new Time(); x.ticks = String(Math.round(Number(t))); return x; }
  function num(v) { return Number(v); }
  function animado(p) { try { return !!p.isTimeVarying(); } catch (e) { return false; } }

  function selecionados(s, max) {
    var sel = s.getSelection(), r = [], i;
    for (i = 0; sel && i < sel.length && r.length < max; i++) if (sel[i] && sel[i].components) r.push(sel[i]);
    return r;
  }
  // ------------------------------------------------------------ grafico do Effect Controls
  // Fala com nativo/mods/premiere-curvas.cpp em linhas com tabulacao.

  var alcas = null;
  function ligarAlcas(dll) {
    if (!alcas) alcas = new ExternalObject("lib:" + dll);
    return alcas;
  }
  // Outra extensao pode gravar alcas de verdade pelo nosso motor, porque o global e
  // um so: $.thresholdMods.curvas.pronta() e, por keyframe que ja existe, gravar().
  // Cada painel que abre roda este arquivo de novo: o caminho fica em $ para nao se perder.
  var motorDll = $.thresholdMotor || "";
  function motor(q) { motorDll = $.thresholdMotor = String(q.dll || ""); }
  var curvas = {
    versao: 1,
    ler: function (pr, t) { return lerChave(pr, t); },
    pronta: function () {
      try { return !!motorDll && new File(motorDll).exists && ligarAlcas(motorDll).thAlcas("fim").indexOf("\"erro\"") < 0; } catch (e) { return false; }
    },
    // tipo: 0 reta, 4 parada, 5 bezier (o 6 fecha o Premiere). a: [vel e influencia de entrada, as de saida].
    gravar: function (pr, t, tipo, a, ui) {
      if (tipo !== 0 && tipo !== 4 && tipo !== 5) throw new Error("Tipo de keyframe invalido.");
      pedeAlcas("gravar " + a.join(" "));
      var r;
      try { pr.setInterpolationTypeAtKey(t, tipo, !!ui); } finally { r = alcas.thAlcas("fim"); }
      if (r === "null") throw new Error("O Premiere recusou este keyframe.");
    }
  };
  function pedeAlcas(t) {
    var r = alcas.thAlcas(t);
    if (r.indexOf("\"erro\"") > 0) throw new Error(/"erro":"([^"]*)"/.exec(r)[1]);
    return r;
  }
  function lerChave(pr, k) {
    pedeAlcas("ler");
    try { var v = pr.getValueAtKey(k); } finally { var r = alcas.thAlcas("fim"); }
    var m = /"modo":(-?\d+).*"alcas":\[([^\]]*)\],"cru":"([^"]*)"/.exec(r);
    if (!m) throw new Error("N\u00e3o deu para ler as al\u00e7as deste keyframe.");
    return { v: v, modo: Number(m[1]), a: m[2].split(","), cru: m[3] };
  }
  function limpo(t) { return String(t).replace(/[\t\r\n|]/g, " "); }
  function hex4(t, i) { return parseInt(t.substr(i, 4), 16) / 65535; }

  // O que ja esta no projeto, do jeito que foi lido ou gravado: so o que difere e escrito.
  var visto = {};
  var TPS = 254016000000;

  function lerGrafico() {
    var s = app.project && app.project.activeSequence, sel = s ? selecionados(s, 8) : [], out = [], ids = [], c, p, n, i, total = 0;
    visto = {};
    if (!sel.length) return "A\tSelecione um clipe";
    var base = num(sel[0].start.ticks);
    for (i = 1; i < sel.length; i++) base = Math.min(base, num(sel[i].start.ticks));
    for (i = 0; i < sel.length; i++) {
      var k = sel[i], ini = num(k.inPoint.ticks) - num(k.start.ticks) + base;
      ids.push(k.nodeId);
      // O Transform do Parenting tem um keyframe por quadro e nao se edita na mao: fica fora.
      var nosso = parEfeito(k);
      var comps = k.components, nc = comps.numItems, comp, props, np, pr;
      // Cada busca em components ou properties custa ~0,2 ms: uma vez so por efeito.
      for (c = 0; c < nc; c++) if (!nosso || nosso.i !== c) for (comp = comps[c], props = comp.properties, np = props.numItems, p = 0; p < np; p++) {
        pr = props[p];
        if (!animado(pr)) continue;
        var ks = pr.getKeys() || [], ls = [], soma = 0, antes = null, tipo = 0, guarda = {};
        total += ks.length;
        if (ks.length < 2 || total > 1500) continue;
        for (n = 0; n < ks.length; n++) {
          var tk = ks[n].ticks, q = lerChave(pr, ks[n]), v = q.v, txt = "", y = null;
          if (q.cru) { tipo = 2; txt = q.cru; v = [hex4(txt, 4), hex4(txt, 8), hex4(txt, 12)]; }
          else if (typeof v === "boolean") { tipo = 3; txt = String(v); y = v ? 1 : 0; }
          else if (typeof v === "number") { txt = String(v); y = v; }
          else if (v && v.length === 2) { tipo = 1; v = [num(v[0]), num(v[1])]; txt = v.join(","); }
          else break;
          if (y === null) {
            var d = 0, e;
            for (e = 0; antes && e < v.length; e++) d += (v[e] - antes[e]) * (v[e] - antes[e]);
            soma += Math.sqrt(d); antes = v; y = soma;
          }
          ls.push(["K", tk, (num(tk) - ini) / TPS, y, q.modo].concat(q.a, [txt]).join("\t"));
          guarda[tk] = marca(q.modo, q.a, txt);
        }
        if (ls.length !== ks.length) continue;
        var id = [k.nodeId, c, p, limpo(comp.matchName)].join(",");
        visto[id] = guarda;
        out.push(["P", id, limpo(pr.displayName) + (sel.length > 1 ? " \u00b7 " + limpo(k.name).substr(0, 14) : ""), tipo, limpo(comp.displayName)].join("\t"));
        out = out.concat(ls);
      }
    }
    var cab = ["D", ids.join(","), limpo(sel[0].name), num(s.timebase) / TPS, (num(s.getPlayerPosition().ticks) - base) / TPS, (base + (num(s.zeroPoint) || 0)) / TPS, s.videoDisplayFormat === 102 || s.videoDisplayFormat === 106 ? 1 : 0].join("\t");
    if (!out.length) out.push("A\tCrie dois keyframes numa propriedade deste clipe");
    return cab + "\n" + out.join("\n");
  }

  function marca(modo, a, txt) {
    var r = [modo], i;
    for (i = 0; i < 4; i++) r.push(Math.round(Number(a[i]) * 1e9) / 1e9);
    return r.join(":") + ":" + txt;
  }
  function valorDe(pr, txt, t) {
    var v = txt === "?" ? pr.getValueAtTime(t) : txt;
    if (txt === "?") return v;
    if (txt === "true" || txt === "false") return txt === "true";
    if (txt.indexOf(",") > 0) { v = txt.split(","); return [Number(v[0]), Number(v[1])]; }
    return Number(txt);
  }

  // Deixa a propriedade igual a lista: tempo:tipo:4 alcas:origem:valor. Guardando as
  // acoes, o projeto continua como era ate o fim: por isso tudo parte do que existe agora.
  // Desfazer "adicionar" apaga o keyframe: em cima de um que existe, tira antes de por.
  // calado: outra gravacao vem logo depois. Pedir redesenho custa ~9 ms por chamada, contra
  // menos de 1 ms da gravacao em si: so a ultima mudanca pede (medido no 27.0.1).
  function deixar(pr, id, lista, calado, clipe) {
    var faz = [], tira = [], tks = [], agora = {}, fica = {}, ks = pr.getKeys() || [], sei = visto[id] || {}, novo = {}, i, m, t, x, ref;
    if (!ks.length) throw new Error("Os keyframes mudaram. Selecione o clipe de novo.");
    for (i = 0; i < ks.length; i++) { m = tks[i] = ks[i].ticks; agora[m] = ks[i]; }
    for (i = 0; i < lista.length; i++) {
      m = lista[i].split(":"); t = new Time(); t.ticks = m[0]; fica[m[0]] = 1;
      x = marca(m[1], m.slice(2, 6), m[7]); novo[m[0]] = x;
      if (agora[m[0]] && sei[m[0]] === x) continue;
      if (Number(m[0]) < 0) throw new Error("Este keyframe ficaria antes do come\u00e7o do arquivo.");
      faz.push(m);
    }
    for (i = 0; i < ks.length; i++) if (!fica[tks[i]]) tira.push(ks[i]);
    for (i = 0; i < faz.length; i++) {
      m = faz[i]; t = new Time(); t.ticks = m[0];
      var ve = !calado && !tira.length && i === faz.length - 1;
      var tipo = m[1] === "0" || m[1] === "4" ? m[1] : "5", al = m.slice(2, 6).join(" ");
      ref = agora[m[6]] || agora[m[0]] || ks[0];
      if (agora[m[0]] && sei[m[0]] && sei[m[0]].split(":")[5] === m[7]) {
        // Mesmo lugar e mesmo valor: so o tipo e as alcas. Reta, parada ou bezier: o 6 fecha o Premiere.
        pedeAlcas("gravar " + al);
        pr.setInterpolationTypeAtKey(t, Number(tipo), ve);
      } else {
        var cor = !!lerChave(pr, ref).cru, v = cor ? 0 : valorDe(pr, m[7], t);
        if (guardando && agora[m[0]]) pr.removeKey(t, false);
        pedeAlcas("mudar " + m[0] + " " + tipo + " " + al + (cor ? " " + m[7] : ""));
        pr.setValueAtKey(ref, v, ve);
      }
      // O pedido precisa ter passado por um keyframe de verdade.
      if (alcas.thAlcas("fim") === "null") throw new Error("O Premiere recusou este keyframe.");
    }
    // Sem nenhum keyframe a propriedade continuaria "animada" e voltaria ao valor de antes
    // da animacao. Desliga o relogio e guarda o que se ve na agulha: a imagem nao pula.
    var some = !lista.length, cru, fim;
    if (some) {
      cru = lerChave(pr, ks[0]).cru;
      t = new Time(); t.ticks = String(num(app.project.activeSequence.getPlayerPosition().ticks) - num(clipe.start.ticks) + num(clipe.inPoint.ticks));
      fim = cru ? null : pr.getValueAtTime(t);
    }
    for (i = 0; i < tira.length; i++) pr.removeKey(tira[i], !calado && !some && i === tira.length - 1);
    if (some) {
      pr.setTimeVarying(false);
      if (cru) pr.setColorValue(255, Math.round(hex4(cru, 4) * 255), Math.round(hex4(cru, 8) * 255), Math.round(hex4(cru, 12) * 255), !calado);
      else pr.setValue(fim, !calado);
    }
    visto[id] = novo;
  }
  var guardando = false;

  function grafico(q) {
    var c = q.linha.split("\t"), i, s, sel;
    if (c[0] === "T") {
      s = sequencia(); sel = selecionados(s, 8);
      if (!sel.length) return {};
      var base = num(sel[0].start.ticks), tt = new Time();
      for (i = 1; i < sel.length; i++) base = Math.min(base, num(sel[i].start.ticks));
      tt.ticks = String(base + Math.round(Number(c[1]) * TPS)); s.setPlayerPosition(tt.ticks);
      return {};
    }
    // So a agulha, em segundos no relogio da sequencia. Perguntado ate 30 vezes por segundo.
    if (c[0] === "J") { s = app.project && app.project.activeSequence; return s ? { texto: "J\t" + (num(s.getPlayerPosition().ticks) + (num(s.zeroPoint) || 0)) / TPS } : {}; }
    if (c[0] === "Z") { app.enableQE(); qe.project.undo(); return {}; }
    ligarAlcas(q.dll);
    // Leitura com o ponto do historico: e a do preset pedido no menu do Premiere.
    if (c[0] === "N") { if (!comQe) { app.enableQE(); comQe = true; } return { texto: lerGrafico() + "\nH\t" + num(qe.project.undoStackIndex()) }; }
    if (c[0] === "L") return { texto: lerGrafico() };
    // V ou G, e depois, por propriedade: id, como fica, como era.
    var itens = [], clipe = null;
    s = sequencia(); sel = selecionados(s, 8);
    for (i = 1; i + 2 < c.length; i += 3) {
      var id = c[i].split(","), n, k = null;
      for (n = 0; n < sel.length; n++) if (String(sel[n].nodeId) === id[0]) k = sel[n];
      if (!k) throw new Error("A sele\u00e7\u00e3o mudou. Selecione o clipe de novo.");
      var comp = k.components[Number(id[1])], pr = comp && comp.properties[Number(id[2])];
      if (!pr || limpo(comp.matchName) !== id.slice(3).join(",")) throw new Error("Os efeitos do clipe mudaram.");
      itens.push({ pr: pr, id: c[i], k: k, novo: c[i + 1] ? c[i + 1].split("|") : [], velho: c[i + 2].split("|") });
      clipe = clipe || k;
    }
    if (!itens.length) return {};
    if (c[0] === "V") { for (i = 0; i < itens.length; i++) deixar(itens[i].pr, itens[i].id, itens[i].novo, i < itens.length - 1); return {}; }
    for (i = 0; i < itens.length; i++) deixar(itens[i].pr, itens[i].id, itens[i].velho, itens[i].novo.join("|") !== itens[i].velho.join("|"));
    // Mudanca de propriedade por script nao entra no Ctrl+Z do Premiere. Trocar o
    // nome entra: as nossas vao no lugar dela, juntas, e o nome fica como estava.
    var nome = clipe.name, levou = 0, guardou = 0, falhou = null;
    try {
      pedeAlcas("juntar"); guardando = true;
      for (i = 0; i < itens.length; i++) deixar(itens[i].pr, itens[i].id, itens[i].novo, true, itens[i].k);
      guardou = Number(alcas.thAlcas("levar"));
      if (guardou > 0) clipe.name = nome + " ";
    } catch (e) { falhou = e; }
    guardando = false;
    levou = Number(alcas.thAlcas("pronto"));
    if (String(clipe.name) !== nome) clipe.name = nome;
    if (falhou) {
      // Voltou ao que era sem redesenhar: regrava o mesmo, agora mostrando.
      visto = {};
      try { for (i = 0; i < itens.length; i++) deixar(itens[i].pr, itens[i].id, itens[i].velho); } catch (e) {}
      visto = {}; throw falhou;
    }
    if (guardou && !levou) {
      visto = {};
      for (i = 0; i < itens.length; i++) deixar(itens[i].pr, itens[i].id, itens[i].novo, false, itens[i].k);
      return { texto: "E\tGravado, mas sem Ctrl+Z\n" + lerGrafico() };
    }
    return { texto: "R\n" + lerGrafico() };
  }

  // ------------------------------------------------------------ parenting
  // Aqui so se le. Quem grava e o plugin UXP (uxp/parenting/main.js).

  var P_MOV = "AE.ADBE Motion", P_EFEITO = "AE.ADBE Geometry2", P_MIN = 10000, P_MAX = 19999;
  var onde = {}, comQe = false;
  function parSeq(id) {
    var s = sequencia();
    if (id && String(s.sequenceID) !== id) throw new Error("A sequ\u00eancia mudou.");
    return s;
  }
  // { c, v } ou null. Guarda onde achou: percorrer uma sequencia grande a cada pergunta pesa.
  function parAchar(s, id) {
    var g = onde[id], t, i, cl;
    try { if (g && String(s.videoTracks[g.v].clips[g.i].nodeId) === id) return { c: s.videoTracks[g.v].clips[g.i], v: g.v }; } catch (e) {}
    for (t = 0; t < s.videoTracks.numTracks; t++) {
      cl = s.videoTracks[t].clips;
      for (i = 0; i < cl.numItems; i++) if (String(cl[i].nodeId) === id) { onde[id] = { v: t, i: i }; return { c: cl[i], v: t }; }
    }
    return null;
  }
  function parComp(c, nome) {
    for (var i = 0; i < c.components.numItems; i++) if (String(c.components[i].matchName) === nome) return c.components[i];
    return null;
  }
  // O Transform que nos pusemos: numero nosso em Skew Axis, que nao muda a imagem com Skew em 0.
  function parEfeito(c) {
    var i, x, p, m;
    for (i = 0; i < c.components.numItems; i++) {
      x = c.components[i];
      if (String(x.matchName) !== P_EFEITO) continue;
      p = x.properties;
      if (animado(p[6]) || animado(p[5]) || p[5].getValue() !== 0) continue;
      m = p[6].getValue();
      if (m >= P_MIN && m <= P_MAX && m === Math.floor(m)) return { i: i, m: m, p: p };
    }
    return null;
  }
  // Qual dos efeitos de mesmo nome e o nosso, para o grafico travar esse na lista do Premiere,
  // que mostra de cima para baixo o que aqui vem do fim para o comeco.
  function parQual(c) {
    var e = parEfeito(c), nome, i, k = 0, n = 0;
    if (!e) return null;
    nome = String(c.components[e.i].displayName);
    for (i = 0; i < c.components.numItems; i++) if (String(c.components[i].displayName) === nome) { if (i > e.i) k++; n++; }
    return [k, n, nome].join(",");
  }
  function par2(v) { return v instanceof Array ? [num(v[0]), num(v[1])] : num(v); }
  // { v } parado, ou { k: [[ticks, valor]], m: [valores no meio] }. Os do meio denunciam alca mexida.
  function parLer(p) {
    if (!animado(p)) return { v: par2(p.getValue()) };
    var ks = p.getKeys(), r = { k: [], m: [] }, i, j, a, b, f = [0.27, 0.64];
    for (i = 0; i < ks.length; i++) {
      r.k.push([String(ks[i].ticks), par2(p.getValueAtKey(ks[i]))]);
      if (i === ks.length - 1) break;
      a = num(ks[i].ticks); b = num(ks[i + 1].ticks);
      for (j = 0; j < 2; j++) r.m.push(par2(p.getValueAtTime(tempo(a + (b - a) * f[j]))));
    }
    return r;
  }
  // Dois valores no meio de cada trecho: a curva que o Parenting gravou (poucos keyframes).
  function parMeios(p) {
    if (!animado(p)) return null;
    var ks = p.getKeys(), r = [], i, a, b;
    if (ks.length > 8) return null;
    for (i = 0; i + 1 < ks.length; i++) {
      a = num(ks[i].ticks); b = num(ks[i + 1].ticks);
      r.push(par2(p.getValueAtTime(tempo(a + (b - a) * 0.27))), par2(p.getValueAtTime(tempo(a + (b - a) * 0.64))));
    }
    return r;
  }
  // Tipo e alcas de cada keyframe do Movimento, por propriedade. Sem o motor, null.
  function parAlcas(q) {
    if (!curvas.pronta()) return { r: null };
    var g = parAchar(parSeq(q.seq), q.id), m = g && parComp(g.c, P_MOV), quais = [0, 1, 4, 5], r = {}, i, j, p, ks, k, l;
    if (m) for (i = 0; i < quais.length; i++) {
      p = m.properties[quais[i]];
      if (!animado(p)) continue;
      ks = p.getKeys();
      if (ks.length > 60) continue;
      for (l = [], j = 0; j < ks.length; j++) { k = lerChave(p, ks[j]); l.push([k.modo, num(k.a[0]), num(k.a[1]), num(k.a[2]), num(k.a[3])]); }
      r[quais[i]] = l;
    }
    return { r: r };
  }
  // As alcas que a proxima gravacao do UXP leva, na mesma acao (nativo/src/alcas.rs).
  function parArma(q) { ligarAlcas(motorDll); pedeAlcas("arma " + q.t); }
  function parDesarma() { var r = alcas.thAlcas("desarma"), m = /"n":(\d+),"viu":"([^"]*)"/.exec(r); return { n: m ? Number(m[1]) : 0, viu: m ? m[2] : r }; }
  // l: [{ id, prop, t, v, tol }]. Devolve os que o Premiere calcula diferente do pedido.
  function parConfere(q) {
    var s = parSeq(q.seq), r = [], i, j, k, x, g, p, v, d, pior;
    for (i = 0; i < q.l.length; i++) {
      x = q.l[i]; g = parAchar(s, x.id); p = g && parEfeito(g.c); pior = p ? 0 : 1e9;
      for (j = 0; p && j < x.t.length; j++) {
        v = [].concat(par2(p.p[x.prop].getValueAtTime(tempo(x.t[j]))));
        for (k = 0; k < v.length; k++) { d = Math.abs(v[k] - [].concat(x.v[j])[k]) / x.tol[k]; if (!(d <= pior)) pior = d; }
      }
      if (!(pior <= 1)) r.push({ id: x.id, prop: x.prop, d: pior });
    }
    return { l: r };
  }
  // Leve: onde esta cada filho, e o que esta selecionado. E o que se olha a cada edicao.
  function parOnde(q) {
    var s = parSeq(q.seq), r = [], sel = s.getSelection(), ss = [], vs = s.videoTracks, cl = [], i, g, c;
    for (i = 0; i < q.ids.length; i++) {
      g = onde[q.ids[i]]; c = null;
      try { if (g) { if (!cl[g.v]) cl[g.v] = vs[g.v].clips; c = cl[g.v][g.i]; if (String(c.nodeId) !== q.ids[i]) c = null; } } catch (e) { c = null; }
      if (!c) { g = parAchar(s, q.ids[i]); c = g && g.c; }
      r.push(c ? [g.v, c.start.ticks, c.end.ticks, c.inPoint.ticks].join() : "");
    }
    for (i = 0; sel && i < sel.length && i < 2000; i++) if (sel[i]) ss.push(String(sel[i].nodeId));
    return { l: r, sel: ss };
  }
  // Quantos keyframes e cinco valores: o bastante para ver que alguem mexeu no efeito.
  function parPontas(p) {
    if (!animado(p)) return [0, par2(p.getValue())];
    var ks = p.getKeys(), r = [ks.length], i;
    for (i = 0; i < 5; i++) r.push(par2(p.getValueAtKey(ks[Math.floor((ks.length - 1) * i / 4)])));
    return r;
  }

  // Perguntado varias vezes por segundo, para sempre. Contar os clipes custa caro: cada faixa
  // lida deixa objetos de script na memoria do Premiere (~0,24 MB por conta com 39 faixas, 35 MB
  // por minuto num projeto grande). So conta de novo quando o historico anda. Como ele as vezes
  // trava, confere assim mesmo a cada "folga" ms.
  var contado = null;
  function parClipes(s, seq, hist, folga) {
    var agora = new Date().getTime(), v, t, k, n = 0;
    if (contado && contado.seq === seq && contado.hist === hist && agora >= contado.em && agora - contado.em < folga) return contado.n;
    v = s.videoTracks; k = v.numTracks;
    for (t = 0; t < k; t++) n += v[t].clips.numItems;
    contado = { seq: seq, hist: hist, em: agora, n: n };
    return n;
  }
  function parEstado(q) {
    if (!comQe) { app.enableQE(); comQe = true; }
    var s = app.project && app.project.activeSequence, id, h;
    if (!s) return { seq: "" };
    id = String(s.sequenceID); h = num(qe.project.undoStackIndex());
    return { seq: id, hist: h, clipes: parClipes(s, id, h, q && q.folga || 0) };
  }
  // Um passo. O desfazer do QE so acontece depois que o script termina: quem chama confere e repete.
  function parDesfazer() { qe.project.undo(); }

  function parSelecao() {
    var s = sequencia(), ks = selecionados(s, 2000), r = [], i;
    for (i = 0; i < ks.length; i++) if (parComp(ks[i], P_MOV)) r.push({ id: String(ks[i].nodeId), nome: String(ks[i].name) });
    // Com o nosso efeito mas fora da lista de vinculos, e copia de um filho.
    if (r.length === 1) for (i = 0; i < ks.length; i++) if (String(ks[i].nodeId) === r[0].id) { r[0].qual = parQual(ks[i]); r[0].copia = !!r[0].qual; }
    return { seq: String(s.sequenceID), agulha: String(s.getPlayerPosition().ticks), clipes: r };
  }
  // Clipes de video que aparecem ao mesmo tempo que este, do mais alto para o mais baixo.
  // Com varios filhos (ids), n diz com quantos deles cada um aparece. Uma volta so pela timeline.
  function parLista(q) {
    var s = sequencia(), ids = q.ids || [q.id], quer = {}, meus = [], outros = [], r = [], vs = s.videoTracks, t, i, j, n, cl, c, x;
    for (i = 0; i < ids.length; i++) quer["_" + ids[i]] = 1;
    for (t = vs.numTracks - 1; t >= 0; t--) for (cl = vs[t].clips, n = cl.numItems, i = 0; i < n; i++) {
      c = cl[i]; x = { c: c, id: String(c.nodeId), v: t, a: num(c.start.ticks), b: num(c.end.ticks) };
      if (quer["_" + x.id]) { onde[x.id] = { v: t, i: i }; meus.push(x); } else outros.push(x);
    }
    for (i = 0; i < outros.length && r.length < 1000; i++) {
      x = outros[i];
      for (n = 0, j = 0; j < meus.length; j++) if (x.a < meus[j].b && x.b > meus[j].a) n++;
      if (n && parComp(x.c, P_MOV)) r.push({ id: x.id, nome: String(x.c.name), v: x.v, n: n });
    }
    return { seq: String(s.sequenceID), l: r };
  }
  // O laco clica na timeline. Aqui a selecao e a agulha da pessoa ficam guardadas, e voltam.
  var parSel = null;
  function parGuarda() {
    var s = sequencia(), q = s.getSelection(), i;
    parSel = { s: String(s.sequenceID), t: String(s.getPlayerPosition().ticks), l: [] };
    for (i = 0; q && i < q.length; i++) parSel.l.push(q[i]);
    return parEstado();
  }
  function parVolta() {
    var g = parSel, s = app.project && app.project.activeSequence, q, i;
    parSel = null;
    if (!g || !s || String(s.sequenceID) !== g.s) return;
    q = s.getSelection();
    for (i = 0; q && i < q.length; i++) q[i].setSelected(false, false);
    for (i = 0; i < g.l.length; i++) g.l[i].setSelected(true, i === g.l.length - 1);
    if (String(s.getPlayerPosition().ticks) !== g.t) s.setPlayerPosition(g.t);
  }

  // Escala ao quadro de cada clipe da faixa, pelo inicio. Percorrer a faixa a cada clipe pesa: vale
  // enquanto o historico nao anda, e no maximo 3 s, porque o numero dele pode travar.
  var ajustes = {};
  function parAjustado(v, ini) {
    if (!comQe) { app.enableQE(); comQe = true; }
    var k = String(app.project.activeSequence.sequenceID) + "|" + v, h = num(qe.project.undoStackIndex()), a = ajustes[k], agora = new Date().getTime(), q, i, z, n;
    if (!a || a.h !== h || agora < a.em || agora - a.em > 3000) {
      a = ajustes[k] = { h: h, em: agora, l: {} };
      q = qe.project.getActiveSequence().getVideoTrackAt(v);
      for (i = 0, n = q.numItems; i < n; i++) { z = q.getItemAt(i); if (String(z.type) !== "Empty") a.l["_" + z.start.ticks] = !!z.scaleToFrameSize; }
    }
    return a.l.hasOwnProperty("_" + ini) ? a.l["_" + ini] : null;
  }
  // O tamanho da imagem so aparece na ficha do arquivo, e pedir a ficha custa ~50 ms: era quase
  // todo o tempo de acompanhar o pai. Guardado por 30 s: trocar o arquivo aparece na conferencia.
  var fichas = {};
  function parTamanho(item) {
    var id = String(app.project.path) + "|" + String(item.nodeId), f = fichas[id], agora = new Date().getTime(), x;
    if (f && agora >= f.em && agora - f.em < 30000) return f.tam;
    x = /VideoInfo(?:>|=")([^<"]*)/.exec(String(item.getProjectMetadata()));
    fichas[id] = { em: agora, tam: x ? x[1] : "" };
    return fichas[id].tam;
  }
  // Efeito em camada de ajuste vale para tudo que esta embaixo dela, e nao so para ela.
  function parCamada(c) { try { return !!c.isAdjustmentLayer(); } catch (e) { return false; } }
  function parClipe(q) {
    var s = parSeq(q.seq), g = parAchar(s, q.id), c, m, r, x, e;
    if (!g) return { clipe: null };
    c = g.c; m = parComp(c, P_MOV);
    r = { id: q.id, nome: String(c.name), v: g.v, ini: String(c.start.ticks), fim: String(c.end.ticks), inp: String(c.inPoint.ticks), quadro: String(s.timebase),
      W: num(s.frameSizeHorizontal), H: num(s.frameSizeVertical), normal: num(c.getSpeed()) === 1 && !c.isSpeedReversed(), mov: null, efeito: null };
    if (m) {
      r.uni = !!m.properties[3].getValue();
      r.mov = { pos: parLer(m.properties[0]), esc: parLer(m.properties[1]), rot: parLer(m.properties[4]) };
    }
    if (!q.filho || !m) return { clipe: r };
    r.camada = parCamada(c);
    r.mov.anc = parLer(m.properties[5]);
    // Grafico e texto nao tem arquivo: o quadro deles e o da sequencia.
    if (c.projectItem && !c.isMGT()) { r.tam = parTamanho(c.projectItem); r.ajuste = parAjustado(g.v, r.ini); }
    else { r.tam = "seq"; r.ajuste = false; }
    r.pixel = String(s.getSettings().videoPixelAspectRatio);
    e = parEfeito(c);
    if (e) r.efeito = { c: e.i, m: e.m, s: [parPontas(e.p[1]), parPontas(e.p[3]), parPontas(e.p[7])], q: [parMeios(e.p[1]), parMeios(e.p[3]), parMeios(e.p[7])] };
    return { clipe: r };
  }
  // Valores de uma propriedade, um por quadro, no relogio do clipe.
  function parValores(q) {
    var g = parAchar(parSeq(q.seq), q.id), p, r = [], i, a = Number(q.de), d = Number(q.quadro);
    if (!g) throw new Error("O clipe sumiu.");
    p = q.efeito ? parEfeito(g.c).p[q.prop] : parComp(g.c, P_MOV).properties[q.prop];
    for (i = 0; i < q.n; i++) r.push(par2(p.getValueAtTime(tempo(a + d * i))));
    return { v: r };
  }
  // Clipes com o nosso efeito, para achar pedaco cortado; e, por nome e entrada, o pai que mudou de numero ao reabrir.
  function parMarcados(q) {
    var s = parSeq(q.seq), t, i, cl, e, x, r = [], pais = [], nomes = {}, ids = {};
    // Camadas vao tambem pelo numero: a pessoa pode ter trocado o nome delas.
    for (i = 0; i < q.pais.length; i++) nomes["_" + q.pais[i]] = 1;
    for (i = 0; q.camadas && i < q.camadas.length; i++) ids["_" + q.camadas[i]] = 1;
    for (t = 0; t < s.videoTracks.numTracks; t++) {
      cl = s.videoTracks[t].clips;
      for (i = 0; i < cl.numItems; i++) {
        e = parEfeito(cl[i]);
        if (e) r.push({ id: String(cl[i].nodeId), m: e.m, v: t, ini: String(cl[i].start.ticks), fim: String(cl[i].end.ticks), inp: String(cl[i].inPoint.ticks) });
        if (nomes["_" + cl[i].name] || (q.camadas && ids["_" + cl[i].nodeId])) {
          x = { id: String(cl[i].nodeId), nome: String(cl[i].name), v: t, ini: String(cl[i].start.ticks), fim: String(cl[i].end.ticks), inp: String(cl[i].inPoint.ticks) };
          if (q.camadas && q.camadas.length) x.camada = parCamada(cl[i]);
          pais.push(x);
        }
      }
    }
    return { filhos: r, pais: pais };
  }

  // ------------------------------------------------------------ menu da timeline

  function duplicar(q) {
    var s = sequencia(), antes = {}, i, sq = app.project.sequences;
    for (i = 0; i < sq.numSequences; i++) antes[String(sq[i].sequenceID)] = 1;
    if (s.clone() === false) throw new Error("O Premiere n\u00e3o duplicou a sequ\u00eancia.");
    for (i = 0; i < sq.numSequences; i++) if (!antes[String(sq[i].sequenceID)]) {
      if (q.abrir) app.project.openSequence(sq[i].sequenceID);
      return { nome: String(sq[i].name) };
    }
    throw new Error("O Premiere n\u00e3o duplicou a sequ\u00eancia.");
  }

  return { curvas: curvas, motor: publica(motor), grafico: publica(grafico), parEstado: publica(parEstado), parDesfazer: publica(parDesfazer), parSelecao: publica(parSelecao), parLista: publica(parLista), parGuarda: publica(parGuarda), parVolta: publica(parVolta), parClipe: publica(parClipe), parValores: publica(parValores), parMarcados: publica(parMarcados), parAlcas: publica(parAlcas), parArma: publica(parArma), parDesarma: publica(parDesarma), parConfere: publica(parConfere), parOnde: publica(parOnde), duplicar: publica(duplicar) };
})();
