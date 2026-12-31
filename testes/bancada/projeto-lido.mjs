// Lê um .prproj salvo, sem o Premiere: acha estrago e diz o que mudou entre dois.
//   node projeto-lido.mjs <a.prproj>               conferir
//   node projeto-lido.mjs <a.prproj> <b.prproj>    conferir os dois e comparar
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
export const SEGUNDO = 254016000000;

// Cada objeto do projeto é um bloco com um só tab na frente. Os de dentro têm numeração própria.
export function abrir(arquivo) {
  const b = fs.readFileSync(arquivo);
  let t; try { t = (b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).toString('utf8'); } catch (e) { throw new Error('o arquivo está cortado ou corrompido: ' + e.message); }
  return lerTexto(t);
}
export function lerTexto(t) {
  t = t.replace(/\r\n/g, '\n');
  if (!/^\s*<\?xml/.test(t) || !/<PremiereData\b/.test(t)) throw new Error('não é um projeto do Premiere');
  if (!/<\/PremiereData>\s*$/.test(t)) throw new Error('o arquivo termina no meio');
  // Dado repetido o Premiere grava uma vez só: os outros vêm vazios, com a mesma marca. Aqui cada um recebe o seu de volta.
  const dados = new Map();
  for (const m of t.matchAll(/ BinaryHash="([^"]+)">([^<]*)</g)) if (m[2].trim() && !dados.has(m[1])) dados.set(m[1], m[2]);
  const orfaos = new Set();
  t = t.replace(/<([\w.:]+)([^<>]* BinaryHash="([^"]+)")(?:\/>|>\s*<\/\1>)/g, (x, n, a, marca) => { const d = dados.get(marca); if (d === undefined) { orfaos.add(marca); return x; } return `<${n}${a}>${d}</${n}>`; });
  const ids = new Map(), uids = new Map(), repetidos = [], sem = [];
  let i = t.indexOf('\n\t<') + 1;
  while (i > 0) {
    const fim = t.indexOf('\n', i), l = t.slice(i, fim), m = /^\t<([\w.:]+)([^>]*)>/.exec(l);
    let ate = fim;
    if (m && !m[2].endsWith('/') && !l.endsWith(`</${m[1]}>`)) { const f = `\n\t</${m[1]}>`, p = t.indexOf(f, i); if (p < 0) { sem.push(m[1]); break; } ate = p + f.length; }
    const a = m && /\bObject(U?)ID="([^"]+)"/.exec(m[2]);
    if (a) { const o = { tipo: m[1], id: a[2], u: !!a[1], de: i, xml: t.slice(i, ate) }, onde = a[1] ? uids : ids; if (onde.has(a[2])) repetidos.push(`${m[1]} ${a[2]}`); onde.set(a[2], o); }
    const p = t.indexOf('\n\t<', ate); i = p < 0 ? 0 : p + 1;
  }
  return { ids, uids, repetidos, sem, orfaos, texto: t };
}

