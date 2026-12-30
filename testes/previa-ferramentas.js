// A tela das Ferramentas no navegador, com respostas prontas. ?caso=sem-gravador
(function () {
  const caso = new URLSearchParams(location.search).get('caso'), ouve = {};
  let fora = false, guardado = '{}';
  const R = { ancLer: () => ({ W: 1920, H: 1080, ex: 1, ey: 1, r: 0, anc: [0.5, 0.5], gira: false }), ancPor: () => ({ volta: {} }), projeto: () => ({ caminho: 'C:\\p\\a.prproj' }), nullPor: () => ({ id: 'n', v: 3 }), desligar: (d) => { fora = d.fora; return { n: 1 }; },
    camadas: () => ({ seq: 's', projeto: 'p', l: [{ id: 'x', nome: 'Ajuste', v: 1, ini: '0', inp: '0', n: 1, fora, sel: false }] }),
    parSelecao: () => ({ seq: 's', clipes: [{ id: 'a', nome: 'a' }] }), parMarcados: () => ({ filhos: [], pais: [] }), parClipe: () => ({ clipe: { nome: 'a', tam: 'seq', W: 1920, H: 1080 } }) };
  const estado = caso === 'sem-gravador' ? { pronto: false, falta: 'Falta o gravador do Parenting. Feche o Premiere e abra instalar-gravador.cmd, na pasta da extensão', linhas: [] } : { pronto: true, seq: 's', linhas: [] };
  window.__adobe_cep__ = { getSystemPath: () => 'file:///C:/x', getHostEnvironment: () => '{"appId":"PPRO"}', addEventListener: (t, f) => (ouve[t] = ouve[t] || []).push(f),
    dispatchEvent: (e) => { const d = JSON.parse(decodeURIComponent(e.data)); setTimeout(() => (ouve['com.threshold.mods.parenting.conta'] || []).forEach((f) => f({ data: encodeURIComponent(JSON.stringify({ id: d.id, r: d.cmd === 'estado' ? estado : {} })) })), 5); },
    evalScript: (s, f) => { const m = /\.(\w+)\((.*)\)$/s.exec(s); setTimeout(() => f(m && R[m[1]] ? JSON.stringify({ ok: true, ...R[m[1]](m[2] ? JSON.parse(m[2]) : {}) }) : '1'), 5); } };
  window.process = { platform: 'win32' };
  window.require = (n) => ({ fs: { readFileSync: () => guardado, writeFileSync: (_, t) => { guardado = t; }, mkdirSync() {}, renameSync() {}, existsSync: () => true }, path: { join: (...a) => a.join('/'), dirname: (p) => p }, os: { homedir: () => 'C:/x' } })[n];
})();
