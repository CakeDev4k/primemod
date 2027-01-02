// node --test testes/gravar.test.mjs     (não usa o Premiere)
// O Windows recusa trocar um arquivo que alguém está lendo, e as DLLs dos mods leem as respostas do agente várias vezes por segundo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { createRequire } from 'node:module';
const { gravar } = createRequire(import.meta.url)('../js/agente-mods.js');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mods-gravar-')), WIN = process.platform === 'win32';
test.after(() => fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10 }));
let n = 0;
const novo = () => { const f = path.join(tmp, 'r' + ++n + '.txt'); fs.writeFileSync(f, 'era'); return f; };
// Noutra thread: quem grava espera parado, e um leitor desta aqui nunca soltaria o arquivo.
const leitor = (codigo, dados) => new Promise((ok) => {
  const w = new Worker(`const fs=require('fs'),{workerData:d,parentPort:p}=require('worker_threads'),dorme=(ms)=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);${codigo}`, { eval: true, workerData: dados });
  const fim = new Promise((f) => w.on('exit', f)); w.once('message', () => ok({ fim, para: () => w.terminate() }));
});
const segura = (f, ms) => leitor(`const a=fs.openSync(d.f,'r');p.postMessage(1);dorme(d.ms);fs.closeSync(a);`, { f, ms });

test('alguém lendo na hora: espera soltar e grava', async () => {
  const f = novo(), l = await segura(f, 80);
  // Sem isto o teste passaria mesmo com a gravação antiga.
  if (WIN) { fs.writeFileSync(f + '.velho', 'x'); assert.throws(() => fs.renameSync(f + '.velho', f), { code: 'EPERM' }); }
  gravar(fs, f, 'ok 2'); assert.equal(fs.readFileSync(f, 'utf8'), 'ok 2'); assert.ok(!fs.existsSync(f + '.novo')); await l.fim;
});
test('lido sem parar: nenhuma das 400 gravações se perde, e quem lê nunca pega metade', async () => {
  const f = novo(), texto = 'a'.repeat(5000); fs.writeFileSync(f, texto);
  const l = await leitor(`p.postMessage(1);for(;;){let t='';try{t=fs.readFileSync(d.f,'utf8');}catch(e){continue;}if(t.length!==5000)fs.writeFileSync(d.f+'.metade',String(t.length));dorme(1);}`, { f });
  try { for (let i = 0; i < 400; i++) { gravar(fs, f, String(i).padStart(5000, '.')); await new Promise((r) => setTimeout(r, 1)); } } finally { await l.para(); }
  assert.match(fs.readFileSync(f, 'utf8'), /\.399$/); assert.ok(!fs.existsSync(f + '.metade'));
});
test('ninguém solta: desiste no prazo, diz o erro, e o que estava lá continua inteiro', { skip: !WIN && 'só o Windows recusa' }, async () => {
  const f = novo(), l = await segura(f, 600), t = Date.now();
  assert.throws(() => gravar(fs, f, 'nova', 120), { code: 'EPERM' }); const levou = Date.now() - t; assert.ok(levou >= 120 && levou < 580, levou + ' ms');
  await l.fim; assert.equal(fs.readFileSync(f, 'utf8'), 'era');
});
test('erro que esperar não resolve sai na hora', () => {
  const t = Date.now(), falso = { writeFileSync() {}, renameSync() { throw Object.assign(new Error('não há'), { code: 'ENOENT' }); } };
  assert.throws(() => gravar(falso, 'x', ''), { code: 'ENOENT' }); assert.ok(Date.now() - t < 50);
});
