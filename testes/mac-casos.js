// Os casos do painel do Mac, botão por botão, com o Mac de mentira de mac-falso.js. Quem os roda: testes/mac.test.mjs, e, no Node 12 (o do
// Premiere 2020), node testes/mac-casos.js <pasta do pacote do Mac>.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const M = require('./mac-falso.js'), Q = M.Q, T = M.T, Prop = M.Prop, mov = M.mov, dormir = M.dormir;
const casos = [], caso = (nome, f) => casos.push([nome, f]);
const falha = async (p, re) => { let e = null; try { await p; } catch (x) { e = x; } assert.ok(e, 'devia ter recusado: ' + re); assert.ok(re.test(e.message), e.message + ' x ' + re); };
const perto = (a, b, tol) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < (tol || 1e-6), a + ' x ' + b));
// As listas da página nascem noutra casa do JavaScript: o que importa é o conteúdo.
const puro = (v) => JSON.parse(JSON.stringify(v)), igual = (a, b) => assert.deepStrictEqual(puro(a), puro(b));
const quadros = (c) => [c.start, c.end, c.inPoint, c.outPoint].map((t) => Number(t.ticks) / Q);
async function ate(f, ms) { for (let i = 0; i < (ms || 4000) / 20; i++) { if (f()) return true; await dormir(20); } return false; }
// Onde um ponto da imagem (0 a 1) aparece na tela, no quadro q do clipe.
function tela(c, q, u, v) {
  const p = mov(c), t = T(q * Q), em = (x) => x.getValueAtTime(t), P = em(p[0]), a = p[5].getValue(), e = em(p[1]) / 100, r = em(p[4]) * Math.PI / 180, x = (u - a[0]) * 400 * e, y = (v - a[1]) * 200 * e;
  return [P[0] * 1920 + x * Math.cos(r) - y * Math.sin(r), P[1] * 1080 + x * Math.sin(r) + y * Math.cos(r)];
}
// Um objeto de .jsx de mentira, para os mods que já têm um Premiere próprio no teste deles: aqui se confere o que o botão pede.
function finge(x, nome, l) { const pedidos = [], o = {}; for (const k of Object.keys(l)) o[k] = (d) => { pedidos.push([k, JSON.parse(JSON.stringify(d))]); return JSON.stringify(l[k](d)); }; x.es.$[nome] = o; return pedidos; }

caso('abre sem nada do Windows, em cada versão, e diz o que falta nela', async (novo) => {
  const falta = async (versao) => { const x = novo({ versao }); assert.deepStrictEqual(x.erros, []); const e = await x.pede('estado'); assert.strictEqual(e.versao, versao); assert.strictEqual(x.S.dlls, 0); return Object.keys(e.faltas).sort(); };
  assert.deepStrictEqual(await falta('14.9.0'), ['desfazer-nest', 'jl', 'null', 'parent', 'pausar']);
  assert.deepStrictEqual(await falta('15.4.1'), ['null', 'parent']);
  assert.deepStrictEqual(await falta('25.5.0'), ['null', 'parent']);
  for (const v of ['25.6.0', '26.0.1', '27.0.1']) assert.deepStrictEqual(await falta(v), []);
  const x = novo({ versao: '25.5.0' });
  await falha(x.faz('nada-disso'), /desconhecido/); await falha(x.pede('outro'), /desconhecido/);
});

