// O filtro de placa do Premiere: deforma direto no quadro que já está na placa, sem descer para a memória.
#include "AEConfig.h"
#include "PrSDKTypes.h"
#include "SPBasic.h"
#include "AE_Effect.h"
#include "PrSDKAESupport.h"
#include "PrGPUFilterModule.h"
#include "premiere_auto.h"

#include <chrono>
#include <new>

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
// A figura que se supõe para os pinos, sem ver a imagem: em volta de cada um e do que liga um ao outro.
void supor(const Pinos& p, Silhueta& s) {
  const float r2 = .0064f * float(s.maior) * float(s.maior); // 8% do lado maior: a mão além do pino do pulso
  for (int j = 0; j < s.lins; ++j)
    for (int i = 0; i < s.cols; ++i) {
      const float x = (float(i) - .5f) * s.lado(), y = (float(j) - .5f) * s.lado();
      uint8_t& tem = s.tem[size_t(j) * s.cols + i];
      for (int a = 0; a < p.n && !tem; ++a)
        for (int b = a; b < p.n && !tem; ++b) {
          const float vx = p.v[b].rx - p.v[a].rx, vy = p.v[b].ry - p.v[a].ry, wx = x - p.v[a].rx, wy = y - p.v[a].ry;
          const float t = std::clamp((wx * vx + wy * vy) / (vx * vx + vy * vy + 1e-6f), 0.f, 1.f), dx = wx - t * vx, dy = wy - t * vy;
          tem = dx * dx + dy * dy < r2;
        }
    }
}
double agora() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

class PuppetGPU : public PrGPUFilterBase {
public:
  static prSuiteError Shutdown(piSuitesPtr, csSDK_int32) { pupgpu::soltar(); return suiteError_NoError; }

  // Uma exceção que saísse daqui para o Premiere o derrubaria.
  prSuiteError Initialize(PrGPUFilterInstance* inst) override try {
    PrGPUFilterBase::Initialize(inst);
    const PrGPUDeviceFramework f = mDeviceInfo.outDeviceFramework;
    if (f == PrGPUDeviceFramework_CUDA) placa_ = {pupgpu::Api::Cuda, mDeviceInfo.outContextHandle, nullptr, mDeviceInfo.outCommandQueueHandle};
    else if (f == PrGPUDeviceFramework_OpenCL) placa_ = {pupgpu::Api::OpenCL, mDeviceInfo.outContextHandle, mDeviceInfo.outDeviceHandle, mDeviceInfo.outCommandQueueHandle};
    else if (f == PrGPUDeviceFramework_DirectX) placa_ = {pupgpu::Api::DirectX, nullptr, mDeviceInfo.outDeviceHandle, mDeviceInfo.outCommandQueueHandle};
    else return suiteError_Fail;
    placa_.purgar = purgar; placa_.quem = this;
    if (!pupgpu::pode(placa_.api)) return suiteError_Fail; // recusar aqui manda o clipe para a CPU
    // O SDK não diz se os menus contam de 0 ou de 1. O Premiere conta de 0 (visto no registro do Wave Prime e nas provas daqui, que põem
    // 2 para CPU). De 1, só se vier um valor que contando de 0 não existe: a adivinhação de antes lia "Whole Frame" + "CPU" como GPU.
    base_ = int(numero(ler(P_FORMA, 0))) == 2 || int(numero(ler(P_MODO, 0))) == 3 ? 1 : 0;
    const int modo = menu(P_MODO);
    for (int i = 0; i < kMaxPinos; ++i) usa_[i] = numero(ler(pUsa(i), 0)) != 0;
    if (modo == MODO_CPU || (modo == MODO_AUTO && sai())) { anotar("gpu recusou: modo %d", modo); return suiteError_Fail; }
    // Os kernels vão para a placa já. Só no Render, uma placa que os recusasse fazia o clipe sumir: lá não há volta para a CPU.
    if (!pupgpu::carregar(placa_)) { anotar("gpu recusou: os kernels nao carregam"); return suiteError_Fail; }
    inst->outIsRealtime = kPrTrue;
    return suiteError_NoError;
  } catch (const std::bad_alloc&) { return suiteError_OutOfMemory; } catch (...) { return suiteError_Fail; }

  prSuiteError Render(const PrGPUFilterRenderParams* rp, const PPixHand* quadros, csSDK_size_t n, PPixHand* saida) override try {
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
    auto novo = [&](int nw, int nh) {
      PPixHand r = nullptr;
      for (int vez = 0; vez < 2 && !r; ++vez) {
        if (vez) purgar(this, size_t(nw) * nh * bpp);
        if (mGPUDeviceSuite->CreateGPUPPix(mDeviceIndex, fmt, nw, nh, int(rp->inRenderPARNum), int(rp->inRenderPARDen), campo, &r) != suiteError_NoError) r = nullptr;
      }
      return r;
    };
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
  } catch (const std::bad_alloc&) { return suiteError_OutOfMemory; } catch (...) { return suiteError_Fail; }

private:
  pupgpu::Placa placa_ = {};
  int base_ = 0;
  bool usa_[kMaxPinos] = {};

