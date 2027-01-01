// Cada mod confere se este Premiere tem as partes de que ele precisa: os textos dos menus, o desenho dos botões da timeline, a janela dos
// painéis e as funções de script. É como uma versão nova, que ninguém testou, avisa o que mudou. Só lê arquivos do Premiere, nunca o projeto,
// e só na primeira abertura de cada versão: uns 40 ms, antes de os mods entrarem.
// Do que cada mod precisa sai do código dele, em catalogo.mjs. O resultado só vai para o site se a pessoa mandar.
'use strict';
(function (raiz) {
  const ONDE = '/api/v1/mod-check', UM_DIA = 86400000;
  // Arrastar, Gestos, Suave, Ícones e Selos reconhecem os botões das faixas pela imagem: os mesmos arquivos do 14.9 ao 27.0.
  const BOTOES = { SP_SyncLock_Sm_N_D: '720f85', SP_SyncLock_Sm_S_D: '76ff77', SP_SyncLockOff_Sm_N_D: 'ed1c3b', SP_SyncLockOff_Sm_S_D: 'c812a2', SP_Visibility_Sm_N_D: '786e7b', SP_Visibility_Sm_S_D: '52e64e',
    SP_VisibilityOff_Sm_N_D: '6f4bd9', SP_VisibilityOff_Sm_S_D: '377271', SP_Solo_Xs_N_D: '577a4a', SP_AudioMute_Xs_N_D: 'be269d' };
  // Em que DLL cada função mora. No Premiere de um arquivo só, todas estão no programa.
  const SCRIPT = {
    'ScriptLayerPPro.dll': ['setInterpolationTypeAtKey', 'setValueAtKey', 'getValueAtKey', 'setTimeVarying', 'getSelection', 'setSelected', 'getLinkedItems', 'createNewSequenceFromClips', 'deleteSequence', 'openSequence', 'getSettings', 'setSettings', 'isAdjustmentLayer', 'overwriteClip', 'isSpeedReversed', 'setPlayerPosition'],
    'ScriptLayerPProQE.dll': ['undoStackIndex', 'getActiveSequence', 'getVideoTrackAt', 'isPlaying', 'addTracks', 'scaleToFrameSize'],
  };
  const JANELA = 'DroverLord - TabPanel Window', PROGRAMA = 'Adobe Premiere Pro.exe';
  // "25.2" e "25.2.0" são a mesma versão, e o motor escreve com três partes.
  const tres = (v) => { const p = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(String(v || '')); return p ? [p[1], p[2] || 0, p[3] || 0].map(Number).join('.') : ''; };

  // Onde um nome pode estar num programa: primeiro as constantes, depois o resto que não é código. O programa tem 780 MB, e tudo o que se
  // procura está nos primeiros 6 MB das constantes; o código, 600 MB, nunca é lido.
  function partes(fs, f) {
    const c = Buffer.alloc(4096), n = fs.readSync(f, c, 0, 4096, 0), tudo = [[0, fs.fstatSync(f).size]];
    if (n < 4096 || c.toString('latin1', 0, 2) !== 'MZ') return tudo;
    const pe = c.readUInt32LE(60);
    if (pe > 3000 || c.toString('latin1', pe, pe + 2) !== 'PE') return tudo;
    const r = [], o = pe + 24 + c.readUInt16LE(pe + 20);
    for (let i = 0; i < c.readUInt16LE(pe + 6) && o + i * 40 + 40 <= 4096; i++) {
      const s = o + i * 40, p = [c.readUInt32LE(s + 20), c.readUInt32LE(s + 16)];
      if (c.readUInt32LE(s + 36) & 0x20000000) continue; // código
      if (c.toString('latin1', s, s + 7) === '.rdata\0') r.unshift(p); else r.push(p);
    }
    return r.length ? r : tudo;
  }
  // Aos pedaços, e cada nome para de ser procurado quando aparece.
  function nomesQueFaltam(fs, arquivo, nomes) {
    const f = fs.openSync(arquivo, 'r'), b = Buffer.alloc(4 << 20);
    let falta = nomes.map((n) => [n, n === JANELA ? Buffer.from(n + '\0', 'utf16le') : Buffer.from(n + '\0', 'latin1')]);
    try {
      for (const [ini, tam] of partes(fs, f)) for (let em = ini; falta.length && em < ini + tam;) {
        const n = fs.readSync(f, b, 0, Math.min(b.length, ini + tam - em), em), p = b.slice(0, n);
        falta = falta.filter((x) => p.indexOf(x[1]) < 0);
        if (n <= 64) break;
        em += n - 64; // um nome pode estar na emenda de dois pedaços
      }
    } finally { fs.closeSync(f); }
    return falta.map((x) => x[0]);
  }

  // menu:/Menu/5500/Nest  o texto existe e não é vazio. Terminado em "/", basta haver algum que comece assim.
  // nome:/Libraries/UIF/Timelines=Timelines|Linhas de tempo  e é um destes.
  function temTexto(b, p) {
    if (/\/$/.test(p)) return b.indexOf(p.slice(5)) >= 0;
    const i = p.indexOf('='), k = p.slice(5, i < 0 ? undefined : i) + '=', x = b.indexOf(k);
    if (x < 0) return false;
    const v = /^[^"\r\n]*/.exec(b.toString('utf8', x + k.length, x + k.length + 200))[0].replace('&', '');
    return i < 0 ? v !== '' : p.slice(i + 1).split('|').indexOf(v) >= 0;
  }
  // O idioma do Premiere. Sem o dicionário dele, vale qualquer um: os mods leem todos.
  function textosQueFaltam(fs, path, pasta, local, quais) {
    const d = path.join(pasta, 'Dictionaries'), arq = (i) => path.join(d, i, 'zdictionary_PPRO_' + i + '.dat');
    let is = [];
    try { is = fs.readdirSync(d).filter((i) => fs.existsSync(arq(i))); } catch (e) { /* sem a pasta, faltam todos: os mods também não a acham */ }
    if (is.indexOf(local) >= 0) is = [local];
    let falta = quais;
    for (const i of is) { if (!falta.length) break; const b = fs.readFileSync(arq(i)); falta = falta.filter((p) => !temTexto(b, p)); }
    return falta;
  }

  // { id: ['menu:/Menu/5500/Nest', 'botao:SP_Solo_Xs_N_D', 'script:setSelected', 'janela:paineis'] }, só de quem tem algo faltando.
  function conferir(ferramentas, exe, local, mods) {
    const { fs, path, crypto } = ferramentas, pasta = path.dirname(exe), falta = new Set(), quer = new Set([].concat(...mods.map((m) => m.precisa || [])));
    if (!fs.existsSync(exe)) throw new Error('hostApplication: ' + exe);
    textosQueFaltam(fs, path, pasta, local, Array.from(quer).filter((p) => /^(menu|nome):/.test(p))).forEach((p) => falta.add(p));
    const botoes = quer.has('botoes') ? Object.keys(BOTOES).filter((n) => { try { return crypto.createHash('md5').update(fs.readFileSync(path.join(pasta, 'PNG', n + '.png'))).digest('hex').slice(0, 6) !== BOTOES[n]; } catch (e) { return true; } }) : [];
    const casa = (dll) => (fs.existsSync(path.join(pasta, dll)) ? dll : PROGRAMA), onde = {};
    const por = (dll, n) => { const c = casa(dll); (onde[c] = onde[c] || []).push(n); };
    if (quer.has('janela:paineis')) por('dvaworkspace.dll', JANELA);
    for (const dll of Object.keys(SCRIPT)) for (const n of SCRIPT[dll]) if (quer.has('script:' + n)) por(dll, n);
    for (const c of Object.keys(onde)) nomesQueFaltam(fs, c === PROGRAMA ? exe : path.join(pasta, c), onde[c]).forEach((n) => falta.add(n === JANELA ? 'janela:paineis' : 'script:' + n));
    const r = {};
    for (const m of mods) {
      const l = [].concat(...(m.precisa || []).map((p) => (p === 'botoes' ? botoes.map((n) => 'botao:' + n) : falta.has(p) ? [p.split('=')[0]] : [])));
      if (l.length) r[m.id] = l;
    }
    return r;
  }

  // ---- O que fica guardado: conferencia.json, uma entrada por versão do Premiere.
  // Mod novo, mod atualizado ou outro idioma: confere de novo. O número daquela versão continua o mesmo, para o site não contar duas vezes.
  const marca = (crypto, local, mods) => crypto.createHash('md5').update(JSON.stringify([2, local, mods.map((m) => [m.id, m.versao, m.precisa || []])])).digest('hex');
  function lerGuardado(fs, f) { try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
  function guardar(fs, f, versao, muda) {
    const v = lerGuardado(fs, f), nova = Object.assign({}, v[versao], muda);
    delete v[versao]; v[versao] = nova; // a mais recente no fim
    const ks = Object.keys(v); for (const k of ks.slice(0, Math.max(0, ks.length - 12))) delete v[k];
    try { fs.writeFileSync(f + '.novo', JSON.stringify(v)); fs.renameSync(f + '.novo', f); } catch (e) { /* confere de novo na próxima */ }
    return nova;
  }
  // O que o motor lê antes de pôr cada mod: as versões em que falta algo, em <id>\Falta. Só o que muda.
  function noRegistro(reg, mods, faltam, versao) {
    const r = {};
    for (const m of mods) {
      const antes = String((reg[m.id] || {}).Falta || ''), l = antes.split(';').filter((v) => v && v !== versao), agora = (faltam[m.id] ? l.concat(versao) : l).slice(-12).join(';');
      if (agora !== antes) r[m.id] = { Falta: agora };
    }
    return r;
  }

  // ---- O que vai para o site. O mesmo exemplo está em Threshold Site/tests/reports/check.test.ts: mudou aqui, muda lá.
  const DO_MOTOR = { ligado: 'ok', recusado: 'refused', erro: 'error', arquivo: 'error', seguro: 'safe', testar: 'untested', versao: 'untested' };
  function estado(id, reg, pid, faltam) {
    if (faltam[id]) return 'missing';
    const s = reg[id] || {}, ligado = (reg['Config\\' + id] || {}).Ligado === '1';
    return (ligado && pid && String(s.Pid) === String(pid) && DO_MOTOR[s.Motor]) || 'ready';
  }
  // Mod de outra pessoa fica de fora: o nome dele pode dizer algo de quem o instalou.
  function pacote(guardado, { mods, reg, pid, premiere, app, local }) {
    return { id: guardado.id, premiere, appVersion: app || '', lang: /^[a-z]{2}_[A-Z]{2}$/.test(local) ? local : '',
      results: mods.filter((m) => !m.comunidade).map((m) => ({ mod: m.id, version: m.versao || '', state: estado(m.id, reg, pid, guardado.faltam), missing: (guardado.faltam[m.id] || []).slice(0, 12) })) };
  }
  const resumo = (crypto, p) => crypto.createHash('md5').update(JSON.stringify([p.appVersion, p.lang, p.results])).digest('hex');
  // Sozinho, no máximo uma vez por dia em cada versão, e só se algo mudou.
  const deveIr = (guardado, r, agora) => guardado.enviado !== r && !(agora - (guardado.quando || 0) < UM_DIA);

  const api = { ONDE, BOTOES, SCRIPT, JANELA, tres, nomesQueFaltam, textosQueFaltam, conferir, marca, lerGuardado, guardar, noRegistro, estado, pacote, resumo, deveIr };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Conferencia = api;
})(typeof window !== 'undefined' ? window : globalThis);
