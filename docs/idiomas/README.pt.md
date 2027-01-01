<p align="center"><a href="../../README.md">English</a> · <b>Português</b> · <a href="../../docs/idiomas/README.es.md">Español</a> · <a href="../../docs/idiomas/README.fr.md">Français</a> · <a href="../../docs/idiomas/README.de.md">Deutsch</a> · <a href="../../docs/idiomas/README.it.md">Italiano</a> · <a href="../../docs/idiomas/README.ja.md">日本語</a> · <a href="../../docs/idiomas/README.ko.md">한국어</a> · <a href="../../docs/idiomas/README.ru.md">Русский</a> · <a href="../../docs/idiomas/README.zh.md">简体中文</a></p>

<p align="center"><img src="../icone.png" width="140" alt="Ícone do PrimeMod: uma peça de encaixe branca com um círculo vermelho"></p>

<h1 align="center">PrimeMod</h1>

<p align="center"><b>Pequenas melhorias para o Adobe Premiere Pro, em um painel só.</b><br>
Cada mod tem o seu interruptor: ligue só o que quiser, com o Premiere aberto.</p>

<p align="center">
<a href="https://www.threshold-editor.com/api/primemod/download?os=windows"><img src="../baixar-windows.svg" height="52" alt="Baixar para Windows"></a>
<a href="https://www.threshold-editor.com/api/primemod/download?os=mac"><img src="../baixar-mac.svg" height="52" alt="Baixar para Mac"></a>
</p>

<p align="center"><sub>Os botões baixam a versão mais nova: <code>.exe</code> no Windows, <code>.dmg</code> no Mac.<br>
No Mac vem só parte dos mods, e ninguém testou ainda num Premiere de Mac. <a href="../../LEIA.md">Veja quais</a>.</sub></p>