caso('âncora: a imagem não sai do lugar nos 9 pontos, e o Desfazer do painel devolve tudo', async (novo) => {
  const x = novo(), c = x.S.novo('Balão', 0, 0, 90, { pos: new Prop('Position', [0, 0], [[0, [0.2, 0.5]], [60, [0.8, 0.4]]]), esc: new Prop('Scale', 150), rot: new Prop('Rotation', 33) }), cantos = [[0, 0], [1, 0], [0, 1], [1, 1]];
  x.S.sel = [c];
  const foto = () => puro([mov(c)[5].v, mov(c)[0].k.map((k) => k.v)]), onde = [0, 13, 60].map((q) => cantos.map((p) => tela(c, q, p[0], p[1])));
  for (const y of [0, 0.5, 1]) for (const X of [0, 0.5, 1]) {
    const r = await x.faz('ancora', { x: X, y });
    assert.strictEqual(r.estado.volta, 'Ponto de âncora'); assert.deepStrictEqual(mov(c)[5].v, [X, y]);
    [0, 13, 60].forEach((q, i) => cantos.forEach((p, j) => perto(tela(c, q, p[0], p[1]), onde[i][j])));
  }
  // Volta um passo só: como estava antes do último botão.
  const era = foto(); await x.faz('ancora', { x: 0, y: 0.5 }); assert.notDeepStrictEqual(foto(), era);
  assert.strictEqual((await x.faz('desfazer')).estado.volta, ''); igual(foto(), era);
  // Se a pessoa mexeu depois, desfazer apagaria a mudança dela.
  await x.faz('ancora', { x: 0, y: 0 }); mov(c)[5].v = [0.3, 0.3]; await falha(x.faz('desfazer'), /mudou depois/); assert.deepStrictEqual(mov(c)[5].v, [0.3, 0.3]);
  x.S.sel = []; await falha(x.faz('ancora', { x: 0, y: 0 }), /Selecione/);
  assert.strictEqual(x.S.desfez, undefined); // o Ctrl+Z do Premiere nunca é apertado
});

caso('âncora: se o Premiere entorta a animação no caminho, volta sozinho', async (novo) => {
  const x = novo(), c = x.S.novo('a', 0, 0, 90, { pos: new Prop('Position', [0, 0], [[0, [0.2, 0.5]], [60, [0.8, 0.4]]]) }), p = mov(c)[0], poe = p.setValueAtKey;
  let n = 0; p.setValueAtKey = function (t, v, ve) { poe.call(this, t, n++ ? v : [v[0] + 0.01, v[1]], ve); };
  x.S.sel = [c]; await falha(x.faz('ancora', { x: 0, y: 0 }), /mudou a animação/);
  assert.deepStrictEqual([mov(c)[5].v, p.k.map((k) => k.v)], [[0.5, 0.5], [[0.2, 0.5], [0.8, 0.4]]]); assert.strictEqual((await x.pede('estado')).volta, '');
});

caso('alinhar: encosta, distribui, e desfaz; as opções do painel valem', async (novo) => {
  const x = novo(), a = x.S.novo('a', 0, 0, 90, { pos: new Prop('Position', [0.3, 0.5]) }), b = x.S.novo('b', 1, 0, 90, { pos: new Prop('Position', [0.6, 0.2]) });
  x.S.sel = [a, b]; await x.pede('opcao', { mod: 'premiere-alinhar', chave: 'alvo', valor: 'tela' });
  await x.faz('alinhar', { jeito: 'esq' }); perto(mov(a)[0].v, [200 / 1920, 0.5]); perto(mov(b)[0].v, [200 / 1920, 0.2]);
  assert.strictEqual((await x.faz('desfazer')).texto, 'Desfeito'); perto(mov(a)[0].v, [0.3, 0.5]); perto(mov(b)[0].v, [0.6, 0.2]);
  await x.faz('alinhar', { jeito: 'tela' }); perto(mov(a)[0].v.concat(mov(b)[0].v), [0.5, 0.5, 0.5, 0.5]);
  // A opção fica guardada na pasta do Mac.
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(x.dados, 'opcoes.json'), 'utf8'))['premiere-alinhar'].alvo, 'tela');
  x.S.sel = []; await falha(x.faz('alinhar', { jeito: 'esq' }), /Selecione/);
});

caso('null: sem o gravador, o recado diz o que instalar; com ele, cria e liga', async (novo) => {
  const s = novo(), c = s.S.novo('a', 0, 0, 50, {}); s.S.sel = [c];
  assert.ok(await ate(() => s.w.Vivo.estado().falta, 6000)); await falha(s.faz('null'), /gravador\.ccx/); assert.strictEqual(s.S.importou, undefined);
  // O gravador é outro plugin: aqui só o que o painel pede a ele. O Parenting inteiro está no caso seguinte.
  const ligados = [], x = novo({ depois(f, w) { if (/agente-parenting/.test(f)) { w.Vivo.estado = () => ({ pronto: true, seq: 'seq-1', linhas: [] }); w.Vivo.ligar = async (seq, f2, pai) => { ligados.push([seq, f2.slice(), pai]); return {}; }; } } });
  const a = x.S.novo('a', 0, 10, 50, {}), b = x.S.novo('b', 1, 30, 60, {}); x.S.sel = [a, b];
  await x.faz('null'); const n = x.S.V[2].clips[0];
  assert.deepStrictEqual([n.name, Number(n.start.ticks) / Q, Number(n.end.ticks) / Q], ['Null', 10, 90]); igual(ligados, [['seq-1', [a.nodeId, b.nodeId], n.nodeId]]);
  assert.ok(fs.existsSync(path.join(x.casa, 'PrimeMod', 'null.png')));
});

