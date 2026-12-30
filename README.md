# PrimeMod

**Pequenas melhorias para o Adobe Premiere Pro no Windows, em um painel só.**
Cada mod tem o seu interruptor: ligue só o que quiser, com o Premiere aberto.

> [!WARNING]
> **Protótipo.** Os mods entram no Premiere enquanto ele roda. Trabalhe numa cópia do seu projeto.
> Quase tudo foi provado só no Premiere 27.0.1; o que já foi testado em cada versão está no [LEIA.md](LEIA.md).
> Este projeto não é feito, apoiado nem aprovado pela Adobe.

## O que cada mod faz

As animações são desenhos que explicam a função. Não são gravações nem medições do Premiere.

### Timeline

#### Timeline suave

A rolagem e o zoom deslizam em vez de pular. Em **Movimento** você escolhe como a timeline parte e para (Leve, Ease in e out, Ease in e out forte ou Só ease out), e em **Duração**, quanto tempo leva.

<p align="center"><img src="docs/gifs/timeline-suave.gif" width="100%" alt="Antes: cada clique da roda é um pulo. Depois: a timeline desliza até o lugar"></p>

#### Timeline leve

Em sequência pesada, a timeline para junto com a sua mão, em vez de continuar andando sozinha.

<p align="center"><img src="docs/gifs/timeline-leve.gif" width="100%" alt="Antes: os giros da roda fazem fila. Depois: a timeline para junto com a mão"></p>

#### Zoom na roda

Só gire a roda: o zoom vai para onde está o mouse. **Alt + roda** passa a andar pela timeline.

<p align="center"><img src="docs/gifs/zoom-na-roda.gif" width="100%" alt="Antes: a roda só anda pela timeline. Depois: a roda dá zoom onde está o mouse"></p>

#### Arrastar com o botão do meio

Segure o botão do meio e puxe a timeline com a mão.

<p align="center"><img src="docs/gifs/arrastar-no-meio.gif" width="100%" alt="Antes: o botão do meio não faz nada. Depois: ele arrasta a timeline"></p>

#### Agulha no clique

Clique num clipe ou num vazio, e a agulha vai até ali.

<p align="center"><img src="docs/gifs/agulha-no-clique.gif" width="100%" alt="Antes: a agulha fica onde estava. Depois: ela vai para o clique"></p>

#### Quadro a quadro na roda

**Shift + roda** com o mouse no monitor: cada giro anda um quadro.

<p align="center"><img src="docs/gifs/quadro-a-quadro.gif" width="100%" alt="Antes: Shift e roda no monitor não andam o vídeo. Depois: um quadro por giro"></p>

#### Tocar sem parar

Clicar na timeline não para mais o vídeo: a agulha pula para o ponto e segue tocando.

<p align="center"><img src="docs/gifs/tocar-sem-parar.gif" width="100%" alt="Antes: o clique para o vídeo. Depois: o vídeo continua do ponto clicado"></p>

### Faixas

#### Solo nas faixas de vídeo

Um **S** ao lado do olho, como no áudio: mostra só aquela faixa. Dá para somar outras, e tirar o último S devolve tudo como estava.

<p align="center"><img src="docs/gifs/solo-de-video.gif" width="100%" alt="Antes: esconder uma faixa por vez. Depois: um S mostra só aquela faixa"></p>

#### Arrastar nas faixas

Aperte o botão de uma faixa e puxe: as outras ficam iguais. Vale para olho, cadeado, faixa alvo, sync, M e S.

<p align="center"><img src="docs/gifs/arrastar-nas-faixas.gif" width="100%" alt="Antes: um clique para cada faixa. Depois: aperte no primeiro e puxe até o último"></p>

### Animação e clipes

#### Curvas

Um gráfico de velocidade dentro do Effect Controls. Selecione um clipe com keyframes, aperte **F1** e puxe as alças.

<p align="center"><img src="docs/gifs/curvas.gif" width="100%" alt="Antes: só os pontos dos keyframes. Depois: as alças mudam o ritmo do movimento"></p>

#### Parenting

Puxe a corda de um clipe até outro, e ele passa a seguir o pai. Fica no gráfico de Curvas e pede o Gravador do Parenting.

