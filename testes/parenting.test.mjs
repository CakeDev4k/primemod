// node --test testes/parenting.test.mjs     (não usa o Premiere)
// A posição certa de cada canto do clipe é calculada à parte, com matrizes inteiras.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const V = require('../js/vinculo.js'), P = require('../js/parenting.js'), Falso = require('./parenting-falso.js');
const texto = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const host = texto('../jsx/host.jsx'), motor = texto('../uxp/parenting/main.js');
test.after(() => setTimeout(() => process.exit(), 50)); // o gravador é um laço sem fim

const mul = (a, b) => [a[0] * b[0] + a[1] * b[3], a[0] * b[1] + a[1] * b[4], a[0] * b[2] + a[1] * b[5] + a[2], a[3] * b[0] + a[4] * b[3], a[3] * b[1] + a[4] * b[4], a[3] * b[2] + a[4] * b[5] + a[5]];
const T = (x, y) => [1, 0, x, 0, 1, y], E = (s) => [s, 0, 0, 0, s, 0], G = (g) => { const c = Math.cos(g * Math.PI / 180), s = Math.sin(g * Math.PI / 180); return [c, -s, 0, s, c, 0]; };
const inv = (m) => { const d = m[0] * m[4] - m[1] * m[3]; return [m[4] / d, -m[1] / d, (m[1] * m[5] - m[2] * m[4]) / d, -m[3] / d, m[0] / d, (m[2] * m[3] - m[0] * m[5]) / d]; };
const pt = (m, x, y) => [m[0] * x + m[1] * y + m[2], m[3] * x + m[4] * y + m[5]];

function novo() {
  const S = Falso({ host, motor }), X = P.criar({ host: S.host, pede: S.pede, espera: (ms) => new Promise((f) => setTimeout(f, ms)) });
  const tam = (c) => { if (!c.info) return [1920, 1080]; const [w, h] = c.info.match(/\d+/g).map(Number), f = c.ajuste ? Math.min(1920 / w, 1080 / h) : 1; return [w * f, h * f]; };
  const no = (c, q) => q * S.Q - Number(c.ini) + Number(c.inp);
  // Movimento no quadro q, com ou sem a âncora; e o que aparece na tela, com o Transform.
  const mov = (id, q, anc) => { const c = S.clip(id), v = (i) => S.val(S.mov(id)[i], no(c, q)), [w, h] = tam(c), a = v(5), m = mul(mul(T(v(0)[0] * 1920, v(0)[1] * 1080), G(v(4))), E(v(1) / 100)); return anc ? mul(m, T(-a[0] * w, -a[1] * h)) : m; };
  const tela = (id, q) => { const e = S.efeitos(id).at(-1), c = S.clip(id), [w, h] = tam(c); if (!e) return mov(id, q, true); const v = (i) => S.val(e.p[i], no(c, q)); return mul(mov(id, q, true), mul(mul(mul(T(v(1)[0] * w, v(1)[1] * h), G(v(7))), E(v(3) / 100)), T(-w / 2, -h / 2))); };
  const longe = (id, a, b) => { const [w, h] = tam(S.clip(id)); return Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => { const m = pt(a, x, y), n = pt(b, x, y); return Math.hypot(m[0] - n[0], m[1] - n[1]); })); };
  const pior = (id, certo) => { const c = S.clip(id); let w = 0; for (let q = c.ini / S.Q; q < c.fim / S.Q; q++) w = Math.max(w, longe(id, tela(id, q), certo(q))); return w; };
  const L = () => JSON.parse(S.st.dados || '{"l":[]}').l;
  return { S, X, mov, tela, longe, pior, L };
}
// Pai em 10–130, filho em 0–150 com âncora fora do centro, ajuste ao quadro e entrada cortada.
function cena(x) {
  const { S } = x;
  S.novo('pai', 1, 10, 130, { info: '600 x 309 (1,0), Straight Alpha', entrada: 107892 });
  S.novo('filho', 0, 0, 150, { info: '2260 x 2260 (1,0)', ajuste: true, entrada: 40 });
  S.anima('pai', 0, [[20, [0.5, 0.5]], [80, [0.7, 0.3]]]); S.anima('pai', 4, [[20, 0], [100, 400]]); S.anima('pai', 1, [[30, 100], [90, 180]]);
  S.mov('pai')[1].suave = true;
  S.anima('filho', 1, [[40, 60], [110, 90]]); S.mov('filho')[5].v = [0.3, 0.8]; S.mov('filho')[0].v = [0.4, 0.6]; S.mov('filho')[4].v = 25;
  S.agulha = 50 * S.Q;
}
const segue = (x, p, f, q0) => { const p0 = inv(x.mov(p, q0)); return (q) => mul(mul(x.mov(p, q), p0), x.mov(f, q, true)); };

test('a lista de keyframes veio fora de ordem do Premiere: regravar troca todos, sem erro', async () => {
  const x = novo(); cena(x); await x.X.ligar('SEQ-1', ['filho'], 'pai');
  const certo = segue(x, 'pai', 'filho', 50); x.S.baralha = true; x.S.anima('pai', 0, [[20, [0.5, 0.5]], [80, [0.2, 0.9]]]);
  const r = await x.X.refazer('SEQ-1', false, false); assert.deepEqual([r.n, [...r.erros]], [1, []]);
  assert.ok(x.pior('filho', certo) < 0.1);
});

test('a conta: ida e volta, contra matrizes inteiras', () => {
  let sem = 7;
  const al = (a, b) => { sem = sem * 16807 % 2147483647; return a + (b - a) * sem / 2147483647; }, pose = () => ({ x: al(-500, 2400), y: al(-300, 1400), e: al(0.1, 3), r: al(-900, 900), ax: al(0, 600), ay: al(0, 600) });
  for (let n = 0; n < 2000; n++) {
    const f = pose(), a = pose(), b = pose(), d = V.mudanca(b, a), z = V.doEfeito(f, V.efeito(f, d, 554, 553), 554, 553);
    for (const k of ['x', 'y', 's', 'r']) assert.ok(Math.abs(d[k] - z[k]) < 1e-6 * (1 + Math.abs(d[k])), k);
  }
  assert.ok(V.circulo([{ f: 'b', p: 'a' }], 'a', 'b') && V.circulo([], 'a', 'a') && !V.circulo([{ f: 'b', p: 'a' }], 'c', 'b'));
});

