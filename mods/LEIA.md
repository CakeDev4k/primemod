# Como fazer um mod

Um mod é uma pasta aqui dentro. O nome da pasta é o identificador dele (`premiere-alguma-coisa`) e não muda depois
de lançado: as escolhas de quem usa ficam guardadas por ele. O painel e a montagem leem estas pastas sozinhos, então
um mod novo não mexe em mais nada do projeto.

1. Copie `_modelo` com o nome do seu mod e preencha o `mod.json`.
2. Escreva o `mod.cpp`.
3. `build.ps1 -So <id>` monta só ele. Reabra o Premiere e o painel Mods, e ligue. Daí em diante, `node trocar.mjs <id>` testa, monta e
   troca com o Premiere aberto (precisa da Ponte Claude e de um projeto `teste-parent…`).
4. `testar.ps1 -So <id>` roda os testes da pasta; sem `-So`, roda todos.

| Arquivo | Para que serve |
|---|---|
| `mod.json` | Nome, versão, opções e o que mais o painel mostra |
| `mod.cpp` | O código que entra no Premiere |
| `teste.ps1`, `*.test.mjs` | Testes, se tiver. `testar.ps1` acha sozinho |
| `prova.mjs` | Opcional: o que conferir no Premiere de verdade, além de entrar e sair. Veja `testes/bancada/mods.mjs` |
| `agente.js` e outros `.js`, `.jsx` | Só se o mod precisar da API de script do Premiere |

## mod.json

| Campo | |
|---|---|
| `nome`, `resumo`, `autor` | Aparecem no painel. Uma linha cada |
| `versao` | Como `0.1.0`. Suba a cada mudança |
| `licenca` | Opcional. Sem ela, vale a MIT de `mods/LICENCA` |
| `premiere` | Em que versões você testou: `{ "de": "27.0", "ate": "27.0" }`. `27.0` inclui 27.0.1. Fora delas o mod não entra, e o painel oferece "Usar assim mesmo". Com `"firme": true` não oferece: use se o mod depende de endereços internos. `{}` é para quem não depende da versão |
| `bibliotecas` | As do Windows que o código usa, sem o `-l`: `["gdi32"]` |
| `icone`, `grupo` | Opcionais. O ícone é um nome de `js/icones.js`; o grupo é `aparencia`, `edicao`, `desempenho` ou `outros` |
| `ordem` | Opcional. Lugar no grupo; sem ela, vai para o fim, por nome |
| `agente` | Opcional: scripts a carregar, na ordem, como `["agente.js"]` |
| `opcoes` | As opções do mod, ou `[]` |

Cada opção tem `tipo`, `chave`, `nome` e `padrao` (sempre texto: `"true"`, `"28"`). `dica` aparece no "?".
`so: ["outra", "valor"]` só mostra a opção quando a outra tem aquele valor. `painel: true` não vai para a DLL, só para o script.

| `tipo` | A mais |
|---|---|
| `liga` | `padrao` é `"true"` ou `"false"` |
| `escolha` | `valores`: `[["valor", "Nome"], …]` |
| `faixa` | `min`, `max`, `un` |
| `cor` | `opcional: true` deixa ficar vazia (automático) |
| `titulo` | Só `nome`; separa grupos |

O tipo `paleta` é do Tema. Erro no `mod.json` para a montagem e diz qual é.

## mod.cpp

É o formato dos mods do Windhawk (`Wh_ModInit`, `Wh_SetFunctionHook`, `Wh_GetIntSetting`…), com o que está em
`nativo/compat`. `windhawk_api.h` já entra sozinho. Se o mesmo arquivo também instala no Windhawk, mantenha o bloco
`WindhawkModSettings`: a montagem confere se ele diz o mesmo que o `mod.json`.

- Exporte `Th_SemTrava`, como no modelo, a não ser que o mod cuide do próprio modo seguro.
- Se o Premiere cair dentro da sua DLL, na abertura seguinte o mod espera um "Religar". O painel lista as quedas e o que estava ligado.
- Procure o que vai interceptar e, se não achar, devolva `FALSE`. Nunca escreva num endereço fixo sem conferir.
- Função interna do Premiere: `Th_Virtual("Classe@@", desvio, número, "marca")`. Devolve nulo se ela não existe ou se
  mudou, e aí devolva `FALSE`. O mapa (`mapa-premiere`, à parte) diz a classe e o número. A marca, em `nativo`:
  `cargo run --release --offline --example marca -- "<Adobe Premiere Pro.exe>" "Classe@@" <desvio> <número>`.
  Pôr uma marca quer dizer "testei esta função". Mudou numa versão nova? Teste e acrescente a outra, com um espaço.
  `cargo test --release --offline --test marcas` confere as de todos os mods no Premiere instalado, sem abri-lo.
- O mod pode ser ligado e desligado com o Premiere aberto. Desfaça tudo em `Wh_ModUninit`.
- Texto na tela: o Premiere tem vários idiomas. Não procure menus só pelo nome em inglês.

## agente.js

O agente é uma página escondida da extensão. O script dele entra quando o mod está ligado:

```js
Agente.mod('premiere-meu-mod', (A) => {
  const chama = A.script('meu.jsx', 'thresholdMeuMod');
  return { 'meu-pedido': async (texto) => chama('fazer', { texto }) };
});
```

A DLL pede deixando um arquivo `<pedido>-<pid>-<número>` em `%LOCALAPPDATA%\ThresholdMods\pedidos`; o conteúdo chega
em `texto`. Dois mods não podem usar o mesmo nome de pedido. Em `A`:

| | |
|---|---|
| `script(arquivo, objeto, sempre)` | Função `(nome, dados)` que chama `$.<objeto>.<nome>` do `.jsx` da pasta, que responde `{"ok":true,…}` ou `{"ok":false,"erro":"…"}`. Com `sempre`, relê o arquivo a cada uso |
| `opcoes()` | As opções do mod, já com os padrões |
| `escrever(nome, texto)` | Resposta para a DLL, em `%LOCALAPPDATA%\ThresholdMods` |
| `pid()`, `espera(ms)` | Número do Premiere; esperar |
| `host`, `parenting` | As funções de `jsx/host.jsx` e do Parent. São da base e podem mudar |

O `.jsx` é ES3 e só ASCII, e todas as extensões dividem o mesmo `$`: use um nome de objeto só seu.
