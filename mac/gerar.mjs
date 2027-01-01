// A pasta do painel do Mac: só o que as duas páginas (painel.html e agente.html) abrem, com os scripts dos mods que funcionam sem as DLLs.
//   node mac/gerar.mjs <pasta nova>          quem chama é o montar-mac.ps1
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ler, marcaDoEfeito } from '../catalogo.mjs';

const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Os mods que têm um botão no Mac, e os scripts que o Premiere roda. Os .js que a página abre são achados nela.
export const MODS = {
  'premiere-alinhar': ['texto.jsx'],
  'premiere-aninhar': ['aninhar.jsx'],
  'premiere-colar-arquivos': ['colar.jsx'],
  'premiere-cor-automatica': ['cor.jsx'],
  'premiere-desfazer-nest': ['desfazer.jsx'],
  'premiere-duplicar-sequencia': ['duplicar-sequencia.jsx', 'duplicar-nest.jsx'],
  'premiere-expressoes': ['expressoes.jsx'],
  'premiere-jl-cut': ['cortes.jsx'],
  'premiere-null-ajuste': [],
  'premiere-puppet': ['puppet.jsx'],
  'premiere-raio-x': ['raiox.jsx'],
  'premiere-texto-animado': ['texto-animado.jsx'],
};
// Os outros mudam o Premiere por dentro, com a DLL. O teste confere que todo mod está num lado ou no outro.
export const SO_WINDOWS = ['premiere-arrastar-faixas', 'premiere-curvas', 'premiere-gestos-mouse', 'premiere-icones-faixas', 'premiere-inserir', 'premiere-memoria-leve', 'premiere-menus', 'premiere-miniatura', 'premiere-minimapa', 'premiere-pro-theme',
  'premiere-selos-parent', 'premiere-timeline-leve', 'premiere-timeline-suave', 'premiere-tocar-sempre'];
export const EFEITOS = { PuppetPrime: 'puppet', TextMotion: 'texto' };

// O que uma página de mac/ abre, a partir da raiz: ['js/base.js', 'mac/painel.js', ...].
export const abre = (html) => [...fs.readFileSync(path.join(RAIZ, 'mac', html), 'utf8').matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => path.posix.normalize('mac/' + m[1]));

export function catalogo() {
  return ler().filter((m) => MODS[m.id]).map(({ id, nome, versao, icone, premiere, opcoes, idiomas }) => ({ id, nome, versao, icone, premiere, opcoes, idiomas }));
}

export function gerar(saida) {
  if (fs.existsSync(saida)) throw new Error('Já existe: ' + saida);
  const leva = (f) => { const para = path.join(saida, f); fs.mkdirSync(path.dirname(para), { recursive: true }); fs.copyFileSync(path.join(RAIZ, f), para); };
  for (const f of new Set([...abre('painel.html'), ...abre('agente.html')])) if (f !== 'mac/catalogo.js') leva(f);
  for (const f of ['mac/painel.html', 'mac/agente.html', 'mac/mac.jsx', 'jsx/host.jsx', 'jsx/ferramentas.jsx', 'AVISOS.md', 'LICENCA']) leva(f);
  for (const [id, l] of Object.entries(MODS)) for (const f of l) leva('mods/' + id + '/' + f);
  fs.writeFileSync(path.join(saida, 'mac', 'catalogo.js'), 'window.CATALOGO = ' + JSON.stringify(catalogo()) + ';\n');
  // O mesmo manifesto do Windows, com as páginas daqui: a versão e as versões do Premiere ficam num lugar só.
  let m = fs.readFileSync(path.join(RAIZ, 'CSXS', 'manifest.xml'), 'utf8');
  for (const [era, vai] of [['./index.html', './mac/painel.html'], ['./agente.html', './mac/agente.html']]) {
    if (m.split(`<MainPath>${era}</MainPath>`).length !== 2) throw new Error('O manifest mudou: não achei ' + era);
    m = m.replace(`<MainPath>${era}</MainPath>`, `<MainPath>${vai}</MainPath>`);
  }
  // A janela de queda depende das DLLs, que o Mac não tem.
  for (const re of [/ *<Extension Id="com\.threshold\.modspremiere\.queda" Version="[^"]+" \/>\r?\n/, / *<!-- So abre quando[^>]*-->\r?\n *<Extension Id="com\.threshold\.modspremiere\.queda">[\s\S]*?<\/Extension>\r?\n/]) {
    if (!re.test(m)) throw new Error('O manifest mudou: não achei a janela de queda');
    m = m.replace(re, '');
  }
  fs.mkdirSync(path.join(saida, 'CSXS'), { recursive: true });
  fs.writeFileSync(path.join(saida, 'CSXS', 'manifest.xml'), m);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [oque, nome] = process.argv.slice(2);
  try { if (oque === '--marca') console.log(marcaDoEfeito(EFEITOS[nome])); else gerar(path.resolve(oque)); } catch (e) { console.error(e.message); process.exit(1); }
}
