// O desenho na CPU: a mesma conta de kernel.h, para o Premiere sem placa e para conferir a placa.
#pragma once
#include "malha.h"
namespace pup {
// Quadro de 4 canais. alfa = posição do alfa no pixel (3 em BGRA, 0 em ARGB).
struct Quadro { void* dados; int passo; int larg, alt; bool flutua; int alfa; };
void lerSilhueta(const Quadro& q, Silhueta& s);
void desenhar(const Desenho& d, const Quadro& in, const Quadro& out);
void copiar(const Quadro& in, const Quadro& out, int ox, int oy);
void encerrar(); // solta as threads
}