test('ligar não tira o filho do lugar, não toca no Movimento e desfaz inteiro', async () => {
  const x = novo(), { S } = x;
  cena(x);
  const antes = JSON.stringify(S.st), mov = JSON.stringify(S.mov('filho')), certo = segue(x, 'pai', 'filho', 50);
  await x.X.ligar('SEQ-1', ['filho'], 'pai');
  assert.ok(x.longe('filho', x.tela('filho', 50), x.mov('filho', 50, true)) < 0.05);
  assert.ok(x.pior('filho', certo) < 0.05, String(x.pior('filho', certo)));
  assert.equal(JSON.stringify(S.mov('filho')), mov);
  assert.equal(S.passos.length, 2);
  assert.equal((await x.X.refazer('SEQ-1', true)).n, 0, 'logo depois não há o que refazer');
  S.volta(); assert.ok(x.longe('filho', x.tela('filho', 90), x.mov('filho', 90, true)) < 1e-6, 'só o efeito neutro');
  S.volta(); assert.equal(JSON.stringify(S.st), antes);
});

test('mudou o pai ou o filho: acompanha num passo só', async () => {
  const x = novo(), { S } = x;
  cena(x);
  await x.X.ligar('SEQ-1', ['filho'], 'pai');
  const p0 = inv(x.mov('pai', 50)), certo = (q) => mul(mul(x.mov('pai', q), p0), x.mov('filho', q, true));
  for (const f of [() => S.anima('pai', 0, [[25, [0.1, 0.2]], [120, [0.2, 0.4]]]), () => { S.mov('pai')[4].suave = true; }, () => S.anima('filho', 0, [[5, [0.2, 0.2]], [140, [0.8, 0.8]]]),
    () => { S.mov('filho')[5].v = [0.5, 0.5]; }, () => { const c = S.clip('pai'); c.ini = String(30 * S.Q); c.fim = String(150 * S.Q); }, () => { S.clip('filho').ajuste = false; }, () => [0, 1, 4].forEach((i) => S.anima('pai', i, null))]) {
    S.muda(f);
    const n = S.passos.length;
    assert.equal((await x.X.refazer('SEQ-1', false)).n, 1);
    assert.equal(S.passos.length, n + 1);
    assert.ok(x.pior('filho', certo) < 0.08, String(x.pior('filho', certo)));
    assert.equal((await x.X.refazer('SEQ-1', false)).n, 0);
  }
  const u = S.passos.length;
  S.muda(() => S.st.trilhas.flat().forEach((c) => { c.ini = String(+c.ini + 40 * S.Q); c.fim = String(+c.fim + 40 * S.Q); }));
  assert.equal((await x.X.refazer('SEQ-1', true)).n, 0, 'mover tudo junto não regrava');
  assert.equal(S.passos.length, u + 1);
});

test('avô, vários filhos de uma vez e troca de pai sem pulo', async () => {
  const x = novo(), { S } = x;
  cena(x);
  S.novo('avo', 2, 0, 150); S.anima('avo', 0, [[0, [0.5, 0.5]], [140, [0.1, 0.9]]]); S.anima('avo', 4, [[10, 0], [100, -90]]);
  S.novo('texto', 3, 0, 100, { info: null });
  await x.X.ligar('SEQ-1', ['filho', 'texto'], 'pai');
  assert.equal(S.passos.length, 2, 'dois filhos, os mesmos dois passos');
  const pp = inv(x.mov('pai', 50));
  await x.X.ligar('SEQ-1', ['pai'], 'avo');
  const aa = inv(x.mov('avo', 50)), certo = (f) => (q) => mul(mul(mul(mul(x.mov('avo', q), aa), x.mov('pai', q)), pp), x.mov(f, q, true));
  assert.equal((await x.X.refazer('SEQ-1', false)).n, 2);
  for (const f of ['filho', 'texto']) assert.ok(x.pior(f, certo(f)) < 0.1, f + ' ' + x.pior(f, certo(f)));
  await assert.rejects(x.X.ligar('SEQ-1', ['avo'], 'filho'), /já é seguido/);
  S.agulha = 90 * S.Q;
  const la = x.tela('filho', 90), a90 = inv(x.mov('avo', 90)), base = mul(la, inv(x.mov('filho', 90, true)));
  await x.X.ligar('SEQ-1', ['filho'], 'avo');
  assert.ok(x.longe('filho', x.tela('filho', 90), la) < 0.1, 'pulou');
  assert.ok(x.pior('filho', (q) => mul(mul(mul(x.mov('avo', q), a90), base), x.mov('filho', q, true))) < 0.15);
  assert.equal(S.efeitos('filho').length, 1);
});

test('soltar devolve o clipe e limpa a sequência', async () => {
  const x = novo(), { S } = x;
  cena(x);
  const co = S.clip('filho').co.length;
  await x.X.ligar('SEQ-1', ['filho'], 'pai');
  await x.X.soltar('SEQ-1', 'filho');
  assert.equal(S.passos.length, 3);
  assert.equal(S.st.dados, null);
  assert.equal(S.clip('filho').co.length, co);
});

