// node --test testes/salvo.test.mjs     (fila, conferência do projeto salvo e projeto pesado, sem Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { criar, quanto } from './bancada/fila.mjs';
import { abrir, lerTexto, conferir, comparar, sequencias } from './bancada/projeto-lido.mjs';
import { pesado } from './bancada/projeto-pesado.mjs';
import { provar, doPremiere, projetoLimpo } from './bancada/salvar.mjs';
const pasta = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'salvo-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const FILA = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'bancada', 'fila.mjs')).href;
const S = 254016000000, UID = (n) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`;

// Um projeto mínimo: 2 clipes em V1, um com a escala animada, e V2 vazia. O objeto de dentro da sequência tem numeração própria.
function projeto({ de2 = 4, chaves = `${S},100.,0;${2 * S},50.,0;`, fonte = UID(9), sai = 4 } = {}) {
  const clipe = (i, de, ate, cadeia) => `	<VideoClipTrackItem ObjectID="${i}" Version="8">
		<ClipTrackItem Version="8">
			<ComponentOwner Version="1">
				<Components ObjectRef="${cadeia}"/>
			</ComponentOwner>
			<TrackItem Version="4">
				<Node Version="1">
					<ID>${1000 + i}</ID>
				</Node>
				<Start>${de * S}</Start>
				<End>${ate * S}</End>
			</TrackItem>
			<SubClip ObjectRef="${i + 1}"/>
		</ClipTrackItem>
	</VideoClipTrackItem>
	<SubClip ObjectID="${i + 1}" Version="6">
		<Clip ObjectRef="${i + 2}"/>
		<MasterClip ObjectURef="${fonte}"/>
		<Name>c${i}</Name>
	</SubClip>
	<VideoClip ObjectID="${i + 2}" Version="11">
		<Clip Version="19">
			<Source ObjectRef="60"/>
			<InPoint>0</InPoint>
			<OutPoint>${sai * S}</OutPoint>
			<ClipID>${UID(i)}</ClipID>
		</Clip>
	</VideoClip>
`;
  const faixa = (n, itens) => `	<VideoClipTrack ObjectUID="${UID(n + 1)}" Version="1">
		<ClipTrack Version="2">
			<Track Version="4">
				<ID>${n + 1}</ID>
				<Index>${n}</Index>
			</Track>
			<ClipItems Version="3">
				${itens}<Index>${n}</Index>
			</ClipItems>
			<TransitionItems Version="3">
				<Index>${n}</Index>
			</TransitionItems>
		</ClipTrack>
	</VideoClipTrack>
`;
  return lerTexto(`<?xml version="1.0" encoding="UTF-8" ?>
<PremiereData Version="3">
	<Project ObjectRef="50"/>
	<Sequence ObjectUID="${UID(8)}" Version="12">
		<Local ObjectID="1">
			<Outro ObjectRef="1"/>
		</Local>
		<TrackGroups Version="1">
			<TrackGroup Version="1" Index="0">
				<Second ObjectRef="50"/>
			</TrackGroup>
		</TrackGroups>
		<Name>Seq</Name>
	</Sequence>
	<VideoTrackGroup ObjectID="50" Version="13">
		<TrackGroup Version="1">
			<Tracks Version="1">
				<Track Index="0" ObjectURef="${UID(1)}"/>
				<Track Index="1" ObjectURef="${UID(2)}"/>
			</Tracks>
			<FrameRate>10160640000</FrameRate>
			<NextTrackID>3</NextTrackID>
		</TrackGroup>
	</VideoTrackGroup>
${faixa(0, `<TrackItems Version="1">
					<TrackItem Index="0" ObjectRef="10"/>
					<TrackItem Index="1" ObjectRef="20"/>
				</TrackItems>
				`)}${faixa(1, '')}${clipe(10, 0, 4, 30)}${clipe(20, de2, 8, 40)}	<VideoComponentChain ObjectID="30" Version="3">
		<ComponentChain Version="3">
			<Components Version="1">
				<Component Index="0" ObjectRef="31"/>
			</Components>
		</ComponentChain>
	</VideoComponentChain>
	<VideoComponentChain ObjectID="40" Version="3">
	</VideoComponentChain>
	<VideoFilterComponent ObjectID="31" Version="9">
		<Component Version="7">
			<Params Version="1">
				<Param Index="0" ObjectRef="32"/>
			</Params>
		</Component>
		<MatchName>AE.ADBE Motion</MatchName>
	</VideoFilterComponent>
	<VideoComponentParam ObjectID="32" Version="10">
		<Name>Scale</Name>
		<IsTimeVarying>true</IsTimeVarying>
		<ParameterID>2</ParameterID>
		<StartKeyframe>-91445760000000000,100.,0</StartKeyframe>
		<Keyframes>${chaves}</Keyframes>
	</VideoComponentParam>
	<VideoMediaSource ObjectID="60" Version="2">
	</VideoMediaSource>
	<MasterClip ObjectUID="${UID(9)}" Version="12">
		<Name>midia.mp4</Name>
	</MasterClip>
