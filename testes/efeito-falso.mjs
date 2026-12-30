// Põe em bin/efeito o que o empacotar.mjs pede: o efeito montado ou, onde não há os SDKs da Adobe para montar, um de mentira.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { marcaDoEfeito } from '../catalogo.mjs';
export function porEfeito(bin) {
  const de = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'bin', 'efeito'), para = path.join(bin, 'efeito'), [AEX, MARCA] = ['PuppetPrime.aex', 'PuppetPrime.marca'].map((f) => path.join(para, f));
  fs.mkdirSync(para, { recursive: true });
  if (fs.existsSync(path.join(de, 'PuppetPrime.marca'))) for (const f of [AEX, MARCA]) fs.copyFileSync(path.join(de, path.basename(f)), f);
  else { fs.writeFileSync(AEX, 'efeito de mentira'); fs.writeFileSync(MARCA, marcaDoEfeito('puppet') + ' ' + createHash('sha256').update('efeito de mentira').digest('hex')); }
  return { AEX, MARCA };
}