test('Transform mudado à mão nunca é coberto', async () => {
  const x = novo(), { S } = x;
  cena(x);
  await x.X.ligar('SEQ-1', ['filho'], 'pai');
  S.muda(() => { S.efeitos('filho')[0].p[3].k[0][1] += 5; S.anima('pai', 4, null); });
  const antes = JSON.stringify(S.st), r = await x.X.refazer('SEQ-1', true);
  assert.equal(r.n, 0); assert.match(r.erros.get('filho'), /à mão/); assert.equal(JSON.stringify(S.st), antes);
  assert.match((await x.X.listar())[0].aviso, /à mão/);
  await assert.rejects(x.X.ligar('SEQ-1', ['filho'], 'pai'), /à mão/);
  assert.ok((await x.X.soltar('SEQ-1', 'filho')).mexido);
  assert.equal(S.efeitos('filho').length, 1); assert.equal(S.efeitos('filho')[0].p[6].v, 0); assert.equal(x.L().length, 0);
});

test('filho cortado continua ligado; cópia em outro lugar, não', async () => {
  const x = novo(), { S } = x;
  cena(x);
  await x.X.ligar('SEQ-1', ['filho'], 'pai');
  const p0 = inv(x.mov('pai', 50)), dup = (id, f) => { const d = JSON.parse(JSON.stringify(S.clip('filho'))); d.id = id; d.co.forEach((q, i) => { q.u = id + i; }); f(d); S.st.trilhas[d.v].push(d); };
  S.muda(() => { dup('resto', (d) => { const c = S.clip('filho'); d.ini = c.fim = String(75 * S.Q); d.inp = String(+c.inp + 75 * S.Q); }); dup('copia', (d) => { d.v = 2; d.ini = String(20 * S.Q); d.fim = String(170 * S.Q); }); });
  S.muda(() => S.anima('pai', 0, [[20, [0.1, 0.1]], [120, [0.9, 0.2]]]));
  const la = JSON.stringify(S.clip('copia'));
  assert.equal((await x.X.refazer('SEQ-1', true)).n, 2);
  for (const f of ['filho', 'resto']) assert.ok(x.pior(f, (q) => mul(mul(x.mov('pai', q), p0), x.mov(f, q, true))) < 0.05, f);
  assert.equal(JSON.stringify(S.clip('copia')), la);
  // Ligada depois, a cópia parte de onde está e ganha marca própria.
  S.agulha = 100 * S.Q;
  const t = x.tela('copia', 100);
  await x.X.ligar('SEQ-1', ['copia'], 'pai');
  assert.ok(x.longe('copia', x.tela('copia', 100), t) < 0.1);
  assert.equal(new Set(x.L().map((e) => e.m)).size, 2);
});

// Câmera (camada) → controle (camada) → personagem, como num projeto de verdade.
async function camera(x, versaoAntiga) {
  const { S } = x;
  S.novo('cam', 3, 0, 150, { info: null, camada: true, nome: 'Ajuste' }); S.novo('ctl', 2, 0, 150, { info: null, camada: !versaoAntiga, nome: 'Ajuste' }); S.novo('boneco', 1, 0, 150, { info: '800 x 800 (1,0)' });
  S.anima('cam', 0, [[0, [0.5, 0.5]], [120, [0.2, 0.7]]]); S.anima('cam', 1, [[0, 100], [120, 160]]); S.anima('ctl', 0, [[30, [0.5, 0.5]], [90, [0.6, 0.4]]]); S.anima('ctl', 4, [[30, 0], [90, 20]]);
  S.agulha = 0;
  await x.X.ligar('SEQ-1', ['boneco'], 'ctl'); await x.X.ligar('SEQ-1', ['ctl'], 'cam');
  const c0 = inv(x.mov('cam', 0)), p0 = inv(x.mov('ctl', 0));
  return (q, f) => mul(mul(mul(mul(x.mov('cam', q), c0), x.mov('ctl', q)), p0), x.mov(f || 'boneco', q, true));
}

test('camada de ajuste segue sem Transform e repassa a câmera ao personagem', async () => {
  const x = novo(), { S } = x, certo = await camera(x);
  assert.equal(S.efeitos('ctl').length, 0, 'nenhum efeito na camada'); assert.equal(S.efeitos('cam').length, 0);
  await x.X.refazer('SEQ-1');
  assert.ok(x.pior('boneco', certo) < 0.1, String(x.pior('boneco', certo)));
  const n = S.passos.length; assert.equal((await x.X.refazer('SEQ-1')).n, 0); assert.equal(S.passos.length, n, 'parado não regrava');
  S.muda(() => S.anima('cam', 0, [[0, [0.5, 0.5]], [60, [0.9, 0.3]]])); assert.equal((await x.X.refazer('SEQ-1')).n, 1);
  assert.ok(x.pior('boneco', certo) < 0.1); assert.equal(S.efeitos('ctl').length, 0);
  assert.deepEqual((await x.X.listar()).map((l) => [l.f, l.p, l.aviso]).sort(), [['boneco', 'ctl', ''], ['ctl', 'cam', '']]);
  // Soltar a camada: o personagem volta a seguir só o controle.
  await x.X.soltar('SEQ-1', 'ctl'); assert.deepEqual(x.L().map((l) => l.f), ['boneco']); await x.X.refazer('SEQ-1');
  const p0 = inv(x.mov('ctl', 0)); assert.ok(x.pior('boneco', (q) => mul(mul(x.mov('ctl', q), p0), x.mov('boneco', q, true))) < 0.1);
});

test('camada de ajuste: trocar de pai não dá pulo; várias de uma vez; Ctrl+Z', async () => {
  const x = novo(), { S } = x; await camera(x); await x.X.refazer('SEQ-1');
  S.novo('cam2', 3, 0, 150, { info: null, camada: true }); S.anima('cam2', 4, [[0, 0], [100, 50]]);
  S.agulha = 60 * S.Q; const antes = x.tela('boneco', 60);
  await x.X.ligar('SEQ-1', ['ctl'], 'cam2'); await x.X.refazer('SEQ-1'); assert.ok(x.longe('boneco', x.tela('boneco', 60), antes) < 0.1);
  const n = S.passos.length; S.novo('ctl2', 0, 0, 150, { info: null, camada: true });
  const r = await x.X.ligar('SEQ-1', ['ctl', 'ctl2'], 'cam2', true); assert.equal(r.n, 2); assert.deepEqual(r.fora, []); assert.equal(S.passos.length, n + 1, 'um passo só');
  assert.equal(x.L().length, 3); S.volta(); assert.equal(x.L().length, 2);
});

