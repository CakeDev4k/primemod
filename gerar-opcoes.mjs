// Lê o bloco de configurações de cada mod e grava <id>.padroes, o que o motor
// usa quando a pessoa ainda não mexeu numa opção.
import fs from 'node:fs';
import path from 'node:path';

export function padroes(fonte) {
  const bloco = /==WindhawkModSettings==\s*\/\*([\s\S]*?)\*\/\s*\/\/ ==\/WindhawkModSettings==/.exec(fonte.replace(/\r/g, ''));
  if (!bloco) return {};
  const r = {};
  let grupo = '', opcoes = false;
  for (const l of bloco[1].split('\n')) {
    const m = /^( *)- ([\w-]+):(.*)$/.exec(l);
    if (!m) {
      if (/^\s*\$options:/.test(l)) opcoes = true;
      else if (/^\s*\$/.test(l)) opcoes = false;
      continue;
    }
    const v = m[3].trim();
    if (!m[1]) { opcoes = false; grupo = v ? '' : m[2]; if (v) r[m[2]] = v.replace(/^"(.*)"$/, '$1'); }
    else if (grupo && !opcoes) r[grupo + '.' + m[2]] = v.replace(/^"(.*)"$/, '$1');
  }
  return r;
}

// As cores de cada paleta do Tema, para o painel mostrar e para começar um tema próprio de qualquer uma.
export function paletas(fonte) {
  const ini = fonte.indexOf('kPalettes[] = {');
  if (ini < 0) return [];
  const bloco = fonte.slice(ini, fonte.indexOf('\n};', ini));
  const nomes = ['base', 'panel', 'surface', 'raised', 'border', 'text', 'disabledText', 'accent', 'highlight', 'monitor'];
  return bloco.split(/\{L"/).slice(1).map((b) => {
    const cores = [...b.matchAll(/RGB\(0x(..), 0x(..), 0x(..)\)|CLR_INVALID/g)].map((m) => (m[1] ? '#' + m[1] + m[2] + m[3] : ''));
    const r = { id: b.slice(0, b.indexOf('"')) };
    nomes.forEach((n, i) => { r[n] = cores[i] || ''; });
    return r;
  });
}

if (process.argv[1] && path.basename(process.argv[1]) === 'gerar-opcoes.mjs') {
  const [saida, ...pares] = process.argv.slice(2);
  for (let i = 0; i < pares.length; i += 2) {
    const fonte = fs.readFileSync(pares[i + 1], 'utf8').replace(/\r/g, ''), p = padroes(fonte), cores = paletas(fonte);
    if (cores.length) fs.writeFileSync(path.join(saida, 'paletas.js'), 'window.PALETAS = ' + JSON.stringify(cores) + ';\n');
    fs.writeFileSync(path.join(saida, pares[i] + '.padroes'), Object.entries(p).map(([k, v]) => `${k}=${v}\n`).join(''));
    console.log(pares[i], Object.keys(p).length, 'opções');
  }
}