caso('camadas de ajuste: pausa, conta e religa', async (novo) => {
  const x = novo(), a = x.S.novo('Ajuste', 1, 0, 50, { ajuste: 1, efeitos: ['Blur'] }), b = x.S.novo('Ajuste', 1, 60, 50, { ajuste: 1, efeitos: ['Blur'] });
  let r = await x.faz('pausar'); assert.ok(/^2 camadas de ajuste pausadas\. Religue/.test(r.texto), r.texto); assert.deepStrictEqual([a.disabled, b.disabled, r.estado.pausadas], [true, true, 2]);
  r = await x.faz('religar'); assert.deepStrictEqual([a.disabled, b.disabled, r.estado.pausadas], [false, false, 0]);
  await falha(x.faz('religar'), /Nenhuma/);
});

caso('J-Cut e L-Cut: só o som anda, sem buraco, e desfaz; se não couber, nada muda', async (novo) => {
  const x = novo(), S = x.S, v1 = S.novo('a', 0, 0, 60, { sobra: 30 }), v2 = S.novo('b', 0, 60, 60, { entrada: 20 }), a1 = S.novo('a', 0, 0, 60, { som: true, sobra: 30 }), a2 = S.novo('b', 0, 60, 60, { som: true, entrada: 20 }), todos = [v1, v2, a1, a2], era = todos.map(quadros);
  S.sel = todos; let r = await x.faz('jl', { lado: 'audio', n: -10 });
  assert.deepStrictEqual([a1, a2].map(quadros), [[0, 50, 0, 50], [50, 120, 10, 80]]); assert.deepStrictEqual([v1, v2].map(quadros), era.slice(0, 2)); assert.strictEqual(r.estado.volta, 'J-Cut e L-Cut');
  await x.faz('desfazer'); assert.deepStrictEqual(todos.map(quadros), era);
  await x.faz('jl', { lado: 'audio', n: 10 }); assert.deepStrictEqual([a1, a2].map(quadros), [[0, 70, 0, 70], [70, 120, 30, 80]]); await x.faz('desfazer');
  await x.faz('jl', { lado: 'video', n: 5 }); assert.deepStrictEqual([v1, v2].map(quadros), [[0, 65, 0, 65], [65, 120, 25, 80]]); assert.deepStrictEqual([a1, a2].map(quadros), era.slice(2));
  await x.faz('desfazer'); assert.deepStrictEqual(todos.map(quadros), era);
  // O arquivo do segundo clipe só tem 20 quadros antes; o do primeiro, 30 depois.
  await falha(x.faz('jl', { lado: 'audio', n: -25 }), /não tem sobra no começo/); await falha(x.faz('jl', { lado: 'audio', n: 40 }), /Nada mudou/); assert.deepStrictEqual(todos.map(quadros), era);
  S.A[0].transitions.push({ start: T(55 * Q), end: T(65 * Q) }); await falha(x.faz('jl', { lado: 'audio', n: 1 }), /transição/); S.A[0].transitions.pop();
  S.trava.A0 = 1; await falha(x.faz('jl', { lado: 'audio', n: 1 }), /travada/); S.trava = {};
  S.sel = [v1]; await falha(x.faz('jl', { lado: 'video', n: 1 }), /dois clipes/); assert.deepStrictEqual(todos.map(quadros), era);
  // Mexeu depois: desfazer não passa por cima.
  S.sel = todos; await x.faz('jl', { lado: 'audio', n: -10 }); a2.end = T(100 * Q); await falha(x.faz('desfazer'), /mudou depois/);
});