test('camada de ajuste: reabrir, renomear e cortar mantêm o vínculo', async () => {
  const x = novo(), { S } = x, certo = await camera(x); await x.X.refazer('SEQ-1');
  S.muda(() => { S.clip('ctl').nome = 'Controle'; }); await x.X.refazer('SEQ-1', true); S.muda(() => S.anima('cam', 4, [[0, 0], [90, 15]])); await x.X.refazer('SEQ-1', true);
  assert.deepEqual(x.L().map((l) => l.f).sort(), ['boneco', 'ctl'], 'renomeada'); assert.ok(x.pior('boneco', certo) < 0.1);
  S.muda(() => { const c = S.clip('ctl'), d = JSON.parse(JSON.stringify(c)); d.id = 'ctlB'; d.co.forEach((q) => { q.u += 5000; }); d.ini = c.fim = String(75 * S.Q); d.inp = String(+c.inp + 75 * S.Q); S.st.trilhas[2].push(d); });
  assert.equal((await x.X.refazer('SEQ-1', true)).n, 1); assert.deepEqual(x.L().map((l) => [l.f, l.p]).sort(), [['boneco', 'ctl'], ['ctl', 'cam'], ['ctlB', 'cam']]);
  assert.equal((await x.X.refazer('SEQ-1', true)).n, 0, 'só uma vez');
  S.st.trilhas.flat().forEach((c) => { c.id = 'n' + c.id; }); S.muda(() => S.anima('ncam', 4, [[0, 0], [60, 30]]));
  const y = P.criar({ host: S.host, pede: S.pede, espera: async () => {} }), r = await y.refazer('SEQ-1', true); assert.deepEqual([...r.erros], []);
assert.deepEqual(x.L().map((l) => [l.f, l.p]).sort(), [['nboneco', 'nctl'], ['nctl', 'ncam'], ['nctlB', 'ncam']]);
});

test('camadas de mesmo nome, entrada e lugar: ao reabrir cada uma acha o pai certo pela faixa', async () => {
  const x = novo(), { S } = x; await camera(x); S.novo('outra', 0, 0, 150, { info: null, camada: true, nome: 'Ajuste' }); await x.X.refazer('SEQ-1');
  S.st.trilhas.flat().forEach((c) => { c.id = 'n' + c.id; }); S.muda(() => S.anima('ncam', 4, [[0, 0], [60, 30]]));
  const y = P.criar({ host: S.host, pede: S.pede, espera: async () => {} }), r = await y.refazer('SEQ-1', true); assert.deepEqual([...r.erros], []);
  assert.deepEqual(x.L().map((l) => [l.f, l.p]).sort(), [['nboneco', 'nctl'], ['nctl', 'ncam']]);
});

test('camada que veio com Transform da versão antiga: ele sai sozinho e nada se mexe', async () => {
  const x = novo(), { S } = x, certo = await camera(x, true); await x.X.refazer('SEQ-1');
  assert.equal(S.efeitos('ctl').length, 1); const t = JSON.stringify(S.efeitos('boneco'));
  S.clip('ctl').camada = true;
  const y = P.criar({ host: S.host, pede: S.pede, espera: async () => {} }), n = S.passos.length, r = await y.refazer('SEQ-1', true);
  assert.equal(r.n, 1); assert.equal(S.passos.length, n + 1); assert.equal(S.efeitos('ctl').length, 0); assert.equal(JSON.stringify(S.efeitos('boneco')), t); assert.ok(x.pior('boneco', certo) < 0.1);
  assert.equal((await y.refazer('SEQ-1', true)).n, 0);
  S.volta(); assert.equal(S.efeitos('ctl').length, 1); S.refaz(); assert.equal(S.efeitos('ctl').length, 0);
});

test('reabrir o projeto com outros números de clipe: acha de novo', async () => {
  const x = novo(), { S } = x;
  cena(x); S.novo('neto', 2, 0, 150);
  await x.X.ligar('SEQ-1', ['filho'], 'pai'); await x.X.ligar('SEQ-1', ['neto'], 'filho');
  S.st.trilhas.flat().forEach((c) => { c.id = 'n' + c.id; });
  S.muda(() => S.anima('npai', 4, [[20, 0], [60, 30]]));
  const y = P.criar({ host: S.host, pede: S.pede, espera: async () => {} }), r = await y.refazer('SEQ-1', true);
  assert.deepEqual([...r.erros], []); assert.equal(r.n, 2);
  assert.deepEqual(x.L().map((e) => [e.f, e.p]), [['nfilho', 'npai'], ['nneto', 'nfilho']]);
});

// Cada leitura das faixas deixa lixo no Premiere, e o agente pergunta para sempre.
test('parado, o agente não relê as faixas; mudou, conta na hora', async () => {
  const x = novo(), { S } = x; cena(x);
  const le = async (folga) => { const antes = S.lidas || 0, e = await S.host('parEstado', folga ? { folga } : undefined); return [S.lidas - antes, e.clipes]; };
  assert.deepEqual(await le(15000), [1, 2]);
  for (let i = 0; i < 5; i++) assert.deepEqual(await le(15000), [0, 2]);
  S.muda(() => S.novo('outro', 2, 0, 50));
  assert.deepEqual(await le(15000), [1, 3], 'o histórico andou');
  assert.deepEqual(await le(), [1, 3], 'quem não dá folga recebe a conta de agora');
  await new Promise((f) => setTimeout(f, 30));
  assert.deepEqual(await le(20), [1, 3], 'histórico travado: confere quando a folga acaba');
});