</PremiereData>
`);
}
const erros = (o) => conferir(projeto(o)).erros.join('\n');

test('projeto inteiro passa; cada estrago é dito', () => {
  assert.equal(erros(), '');
  assert.match(erros({ de2: 3 }), /por cima de "c10"/);
  assert.match(erros({ de2: 9 }), /termina antes de começar/);
  assert.match(erros({ chaves: `${2 * S},1.,0;${S},2.,0;` }), /fora de ordem/);
  assert.match(erros({ chaves: `${S},nan,0;` }), /número inválido/);
  assert.match(erros({ fonte: UID(77) }), /não existe/);
  assert.match(erros({ sai: -1 }), /saída antes da entrada/);
});
test('arquivo cortado é recusado', (t) => {
  const f = path.join(pasta(t), 'x.prproj'), g = zlib.gzipSync(projeto().texto);
  fs.writeFileSync(f, g); assert.equal(conferir(abrir(f)).erros.length, 0);
  fs.writeFileSync(f, g.subarray(0, g.length / 2)); assert.throws(() => abrir(f), /cortado/);
  assert.throws(() => lerTexto(projeto().texto.slice(0, -40)), /termina no meio/);
});
test('compara pelo conteúdo: outra numeração é igual, um keyframe mexido não', () => {
  const a = projeto(), s = (p) => sequencias(p), renum = lerTexto(a.texto.replace(/(Object(?:ID|Ref)=")(\d\d)"/g, (_, x, n) => `${x}${n}7"`));
  assert.deepEqual(comparar(s(a), s(renum)), []);
  assert.match(comparar(s(a), s(projeto({ chaves: `${S},100.,0;${2 * S},51.,0;` }))).join(), /Motion › Scale: keyframe mudou/);
  assert.match(comparar(s(a), s(projeto({ chaves: `${S},100.,0;` }))).join(), /2 → 1 keyframes/);
  assert.match(comparar(s(a), s(projeto({ de2: 5 }))).join(), /começo: 4\.000 s → 5\.000 s/);
  assert.match(comparar(s(a), s(lerTexto(a.texto.replace(/\n.*<TrackItem Index="1" ObjectRef="20"\/>/, '')))).join(), /o clipe sumiu/);
});
test('dado repetido, gravado uma vez só pelo Premiere, não parece perdido', () => {
  const com = (x) => sequencias(lerTexto(projeto().texto.replace('<MatchName>', `${x[0]}\n\t\t<MatchName>`).replace('<Name>c20', `${x[1]}\n\t\t<Name>c20`)));
  const cheio = '<Dado Encoding="base64" BinaryHash="aa">QUJD\n\t\t</Dado>', vazio = '<Dado Encoding="base64" BinaryHash="aa"/>';
  assert.deepEqual(comparar(com([cheio, cheio]), com([cheio, vazio])), []);
  assert.deepEqual(comparar(com([cheio, cheio]), com([vazio, cheio])), []);
  assert.equal(comparar(com([cheio, cheio]), com([cheio, vazio.replace('aa', 'bb')])).length, 1);
});
test('o projeto pesado sai inteiro, com o tamanho pedido e sempre igual', () => {
  const a = projeto(), x = pesado(a, { clipes: 200, faixas: 6, keyframes: 12 });
  // Sem outra sequência de onde copiar, os moldes vêm da própria.
  const c = conferir(lerTexto(x)), q = c.sequencias[0];
  assert.deepEqual(c.erros, []); assert.equal(q.nome, 'Pesada'); assert.equal(q.faixas.length, 6);
  const l = q.faixas.flatMap((f) => f.clipes); assert.equal(l.length, 200); assert.equal(new Set(l.map((y) => y.no)).size, 200);
  assert.ok(l.some((y) => y.efeitos[0]?.parametros[0].chaves.length === 12));
  assert.equal(x, pesado(projeto(), { clipes: 200, faixas: 6, keyframes: 12 }));
});
test('salvar, desfazer e reabrir: aprova o certo e pega o que se perde', async (t) => {
  const d = pasta(t), bom = projeto(), mexido = projeto({ chaves: `${S},100.,0;` });
  const roda = async (desfeito, reaberto) => { let p = bom, n = 0; return provar({ salva: () => { const f = path.join(d, `${++n}.prproj`); fs.writeFileSync(f, zlib.gzipSync(p.texto)); return f; }, faz: () => { p = mexido; }, desfaz: () => { p = desfeito; }, reabre: () => { p = reaberto; } }); };
  assert.deepEqual(await roda(bom, mexido), []);
  assert.match((await roda(mexido, mexido)).join(), /Ctrl\+Z/);
  assert.match((await roda(bom, bom)).join(), /reaberto, continua igual/);
});

