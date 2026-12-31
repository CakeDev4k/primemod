// Troca um mod com o Premiere aberto: node trocar.mjs <id>
// Testa fora do Premiere, monta só ele, desliga e religa. Só com um projeto "teste-parent…" ativo: se o mod novo derrubar
// o Premiere, nada seu se perde. Mudou nativo/ ou js/? Aí não tem jeito: feche e abra o Premiere.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ler as catalogo } from './catalogo.mjs';
const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const dormir = (ms) => new Promise((f) => setTimeout(f, ms));
const PORQUE = { testar: 'não foi testado nesta versão do Premiere', versao: 'não aceita esta versão do Premiere', arquivo: 'o arquivo não confere', seguro: 'está no modo seguro', windhawk: 'está ligado pelo Windhawk', recusado: 'o mod recusou carregar', erro: 'o Windows não carregou a DLL' };

const doMod = (bin, id) => ['.dll', '.ficha', '.padroes'].map((x) => path.join(bin, 'mods', id + x));

// reg: { ler() → { chave: { nome: valor } }, gravar(chave, nome, valor) }. montar() grava em bin e devolve '' ou o erro.
export async function trocar({ id, bin, reg, montar, prazo = 8000 }) {
  const motor = async () => ((await reg.ler())[id] || {}).Motor;
  const ate = async (certo) => { let m; for (const t = Date.now(); Date.now() - t < prazo;) { m = await motor(); if (certo(m)) return m; await dormir(60); } return m; };
  const chave = 'Config\\' + id;
  if (((await reg.ler())[chave] || {}).Ligado !== '1' || (await motor()) !== 'ligado') throw new Error('Este mod não está ligado agora. Ligue no painel e tente de novo');
  // Quem desliga espera o motor confirmar: religar cedo demais deixaria a DLL velha no lugar.
  const religa = async () => {
    await reg.gravar(chave, 'Ligado', '0');
    const d = await ate((m) => m === 'desligado');
    await reg.gravar(chave, 'Ligado', '1');
    if (d !== 'desligado') throw new Error('O motor não respondeu. O Premiere pode ter fechado ou estar ocupado');
    return ate((m) => m && m !== 'desligado');
  };
  const antes = doMod(bin, id).map((f) => [f, fs.existsSync(f) ? fs.readFileSync(f) : null]);
  const volta = () => { for (const [f, b] of antes) if (b) fs.writeFileSync(f, b); };
  const erro = await montar();
  if (erro) { volta(); throw new Error('Não montou, e o mod de antes continua ligado:\n' + erro); }
  const t = Date.now(), m = await religa();
  if (m === 'ligado') return Date.now() - t;
  volta();
  const v = await religa();
  throw new Error(`O mod novo não entrou: ${PORQUE[m] || m}. ${v === 'ligado' ? 'O de antes voltou a funcionar' : 'O de antes também não voltou: reabra o Premiere'}`);
}

// Quem grava é o agente, dentro do Premiere. Rodando por um app empacotado, o registro daqui é uma cópia que o Premiere não vê.
export function peloAgente(id, dados, prazo = 15000) {
  let n = Date.now();
  const pede = async (d) => {
    const f = `troca-${++n}`, p = path.join(dados, 'pedidos', f), r = path.join(dados, f + '.txt'), t = JSON.stringify({ id, ...d });
    for (let i = 0; i * 30 < prazo; i++) {
      if (i % 20 === 0) fs.writeFileSync(p, t); // repetir não muda nada, e um aviso do Windows pode se perder
      if (fs.existsSync(r)) { const v = JSON.parse(fs.readFileSync(r, 'utf8')); fs.rmSync(r, { force: true }); fs.rmSync(p, { force: true }); return v; }
      await dormir(30);
    }
    fs.rmSync(p, { force: true });
    throw new Error('O painel escondido dos mods não respondeu. Feche e abra o Premiere e tente de novo');
  };
  return { ler: async () => { const v = await pede({}); return { ['Config\\' + id]: { Ligado: v.ligado }, [id]: { Motor: v.motor } }; }, gravar: (_, __, v) => pede({ ligado: v }) };
}

async function principal(id) {
  const mod = catalogo().find((m) => m.id === id);
  if (!mod) throw new Error('Uso: node trocar.mjs <id>. Mods: ' + catalogo().map((m) => m.id).join(', '));
  const { abrir, noTeste } = await import('./testes/bancada/ponte.mjs'), P = abrir();
  try {
    await noTeste(P);
    const pwsh = (...a) => { const s = spawnSync(process.env.LOCALAPPDATA + '/Microsoft/WindowsApps/pwsh.exe', ['-NoProfile', '-File', ...a], { encoding: 'utf8', windowsHide: true }); return s.status === 0 ? '' : s.error ? s.error.message : s.stdout + s.stderr; };
    const t0 = Date.now(), ruim = pwsh(path.join(RAIZ, 'testar.ps1'), '-So', id);
    if (ruim) throw new Error('Falhou fora do Premiere, então não entrou nele:\n' + ruim);
    const ms = await trocar({ id, bin: path.join(RAIZ, 'bin'), reg: peloAgente(id, path.join(process.env.LOCALAPPDATA, 'ThresholdMods')), montar: () => pwsh(path.join(RAIZ, 'build.ps1'), '-So', id) });
    // Os scripts do Premiere ficam na memória dele; os do agente, na página escondida.
    const aqui = path.join(RAIZ, 'mods', id), esc = (t) => JSON.stringify(t).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
    for (const f of fs.readdirSync(aqui).filter((x) => x.endsWith('.jsx'))) await P.js(`$.evalFile(new File(${esc(path.join(aqui, f).replace(/\\/g, '/'))}));return 1;`);
    if (mod.agente) fs.writeFileSync(path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'pedidos', 'recarregar'), '');
    console.log(`${mod.nome} trocado em ${ms} ms (${((Date.now() - t0) / 1000).toFixed(0)} s com teste e montagem). Prove com: node testar-premiere.mjs --pular-fora`);
  } finally { P.fechar(); }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) principal(process.argv[2]).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
