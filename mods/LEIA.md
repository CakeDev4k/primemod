# Como fazer um mod

Um mod é uma pasta aqui dentro. O nome da pasta é o identificador dele (`premiere-alguma-coisa`) e não muda depois
de lançado: as escolhas de quem usa ficam guardadas por ele. O painel e a montagem leem estas pastas sozinhos, então
um mod novo não mexe em mais nada do projeto.

1. `node novo-mod.mjs "Nome do mod"` cria a pasta a partir de `_modelo`. Com `--script`, põe também um agente e um `.jsx` de exemplo.
2. Escreva o `mod.cpp`.
3. `build.ps1 -So <id>` monta só ele. Reabra o Premiere e o painel Mods, e ligue. Daí em diante, `node trocar.mjs <id>` testa, monta e
   troca com o Premiere aberto (precisa da Ponte Claude e de um projeto `teste-parent…`).
4. `testar.ps1 -So <id>` roda os testes da pasta; sem `-So`, roda todos.
5. `node conferir.mjs <id>` diz o que falta para mandar. O caminho todo está em [CONTRIBUTING.md](../CONTRIBUTING.md).

| Arquivo | Para que serve |
|---|---|
| `mod.json` | Nome, versão, opções e o que mais o painel mostra |
| `mudou.json` | O que mudou na última versão: `{ "versao": "0.1.2", "pt": ["..."], "en": ["..."] }`. Uma a cinco frases curtas, para quem usa. Troque a cada versão, sem guardar as antigas |
| `mod.cpp` | O código que entra no Premiere |
| `teste.ps1`, `*.test.mjs` | Testes, se tiver. `testar.ps1` acha sozinho |
| `agente.js` e outros `.js`, `.jsx` | Só se o mod precisar da API de script do Premiere |

## mod.json

| Campo | |
|---|---|
| `nome`, `resumo`, `autor` | Aparecem no painel. Uma linha cada |
| `versao` | Como `0.1.0`. Suba a cada mudança |
| `comunidade` | `true` em mod de quem contribui, que não precisa de animação no painel nem de GIF no README. O `novo-mod.mjs` já põe |
| `licenca` | Opcional. Sem ela, vale a MIT de `mods/LICENCA` |
| `premiere` | Em que versões você testou: `{ "de": "24.0", "ate": "27.0" }`. `27.0` inclui 27.0.1. Fora delas o mod não entra, e o painel oferece "Usar assim mesmo". O que falta numa versão nova o painel acha sozinho, lendo no seu código os textos de menu (`"/Menu/5500/Nest="`), os botões e as funções de script que você usa. Com `"firme": true` não oferece: use se o mod depende de endereços internos. `{}` é para quem não depende da versão |
| `bibliotecas` | As do Windows que o código usa, sem o `-l`: `["gdi32"]` |
| `icone`, `grupo` | Opcionais. O ícone é um nome de `js/icones.js`; o grupo é `aparencia`, `edicao`, `desempenho` ou `outros` |
| `ordem` | Opcional. Lugar no grupo; sem ela, vai para o fim, por nome |
| `agente` | Opcional: scripts a carregar, na ordem, como `["agente.js"]` |
| `efeito` | Só em mod do projeto: o efeito de vídeo que vai junto, como `"puppet/PuppetPrime"` (a pasta em `efeitos/` e o nome do `.aex`). Instalar pede administrador |
| `opcoes` | As opções do mod, ou `[]` |

Cada opção tem `tipo`, `chave`, `nome` e `padrao` (sempre texto: `"true"`, `"28"`). `dica` aparece no "?".
`so: ["outra", "valor"]` só mostra a opção quando a outra tem aquele valor. `painel: true` não vai para a DLL, só para o script.

| `tipo` | A mais |
|---|---|
| `liga` | `padrao` é `"true"` ou `"false"` |
| `escolha` | `valores`: `[["valor", "Nome"], …]`. `etiquetas: true`: os valores são as cores de etiqueta do Premiere, e o painel mostra bolinhas |
| `faixa` | `min`, `max`, `un` |
| `cor` | `opcional: true` deixa ficar vazia (automático) |
| `titulo` | Só `nome`; separa grupos. `fechado: true` recolhe o que vem embaixo |

O tipo `paleta` é do Tema. Erro no `mod.json` para a montagem e diz qual é.

## mod.cpp