// Um Premiere de mentira: responde devagar, e sem projeto aberto a Ponte some.
function premiere(...arqs) {
  const abertos = [], fez = [], nome = (f) => path.basename(f), poe = (f) => abertos.unshift({ path: '\\\\?\\' + f, save() {}, sequences: { numSequences: 3 }, closeDocument() { fez.push('fecha ' + nome(f)); abertos.splice(abertos.indexOf(this), 1); if (!abertos.length) throw new Error('a Ponte fechou'); } });
  arqs.forEach(poe);
  const app = { openDocument(f) { fez.push('abre ' + nome(f)); setTimeout(() => poe(f), 40); return true; }, get project() { return abertos[0]; }, get projects() { return new Proxy({}, { get: (_, k) => (k === 'numProjects' ? abertos.length : abertos[k]) }); } };
  return { fez, abertos, P: { js: async (c) => JSON.parse(JSON.stringify(new Function('app', c)(app))) } };
}
test('reabrir nunca deixa o Premiere sem projeto, e a cópia limpa vai embora no fim', async (t) => {
  const d = pasta(t), f = path.join(d, 'teste-parent.prproj'), logo = () => new Promise((ok) => setTimeout(ok, 5)); fs.writeFileSync(f, 'base');
  const a = premiere(f); await doPremiere(a.P, d, logo).reabre();
  assert.deepEqual(a.fez, ['abre teste-parent-apoio.prproj', 'fecha teste-parent.prproj', 'abre teste-parent.prproj', 'fecha teste-parent-apoio.prproj']);
  const b = premiere(f), volta = await projetoLimpo(b.P, f, logo), x = path.join(d, 'teste-parent-prova.prproj');
  assert.equal(path.basename(b.abertos[0].path), 'teste-parent-prova.prproj');
  await assert.rejects(projetoLimpo(b.P, f, logo), /sobrou/);
  await doPremiere(b.P, d, logo).reabre(); assert.deepEqual(b.fez.slice(1), ['fecha teste-parent-prova.prproj', 'abre teste-parent-prova.prproj']);
  await volta(); assert.equal(b.abertos.length, 1); assert.ok(!fs.existsSync(x)); assert.equal(fs.readFileSync(f, 'utf8'), 'base');
});

