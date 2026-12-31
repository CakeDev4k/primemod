// Descobre o tipo de cada item do projeto e da timeline, e pinta. ES3 e so ASCII.
// Sem app.bind: um aviso so aceita um dono, e ligar o nosso calaria o de outra extensao.
$.thresholdCor = (function () {
  var PRAZO = 25;  // ms por chamada: o Premiere para enquanto o script roda
  var IMG = /\.(png|jpe?g|jfif|gif|bmp|dib|tiff?|tga|psd|psb|ai|eps|webp|heic|heif|exr|dpx|svg|dng|cr2|nef|arw)$/i;
  var SOM = /\.(wav|mp3|aac|m4a|aiff?|flac|ogg|opus|wma|ac3|mpa|caf|bwf)$/i;
  var docs = {}, novos = [], guardada = null, grupos = {};
  // Um item visto enquanto o Premiere ainda o cria pode nao dizer o que e. Fica para as proximas vezes, ate 4: um titulo antigo nunca diz.
  var duvida = [], vezes = {};
  function texto(o) {
    var r = [], k;
    for (k in o) if (o.hasOwnProperty(k)) r.push("\"" + k + "\":" + o[k]);
    return "{\"ok\":true" + (r.length ? "," + r.join(",") : "") + "}";
  }
  function agora() { return new Date().getTime(); }
  function sim(o, f) { try { return !!(o[f] && o[f]()); } catch (e) { return false; } }
  function tipo(p) {
    var a = "";
    if (sim(p, "isSequence") || sim(p, "isMulticamClip")) return "nest";
    if (sim(p, "isAdjustmentLayer")) return "ajuste";
    try { a = String(p.getMediaPath() || ""); } catch (e) { return ""; }
    // Com if: o Premiere le errado um "a ? b : c ? d : e".
    if (IMG.test(a)) return "imagem";
    if (SOM.test(a)) return "audio";
    if (/\.\w+$/.test(a)) return "video";
    return "";
  }
  function tipoClipe(c) {
    var i, n;
    if (String(c.mediaType) === "Audio") return "audio";
    if (sim(c, "isAdjustmentLayer")) return "ajuste";
    if (c.projectItem) return tipo(c.projectItem);
    for (i = 0; i < c.components.numItems; i++) {
      n = String(c.components[i].matchName);
      if (n === "AE.ADBE Text" || n === "AE.ADBE Graphic Group" || n === "AE.ADBE Shape") return "texto";
    }
    return "";
  }

  // Quantos itens a pasta tem e qual e o ultimo. So a conta nao basta: apagar um e criar outro logo depois deixa a mesma, e o novo passava
  // sem cor. O que entra vai para o fim da lista.
  function cara(p) { var l = p.children, n = l.numItems; return n ? n + ":" + String(l[n - 1].nodeId) : "0"; }
  // Compara a cara de cada pasta com a de antes e so abre as que mudaram. Na primeira vez em cada projeto, apenas anota.
  function olhar() {
    var ini = agora(), id = String(app.project.documentID), d = docs[id], i, n, f, x, nid;
    if (!d) d = docs[id] = { visto: {}, pastas: [{ p: app.project.rootItem, n: -1 }], fila: [], anota: true };
    if (!d.fila.length) for (i = d.pastas.length - 1; i >= 0; i--) {
      try { n = cara(d.pastas[i].p); } catch (e) { d.pastas.splice(i, 1); continue; }
      if (n !== d.pastas[i].n) d.fila.push({ q: d.pastas[i], n: n, i: 0 });
    }
    while (d.fila.length && agora() - ini < PRAZO) {
      f = d.fila[d.fila.length - 1];
      try {
        if (f.i >= f.q.p.children.numItems) { f.q.n = f.n; d.fila.pop(); continue; }
        x = f.q.p.children[f.i++];
        nid = String(x.nodeId);
        if (d.visto[nid]) continue;
        d.visto[nid] = 1;
        if (x.type === 2) { n = { p: x, n: -1 }; d.pastas.push(n); d.fila.unshift({ q: n, n: cara(x), i: 0 }); }
        else if (!d.anota) novos.push(x);
      } catch (e2) { f.q.n = -2; d.fila.pop(); }  // apagada no meio: a contagem seguinte decide
    }
    if (!d.fila.length) d.anota = false;
    if (duvida.length && !d.fila.length) { novos = novos.concat(duvida); duvida = []; }
    return texto({ falta: d.fila.length > 0, novos: novos.length });
  }
  function pintar(d) {
    var ini = agora(), n, pintou = 0, x, c;
    while (novos.length && agora() - ini < PRAZO) {
      x = novos.pop();
      try {
        c = tipo(x);
        n = vezes[String(x.nodeId)];
        // A cor mudou enquanto ele esperava: foi a pessoa.
        if (n && x.getColorLabel() !== n.cor) continue;
        if (c === "") { if (!n) n = vezes[String(x.nodeId)] = { n: 0, cor: x.getColorLabel() }; if (++n.n < 4) duvida.push(x); continue; }
        c = d.cores[c];
        if (c === undefined || c === "" || x.getColorLabel() === Number(c)) continue;
        x.setColorLabel(Number(c)); pintou++;
      } catch (e) {}
    }
    return texto({ pintou: pintou, novos: novos.length });
  }
  function esquecer() { novos = []; duvida = []; return texto({}); }
  // Poe na fila de pintar tudo o que ja esta no projeto, em pedacos. So o painel do Mac chama: la nao ha o menu da timeline.
  var varre = null;
  function tudo(d) {
    var ini = agora(), f, x;
    if (!varre || d.inicio) { varre = [{ p: app.project.rootItem, i: 0 }]; novos = []; }
    while (varre.length && agora() - ini < PRAZO) {
      f = varre[varre.length - 1];
      if (f.i >= f.p.children.numItems) { varre.pop(); continue; }
      x = f.p.children[f.i++];
      if (x.type === 2) varre.push({ p: x, i: 0 }); else novos.push(x);
    }
    return texto({ falta: varre.length > 0, novos: novos.length });
  }

  // Os selecionados, separados pela cor que vao ganhar. Quem pinta e o menu do Premiere, um grupo por vez.
  function separar(d) {
    var s = app.project.activeSequence, v = s ? s.getSelection() : [], i, c, l = [];
    guardada = []; grupos = {};
    for (i = 0; i < v.length; i++) {
      if (!v[i] || v[i].mediaType === undefined) continue;
      guardada.push(v[i]);
      try { c = d.cores[tipoClipe(v[i])]; } catch (e) { c = ""; }
      if (c === undefined || c === "") continue;
      if (!grupos[c]) { grupos[c] = []; l.push(Number(c)); }
      grupos[c].push(v[i]);
    }
    return texto({ cores: "[" + l.join(",") + "]", clipes: guardada.length });
  }
  function marcar(l) {
    var s = app.project.activeSequence, v = s.getSelection(), i;
    for (i = 0; i < v.length; i++) try { v[i].setSelected(false, false); } catch (e) {}
    for (i = 0; i < l.length; i++) try { l[i].setSelected(true, i === l.length - 1); } catch (e2) {}
  }
  function escolher(d) { marcar(grupos[d.cor] || []); return texto({}); }
  function devolver() { if (guardada) marcar(guardada); guardada = null; grupos = {}; return texto({}); }

  function seguro(f) { return function (d) { try { return f(d); } catch (e) { return "{\"ok\":false,\"erro\":\"n\\u00e3o deu para colorir\"}"; } }; }
  return { olhar: seguro(olhar), pintar: seguro(pintar), tudo: seguro(tudo), esquecer: seguro(esquecer), separar: seguro(separar), escolher: seguro(escolher), devolver: seguro(devolver) };
})();
