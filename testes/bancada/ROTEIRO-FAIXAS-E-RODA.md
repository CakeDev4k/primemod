# Roteiro: Arrastar nas faixas e Juntar giros da roda

Provas à mão no Premiere 27.0.1, no Windows. A parte A não precisa de mais nada; a B usa Python com `numpy` e o `ffmpeg`.

## Antes de começar

1. Feche o seu projeto. Nada aqui é para rodar num projeto de cliente.
2. No painel Mods, confira que **Arrastar nas faixas** e **Timeline leve** estão ligados, a Timeline leve em modo **Rápido**.
3. Anote falhas assim: número do passo, o que apareceu na tela e a hora.

**Pare tudo se** o Premiere fechar sozinho. Reabra, não religue o mod e anote o que o painel mostra nas quedas.

---

## Parte A: Arrastar nas faixas

### Preparar

1. Abra `testes/bancada/projeto/teste-parent.prproj`.
2. Crie uma sequência nova e, em **Sequence > Add Tracks**, deixe pelo menos **5 faixas de vídeo e 5 de áudio**.
3. Deixe os botões das faixas na ordem de fábrica. As colunas, da esquerda para a direita, depois do V1/A1 de origem:
   **cadeado, faixa alvo, sync, olho (ou M no áudio), S**.

"Arrastar" quer dizer: apertar o botão da primeira faixa, puxar pela mesma coluna sem soltar e só então soltar.

### Provas

| # | Faça | Tem de acontecer |
|---|---|---|
| A1 | Um clique simples no olho da V1, e outro para voltar | Só a V1 muda, como sempre |
| A2 | Arraste no olho, da V1 à V4 | As quatro apagam |
| A3 | Arraste de volta, da V4 à V1 | As quatro acendem |
| A4 | Apague só o olho da V2. Arraste da V1 à V4 | Todas terminam apagadas. A V2 **não** acende |
| A5 | Arraste no **cadeado**, da V1 à V4, e repita para soltar | As quatro travam, depois destravam |
| A6 | Arraste na **faixa alvo**, da V1 à V4, e repita | As quatro ficam iguais à primeira |
| A7 | Arraste no **sync**, da V1 à V4, e repita | As quatro ficam iguais à primeira |
| A8 | Arraste no **M**, da A1 à A4, e repita | As quatro ficam iguais à primeira |
| A9 | Arraste no **S**, da A1 à A4, e repita | As quatro ficam iguais à primeira. O microfone não liga |
| A10 | Arraste no **cadeado** da V2 até a A2, passando pela divisória | Muda no vídeo e no áudio |
| A11 | Arraste no **olho** da V2 até a A2 | Muda só no vídeo; o M do áudio fica como estava |
| A12 | Arraste no olho da V1 à V5 o mais rápido que conseguir | Nenhuma faixa fica para trás |
| A13 | Puxe da V1 à V4, volte até a V2 e solte | As quatro ficam mudadas; voltar não desfaz |
| A14 | Puxe da V1 à V2, aperte **Esc** ainda segurando, siga até a V5 e solte | Só mudam as faixas já alcançadas até o Esc |
| A15 | Clique num olho com **Shift** | O "todas de uma vez" do próprio Premiere continua igual |
| A16 | Aumente a altura da V2 e da V3 e repita A2 e A3 | Mesmo resultado |
| A17 | Desligue o **Tema** no painel, repita A2, A5 e A8, e religue | Mesmo resultado nas cores do Premiere |

**A18, desfazer:** com tudo aceso, faça A2 e aperte Ctrl+Z até os quatro olhos voltarem. Anote **quantas vezes** foram precisas.
Não há resposta certa: o esperado é uma por faixa, ou nenhuma se o Premiere não contar esse botão.

### Conferir pelo registro

O mod anota cada uso em `%LOCALAPPDATA%\ThresholdMods\faixas.txt`. Leia **antes de reabrir o Premiere**: no primeiro uso
seguinte, o arquivo começa do zero. Ele para em 600 linhas.

