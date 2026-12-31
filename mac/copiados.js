// O que foi copiado no Mac (arquivos no Finder, ou uma imagem), no formato que o mod Colar arquivos entende.
// O osascript vem com o macOS e só lê a área de transferência: não pede permissão de Acessibilidade nem de Automação.
'use strict';
(function (raiz) {
  // O endereço de arquivo do Finder pode ser só um número (file:///.file/id=...): filePathURL o troca pelo caminho.
  const LER = `ObjC.import('AppKit');
function run(a) {
  var p = $.NSPasteboard.generalPasteboard, l = p.pasteboardItems, r = [], i, u, t, d, png;
  for (i = 0; i < l.count; i++) {
    t = l.objectAtIndex(i).stringForType('public.file-url');
    if (t.isNil()) continue;
    u = $.NSURL.URLWithString(t);
    if (!u.isNil() && !u.filePathURL.isNil()) r.push(ObjC.unwrap(u.filePathURL.path));
  }
  if (r.length) return 'arquivos\\n' + r.join('\\n');
  d = p.dataForType('public.png');
  if (d.isNil()) d = p.dataForType('public.tiff');
  if (d.isNil()) return '';
  png = $.NSBitmapImageRep.imageRepWithData(d);
  if (png.isNil()) return '';
  png = png.representationUsingTypeProperties(4, $.NSDictionary.dictionary);
  return !png.isNil() && png.writeToFileAtomically(a[0], true) ? 'imagem\\n' + a[0] : '';
}`;
  // roda(programa, argumentos, volta(erro, texto)): o execFile do Node.
  function ler(roda, temp) {
    return new Promise((ok, ruim) => roda('/usr/bin/osascript', ['-l', 'JavaScript', '-e', LER, temp], { timeout: 15000 }, (e, t) => {
      if (e) return ruim(new Error('Não consegui ler o que foi copiado'));
      ok(String(t).replace(/\n$/, ''));
    }));
  }
  const api = { ler, LER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Copiados = api;
})(typeof window !== 'undefined' ? window : globalThis);
