// O Puppet na placa, nos quadros que o Premiere já tem lá. Recebe o contexto e a fila dele.
#pragma once
#include "args.h"
#include "malha.h"
namespace pupgpu {
enum class Api { Cuda, OpenCL, DirectX };
struct Placa { Api api; void* contexto; void* aparelho; void* fila; void (*purgar)(void* quem, size_t bytes) = nullptr; void* quem = nullptr; }; // purgar: o Premiere solta memória da placa
bool pode(Api api);
bool carregar(const Placa& p); // põe os kernels na placa. false = ela não vai conseguir desenhar
PupArgs argumentos(int inW, int inH, int srcPitch, bool meia);
// Lê a silhueta. É o único momento em que a CPU espera a placa.
bool lerSilhueta(const Placa& p, PupArgs a, void* src, pup::Silhueta& s);
// Deforma. src e dst são quadros diferentes. Em CUDA e OpenCL só põe na fila.
bool desenhar(const Placa& p, PupArgs a, const pup::Desenho& d, void* src, void* dst);
bool copiar(const Placa& p, PupArgs a, void* src, void* dst); // a.ox, a.oy, a.outW, a.outH, a.dstPitch
void esperar(const Placa& p);
void soltar(); // o Premiere desligou a placa
}
