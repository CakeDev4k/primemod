// Cria a pasta de um mod novo, já pronta para montar.
//   node novo-mod.mjs "Nome do mod" [--autor "Seu nome"] [--resumo "O que ele muda"] [--script]
// --script põe também um agente.js e um .jsx de exemplo, para quem vai usar a API de script do Premiere.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { ler, erros, PASTA } from './catalogo.mjs';

export const idDe = (nome) => 'premiere-' + nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^premiere\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const camelo = (id) => id.replace(/-(.)/g, (_, c) => c.toUpperCase()).replace(/^premiere/, '');

const agente = (id, obj) => `// Roda na página escondida da extensão, enquanto o mod está ligado. O que mais existe em A: mods/LEIA.md.
'use strict';
Agente.mod('${id}', (A) => {
  const chama = A.script('script.jsx', '${obj}');
  // Troque pelo que o seu mod faz. Esta linha só mostra que o script responde.
  chama('sequencia').then((r) => console.log('${id}: sequência aberta: ' + (r.nome || 'nenhuma')), (e) => console.log('${id}: ' + e.message));
  // Cada pedido que a DLL deixar chega aqui pelo nome dele.
  return { '${id.slice(9)}-exemplo': async () => { await chama('sequencia'); } };
});
`;
const script = (obj) => `// Roda dentro do Premiere. ES3 e so ASCII; todas as extensoes dividem o mesmo $, entao o nome do objeto e so deste mod.
$.${obj} = (function () {
  function texto(t) { return "\\"" + String(t).replace(/[\\\\"]/g, "\\\\$&").replace(/[\\u0000-\\u001f\\u007f-\\uffff]/g, function (c) { return "\\\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); }) + "\\""; }
  function sequencia() {
    var s = app.project.activeSequence;
    return "{\\"ok\\":true,\\"nome\\":" + texto(s ? s.name : "") + "}";
  }
  function seguro(f) { return function (d) { try { return f(d); } catch (e) { return "{\\"ok\\":false,\\"erro\\":" + texto(e.message) + "}"; } }; }
  return { sequencia: seguro(sequencia) };
})();
`;
const teste = (obj) => `// node --test script.test.mjs     (não usa o Premiere)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const fonte = fs.readFileSync(new URL('./script.jsx', import.meta.url), 'utf8');
const abrir = (app) => { const $ = {}; new Function('$', 'app', fonte)($, app); return (nome, d) => JSON.parse($.${obj}[nome](d)); };

test('diz o nome da sequência aberta, com acento e aspas', () => {
  assert.deepEqual(abrir({ project: { activeSequence: { name: 'Edição "final"' } } })('sequencia'), { ok: true, nome: 'Edição "final"' });
  assert.deepEqual(abrir({ project: { activeSequence: null } })('sequencia'), { ok: true, nome: '' });
});
test('um erro vira resposta, e não trava o agente', () => assert.equal(abrir({})('sequencia').ok, false));
`;

// Devolve a pasta criada. Nada é escrito se algo estiver errado.
export function criar({ nome, autor, resumo, comScript = false, pasta = PASTA, modelo = path.join(PASTA, '_modelo') }) {
  nome = String(nome || '').trim(); autor = String(autor || '').trim();
  const id = idDe(nome), aqui = path.join(pasta, id);
  if (id === 'premiere-') throw new Error('O nome precisa de pelo menos uma letra ou número');
  if (!autor) throw new Error('Falta o autor: --autor "Seu nome"');
  if (fs.existsSync(aqui)) throw new Error(`Já existe um mod em mods/${id}. Escolha outro nome`);
  const igual = ler(pasta).find((m) => m.nome.toLowerCase() === nome.toLowerCase());
  if (igual) throw new Error(`O mod ${igual.id} já se chama "${igual.nome}"`);
  const m = JSON.parse(fs.readFileSync(path.join(modelo, 'mod.json'), 'utf8')), obj = 'mod' + camelo(id);
  Object.assign(m, { nome, autor, comunidade: true });
  if (resumo) m.resumo = String(resumo).trim();
  // Quem cria só testou no Premiere que tem: a pessoa aumenta quando testar em outro.
  const arquivos = { 'mod.cpp': fs.readFileSync(path.join(modelo, 'mod.cpp'), 'utf8').replace(/^\/\/ Modelo:.*\n/, `// ${nome}: ${m.resumo}\n`).replaceAll('L"modelo: ', `L"${id}: `) };
  if (comScript) { m.agente = ['agente.js']; Object.assign(arquivos, { 'agente.js': agente(id, obj), 'script.jsx': script(obj), 'script.test.mjs': teste(obj) }); }
  arquivos['mod.json'] = JSON.stringify(m, null, 2) + '\n';
  const ruins = erros(id, m, Object.keys(arquivos), arquivos['mod.cpp']);
  if (ruins.length) throw new Error(ruins.join('\n'));
  fs.mkdirSync(aqui);
  for (const [f, t] of Object.entries(arquivos)) fs.writeFileSync(path.join(aqui, f), t);
  return { id, pasta: aqui, arquivos: Object.keys(arquivos) };
}

async function principal(args) {
  const o = { comScript: false }, soltos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--script') o.comScript = true;
    else if (args[i] === '--autor' || args[i] === '--resumo') o[args[i].slice(2)] = args[++i];
    else if (args[i].startsWith('--')) throw new Error('Não conheço ' + args[i]);
    else soltos.push(args[i]);
  }
  if (soltos.length > 1) throw new Error('O nome vai entre aspas: node novo-mod.mjs "Nome do mod"');
  o.nome = soltos[0];
  if (process.stdin.isTTY && !(o.nome && o.autor)) {
    const p = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
      o.nome ||= await p.question('Nome do mod: ');
      o.autor ||= await p.question('Seu nome ou apelido (aparece no painel): ');
      o.resumo ||= await p.question('O que ele muda, em uma frase: ');
    } finally { p.close(); }
  }
  const r = criar(o);
  console.log(`Criei mods/${r.id} com ${r.arquivos.join(', ')}.\n\nAgora:\n  1. Escreva o mod em mods/${r.id}/mod.cpp\n  2. pwsh build.ps1 -So ${r.id}      monta (na primeira vez, sem -So)\n  3. node conferir.mjs ${r.id}       diz o que falta para mandar\n  4. Funcionou? Mande para o PrimeMod, para entrar na versão oficial com o seu nome: CONTRIBUTING.md`);
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) principal(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
