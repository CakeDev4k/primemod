// Liga o painel do Mac ao agente escondido, pelos eventos do próprio Premiere.
// canal: um nome a mais, para dois assuntos na mesma página não responderem um pelo outro. Sem ele, é o do Parenting.
'use strict';
(function (raiz) {
  const cep = window.__adobe_cep__, IDA = 'com.threshold.mods.parenting.pede', VOLTA = 'com.threshold.mods.parenting.conta';
  const app = () => JSON.parse(cep.getHostEnvironment()).appId || 'PPRO';
  // Codificado: assim nenhuma versão do CEP mexe nos acentos nem abre o JSON sozinha.
  const manda = (type, d) => cep.dispatchEvent({ type, scope: 'APPLICATION', appId: app(), extensionId: cep.getExtensionId ? cep.getExtensionId() : '', data: encodeURIComponent(JSON.stringify(d)) });
  const ouve = (type, f) => cep.addEventListener(type, (e) => { let d; try { d = JSON.parse(decodeURIComponent(e.data)); } catch (x) { return; } f(d); });

  // Lado do agente. faz(cmd, dados) devolve a resposta.
  function atender(faz, canal = '') {
    ouve(IDA + canal, async (d) => {
      let r;
      try { r = { id: d.id, r: (await faz(d.cmd, d.dados || {})) || {} }; } catch (e) { r = { id: d.id, erro: String((e && e.message) || e) }; }
      manda(VOLTA + canal, r);
    });
    return (estado) => manda(VOLTA + canal, { estado });
  }
  // Lado do painel.
  function chamar(chegou, canal = '') {
    const espera = new Map(), eu = Math.random().toString(36).slice(2);
    let n = 0;
    ouve(VOLTA + canal, (d) => {
      if (d.estado) { chegou(d.estado); return; }
      const f = espera.get(d.id);
      if (!f) return;
      espera.delete(d.id);
      if (d.erro) f[1](new Error(d.erro)); else f[0](d.r);
    });
    return (cmd, dados, prazo) => new Promise((ok, ruim) => {
      const id = eu + ++n;
      espera.set(id, [ok, ruim]);
      setTimeout(() => { if (espera.delete(id)) ruim(Object.assign(new Error('Os Mods não responderam. Reabra o Premiere'), { mudo: true })); }, prazo || 120000);
      manda(IDA + canal, { id, cmd, dados });
    });
  }
  raiz.Elo = { atender, chamar };
})(window);
