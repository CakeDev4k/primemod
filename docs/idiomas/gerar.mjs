// O README.md da raiz, em inglês, e os dos outros idiomas. A fonte é README.pt.md, escrito à mão: a lista, a ordem e os GIFs vêm dele; o que cada mod faz e como usar vem dos textos do painel
// (js/explica.js, js/textos e mods/<id>/idiomas.json). Aqui só mora o que o painel não diz: textos.mjs.
//   node docs/idiomas/gerar.mjs      refaz o README.md da raiz e README.<idioma>.md nesta pasta
// Mudou o README.pt.md ou um texto do painel? Rode de novo: testes/readme.test.mjs cobra.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { GIFS } from '../gifs/gerar.mjs';
import { TEXTOS } from './textos.mjs';
const AQUI = path.dirname(fileURLToPath(import.meta.url)), RAIZ = path.join(AQUI, '..', '..'), req = createRequire(import.meta.url);
const E = req('../../js/explica.js'), { LINGUAS } = req('../../js/idioma.js');
const BAIXAR = 'https://www.threshold-editor.com/api/primemod/download?os=';

function dicionario(l) {
  const d = { ...req(`../../js/textos/${l}.js`)[l] };
  for (const m of fs.readdirSync(path.join(RAIZ, 'mods'))) { const f = path.join(RAIZ, 'mods', m, 'idiomas.json'); if (fs.existsSync(f)) Object.assign(d, JSON.parse(fs.readFileSync(f, 'utf8'))[l]); }
  return d;
}
// Os grupos (###) e os mods (####) do README.pt.md, na ordem dele.
function grupos() {
  const md = fs.readFileSync(path.join(AQUI, 'README.pt.md'), 'utf8').replace(/\r/g, '');
  return md.split(/^### /m).slice(1).map((g) => g.split(/^## /m)[0].split(/^#### /m).slice(1).map((m) => ({ nome: m.split('\n')[0].trim(), gif: (/\/gifs\/([\w-]+)\.gif/.exec(m) || [])[1] })).filter((m) => m.gif)).filter((g) => g.length);
}
// O inglês é o que o GitHub mostra, então mora na raiz. arquivo: a partir da raiz.
export const arquivo = (l) => (l === 'en' ? 'README.md' : `docs/idiomas/README.${l}.md`);
// A escolha de idioma, a mesma em todos, com o inglês na frente. raiz: de onde se parte até a raiz.
const ESCOLHA = [...LINGUAS].sort(([a], [b]) => (b === 'en') - (a === 'en'));
export const escolha = (l, raiz) => '<p align="center">' + ESCOLHA.map(([k, nome]) => (k === l ? `<b>${nome}</b>` : `<a href="${raiz + arquivo(k)}">${nome}</a>`)).join(' · ') + '</p>';
const aspas = (s) => s.replace(/\*\*/g, '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function montar(l) {
  const T = TEXTOS[l], dic = dicionario(l), gs = grupos();
  const raiz = l === 'en' ? '' : '../../', docs = l === 'en' ? 'docs/' : '../';
  const t = (s) => { const r = dic[s] || (T.nomes || {})[s]; if (!r) throw new Error(`${l}: falta traduzir "${s}"`); return r; };
  const ponto = (s) => (/[.!?。！？]$/.test(s) ? s : s + (l === 'ja' || l === 'zh' ? '。' : '.'));
  if (gs.length !== T.grupos.length) throw new Error('O README.pt.md mudou de grupos: acerte textos.mjs');
  const mod = ({ nome, gif }) => {
    const [o, id] = GIFS[gif], c = E[o][id], extra = T.curtos[gif], passos = c.passos || [];
    const faz = c.com ? ponto(t(c.com)) : extra; if (!faz) throw new Error(`${l}: falta dizer o que faz "${nome}" (curtos.${gif})`);
    return `#### ${t(nome)}\n\n${faz}\n\n${passos.length ? passos.map((p, i) => `${i + 1}. ${ponto(t(p))}`).join('\n') + '\n\n' : ''}<p align="center"><img src="${docs}gifs/${gif}.gif" width="100%" alt="${aspas(t(nome) + ': ' + faz)}"></p>`;
  };
  const links = `<a href="${BAIXAR}windows"><b>⬇ ${T.baixar} · Windows (.exe)</b></a>
&nbsp;&nbsp;|&nbsp;&nbsp;
<a href="${BAIXAR}mac"><b>⬇ ${T.baixar} · Mac (.dmg)</b></a>`;
  const botoes = ['Windows', 'Mac'].map((s) => `<a href="${BAIXAR}${s.toLowerCase()}"><img src="docs/download-${s.toLowerCase()}.svg" height="52" alt="${T.baixar} for ${s}"></a>`).join('\n');
  return `<!-- Gerado por docs/idiomas/gerar.mjs: não edite aqui. -->
${escolha(l, raiz)}

<p align="center"><img src="${docs}icone.png" width="140" alt="PrimeMod"></p>

<h1 align="center">PrimeMod</h1>

<p align="center"><b>${T.frase}</b><br>
${T.frase2}</p>

<p align="center">
${l === 'en' ? botoes : links}
</p>

<p align="center"><sub>${T.mac}</sub></p>

> [!WARNING]
${T.aviso.map((x) => '> ' + x).join('\n')}

## ${T.instalar[0]}

${T.instalar.slice(1).map((x, i) => `${i + 1}. ${x}`).join('\n')}

<p align="center"><img src="${docs}painel.png" width="100%" alt="PrimeMod"></p>
${T.app ? `\n## ${T.app[0]}\n\n<p align="center"><img src="${docs}app.png" width="80%" alt="${T.app[1]}"></p>\n\n${T.app[2]}\n` : ''}
## ${T.mods[0]}

${T.mods[1]}

${gs.map((g, i) => `### ${T.grupos[i][0]}\n\n${T.grupos[i][1]}\n\n${g.map(mod).join('\n\n')}`).join('\n\n')}

## ${T.saber[0]}

${T.saber.slice(1).map((x) => '- ' + x).join('\n')}

## ${T.outros[0]}

**[MultiCam Switch](https://github.com/GPiason/MultiCam-Switch)**, [GPiason (@GuiPiason)](https://x.com/GuiPiason). ${T.outros[1]}

## ${T.parte[0]}

${T.parte[1]} [CONTRIBUTING.md](${raiz}CONTRIBUTING.md) · [Issues](https://github.com/CakeDev4k/primemod/issues)
${T.dev ? `\n## ${T.dev[0]}\n\n${T.dev.slice(1).map((x) => '- ' + x).join('\n')}\n` : ''}
## ${T.licenca[0]}

${T.licenca[1]} [LICENCA](${raiz}LICENCA) · [AVISOS.md](${raiz}AVISOS.md)
${T.inspirado ? `\n### ${T.inspirado[0]}\n\n${T.inspirado.slice(1).map((x) => '- ' + x).join('\n')}\n` : ''}`;
}
export const IDIOMAS = LINGUAS.map(([l]) => l).filter((l) => l !== 'pt');

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const l of IDIOMAS) { fs.writeFileSync(path.join(RAIZ, arquivo(l)), montar(l)); console.log(arquivo(l)); }
}
