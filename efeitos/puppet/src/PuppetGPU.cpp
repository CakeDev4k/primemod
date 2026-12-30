// O filtro de placa do Premiere: deforma direto no quadro que já está na placa, sem descer para a memória.
#include "AEConfig.h"
#include "PrSDKTypes.h"
#include "SPBasic.h"
#include "AE_Effect.h"
#include "PrSDKAESupport.h"
#include "PrGPUFilterModule.h"
#include "premiere_auto.h"

#include <chrono>

#include "gpu.h"
#include "preparo.h"

using namespace pup;
namespace {
double numero(const PrParam& p) {
  switch (p.mType) {
    case kPrParamType_Float64: return p.mFloat64;
    case kPrParamType_Float32: return p.mFloat32;
    case kPrParamType_Int32: return p.mInt32;
    case kPrParamType_Int64: return double(p.mInt64);
    case kPrParamType_Int16: return p.mInt16;
    case kPrParamType_Int8: return p.mInt8;
    case kPrParamType_Bool: return p.mBool ? 1.0 : 0.0;
    default: return 0.0;
  }
}
double agora() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

class PuppetGPU : public PrGPUFilterBase {
public:
  static prSuiteError Shutdown(piSuitesPtr, csSDK_int32) { pupgpu::soltar(); return suiteError_NoError; }

  prSuiteError Initialize(PrGPUFilterInstance* inst) override {
    PrGPUFilterBase::Initialize(inst);
    const PrGPUDeviceFramework f = mDeviceInfo.outDeviceFramework;
    if (f == PrGPUDeviceFramework_CUDA) placa_ = {pupgpu::Api::Cuda, mDeviceInfo.outContextHandle, nullptr, mDeviceInfo.outCommandQueueHandle};
    else if (f == PrGPUDeviceFramework_OpenCL) placa_ = {pupgpu::Api::OpenCL, mDeviceInfo.outContextHandle, mDeviceInfo.outDeviceHandle, mDeviceInfo.outCommandQueueHandle};
    else if (f == PrGPUDeviceFramework_DirectX) placa_ = {pupgpu::Api::DirectX, nullptr, mDeviceInfo.outDeviceHandle, mDeviceInfo.outCommandQueueHandle};
    else return suiteError_Fail;
    if (!pupgpu::pode(placa_.api)) return suiteError_Fail; // recusar aqui manda o clipe para a CPU
    // O SDK não diz se os menus contam de 0 ou de 1. Nenhum daqui tem item 0 contando de 1.
    base_ = int(numero(ler(P_FORMA, 0))) == 0 || int(numero(ler(P_MODO, 0))) == 0 ? 0 : 1;
    const int modo = menu(P_MODO);
    for (int i = 0; i < kMaxPinos; ++i) usa_[i] = numero(ler(pUsa(i), 0)) != 0;
    if (modo == MODO_CPU || (modo == MODO_AUTO && sai())) { anotar("gpu recusou: modo %d", modo); return suiteError_Fail; }
    inst->outIsRealtime = kPrTrue;
    return suiteError_NoError;
  }