// Alças de uma bézier [x1, y1, x2, y2] entre dois keyframes: [saída do primeiro, entrada do segundo].
const alca = (a, b, [x1, y1, x2, y2]) => { const T = (b[0] - a[0]) / 30, D = Array.isArray(a[1]) ? Math.hypot(b[1][0] - a[1][0], b[1][1] - a[1][1]) : b[1] - a[1]; return [[...a, [5, 0, 1 / 6, D * y1 / x1 / T, x1]], [...b, [5, D * (1 - y2) / (1 - x2) / T, 1 - x2, 0, 1 / 6]]]; };
const FORTE = [0.05, 0.9, 0.1, 1], SUAVE = [0.42, 0, 0.58, 1];
function comCurva(f) { Falso.curvas = true; try { return novo(); } finally { Falso.curvas = false; } }
const quantos = (S, id) => [1, 3, 7].map((i) => (S.efeitos(id)[0].p[i].k || []).length);

test('curva exata: poucos keyframes e o mesmo movimento, quadro a quadro', async () => {
  const casos = {
    'só anda': [{ 0: alca([20, [-0.4, 0.5]], [80, [0.5, 0.5]], FORTE) }, {}, [2, 0, 0]],
    'diagonal, filho girado e com escala': [{ 0: alca([20, [0, 0.3]], [80, [0.5, 0.6]], SUAVE) }, { 4: 33, 1: 60, 5: [0.3, 0.8] }, [2, 0, 0]],
    'só escala, passando do ponto': [{ 1: alca([20, 100], [80, 160], [0.3, 0, 0.7, 1]) }, { 0: [0.7, 0.4] }, [2, 2, 0]],
    'anda e escala igual': [{ 0: alca([20, [0, 0.5]], [80, [0.5, 0.5]], FORTE), 1: alca([20, 100], [80, 160], FORTE) }, {}, [2, 2, 0]],
  };
  for (const [nome, [pai, filho, n]] of Object.entries(casos)) {
    const x = comCurva(), { S } = x;
    S.novo('pai', 1, 10, 130); S.novo('filho', 0, 0, 150, { entrada: 40 }); S.agulha = 90 * S.Q;
    for (const [i, k] of Object.entries(pai)) S.anima('pai', i, k);
    for (const [i, v] of Object.entries(filho)) S.mov('filho')[i].v = v;
    const certo = segue(x, 'pai', 'filho', 90), i = S.passos.length;
    await x.X.ligar('SEQ-1', ['filho'], 'pai');
    assert.deepEqual(quantos(S, 'filho'), n, nome); assert.ok(x.pior('filho', certo) < 0.1, nome + ' ' + x.pior('filho', certo));
    assert.equal(S.passos.length, i + 2, 'os mesmos dois passos');
    assert.equal((await x.X.refazer('SEQ-1')).n, 0, nome + ': nada a refazer');
  }
});

test('curva: a forte de verdade, com influência de 0,0001, também encaixa', async () => {
  const x = comCurva(), { S } = x;
  S.novo('pai', 1, 0, 100); S.novo('filho', 0, 0, 100); S.anima('pai', 0, alca([51, [1.406, 0.5]], [69, [0.833, 0.5]], [0.0001, 0, 0, 1]));
  const certo = segue(x, 'pai', 'filho', 0); await x.X.ligar('SEQ-1', ['filho'], 'pai');
  assert.deepEqual(quantos(S, 'filho'), [2, 0, 0]); assert.ok(x.pior('filho', certo) < 0.1);
});

test('filho cortado fora da curva: o Premiere mantém os keyframes e os dois pedaços seguem', async () => {
  for (const corte of [10, 35, 60]) {
    const x = comCurva(), { S } = x;
    S.novo('pai', 1, 0, 100); S.novo('filho', 0, 0, 100); S.anima('pai', 0, alca([20, [0.1, 0.2]], [50, [0.8, 0.6]], SUAVE)); await x.X.ligar('SEQ-1', ['filho'], 'pai');
    S.muda(() => { const a = S.clip('filho'), b = JSON.parse(JSON.stringify(a)); b.id = 'pedaco'; b.ini = b.inp = String(corte * S.Q); a.fim = b.ini; b.co.forEach((c, i) => { c.u = 9000 + i; }); S.st.trilhas[0].push(b); });
    let r = await x.X.refazer('SEQ-1', true); assert.equal(r.erros.size, 0); assert.equal(x.L().length, 2);
    S.muda(() => S.anima('pai', 0, alca([5, [0.1, 0.2]], [90, [0.4, 0.9]], SUAVE))); r = await x.X.refazer('SEQ-1'); assert.equal(r.n, 2);
    // Animação desligada à mão num pedaço: é de quem mexeu, mesmo com o outro seguindo.
    S.muda(() => { const q = S.efeitos('pedaco')[0].p[1]; q.v = q.k.at(-1)[1]; q.k = null; }); r = await x.X.refazer('SEQ-1'); assert.match(r.erros.get('pedaco') || '', /à mão/); assert.equal(r.n, 0);
  }
});

test('curva: giro vira dois keyframes e a posição em arco continua por quadro', async () => {
  const x = comCurva(), { S } = x;
  S.novo('pai', 1, 0, 100); S.novo('filho', 0, 0, 100); S.mov('filho')[0].v = [0.7, 0.4]; S.anima('pai', 4, alca([10, 0], [70, 30], SUAVE));
  const certo = segue(x, 'pai', 'filho', 0); await x.X.ligar('SEQ-1', ['filho'], 'pai');
  const n = quantos(S, 'filho'); assert.equal(n[2], 2); assert.ok(n[0] > 20); assert.ok(x.pior('filho', certo) < 0.1);
});

test('curva: filho cortado no meio do movimento leva só o pedaço dela', async () => {
  const x = comCurva(), { S } = x;
  S.novo('pai', 1, 0, 100); S.novo('filho', 0, 35, 60, { entrada: 7 }); S.anima('pai', 0, alca([10, [0.1, 0.2]], [70, [0.8, 0.6]], SUAVE)); S.agulha = 35 * S.Q;
  const certo = segue(x, 'pai', 'filho', 35); await x.X.ligar('SEQ-1', ['filho'], 'pai');
  assert.deepEqual(quantos(S, 'filho'), [2, 0, 0]); assert.ok(x.pior('filho', certo) < 0.1);
});