| Linha | Quer dizer |
|---|---|
| `apertou coluna N` | Reconheceu o botão. 0 cadeado, 1 alvo, 2 sync, 3 olho ou M, 4 S |
| `primeira faixa ficou X (era Y)` | Leu o estado que vale para as outras |
| `clique em y …` | Mudou uma faixa. Uma linha por faixa mudada além da primeira |
| `desisti: …` | **Falha:** não conseguiu ler a primeira faixa |

Arrastou e não apareceu nenhum `apertou`? O mod não reconheceu os botões: tire uma foto da coluna.

**Passou se** A1 a A17 deram o esperado e não há `desisti`.

---

## Parte B: Juntar giros da roda

O que se quer saber: com a timeline pesada, ela para de andar mais cedo depois que a mão para, **e termina no mesmo lugar**.

### Preparar

1. No PowerShell, na pasta `modspremiere`, gere as sequências de teste:

   ```powershell
   python ..\medidor-timeline\cenarios.py "$HOME\Documents\teste-parent-roda"
   ```

2. No Premiere, crie um projeto chamado `teste-parent-roda` nessa pasta e importe `vid-2000.xml`.
3. Abra a sequência **medidor vid-2000** e espere terminar o que estiver carregando.
4. Ajuste o zoom para ver muitos clipes ao mesmo tempo, com espaço para rolar.

### B1. Medir

O medidor manda os giros direto para a timeline, sem usar o seu mouse. Não toque no Premiere enquanto ele roda.
O Premiere precisa estar em inglês: a timeline é achada pelo menu **Window > Timelines**.

```powershell
python ..\medidor-timeline\giros.py
```

Ele alterna sozinho com e sem juntar e, no fim, devolve a opção como estava. Leia assim:

| O que ele mostra | Bom | Ruim |
|---|---|---|
| `continuou N ms depois do último` | Menor em "juntando" | Igual ou maior |
| `N redesenhos de 30` | Menor que 30 em "juntando" | 30 nos dois: nada foi juntado |
| `sem x juntando` | Perto de `sem x sem` | Bem maior: a timeline parou em **outro lugar** |

- **30 nos dois?** A sequência não ficou pesada. Repita com `vid-8000.xml`, ou afaste mais o zoom.
- **`sem juntar` já para quase na hora?** Neste PC não há fila para juntar. Também é um resultado: anote.
- Rode **duas vezes**. Só vale o que se repetir.

### B2. Sentir na mão

| # | Faça | Tem de acontecer |
|---|---|---|
| B2a | Gire a roda rápido sobre os clipes e pare de uma vez | A timeline para logo, sem pedaço velho na tela |
| B2b | Segure **Alt**, gire rápido e pare | O zoom para logo, sem um salto que atrapalhe |
| B2c | Gire para um lado e, sem parar, para o outro | Ela muda de direção junto com a mão |
| B2d | Gire rápido e aperte **Alt** no meio do giro | O que veio antes rola, o que veio depois dá zoom |
| B2e | Desligue **Juntar giros da roda** no painel e repita B2a e B2b | Dá para comparar. Religue no fim |

### B3. A queda de 28/12

Naquele dia o Premiere caiu 4 segundos depois de religar o mod com ele aberto, e a causa não foi achada. **Deixe por último**,
com o projeto de teste salvo e nenhum outro aberto.

1. No painel, desligue a **Timeline leve** e espere 5 segundos.
2. Religue e espere **30 segundos** sem mexer.
3. Role e dê zoom por uns 10 segundos.
4. Repita mais duas vezes.

**Passou se** as três vezes foram sem queda. Isso não prova que o defeito sumiu, só que não se repetiu.
**Caiu?** Pare ali e guarde a hora e o que o painel mostra nas quedas.

---

## Resultado

| Parte | Data | Passou? | Observações |
|---|---|---|---|
| A1 a A17 | | | |
| A18: quantos Ctrl+Z | | | |
| B1, primeira vez | | | |
| B1, segunda vez | | | |
| B2 | | | |
| B3 | | | |
