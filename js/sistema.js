// Fala com o Windows: o registro do usuário e o carregador dos mods.
'use strict';
(function (raiz) {
  // No Mac não há registro, motor nem mods: o painel lê uma lista vazia.
  if (raiz.Mods.MAC) {
    raiz.Sistema = { ler: async () => ({}), lerWindhawk: async () => ({}), gravar: async () => false, carregar: async () => 0, acordar() {}, primeiraVez: async () => false,
      largarWindhawk: async () => 'erro', verQuedas: async () => [], quedas: () => [], esquecerQuedas: () => true, pid: () => '' };
    return;
  }
  const cp = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
  const M = raiz.Mods;
  const sis = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  const pasta = decodeURIComponent(window.__adobe_cep__.getSystemPath('extension').replace(/^file:\/\/\/?/, ''));
  const PS = path.join(sis, 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  let pid = '';

  function rodar(exe, args, prazo) {
    return new Promise((ok) => cp.execFile(exe, args, { windowsHide: true, timeout: prazo || 15000, maxBuffer: 8e6 },
      (e, out) => ok({ codigo: e ? (typeof e.code === 'number' ? e.code : -1) : 0, out: String(out || '') })));
  }
  const consultar = async (chave, base) => M.lerReg((await rodar(path.join(sis, 'reg.exe'), ['query', chave, '/s'])).out, base);
  const ler = () => consultar(M.RAIZ, 'Software\\ThresholdMods');
  const lerWindhawk = () => consultar(M.WINDHAWK, 'SOFTWARE\\Windhawk\\Engine\\Mods');

  // Um arquivo só, em vez de um processo por valor. Em fila: a última escolha é a que fica.
  let fila = Promise.resolve(), n = 0;
  function gravar(mudancas) {
    const f = path.join(os.tmpdir(), 'mods-' + process.pid + '-' + (++n) + '.reg');
    fila = fila.then(async () => {
      fs.writeFileSync(f, '\ufeff' + M.escreverReg(mudancas), 'utf16le');
      const r = await rodar(path.join(sis, 'reg.exe'), ['import', f]);
      try { fs.unlinkSync(f); } catch (e) { /* o Windows limpa a pasta temporária */ }
      return r.codigo === 0;
    });
    return fila;
  }

  // 0 pronto, 2 sem Premiere, 3 sem janela, 4 recusado, 5 não entrou, 6 motor incompleto.
  async function carregar() {
    const r = await rodar(path.join(pasta, 'bin', 'carregar.exe'), [], 100000);
    const m = /\d+/.exec(r.out);
    if (m) pid = m[0];
    return r.codigo;
  }

  // O agente escondido só entra em contato com o Premiere quando há mod ligado.
  function acordar() {
    try { const d = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'pedidos'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'acordar'), ''); } catch (e) { /* vale na próxima abertura */ }
  }

  // Quedas desde a última vez. Se o Premiere parou dentro de um mod, ele espera um "Religar".
  const dados = path.join(process.env.LOCALAPPDATA, 'ThresholdMods'), lista = path.join(dados, 'quedas.json');
  async function verQuedas() {
    const vivo = (p) => { try { process.kill(p, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
    const novas = await raiz.Quedas.ver({ fs, path, dados, rodar, wevtutil: path.join(sis, 'wevtutil.exe'), apps: ['Adobe Premiere Pro.exe', 'Adobe Premiere Pro (Beta).exe'], vivo });
    const m = {};
    for (const q of novas) if (M.CATALOGO.some((c) => c.id === q.culpado)) m[q.culpado] = { Estado: 'seguro', Motivo: 'queda' };
    if (Object.keys(m).length) await gravar(m);
    return novas;
  }
  const quedas = () => raiz.Quedas.guardadas(fs, lista);
  const esquecerQuedas = () => { try { fs.unlinkSync(lista); return true; } catch (e) { return e.code === 'ENOENT'; } };

  async function primeiraVez(reg) {
    if (!M.CATALOGO.length || M.CATALOGO.some((c) => reg['Config\\' + c.id])) return false;
    await gravar(M.doWindhawk(await lerWindhawk()));
    return true;
  }

  // 'ok', 'cancelado' (a pessoa negou a permissão) ou 'erro'.
  async function largarWindhawk() {
    const q = (s) => s.replace(/'/g, "''");
    const cmd = "try { $p = Start-Process -FilePath '" + q(PS) + "' -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \"" +
      q(path.join(pasta, 'aplicar.ps1')) + "\"'; exit $p.ExitCode } catch { exit 5 }";
    const r = await rodar(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(cmd, 'utf16le').toString('base64')], 180000);
    return r.codigo === 0 ? 'ok' : r.codigo === 5 ? 'cancelado' : 'erro';
  }

  raiz.Sistema = { ler, lerWindhawk, gravar, carregar, acordar, primeiraVez, largarWindhawk, verQuedas, quedas, esquecerQuedas, pid: () => pid };
})(window);
