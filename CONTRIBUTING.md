# Como contribuir

O PrimeMod quer juntar num lugar só os melhores mods do Premiere e, mais para a frente, os do After Effects. Fez um mod, melhorou algo
ou só teve uma ideia? Mande. Dá para ajudar de quatro jeitos:

- **Ideia ou problema:** abra uma [issue](../../issues/new/choose). Não precisa saber programar. Ideia para o After Effects também vale.
- **Melhorar um mod:** mude a pasta dele, suba a `versao` no `mod.json`, conte o que mudou em `mudou.json` e mande um pull request.
- **Melhorar o projeto:** painel, motor, tradução ou texto. Mande um pull request contando o motivo.
- **Fazer um mod novo:** é uma pasta só, e o painel a encontra sozinho. Siga abaixo.

Usa o Claude Code? Abra-o na pasta do projeto: ele lê o [CLAUDE.md](CLAUDE.md), ajuda a fazer o mod e, se você quiser, manda o pull request.

## O que instalar

Só para fazer mods, no Windows:

- [Node 22](https://nodejs.org) e [PowerShell 7](https://aka.ms/powershell)
- [Rust](https://rustup.rs), para montar o motor uma vez
- [Windhawk](https://windhawk.net), pelo compilador que vem com ele. Não precisa ficar aberto

Faça um fork, baixe para o seu PC e monte tudo uma vez. O `cargo fetch` baixa o que o motor usa:

```powershell
cargo fetch --locked --manifest-path nativo/Cargo.toml
```

```powershell
pwsh build.ps1
```

[LEIA.md](LEIA.md) explica como ligar a pasta ao Premiere.

## Um mod novo

```powershell
node novo-mod.mjs "Nome do mod"
```

Ele pergunta o autor e o resumo, e cria `mods/premiere-nome-do-mod`. Com `--script`, põe também um exemplo que conversa com a API de
script do Premiere, já com teste.

Escreva o mod no `mod.cpp`. O que cada arquivo e campo faz está em [mods/LEIA.md](mods/LEIA.md), e os outros mods servem de exemplo.
Depois, monte, reabra o Premiere e ligue o mod no painel:

```powershell
pwsh build.ps1 -So premiere-nome-do-mod
```

Use um projeto de teste, nunca um trabalho de verdade: um mod com defeito pode fechar o Premiere.

## Antes de mandar

```powershell
node conferir.mjs premiere-nome-do-mod
```

```powershell
pwsh testar.ps1 -So premiere-nome-do-mod
```

A conferência diz o que corrigir, e o que quem revisa vai olhar com calma. Aparecer ali não reprova: explique no pedido por que o mod precisa.

## O que acontece depois

1. O robô confere a pasta, monta tudo e roda os testes. O resultado aparece no pull request, em "Checks". Na primeira contribuição, alguém do
   projeto precisa liberar o robô.
2. Uma pessoa lê o código e testa no Premiere.
3. Aprovado, o mod entra na próxima versão, com o seu nome.

Um comentário no pedido diz sempre de quem é a vez. O que quem revisa olha está em [REVISAO.md](REVISAO.md).

## O que não entra

- **DLL ou EXE pronto.** Só código: quem monta e assina é o projeto.
- Mod que manda dados para fora, ou que baixa e roda código.
- Mod que contorna a licença do Premiere ou de um plugin.
- Código copiado sem licença que permita, ou sem crédito.
- Mudança fora da pasta do mod sem explicar o motivo.

Ao mandar, você aceita que o mod saia com a licença do projeto ([mods/LICENCA](mods/LICENCA)), ou com a que você puser em `licenca`.