test('fila: dois processos nunca juntos, e na ordem de chegada', async (t) => {
  const d = pasta(t), log = path.join(d, 'log'), F = criar({ pasta: d, env: {}, volta: 20 }), solta = await F.entrar('teste');
  const um = (n) => { const p = spawn(process.execPath, ['--input-type=module', '-e', `import fs from 'node:fs';import{criar}from ${JSON.stringify(FILA)};await criar({pasta:${JSON.stringify(d)},volta:20}).entrar('p${n}');fs.appendFileSync(${JSON.stringify(log)},'e${n} ');await new Promise(f=>setTimeout(f,60));fs.appendFileSync(${JSON.stringify(log)},'s${n} ');`], { stdio: 'inherit', env: { ...process.env, PRIMEMOD_FILA: '' } }); return new Promise((ok) => p.on('exit', ok)); };
  const fim = [];
  for (let n = 1; n <= 4; n++) { fim.push(um(n)); for (const ate = Date.now() + 20000; F.estado().espera.length < n && Date.now() < ate;) await new Promise((f) => setTimeout(f, 20)); }
  assert.ok(!fs.existsSync(log)); solta(); await Promise.all(fim);
  assert.equal(fs.readFileSync(log, 'utf8').trim(), 'e1 s1 e2 s2 e3 s3 e4 s4');
  assert.equal(F.estado().dono, null);
});
test('fila: quem não pôde usar a vez volta ao lugar dele, e ficha que não se deixa ler não é de morto', async (t) => {
  const d = pasta(t), novo = () => criar({ pasta: d, env: {}, volta: 10 }), antes = Date.now() - 60000, ordem = [], a = await novo().entrar('a');
  const fila = [novo().entrar('chegou depois').then((s) => { ordem.push('depois'); s(); }), novo().entrar('voltou', { desde: antes }).then((s) => { ordem.push('voltou'); s(); })];
  await new Promise((f) => setTimeout(f, 60)); a(); await Promise.all(fila); assert.deepEqual(ordem, ['voltou', 'depois']);
  // O Windows sem memória: a leitura falha por um instante. O dono continua na vez.
  const b = await novo().entrar('na vez'), le = fs.readFileSync, lista = fs.readdirSync, ruim = () => { throw Object.assign(new Error('UNKNOWN: unknown error'), { code: 'UNKNOWN' }); };
  const c = novo().entrar('espera', { prazo: 5000 }); fs.readFileSync = ruim; fs.readdirSync = ruim; try { await new Promise((f) => setTimeout(f, 80)); } finally { fs.readFileSync = le; fs.readdirSync = lista; }
  assert.equal(novo().estado().dono.quem, 'na vez'); b(); (await c)();
  // Outra conversa apagou a ficha de quem espera: ela volta, e a vez chega.
  const e = await novo().entrar('na vez'), g = novo().entrar('sem ficha', { prazo: 3000 }); await new Promise((f) => setTimeout(f, 40)); for (const n of fs.readdirSync(d)) if (n.startsWith('espera-')) fs.unlinkSync(path.join(d, n));
  await new Promise((f) => setTimeout(f, 60)); assert.deepEqual(novo().estado().espera.map((x) => x.quem), ['sem ficha']); e(); (await g)(); assert.ok(!fs.readdirSync(d).some((n) => n.startsWith('novo-')));
  // Apagada e presa pelo Windows: aparece na pasta e não abre. Quem vem atrás passa.
  fs.writeFileSync(path.join(d, 'espera-000000000000001-presa.json'), '{}'); fs.readFileSync = (f, ...o) => (String(f).includes('presa') ? ruim() : le(f, ...o));
  try { (await novo().entrar('atrás da presa', { prazo: 2000 }))(); assert.deepEqual(novo().estado().espera, []); } finally { fs.readFileSync = le; }
});

test('fila: filho passa direto, dono morto não prende, e a espera tem fim', async (t) => {
  const d = pasta(t), env = {}, F = criar({ pasta: d, env, volta: 10 }), a = await F.entrar('pai');
  (await criar({ pasta: d, env: { ...env }, volta: 10 }).entrar('filho', { prazo: 50 }))(); assert.equal(F.estado().dono.quem, 'pai');
  await assert.rejects(criar({ pasta: d, env: {}, volta: 10 }).entrar('outro', { prazo: 60 }), /não ficou livre.*pai/);
  const { dono } = F.estado(); assert.ok(dono.pegou >= dono.desde); assert.match(quanto({ desde: 0, pegou: 3000000 }, 3180000), /^há 3 min \(esperou 50 min\)$/); assert.match(quanto({ desde: 0, pegou: 0 }, 120000), /^chegou há 2 min$/); assert.match(quanto({ desde: 0 }, 60000), /^espera há 60 s$/);
  assert.equal(F.estado().espera.length, 0); a();
  fs.writeFileSync(path.join(d, 'dono.json'), JSON.stringify({ vez: 'x', pid: 1, quem: 'caiu', desde: 0 }));
  (await criar({ pasta: d, env: {}, volta: 10, estaVivo: (p) => p !== 1 }).entrar('novo', { prazo: 2000 }))();
});
