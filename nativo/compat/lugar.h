// O lugar de um pedaço de painel do Premiere (lista de efeitos, área dos keyframes) na janela dele, no Premiere de um arquivo só (26.3 em diante).
//
// Lá as funções não têm nome, e o campo muda de endereço: 0x4EC no 26.5 e 0x524 no 27.0.1. Com o endereço fixo, tudo que mora no
// Effect Controls ficava mudo no 26.5, com o mod dizendo "ligado". A função que devolve o lugar está na mesma posição da tabela, e o
// código dela é igual byte por byte nas duas: só vale se for esse código, senão quem chama fica com o endereço de antes.
#pragma once
#include <cstring>

namespace lugar {

// (o painel, quatro inteiros: esquerda, topo, largura, altura)
using Funcao = void* (*)(const void*, int*);
constexpr unsigned kNaTabela = 7;  // a 9 tem o mesmo tamanho, mas a posição vem zerada
constexpr int kAntes = 0x524;  // sem a função, o endereço medido no 27.0.1
inline Funcao achar(void* (*virtual_)(const char*, unsigned, unsigned)) {
    static const unsigned char codigo[] = {0x40, 0x53, 0x48, 0x83, 0xec, 0x30, 0x48, 0x8b, 0x49, 0x40, 0x33, 0xc0, 0x48, 0x89, 0x02, 0x48, 0x8b, 0xda, 0x48, 0x89, 0x42, 0x08,
                                           0x48, 0x85, 0xc9, 0x74, 0x15, 0x41, 0xb0, 0x01, 0x48, 0x8d, 0x54, 0x24, 0x20, 0xe8};
    void* f = virtual_("EffectControlsListView@HandlerEffectControls@@", 8, kNaTabela);
    return f && !memcmp(f, codigo, sizeof codigo) ? (Funcao)f : nullptr;
}

}  // namespace lugar