> [!WARNING]
> **Protótipo.** Os mods entram no Premiere enquanto ele roda. Trabalhe numa cópia do seu projeto.
> Do Premiere 2020 (14.9) em diante. Testado no 2020, 2024, 2026 e 2027; o 2021 ao 2023 e o 2025 devem funcionar, mas ninguém testou. Detalhes no [LEIA.md](../../LEIA.md#versões-do-premiere).
> Este projeto não é feito, apoiado nem aprovado pela Adobe.

## O painel

<p align="center"><img src="../painel.png" width="100%" alt="O painel do PrimeMod: a lista de mods com um interruptor em cada um, e as opções de um mod aberto"></p>

Abra em **Window > Extensions > PrimeMod**. Ligar e desligar vale na hora, sem reiniciar o Premiere. Clique num mod para ver a animação e as opções dele.

## O app

<p align="center"><img src="../app.png" width="80%" alt="O app PrimeMod: os mods à esquerda, com um interruptor em cada um, e à direita a animação que mostra o que o mod escolhido faz"></p>

É por ele que você instala, atualiza e remove os mods. A animação mostra cada um antes de você escolher, e dá para ligar e desligar por aqui também.

## O que cada mod faz

Do mais útil ao mais simples: [Os destaques](#os-destaques), [Para editar mais rápido](#para-editar-mais-rápido) e [Pequenos ajustes](#pequenos-ajustes).

As animações são desenhos que explicam a função. Não são gravações nem medições do Premiere.

### Os destaques

O que muda o jeito de animar e de editar.

#### Curvas

Um gráfico de velocidade dentro do Effect Controls. Selecione um clipe com keyframes, aperte **F1** e puxe as alças. Com o gráfico fechado, marque os keyframes e clique numa das curvas que você mais usa, embaixo, ao lado do tempo.

<p align="center"><img src="../gifs/curvas.gif" width="100%" alt="Antes: só os pontos dos keyframes. Depois: as alças mudam o ritmo do movimento"></p>

#### Texto animado

No Effect Controls, a linha do Text ganha um ícone (um T em movimento) com presets que animam letra por letra, por palavra ou por linha. O mesmo menu está no botão direito do clipe, na timeline. Com o mod Menus ligado, cada preset mostra uma prévia, que toca com o mouse em cima.

- Entrada, saída e movimento contínuo, cada um com o seu preset. Dá para combinar os três.
- Tudo fica no Effect Controls: os keyframes In e Out, a ordem, a curva, a distância, o giro em 3D, o desfoque, a máscara e o rastro.
- Dê curva aos keyframes In e Out, e cada letra anda por ela, no lugar do Easing do preset. Passar do 100 e voltar também vale.
- Em **Bounce**, cada letra chega e balança no lugar: Leve, Médio, Forte, Borracha, Gelatina ou Bola. Vale para a entrada e para a saída, e fica quando você troca de preset.
- Para acertar o bounce, abra o grupo Bounce do efeito: Amount (quanto passa do ponto), Type (passa e volta, ou bate e volta), Speed, Decay (quanto demora a parar), Height (altura do pulo), Squash (amassa e estica) e o que balança: posição, escala ou rotação.
- O bounce começa quando a letra chega, então precisa de clipe sobrando depois do último keyframe. Na saída ele vem antes do primeiro.
- Trocar de preset mantém o tempo que você já acertou.
- As letras são achadas pela imagem. Letra que encosta na outra, como nas fontes manuscritas, anda junto com ela, e um ideograma de traços soltos pode se dividir: nesses casos, anime por palavra ou por linha.
- O efeito Text Motion vem junto pelo instalador, que pede a permissão de administrador. Outro PC que abrir o projeto também precisa dele.

<p align="center"><img src="../gifs/texto-animado.gif" width="100%" alt="Antes: o texto anda inteiro, num bloco. Depois: as letras caem e quicam, uma de cada vez"></p>

#### Puppet

O Puppet do After, na barra de ferramentas do Premiere. Clique no botão do pino e depois na imagem para criar pinos. Arraste um pino e a imagem dobra em volta dele.

- Cada pino é uma propriedade no Effect Controls, com cronômetro e keyframes.
- Alt + clique num pino tira. Esc ou outra ferramenta desliga.
- A conta roda na placa de vídeo, e a exportação sai igual ao que você vê.
- O efeito Puppet Prime vem junto pelo instalador, que pede a permissão de administrador. Outro PC que abrir o projeto também precisa dele.

<p align="center"><img src="../gifs/puppet.gif" width="100%" alt="Antes: a imagem só anda inteira. Depois: pinos na imagem, e cada parte se mexe sozinha"></p>

#### Parenting

Puxe a corda de um clipe até outro, e ele passa a seguir o pai. Fica no gráfico de Curvas e pede o Gravador do Parenting.

<p align="center"><img src="../gifs/parenting.gif" width="100%" alt="Antes: o pai anda e o outro fica para trás. Depois: ele vai junto"></p>

#### Expressões

Alt + clique no cronômetro de qualquer propriedade do Effect Controls abre um campo de texto, como no After. Vale para o Motion e para todo efeito que aceita keyframes: número, posição, cor e liga/desliga.

- Escreva `wiggle(3, 20)`, `loopOut("pingpong")`, `value + time * 90`, ou use uma das prontas.
- Um **=** vermelho marca a linha que tem expressão. Clique nele para mudar ou tirar.
- O resultado vira keyframes, então o vídeo exporta igual em qualquer PC. Os que a expressão criou aparecem meio transparentes; os seus continuam normais.
- Mude, mova, crie ou apague um keyframe seu, ou estique o clipe: a expressão se refaz por cima.
- Para voltar ao que era, use Tirar no campo: o Ctrl+Z não desfaz.
- Referências a outras camadas, como `thisComp.layer("x")`, não funcionam no Premiere.

<p align="center"><img src="../gifs/expressoes.gif" width="100%" alt="Antes: tremer ou repetir é keyframe por keyframe. Depois: Alt + clique no cronômetro, uma linha de texto, e os keyframes da expressão ficam transparentes"></p>

#### Tema

Uma paleta pronta, ou a sua, no Premiere inteiro.

<p align="center"><img src="../gifs/tema.gif" width="100%" alt="Antes: o cinza com azul do Premiere. Depois: uma paleta escura em tudo"></p>

#### Timeline suave

A rolagem e o zoom deslizam em vez de pular. Em **Movimento** você escolhe como a timeline parte e para (Leve, Ease in e out, Ease in e out forte ou Só ease out), e em **Duração**, quanto tempo leva.

<p align="center"><img src="../gifs/timeline-suave.gif" width="100%" alt="Antes: cada clique da roda é um pulo. Depois: a timeline desliza até o lugar"></p>

#### Menus

O menu do botão direito tem mais de 40 itens iguais, e muitos nem dá para usar. Aqui ele ganha ícones, um visual limpo e a arrumação que você escolher.

- **Resumido** deixa o mais usado e guarda o resto em Mais. **Em grupos** separa por assunto. **Em colunas** mostra tudo de uma vez. Ou deixe na ordem de sempre.
- Os itens apagados somem e voltam sozinhos quando servirem. Dá para desligar isso.
- Você escolhe o espaço, os ícones, as cores e a borda, reta ou arredondada. No automático, o fundo segue o Tema.
- A arrumação é do menu do clipe. Os outros menus de botão direito ganham só o visual. Os da barra lá de cima (File, Edit) também, com tudo no lugar de sempre.

<p align="center"><img src="../gifs/menus.gif" width="100%" alt="Antes: um menu comprido e cinza. Depois: o mesmo menu com ícones, resumido, em grupos e em colunas"></p>

### Para editar mais rápido

O que poupa cliques todo dia.

#### Miniatura ao passar o mouse

Pare o mouse num clipe e veja o quadro daquele ponto, sem mexer na agulha. Embaixo dela vêm o nome, o começo, o fim e a duração do clipe. Tamanho, cantos, moldura, sombra e o resto se escolhem no painel.

<p align="center"><img src="../gifs/miniatura.gif" width="100%" alt="Antes: é preciso levar a agulha. Depois: o quadro aparece onde o mouse parou"></p>

#### Minimapa

Uma faixa fina acima da régua mostra a sequência inteira. Clique para levar a agulha a qualquer ponto. A área clara é o que está na tela: arraste-a para rolar a timeline.

<p align="center"><img src="../gifs/minimapa.gif" width="100%" alt="Antes: só o pedaço que está na tela. Depois: a sequência inteira numa faixa, e um clique leva até lá"></p>

#### J-Cut e L-Cut

O som entra antes da imagem, ou continua depois dela, sem desvincular nada. Alt + clique num clipe pega só o vídeo ou só o som, Alt + Shift + clique junta o vizinho, e aí é só arrastar o corte entre os dois.

- Um clipe cresce, o outro encolhe, e o resto da timeline não sai do lugar.
- Os keyframes do começo do clipe ficam no começo, ao puxar qualquer começo de clipe com o mouse. Os do fim também podem ficar no fim, se você ligar.
- Isso gasta um Ctrl+Z a mais: um para os keyframes, outro para o corte. Keyframes do caminho de uma máscara não acompanham.

<p align="center"><img src="../gifs/jl-cut.gif" width="100%" alt="Antes: puxar o corte abre um buraco no vídeo e no som. Depois: só o vídeo, ou só o som, passa por cima do vizinho"></p>

#### Zoom na roda

Só gire a roda: o zoom vai para onde está o mouse. **Alt + roda** passa a andar pela timeline.

<p align="center"><img src="../gifs/zoom-na-roda.gif" width="100%" alt="Antes: a roda só anda pela timeline. Depois: a roda dá zoom onde está o mouse"></p>

#### Tocar sem parar

Clicar na timeline não para mais o vídeo: a agulha pula para o ponto e segue tocando.

<p align="center"><img src="../gifs/tocar-sem-parar.gif" width="100%" alt="Antes: o clique para o vídeo. Depois: o vídeo continua do ponto clicado"></p>

#### Inserir na timeline

Clique com o botão direito num espaço vazio da timeline, entre os clipes ou depois do último, e crie ou importe ali mesmo.

- **Criar aqui:** camada de ajuste (também do tamanho do clipe de baixo), null, cor sólida, texto e uma sequência nova, igual à aberta, vertical, horizontal ou quadrada, com o nome que você der.
- **Importar aqui:** o que você copiou, os últimos baixados, os últimos usados, um arquivo do PC ou um link, no PrimeDrop.
- Entra no tempo e na faixa do clique, e nada é apagado: num buraco pequeno, sai do tamanho dele.

<p align="center"><img src="../gifs/inserir.gif" width="100%" alt="Antes: criar no Projeto, achar e arrastar. Depois: botão direito no buraco, Camada de ajuste, e ela nasce ali"></p>

#### Colar arquivos

Copie uma imagem no navegador, um print ou arquivos de uma pasta e aperte Ctrl + V na timeline. Eles entram na agulha, um depois do outro.

- Vão para a primeira faixa livre, a partir da faixa alvo: nada é apagado. Sem faixa livre, uma é criada.
- A imagem copiada fica guardada em `PrimeMod/Colados`, ao lado do projeto. Arquivos são usados de onde estão.
- Clipes copiados no próprio Premiere colam como sempre.

<p align="center"><img src="../gifs/colar-arquivos.gif" width="100%" alt="Antes: salvar, importar, achar e arrastar. Depois: Ctrl + C na imagem, Ctrl + V na timeline, e ela entra na agulha"></p>

#### Desfazer nest

O contrário do Nest: os clipes de dentro voltam para a timeline, no lugar dele, e tudo que você fez no nest passa para eles. Botão direito no nest e Desfazer nest.

- Vão junto o movimento com as curvas, a opacidade, a mesclagem, os efeitos e o volume. O nest continua no projeto.
- Clipes que se sobrepõem recebem a opacidade e os efeitos do nest um por um, então ali a imagem pode mudar. Quando isso acontece, ele avisa.
- Não desfaz multicâmera, nest com velocidade alterada, nem com efeito que o Premiere não deixa copiar: ele diz o motivo e não mexe em nada. Máscara feita no próprio nest não passa para os clipes.
- Nest animado pede o Premiere 25.6 ou mais novo. O que estava copiado no Ctrl+C é substituído.

<p align="center"><img src="../gifs/desfazer-nest.gif" width="100%" alt="Antes: os clipes ficam fechados dentro do nest. Depois: cada um na sua faixa, com a mesma animação"></p>

#### Aninhar como no After

Ao aninhar, escolha se movimento, efeitos e keyframes ficam no clipe ou vão para dentro do nest.

<p align="center"><img src="../gifs/aninhar.gif" width="100%" alt="Antes: tudo vai para dentro do nest. Depois: os atributos continuam no clipe"></p>

#### Duplicar sequência e nest

Uma cópia de verdade: mudar a cópia não mexe no original.

<p align="center"><img src="../gifs/duplicar.gif" width="100%" alt="Antes: mexer em um nest muda todos os iguais. Depois: só a cópia muda"></p>

#### Alinhar e distribuir

No botão direito do clipe: encoste nas bordas, centralize e deixe o mesmo espaço entre textos e imagens, como no After.

- Um clipe se alinha com a tela. Vários se alinham entre eles, ou sempre com a tela, se você preferir. A margem se escolhe no painel.
- Vale o ponto da agulha. Com keyframes, o caminho inteiro anda junto. Um Ctrl+Z desfaz.
- Texto e gráfico também: precisam aparecer no ponto da agulha, com o vídeo parado. Um filho do Parent fica de fora: alinhe o pai.

<p align="center"><img src="../gifs/alinhar.gif" width="100%" alt="Antes: digitar números até parecer certo. Depois: três imagens na mesma altura e com o mesmo espaço, em dois cliques"></p>

#### Null e camadas de ajuste

No botão direito do clipe: crie um null que move todos os selecionados, ou pause as camadas de ajuste para a prévia ficar leve. Religue antes de exportar.

<p align="center"><img src="../gifs/null-e-ajuste.gif" width="100%" alt="Antes: cada clipe é movido sozinho. Depois: um null move todos"></p>

#### Raio-X do peso

A sequência trava e você não sabe por quê? No botão direito de um clipe, o Raio-X cronometra alguns quadros e lista os clipes e efeitos que mais pesam. Clique num deles para ir até ele.

- Leva alguns segundos, com o vídeo parado. Nada do projeto muda.
- O tempo de cada quadro é medido. Quanto dele é de cada clipe é uma estimativa.

<p align="center"><img src="../gifs/raio-x.gif" width="100%" alt="Antes: a sequência trava sem dizer por quê. Depois: uma lista do que mais pesa, e um clique leva até o clipe"></p>

### Pequenos ajustes

Coisas simples, que fazem falta quando não estão lá.

#### Solo nas faixas de vídeo

Um **S** ao lado do olho, como no áudio: mostra só aquela faixa. Dá para somar outras, e tirar o último S devolve tudo como estava.

<p align="center"><img src="../gifs/solo-de-video.gif" width="100%" alt="Antes: esconder uma faixa por vez. Depois: um S mostra só aquela faixa"></p>

#### Arrastar nas faixas

Aperte o botão de uma faixa e puxe: as outras ficam iguais. Vale para olho, cadeado, faixa alvo, sync, M e S.

<p align="center"><img src="../gifs/arrastar-nas-faixas.gif" width="100%" alt="Antes: um clique para cada faixa. Depois: aperte no primeiro e puxe até o último"></p>

#### Arrastar com o botão do meio

Segure o botão do meio e puxe a timeline com a mão.

<p align="center"><img src="../gifs/arrastar-no-meio.gif" width="100%" alt="Antes: o botão do meio não faz nada. Depois: ele arrasta a timeline"></p>

#### Agulha no clique

Clique num clipe ou num vazio, e a agulha vai até ali. Com o ímã da timeline ligado (S), ela gruda no corte mais perto.

<p align="center"><img src="../gifs/agulha-no-clique.gif" width="100%" alt="Antes: a agulha fica onde estava. Depois: ela vai para o clique"></p>

#### Quadro a quadro na roda

**Shift + roda** com o mouse no monitor: cada giro anda um quadro.

<p align="center"><img src="../gifs/quadro-a-quadro.gif" width="100%" alt="Antes: Shift e roda no monitor não andam o vídeo. Depois: um quadro por giro"></p>

#### Timeline leve

Em sequência pesada, a timeline para junto com a sua mão, em vez de continuar andando sozinha.

<p align="center"><img src="../gifs/timeline-leve.gif" width="100%" alt="Antes: os giros da roda fazem fila. Depois: a timeline para junto com a mão"></p>

#### Cor automática

Texto, nest, ajuste, imagem, vídeo e áudio, cada um com a sua cor. O que entra no projeto já vem colorido; na timeline, use Colorir por tipo no botão direito.

<p align="center"><img src="../gifs/cor-automatica.gif" width="100%" alt="Antes: todos os clipes da mesma cor. Depois: cada tipo com a sua cor"></p>

#### Ícones nas faixas

Cada faixa da timeline ganha um ícone do que tem dentro. No vídeo: vídeo, imagem, texto, camada de ajuste, nest e legenda. No áudio: voz, música, efeito sonoro e som em geral.

- No áudio, o tipo sai do nome da faixa, da pasta ou do arquivo, e da duração. Na dúvida, o ícone é o de som em geral.
- Clique no ícone para escolher outro. A escolha fica guardada para aquela sequência, só no seu PC.
- Faixa vazia fica sem ícone. Com duas timelines lado a lado, os ícones somem.

<p align="center"><img src="../gifs/icones-nas-faixas.gif" width="100%" alt="Antes: só V1, V2, A1. Depois: um ícone diz o que tem em cada faixa"></p>

#### Selos do Parent

Cada clipe ligado pelo Parent ganha um selo na timeline. O filho mostra o nome do pai, e o pai mostra quantos filhos tem.

- A mesma cor é a mesma família. Vermelho é um filho que perdeu o pai.
- Como o Parent, precisa do Premiere 25.6 ou mais novo. Nos anteriores o mod não mostra nada.
- Enquanto você rola ou arrasta, os selos somem, e voltam quando a timeline para.

<p align="center"><img src="../gifs/selos-do-parent.gif" width="100%" alt="Antes: não dá para saber quem segue quem. Depois: um selo em cada clipe diz o pai, ou quantos filhos ele tem"></p>

#### Memória leve

Desfaz na hora a limpeza de RAM que faz o Premiere engasgar, e adormece o que está parado.

<p align="center"><img src="../gifs/memoria-leve.gif" width="100%" alt="Antes: o Premiere volta engasgando. Depois: a memória volta na hora"></p>

## De outros autores

#### MultiCam Switch, por [GPiason (@GuiPiason)](https://x.com/GuiPiason)

Gravou jogo, câmera e live no mesmo MP4, cada um numa faixa de vídeo? Selecione um corte na timeline e troque de câmera com um clique ou atalho.

- É uma extensão à parte, de código aberto (GPL-3.0): [GPiason/MultiCam-Switch](https://github.com/GPiason/MultiCam-Switch). O PrimeMod baixa e abre o instalador do autor.
- Precisa do Premiere 26 ou mais novo. Na primeira vez, o instalador baixa mais 258 MB.
- Efeitos aplicados direto no corte podem mudar na troca. Para zoom, o autor recomenda camada de ajuste.

## Faça parte

Tem uma ideia, achou um problema ou quer fazer um mod? [CONTRIBUTING.md](../../CONTRIBUTING.md) mostra o caminho. Um mod novo é uma pasta só, e começa com `node novo-mod.mjs "Nome do mod"`.

## Para quem desenvolve

- [LEIA.md](../../LEIA.md): como funciona, como montar, como testar e o que falta provar.
- [mods/LEIA.md](../../mods/LEIA.md): como fazer um mod novo.
- `node docs/gifs/gerar.mjs [nome…]` refaz os GIFs a partir das cenas de `docs/gifs/cenas.js` e `js/demo/demo.js`. `--fotos <pasta>` salva só alguns quadros, para conferir antes.

## Licença e créditos

A licença está em [LICENCA](../../LICENCA). O que veio de outros projetos, como a Sinuosa e o Timeline Tweaks, e o crédito do MultiCam Switch, está em [AVISOS.md](../../AVISOS.md).

### Inspirado em

- [Better Premiere](https://plugins.noaeditor.pro/), por [noa (@noaeditor)](https://x.com/noaeditor)
- [Zen Mods](https://zengane.gumroad.com/l/zenmods), por [Zengane (@Zengane_)](https://x.com/Zengane_)
- [Timeline Tweaks](https://github.com/mechugo/timeline-tweaks), por [Hugo Mec (@hugoeditor_)](https://x.com/hugoeditor_)
- [Sinuosa](https://github.com/FelyxArk/sinuosa), por [Felix (@Felyxeditor)](https://x.com/Felyxeditor)