  PrParam ler(int i, PrTime t) { PrParam p = {}; mVideoSegmentSuite->GetParam(mNodeID, i - 1, t, &p); return p; } // o filtro não conta a entrada
  static void purgar(void* eu, size_t bytes) {
    auto* p = static_cast<PuppetGPU*>(eu);
    size_t solto = 0;
    if (p->mGPUDeviceSuite->PurgeDeviceMemory) p->mGPUDeviceSuite->PurgeDeviceMemory(p->mDeviceIndex, bytes, &solto);
    anotar("gpu sem memoria: pediu %zu KB, o Premiere soltou %zu KB", bytes >> 10, solto >> 10);
  }
  int menu(int i) { return int(numero(ler(i, 0))) + (1 - base_); }
  void* memoria(PPixHand q, int bpp, int& passo) {
    csSDK_int32 rb = 0; void* m = nullptr;
    mPPixSuite->GetRowBytes(q, &rb);
    mGPUDeviceSuite->GetGPUPPixData(q, &m);
    passo = rb / bpp;
    return m;
  }
  // A pose leva a imagem aonde o quadro da placa não alcança? Ele vai da borda de cima e da esquerda da sequência em diante; de um clipe
  // maior que ela, só o próprio clipe. O que passa sai cortado, e a CPU alcança.
  // Aqui não há imagem para olhar. Olhar só os pinos perdia quase todo corte: a mão vai além do pino do pulso. Então quem se dobra é uma
  // figura suposta, numa malha grossa: o quadro inteiro em "Whole Frame", ou o que há em volta dos pinos.
  bool sai() {
    namespace pa = thr::prauto;
    const pa::Host host{mVideoSegmentSuite, mMemoryManagerSuite, mNodeID, mTimelineID};
    pa::Span span;
    int qual[kMaxPinos] = {};
    bool anima[kMaxPinos] = {};
    Pinos p;
    pa::Sizes z;
    for (int i = 0; i < kMaxPinos; ++i) if (usa_[i]) { qual[p.n] = i; anima[p.n++] = pa::keyframes(host, pPos(i) - 1, span); }
    if (!p.n || !pa::frameSizes(host, z)) return false;
    const int w = std::max(1, int(z.w)), h = std::max(1, int(z.h));
    for (int k = 0; k < p.n; ++k) { const PrParam a = ler(pBase(qual[k]), 0), q = ler(pPos(qual[k]), 0); p.v[k] = {float(a.mPoint.x * w), float(a.mPoint.y * h), float(q.mPoint.x * w), float(q.mPoint.y * h)}; }
    Silhueta s;
    s.medir(w, h);
    if (menu(P_FORMA) == FORMA_QUADRO) s.encher(); else supor(p, s);
    const auto m = Malha::criar(s, p, 12);
    if (!m) return false;
    const float perto = .003f * float(s.maior);
    const bool cabe = z.sw > z.w - 1 && z.sh > z.h - 1;
    const float x0 = -perto - (cabe ? float(z.sw - z.w) / 2 : 0), y0 = -perto - (cabe ? float(z.sh - z.h) / 2 : 0), x1 = cabe ? 1e9f : float(w) + perto, y1 = cabe ? 1e9f : float(h) + perto;
    auto fora = [&](float x, float y) { return x < x0 || y < y0 || x > x1 || y > y1; };
    // As poses do trecho com keyframe, sem repetir as que quase não andam. Os pinos se conferem em todas.
    std::vector<Pinos> poses;
    const auto r = pa::sweep(span, pa::frameTicks(host), 1, 0.0, [&](PrTime t) {
      float andou = poses.empty() ? 1e9f : 0;
      for (int k = 0; k < p.n; ++k) {
        if (anima[k]) { const PrParam q = ler(pPos(qual[k]), t); p.v[k].px = float(q.mPoint.x * w); p.v[k].py = float(q.mPoint.y * h); }
        if (fora(p.v[k].px, p.v[k].py)) return true;
        if (!poses.empty()) andou = std::max({andou, std::fabs(p.v[k].px - poses.back().v[k].px), std::fabs(p.v[k].py - poses.back().v[k].py)});
      }
      if (andou > perto) poses.push_back(p);
      return false;
    });
    if (r != pa::Reach::Inside) return true; // passa, ou são keyframes demais para conferir
    // A malha, em até 120 delas: o Premiere refaz o filtro a cada mudança, e um clipe longo não pode segurar o arrasto. Sem as threads do
    // pool: quem as encerra é o lado da CPU, e este filtro pode ser chamado depois.
    std::vector<float> x, y;
    const size_t passo = poses.size() / 120 + 1;
    for (size_t k = 0; k < poses.size(); k += passo) {
      if (parado(poses[k])) continue;
      m->pose(poses[k], x, y);
      for (size_t v = 0; v < x.size(); ++v) if (fora(x[v], y[v])) return true;
    }
    return false;
  }
};
} // namespace
DECLARE_GPUFILTER_ENTRY(PrGPUFilterModule<PuppetGPU>)
