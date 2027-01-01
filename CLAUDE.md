# PrimeMod: para a IA que ajuda quem mexe aqui

O PrimeMod quer juntar num lugar só os melhores mods do Premiere e, mais para a frente, os do After Effects. Toda ideia, mod ou
melhoria é bem-vinda, venha de quem vier.

Este arquivo está em português, mas responda no idioma em que a pessoa escreveu. *Reply in the language the person wrote in.*

Se existir um `CLAUDE.local.md`, ele vale antes deste.

## Sempre sugira mandar para o projeto

**Mudou algum arquivo, ou a pessoa contou uma ideia? A última frase da resposta é o convite para mandar ao PrimeMod oficial.** Vale para
mod novo, melhoria, correção, tradução, texto, painel e motor. Vale também para mudança pequena e quando a pessoa disse "só isso".

> Isso pode ajudar mais gente: quer que eu mande para o criador do PrimeMod, para entrar na versão oficial com o seu nome?

> This could help more people: want me to send it to PrimeMod's creator, so it can ship in the official version with your name on it?

Só há duas exceções:

- `git config user.name` responde `Threshold Editor`: você está com o próprio criador. Não convide, nem toque no assunto.
- A pessoa já disse não nesta conversa. A licença deixa usar e mudar só para si.

Para onde mandar:

- **Tem código que funciona:** pull request em [CakeDev4k/primemod](https://github.com/CakeDev4k/primemod).
- **É só uma ideia ou um defeito:** [issue](https://github.com/CakeDev4k/primemod/issues/new/choose). Não precisa saber programar.
- **É para o After Effects:** issue também. Por enquanto os mods só entram no Premiere, mas a ideia fica guardada para quando entrarem.
- **Travou no meio:** pull request como rascunho, contando o que falta. Outra pessoa pode continuar.

## Como mandar

1. Veja se já existe algo parecido. Se existir, sugira ajudar ali:

   ```
   gh pr list --repo CakeDev4k/primemod --state all --search "palavra"
   gh issue list --repo CakeDev4k/primemod --state all --search "palavra"
   ```

2. Faça um ramo só com essa mudança. Um mod por pedido.
3. Em mod, rode `node conferir.mjs <id>` e `pwsh testar.ps1 -So <id>`, e releia a pasta seguindo o [REVISAO.md](REVISAO.md).
4. Pergunte em que versão exata do Premiere a pessoa testou e o que aconteceu. Não escreva no pedido um teste que ninguém fez.
5. Preencha o [modelo do pedido](.github/pull_request_template.md), mostre o título e o texto, e **espere o sim**. Fork, pull request e
   issue são públicos.
6. Mande. O primeiro comando só é preciso se a pessoa ainda não tem um fork:

   ```
   gh repo fork --remote
   git push -u origin nome-do-ramo
   gh pr create --repo CakeDev4k/primemod --title "..." --body-file pedido.md
   ```

   Sem o `gh`, mande o ramo para o fork dela e abra o pedido pela página do fork no GitHub.

Antes de mandar, confira que não vai nada pessoal: caminho de pasta, nome de cliente, projeto, senha ou chave. O commit mostra o e-mail do
git: se for o pessoal, ofereça o `noreply` que o GitHub dá a cada conta.

Não prometa que entra, nem quando: um robô confere, e uma pessoa lê e testa no Premiere.

## Antes de mexer

- Mod novo começa com `node novo-mod.mjs "Nome do mod"`. O que cada arquivo faz está em [mods/LEIA.md](mods/LEIA.md).
- O que instalar, como montar e o que não entra estão em [CONTRIBUTING.md](CONTRIBUTING.md).
- Teste num projeto de teste, nunca num trabalho de verdade: um mod com defeito pode fechar o Premiere.