test('curva: motor que não completa ou Premiere que desenha diferente voltam ao modo por quadro', async () => {
  for (const jeito of ['mudo', 'torto', 'antigo']) {
    const x = comCurva(), { S } = x;
    if (jeito !== 'torto') S.motor = jeito;
    S.novo('pai', 1, 0, 100); S.novo('filho', 0, 0, 100); S.anima('pai', 0, alca([10, [0.1, 0.2]], [70, [0.8, 0.6]], SUAVE));
    const certo = segue(x, 'pai', 'filho', 0), i = S.passos.length;
    if (jeito === 'torto') S.antesDe = (n) => { if (n === 'gravar') S.torto = 0; if (n === 'parConfere') S.torto = 0.2; if (n === 'parDesfazer') S.torto = 0; };
    await x.X.ligar('SEQ-1', ['filho'], 'pai'); S.torto = 0;
    assert.ok(quantos(S, 'filho')[0] > 20, jeito); assert.ok(x.pior('filho', certo) < 0.1, jeito); assert.equal(S.passos.length, i + 2, jeito);
    assert.equal(S.efeitos('filho').length, 1); assert.equal(x.L().length, 1); assert.equal(!!x.X.semCurva, jeito !== 'torto');
  }
});

test('curva: alça mudada à mão no Transform não é regravada', async () => {
  const x = comCurva(), { S } = x;
  S.novo('pai', 1, 0, 100); S.novo('filho', 0, 0, 100); S.anima('pai', 0, alca([10, [0.1, 0.2]], [70, [0.8, 0.6]], SUAVE)); await x.X.ligar('SEQ-1', ['filho'], 'pai');
  S.muda(() => { S.efeitos('filho')[0].p[1].k[0][2] = [5, 0, 1 / 6, 0, 0.9]; S.anima('pai', 0, alca([10, [0.1, 0.2]], [70, [0.5, 0.6]], SUAVE)); });
  const r = await x.X.refazer('SEQ-1'); assert.equal(r.n, 0); assert.match(r.erros.get('filho'), /à mão/);
});

test('leve: só relê o pai, os selecionados e quem saiu do lugar', async () => {
  const x = comCurva(), { S } = x, ids = Array.from({ length: 20 }, (_, i) => 'f' + i);
  S.novo('pai', 1, 0, 300); S.anima('pai', 0, alca([10, [0.1, 0.2]], [250, [0.8, 0.6]], SUAVE)); ids.forEach((f, i) => S.novo(f, 0, i * 10, i * 10 + 10));
  await x.X.ligar('SEQ-1', ids, 'pai', true); await x.X.refazer('SEQ-1');
  const leu = async (sel, o) => { S.sel = sel; S.pedidos = []; const r = await x.X.refazer('SEQ-1', false, false, o); return [r.n, S.pedidos.filter((p) => p === 'parClipe').length]; };
  assert.deepEqual(await leu([], { leve: true }), [0, 1], 'só o pai');
  assert.deepEqual(await leu([], {}), [0, 21], 'a conferência inteira lê todos');
  S.muda(() => { S.mov('f3')[1].v = 50; }); assert.deepEqual(await leu(['f3'], { leve: true }), [1, 3]);
  S.muda(() => { const c = S.clip('f19'); c.ini = String(200 * S.Q); c.fim = String(210 * S.Q); }); assert.equal((await leu(['pai'], { leve: true }))[0], 1, 'mudou de lugar sem estar selecionado');
  S.muda(() => S.anima('pai', 0, alca([10, [0.1, 0.2]], [250, [0.6, 0.9]], SUAVE)));
  assert.equal((await leu(['pai'], { leve: true }))[0], 20, 'o pai mudou: todos acompanham');
  assert.equal((await x.X.refazer('SEQ-1')).n, 0);
});

test('Ctrl+Z e refazer da pessoa são respeitados', async () => {
  const x = novo(), { S } = x, rel = P.relogio();
  cena(x);
  const passo = async () => { const r = rel.ve(await S.host('parEstado')); if (!r.refaz) return 0; const f = await x.X.refazer('SEQ-1', r.varre, r.voltando); if (f.n) rel.gravou(f.ate); return f.n; };
  await x.X.ligar('SEQ-1', ['filho'], 'pai');
  await passo();
  S.muda(() => S.anima('pai', 4, [[20, 0], [60, 30]]));
  assert.equal(await passo(), 1); assert.equal(await passo(), 0);
  S.volta(); assert.equal(await passo(), 0, 'desfazer não regrava');
  S.volta(); assert.equal(await passo(), 0);
  S.refaz(); assert.equal(await passo(), 0, 'refazer não é cortado'); assert.equal(S.refeitos.length, 1);
  S.refaz(); assert.equal(await passo(), 0);
  S.volta(); S.volta(); await passo();
  S.muda(() => S.anima('pai', 4, [[20, 0], [60, 77]]));
  assert.equal(await passo(), 1, 'edição nova depois de desfazer vale');
});

test('falha do Premiere volta ao ponto de antes, e só ao que é nosso', async () => {
  for (const [falha, erro] of [['recusa', /recusou/], ['segunda', /recusou/], ['keyframe', /inteiro/], ['valor', /não guardou o efeito/], ['dados', /não guardou os vínculos/]]) {
    const x = novo(), { S } = x;
    cena(x); S.falha = falha;
    const antes = JSON.stringify(S.st);
    await assert.rejects(x.X.ligar('SEQ-1', ['filho'], 'pai'), erro, falha);
    assert.equal(JSON.stringify(S.st), antes, falha);
    S.falha = '';
    await x.X.ligar('SEQ-1', ['filho'], 'pai');
  }
  // A pessoa edita entre a leitura e a gravação.
  const x = novo(), { S } = x;
  cena(x);
  await x.X.ligar('SEQ-1', ['filho'], 'pai');
  S.muda(() => S.anima('pai', 4, null));
  S.antesDe = (c) => { if (c === 'gravar') { S.antesDe = null; S.muda(() => { S.clip('filho').ini = String(5 * S.Q); }); } };
  await assert.rejects(x.X.refazer('SEQ-1', false), /mudou de lugar/);
  assert.equal(S.clip('filho').ini, String(5 * S.Q));
  assert.equal((await x.X.refazer('SEQ-1', false)).n, 1);
});

