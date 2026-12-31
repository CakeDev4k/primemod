// Prévia desenhada na linha de um menu. Quem põe o item aponta o dwItemData dele para uma ThPrevia; o mod Menus, quando
// desenha o menu, pede a imagem. Sem o Menus ligado, o Windows ignora o dwItemData e o menu fica como sempre.
// A ThPrevia tem de viver enquanto o menu estiver aberto.
#pragma once
#include <windows.h>
#include <stdint.h>
#include <string.h>
struct ThPrevia {
    char marca[16];         // kThPrevia
    int larg, alt;          // em pontos de 96 dpi; a altura pode vir menor, se a linha for baixa
    // px: larg x alt pontos BGRA premultiplicados, de cima para baixo. seg: tempo desde que o mouse chegou; negativo, parada. Em 0 a imagem deve ser a da parada: o mouse acabou de chegar.
    bool (*desenhar)(UINT comando, uint32_t* px, int larg, int alt, double seg, COLORREF tinta);
};
constexpr char kThPrevia[16] = "ThMenuPrevia-01";
inline const ThPrevia* thPrevia(ULONG_PTR dado) {
    MEMORY_BASIC_INFORMATION m;
    const auto* p = (const ThPrevia*)dado;
    if (dado < 0x10000 || dado % alignof(ThPrevia) || !VirtualQuery(p, &m, sizeof m) || m.State != MEM_COMMIT || (m.Protect & (PAGE_NOACCESS | PAGE_GUARD))) return nullptr;
    if (dado + sizeof(ThPrevia) > (ULONG_PTR)m.BaseAddress + m.RegionSize || memcmp(p->marca, kThPrevia, sizeof kThPrevia)) return nullptr;
    return p->desenhar && p->larg > 0 && p->larg <= 400 && p->alt > 0 && p->alt <= 200 ? p : nullptr;
}
