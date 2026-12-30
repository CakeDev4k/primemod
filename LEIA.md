# PrimeMod (protótipo)

Extensão do Premiere (só Windows) com mods nativos, entre eles um gráfico de curvas no Effect Controls, e parenting.
**Não precisa do Windhawk.** O Parenting precisa do gravador (veja abaixo).

| Parte | Onde roda | Versões |
|---|---|---|
| Tema, Timeline leve, Duplicar sequência | DLL dentro do Premiere | Tema até 27.0; os outros do 2024 em diante; Duplicar provado no 27.0.1 e no 24.0. No 24.0 a Timeline leve age, mas a conferência dela não foi feita. Tema visto no 24.0: timeline, réguas, Effect Controls e monitor, ligando e desligando |
| Arrastar nas faixas | DLL dentro do Premiere; lê os botões pela imagem | testado numa timeline simulada; no 27.0.1 só há um uso curto registrado (29/12, uma coluna, duas faixas), sem prova na bancada. No 24.0 só o S de solo foi provado (`testes/bancada/solo.mjs`) |
| Gestos do mouse | DLL dentro do Premiere; troca a mensagem do mouse por uma que o Premiere já entende | provado no 27.0.1 e no 24.0 com mensagens simuladas (`testes/bancada/gestos.mjs`): zoom, arrasto nos dois sentidos, clique e monitor; o dono testou com o mouse de verdade e aprovou |
| Timeline suave | DLL mostra uma foto da timeline por cima dela, e o Windows a move enquanto o Premiere redesenha; não lê nem muda o projeto | provado no 27.0.1 com roda simulada e no uso da pessoa: rolagem e zoom, até com 4.000 clipes. Zoom e rolagem misturados, e o zoom com cada curva, só na janela de teste (`../timeline-suave`). No 24.0 só se viu que ela reconhece a timeline |
| Aninhar como no After | DLL põe a janela no lugar da do Premiere; `aninhar.jsx` cria a sequência e troca a origem do clipe (`projectItem`) | visto no 27.0.1 (personagem, imagem, vídeo, vários clipes, Ctrl+Z); no 24.0, um clipe, deixando e movendo os efeitos |
| Tirar só o Parent (no Remove Attributes) | a mesma DLL põe o botão; `atributos.js` usa o soltar do Parenting | visto no 27.0.1, também dentro de um nest |
| Puppet | DLL acha a coluna de Ferramentas pela imagem (`barra.h`) e põe o botão; o script põe o efeito Puppet Prime no clipe, e a DLL abre o Effect Controls e clica no nome dele (`lista.h`), porque o Premiere só entrega o monitor ao efeito escolhido. O efeito (`efeitos/puppet`, C++) recebe os cliques, desenha os pinos e deforma na placa. Puxar o pino é do próprio Premiere, que grava o keyframe | provado no 27.0.1 (`puppet.mjs`), com CUDA: criar, puxar, tirar, Ctrl+Z, clipe girado, e o vídeo exportado igual ao monitor. Em 1080p, 0,4 a 1,8 ms por quadro. OpenCL e DX12 só fora do Premiere. Premiere 24.0 não testado, e o After também não. Vídeo com silhueta que muda refaz a malha a cada quadro, e pode tremer. A imagem que passar da borda de cima ou da esquerda da sequência sem levar um pino junto sai cortada na placa: Render Mode em CPU resolve. A CPU dobra um pouco diferente da placa, nas beiradas |
| Ícones nas faixas | script lê uma amostra de cada faixa e `tipos.js` decide o tipo; a DLL acha as faixas pela imagem (`letras.h`, do Minimapa) e põe um botão em cada uma. Não muda o projeto; as escolhas ficam em `icones-faixas.json` | provado no 27.0.1 (`icones.mjs`): imagem, nest, texto, legenda, efeito, música e som em geral, a altura de cada ícone, o menu, a escolha que acompanha a faixa e voltar ao automático. Vídeo, só visto. Camada de ajuste e voz, só fora do Premiere. Nada visto no 24.0 |
| Null e camadas de ajuste | DLL põe os itens no botão direito do clipe; quem faz é script | provado no 27.0.1 (menu, null, pausar, religar); no 24.0, pausar e religar. O null precisa do Parenting, então do 25.6 |
| Tocar sem parar | DLL vê se tocava quando o botão desceu; script toca de novo se o clique parou | provado no 27.0.1: clipe, vazio, régua, arrasto e cliques seguidos; no 24.0, cliques e arrasto na régua |
| Memória leve | DLL dentro do Premiere, sem gancho nenhum; vigia a RAM | provado no 27.0.1; não depende da versão |
| Curvas | DLL desenha no Effect Controls; o script lê e grava as alças | do 24.0 ao 27.0; provado no 27.0.1. No 24.0 foi visto entrar, com o botão no lugar. No 24.0 e no 26.5 os endereços e os campos foram conferidos sem abrir o Premiere |
| Parenting | script lê, plugin UXP grava; não entra no processo do Premiere | do 25.6 em diante, onde o Premiere aceita o gravador; provado só no 27.0.1 (ligar, cortes, precisão, camada de ajuste, Ctrl+Z) |