test('recusa o que não sabe calcular, sem mexer em nada', async () => {
  const x = novo(), { S } = x;
  cena(x);
  const antes = JSON.stringify(S.st);
  for (const [f, erro] of [[() => { S.mov('pai')[3].v = false; }, /escala separada/], [() => { S.clip('pai').vel = 2; }, /"pai" está com a velocidade/], [() => { S.clip('filho').vel = 0.5; }, /"filho" está com a velocidade/],
    [() => { S.clip('filho').info = '720 x 480 (0,9091)'; }, /pixel quadrado/], [() => { S.clip('filho').info = 'Audio'; }, /tamanho/], [() => { S.anima('pai', 1, null); S.mov('pai')[1].v = 0; }, /escala 0/]]) {
    S.muda(f); await assert.rejects(x.X.ligar('SEQ-1', ['filho'], 'pai'), erro); S.volta();
  }
  await assert.rejects(x.X.ligar('OUTRA', ['filho'], 'pai'), /sequência mudou/);
  assert.equal(JSON.stringify(S.st), antes);
});

test('pai apagado: avisa e não mexe', async () => {
  const x = novo(), { S } = x;
  cena(x);
  await x.X.ligar('SEQ-1', ['filho'], 'pai');
  S.muda(() => { S.st.trilhas[1] = []; S.mov('filho')[1].k[0][1] = 10; });
  const antes = JSON.stringify(S.st), r = await x.X.refazer('SEQ-1', true);
  assert.equal(r.n, 0); assert.match(r.erros.get('filho'), /pai não está/); assert.equal(JSON.stringify(S.st), antes);
  assert.match((await x.X.listar())[0].aviso, /pai não está/);
});

// O mesmo arquivo costuma aparecer várias vezes na timeline. Trocar de pai sozinho regravaria a animação do filho por outra.
test('pai apagado com um clipe de mesmo nome por perto: não troca de pai sozinho', async () => {
  for (const onde of ['longe', 'empilhado']) for (const reabre of [false, true]) {
    const x = novo(), { S } = x;
    cena(x);
    const outro = onde === 'longe' ? S.novo('outro', 1, 200, 320, { nome: 'pai', entrada: 107892, info: S.clip('pai').info }) : S.novo('outro', 3, 10, 130, { nome: 'pai', entrada: 107892, info: S.clip('pai').info });
    S.anima('outro', 0, [[outro.ini / S.Q, [0.1, 0.1]], [outro.ini / S.Q + 60, [0.9, 0.9]]]);
    await x.X.ligar('SEQ-1', ['filho'], 'pai'); await x.X.refazer('SEQ-1', true);
    S.muda(() => { S.st.trilhas[1] = S.st.trilhas[1].filter((c) => c.id !== 'pai'); });
    let y = x.X;
    if (reabre) {
      // Empilhado e reaberto, os dois são iguais em tudo menos na faixa: aí não há como saber que o pai foi apagado.
      if (onde === 'empilhado') continue;
      S.st.trilhas.flat().forEach((c) => { c.id = 'n' + c.id; }); y = P.criar({ host: S.host, pede: S.pede, espera: async () => {} });
    }
    const antes = JSON.stringify(S.st), r = await y.refazer('SEQ-1', true), f = reabre ? 'nfilho' : 'filho';
    assert.equal(r.n, 0, onde + reabre); assert.match(r.erros.get(f), /pai não está/); assert.equal(JSON.stringify(S.st), antes);
    // O Ctrl+Z traz o pai de volta, e o vínculo ainda é o dele.
    if (!reabre) { S.volta(); assert.equal((await y.refazer('SEQ-1', true)).n, 0); assert.equal(y.vinculos()[0].p, 'pai'); }
  }
});
test('pai que mudou de faixa e de número, ou que andou junto com o filho antes de reabrir: continua sendo ele', async () => {
  const x = novo(), { S } = x;
  cena(x); await x.X.ligar('SEQ-1', ['filho'], 'pai'); await x.X.refazer('SEQ-1', true);
  S.muda(() => { const c = S.st.trilhas[1].pop(); c.id = 'pai2'; c.v = 3; S.st.trilhas[3].push(c); });
  assert.deepEqual([...(await x.X.refazer('SEQ-1', true)).erros], []); assert.equal(x.X.vinculos()[0].p, 'pai2');
  const z = novo(), T = z.S; cena(z); T.novo('outro', 1, 700, 820, { nome: 'pai', entrada: 107892 }); await z.X.ligar('SEQ-1', ['filho'], 'pai');
  T.muda(() => { for (const id of ['pai', 'filho']) { const c = T.clip(id); c.ini = String(+c.ini + 90 * T.Q); c.fim = String(+c.fim + 90 * T.Q); } });
  T.st.trilhas.flat().forEach((c) => { c.id = 'n' + c.id; });
  const y = P.criar({ host: T.host, pede: T.pede, espera: async () => {} }), r = await y.refazer('SEQ-1', true);
  assert.deepEqual([...r.erros], []); assert.equal(y.vinculos()[0].p, 'npai');
});
test('camada de ajuste apagada: o vínculo dela não passa para outra de mesmo nome', async () => {
  const x = novo(), { S } = x; await camera(x); await x.X.refazer('SEQ-1', true);
  S.novo('longe', 2, 300, 400, { info: null, camada: true, nome: S.clip('ctl').nome }); await x.X.refazer('SEQ-1', true);
  S.muda(() => { S.st.trilhas = S.st.trilhas.map((t) => t.filter((c) => c.id !== 'ctl')); }); await x.X.refazer('SEQ-1', true);
  assert.ok(!x.X.vinculos().some((e) => e.f === 'longe' || e.p === 'longe'), JSON.stringify(x.X.vinculos().map((e) => [e.f, e.p])));
});
test('histórico travado e curva recusada: não põe um segundo Transform por cima', async () => {
  const x = comCurva(), { S } = x;
  S.motor = 'mudo'; S.travado = 3; S.novo('pai', 1, 0, 100); S.novo('filho', 0, 0, 100); S.anima('pai', 0, alca([10, [0.1, 0.2]], [70, [0.8, 0.6]], SUAVE));
  await assert.rejects(x.X.ligar('SEQ-1', ['filho'], 'pai'), /curvas/);
  assert.equal(S.efeitos('filho').length, 1);
});
test('gravação em partes que falha na segunda: a primeira também volta', async () => {
  const x = novo(), { S } = x;
  // Tremido, para precisar de um keyframe por quadro e passar do que cabe numa gravação.
  S.novo('pai', 1, 0, 1500); S.anima('pai', 0, Array.from({ length: 1500 }, (_, q) => [q, [0.5 + 0.1 * (q % 2), 0.5 + 0.1 * (q % 3)]]));
  for (const [f, v] of [['f1', 0], ['f2', 2], ['f3', 3]]) S.novo(f, v, 0, 1500, { info: '800 x 800 (1,0)' });
  S.agulha = 0; const antes = JSON.stringify(S.st); let n = 0;
  S.antesDe = (c) => { if (c === 'gravar' && ++n === 2) S.falha = 'recusa'; };
  await assert.rejects(x.X.ligar('SEQ-1', ['f1', 'f2', 'f3'], 'pai'), /recusou/); assert.ok(n >= 2, 'foi em partes');
  assert.equal(JSON.stringify(S.st), antes);
});