const REF = /\bObject(U?)Ref="([^"]+)"/g;
// Alguns objetos guardam outros dentro de si, com numeração própria: "1" ali dentro não é o objeto 1 do projeto.
const proprios = (o) => { const x = o.xml, r = new Set(); if (x.indexOf(' Object', x.indexOf('>')) > 0) for (const m of x.slice(x.indexOf('>')).matchAll(/\bObject(U?)ID="([^"]+)"/g)) r.add(m[1] + m[2]); return r; };
// Para onde um objeto aponta, fora dele mesmo.
export const refs = (o) => { const d = proprios(o); return [...o.xml.matchAll(REF)].map((m) => ({ u: !!m[1], id: m[2] })).filter((r) => !d.has((r.u ? 'U' : '') + r.id)); };
const tag = (x, n) => { const m = new RegExp(`<${n}(?: [^>]*)?>([^<]*)</${n}>`).exec(x || ''); return m ? m[1] : undefined; };
const ref = (x, n) => { const m = new RegExp(`<${n}\\b[^>]*\\bObject(U?)Ref="([^"]+)"`).exec(x || ''); return m && { u: !!m[1], id: m[2] }; };
const bloco = (x, n) => { const a = x.search(new RegExp(`<${n}(?: [^>]*)?>`)), b = a < 0 ? -1 : x.indexOf(`</${n}>`, a); return b < 0 ? '' : x.slice(a, b); };
const lista = (x, n) => [...x.matchAll(new RegExp(`<${n} [^>]*\\bObject(U?)Ref="([^"]+)"`, 'g'))].map((m) => ({ u: !!m[1], id: m[2] }));
const acha = (p, r) => r && (r.u ? p.uids : p.ids).get(r.id);
const num = (v) => (/^-?\d*\.?\d+(e[+-]?\d+)?\.?$/i.test(v) || /^-?\d+\.$/.test(v) ? (/^-?\d+$/.test(v) ? v : String(+Number(v).toPrecision(9))) : v);
const limpo = (v) => v.split(/([,:;])/).map(num).join('');
const seg = (t) => (Number(t) / SEGUNDO).toFixed(3) + ' s';

// O nome da origem, e não o número: o número pode mudar ao salvar.
function origem(p, r) {
  const o = acha(p, r); if (!o) return '';
  const nome = tag(o.xml, 'FilePath') || tag(o.xml, 'Name') || tag(o.xml, 'Title') || '';
  return `${o.tipo}:${nome}`;
}
// O Pan de um áudio só vai para o arquivo depois que a sequência dele é aberta uma vez, sem ninguém mexer (visto no 27.0.1, sem mod nenhum).
// Parado no centro, tê-lo ou não é a mesma coisa. Fora do centro ou animado, continua contando.
function semPanNeutro(p, xml) {
  return xml.replace(/\n\s*<Panner ObjectRef="([^"]+)"\s*\/>/g, (t, id) => {
    const q = p.ids.get(id), l = q ? lista(bloco(q.xml, 'Params'), 'Param').map((x) => acha(p, x)) : [];
    return l.length === 1 && l[0] && /<Name>Pan<\/Name>/.test(l[0].xml) && tag(l[0].xml, 'IsTimeVarying') !== 'true' && Number(tag(l[0].xml, 'CurrentValue')) === 0.5 && /^-?\d+,0\.5,/.test(tag(l[0].xml, 'StartKeyframe') || '') ? '' : t;
  });
}
// O objeto com tudo o que ele usa, sem os números internos nem o que é só da tela.
function inteiro(p, o, visto = new Set()) {
  if (!o) return '?';
  if (visto.has(o)) return '~';
  visto.add(o);
  const d = proprios(o), x = semPanNeutro(p, o.xml).replace(/ Object(?:U?)ID="[^"]*"/g, '').replace(/ BinaryHash="[^"]*"/g, '')
    .replace(/\n\s*<(ID|ClipID|InUse|TL\.[\w.]+|MZ\.[\w.]+|monitor\.[\w.]+|Monitor\.[\w.]+)(?: [^>]*)?>[^<]*<\/\1>/g, '')
    // Ao salvar, o Premiere numera os clipes, guarda a seleção e um contador de um ou dois bytes por efeito. Nada disso é edição.
    .replace(/\n\s*<PremiereFilterPrivateData[^>]*>\s*[\w+/]{2,3}={1,2}\s*<\/PremiereFilterPrivateData>/g, '')
    // O tipo do som (fala, música, efeito) o Premiere adivinha sozinho, minutos depois; e o nome da escala do Transform varia com a tela.
    .replace(/\n\s*<(ESP\.(?:Tag|PresetGuid|ClipMixTypeID|AdjustmentsModeID|\w+Section[\w.]*))>[^<]*<\/\1>/g, '').replace(/<Name>(?: |Scale(?: Height| Width)?|Escala|Dimensionar(?: altura| largura)?|(?:Altura|Largura|Anchura) d[ae] escala)<\/Name>/g, '<Name>Scale</Name>')
    // No 24.0, um carimbo do arquivo de mídia, que ele preenche quando acaba de ler o som: zerado num salvamento, cheio no seguinte.
    .replace(/\n\s*<LastContentState>[^<]*<\/LastContentState>/g, '')
    // No 26.5, a velocidade normal às vezes vem escrita e às vezes não. Qualquer outra continua valendo.
    .replace(/\n\s*<PlaybackSpeed>1\.?<\/PlaybackSpeed>/g, '')
    .replace(/\n\s*<Properties(?: [^>]*)?>\s*<\/Properties>/g, '').replace(/\n\s*<Node(?: [^>]*)?>\s*<\/Node>/g, '')
    .replace(/<(StartKeyframe|Keyframes|CurrentValue)>([^<]*)</g, (_, n, v) => `<${n}>${limpo(v)}<`)
    .replace(/\bObject(U?)Ref="([^"]+)"/g, (t, u, id) => (d.has(u + id) ? t : u ? `{${origem(p, { u: true, id })}}` : `{${inteiro(p, p.ids.get(id), visto)}}`));
  visto.delete(o);
  return x;
}
const marca = (t) => createHash('sha1').update(t).digest('hex').slice(0, 12);