É o formato dos mods do Windhawk (`Wh_ModInit`, `Wh_SetFunctionHook`, `Wh_GetIntSetting`…), com o que está em
`nativo/compat`. `windhawk_api.h` já entra sozinho. Se o mesmo arquivo também instala no Windhawk, mantenha o bloco
`WindhawkModSettings`: a montagem confere se ele diz o mesmo que o `mod.json`.

- Exporte `Th_SemTrava`, como no modelo, a não ser que o mod cuide do próprio modo seguro.
- Se o Premiere cair dentro da sua DLL, na abertura seguinte o mod espera um "Religar". O painel lista as quedas e o que estava ligado.
- Procure o que vai interceptar e, se não achar, devolva `FALSE`. Nunca escreva num endereço fixo sem conferir.
- O mod pode ser ligado e desligado com o Premiere aberto. Desfaça tudo em `Wh_ModUninit`.
- Texto na tela: o Premiere tem vários idiomas. Não procure menus só pelo nome em inglês. Para escrever, use `fala::em(L"English", L"Português", L"Español")`, de `nativo/compat/fala.h`: ele segue o idioma do Premiere e busca os outros idiomas no `idiomas.json`.

## idiomas.json

Os textos do mod, por idioma: `{ "en": { "texto em português": "text in English" }, "es": { ... } }`. O português é a fonte, e `{}` marca o trecho que muda
(um nome, um número). Idiomas: en, es, fr, de, it, ja, ko, ru, zh. O que faltar aparece em inglês; sem inglês, em português.

- Nome, resumo e opções do `mod.json` aparecem no painel e no app, no idioma que a pessoa escolheu ao abrir o app.
- Os textos do agente (`A.t('...')`) e da DLL aparecem dentro do Premiere, no idioma do Premiere.
- Nos mods do projeto os nove idiomas são obrigatórios, e `node catalogo.mjs` diz o que falta. Em mod da comunidade, mande os que souber.

## agente.js

O agente é uma página escondida da extensão. O script dele entra quando o mod está ligado:

```js
Agente.mod('premiere-meu-mod', (A) => {
  const chama = A.script('meu.jsx', 'thresholdMeuMod');
  return { 'meu-pedido': async (texto) => chama('fazer', { texto }) };
});
```

A DLL pede deixando um arquivo `<pedido>-<pid>-<número>` em `%LOCALAPPDATA%\ThresholdMods\pedidos`; o conteúdo chega
em `texto`, e há quantos milissegundos foi feito, no segundo argumento. Um pedido tem 1 minuto: depois disso a fila segue sem ele. Dois mods não
podem usar o mesmo nome de pedido. Em `A`:

| | |
|---|---|
| `script(arquivo, objeto, sempre)` | Função `(nome, dados)` que chama `$.<objeto>.<nome>` do `.jsx` da pasta, que responde `{"ok":true,…}` ou `{"ok":false,"erro":"…"}`. Com `sempre`, relê o arquivo a cada uso |
| `opcoes()` | As opções do mod, já com os padrões |
| `escrever(nome, texto)` | Resposta para a DLL, em `%LOCALAPPDATA%\ThresholdMods` |
| `pid()`, `espera(ms)` | Número do Premiere; esperar |
| `relogio(ms, f, folga)` | Chama `f(e)` a cada `ms`, só com o mod ligado, o Premiere na tela e a chamada anterior terminada. `e` traz `seq`, `hist` (o ponto do histórico), `agulha`, `hora` e `doc`: uma pergunta só ao Premiere serve a todos os mods. Com `folga`, `f` só é chamado quando a sequência, o histórico ou o projeto muda, ou quando a folga vence com o vídeo parado. Devolve uma função que pede a próxima chamada mesmo sem mudança. Use no lugar de `setInterval`, que continua depois que o mod é desligado: tudo o que se pergunta ao Premiere ocupa a tela dele |
| `host`, `parenting`, `ferramentas` | As funções de `jsx/host.jsx`, do Parent, e o null e a pausa das camadas de ajuste. São da base e podem mudar |

No `.jsx`, não encadeie `a ? b : c ? d : e`: o Premiere lê errado, e o teste no Node não percebe. E não use `app.bind`: cada aviso
aceita um dono só, e ligar o seu cala o de outra extensão.

O `.jsx` é ES3 e só ASCII, e todas as extensões dividem o mesmo `$`: use um nome de objeto só seu.
