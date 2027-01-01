// Fala com o Windows: o registro do usuário e o carregador dos mods.
'use strict';
(function (raiz) {
  // No Mac não há registro, motor nem mods: o painel lê uma lista vazia.
  if (raiz.Mods.MAC) {
    raiz.Sistema = { ler: async () => ({}), lerWindhawk: async () => ({}), gravar: async () => false, carregar: async () => 0, acordar() {}, primeiraVez: async () => false,
      largarWindhawk: async () => 'erro', conferir: async () => null, verQuedas: async () => [], quedas: () => [], esquecerQuedas: () => true, pid: () => '' };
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

  // ---- Cada mod confere se este Premiere tem o que ele usa (conferencia.js). Uma vez por versão do Premiere, e antes de eles entrarem.
  const C = raiz.Conferencia, feitas = path.join(process.env.LOCALAPPDATA, 'ThresholdMods', 'conferencia.json');
  let conferindo = null;
  // O que está guardado desta versão, ou nada se não deu para conferir: aí ninguém é barrado.
  function conferir() {
    return conferindo || (conferindo = (async () => {
      try {
        const h = JSON.parse(window.__adobe_cep__.getHostEnvironment()), versao = C.tres(h.appVersion), local = h.appUILocale || '', crypto = require('crypto');
        if (!versao || !M.CATALOGO.length) return null;
        const marca = C.marca(crypto, local, M.CATALOGO);
        let g = C.lerGuardado(fs, feitas)[versao];
        if (!g || g.marca !== marca) {
          const exe = decodeURIComponent(window.__adobe_cep__.getSystemPath('hostApplication').replace(/^file:\/\/\/?/, ''));
          const faltam = C.conferir({ fs, path, crypto }, exe, local, M.CATALOGO);
          fs.mkdirSync(path.dirname(feitas), { recursive: true }); // a primeira abertura num PC novo
          g = C.guardar(fs, feitas, versao, { id: (g && g.id) || raiz.Relato.novoId(crypto), marca, faltam });
        }
        const m = C.noRegistro(await ler(), M.CATALOGO, g.faltam, versao);
        if (Object.keys(m).length) await gravar(m);
        return { versao, local };
      } catch (e) { console.log('conferencia: ' + e.message); return null; }
    })());
  }
  // O resultado desta versão, para a página dele e para o site. reg: o registro, lido agora.
  async function teste(reg) {
    const aqui = await conferir(), g = aqui && C.lerGuardado(fs, feitas)[aqui.versao];
    if (!g || !g.faltam) return null;
    const crypto = require('crypto'), pacote = C.pacote(g, { mods: M.CATALOGO, reg, pid, premiere: aqui.versao, app: versaoApp(), local: aqui.local }), resumo = C.resumo(crypto, pacote);
    return {
      pacote, foi: g.enviado === resumo, novo: !g.enviado && !g.visto, deveIr: C.deveIr(g, resumo, Date.now()),
      dispensar: () => { C.guardar(fs, feitas, aqui.versao, { visto: true }); },
      mandar: async () => { const r = await R.mandar(require('https'), pacote, 0, C.ONDE); if (r === 'ok') C.guardar(fs, feitas, aqui.versao, { enviado: resumo, quando: Date.now() }); return r; },
    };
  }

  // 0 pronto, 2 sem Premiere, 3 sem janela, 4 recusado, 5 não entrou, 6 motor incompleto, 7 falta o script pôr.
  // Entra pelo script do próprio Premiere; o gancho do Windows fica de reserva, para um script que demora ou não consegue.
  async function carregar() {
    const chama = async (args) => { const r = await rodar(path.join(pasta, 'bin', 'carregar.exe'), args, 100000), m = /\d+/.exec(r.out); if (m) pid = m[0]; return r.codigo; };
    await conferir();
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

  // ---- Mod desligado à distância e atualização sozinha (avisos.js)
  const A = raiz.Avisos, arqAviso = path.join(dados, 'avisos.json'), doApp = path.join(dados, 'app'), arqNota = path.join(doApp, 'atualizado.json');
  const chave = () => fs.readFileSync(path.join(pasta, 'chave-publica.txt'), 'utf8');
  const avisos = {
    // Uma regra que mudou chega ao motor pelo Pulso: ele só vigia a pasta Config do registro.
    buscar: async () => {
      const a = await A.buscar({ conferir: raiz.Instalados.conferir, fs, https: require('https'), crypto: require('crypto'), arquivo: arqAviso, chave: chave() });
      if (!a) return false;
      const m = A.noRegistro(await ler(), a);
      return Object.keys(m).length > 0 && gravar(Object.assign(m, { Config: { Pulso: String(Date.now()) } }));
    },
    motivo: (id, versao, premiere, lingua) => A.motivo(A.guardado(raiz.Instalados.conferir, fs, require('crypto'), arqAviso, chave()), id, versao, premiere, lingua),
  };
  // O app que instalou tudo isto. Ele diz onde está; quem desenvolve não o tem, e nada acontece.
  const programa = () => { try { const f = fs.readFileSync(path.join(doApp, 'programa.txt'), 'utf8').trim(); return /[\\/]primemod\.exe$/i.test(f) && fs.existsSync(f) ? f : ''; } catch (e) { return ''; } };
  // Solto: ele precisa continuar depois que o Premiere fechar.
  const abrirPrograma = (args) => { const f = programa(); if (!f) return false; try { const p = cp.spawn(f, args, { detached: true, stdio: 'ignore', windowsHide: args.length > 0 }); p.on('error', () => {}); p.unref(); return true; } catch (e) { return false; } };
  const atualizacao = {
    nota: () => A.lerNota(fs, arqNota),
    viu: (muda) => { try { fs.writeFileSync(arqNota + '.novo', JSON.stringify(Object.assign({}, A.lerNota(fs, arqNota), muda))); fs.renameSync(arqNota + '.novo', arqNota); } catch (e) { /* aparece de novo */ } },
    abrir: () => abrirPrograma([]),
    // Uma vez por dia, mesmo com vários Premieres. O app procura, e se há algo novo espera o Premiere fechar para trocar.
    procurar: (reg) => {
      if ((reg.Config || {}).Atualizar === '0' || !programa()) return false;
      const f = path.join(doApp, 'procurou');
      try { if (Date.now() - fs.statSync(f).mtimeMs < 20 * 3600000) return false; } catch (e) { /* a primeira vez */ }
      try { fs.writeFileSync(f, ''); } catch (e) { return false; }
      return abrirPrograma(['--sem-janela', 'atualizar']);
    },
  };

  // Versão nova dos mods e o que mudou nelas. Só com o app instalado: sem ele não há o que atualizar.
  const arqLista = path.join(doApp, 'versoes.json'), arqAnuncio = path.join(doApp, 'anuncio.json');
  let versoes = null, versoesDe = -1;
  const novidades = {
    lista: () => { let q = 0; try { q = fs.statSync(arqLista).mtimeMs; } catch (e) { return null; } if (q !== versoesDe) { versoesDe = q; versoes = A.listaGuardada(raiz.Instalados.conferir, fs, require('crypto'), arqLista, chave()); } return versoes; },
    // Uma busca a cada seis horas, mesmo com vários Premieres abertos.
    buscar: async () => {
      if (!programa()) return null;
      const f = path.join(doApp, 'versoes-procurou');
      try { if (Date.now() - fs.statSync(f).mtimeMs < 6 * 3600000) return novidades.lista(); } catch (e) { /* a primeira vez */ }
      try { fs.writeFileSync(f, ''); } catch (e) { return null; }
      await A.buscarLista({ conferir: raiz.Instalados.conferir, fs, https: require('https'), crypto: require('crypto'), arquivo: arqLista, chave: chave() });
      return novidades.lista();
    },
    estado: () => { try { const e = JSON.parse(fs.readFileSync(arqAnuncio, 'utf8')); return { anunciado: String(e.anunciado || ''), dispensado: String(e.dispensado || ''), quando: Number(e.quando) || 0 }; } catch (e) { return { anunciado: '', dispensado: '', quando: 0 }; } },
    // Falso se não deu para anotar: aí não se avisa, ou o mesmo aviso voltaria sempre.
    anotar: (muda) => { try { fs.writeFileSync(arqAnuncio + '.novo', JSON.stringify(Object.assign(novidades.estado(), muda))); fs.renameSync(arqAnuncio + '.novo', arqAnuncio); return true; } catch (e) { return false; } },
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

  // Os temas que a pessoa criou. Num arquivo, e não no registro: o reg.exe estraga acento no nome.
  const arqTemas = path.join(dados, 'temas.json');
  const temas = {
    ler() { try { const t = JSON.parse(fs.readFileSync(arqTemas, 'utf8')); return Array.isArray(t.lista) ? { atual: Number(t.atual) || 0, lista: t.lista.filter((x) => x && typeof x.nome === 'string' && M.lerTema(x.tema)) } : null; } catch (e) { return null; } },
    gravar(t) { try { fs.mkdirSync(dados, { recursive: true }); fs.writeFileSync(arqTemas + '.novo', JSON.stringify(t)); fs.renameSync(arqTemas + '.novo', arqTemas); return true; } catch (e) { return false; } },
  };

  raiz.Sistema = { temas, temExtensao, site, ler, lerWindhawk, gravar, carregar, acordar, primeiraVez, largarWindhawk, conferir, teste, verQuedas, quedas, esquecerQuedas, relatos, avisos, atualizacao, novidades, pid: () => pid };
})(window);