function parametros(p, o) {
  return lista(bloco(o.xml, 'Params'), 'Param').map((r, i) => {
    const q = acha(p, r); if (!q) return { nome: `#${i}`, valor: '?', chaves: [] };
    const k = (tag(q.xml, 'Keyframes') || '').split(';').filter(Boolean), anima = tag(q.xml, 'IsTimeVarying') === 'true';
    const parado = (tag(q.xml, 'StartKeyframe') || '').split(',').slice(1).join(',');
    // Texto e formas ficam em base64, em StartKeyframeValue: entra a marca, não o conteúdo.
    const grande = /<StartKeyframeValue[^>]*>([^<]*)</.exec(q.xml);
    return { nome: tag(q.xml, 'Name') || `#${i}`, valor: grande ? marca(grande[1].replace(/\s/g, '')) : limpo(parado), anima, chaves: anima ? k.map(limpo) : [] };
  });
}
function clipe(p, o, faixa) {
  const sub = acha(p, ref(o.xml, 'SubClip')), c = sub && acha(p, ref(sub.xml, 'Clip')), cadeia = acha(p, ref(bloco(o.xml, 'ComponentOwner'), 'Components'));
  const efeitos = (cadeia ? lista(cadeia.xml, 'Component').map((r) => acha(p, r)).filter(Boolean) : []).map((e) => ({ nome: tag(e.xml, 'MatchName') || tag(e.xml, 'DisplayName') || e.tipo, desligado: tag(e.xml, 'Bypass') === 'true', parametros: parametros(p, e) }));
  return {
    faixa, no: tag(bloco(o.xml, 'Node'), 'ID') || '', nome: (sub && tag(sub.xml, 'Name')) || '', de: Number(tag(o.xml, 'Start') || 0), ate: Number(tag(o.xml, 'End') || 0),
    entra: Number((c && tag(c.xml, 'InPoint')) || 0), sai: Number((c && tag(c.xml, 'OutPoint')) || 0), velocidade: num((c && tag(c.xml, 'PlaybackSpeed')) || '1'), mudo: tag(o.xml, 'IsMuted') || 'false',
    origem: sub ? origem(p, ref(sub.xml, 'MasterClip')) : '', efeitos, tudo: marca(inteiro(p, o)),
  };
}
export function sequencias(p) {
  const r = [];
  for (const s of p.uids.values()) {
    if (s.tipo !== 'Sequence') continue;
    const faixas = [];
    for (const g of lista(bloco(s.xml, 'TrackGroups'), 'Second').map((x) => acha(p, x)).filter(Boolean)) {
      const letra = { VideoTrackGroup: 'V', AudioTrackGroup: 'A' }[g.tipo] || 'D';
      lista(bloco(g.xml, 'Tracks'), 'Track').forEach((t, i) => {
        const f = acha(p, t); if (!f) return;
        const nome = letra + (i + 1);
        faixas.push({ nome, clipes: lista(bloco(f.xml, 'ClipItems'), 'TrackItem').map((x) => acha(p, x)).filter(Boolean).map((o) => clipe(p, o, nome)), transicoes: lista(bloco(f.xml, 'TransitionItems'), 'TrackItem').map((x) => marca(inteiro(p, acha(p, x)))) });
      });
    }
    const v = tag(s.xml, 'threshold\\.parenting');
    r.push({ uid: s.id, nome: tag(s.xml, 'Name') || '', faixas, vinculos: v || '' });
  }
  return r;
}