<p align="center"><img src="docs/gifs/parenting.gif" width="100%" alt="Antes: o pai anda e o outro fica para trás. Depois: ele vai junto"></p>

#### Aninhar como no After

Ao aninhar, escolha se movimento, efeitos e keyframes ficam no clipe ou vão para dentro do nest.

<p align="center"><img src="docs/gifs/aninhar.gif" width="100%" alt="Antes: tudo vai para dentro do nest. Depois: os atributos continuam no clipe"></p>


#### Puppet

O Puppet do After, na barra de ferramentas do Premiere. Clique no botão do pino e depois na imagem para criar pinos. Arraste um pino e a imagem dobra em volta dele.

- Cada pino é uma propriedade no Effect Controls, com cronômetro e keyframes.
- Alt + clique num pino tira. Esc ou outra ferramenta desliga.
- A conta roda na placa de vídeo, e a exportação sai igual ao que você vê.
- O efeito Puppet Prime vem junto pelo instalador, que pede a permissão de administrador. Outro PC que abrir o projeto também precisa dele.

<p align="center"><img src="docs/gifs/puppet.gif" width="100%" alt="Antes: a imagem só anda inteira. Depois: pinos na imagem, e cada parte se mexe sozinha"></p>

#### Null e camadas de ajuste

No botão direito do clipe: crie um null que move todos os selecionados, ou pause as camadas de ajuste para a prévia ficar leve. Religue antes de exportar.

<p align="center"><img src="docs/gifs/null-e-ajuste.gif" width="100%" alt="Antes: cada clipe é movido sozinho. Depois: um null move todos"></p>

#### Duplicar sequência e nest

Uma cópia de verdade: mudar a cópia não mexe no original.

<p align="center"><img src="docs/gifs/duplicar.gif" width="100%" alt="Antes: mexer em um nest muda todos os iguais. Depois: só a cópia muda"></p>

### Aparência e memória

#### Ícones nas faixas

Cada faixa da timeline ganha um ícone do que tem dentro. No vídeo: vídeo, imagem, texto, camada de ajuste, nest e legenda. No áudio: voz, música, efeito sonoro e som em geral.

- No áudio, o tipo sai do nome da faixa, da pasta ou do arquivo, e da duração. Na dúvida, o ícone é o de som em geral.
- Clique no ícone para escolher outro. A escolha fica guardada para aquela sequência, só no seu PC.
- Faixa vazia fica sem ícone. Com duas timelines lado a lado, os ícones somem.

<p align="center"><img src="docs/gifs/icones-nas-faixas.gif" width="100%" alt="Antes: só V1, V2, A1. Depois: um ícone diz o que tem em cada faixa"></p>

#### Tema

Uma paleta pronta, ou a sua, no Premiere inteiro.

<p align="center"><img src="docs/gifs/tema.gif" width="100%" alt="Antes: o cinza com azul do Premiere. Depois: uma paleta escura em tudo"></p>

#### Memória leve

Desfaz na hora a limpeza de RAM que faz o Premiere engasgar, e adormece o que está parado.

<p align="center"><img src="docs/gifs/memoria-leve.gif" width="100%" alt="Antes: o Premiere volta engasgando. Depois: a memória volta na hora"></p>

## Faça parte

Tem uma ideia, achou um problema ou quer fazer um mod? [CONTRIBUTING.md](CONTRIBUTING.md) mostra o caminho. Um mod novo é uma pasta só, e começa com `node novo-mod.mjs "Nome do mod"`.

## Para quem desenvolve

- [LEIA.md](LEIA.md): como funciona, como montar, como testar e o que falta provar.
- [mods/LEIA.md](mods/LEIA.md): como fazer um mod novo.
- `node docs/gifs/gerar.mjs [nome…]` refaz os GIFs a partir das cenas de `docs/gifs/cenas.js` e `js/demo/demo.js`. `--fotos <pasta>` salva só alguns quadros, para conferir antes.

## Licença e créditos

A licença está em [LICENCA](LICENCA). O que veio de outros projetos, como a Sinuosa e o Timeline Tweaks, está em [AVISOS.md](AVISOS.md).