  prSuiteError Render(const PrGPUFilterRenderParams* rp, const PPixHand* quadros, csSDK_size_t n, PPixHand* saida) override {
    if (n < 1 || !quadros[0]) return suiteError_Fail;
    const double t0 = agora();
    PrPixelFormat fmt = PrPixelFormat_Invalid;
    mPPixSuite->GetPixelFormat(quadros[0], &fmt);
    if (fmt != PrPixelFormat_GPU_BGRA_4444_32f && fmt != PrPixelFormat_GPU_BGRA_4444_16f) return suiteError_Fail;
    const bool meia = fmt == PrPixelFormat_GPU_BGRA_4444_16f;
    const int bpp = meia ? 8 : 16;
    prRect b = {};
    mPPixSuite->GetBounds(quadros[0], &b);
    const int w = b.right - b.left, h = b.bottom - b.top;
    if (w <= 0 || h <= 0) return suiteError_Fail;
    int passo = 0;
    void* src = memoria(quadros[0], bpp, passo);
    Pinos p;
    for (int i = 0; i < kMaxPinos; ++i) {
      if (!usa_[i]) continue;
      const PrParam a = ler(pBase(i), rp->inClipTime), q = ler(pPos(i), rp->inClipTime); // de 0 a 1
      p.v[p.n++] = {float(a.mPoint.x * w), float(a.mPoint.y * h), float(q.mPoint.x * w), float(q.mPoint.y * h)};
    }
    PupArgs a = pupgpu::argumentos(w, h, passo, meia);
    std::shared_ptr<const Pronta> c;
    double t1 = t0, t2 = t0;
    if (!parado(p)) {
      Silhueta s;
      if (menu(P_FORMA) == FORMA_QUADRO) { s.medir(w, h); s.encher(); }
      else if (!pupgpu::lerSilhueta(placa_, a, src, s)) return suiteError_Fail;
      t1 = agora();
      c = preparar(s, p, int(numero(ler(P_DENSIDADE, 0))));
      t2 = agora();
    }
    // O que a pose joga para fora do clipe precisa de um quadro maior: o da sequência, com o clipe no centro
    // (premiere_auto.h conta o que o Premiere deixa).
    const int rw = rp->inRenderWidth > 0 ? int(rp->inRenderWidth) : w, rh = rp->inRenderHeight > 0 ? int(rp->inRenderHeight) : h;
    const Folga f = c ? c->folga : Folga{};
    const thr::prauto::Grown g = thr::prauto::grownFrame(w, h, rw, rh, f.e, f.c, f.d, f.b);
    const int ow = g.sequence ? g.width : w, oh = g.sequence ? g.height : h, ox = g.sequence ? -g.clipX : 0, oy = g.sequence ? -g.clipY : 0;
    prFieldType campo = prFieldsNone;
    mPPix2Suite->GetFieldOrder(quadros[0], &campo);
    PPixHand alvo = g.sequence ? nullptr : *saida;
    if (alvo) {
      PrPixelFormat af = PrPixelFormat_Invalid; prRect ab = {};
      mPPixSuite->GetPixelFormat(alvo, &af); mPPixSuite->GetBounds(alvo, &ab);
      if (af != fmt || ab.right - ab.left != w || ab.bottom - ab.top != h) alvo = nullptr;
    }
    auto novo = [&](int nw, int nh) { PPixHand r = nullptr; mGPUDeviceSuite->CreateGPUPPix(mDeviceIndex, fmt, nw, nh, int(rp->inRenderPARNum), int(rp->inRenderPARDen), campo, &r); return r; };
    if (!alvo) { alvo = novo(ow, oh); if (!alvo) return suiteError_Fail; *saida = alvo; }
    int dp = 0;
    void* dst = memoria(alvo, bpp, dp);
    bool ok = true;
    a.dstPitch = dp;
    if (c) {
      const auto d = c->desenho(ow, oh, ox, oy);
      if (dst != src) ok = pupgpu::desenhar(placa_, a, *d, src, dst);
      else { // desenhar por cima da própria entrada: ela vai antes para um quadro emprestado
        PPixHand aux = novo(w, h);
        if (!aux) return suiteError_Fail;
        int ap = 0;
        void* am = memoria(aux, bpp, ap);
        PupArgs k = a; k.outW = w; k.outH = h; k.dstPitch = ap;
        ok = pupgpu::copiar(placa_, k, src, am);
        a.srcPitch = ap;
        ok = ok && pupgpu::desenhar(placa_, a, *d, am, dst);
        pupgpu::esperar(placa_); // o kernel ainda pode estar lendo o emprestado
        mPPixSuite->Dispose(aux);
      }
    } else if (dst != src) {
      a.outW = w; a.outH = h;
      ok = pupgpu::copiar(placa_, a, src, dst);
    }
    const double t3 = agora();
    anotar("gpu %d %dx%d%s -> %dx%d em %d,%d %s pinos %d p0 %.1f,%.1f silhueta %.3f pose %.3f resto %.3f total %.3f ms t=%lld %s", int(placa_.api), w, h, meia ? " 16f" : "", ow, oh, ox, oy,
           c ? "deforma" : "copia", p.n, p.n ? double(p.v[0].px) : 0, p.n ? double(p.v[0].py) : 0, t1 - t0, t2 - t1, t3 - t2, t3 - t0, static_cast<long long>(rp->inClipTime), ok ? "ok" : "FALHOU");
    return ok ? suiteError_NoError : suiteError_Fail;
  }

private:
  pupgpu::Placa placa_ = {};
  int base_ = 1;
  bool usa_[kMaxPinos] = {};

  PrParam ler(int i, PrTime t) { PrParam p = {}; mVideoSegmentSuite->GetParam(mNodeID, i - 1, t, &p); return p; } // o filtro não conta a entrada
  int menu(int i) { return int(numero(ler(i, 0))) + (1 - base_); }
  void* memoria(PPixHand q, int bpp, int& passo) {
    csSDK_int32 rb = 0; void* m = nullptr;
    mPPixSuite->GetRowBytes(q, &rb);
    mGPUDeviceSuite->GetGPUPPixData(q, &m);
    passo = rb / bpp;
    return m;
  }
  // Algum pino passa da borda de cima ou da esquerda da sequência? Ali o quadro da placa não alcança, e o
  // clipe vai para a CPU, que alcança.
  bool sai() {
    namespace pa = thr::prauto;
    const pa::Host host{mVideoSegmentSuite, mMemoryManagerSuite, mNodeID, mTimelineID};
    pa::Span span;
    bool anima[kMaxPinos] = {}, algum = false;
    for (int i = 0; i < kMaxPinos; ++i) if (usa_[i]) { algum = true; anima[i] = pa::keyframes(host, pPos(i) - 1, span); }
    pa::Sizes z;
    if (!algum || !pa::frameSizes(host, z)) return false;
    const double x = -(z.sw - z.w) / 2 / z.w, y = -(z.sh - z.h) / 2 / z.h; // a borda, na medida dos pontos
    auto fora = [&](int i, PrTime t) { const PrParam p = ler(pPos(i), t); return p.mPoint.x < x || p.mPoint.y < y; };
    for (int i = 0; i < kMaxPinos; ++i) if (usa_[i] && !anima[i] && fora(i, 0)) return true;
    if (!span.any) return false;
    return pa::sweep(span, pa::frameTicks(host), 1, 0.0, [&](PrTime t) { for (int i = 0; i < kMaxPinos; ++i) if (anima[i] && fora(i, t)) return true; return false; }) == pa::Reach::Outside;
  }
};
} // namespace
DECLARE_GPUFILTER_ENTRY(PrGPUFilterModule<PuppetGPU>)
