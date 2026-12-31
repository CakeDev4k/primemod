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

  // 0 pronto, 2 sem Premiere, 3 sem janela, 4 recusado, 5 não entrou, 6 motor incompleto, 7 falta o script pôr.
  // Entra pelo script do próprio Premiere; o gancho do Windows fica de reserva, para um script que demora ou não consegue.
  async function carregar() {
    const chama = async (args) => { const r = await rodar(path.join(pasta, 'bin', 'carregar.exe'), args, 100000), m = /\d+/.exec(r.out); if (m) pid = m[0]; return r.codigo; };
    const r = await chama(['--copia']);
    if (r !== 7) return r;
    let t = null;
    try { await Promise.race([raiz.Base.host('motorEntra', { dll: path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'exec', 'motor-' + pid + '.dll') }), new Promise((_, ruim) => { t = setTimeout(() => ruim(new Error('o script demorou')), 8000); })]); }
    catch (e) {
      console.log('motor: ' + e.message);
      // O script também falha quando o Premiere está fechando, e o painel morre junto. Chamar o carregador nesse instante o deixava criado
      // e nunca iniciado, parado na memória até a pessoa sair da conta (2 vezes em umas 26 aberturas fechadas na hora).
      await new Promise((f) => setTimeout(f, 1500));
    }
    clearTimeout(t);
    return chama([]);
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
    const m = raiz.Quedas.depois(novas, novas.length ? await ler() : {}, M.CATALOGO.map((c) => c.id));
    if (Object.keys(m).length) await gravar(m);
    try { for (const f of raiz.Quedas.sobras(fs.readdirSync(dados), vivo)) fs.unlink(path.join(dados, f), () => {}); } catch (e) { /* na próxima abertura */ }
    return novas;
  }
  const quedas = () => raiz.Quedas.guardadas(fs, lista);
  const esquecerQuedas = () => { try { fs.unlinkSync(lista); return true; } catch (e) { return e.code === 'ENOENT'; } };

  // ---- Relatório de problema (relato.js)
  const vistos = path.join(dados, 'relatos.json'), R = raiz.Relato;
  let noPc = null;
  // Só o que ajuda a achar um defeito. Nome do PC, da pessoa e de pastas nem são lidos.
  async function pc() {
    if (noPc) return noPc;
    const r = await rodar(path.join(sis, 'reg.exe'), ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}', '/s'], 8000), placas = [];
    for (const k of r.out.split(/^HKEY_/m)) {
      const v = (n) => (new RegExp('^\\s+' + n + '\\s+REG_SZ\\s+(.+)$', 'm').exec(k) || ['', ''])[1].trim();
      if (v('DriverDesc')) placas.push((v('DriverDesc') + ' ' + v('DriverVersion')).trim());
    }
    const c = os.cpus();
    return (noPc = { os: 'Windows ' + os.release(), cpu: (c[0] ? c[0].model.trim() : '') + ' x' + c.length, ram: Math.round(os.totalmem() / 1073741824) + ' GB', gpu: Array.from(new Set(placas)).join('; '),
      screen: screen.width + 'x' + screen.height + ' @' + devicePixelRatio });
  }
  let app = null;
  const versaoApp = () => { if (app === null) { app = ''; try { app = (/ExtensionBundleVersion="([^"]+)"/.exec(fs.readFileSync(path.join(pasta, 'CSXS', 'manifest.xml'), 'utf8')) || [])[1] || ''; } catch (e) { /* vai sem */ } } return app; };
  const relatos = {
    pc, versaoApp, vistos: () => R.lerVistos(fs, vistos), marcar: (chave, como) => R.marcar(fs, vistos, chave, como),
    novoId: () => R.novoId(require('crypto')), mandar: (r) => R.mandar(require('https'), r),
  };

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

  // Extensão de outra pessoa (parceiros.js): se está instalada nesta conta, e as páginas dela, no navegador.
  const temExtensao = (id) => fs.existsSync(path.join(process.env.APPDATA || '', 'Adobe', 'CEP', 'extensions', id, 'CSXS', 'manifest.xml'));
  const site = (url) => { window.cep.util.openURLInDefaultBrowser(url); };

  raiz.Sistema = { temExtensao, site, ler, lerWindhawk, gravar, carregar, acordar, primeiraVez, largarWindhawk, verQuedas, quedas, esquecerQuedas, relatos, pid: () => pid };
})(window);