caso('colar: arquivos do Finder e imagem copiada', async (novo) => {
  const fora = novo(), f = path.join(fora.casa, 'Área de Trabalho'); fs.mkdirSync(f); for (const n of ['b.png', 'a.png', 'nota.txt']) fs.writeFileSync(path.join(f, n), 'x');
  const x = novo({ copiado: 'arquivos\n' + ['b.png', 'a.png', 'nota.txt'].map((n) => path.join(f, n)).join('\n') });
  x.S.decompoe = true; // o Mac pode devolver o caminho com "Á" escrito como "A" mais o acento
  await falha(x.faz('colar'), /Não deu para colar: nota\.txt/);
  assert.strictEqual(x.S.osascript[0], '/usr/bin/osascript'); assert.deepStrictEqual(x.S.V[0].clips.map((c) => [c.name, Number(c.start.ticks) / Q]), [['a.png', 30], ['b.png', 90]]);
  const png = path.join(fora.casa, 'colado.png'); fs.writeFileSync(png, 'imagem');
  const y = novo({ copiado: 'imagem\n' + png }); await y.faz('colar');
  const l = fs.readdirSync(path.join(y.casa, 'PrimeMod', 'Colados')); assert.ok(l.length === 1 && /^Colado .*\.png$/.test(l[0]), l.join()); assert.strictEqual(y.S.V[0].clips[0].name, l[0]);
  await falha(novo().faz('colar'), /Nada para colar/);
});

caso('duplicar: a sequência, com a opção de abrir; e o nest', async (novo) => {
  const x = novo(); await x.faz('duplicar'); assert.deepStrictEqual(x.S.abertas, ['seq-2']);
  await x.pede('opcao', { mod: 'premiere-duplicar-sequencia', chave: 'abrir', valor: false }); await x.faz('duplicar'); assert.deepStrictEqual(x.S.abertas, ['seq-2']); assert.strictEqual(x.S.app.project.sequences.length, 3);
  await falha(x.faz('duplicar-nest'), /./); // sem clipe escolhido, o script de verdade recusa
});

caso('aninhar: um clipe só, e só pelo caminho que não precisa da DLL', async (novo) => {
  const x = novo(); let e = { ok: true };
  await falha(x.faz('aninhar', {}), /./); // o script de verdade, sem nada escolhido
  const p = finge(x, 'thresholdAninhar', { estado: () => e, deixar: (d) => ({ ok: true, nome: d.nome || 'Nested Sequence 01' }) });
  assert.strictEqual((await x.faz('aninhar', { nome: ' Cena 1 ', abrir: true })).texto, '"Cena 1" criado');
  assert.deepStrictEqual([p[1][0], p[1][1].soDireto, p[1][1].abrir, p[1][1].nome], ['deixar', true, true, 'Cena 1']);
  e = { ok: true, varios: true }; await falha(x.faz('aninhar', {}), /um clipe só/); e = { ok: true, impede: 'Motivo' }; await falha(x.faz('aninhar', {}), /Motivo/); assert.strictEqual(p.length, 4);
});

caso('desfazer nest: um por um, só o caminho direto', async (novo) => {
  const x = novo(), l = { olhar: () => ({ ok: true, ids: ['n1', 'n2'] }), comecar: () => ({ ok: true }) };
  await falha(x.faz('desfazer-nest'), /./);
  let p = finge(x, 'thresholdDesfazer', l); assert.strictEqual((await x.faz('desfazer-nest')).texto, '2 nests desfeitos'); assert.deepStrictEqual(p.slice(1).map((q) => [q[1].id, q[1].soDireto]), [['n1', true], ['n2', true]]);
  l.comecar = (d) => (d.id === 'n1' ? { ok: true } : { ok: false, erro: 'não deu' }); finge(x, 'thresholdDesfazer', l); await falha(x.faz('desfazer-nest'), /^1 de 2 nests desfeitos\. não deu$/);
});

caso('texto animado: põe entrada e saída, tira, e avisa quando falta o efeito', async (novo) => {
  const x = novo(), c = x.S.novo('Título', 0, 0, 90, {}), L = x.w.TextoPresets.lista, um = (tipo) => L.findIndex((p) => p.tipo === tipo), meus = () => c.components.filter((k) => k.displayName === 'Text Motion'), chaves = (k, n) => k.properties.find((p) => p.displayName === n).k.map((y) => y.v);
  x.S.sel = [c]; await x.faz('texto', { oque: 'entra', n: um('entrada') }); assert.strictEqual(meus().length, 1); assert.ok(chaves(meus()[0], 'In').indexOf(0) >= 0);
  await x.faz('texto', { oque: 'sai', n: um('entrada') }); assert.strictEqual(meus().length, 2);
  await x.faz('texto', { oque: 'continuo', n: um('continuo') }); await x.faz('texto', { oque: 'quique', n: L.map((p) => p.tipo).lastIndexOf('quique') });
  x.S.instalados = []; const d = x.S.novo('b', 1, 0, 90, {}); x.S.sel = [d]; await falha(x.faz('texto', { oque: 'entra', n: um('entrada') }), /Falta o efeito Text Motion/);
  x.S.sel = []; await falha(x.faz('texto', { oque: 'tirar' }), /Escolha um clipe de texto/);
});

