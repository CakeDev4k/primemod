// O que o painel sabe dos mods, sem nada de tela (testado em testes/).
'use strict';
(function (raiz) {
  // Gerado de mods/<id>/mod.json por catalogo.mjs; carregado antes deste arquivo.
  // Os mods são DLLs do Windows: no Mac só o Parenting, que é script e plugin, funciona.
  const MAC = typeof process !== 'undefined' && process.platform === 'darwin';
  const CATALOGO = (!MAC && raiz.CATALOGO) || [];
  const PAINEIS = [
    // Só no Mac: no Windows quem liga e solta é a linha Parent das Curvas (pedido do dono, 30/12/2026).
    ...(MAC ? [{ id: 'com.threshold.modspremiere.vinculos', nome: 'Parenting', resumo: 'Um clipe segue o movimento de outro', icone: 'elo', grupo: 'edicao' }] : []),
  ];
  const RAIZ = 'HKCU\\Software\\ThresholdMods';
  const WINDHAWK = 'HKLM\\SOFTWARE\\Windhawk\\Engine\\Mods';

  // Saída do `reg query /s` -> { subchave: { nome: valor } }, sem o caminho da raiz.
  function lerReg(texto, base) {
    const r = {};
    let atual = null;
    for (const l of String(texto).split(/\r?\n/)) {
      if (/^HKEY_/.test(l)) {
        const i = l.toLowerCase().indexOf(base.toLowerCase());
        atual = i < 0 ? null : (r[l.slice(i + base.length).replace(/^\\/, '')] = {});
        continue;
      }
      const m = atual && /^ {4}(.+?) {4}REG_(\w+)(?: {4}(.*))?$/.exec(l);
      if (m) atual[m[1]] = m[2] === 'DWORD' ? parseInt(m[3], 16) : m[3] || '';
    }
    return r;
  }

  // Conteúdo de um .reg com tudo de uma vez: { 'Config\\x': { nome: valor } }.
  function escreverReg(mudancas) {
    const e = (s) => String(s).replace(/[\r\n\0]/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    let s = 'Windows Registry Editor Version 5.00\r\n';
    for (const [k, vs] of Object.entries(mudancas)) {
      s += '\r\n[HKEY_CURRENT_USER\\Software\\ThresholdMods\\' + k + ']\r\n';
      for (const [n, v] of Object.entries(vs)) s += '"' + e(n) + '"="' + e(v) + '"\r\n';
    }
    return s;
  }

  function testado(p) {
    if (!p.de && !p.ate) return '';
    if (p.de === p.ate) return '. Testado no ' + p.de;
    return '. Testado ' + [p.de && 'do ' + p.de, p.ate && 'até o ' + p.ate].filter(Boolean).join(' ');
  }

  // reg: HKCU\Software\ThresholdMods. aberto: pid do Premiere deste painel, ou ''.
  function montar(reg, versao, aberto) {
    const aqui = (reg.Motor || {}).Premiere || versao;
    return CATALOGO.map((c) => {
      const cfg = reg['Config\\' + c.id] || {}, op = reg['Config\\' + c.id + '\\Opcoes'] || {}, st = reg[c.id] || {};
      const m = { id: c.id, nome: c.nome, resumo: c.resumo, icone: c.icone, grupo: c.grupo, ligado: cfg.Ligado === '1', valores: {}, aviso: '', acao: '', nota: '' };
      for (const o of c.opcoes) {
        if (!o.chave) continue;
        m.valores[o.chave] = op[o.chave] !== undefined ? op[o.chave] : o.padrao;
      }
      if (!m.ligado) return m;
      const e = aberto && String(st.Pid) === String(aberto) ? st.Motor : '';
      if (e === 'windhawk') { m.aviso = 'Ainda ligado pelo Windhawk'; m.acao = 'windhawk'; }
      else if (e === 'seguro') { m.aviso = st.Motivo === 'queda' ? 'Desligado por segurança: o Premiere caiu dentro dele' : 'Desligado por segurança: o Premiere fechou logo depois de carregá-lo'; m.acao = 'religar'; }
      else if (e === 'barrado') { m.aviso = 'Desligado pelo criador: esta versão tem um problema'; m.acao = 'barrado'; m.mesmo = c.versao || ''; }
      else if (e === 'versao') m.aviso = 'Não funciona no Premiere ' + (aqui || 'aberto') + testado(c.premiere);
      else if (e === 'falta') { m.aviso = 'Falta no Premiere ' + aqui + ' uma parte de que este mod precisa'; m.acao = 'mesmo'; m.mesmo = aqui; }
      else if (e === 'testar') { m.aviso = 'Ainda não testado no Premiere ' + aqui + testado(c.premiere); m.acao = 'mesmo'; m.mesmo = aqui; }
      else if (e === 'arquivo') m.aviso = 'O arquivo deste mod está incompleto ou foi trocado. Instale os mods de novo';
      else if (e === 'recusado' || e === 'erro') m.aviso = 'Não conseguiu carregar neste Premiere';
      const n = e === 'ligado' ? Number(st.Desfeitas) || 0 : 0;
      if (n) m.nota = n === 1 ? '1 limpeza de RAM desfeita' : n + ' limpezas de RAM desfeitas';
      return m;
    });
  }

  const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
  // "#F00", "ff0000" e "#FF0000FF" viram "#FF0000"; o que não é cor vira ''.
  function normalizarCor(t) {
    let s = String(t || '').trim().replace(/^#?/, '#');
    if (/^#[0-9a-f]{3}$/i.test(s)) s = '#' + s.slice(1).replace(/./g, '$&$&');
    return HEX.test(s) ? s.slice(0, 7).toUpperCase() : '';
  }
  const CORES = ['base', 'panel', 'surface', 'raised', 'border', 'text', 'disabledText', 'accent', 'highlight', 'monitor'];
  const temaTexto = (v) => 'tema:' + CORES.map((c) => (normalizarCor(v['customTheme.' + c]) || '-').replace('#', '')).join(',');
  function lerTema(t) {
    const m = /tema:([0-9A-Fa-f,-]+)/.exec(String(t || '')), p = m ? m[1].split(',') : [];
    if (p.length !== CORES.length) return null;
    const r = {};
    for (let i = 0; i < p.length; i++) {
      const c = p[i] === '-' ? '' : normalizarCor(p[i]);
      if (p[i] !== '-' && !c) return null;
      r['customTheme.' + CORES[i]] = c;
    }
    return r;
  }

  // Primeira vez: leva o que já estava escolhido no Windhawk.
  function doWindhawk(wh) {
    const r = {};
    for (const c of CATALOGO) {
      const k = wh['local@' + c.id] || wh[c.id], s = wh['local@' + c.id + '\\Settings'] || wh[c.id + '\\Settings'] || {};
      r['Config\\' + c.id] = { Ligado: k && k.Disabled !== 1 ? '1' : '0' };
      const ops = {};
      for (const o of c.opcoes) {
        if (!o.chave || s[o.chave] === undefined) continue;
        const v = s[o.chave];
        ops[o.chave] = o.tipo === 'liga' ? (Number(v) ? 'true' : 'false') : o.tipo === 'cor' ? normalizarCor(v) : String(v);
      }
      if (ops.modo === 'desligado') ops.modo = 'pular';
      if (Object.keys(ops).length) r['Config\\' + c.id + '\\Opcoes'] = ops;
    }
    return r;
  }
  const ligadoNoWindhawk = (wh) => ['premiere-timeline-leve', 'premiere-pro-theme', 'premiere-medidor-timeline']
    .some((id) => [wh['local@' + id], wh[id]].some((k) => k && k.LibraryFileName && k.Disabled !== 1));

  const api = { MAC, CATALOGO, PAINEIS, RAIZ, WINDHAWK, CORES, lerReg, escreverReg, montar, normalizarCor, temaTexto, lerTema, doWindhawk, ligadoNoWindhawk };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.Mods = api;
})(typeof window !== 'undefined' ? window : globalThis);
