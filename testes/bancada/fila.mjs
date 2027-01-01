// Fila do Premiere: uma prova por vez, entre todas as conversas e terminais. Quem chega espera a sua vez.
//   node fila.mjs            quem está usando e quem espera
//   node fila.mjs soltar     tira a trava de um processo que travou (só se você tem certeza)
// ponte.mjs entra nela sozinha. Os filhos de quem está na vez passam direto, pela variável PRIMEMOD_FILA.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const dormir = (ms) => new Promise((f) => setTimeout(f, ms));
// Fora do repositório: as cópias dele dividem o mesmo Premiere.
// O testar.ps1 dá a cada cópia um TEMP só dela; a fila continua sendo uma só.
export const PASTA = path.join(process.env.PRIMEMOD_TEMP || os.tmpdir(), 'primemod-fila');

const le = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const some = (f) => { try { fs.unlinkSync(f); } catch { /* já saiu */ } };
const min = (ms) => (ms < 90000 ? Math.round(ms / 1000) + ' s' : Math.round(ms / 60000) + ' min');
// pegou só existe em quem está na vez; 0 é de uma cópia com a fila antiga, que não anota.
export const quanto = (d, agora = Date.now()) => (d.pegou ? `há ${min(agora - d.pegou)} (esperou ${min(d.pegou - d.desde)})` : d.pegou === 0 ? `chegou há ${min(agora - d.desde)}` : `espera há ${min(agora - d.desde)}`);
export const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

export function criar({ pasta = PASTA, env = process.env, pid = process.pid, estaVivo = vivo, volta = 250, sinal = 5000, velho = 20 * 60000 } = {}) {
  // "desde" é a hora da chegada, e ler isso como tempo de uso já acusou quem tinha acabado de entrar. A hora de pegar a vez vai à parte:
  // reescrever o dono.json deixaria um instante em que ele se lê vazio, e outro tomaria a vez.
  const dono = path.join(pasta, 'dono.json'), vezDesde = path.join(pasta, 'pegou.json');
  // O Windows reaproveita o número do processo: sem sinal há muito tempo, não é mais ele.
  // O prazo é longo porque quem compila ou testa fica minutos sem poder dar sinal.
  // Sem memória, o Windows recusa até ler um arquivo (em 01/01/2027, "UNKNOWN: unknown error"). Ficha que não se deixou ler não é de morto:
  // apagar a de quem está na vez poria duas provas juntas. De morto é a que se lê e não faz sentido.
  const morto = (f, d) => { try { if (!d) { JSON.parse(fs.readFileSync(f, 'utf8')); return false; } } catch (e) { return e instanceof SyntaxError; } try { return !estaVivo(d.pid) || Date.now() - fs.statSync(f).mtimeMs > velho; } catch { return false; } };
  const espera = () => {
    const r = [];
    for (const n of fs.readdirSync(pasta).filter((x) => /^espera-.*\.json$/.test(x)).sort()) { const f = path.join(pasta, n), d = le(f); if (morto(f, d)) some(f); else if (d) r.push({ ...d, arquivo: n }); }  // a que não abre é pulada: uma apagada que o Windows não soltou prenderia a fila inteira
    return r;
  };
  const estado = () => { fs.mkdirSync(pasta, { recursive: true }); const d = le(dono), p = le(vezDesde); return { dono: d && !morto(dono, d) ? { ...d, pegou: p && p.vez === d.vez ? p.pegou : 0 } : null, espera: espera() }; };

  // Devolve a função que solta. `prazo` é quanto se espera pela vez. `desde`: quem pegou a vez e não pôde usar volta ao lugar que tinha.
  async function entrar(quem, { prazo = 30 * 60000, diz = () => {}, desde = Date.now() } = {}) {
    fs.mkdirSync(pasta, { recursive: true });
    const meu = env.PRIMEMOD_FILA, atual = le(dono);
    if (meu && atual && atual.vez === meu) return () => {};
    const vez = randomUUID(), eu = { vez, pid, quem, desde };
    const senha = `espera-${String(eu.desde).padStart(15, '0')}-${vez}.json`, ficha = path.join(pasta, senha), novo = path.join(pasta, `novo-${vez}`);
    // Escrito à parte e posto no lugar já inteiro: ninguém lê pela metade.
    const por = () => { fs.writeFileSync(novo, JSON.stringify(eu)); fs.renameSync(novo, ficha); }; por();
    let dito = '', ultimo = Date.now();
    try {
      for (;;) {
        let f = []; try { f = espera(); } catch { /* recusado agora; tenta na próxima volta */ }
        if (f[0] && f[0].arquivo === senha) {
          const d = le(dono);
          if (fs.existsSync(dono) && morto(dono, d)) some(dono);
          try { fs.linkSync(ficha, dono); break; } catch (e) { if (e.code !== 'EEXIST' && e.code !== 'EPERM' && e.code !== 'EBUSY') throw e; }
        }
        // Uma cópia com a fila antiga apaga a ficha que não conseguiu ler, e quem a perdeu esperaria para sempre. Volta com a mesma hora, ao mesmo lugar.
        if (!fs.existsSync(ficha)) try { por(); } catch { some(novo); }
        const d = le(dono), t = d ? `${d.quem} (processo ${d.pid})` : 'outra prova', n = f.findIndex((x) => x.arquivo === senha), texto = `Premiere em uso por ${t}. Esperando a vez${n > 0 ? `, ${n} na frente` : ''}`;
        if (texto !== dito) diz(dito = texto);
        if (Date.now() - eu.desde > prazo) throw new Error(`O Premiere não ficou livre em ${Math.round(prazo / 60000)} min: ${t}`);
        if (Date.now() - ultimo > sinal) { ultimo = Date.now(); try { fs.utimesSync(ficha, new Date(), new Date()); } catch { /* tenta na próxima */ } }
        await dormir(volta);
      }
    } finally { some(ficha); }
    env.PRIMEMOD_FILA = vez; try { fs.writeFileSync(vezDesde, JSON.stringify({ vez, pegou: Date.now() })); } catch { /* só faz falta para mostrar */ }
    const bate = setInterval(() => { try { if (le(dono)?.vez === vez) fs.utimesSync(dono, new Date(), new Date()); } catch { /* na próxima */ } }, sinal);
    bate.unref();
    let solto = false;
    const solta = () => { if (solto) return; solto = true; clearInterval(bate); process.removeListener('exit', solta); if (le(dono)?.vez === vez) some(dono); if (env.PRIMEMOD_FILA === vez) delete env.PRIMEMOD_FILA; };
    process.on('exit', solta);
    return solta;
  }
  return { entrar, estado, soltar: () => some(dono) };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const F = criar(), ha = (d) => `${d.quem}, processo ${d.pid}, ${quanto(d)}`;
  if (process.argv[2] === 'soltar') F.soltar();
  const { dono, espera } = F.estado();
  console.log(dono ? 'Usando: ' + ha(dono) : 'Livre');
  for (const e of espera) console.log('Espera: ' + ha(e));
}