caso('puppet: põe o efeito e liga o cronômetro só dos pinos novos', async (novo) => {
  const x = novo(), c = x.S.novo('Boneco', 0, 0, 90, {}); x.S.sel = [c];
  await x.faz('puppet-por'); const p = c.components.find((k) => k.displayName === 'Puppet Prime').properties;
  await falha(x.faz('puppet-animar'), /Ponha um pino/);
  p[5].v = p[11].v = true; assert.strictEqual((await x.faz('puppet-animar')).texto, 'Cronômetro ligado'); assert.deepStrictEqual([3, 6, 9].map((i) => p[i].anim), [true, false, true]);
  assert.ok(/já estão/.test((await x.faz('puppet-animar')).texto));
  x.S.instalados = []; const d = x.S.novo('b', 1, 0, 90, {}); x.S.sel = [d]; await falha(x.faz('puppet-por'), /Falta o efeito Puppet Prime/); await falha(x.faz('puppet-animar'), /não tem o Puppet/);
});

caso('expressões: tremer onde não há keyframe, repetir onde há, e tirar devolve o que era', async (novo) => {
  const x = novo(), rot = new Prop('Rotation', 0, [[0, 0], [20, 90]]), c = x.S.novo('coelho', 0, 0, 90, { rot }), foto = () => JSON.stringify(rot.k.map((k) => [k.t, k.v])), era = foto(); x.S.sel = [c];
  const l = (await x.faz('propriedades')).dados.l, p = (n) => l.find((y) => y.nome === n);
  igual(l.map((y) => y.nome), ['Opacity', 'Position', 'Scale', 'Scale Width', 'Rotation', 'Anchor Point']); assert.strictEqual(p('Rotation').mexe, true);
  await x.faz('expressao-por', { p: p('Scale'), texto: 'wiggle(3, 10)' }); assert.ok(mov(c)[1].k.length > 20); assert.deepStrictEqual((await x.faz('expressao-ver', { p: p('Scale') })).dados.texto, 'wiggle(3, 10)');
  // Trocar a conta parte do valor da pessoa, e não do tremido.
  await x.faz('expressao-por', { p: p('Scale'), texto: 'value + 5' }); assert.ok(mov(c)[1].k.every((k) => Math.abs(k.v - 105) < 1e-6), JSON.stringify(mov(c)[1].k.slice(0, 3)));
  await x.faz('expressao-tirar', { p: p('Scale') }); assert.deepStrictEqual([mov(c)[1].anim, mov(c)[1].v], [false, 100]);
  // Trocaria os keyframes da pessoa, e as curvas deles não teriam volta.
  await falha(x.faz('expressao-por', { p: p('Rotation'), texto: 'wiggle(3, 10)' }), /trocaria os seus keyframes/); assert.strictEqual(foto(), era);
  await x.faz('expressao-por', { p: p('Rotation'), texto: 'loopOut("cycle")' }); assert.ok(rot.k.length > 2); assert.strictEqual(JSON.stringify(rot.k.slice(0, 2).map((k) => [k.t, k.v])), era);
  await x.faz('expressao-tirar', { p: p('Rotation') }); assert.strictEqual(foto(), era);
  await falha(x.faz('expressao-por', { p: p('Scale'), texto: 'isso nao existe(' }), /./); assert.strictEqual(mov(c)[1].anim, false);
  x.S.sel = []; await falha(x.faz('propriedades'), /Selecione um clipe/); assert.strictEqual(x.S.dlls, 0);
});

