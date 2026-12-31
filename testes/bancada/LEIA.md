# Bancada do Parenting (Premiere de verdade)

Só para quem mexe no projeto: os testes comuns, em `testes/`, não precisam de nada disto.

Se a Ponte disser que "o script do painel não carregou", o que falta é o `JSON`: ela não o cria e depende de outra extensão tê-lo
criado antes. Abra um painel que crie e tente de novo.

Precisa de um Premiere só aberto, do 2024 em diante, da Ponte Claude (à parte; a variável `PONTE_CLAUDE` aponta para o `servidor.mjs`
dela), do gravador instalado e, para comparar imagens, de Python com Pillow. Toda chamada
confere que o projeto ativo se chama `teste-parent…`; em outro ela recusa e não mexe em nada.

**No 2020, 2024 e 2026** a Ponte Claude pode não abrir. Quem fala no lugar dela é a `ponte-cep`, escondida: ligue-a antes de abrir o
Premiere e **tire no fim**, porque é um painel a mais na memória. `TH_PREMIERE=14`, `24`, `26` ou `27` escolhe com qual falar.

```powershell
New-Item -ItemType Junction "$env:APPDATA\Adobe\CEP\extensions\com.threshold.bancada" -Target "$PWD\testes\bancada\ponte-cep"
(Get-Item "$env:APPDATA\Adobe\CEP\extensions\com.threshold.bancada").Delete()
```

**Tamanho da janela:** pelo menos 1800 x 1100. Numa mais baixa a timeline mostra três faixas, o botão do Puppet some da coluna e as provas
falham sem defeito nenhum. O mouse da pessoa em cima da janela também estraga cliques simulados.

**Para rodar as principais de uma vez:** `node testar-premiere.mjs`, na raiz. Com `--mudou`, só as do que mudou desde que passaram, mais
a `versao`; mexer em `nativo/`, `js/` ou `jsx/` roda todas. Ele não vê um mod atrapalhando outro: antes de publicar, rode sem ele.
Prova nova entra em `PROVAS` e em `USA`.

**Antes de culpar um mod:** deixe o mouse fora da janela do Premiere (ele lê a posição de verdade no meio dos cliques simulados, e clipes
andam sozinhos; o `testar-premiere.mjs` percebe e repete a prova uma vez), e repita com a DLL antiga e com o mod desligado, na mesma sessão.
O corredor também liga e desliga o que cada prova precisa (`PRECISA`) e devolve as escolhas da pessoa no fim.

- `ponte.mjs`, `base.mjs`: conversa com o Premiere e montagem da cena
- `cena.mjs [pasta com fundo.png, pai.png e filho.png]`: usa `midia/` se não disser outra; cria a sequência "Parent bancada"
- `velocidade.mjs`: tempo de ligar e refazer, por etapa
- `estabilidade.mjs`: precisão quadro a quadro, Ctrl+Z, refazer, corte, avô, 20 edições seguidas
- `grande.mjs 400`: peso de uma sequência cheia
- `congelado.mjs`: fecha e reabre o projeto de uma vez, que trava o `undoStackIndex` do QE
- `aninhar.mjs <pasta> <deixar|mover|cancelar> <trilha> <clipe[,clipe]> [abrir]`: a janela de aninhar
  de ponta a ponta, com a imagem comparada; `abrir` troca a caixinha, que fica lembrada
- `aninhar-desfaz.mjs marca|confere`: antes e depois do aninhar, conta os Ctrl+Z até a sequência inteira
  voltar igual
- `religar.mjs <pasta> <A> <B>`: na sequência ativa (de preferência a de um projeto real copiado), corta de A a B em todas
  as faixas, fecha o buraco e confere vínculos, imagem e Ctrl+Z
- `botao-atualizar.mjs <foto.png> <x> <y>`: aperta o botão do gráfico com pedaços soltos de verdade
- `tirar-parent.ps1 -acao abrir|foto|tirar|fechar`: a janela Remove Attributes
- `gestos.mjs`, `gestos.ps1`: Gestos do mouse, com o mod ligado e a timeline na tela; mede zoom e arrasto pelo tempo da agulha
- `expressoes.mjs`, `expressoes.ps1`: as expressões no Effect Controls. Alt + clique, sinal, erro, número, cor, caixinha, repetição, esticar o clipe, os keyframes apagados, sem piscar, e mexer num keyframe da pessoa, em uns 55 s.
- `icones.mjs`, `clipe.ps1`: Ícones nas faixas. O tipo de cada faixa, o ícone na altura dela, a escolha pelo menu e uma faixa criada no meio.
- `novos.mjs`, `clipe.ps1`: Cor automática, Minimapa e Miniatura; abre o menu do clipe de verdade e escolhe os itens.
  Com `--mouse` prova também a Miniatura na tela, por uns 3 s e só com ninguém usando o PC
- `quatro.mjs <alinhar|raio-x|selos|menus> <pasta>`, `clipe.ps1`: um desses mods por vez, em até uns 40 s. Liga o mod e o deixa como estava. Mexer no mouse fecha
  o menu: ela avisa e tenta de novo
- `puppet.mjs`, `puppet.ps1`: o Puppet do botão à exportação, em uns 30 s e sem mexer no mouse: criar, puxar, tirar, Ctrl+Z,
  tempo por quadro e o vídeo exportado comparado ao monitor. Precisa do efeito instalado, do `ffmpeg` e do arquivo
  `%LOCALAPPDATA%\ThresholdMods\puppet-registrar` (vazio) antes de o Premiere abrir
- `solo.mjs`, `solo.ps1`: o S das faixas de vídeo; isola, soma, tira e confere os olhos por script
- `exportar.mjs <pasta> [sequência] [segundos]`: exporta duas vezes com os mods ligados e compara com o monitor. Sem sequência, abre o
  projeto pesado, exporta e o fecha
- `versao.mjs`: o que muda de um Premiere para outro; quais mods entraram, alças, Ctrl+Z e o gráfico
- `fila.mjs`: uma prova por vez, entre todas as conversas. `ponte.mjs` entra nela sozinha; `node fila.mjs` diz quem está usando. Não
  segura quem usa as ferramentas da Ponte Claude direto
- `projeto-lido.mjs <a.prproj> [b.prproj]`: sem o Premiere, acha estrago no projeto salvo e diz o que mudou entre dois
- `projeto-pesado.mjs [--clipes 1500 --faixas 20 --keyframes 60]`: sem o Premiere, faz `projeto/teste-parent-pesado.prproj`
- `salvar.mjs`: salva, fecha, reabre e compara. A prova de um mod usa `provar()` dele, com o que fazer e como desfazer.
  O Desfazer nest já usa: `desfazer-nest.mjs midia <pasta> [caso…] --salvar`
- `reabrir.mjs`, `agente.mjs`, `historico.mjs`, `esparso.mjs`: provas avulsas

O agente aberto usa os mesmos arquivos de pedido: às vezes um cobre o outro e aparece um pico
de uns 600 ms em `uxp ler` ou `uxp gravar`. É da bancada, não do produto.

Com mais de um Premiere aberto, `TH_PREMIERE=24` escolhe em qual as provas de janela (`gestos`, `solo`, `aninhar`) mexem.
