// Faz um projeto pesado de mentira a partir do de teste, sem o Premiere: node projeto-pesado.mjs [opções]
//   --clipes 1500  --faixas 20  --keyframes 60  --de <base.prproj>  --para <saída.prproj>
// Multiplica os clipes que já existem na base (imagem, texto, nest, efeitos e som) numa sequência "Pesada". A base não é tocada.
// Sai em projeto/teste-parent-pesado.prproj: o nome começa com "teste-parent" para as provas aceitarem.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { abrir, lerTexto, conferir, resumo, refs, SEGUNDO } from './projeto-lido.mjs';
const aqui = path.dirname(fileURLToPath(import.meta.url));

const tag = (x, n) => (new RegExp(`<${n}(?: [^>]*)?>([^<]*)</${n}>`).exec(x || '') || [])[1];
const primeira = (x, n) => (new RegExp(`<${n}\\b[^>]*\\bObjectU?Ref="([^"]+)"`).exec(x || '') || [])[1];
const troca = (x, n, v) => x.replace(new RegExp(`(<${n}(?: [^>]*)?>)[^<]*(</${n}>)`), (_, a, b) => a + v + b);
const itens = (x) => { const a = x.indexOf('<ClipItems'), b = x.indexOf('</ClipItems>'); return [...x.slice(a, b).matchAll(/<TrackItem Index="\d+" ObjectRef="(\d+)"\/>/g)].map((m) => m[1]); };
const poeItens = (x, ids) => {
  const l = ids.length ? `<TrackItems Version="1">\n${ids.map((id, i) => `\t\t\t\t\t<TrackItem Index="${i}" ObjectRef="${id}"/>`).join('\n')}\n\t\t\t\t</TrackItems>\n\t\t\t\t` : '';
  return x.replace(/(<ClipItems[^>]*>\s*)(?:<TrackItems[^>]*>[\s\S]*?<\/TrackItems>\s*)?/, (_, a) => a + l)
    .replace(/(<TransitionItems[^>]*>\s*)<TrackItems[^>]*>[\s\S]*?<\/TrackItems>\s*/, '$1');
};

