// Põe em bin/efeito o que o empacotar.mjs pede: o efeito montado ou, onde não há os SDKs da Adobe para montar, um de mentira.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { marcaDoEfeito } from '../catalogo.mjs';
export function porEfeito(bin) {
  const de = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'bin', 'efeito'), para = path.join(bin, 'efeito'), r = {};
  fs.mkdirSync(para, { recursive: true });
  for (const [pasta, nome] of [['texto', 'TextMotion'], ['puppet', 'PuppetPrime']]) {
    const [AEX, MARCA] = [nome + '.aex', nome + '.marca'].map((f) => path.join(para, f));
    if (fs.existsSync(path.join(de, nome + '.marca'))) for (const f of [AEX, MARCA]) fs.copyFileSync(path.join(de, path.basename(f)), f);
    else { fs.writeFileSync(AEX, 'efeito de mentira'); fs.writeFileSync(MARCA, marcaDoEfeito(pasta) + ' ' + createHash('sha256').update('efeito de mentira').digest('hex')); }
    Object.assign(r, { AEX, MARCA });  // os testes mexem no do Puppet, o último
  }
  return r;
}
