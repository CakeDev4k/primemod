# Várias conversas no mesmo projeto

Duas ferramentas para mexer em vários mods ao mesmo tempo sem um trabalho atrapalhar o outro: **uma cópia por conversa** e **a bancada**,
que prova qualquer cópia no Premiere de verdade. Só para Windows, e só para quem desenvolve.

## Uma cópia por conversa

```powershell
node copia.mjs nova curvas-2025
```

Cria `../_copias/curvas-2025`, no ramo `curvas-2025`, já montada (uns 55 s). Dali em diante tudo se faz dentro dela: editar, `build.ps1`,
`testar.ps1`, commit. Ela nasce do **último commit** da pasta principal: o que estiver lá sem registro não vem junto.

```powershell
node copia.mjs
```

Diz quais existem, o que falta registrar em cada uma e quantos commits só ela tem.

```powershell
node copia.mjs tirar curvas-2025
```

Apaga a pasta e o cache dela. Recusa se há arquivo sem registro. O ramo só sai junto se já estiver todo em outro.

- O conserto pronto entra na pasta principal por `git merge curvas-2025`, sozinho, sem esperar os outros.
- `bin/`, o cache do Rust e a pasta temporária dos testes são de cada cópia. Os testes em si rodam **uma cópia por vez**, e o `testar.ps1`
  espera sozinho: a área de transferência, o foco e a trava de cada mod são uma só no Windows, e duas cópias juntas reprovavam sem defeito.
- Os efeitos (`.aex`) e o `bin/mac` vêm prontos da pasta principal. Mexeu num efeito? Rode o `montar.ps1` dele na cópia.
- `trocar.mjs` troca o mod na pasta em que o Premiere aberto está, e não numa cópia. Numa cópia, prove pela bancada.

## A bancada

De dentro da cópia:

```powershell
node bancada.mjs provar curvas preset --premiere 2025,2027
```

Monta o que estiver velho, roda os testes de fora do Premiere, tira uma foto da cópia e espera a vez. Na vez, abre o Premiere com
essa foto, prova, fecha e diz o resultado. Sai com 0 só se tudo rodou e passou. Sem nome de prova, roda todas; `--premiere todos` passa por cada um
instalado; `--mudou` só repete o que mudou desde que passou.

- **Não segure a vez.** A fila (`testes/bancada/fila.mjs`) é a mesma de antes, e quem a segura enquanto pensa para todo mundo. A bancada só
  a ocupa enquanto o Premiere trabalha.
- **Pode continuar mexendo** enquanto espera: o que vai provado é a foto do momento do pedido.
- **Demora:** rode em segundo plano e espere o aviso. `node bancada.mjs` mostra a fila e os últimos resultados; `parar` fecha a prova de agora.
- **NÃO VALEU** não é reprovação: o Premiere da pessoa foi aberto no meio, ou o tempo acabou. Peça de novo.
- **Ninguém vê o Premiere dela.** Ela o abre numa área escondida. Do 2025 em diante o Windows não guarda a imagem de um Premiere ali, e metade das
  provas depende dela (`menus`, `gestos`, `puppet`, `expressoes`…): com uma dessas no pedido, ele abre na área da pessoa, mas invisível e sem o mouse
  pegar nele. Dá para usar o PC; só não dá para abrir outro Premiere, porque aí a prova não vale. Se ele pegar o teclado, a bancada devolve na hora.
- `--visivel` mostra o Premiere, para quem quer olhar: aí o mouse por cima estraga a prova. `--escondido` nunca sai da área escondida, e o que depender
  da imagem sai como **falta ver**, que não é reprovação.
- **Foto tirada escondido do 2025 em diante não vale nada**, e pode trazer pedaço de outra janela da pessoa. Não mande nem publique.
- **Efeito que não está instalado:** aponte `PRIMEMOD_PREMIERES` para uma pasta com cópias do Premiere (`2020`, `2024`…) que já o tenham.

### O que ela troca, e como devolve

O Premiere chega aos mods pelo atalho `com.threshold.modspremiere`, em `%APPDATA%\Adobe\CEP\extensions`. Durante a prova ele aponta para a
foto, e o próprio Premiere confirma que leu a foto certa antes de qualquer prova. No fim voltam o atalho, as opções dos mods no registro e o
layout do Premiere.

- Com um Premiere aberto fora da bancada, ou menos de 8 GB de memória virtual livres, ela não mexe em nada: passa a vez, espera e volta ao lugar que tinha.
- Se a pessoa abrir o Premiere no meio, os atalhos voltam na hora, antes de o dela os ler, e só depois o da bancada fecha. As opções voltam quando
  ele fecha, e em 5 s se ele demorar; o dela só as lê depois disso. O layout volta quando ele fecha. O mesmo ano só abre uma vez: se o dela não aparecer,
  abra de novo.
- Se a conversa que pediu morrer, o `abrir.ps1` fecha o Premiere e devolve tudo sozinho.
- Se o computador desligar no meio, a próxima prova devolve antes de começar. Para devolver já: `node bancada.mjs arrumar`.
- Ela só fecha o Premiere que abriu, pelo número do processo.
- Tudo fica em `PrimeMod-bancada`, na pasta da pessoa: as 30 últimas sessões, com a saída inteira, e `historico.jsonl`.

Cada cópia ganha um Premiere aberto só para ela. Trocar de cópia com ele aberto seria mais rápido, mas os restos de uma estragariam a prova da
outra, e uma falha assim custa mais que a abertura.
