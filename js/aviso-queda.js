// A janela que aparece uma vez, na abertura seguinte, quando o Windows, ou a anotação do próprio motor (queda.rs), diz que o Premiere caiu dentro de um mod.
// Quem a abre é o agente (js/agente.js). Fechada no X, a queda continua no painel, para relatar depois.
'use strict';
(async function () {
  const { el, recado, cep, $ } = Base, t = Base.t, R = Sistema.relatos, fechar = () => cep.closeExtension();
  for (const m of Mods.CATALOGO) Idioma.por(m.idiomas);
  Idioma.usar(Idioma.de(JSON.parse(cep.getHostEnvironment()).appUILocale || ''));
  document.documentElement.lang = Idioma.qual();
  const q = R && Relato.deUmMod(Sistema.quedas(), R.vistos(), Date.now(), Mods.CATALOGO.map((m) => m.id));
  if (!q) return fechar();
  // Sem menu no manifesto, a barra da janela viria em branco.
  try { cep.invokeSync('setWindowTitle', 'PrimeMod'); } catch (e) { /* fica em branco */ }
  const chave = Relato.chaveQueda(q), m = Mods.CATALOGO.find((c) => c.id === q.culpado), c = (await Sistema.ler()).Config || {}, sozinho = c.Relatos === '1';
  const topo = el('div', 'topo'), i = el('span', 'quadro'), x = el('span', 'cresce'), botoes = el('div', 'fim');
  i.append(Icones.icone(m.icone || 'aviso')); x.append(el('b', '', m.nome), el('small', '', 'Ficou desligado para não acontecer de novo')); topo.append(i, x);
  const nao = el('button', 'menor', sozinho ? 'Fechar' : 'Agora não');
  nao.onclick = () => { if (!sozinho) R.marcar(chave, 'dispensado'); fechar(); };
  $('#corpo').append(el('h1', '', 'O Premiere caiu por causa de um mod'), topo);
  if (sozinho) { $('#corpo').append(el('p', 'nota', 'O relatório vai sozinho para o criador')); botoes.append(nao); return $('#corpo').append(botoes); }

  // O número é um só: apertar de novo depois de um erro da internet não conta duas vezes.
  const id = R.novoId(), diz = el('textarea', 'escreve'), ver = el('details', 'previa'), pre = el('pre'), sim = el('button', 'menor forte', 'Relatar o bug');
  // Os dados do PC só entram se a pessoa já os incluiu num relatório, no painel.
  let pc = null;
  const pacote = () => Relato.montar(Relato.daQueda(q), { id, mensagem: diz.value, contato: '', pc }), mostrar = () => { pre.textContent = Relato.emTexto(pacote()); };
  diz.maxLength = 2000; diz.rows = 3; diz.placeholder = t('O que você estava fazendo? (se quiser contar)'); diz.setAttribute('aria-label', diz.placeholder); diz.oninput = mostrar;
  ver.append(el('summary', '', 'Ver o que vai ser enviado'), pre);
  sim.onclick = async () => {
    sim.disabled = nao.disabled = true; recado('Enviando…');
    const deu = await R.mandar(pacote());
    if (deu === 'ok') { R.marcar(chave, 'enviado'); recado('Relatório enviado. Obrigado', 'bom'); return setTimeout(fechar, 1800); }
    sim.disabled = nao.disabled = false;
    recado(deu === 'muitos' ? 'Muitos relatórios seguidos. Tente mais tarde' : 'Não consegui enviar. Confira a internet e tente de novo', 'ruim');
  };
  botoes.append(nao, sim); $('#corpo').append(diz, ver, botoes);
  if (c.RelatosPc === '1') { sim.disabled = true; try { pc = await R.pc(); } catch (e) { pc = null; } sim.disabled = false; }
  mostrar();
})();