export function pesado(p, { clipes = 1500, faixas = 20, keyframes = 60 } = {}) {
  const novos = [], mudou = new Map(), le = (o) => mudou.get(o) ?? o.xml;
  let id = Math.max(...[...p.ids.keys()].map(Number)) + 1, semente = 0;
  // Sempre os mesmos números: duas medições usam o mesmo projeto.
  const guid = () => { const h = createHash('md5').update('pesado' + semente++).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20)}`; };
  let no = 0; for (const m of p.texto.matchAll(/<ID>(\d+)<\/ID>/g)) if (Number(m[1]) < 2 ** 31) no = Math.max(no, Number(m[1])); // 4294967295 quer dizer "nenhum"

  const seqs = [...p.uids.values()].filter((o) => o.tipo === 'Sequence');
  const grupos = (s) => [...s.xml.matchAll(/<Second ObjectRef="(\d+)"/g)].map((m) => p.ids.get(m[1])).filter(Boolean);
  const trilhas = (g) => [...g.xml.matchAll(/<Track Index="\d+" ObjectURef="([^"]+)"/g)].map((m) => p.uids.get(m[1])).filter(Boolean);
  // Que sequências um clipe usa, direto ou por dentro: a Pesada não pode conter a si mesma.
  const usa = (o, visto = new Set()) => {
    if (!o || visto.has(o)) return visto;
    visto.add(o);
    for (const r of refs(o)) usa((r.u ? p.uids : p.ids).get(r.id), visto);
    return visto;
  };
  // A sequência que vira Pesada: a que nenhuma outra usa, com mais faixas de vídeo.
  const usadas = new Map(seqs.map((s) => [s, usa(s)]));
  const alvo = seqs.filter((s) => !seqs.some((x) => x !== s && usadas.get(x).has(s))).sort((a, b) => trilhas(grupos(b)[0]).length - trilhas(grupos(a)[0]).length)[0];
  if (!alvo) throw new Error('a base não tem uma sequência livre');

  // Moldes: um clipe de cada jeito (mídia + efeitos), de qualquer sequência.
  const moldes = { V: new Map(), A: new Map() };
  for (const s of seqs) for (const g of grupos(s)) for (const t of trilhas(g)) for (const i of itens(t.xml)) {
    const o = p.ids.get(i), k = { VideoClipTrackItem: 'V', AudioClipTrackItem: 'A' }[o && o.tipo]; if (!k || usa(o).has(alvo)) continue;
    const sub = p.ids.get(primeira(o.xml, 'SubClip')), c = sub && p.ids.get(primeira(sub.xml, 'Clip')), cadeia = p.ids.get(primeira(o.xml, 'Components'));
    const ini = Number(tag(c && c.xml, 'InPoint')), fim = Number(tag(c && c.xml, 'OutPoint'));
    if (!(fim > ini) || (k === 'V' && !/<SubClip /.test(o.xml))) continue;
    const ef = [...((cadeia && cadeia.xml) || '').matchAll(/<Component Index="\d+" ObjectRef="(\d+)"/g)].map((m) => tag((p.ids.get(m[1]) || {}).xml, 'MatchName'));
    moldes[k].set([primeira(sub.xml, 'MasterClip'), ef.join()].join('|'), o);
  }
  const V = [...moldes.V.values()], A = [...moldes.A.values()];
  if (!V.length) throw new Error('a base não tem clipe de vídeo para copiar');

  // Copia o clipe e o que é só dele. A mídia e a sequência de dentro continuam as mesmas.
  const copia = (o, muda) => {
    const de = new Map(), pilha = [o];
    while (pilha.length) { const x = pilha.pop(); if (de.has(x.id)) continue; de.set(x.id, String(id++)); for (const r of refs(x)) { const y = !r.u && p.ids.get(r.id); if (y && !/Source$|Stream$/.test(y.tipo)) pilha.push(y); } }
    for (const [velho, novo] of de) {
      let x = p.ids.get(velho).xml.replace(/\bObjectRef="(\d+)"/g, (t, r) => (de.has(r) ? `ObjectRef="${de.get(r)}"` : t)).replace(/ObjectID="\d+"/, `ObjectID="${novo}"`);
      if (/<ClipID>/.test(x)) x = troca(x, 'ClipID', guid());
      novos.push(muda(x, p.ids.get(velho)));
    }
    return de.get(o.id);
  };
  const lugar = (x, de, ate) => {
    x = x.replace(/\n\s*<(Start|End)>\d+<\/\1>/g, '').replace(/(\n\s*)<\/TrackItem>/, (_, r) => `${de ? `${r}\t<Start>${de}</Start>` : ''}${r}\t<End>${ate}</End>${r}</TrackItem>`);
    return /<TrackItem [^>]*>\s*<Node[\s\S]*?<ID>/.test(x) ? x.replace(/(<Node[\s\S]*?<ID>)\d+/, (_, a) => a + ++no) : x;
  };
  // A escala do Movimento sobe e desce entre 80 e 120%, espalhada pelo clipe.
  const anima = (x, ini, dura) => {
    if (!/<Name>Scale<\/Name>/.test(x) || !/<ParameterID>2<\/ParameterID>/.test(x) || !/<StartKeyframe>/.test(x)) return x;
    const k = Array.from({ length: keyframes }, (_, i) => `${ini + Math.floor((dura * i) / keyframes)},${i % 2 ? 120 : 80}.,0,0,0,0.16666666666666666,0,0.16666666666666666`).join(';') + ';';
    x = x.replace(/\n\s*<(Keyframes|IsTimeVarying)>[^<]*<\/\1>/g, '');
    return x.replace(/(\n\s*)(<Name>Scale<\/Name>)/, '$1$2$1<IsTimeVarying>true</IsTimeVarying>').replace(/(\n\s*)(<StartKeyframe>[^<]*<\/StartKeyframe>)/, (_, r, s) => `${r}${s}${r}<Keyframes>${k}</Keyframes>`);
  };

  const quadro = Number(tag(grupos(alvo)[0].xml, 'FrameRate')) || 10594584000;
  const encher = (g, total, quantas, M, criaFaixas) => {
    let T = trilhas(g);
    if (criaFaixas && T.length < quantas) {
      let gx = le(g), prox = Number(tag(gx, 'NextTrackID')) || T.length + 1;
      for (let i = T.length; i < quantas; i++) {
        const u = guid(), x = troca(troca(poeItens(T[0].xml, []).replace(/ObjectUID="[^"]+"/, `ObjectUID="${u}"`), 'ID', prox++), 'Index', i).replace(/(<(?:ClipItems|TransitionItems)[\s\S]*?<Index>)\d+/g, (_, a) => a + i);
        T.push({ xml: x, novo: true, id: u, tipo: T[0].tipo });
        gx = gx.replace(/(\n\s*)<\/Tracks>/, (_, r) => `${r}\t<Track Index="${i}" ObjectURef="${u}"/>${r}</Tracks>`);
      }
      mudou.set(g, troca(gx, 'NextTrackID', prox));
    }
    T = T.slice(0, Math.max(quantas, 1));
    const cheias = T.map(() => []), fim = T.map(() => 0);
    for (let n = 0; n < total && M.length; n++) {
      const f = n % T.length, o = M[(n + Math.floor(n / T.length)) % M.length], sub = p.ids.get(primeira(o.xml, 'SubClip')), c = p.ids.get(primeira(sub.xml, 'Clip'));
      const ini = Number(tag(c.xml, 'InPoint')), todo = Number(tag(c.xml, 'OutPoint')) - ini;
      const dura = Math.max(quadro, Math.floor(Math.min(todo, (1 + (n * 7) % 5) * SEGUNDO) / quadro) * quadro), de = fim[f]; fim[f] += dura;
      cheias[f].push(copia(o, (x, era) => (era === o ? lugar(x, de, de + dura) : era === c ? troca(x, 'OutPoint', ini + dura) : g.tipo === 'VideoTrackGroup' ? anima(x, ini, dura) : x)));
    }
    trilhas(g).concat(T.filter((t) => t.novo)).forEach((t) => { const i = T.indexOf(t), x = poeItens(t.xml, i < 0 ? [] : cheias[i]); if (t.novo) novos.push(x); else mudou.set(t, x); });
  };
  const [gv, ga] = [grupos(alvo).find((g) => g.tipo === 'VideoTrackGroup'), grupos(alvo).find((g) => g.tipo === 'AudioTrackGroup')];
  const som = A.length && ga ? Math.floor(clipes / 4) : 0;
  encher(gv, clipes - som, faixas, V, true);
  if (ga) encher(ga, som, trilhas(ga).length, A, false);

  // Nome novo na sequência e no item do projeto; sem os vínculos e grupos dos clipes que saíram.
  const velho = tag(alvo.xml, 'Name');
  mudou.set(alvo, troca(alvo.xml.replace(/\n\s*<threshold\.parenting>[^<]*<\/threshold\.parenting>/, '').replace(/(<LinkContainer[^>]*>)[\s\S]*?(\s*<\/LinkContainer>)/, '$1$2'), 'Name', 'Pesada'));
  for (const m of p.uids.values()) if (m.tipo === 'MasterClip' && tag(m.xml, 'Name') === velho && usa(m).has(alvo)) {
    mudou.set(m, troca(m.xml, 'Name', 'Pesada'));
    for (const q of p.uids.values()) if (q.tipo === 'ClipProjectItem' && primeira(q.xml, 'MasterClip') === m.id) mudou.set(q, troca(q.xml, 'Name', 'Pesada'));
  }
  // Remonta trocando só o que mudou, na ordem do arquivo.
  const partes = []; let fimAntes = 0;
  for (const [o, x] of [...mudou].sort((a, b) => a[0].de - b[0].de)) { partes.push(p.texto.slice(fimAntes, o.de), x); fimAntes = o.de + o.xml.length; }
  partes.push(p.texto.slice(fimAntes).replace(/\n<\/PremiereData>\s*$/, ''));
  return partes.join('') + '\n' + novos.join('\n') + '\n</PremiereData>\n';
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const o = {}, a = process.argv.slice(2);
  for (let i = 0; i < a.length; i += 2) { const k = a[i].replace(/^--/, ''); if (!['clipes', 'faixas', 'keyframes', 'de', 'para'].includes(k) || a[i + 1] === undefined) { console.error('Não conheço ' + a[i]); process.exit(2); } o[k] = /^(de|para)$/.test(k) ? a[i + 1] : Number(a[i + 1]); }
  const de = o.de || path.join(aqui, 'projeto', 'teste-parent.prproj'), para = o.para || path.join(aqui, 'projeto', 'teste-parent-pesado.prproj');
  if (path.resolve(de) === path.resolve(para)) { console.error('A saída não pode ser a própria base'); process.exit(2); }
  const t = Date.now(), x = pesado(abrir(de), o), c = conferir(lerTexto(x));
  if (c.erros.length) { console.error('Saiu com estrago, não gravei:\n' + c.erros.slice(0, 15).join('\n')); process.exit(1); }
  fs.writeFileSync(para, zlib.gzipSync(x));
  console.log(`${para}\n${JSON.stringify(resumo(c.sequencias))}  ${(x.length / 1e6).toFixed(0)} MB por dentro, ${(fs.statSync(para).size / 1e6).toFixed(1)} MB no disco, ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
