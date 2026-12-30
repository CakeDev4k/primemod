# Bancada do Parenting (Premiere de verdade)

Só para quem mexe no projeto: os testes comuns, em `testes/`, não precisam de nada disto.

Precisa de um Premiere só aberto, do 2024 em diante, da Ponte Claude (à parte; a variável `PONTE_CLAUDE` aponta para o `servidor.mjs`
dela), do gravador instalado e, para comparar imagens, de Python com Pillow. Toda chamada
confere que o projeto ativo se chama `teste-parent…`; em outro ela recusa e não mexe em nada.

**Para rodar as principais de uma vez:** `node testar-premiere.mjs`, na raiz.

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
- `icones.mjs`, `clipe.ps1`: Ícones nas faixas. O tipo de cada faixa, o ícone na altura dela, a escolha pelo menu e uma faixa criada no meio.
- `puppet.mjs`, `puppet.ps1`: o Puppet do botão à exportação, em uns 30 s e sem mexer no mouse: criar, puxar, tirar, Ctrl+Z,
  tempo por quadro e o vídeo exportado comparado ao monitor. Precisa do efeito instalado, do `ffmpeg` e do arquivo
  `%LOCALAPPDATA%\ThresholdMods\puppet-registrar` (vazio) antes de o Premiere abrir
- `solo.mjs`, `solo.ps1`: o S das faixas de vídeo; isola, soma, tira e confere os olhos por script
- `versao.mjs`: o que muda de um Premiere para outro; quais mods entraram, alças, Ctrl+Z e o gráfico
- `reabrir.mjs`, `agente.mjs`, `historico.mjs`, `esparso.mjs`: provas avulsas

O agente aberto usa os mesmos arquivos de pedido: às vezes um cobre o outro e aparece um pico
de uns 600 ms em `uxp ler` ou `uxp gravar`. É da bancada, não do produto.

Com mais de um Premiere aberto, `TH_PREMIERE=24` escolhe em qual as provas de janela (`gestos`, `solo`, `aninhar`) mexem.
