// Mora com o Curvas, e não em nativo/compat: o que está lá entra em todos os mods, e mudar obriga a montar e lançar todos de novo.
#pragma once
#include <cstring>
#include "../../nativo/compat/lugar.h"

// Quantos pontos da tela vale um ponto dessas medidas. O Premiere guarda o painel na medida de 100% e multiplica ao desenhar: a 125% ele
// diz que a lista começa em 5,35 e ela está em 6,44; a 80% ela nem cabe na janela. O topo, a altura e a rolagem das linhas também são assim.
// A função do lugar pergunta ao painel onde ele está, em pontos da tela, e divide pela escala que vem junto. A pergunta é a primeira
// chamada de tabela do miolo dela, e é a mesma do 14.9 ao 27.0.1; só muda a posição na tabela. Código que não for esse: fica 1, como antes.
inline float escalaDoPainel(const void* painel, lugar::Funcao f) {
    static lugar::Funcao de = nullptr;
    static int no = 0, pergunta = -1;
    if (!f) return 1;
    if (f != de) {
        de = f; pergunta = -1;
        static const unsigned char comeco[] = {0x40, 0x53, 0x48, 0x83, 0xec, 0x30};
        auto* p = (const unsigned char*)f;
        if (memcmp(p, comeco, sizeof comeco) || p[35] != 0xe8) return 1;
        for (no = 0; const int i : {6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20}) if (p[i] == 0x48 && p[i + 1] == 0x8b && p[i + 2] == 0x49) { no = p[i + 3]; break; }
        int longe;
        memcpy(&longe, p + 36, 4);
        for (int i = 0; no && i < 80; i++) if (const auto* q = p + 40 + longe + i; q[0] == 0xff && q[1] == 0x50) { pergunta = q[2] / 8; break; }
    }
    void* quem = pergunta < 0 ? nullptr : *(void* const*)((const char*)painel + no);
    if (!quem) return 1;
    float x[4] = {};  // onde começa, e quanto aumenta, nos dois sentidos
    (*(void* (***)(void*, float*))quem)[pergunta](quem, x);
    return x[2] >= .25f && x[2] <= 8 && x[2] - x[3] < .01f && x[3] - x[2] < .01f ? x[2] : 1;
}