caso('cor automática: parada até a pessoa pedir; colorir tudo pinta o que já está lá', async (novo) => {
  const x = novo(), bin = x.S.app.project.rootItem.createBin('Pasta'), a = x.S.item('a.png'), b = x.S.item('b.wav'), c = x.S.item('c.mp4'); x.S.itens.push(a, b); bin.children.push(c);
  await dormir(150); assert.deepStrictEqual([a, b, c].map((i) => i.cor), [0, 0, 0]);
  assert.strictEqual((await x.faz('cor-tudo')).texto, '3 itens coloridos'); const o = (await x.pede('estado')).opcoes['premiere-cor-automatica']; assert.deepStrictEqual([a, b, c].map((i) => String(i.cor)), [o.imagem, o.audio, o.video]);
  assert.strictEqual((await x.faz('cor-tudo')).texto, '0 itens coloridos');
  await x.pede('opcao', { mod: 'premiere-cor-automatica', chave: 'auto', valor: true }); await dormir(300);
  const d = x.S.item('d.png'); x.S.itens.push(d); assert.ok(await ate(() => String(d.cor) === o.imagem, 9000), 'o item novo não ganhou cor');
});

caso('Raio-X: mede, conta como vai, mostra a lista e leva ao clipe', async (novo) => {
  const x = novo({ lingua: 'fr_FR' }), foi = [];
  finge(x, 'thresholdRaioX', { comecar: () => ({ ok: true, seq: 'seq-1' }), ler: () => ({ ok: true, falta: false, l: [['c1', 0, 0, 90, 'Pesado.mp4', 'video', 8294400, 0, [['Lumetri Color', 'AE.ADBE Lumetri']]], ['c2', 0, 90, 180, 'Leve.png', 'imagem', 100, 0, []]] }), medir: (d) => ({ ok: true, ms: d.quadro < 90 ? 80 : 5 }), ir: (d) => { foi.push(d.id); return { ok: true }; } });
  await x.pede('raiox', { oque: 'medir' }); const fim = () => { const v = x.vistos.filter((e) => e.raiox && e.raiox.estado !== 'medindo'); return v.length ? v[v.length - 1].raiox : null; };
  assert.ok(await ate(fim, 15000), 'não acabou'); const r = fim(); assert.strictEqual(r.estado, 'pronto', r.texto); assert.ok(!/Quadro mais lento/.test(r.texto), r.texto);
  assert.ok(x.vistos.some((e) => e.raiox && e.raiox.estado === 'medindo' && e.raiox.total > 0)); assert.strictEqual(r.clipes[0].nome, 'Pesado.mp4');
  await x.pede('raiox', { oque: 'ir', n: r.clipes[0].n }); assert.deepStrictEqual(foi, ['c1']);
});

caso('uma ação de cada vez, e um erro não trava a seguinte', async (novo) => {
  const x = novo(), c = x.S.novo('a', 0, 0, 90, {}); x.S.sel = [c];
  const l = await Promise.all([x.faz('ancora', { x: 0, y: 0 }), x.faz('puppet-animar').catch((e) => e.message), x.faz('ancora', { x: 1, y: 1 })]);
  assert.ok(/não tem o Puppet/.test(l[1]), l[1]); assert.deepStrictEqual(mov(c)[5].v, [1, 1]);
});

caso('os botões do painel existem no agente', async (novo) => {
  const x = novo(), js = fs.readFileSync(path.join(novo.pasta, 'mac/painel.js'), 'utf8'), l = [], re = /acao: '([a-z-]+)'/g;
  for (let m; (m = re.exec(js));) if (l.indexOf(m[1]) < 0) l.push(m[1]);
  assert.ok(l.length >= 20, l.join());
  for (const a of l) if (a !== 'desfazer') try { await x.faz(a, { p: {}, oque: 'tirar' }); } catch (e) { assert.ok(!/desconhecido|undefined|not a function|null \(/.test(e.message), a + ': ' + e.message); }
  // O EvalScript nunca pode falhar por um script que não abriu.
  assert.deepStrictEqual(x.roubos, []);
});

module.exports = { casos, preparar(pasta) { const abertos = [], novo = (o) => { const x = M.abrir(pasta, o); abertos.push(x); return x; }; novo.pasta = pasta; novo.fechar = () => abertos.forEach((x) => x.fechar()); return novo; } };
if (require.main === module) (async () => {
  const novo = module.exports.preparar(path.resolve(process.argv[2])); let ruins = 0;
  for (const k of casos) try { await k[1](novo); console.log('ok   ' + k[0]); } catch (e) { ruins++; console.log('ERRO ' + k[0] + '\n     ' + (e.stack || e)); }
  novo.fechar(); console.log((casos.length - ruins) + ' de ' + casos.length + ', Node ' + process.version); process.exit(ruins ? 1 : 0);
})();
