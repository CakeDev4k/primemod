// O que ha em cada faixa da sequencia aberta: uma amostra dos clipes, com o tipo e a duracao. ES3 e so ASCII.
// Quem decide o tipo da faixa e tipos.js. So le: nada aqui muda o projeto.
$.thresholdIcones = (function () {
  var PRAZO = 20;    // ms por chamada: o Premiere para enquanto o script roda
  var AMOSTRA = 40;  // clipes por faixa: numa de milhares, os espalhados ja dizem o que ela e
  var IMG = /\.(png|jpe?g|jfif|gif|bmp|dib|tiff?|tga|psd|psb|ai|eps|webp|heic|heif|exr|dpx|svg|dng|cr2|nef|arw)$/i;
  var SOM = /\.(wav|mp3|aac|m4a|aiff?|flac|ogg|opus|wma|ac3|mpa|caf|bwf)$/i;
  var GRAF = /\.(aegraphic|prgraphic|mogrt)$/i;
  var lendo = null;
  function txt(v) { return '"' + String(v).replace(/[\\"\x00-\x1f\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + '"'; }
  function agora() { return new Date().getTime(); }
  function sim(o, f) { try { return !!(o[f] && o[f]()); } catch (e) { return false; } }
  // O fim do caminho: o nome e as duas pastas acima dele, que costumam dizer se e musica ou efeito.
  function fim(p) { return String(p).split(/[\\\/]/).slice(-3).join("/"); }
  function segundos(p) { try { return Math.round((p.getOutPoint().seconds - p.getInPoint().seconds) * 10) / 10; } catch (e) { return 0; } }
  function item(p, som) {
    var a = "";
    if (sim(p, "isSequence") || sim(p, "isMulticamClip")) return { t: "n", a: "", s: 0 };
    if (sim(p, "isAdjustmentLayer")) return { t: "a", a: "", s: 0 };
    try { a = String(p.getMediaPath() || ""); } catch (e) {}
    // Um if por vez: o Premiere le errado um "a ? b : c ? d : e".
    if (GRAF.test(a)) return { t: "t", a: "", s: 0 };
    if (IMG.test(a)) return { t: "i", a: "", s: 0 };
    if (SOM.test(a)) return { t: "s", a: fim(a), s: som ? segundos(p) : 0 };
    if (/\.\w+$/.test(a)) return { t: "v", a: som ? fim(a) : "", s: 0 };
    return { t: "", a: "", s: 0 };
  }
  function grafico(c) {
    var i, n;
    for (i = 0; i < c.components.numItems; i++) {
      n = String(c.components[i].matchName);
      if (n === "AE.ADBE Text" || n === "AE.ADBE Graphic Group" || n === "AE.ADBE Shape") return true;
    }
    return false;
  }
  function clipe(c, som, vistos) {
    var p = c.projectItem, r = null, k;
    if (!som && sim(c, "isAdjustmentLayer")) r = { t: "a", a: "", s: 0 };
    else if (p) {
      k = (som ? "s" : "v") + p.nodeId;
      if (!vistos[k]) vistos[k] = item(p, som);
      r = vistos[k];
    }
    if (!som && (!r || r.t === "")) r = { t: grafico(c) ? "t" : "", a: "", s: 0 };
    if (!r) r = { t: "", a: "", s: 0 };
    // ini reconhece a faixa se ela mudar de numero; d e quanto o clipe pesa.
    return "[" + txt(r.t) + "," + Math.round(Number(c.start.seconds) * 100) / 100 + "," + Math.round((Number(c.end.seconds) - Number(c.start.seconds)) * 100) / 100 + "," + txt(r.a) + "," + r.s + "]";
  }
  // O resumo muda quando um clipe entra ou sai de uma faixa, ou quando uma faixa e criada, apagada ou ganha outro nome.
  function estado() {
    var s = app.project.activeSequence, n = [], i, k, fs;
    if (!s) return "{\"ok\":true,\"seq\":\"\",\"resumo\":\"\",\"lingua\":" + txt($.locale) + "}";
    for (k = 0; k < 2; k++) {
      fs = k ? s.audioTracks : s.videoTracks;
      n.push(k ? "a" : "v");
      for (i = 0; i < fs.numTracks; i++) n.push(fs[i].clips.numItems + ":" + fs[i].name);
    }
    return "{\"ok\":true,\"seq\":" + txt(s.sequenceID) + ",\"resumo\":" + txt(n.join("|")) + ",\"lingua\":" + txt($.locale) + "}";
  }
  function comecar() {
    var s = app.project.activeSequence;
    lendo = s ? { s: s, id: String(s.sequenceID), som: false, t: 0, i: 0, vistos: {} } : null;
    return "{\"ok\":true}";
  }
  // Um pedaco por vez. Cada parte: [video ou audio, numero da faixa, nome, clipes].
  function ler() {
    var ini = agora(), l = lendo, partes = [], fs, f, n, passo, cs, falta = false;
    if (l && (!app.project.activeSequence || String(app.project.activeSequence.sequenceID) !== l.id)) { lendo = null; return "{\"ok\":true,\"falta\":false,\"trocou\":true,\"partes\":[]}"; }
    while (l) {
      fs = l.som ? l.s.audioTracks : l.s.videoTracks;
      if (l.t >= fs.numTracks) { if (l.som) { lendo = null; break; } l.som = true; l.t = 0; l.i = 0; continue; }
      f = fs[l.t]; n = f.clips.numItems; passo = Math.max(1, n / AMOSTRA); cs = [];
      while (l.i * passo < n && l.i < AMOSTRA) {
        try { cs.push(clipe(f.clips[Math.floor(l.i * passo)], l.som, l.vistos)); } catch (e) {}
        l.i++;
        if (agora() - ini >= PRAZO) { falta = true; break; }
      }
      partes.push("[" + (l.som ? 1 : 0) + "," + l.t + "," + txt(f.name) + ",[" + cs.join(",") + "]]");
      if (falta) break;
      l.t++; l.i = 0;
      if (agora() - ini >= PRAZO) { falta = true; break; }
    }
    return "{\"ok\":true,\"falta\":" + falta + ",\"trocou\":false,\"partes\":[" + partes.join(",") + "]}";
  }
  function seguro(f) { return function (d) { try { return f(d); } catch (e) { return "{\"ok\":false,\"erro\":\"n\\u00e3o deu para ler as faixas\"}"; } }; }
  return { estado: seguro(estado), comecar: seguro(comecar), ler: seguro(ler) };
})();
