// O projeto sobrevive? Salva, fecha, reabre e compara o que ficou no disco: node salvar.mjs
// Na prova de um mod: provar({ ...doPremiere(P, pasta), faz, desfaz }), que também confere o Ctrl+Z.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrir as ler, conferir, comparar } from './projeto-lido.mjs';

// Sem reabre(), só a ação e o Ctrl+Z: quem prova vários casos reabre uma vez, no fim, com provar({ salva, reabre }).
// salva() → caminho de uma cópia do projeto como está agora. Devolve a lista do que deu errado; vazia é aprovado.
export async function provar({ salva, reabre, faz, desfaz, diz = () => {} }) {
  const ruins = [], le = async () => conferir(ler(await salva())), ruim = (t, l) => { if (l.length) ruins.push(...l.map((x) => `${t}: ${x}`)); diz(!l.length, t); };
  const antes = await le();
  let atual = antes;
  for (const x of antes.erros) diz(true, `já estava assim antes: ${x}`);
  const novos = (c) => c.erros.filter((x) => !antes.erros.includes(x)); // o que já estava ruim não é culpa do mod
  if (faz) {
    await faz(); atual = await le();
    ruim('o projeto salvo está inteiro', novos(atual));
    ruim('a ação mudou o projeto', comparar(antes.sequencias, atual.sequencias).length ? [] : ['nada mudou']);
    if (desfaz) {
      await desfaz(); const c = await le();
      ruim('o Ctrl+Z devolve tudo igual', comparar(antes.sequencias, c.sequencias));
      await faz(); atual = await le();
    }
  }
  if (!reabre) return ruins;
  await reabre(); const d = await le();
  ruim('reaberto, continua inteiro', novos(d));
  ruim('reaberto, continua igual', comparar(atual.sequencias, d.sequencias));
  return ruins;
}

const sem = (f) => String(f).replace(/^\\\\\?\\/, ''), J = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
const LISTA = 'var i,r=[];for(i=0;i<app.projects.numProjects;i++)r.push(String(app.projects[i].path));return {ativo:app.project?String(app.project.path):"",seqs:app.project?app.project.sequences.numSequences:0,abertos:r};';
// Pede e espera só até o Premiere mostrar que ficou pronto.
async function ate(P, codigo, certo, espera, oque) {
  let perdeu = '';
  try { await P.js(codigo); } catch (e) { perdeu = e.message; }
  for (let i = 0; i < 300; i++) { try { if (certo(await P.js(LISTA))) return; } catch (e) { perdeu = e.message; } await espera(i < 20 ? 100 : 250); }
  throw new Error(oque + (perdeu ? ': ' + perdeu : ''));
}
export const abrirProjeto = (P, f, espera, seqs) => ate(P, `return app.openDocument(${J(f)},true,true,true);`, (e) => sem(e.ativo) === f && e.seqs > 0 && (seqs === undefined || e.seqs === seqs), espera, 'o projeto não reabriu');
export const fecharProjeto = (P, f, espera) => ate(P, `var i,f=${J(f)},t;for(i=app.projects.numProjects-1;i>=0;i--){t=String(app.projects[i].path);if(app.projects.numProjects>1&&t.substr(t.length-f.length)===f)app.projects[i].closeDocument(0,0);}return 1;`, (e) => e.abertos.length > 0 && !e.abertos.some((x) => sem(x) === f), espera, 'o projeto não fechou');
// Abre uma cópia limpa da base ao lado do que está aberto. Devolve quem a fecha e volta ao de antes.
// O projeto de teste desta versão. Um salvo num Premiere mais novo não abre nos anteriores: para numa janela, com tudo travado atrás.
// Cada versão antes da 27 tem a pasta dela; a base se faz com projeto-novo.mjs, e a pesada com projeto-pesado.mjs --de --para.
export async function projetoDe(P, nome = '') {
  const v = parseInt(P.versao || await P.js('return String(app.version);'), 10), pasta = path.join(path.dirname(fileURLToPath(import.meta.url)), 'projeto'), f = v >= 27 ? path.join(pasta, `teste-parent${nome}.prproj`) : path.join(pasta, String(v), nome ? `teste-parent${nome}.prproj` : `teste-parent-${v}.prproj`);
  if (!fs.existsSync(f)) throw new Error('falta o projeto de teste desta versão: ' + f);
  return f;
}
export async function projetoLimpo(P, base, espera = (ms) => new Promise((f) => setTimeout(f, ms))) {
  const f = path.join(path.dirname(base), 'teste-parent-prova.prproj');
  if ((await P.js(LISTA)).abertos.some((x) => sem(x) === f)) throw new Error('feche o teste-parent-prova.prproj, que sobrou de outra prova');
  fs.copyFileSync(base, f);
  await abrirProjeto(P, f, espera);
  return async () => { await fecharProjeto(P, f, espera); fs.rmSync(f, { force: true }); };
}

export function doPremiere(P, pasta, espera = (ms) => new Promise((f) => setTimeout(f, ms))) {
  let n = 0;
  return {
    async salva() { const f = await P.js('app.project.save();return String(app.project.path);'), para = path.join(pasta, `${++n}.prproj`); fs.copyFileSync(sem(f), para); return para; },
    // Sem nenhum projeto aberto o Premiere fecha o painel da Ponte, e ninguém mais reabre nada: se só há este, uma cópia
    // fica aberta no meio tempo. A resposta ainda pode se perder: quem diz se deu certo é o Premiere, depois.
    async reabre() {
      const [aqui, quantas, abertos] = await P.js('app.project.save();return [String(app.project.path),app.project.sequences.numSequences,app.projects.numProjects];'), f = sem(aqui), apoio = abertos > 1 ? '' : path.resolve(pasta, 'teste-parent-apoio.prproj');
      if (apoio) { fs.copyFileSync(f, apoio); await abrirProjeto(P, apoio, espera); }
      await fecharProjeto(P, f, espera);
      await abrirProjeto(P, f, espera, quantas);
      if (apoio) await fecharProjeto(P, apoio, espera);
    },
  };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { abrir, noTeste } = await import('./ponte.mjs'), P = abrir(), pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'primemod-salvar-'));
  let c = 1;
  try {
    await noTeste(P);
    const r = await provar({ ...doPremiere(P, pasta), diz: (ok, t) => console.log(ok ? 'ok    ' : 'FALHOU', t) });
    for (const x of r.slice(0, 40)) console.log('    ' + x);
    console.log(r.length ? `${r.length} FALHAS. Cópias em ${pasta}` : 'TUDO CERTO'); c = r.length ? 1 : 0;
  } catch (e) { console.error(e.message); } finally { P.fechar(); }
  process.exit(c);
}