// Estrago: o que faria o Premiere recusar o projeto, perder clipe ou desenhar errado. Avisos: suspeito, mas abre.
export function conferir(p) {
  const erros = [], avisos = [];
  for (const x of p.sem) erros.push(`bloco ${x} sem fim`);
  for (const x of p.repetidos) erros.push(`número repetido: ${x}`);
  for (const o of [...p.ids.values(), ...p.uids.values()]) {
    for (const r of refs(o)) if (!acha(p, r)) erros.push(`${o.tipo} ${o.id} aponta para ${r.id}, que não existe`);
    const k = tag(o.xml, 'Keyframes');
    if (k) {
      let antes = -Infinity;
      for (const c of k.split(';').filter(Boolean)) { const v = c.split(','), t = Number(v[0]); if (!Number.isFinite(t) || /nan|inf/i.test(c)) { erros.push(`${tag(o.xml, 'Name') || o.tipo} ${o.id}: keyframe com número inválido`); break; } if (t <= antes) { erros.push(`${tag(o.xml, 'Name') || o.tipo} ${o.id}: keyframes fora de ordem ou repetidos em ${seg(t)}`); break; } antes = t; }
    }
  }
  const S = sequencias(p);
  for (const s of S) {
    const nos = new Set();
    for (const f of s.faixas) {
      let fim = -Infinity, ultimo = null;
      for (const c of [...f.clipes].sort((a, b) => a.de - b.de)) {
        const onde = `${s.nome} ${f.nome} "${c.nome}" em ${seg(c.de)}`;
        if (!(c.ate > c.de)) erros.push(`${onde}: termina antes de começar`);
        if (c.de < fim) erros.push(`${onde}: por cima de "${ultimo.nome}"`);
        if (c.sai && c.sai <= c.entra) erros.push(`${onde}: saída antes da entrada`);
        if (!c.origem) erros.push(`${onde}: sem mídia de origem`);
        if (c.no && nos.has(c.no)) erros.push(`${onde}: número de clipe repetido (${c.no})`);
        if (c.no) nos.add(c.no);
        if (c.ate > fim) { fim = c.ate; ultimo = c; }
      }
    }
    if (s.vinculos) {
      let v; try { v = JSON.parse(s.vinculos.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')); } catch { erros.push(`${s.nome}: os vínculos do Parenting não podem ser lidos`); }
      for (const l of (v && v.l) || []) for (const [q, id] of [['filho', l.f], ['pai', l.p]]) if (id && !nos.has(String(parseInt(id, 16)))) avisos.push(`${s.nome}: vínculo com ${q} que não está na sequência (${id})`);
    }
  }
  return { erros, avisos, sequencias: S };
}

const CAMPOS = [['faixa', 'faixa', String], ['nome', 'nome', String], ['de', 'começo', seg], ['ate', 'fim', seg], ['entra', 'entrada', seg], ['sai', 'saída', seg], ['velocidade', 'velocidade', String], ['mudo', 'desligado', String], ['origem', 'mídia', String]];
const curto = (v) => v.split(',')[0].slice(0, 40);
function difClipe(a, b) {
  const r = CAMPOS.filter(([k]) => a[k] !== b[k]).map(([k, n, f]) => `${n}: ${f(a[k])} → ${f(b[k])}`);
  const na = a.efeitos.map((e) => e.nome), nb = b.efeitos.map((e) => e.nome);
  if (na.join() !== nb.join()) r.push(`efeitos: [${na.join(', ')}] → [${nb.join(', ')}]`);
  else a.efeitos.forEach((e, i) => {
    const f = b.efeitos[i];
    if (e.desligado !== f.desligado) r.push(`${e.nome}: ${f.desligado ? 'desligado' : 'ligado'}`);
    if (e.parametros.length !== f.parametros.length) { r.push(`${e.nome}: ${e.parametros.length} → ${f.parametros.length} controles`); return; }
    e.parametros.forEach((q, j) => {
      const w = f.parametros[j];
      if (q.chaves.length !== w.chaves.length) r.push(`${e.nome} › ${q.nome}: ${q.chaves.length} → ${w.chaves.length} keyframes`);
      else if (q.chaves.join(';') !== w.chaves.join(';')) r.push(`${e.nome} › ${q.nome}: keyframe mudou`);
      else if (!q.anima && !w.anima && q.valor !== w.valor) r.push(`${e.nome} › ${q.nome}: ${curto(q.valor)} → ${curto(w.valor)}`);
    });
  });
  if (!r.length && a.tudo !== b.tudo) r.push('outra coisa mudou (máscara, marcador, cor ou dado interno)');
  return r;
}
// Casa os clipes: idênticos primeiro, depois pelo número, depois pelo lugar. O que sobra sumiu ou apareceu.
export function comparar(antes, depois) {
  const r = [], A = new Map(antes.map((s) => [s.uid, s])), B = new Map(depois.map((s) => [s.uid, s]));
  for (const s of antes) if (!B.has(s.uid)) r.push(`${s.nome}: a sequência sumiu`);
  for (const s of depois) if (!A.has(s.uid)) r.push(`${s.nome}: sequência nova`);
  for (const a of antes) {
    const b = B.get(a.uid); if (!b) continue;
    if (a.nome !== b.nome) r.push(`${a.nome}: agora se chama ${b.nome}`);
    if (a.faixas.map((f) => f.nome).join() !== b.faixas.map((f) => f.nome).join()) r.push(`${a.nome}: ${a.faixas.length} → ${b.faixas.length} faixas`);
    if (a.vinculos !== b.vinculos) r.push(`${a.nome}: os vínculos do Parenting mudaram`);
    for (const f of a.faixas) { const g = b.faixas.find((x) => x.nome === f.nome); if (g && f.transicoes.join() !== g.transicoes.join()) r.push(`${a.nome} ${f.nome}: transições mudaram (${f.transicoes.length} → ${g.transicoes.length})`); }
    let x = a.faixas.flatMap((f) => f.clipes), y = b.faixas.flatMap((f) => f.clipes);
    const pares = [];
    for (const chave of [(c) => [c.faixa, c.de, c.ate, c.no, c.tudo].join('|'), (c) => c.no && `${c.faixa[0]}|${c.no}`, (c) => [c.faixa, c.de, c.origem].join('|'), (c) => [c.faixa, c.ate, c.origem].join('|')]) {
      const m = new Map(); for (const c of y) { const k = chave(c); if (k) (m.get(k) || m.set(k, []).get(k)).push(c); }
      const usado = new Set();
      x = x.filter((c) => { const l = m.get(chave(c)), d = l && l.shift(); if (!d) return true; usado.add(d); pares.push([c, d]); return false; });
      y = y.filter((c) => !usado.has(c));
    }
    const diz = (c) => `${a.nome} ${c.faixa} "${c.nome}" em ${seg(c.de)}`;
    for (const [c, d] of pares) for (const t of difClipe(c, d)) r.push(`${diz(c)}: ${t}`);
    for (const c of x) r.push(`${diz(c)}: o clipe sumiu`);
    for (const c of y) r.push(`${diz(c)}: clipe novo`);
  }
  return r;
}
export const resumo = (S) => { const c = S.flatMap((s) => s.faixas.flatMap((f) => f.clipes)), p = c.flatMap((x) => x.efeitos.flatMap((e) => e.parametros)); return { sequencias: S.length, clipes: c.length, efeitos: c.reduce((n, x) => n + x.efeitos.length, 0), keyframes: p.reduce((n, x) => n + x.chaves.length, 0) }; };

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arq = process.argv.slice(2, 4); let ruim = 0;
  if (!arq.length) { console.error('Uso: node projeto-lido.mjs <a.prproj> [b.prproj]'); process.exit(2); }
  const l = arq.map((f) => {
    const t = Date.now(); let c; try { c = conferir(abrir(f)); } catch (e) { console.log(`FALHOU ${f}: ${e.message}`); process.exit(1); }
    ruim += c.erros.length;
    console.log(`${c.erros.length ? 'FALHOU' : 'ok    '} ${f}  ${JSON.stringify(resumo(c.sequencias))}  ${Date.now() - t} ms`);
    for (const e of c.erros.slice(0, 40)) console.log('    ' + e); for (const e of c.avisos.slice(0, 20)) console.log('    aviso: ' + e);
    return c;
  });
  if (l[1]) { const d = comparar(l[0].sequencias, l[1].sequencias); console.log(d.length ? `${d.length} mudanças` : 'iguais'); for (const x of d.slice(0, 60)) console.log('    ' + x); }
  process.exit(ruim ? 1 : 0);
}