## Como funciona

- `agente.html` abre escondido com o Premiere e chama `bin/carregar.exe`, que põe
  `bin/motor.dll` no processo por um gancho de mensagens do Windows, sem administrador.
- O motor (`nativo/src`) lê `HKCU\Software\ThresholdMods\Config`, carrega os mods
  ligados e acompanha as mudanças na hora.
- O agente também carrega os scripts dos mods ligados (`mods/<id>/agente.js`) e entrega a eles os pedidos das DLLs.
- Os mods são o mesmo código que roda no Windhawk, compilado contra `nativo/compat`.
- Modo seguro: Premiere fechado até 20 s depois de um mod entrar, ou caído dentro da DLL dele = esse mod
  espera um "Religar".
- Versão: fora das que o `mod.json` diz testadas, o mod não entra. "Usar assim mesmo" vale só para aquela versão.
- Arquivo: `bin/mods/<id>.ficha` leva o SHA-256 da DLL, e `bin/motor.sha256` o do motor. Diferente = não entra.
- Onde ficam os mods: os **montados aqui**, em `bin/mods`, valem sem assinatura e só existem no PC de quem desenvolve. Os
  **instalados** ficam um por pasta em `%LOCALAPPDATA%\ThresholdMods\instalados`, porque uma extensão assinada com um arquivo a mais
  não abre. Se o mesmo mod está nos dois, vale o montado aqui.
- Mod instalado: `lacre.txt` tem o SHA-256 de cada arquivo e `lacre.assinatura` prova quem publicou (ECDSA P-256, chave em
  `chave-publica.txt`). O motor (`lacre.rs`) e o painel (`js/instalados.js`) conferem cada um por si. Protege contra download e
  servidor trocados; não contra um programa que já roda na conta da pessoa, que poderia trocar o painel inteiro.
- Quedas: o motor anota os mods ligados em `%LOCALAPPDATA%\ThresholdMods\sessoes`, e na abertura seguinte `js/quedas.js` cruza
  com o registro de erros do Windows. As últimas 20 ficam no painel. Premiere travado e encerrado à força não é contado.
- Mesmo mod ainda ligado no Windhawk: o motor não carrega em dobro, e o painel
  oferece "Passar para cá" (`aplicar.ps1`, pede administrador uma vez).
- Log: `%LOCALAPPDATA%\ThresholdMods\log.txt`.

## Parenting

- O movimento herdado fica num efeito Transform do filho; o Movimento dele não é tocado.
  Soltar tira o efeito.
- Os vínculos ficam na sequência (`threshold.parenting`) e vão junto no projeto. Um número em
  Skew Axis marca o nosso efeito; ele não muda a imagem. Efeito mudado à mão não é regravado.
- `js/parenting.js` decide, `jsx/host.jsx` lê e `uxp/parenting/main.js` grava numa transação.
  Quem chama é só o agente escondido (`js/seguidor.js`). A linha Parent do gráfico fala com
  ele pelo cano das Curvas; os painéis, por eventos do CEP (`js/elo.js`).
- Laço da linha Parent: cada parada do mouse vira um clique na janela da timeline, e o clipe
  que ficou selecionado é o que estava embaixo. Depois a seleção e a agulha voltam. O gráfico
  só clica com a seleção já guardada, e nunca antes da divisória das trilhas.
  Os dois se falam por arquivos em `%APPDATA%\ThresholdMods\parenting`.
