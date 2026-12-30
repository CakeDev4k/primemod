# Mods: como testar sem perder tempo

1. **Primeiro fora do Premiere.** `testar.ps1 -So <id>` enquanto mexe num mod, `testar.ps1` no fim. Só vai ao Premiere o que passou aqui.
2. **No Premiere, só o projeto de teste.** Um projeto pequeno chamado `teste-parent…`. O projeto do dono entra uma vez, na conferência
   final, e só com o sim dele.
3. **Poucas fotos.** Confira por número (posição, keyframe, histórico) sempre que der. Em projeto pesado cada foto leva dezenas de
   segundos: no máximo 2 por conferência. Pedir largura menor não acelera.

- Mudou só um mod: `node trocar.mjs <id>` testa, monta e troca com o Premiere aberto. Não peça ao dono para fechar.
- Mudou `nativo/`, `js/` ou `jsx/host.jsx`: aí sim, fechar, `build.ps1` e abrir. Junte tudo o que precisa disso numa vez só.
- Para provar: `node testar-premiere.mjs [prova…]`, em vez de rodar as provas de `testes/bancada` uma a uma.
- Antes de usar o Premiere, veja se outra sessão está usando e avise.