test('o painel e o gravador se falam por arquivos de verdade', async () => {
  const os = require('node:os'), path = require('node:path'), casa = fs.mkdtempSync(path.join(os.tmpdir(), 'mods par ção '));
  const real = (f) => decodeURIComponent(f.replace('file:/', '')), so = { homedir: () => casa }, janela = {};
  new Function('require', motor)((n) => ({ premierepro: { Project: { getActiveProject: async () => null } }, os: so, fs: { readFile: async (f) => fs.promises.readFile(real(f), 'utf8'), writeFile: async (f, t) => fs.promises.writeFile(real(f), t) } }[n]));
  new Function('require', 'window', 'process', texto('../js/gravador.js'))((n) => (n === 'os' ? so : require('node:' + n)), janela, process);
  const [a, b] = await Promise.all([janela.Gravador.pede('oi', {}, 8000), janela.Gravador.pede('constructor', {}, 8000).catch((e) => e.message)]);
  assert.equal(a.versao, JSON.parse(texto('../uxp/parenting/manifest.json')).version);
  assert.equal(b, 'Pedido desconhecido');
  await assert.rejects(janela.Gravador.pede('ler', { seq: 'x' }, 8000), /sequência mudou/);
  setTimeout(() => fs.rmSync(casa, { recursive: true, force: true }), 0);
});

// O Transform vazio que o Desfazer nest põe na frente dos outros efeitos.
const vazio = (x, id) => x.S.clip(id).co.splice(2, 0, { u: 'v' + id, m: 'AE.ADBE Geometry2', p: [[0.5, 0.5], [0.5, 0.5], true, 100, 100, 0, 0, 0].map((v) => ({ v, k: null })) });
test('herdar: o movimento do pai passa inteiro para os filhos e nenhum vínculo fica', async () => {
  Falso.curvas = true;
  try {
    for (const motor of ['', 'mudo']) {
      const x = novo(), { S } = x; S.motor = motor;
      cena(x); S.novo('outro', 2, 0, 150, { info: '800 x 600 (1,0)' }); vazio(x, 'filho'); vazio(x, 'outro');
      // O nest não mexeria em nada com a âncora em cima da posição, a 100% e sem giro.
      const mov = JSON.stringify([S.mov('filho'), S.mov('outro')]), p0 = { x: 960, y: 540, e: 1, r: 0 }, i0 = inv(mul(T(960, 540), E(1)));
      assert.equal(await x.X.herdar('SEQ-1', ['filho', 'outro'], 'pai', p0, 'teste', { filho: 2, outro: 2 }), 2);
      for (const f of ['filho', 'outro']) { const w = x.pior(f, (q) => mul(mul(x.mov('pai', q), i0), x.mov(f, q, true))); assert.ok(w < 0.15, f + ' ' + w); assert.equal(S.efeitos(f).length, 1); assert.equal(S.efeitos(f)[0].p[6].v, 0, 'sem a marca do Parent'); }
      assert.equal(JSON.stringify([S.mov('filho'), S.mov('outro')]), mov); assert.equal(S.st.dados, null); assert.equal(S.passos.length, 1, 'o que não serviu foi desfeito');
    }
  } finally { Falso.curvas = false; }
});

test('herdar: quem já segue alguém mantém o vínculo, e uma falha volta tudo', async () => {
  const x = novo(), { S } = x; cena(x); S.novo('outro', 2, 0, 150, { info: '800 x 600 (1,0)' });
  await x.X.ligar('SEQ-1', ['outro'], 'filho'); vazio(x, 'outro'); const dados = S.st.dados, antes = JSON.stringify(S.st);
  S.falha = 'keyframe'; await assert.rejects(x.X.herdar('SEQ-1', ['outro'], 'pai', { x: 960, y: 540, e: 1, r: 0 }, 'teste', { outro: 2 })); assert.equal(JSON.stringify(S.st), antes);
  S.falha = ''; await x.X.herdar('SEQ-1', ['outro'], 'pai', { x: 960, y: 540, e: 1, r: 0 }, 'teste', { outro: 2 }); assert.equal(S.st.dados, dados); assert.equal(S.efeitos('outro').length, 2);
});