- Trava: o Transform do Parent ganha uma faixa com cadeado na lista do Effect Controls ("Transform
  preso a X", com o botão Soltar), e os cliques nele não chegam ao Premiere. O script diz qual é
  ("o 2º de 3 com este nome"); se a conta não bater com a lista na tela, não trava. A setinha que
  recolhe continua valendo. Opção "Travar o Transform do Parent" no mod Curvas. Não cobre script
  nem painéis que escrevem no efeito. Shutter Angle e a caixinha
  dele ficam livres (só os controles; o nome pega o efeito inteiro). Quem barra é a entrega da mensagem
  (`DispatchMessage`), não um gancho `WH_GETMESSAGE`. Prova: `testes/bancada/trava.mjs`.
- Com vários clipes selecionados, a linha Parent liga (ou solta) todos de uma vez, até 300. A lista diz a
  quantos cada pai serve; quem não serve fica de fora com o motivo, e os outros são ligados.
- Curva exata: quando o que o filho herda é proporcional ao que o pai anda, o Transform leva a curva do pai em poucos
  keyframes (`curvasDe` e `V.encaixa`, conferidos em todos os quadros). As alças entram na própria gravação do UXP: o
  script deixa a lista (`parArma`) e o motor completa os keyframes (`completar`, em `alcas.rs`) só se quantidade e tempos
  baterem. Depois `parConfere` pergunta ao Premiere; se diferir, desfaz e grava um keyframe por quadro. Pai que gira, ou
  que anda e escala com curvas diferentes, continua com a Posição por quadro.
- A cada edição só são lidos o pai, os selecionados e quem saiu do lugar (`leve`); a conferência inteira vem de tempos em tempos.
  Medido no 27.0.1 com 100 filhos: outra edição 8.150 → 76 ms, pai mudou 18,7 → 5,2 s (`testes/bancada/muitos.mjs`).
- Instalar o gravador: feche o Premiere e abra `instalar-gravador.cmd` (`-Remover` tira).
  Mudou `uxp/parenting`? Rode de novo.

## Para outras extensões

`$.thresholdMods.curvas` (`pronta()`, `gravar(prop, tempo, tipo, alças, ui)`) grava alças de
verdade em keyframes que já existem. O PrimeSearch usa quando este painel está instalado e
algum mod está ligado; sem isso, aplica os presets como sempre.

## Limites

- Curvas: a API não escreve alça nem move keyframe. O motor (`nativo/src/alcas.rs`)
  completa a cópia do keyframe que o Premiere cria em `setInterpolationTypeAtKey` e
  `setValueAtKey`; quem grava continua sendo o Premiere, com um Ctrl+Z por mudança.
- Curvas segue o Tema: o fundo é lido de um vão do rodapé e o destaque vem da configuração do
  Tema, clareado quando some no fundo. A agulha é perguntada à parte (`J`), até 30 vezes por segundo.
- Curvas no menu de keyframe do Premiere: o script não vê a seleção dali, então o mod fotografa os
  keyframes (`N`), deixa o próprio Premiere trocar o tipo dos selecionados, vê quais mudaram, desfaz e aplica.
- Curvas: cor e liga/desliga só aceitam reta ou parada (o Premiere ignora a alça).
  Em Posição, a curva não passa do ponto. Precisam sobrar dois keyframes.
- Linha Parent: precisa do Premiere 25.6 ou mais novo e do gravador. O laço acha a timeline pelo menu
  Window > Timelines, em inglês; em outro idioma vale a lista. O Transform do vínculo não aparece no gráfico.
- Parenting: vincular leva dois Ctrl+Z (o efeito entra antes dos keyframes). Cada atualização é um a mais.
- Parenting recusa velocidade alterada, escala separada, pixel não quadrado e movimento acima de 5.400 quadros.
  Âncora do pai animada não passa para o filho. Pai cortado: vale só o pedaço vinculado.
- Arrastar nas faixas: cadeado, faixa alvo, sync, olho, M e S. O primeiro clique é do Premiere; as outras faixas
  ficam iguais à primeira. Não passa do vídeo para o áudio na coluna do olho/M, e não mexe na fonte (V1/A1 da
  esquerda) nem no microfone. Supõe os botões na ordem de fábrica. Um desfazer por faixa, se o Premiere contar.
- Solo de vídeo (opção do Arrastar nas faixas): o S só aparece onde o lugar dele está livre, então faixa com o nome à mostra
  e legenda ficam sem. Ele mexe no olho de verdade: com o solo ligado, a exportação sai só com as faixas à vista. Os olhos de
  antes ficam em `%LOCALAPPDATA%\ThresholdMods\solo-video.json` até o solo sair. A DLL aperta os olhos à vista no
  próprio clique, e o agente cuida depois das faixas fora da tela. Medido no 27.0.1: o S acende em
  5 a 60 ms, os olhos mudam em 50 a 240 ms, e no arrasto da divisória o S atrasa no máximo um quadro. Faixas fora da tela e
  soma de vários S só foram provadas fora do Premiere.
- Gestos do mouse: não edita nada, só traduz (roda ↔ Alt + roda na timeline; roda na régua do monitor; clique na régua).
  Acha a timeline pela imagem: ícone de sync e riscos da régua. A timeline anda em passos de uns 30 pontos (5% do painel), que é o passo do
  Premiere. O clique só leva a agulha com a seta da Seleção, e o Encaixar (Snap) pode puxá-la para um corte. Com o gráfico do
  mod Curvas aberto, Shift + roda ali é do gráfico. Não ligue junto com o Timeline Tweaks: os dois tratam os mesmos gestos.
- Memória leve: não diminui o que o Premiere reserva (8 a 9 GB), só quem ocupa a RAM. O After escondido foi de ~1.400 a 22 MB;
  depois de uma limpeza de fora, o Premiere volta em ~1 s. O ganho em tempo de quadro é pequeno (5 a 10% logo após a limpeza).
  Só mexe em `CEPHtmlEngine` e `AfterFX` sem janela que nasceram deste Premiere, e só com a RAM acima de 60%.
- O Tema entra depois de o Premiere abrir: Início e Importar podem já estar desenhados.
- Curvas é código próprio; a disposição da tela (barra, régua, curvas prontas, botão no
  rodapé) segue a Sinuosa. O comportamento foi feito só pelo que o manual do Zen Mods descreve; nada foi
  extraído do instalador dele. Parenting é baseado na Sinuosa (Apache 2.0, `AVISOS.md`).
- Fica fora das extensões pagas: a Adobe pode não permitir este tipo de modificação.

## Montar e testar

`build.ps1` (PowerShell 7, Rust e o compilador que vem com o Windhawk; só para quem desenvolve) monta `bin`, que fica fora
do git. `-So <id>` monta um mod só; `-Saida <pasta>` monta sem tocar em `bin`. Depois, `testar.ps1` roda todos os testes que não
precisam do Premiere, em cerca de um minuto, e em `nativo`, `cargo test --release --offline`. Prévia no navegador: sirva esta
pasta e abra `testes/previa-index.html` ou `previa-vinculos.html`.

Cada mod é uma pasta em `mods`, com código, descrição, opções, versões aceitas, scripts e testes. `catalogo.mjs` confere os
`mod.json` e gera o que o painel e o motor leem. **Para criar um mod: `mods/LEIA.md`.** O Tema e a Timeline leve também instalam
no Windhawk como estão. O gráfico de Curvas e o Parenting ainda têm partes na base (`js/`, `jsx/host.jsx`, `uxp/`), porque um usa
o outro. `testes/bancada` (opcional) roda no Premiere de verdade e precisa da Ponte Claude, que é à parte:
`node testar-premiere.mjs` roda as provas principais de uma vez. `node trocar.mjs <id>` troca um mod com o Premiere aberto.

### O efeito do Puppet

O mod sozinho não deforma nada: precisa do Puppet Prime em cada PC que abrir ou exportar o projeto.

- Montar: `pwsh efeitos/puppet/montar.ps1`. Pede o Visual Studio e os SDKs do After e do Premiere, que não podem ser redistribuídos. Sai em `bin/efeito`, com os testes `teste.exe`, `placas.exe` e `host.exe PuppetPrime.aex`.
- Instalar: feche o Premiere e o After e rode `pwsh efeitos/puppet/instalar.ps1`. Pede administrador uma vez. Com `-Remover`, sai.
- Distribuir: `"efeito": "puppet/PuppetPrime"` no `mod.json` faz o `empacotar.mjs` pôr o `.aex` na pasta do mod, no mesmo lacre. O app o copia para a pasta da Adobe, com a permissão de administrador, e o tira junto com o mod. O `montar.ps1` grava ao lado do `.aex` a marca do código de que ele saiu: se o código mudou depois, o pacote não é feito.

## Versões do Premiere

Alvo: do 2024 (24.0) em diante. Até o 26.2 o Premiere é um programa pequeno com centenas de DLLs; do 26.3 em diante é um arquivo só.

- `testes/versoes.test.mjs` confere **todo Premiere instalado**, do 2024 em diante, sem abrir nenhum: se cada mod aceita a versão, os
  textos dos menus em todos os idiomas, o desenho dos botões da timeline, a janela dos painéis, as funções de script e as cores do Tema.
  `nativo/tests/alcas.rs` confere os endereços do motor, e o teste do Curvas, os campos da lista de efeitos. Instalou outra versão? Rode de novo.
- No Premiere de DLLs, o motor (`parte`, `achar`) procura cada coisa na DLL dela, e o Curvas (`lerForma`) lê o lugar dos campos nas
  funções que têm nome. Por isso o 2025 e o 26.0 a 26.2 devem funcionar, mas nenhum foi testado: não estão nesta máquina.
- O 24 tem o visual antigo: as colunas da timeline e a régua ficam em outro lugar (`kLugares` no Arrastar, `kMedidas` nos Gestos e na
  Timeline suave, escolhidas pela imagem), o rodapé do Effect Controls é mais baixo (`g_baixinho` no Curvas) e os azuis e a pintura de
  retângulos são outros (Tema: `kInterfaceBlues`, `InstallOldRectFill`).
- O 24 desenha os painéis com GDI+, não Direct2D (`GdiPlusFillRect_Hook` e vizinhos), e pega parte dos cinzas noutra lista de cores
  (`ManagerColor_Hook`). A régua é uma imagem feita uma vez só: quando a paleta muda, `NotifyOldRulers` manda o aviso do próprio
  Premiere de que o tema mudou. Depois do primeiro aviso, com o Tema desligado, a régua fica em `#232323`, e antes estava em `#1A1A1A`.
- Quando o tema do Premiere muda, ele compara a cor que calculou com a que lê. Com o Tema ligado nunca batia, e o 24.0 caiu por
  repetição sem fim. `ChangeColor_Hook` entrega a cor original nessa hora; onde a função não tem nome (26.3 em diante),
  `WantsRealColors` faz isso antes de a pilha acabar. No 24.0 os mesmos avisos já não derrubam; a proteção do 26.3 em diante só foi
  provada fora do Premiere.
- Com dois Premieres abertos a Ponte só fala com o último, e desligar um mod desliga nos dois. `TH_PREMIERE=24` diz às provas de janela qual olhar.
- Curvas e Tema vão até o 27.0 porque dependem de dentro do Premiere. Numa versão mais nova, confira e aumente o `ate`.
- Dentro do Premiere: `node testar-premiere.mjs`. Antes do 25.6 ele pula as provas do Parenting. A prova `versao` diz quais mods entraram.

## Preparar uma versão

`node empacotar.mjs <pasta vazia> <chave.pem> [painel assinado] [instalador do app]` junta `painel/`, `mods/<id>/` e `lista.json`, assinados. Não publica nada. O painel assinado é
a pasta de um ZXP extraído; sem ela, o app (`primemod-app`, projeto à parte) recusa o painel. A lista leva um
número que só cresce: uma mais antiga que a última vista não vale. `chave-publica.txt` só com zeros quer dizer que ainda não há chave,
e nenhum mod instalado entra. Para criar, num terminal: `node empacotar.mjs --nova-chave <arquivo fora do projeto>` e depois `build.ps1`.
**Perder a chave ou a senha é não poder mais atualizar quem já instalou:** guarde uma cópia fora do PC.

## Licença

Motor, painel e o resto: GPLv3 (`LICENCA`). Mods e `nativo/compat`, que entra dentro deles: MIT (`mods/LICENCA`), salvo se o `mod.json`
disser outra. A parte vinda da Sinuosa continua Apache 2.0. Licenças de terceiros: `AVISOS.md`.

## Camada de ajuste no Parent (29/12)

Camada de ajuste que segue outro clipe não ganha Transform: ali ele move a imagem pronta de tudo que está
embaixo, corta os cantos e deixa transparente (preto no monitor). Ela só repassa o movimento a quem a segue.
O vínculo guarda `c` (nome, faixa e lugar da camada) no lugar da marca do efeito. Transform de versão antiga
sai sozinho no primeiro acompanhamento. Prova, com fotos do Premiere: `testes/bancada/camera.mjs` (depois de
`cena.mjs`; ligar com a agulha no ponto em que nada deve sair do lugar).

## Duplicar nest (29/12)

Botão direito num nest da timeline → "Duplicar nest" (mod Duplicar sequência). O mod nativo só acrescenta o item
depois de "Aninhar…" e deixa um pedido `duplicar-nest-<pid>-…`; quem faz é `duplicar-nest.jsx`, chamado pelo agente.
A sequência é copiada (`clone`) e só a origem do clipe é trocada: corte, efeitos e keyframes são conferidos, e se algo
mudar tudo volta. Áudio ligado vai junto, clipes escolhidos do mesmo nest dividem a cópia, e os nests de dentro também são
copiados (opção "Duplicar os nests de dentro"). Testes: `duplicar-nest.test.mjs` e `testes/bancada/duplicar-nest.mjs`.

## Âncora, null e pausa dentro do Premiere (30/12)

Já foram um painel, que saiu a pedido do dono. Agora moram onde a pessoa já está. Só no Windows, porque quem desenha são os mods.

- **Ponto de âncora** (mod Curvas, opção "Grade de âncora"): botão na linha Anchor Point do Motion, no Effect Controls. Nove posições, um
  clipe por vez: com vários escolhidos, o Premiere esvazia o Effect Controls. A Posição compensa, e a imagem fica onde estava no quadro da agulha; com escala ou giro animado, só nesse quadro. Vira um
  Ctrl+Z só, pelo mesmo caminho das alças (`nativo/src/alcas.rs`). Recusa âncora animada e clipe que é pai de outro.
- **Null de controle**: botão direito nos clipes escolhidos (mod Null e camadas de ajuste) ou "Novo null de controle" na lista Parent do gráfico.
  `PrimeMod/null.png`, transparente, fica ao lado do projeto. Entra numa faixa livre acima e vira o pai deles pelo Parenting, então pede
  Premiere 25.6 ou mais novo, o gravador e o projeto salvo.
- **Pausar camadas de ajuste**: no mesmo botão direito. Desliga as escolhidas (ou todas) que têm efeito; "Religar (n)" só aparece quando
  há pausadas, e religa só as que ele desligou (`pausas.json`, em `ThresholdMods`). **Não entra no Ctrl+Z** do Premiere. Efeito
  posto direto no clipe não é pausado: o script não consegue desligar um efeito sozinho.
- Abriu a exportação com camada pausada: aviso com o botão Religar. A tela é reconhecida porque a timeline e os monitores somem.

`js/agente-ferramentas.js` atende os pedidos, `js/ferramentas.js` decide, `js/ferramentas-contas.js` faz as contas e `jsx/ferramentas.jsx` mexe no
Premiere. Recados e avisos usam o aviso do Curvas; com ele desligado, vão para o painel Events. Prova: `testes/bancada/ferramentas.mjs`.

## Tocar sem parar (30/12)

Medido no 27.0.1: clicar num clipe, no vazio ou no cabeçalho não para o vídeo. Quem para é o clique na régua, e o Gestos do mouse usa a
régua para levar a agulha ("Clique move a agulha"). O mod não mexe no clique: olha o relógio no canto da timeline, que muda a cada quadro
enquanto toca, e ao soltar o botão deixa o pedido `seguir-tocando`; o agente confere `isPlaying` e chama `player.play()`.

- Toca sempre em velocidade normal: J/L acelerado volta a 1×.
- Quem quer selecionar clipes sem a agulha pular desliga "Clique move a agulha" nos Gestos; aí o vídeo nem chega a parar.
- Clicar no relógio não religa: é para digitar um tempo.
- Provado também que não dá play sozinho: parado, cliques rápidos parado, parou e clicou, espaço e clicou.

## Animações que explicam

- `js/demo/`: cópia de `src/demo.js` e `src/img` do `primemod-app`. Mudou lá, copie para cá; `testes/explica.test.mjs` reprova se ficarem diferentes.
- `js/explica.js`: uma cena por opção com dica (no balão do `?`), a dos Gestos e a do Null. Opção nova com dica precisa de cena.
- Na tela do mod, a cena toca sozinha, em volta, e espera quando sai de vista ou o painel perde o foco (clicar na timeline). No balão, só com ele aberto. 30 quadros por segundo no máximo.
- Ver todas: `testes/previa-explica.html?p=0.75&lado=1&de=16`.
- Antes de publicar: a origem e a licença dos fundos em `js/demo/img` não foram conferidas (ver o LEIA do app).

## Curva que não entorta (30/12)

O Premiere guarda na alça uma velocidade, e não um formato. Mover um keyframe deixa o trecho maior ou menor com a mesma velocidade: o valor
passa do ponto e volta. O gráfico já refazia a alça; quem movia na lista do Premiere, com o gráfico fechado, ficava sem isso.

- `seguirMovidos` (mod Curvas) compara cada leitura com a anterior. Mudou o lugar e não mudaram valor nem velocidade: refaz a velocidade na
  proporção do trecho novo. Só vê o clipe selecionado, com a área dos keyframes à vista, e que já foi lido uma vez antes de mover.
- A correção entra sem histórico (`V`): o Ctrl+Z desfaz o mover, sem passo a mais, e a leitura seguinte acerta a curva se for preciso.
- Com o gráfico fechado o mod agora lê os keyframes quando o painel se desenha e sossega, como já fazia aberto.
- No gráfico: passar por cima do vizinho e a passagem lisa pelo keyframe do meio também não saem mais do ponto.
- Opção "Alças sempre retas" (vem desligada): a alça puxada na lista do Premiere volta para a horizontal ao soltar, e trocar o valor não
  entorta a curva. O que já estava no projeto e o que se faz no gráfico ficam como estão.
- Provado no 27.0.1 arrastando na lista do Premiere: escala de 50 a 100, o segundo keyframe de 0,8 s para 2,8 s. Sem o mod o valor vai a 143; com
  ele, 100. Alça puxada para cima: 146 sem a opção, 100 com ela. O Premiere conta cada um desses arrastos como dois passos no histórico, com ou sem o mod.
- Falta provar no Premiere, só testado fora: os dois casos do gráfico.

## Aviso ao apagar clipe vinculado (30/12)

Pai ou filho que sai da timeline (apagado, recortado, aninhado) mostra um aviso embaixo da janela do Premiere, com Desfazer. Vem logo
depois, não antes: segurar a tecla Delete não pegaria menu, recorte nem ripple. O agente percebe (`perdas`, em `js/seguidor.js`) e o mod
Curvas desenha (`abrirAviso`); com o Curvas desligado não há aviso. Desfazer volta só até o clipe reaparecer, e recusa se já houve outra
edição. Se outro clipe cobrir o filho inteiro sem mudar a quantidade de clipes, ele não é percebido. Prova: `testes/bancada/perda.mjs`.

## Parenting no Mac (30/12, sem prova num Mac)

Só o Parenting: os mods são DLLs do Windows, e no Mac o painel não mostra nenhum. A linha Parent e o laço ficam no gráfico de
Curvas, então ali vale o painel `PrimeMod: Parenting`
(`vinculos.html`), que só entra no pacote do Mac; no Windows ele saiu em 30/12, porque ninguém usava. Sem o motor, pai com curva vira um keyframe por quadro.
Os arquivos entre o painel e o gravador ficam em `~/Library/Application Support/ThresholdMods/parenting`.

`pwsh montar-mac.ps1` deixa em `bin/mac` um zip para experimentar, sem assinatura. Num Mac com o Premiere 2027 e o Creative Cloud:

1. Feche o Premiere e ponha a pasta `com.threshold.modspremiere` em `~/Library/Application Support/Adobe/CEP/extensions`.
2. No Terminal: `defaults write com.adobe.CSXS.12 PlayerDebugMode 1`. Reinicie o Mac se o painel não aparecer.
3. Abra `gravador.ccx` com dois cliques e aceite no Creative Cloud.
4. Abra o Premiere, um projeto de teste e **Window > Extensions > PrimeMod: Parenting**.

O que falta saber lá: se o painel abre, se o Creative Cloud aceita o gravador, se o UXP lê a pasta acima e se o desfazer se comporta igual.
Testado aqui só com um Mac de mentira (`testes/mac.test.mjs`).
