// Liga a janela de aninhar e o botão "Tirar só o Parent" (mod.cpp) aos scripts deles.
'use strict';
Agente.mod('premiere-aninhar', (A) => {
  const chama = A.script('aninhar.jsx', 'thresholdAninhar');
  const avisa = (t) => { console.log(t); chama('avisar', { texto: A.t(t) }).catch(() => {}); };
  const conta = (nome) => (t) => { try { A.escrever(nome + '-' + A.pid() + '.txt', t); } catch (e) { /* a janela segue sem os nomes */ } };
  const nest = Aninhar.criar({
    espera: A.espera, avisa, chama, conta: conta('aninhar'), t: A.t,
    // Um arquivo por comando: a janela nativa apaga cada um ao cumprir.
    faz: (c) => { try { A.escrever('aninhar-' + A.pid() + '-' + c + '.fazer', ''); } catch (e) { /* o passo seguinte percebe */ } },
  });
  const atributos = Atributos.criar({ host: A.host, ligados: A.parenting.ligados, soltar: A.parenting.soltar, espera: A.espera, avisa, conta: conta('atributos') });
  nest.conhecer();
  // Sem esperar por eles: enquanto um aninha, outro pedido pode chegar.
  const fechou = (modo) => (t) => { const [abrir, prefixo, nome] = t.split('\t'); nest.fechou(modo, prefixo, abrir === '1', nome || ''); };
  return {
    'aninhar-abriu': (t) => { nest.abriu(t.split('\t')[1]); },
    'aninhar-mover': fechou('mover'), 'aninhar-deixar': fechou('deixar'), 'aninhar-nada': fechou('nada'),
    'atributos-abriu': () => { atributos.abriu(); }, 'atributos-tirar': () => { atributos.tirar(); },
  };
});
