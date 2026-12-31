// Pinta o que entra no projeto, e atende "Colorir por tipo" do botão direito.
'use strict';
Agente.mod('premiere-cor-automatica', (A) => {
  const chama = A.script('cor.jsx', 'thresholdCor');
  const TIPOS = ['texto', 'nest', 'ajuste', 'imagem', 'video', 'audio'];
  const cores = (o) => Object.fromEntries(TIPOS.map((t) => [t, o[t] === 'nada' ? '' : o[t]]));
  const falhou = (e) => console.log('cor: ' + e.message);
  let ocupado = false, numero = 0, feita = null;

  async function olhar() {
    if (ocupado) return;
    ocupado = true;
    try {
      let r = await chama('olhar');
      // Projeto grande vai em pedaços, com folga para o Premiere entre um e outro.
      while (r.falta) { await A.espera(75); r = await chama('olhar'); }
      if (!r.novos) return;
      const o = await A.opcoes();
      if (o.auto !== 'true') { await chama('esquecer'); return; }
      while ((await chama('pintar', { cores: cores(o) })).novos) await A.espera(75);
    } finally { ocupado = false; }
  }
  // A cor de um clipe da timeline só muda pelo menu do Premiere, e quem alcança o menu é a DLL.
  async function porTipo() {
    if (ocupado) { await A.espera(200); if (ocupado) return; }
    ocupado = true;
    const manda = (texto) => A.escrever('cor-comando-' + A.pid() + '.txt', ++numero + ' ' + texto + '\n');
    try {
      const r = await chama('separar', { cores: cores(await A.opcoes()) });
      try {
        for (const cor of r.cores) {
          await chama('escolher', { cor });
          const pronta = new Promise((ok) => { feita = () => ok(true); });
          manda(String(cor));
          if (!(await Promise.race([pronta, A.espera(3000)]))) throw new Error('o menu de cores não respondeu');
        }
      } finally { feita = null; await chama('devolver'); }
    } finally { manda('-1'); ocupado = false; }
  }
  // Tudo o que entra no projeto passa pelo histórico. A folga é para o que não passar: ler as pastas todas a cada segundo e meio deixava
  // muitos objetos na memória do Premiere.
  A.relogio(1500, olhar, 6000);
  olhar().catch(falhou);
  return {
    // Sem esperar: a resposta da DLL é outro pedido, e eles são atendidos um de cada vez.
    'cor-tipo': () => { porTipo().catch(falhou); },
    'cor-feita': () => { if (feita) feita(); },
  };
});
