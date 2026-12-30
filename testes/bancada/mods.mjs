// Prova curta de cada mod no Premiere de verdade: node mods.mjs [id…]   (sem nada, todos os que estão ligados)
// Usa o Premiere um pouco, desliga o mod, usa, religa e usa de novo. Um mod que precise de mais traz um
// mods/<id>/prova.mjs, com `export default async ({ P, pid, dormir }) => 'o que conferiu'`, que falha com um erro.
// Não diz que o mod faz o que promete, a não ser que ele tenha prova.mjs: diz que entra, sai e não derruba.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const dormir = (ms) => new Promise((f) => setTimeout(f, ms));

// reg: o de trocar.mjs. usar(id): mexe no Premiere e falha se ele não responder. vivo(): é ainda o mesmo Premiere?
export async function provar({ ids, regDe, usar, vivo, extra, diz, prazo = 8000, passo = 150 }) {
  const ruins = [];
  for (const id of ids) {
    const reg = regDe(id), chave = 'Config\\' + id, motor = async () => { const r = await reg.ler(); return { ligado: (r[chave] || {}).Ligado === '1', motor: (r[id] || {}).Motor || '' }; };
    const ate = async (quer) => { let m; for (const t = Date.now(); Date.now() - t < prazo;) { m = (await motor()).motor; if (m === quer) return; await dormir(passo); } throw new Error(`devia estar ${quer}, está ${m || 'sem resposta'}`); };
    let religar = false, etapa = 'ver';
    try {
      const era = await motor();
      if (!era.ligado) { diz(`pulado ${id}: está desligado no painel`); continue; }
      if (era.motor !== 'ligado') throw new Error('o motor diz: ' + (era.motor || 'nada'));
      etapa = 'usar ligado'; await usar(id);
      etapa = 'desligar'; religar = true; await reg.gravar(chave, 'Ligado', '0'); await ate('desligado');
      etapa = 'usar desligado'; await usar(id);
      etapa = 'religar'; await reg.gravar(chave, 'Ligado', '1'); religar = false; await ate('ligado');
      etapa = 'usar religado'; await usar(id);
      etapa = 'prova do mod'; const mais = await extra(id);
      if (!vivo()) throw new Error('o Premiere fechou');
      diz(`OK     ${id}${mais ? ': ' + mais : ''}`);
    } catch (e) {
      const morto = !vivo();
      ruins.push(id); diz(`FALHOU ${id}, em "${etapa}": ${morto ? 'o Premiere fechou' : e.message}`);
      if (morto) break;
    } finally { if (religar && vivo()) await reg.gravar(chave, 'Ligado', '1').catch(() => diz(`FALHOU ${id} ficou desligado: religue no painel`)); }
  }
  return ruins;
}

async function principal(pedidos) {
  const { abrir, noTeste, raiz } = await import('./ponte.mjs'), { peloAgente } = await import('../../trocar.mjs'), { ler } = await import('../../catalogo.mjs');
  const todos = ler().map((m) => m.id), errado = pedidos.find((p) => !todos.includes(p));
  if (errado) throw new Error(`Não conheço o mod ${errado}. Tem: ${todos.join(', ')}`);
  const pids = () => [...execFileSync('tasklist', ['/FI', 'IMAGENAME eq Adobe Premiere Pro.exe', '/FO', 'CSV', '/NH'], { encoding: 'latin1', windowsHide: true }).matchAll(/^"[^"]+","(\d+)"/gm)].map((m) => m[1]);
  const [pid, outro] = pids(); if (!pid || outro) throw new Error('Precisa de um Premiere aberto, e só um');
  const P = abrir(), dados = path.join(process.env.LOCALAPPDATA, 'ThresholdMods');
  try {
    await noTeste(P);
    // Só o que não muda o projeto: agulha e seleção. Fazem a timeline e o Effect Controls se desenharem.
    const usar = async () => {
      for (const s of [0, 0.7, 1.4, 0.3]) {
        await noTeste(P);
        await P.js(`var s=app.project.activeSequence,z=new Time(),k=s.videoTracks[0].clips;if(!k.numItems)throw new Error("A sequencia esta vazia");z.seconds=${s};s.setPlayerPosition(z.ticks);k[0].setSelected(${s > 0.5},true);return 1;`);
        await dormir(120);
      }
    };
    const extra = async (id) => { const f = path.join(raiz, 'mods', id, 'prova.mjs'); return fs.existsSync(f) ? (await import(pathToFileURL(f).href)).default({ P, pid, dormir }) : ''; };
    const ruins = await provar({ ids: pedidos.length ? pedidos : todos, regDe: (id) => peloAgente(id, dados), usar, vivo: () => pids().includes(pid), extra, diz: (t) => console.log(t) });
    // Queda atrasada: o motor também espera um pouco antes de dar o mod por bom.
    if (!ruins.length) { await dormir(6000); await noTeste(P); if (!pids().includes(pid)) { ruins.push('fim'); console.log('FALHOU o Premiere fechou logo depois'); } }
    console.log(ruins.length ? ruins.length + ' FALHAS' : 'TUDO CERTO');
    return ruins.length ? 1 : 0;
  } finally { P.fechar(); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error('FALHOU ' + e.message); process.exit(1); });
