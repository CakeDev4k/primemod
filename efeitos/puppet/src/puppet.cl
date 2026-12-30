// Os kernels em OpenCL C. Em AMD/Intel o driver compila este texto; para a NVIDIA, a montagem o transforma
// em PTX (ferramentas/gerar.cpp). Nada de get_global_id: no PTX ele viraria um registrador que o CUDA não preenche.
#include "args.h"
#define FN inline
#define PARAMS __global const float* src, __global const uint* dados, const PupArgs A
#define PASS src, dados, A
#define ARG(f) (A.f)
#define FLOOR(v) floor(v)
#define MK4(a, b, c, d) ((float4)((a), (b), (c), (d)))
inline float4 ler(__global const float* p, int passo, int meia, int i, int j) {
  const size_t k = (size_t)j * (size_t)passo + (size_t)i;
  return meia ? vload_half4(k, (__global const half*)p) : vload4(k, p);
}
#define SRC(i, j) ler(src, A.srcPitch, A.is16f, (i), (j))
#define DADO(i) dados[(i)]
#define DADOF(i) as_float(dados[(i)])
#include "kernel.h"
__kernel void PupDeforma(__global const float* src, __global const uint* dados, __global float* dst, PupArgs A) {
  const int x = (int)get_group_id(0) * PUP_BLOCO + (int)get_local_id(0), y = (int)get_group_id(1) * PUP_BLOCO + (int)get_local_id(1);
  if (x >= A.outW || y >= A.outH) return;
  const float4 c = pupPixel(PASS, x, y);
  const size_t o = (size_t)y * (size_t)A.dstPitch + (size_t)x;
  if (A.is16f) vstore_half4_rte(c, o, (__global half*)dst);
  else vstore4(c, o, dst);
}
__kernel void PupSilhueta(__global const float* src, __global const uint* dados, __global uint* dst, PupArgs A) {
  const int x = (int)get_group_id(0) * PUP_BLOCO + (int)get_local_id(0), y = (int)get_group_id(1) * PUP_BLOCO + (int)get_local_id(1);
  if (x >= A.outW || y >= A.outH) return;
  dst[y * A.outW + x] = (uint)pupCasa(PASS, x, y);
}
