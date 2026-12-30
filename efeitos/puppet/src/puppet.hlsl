// Os kernels em HLSL, para o DirectX 12. A conta é a de kernel.h.
#include "args.h"
#define RS "RootConstants(num32BitConstants=14, b0), SRV(t0), SRV(t1), UAV(u0)"
ConstantBuffer<PupArgs> A : register(b0);
ByteAddressBuffer src : register(t0);
ByteAddressBuffer dados : register(t1);
RWByteAddressBuffer dst : register(u0);
#define FN
#define PARAMS int nada_
#define PASS 0
#define ARG(f) (A.f)
#define FLOOR(v) floor(v)
#define MK4(a, b, c, d) float4((a), (b), (c), (d))
float4 ler(int i, int j) {
  const uint k = (uint)j * (uint)A.srcPitch + (uint)i;
  if (A.is16f != 0) {
    const uint2 u = src.Load2(k * 8u);
    return float4(f16tof32(u.x), f16tof32(u.x >> 16), f16tof32(u.y), f16tof32(u.y >> 16));
  }
  return asfloat(src.Load4(k * 16u));
}
#define SRC(i, j) ler((i), (j))
#define DADO(i) dados.Load(uint(i) * 4u)
#define DADOF(i) asfloat(dados.Load(uint(i) * 4u))
#include "kernel.h"
// O D3D não fixa o arredondamento do f32tof16, e há placa que trunca: fica com o vizinho mais perto.
uint meia(float v) {
  const uint h = f32tof16(v);
  const float e = abs(v - f16tof32(h)), up = abs(v - f16tof32(h + 1)), dn = abs(v - f16tof32(h - 1));
  if (up < e || (up == e && (h & 1))) return h + 1;
  if (dn < e || (dn == e && (h & 1))) return h - 1;
  return h;
}
[RootSignature(RS)] [numthreads(PUP_BLOCO, PUP_BLOCO, 1)]
void PupDeforma(uint3 g : SV_GroupID, uint3 l : SV_GroupThreadID) {
  const int x = (int)(g.x * PUP_BLOCO + l.x), y = (int)(g.y * PUP_BLOCO + l.y);
  if (x >= A.outW || y >= A.outH) return;
  const float4 c = pupPixel(PASS, x, y);
  const uint o = (uint)y * (uint)A.dstPitch + (uint)x;
  if (A.is16f != 0) dst.Store2(o * 8u, uint2(meia(c.x) | (meia(c.y) << 16), meia(c.z) | (meia(c.w) << 16)));
  else dst.Store4(o * 16u, asuint(c));
}
[RootSignature(RS)] [numthreads(PUP_BLOCO, PUP_BLOCO, 1)]
void PupSilhueta(uint3 g : SV_GroupID, uint3 l : SV_GroupThreadID) {
  const int x = (int)(g.x * PUP_BLOCO + l.x), y = (int)(g.y * PUP_BLOCO + l.y);
  if (x >= A.outW || y >= A.outH) return;
  dst.Store((uint)(y * A.outW + x) * 4u, (uint)pupCasa(PASS, x, y));
}
