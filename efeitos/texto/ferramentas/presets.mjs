// Do presets.js do mod saem o menu em C++ (presets.h, ao lado dele) e a tabela do teste do efeito:  node presets.mjs [saida.h do teste]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const mod = new URL('../../../mods/premiere-texto-animado/', import.meta.url), { lista } = createRequire(import.meta.url)(fileURLToPath(new URL('presets.js', mod)));
const fala = JSON.parse(fs.readFileSync(new URL('idiomas.json', mod), 'utf8')), s = JSON.stringify;
export const menu = '// Gerado por efeitos/texto/ferramentas/presets.mjs. Não mexa aqui: mude o presets.js.\n#pragma once\nstruct Preset { int pasta; const wchar_t* nomes[3]; };\nconstexpr Preset kPresets[] = {\n' + lista.map((p) => `    {${['entrada', 'saida', 'continuo', 'quique'].indexOf(p.tipo)}, {L${s(fala.en[p.nome])}, L${s(p.nome)}, L${s(fala.es[p.nome])}}},\n`).join('') + '};\n';
const inteiro = ['quiqueTipo', 'por', 'ordem', 'curva', 'saida', 'ancora', 'rastro'], poe = (k, x) => (k === 'cor' ? [2, 1, 0].map((c, i) => `a.cor[${c}]=float(${x[i]});`).join('') : `a.${k}=${typeof x === 'boolean' || inteiro.includes(k) ? x : `float(${x})`};`);
// O bounce não anima sozinho: na miniatura e no teste ele vai em cima do primeiro preset.
const tabela = (tipo, nome) => `struct ${tipo} { const char* nome; float dura; txt::Ajustes a; };\ninline std::vector<${tipo}> ${nome}() { std::vector<${tipo}> r; txt::Ajustes a;\n` + lista.map((p) => `a = {}; ${Object.entries(p.tipo === 'quique' ? { ...lista[0].a, ...p.a } : p.a).map(([k, x]) => poe(k, x)).join('')} r.push_back({${s(p.nome)}, float(${p.dura}), a});`).join('\n') + '\nreturn r; }\n';
// Os mesmos ajustes, para a miniatura do menu.
export const previas = '// Gerado por efeitos/texto/ferramentas/presets.mjs. Não mexa aqui: mude o presets.js.\n#pragma once\n' + tabela('Previa', 'previas');
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(new URL('presets.h', mod), menu);
  fs.writeFileSync(new URL('previas.h', mod), previas);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], '// Gerado por ferramentas/presets.mjs\n' + tabela('Preset', 'presets'));
}
