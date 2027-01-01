// Transforma o pacote assinado (empacotar.mjs) nos arquivos que vão para a página de versões: o painel e cada mod viram um .pacote só,
// porque lá não cabem pastas. Nada é assinado aqui, e nada precisa ser: a lista e os lacres já dizem o SHA-256 de tudo. Não publica.
//   node juntar.mjs <pasta vazia> <pacote> [pacote-mac]
// Quem abre: Extensões/primemod-app/src-tauri/src/origem.rs. Mudou o formato aqui, muda lá; o testar.ps1 de lá prova os dois juntos.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const arquivos = (p) => fs.readdirSync(p, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(p, path.join(f.parentPath, f.name)).replace(/\\/g, '/')).sort();
export function pacote(pasta) {
  const l = arquivos(pasta).map((n) => [n, fs.readFileSync(path.join(pasta, n))]);
  return zlib.gzipSync(Buffer.concat([Buffer.from('primemod-pacote 1\n' + l.map(([n, b]) => `${b.length} ${n}`).join('\n') + '\n\n'), ...l.map((x) => x[1])]), { level: 9 });
}
// O GitHub troca qualquer outra letra por um ponto, e o app não acharia mais o arquivo.
const NOME = /^[A-Za-z0-9._-]+$/;
export function juntar(saida, de, prefixo = '') {
  const feitos = [], por = (nome, b) => {
    if (!NOME.test(nome)) throw new Error('Nome que não serve na página de versões: ' + nome);
    const f = path.join(saida, prefixo + nome);
    if (fs.existsSync(f)) throw new Error('Dois arquivos com o mesmo nome: ' + nome);
    fs.writeFileSync(f, b); feitos.push(prefixo + nome);
  };
  const lista = JSON.parse(fs.readFileSync(path.join(de, 'lista.json'), 'utf8'));
  for (const n of ['lista.json', 'lista.assinatura']) por(n, fs.readFileSync(path.join(de, n)));
  por('painel.pacote', pacote(path.join(de, 'painel')));
  for (const m of lista.mods) { if (m.id === 'painel') throw new Error('Um mod não pode se chamar painel'); por(m.id + '.pacote', pacote(path.join(de, 'mods', m.id))); }
  // Sem ele, a atualização do próprio app diria que há versão nova e não a acharia.
  if (lista.app) por(lista.app.arquivo, fs.readFileSync(path.join(de, lista.app.arquivo)));
  return { lista, feitos };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [saida, win, mac] = process.argv.slice(2);
  try {
    if (!saida || !win) throw new Error('Uso: node juntar.mjs <pasta vazia> <pacote> [pacote-mac]');
    fs.mkdirSync(saida, { recursive: true });
    if (fs.readdirSync(saida).length) throw new Error('A pasta de saída precisa estar vazia');
    for (const [p, pre] of [[win, ''], ...(mac ? [[mac, 'mac-']] : [])]) { const { lista, feitos } = juntar(saida, p, pre); console.log(`${feitos.length} arquivos, painel ${lista.painel.versao}${lista.app ? ', app ' + lista.app.versao : ''}`); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
