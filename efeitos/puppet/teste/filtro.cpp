// O filtro de placa dentro de um Premiere de mentira, com uma placa de mentira que falha quando se manda: kernel recusado, falta de
// memória, menus, e o modo Auto. Não precisa de placa nenhuma.  filtro.exe
#include "AEConfig.h"
#include "PrSDKTypes.h"
#include "SPBasic.h"
#include "AE_Effect.h"
#include "PrSDKAESupport.h"
#include "PrGPUFilterModule.h"
#include "PrSDKVideoSegmentProperties.h"
#include "PrSDKMALErrors.h"
#include "PrSDKPlugSuites.h"
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <functional>
#include <map>
#include <memory>
#include <new>
#include <string>
#include <vector>
#include "../src/args.h"
#include "../src/gpu_api.h"
#include "../src/preparo.h"
#include "cena.h"
using namespace pup;
static int g_ruim = 0;
static void certo(bool ok, const std::string& n) { std::printf("%s %s\n", ok ? "ok    " : "FALHOU", n.c_str()); g_ruim += !ok; }
static double agora() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }

// ---- a placa: a memória dela é a do teste, e os kernels são a CPU
static int g_kernelErro = 0, g_faltaKernel = 0, g_faltaMem = 0, g_faltaQuadro = 0, g_purgas = 0, g_silhuetas = 0, g_desenhos = 0; // g_falta*: quantos pedidos ainda vão falhar
static bool g_purgaResolve = true;
static std::map<unsigned long long, size_t> g_mem;
namespace gpuapi {
const OpenCL& opencl() { static OpenCL o; return o; }
const Cuda& cuda() {
  static const Cuda c = [] {
    Cuda k{}; k.ok = true;
    k.CtxGetCurrent = [](CUcontext* o) -> CUresult { *o = nullptr; return 0; };
    k.CtxPushCurrent = [](CUcontext) -> CUresult { return 0; };
    k.CtxPopCurrent = [](CUcontext*) -> CUresult { return 0; };
    k.ModuleLoadDataEx = [](CUmodule* m, const void*, unsigned, int*, void**) -> CUresult { if (g_faltaKernel > 0) { --g_faltaKernel; return 2; } *m = reinterpret_cast<CUmodule>(8); return g_kernelErro; };
    k.ModuleGetFunction = [](CUfunction* f, CUmodule, const char* n) -> CUresult { *f = reinterpret_cast<CUfunction>(intptr_t(std::strcmp(n, "PupDeforma") ? 2 : 1)); return 0; };
    k.MemAlloc = [](CUdeviceptr* p, size_t n) -> CUresult { if (g_faltaMem > 0) { --g_faltaMem; return 2; } *p = reinterpret_cast<CUdeviceptr>(std::malloc(n)); return 0; };
    k.MemFree = [](CUdeviceptr p) -> CUresult { std::free(reinterpret_cast<void*>(p)); return 0; };
    k.MemcpyHtoDAsync = [](CUdeviceptr p, const void* v, size_t n, CUstream) -> CUresult { std::memcpy(reinterpret_cast<void*>(p), v, n); g_mem[p] = n; return 0; };
    k.MemcpyDtoH = [](void* v, CUdeviceptr p, size_t n) -> CUresult { std::memcpy(v, reinterpret_cast<void*>(p), n); return 0; };
    k.StreamSynchronize = [](CUstream) -> CUresult { return 0; };
    k.EventCreate = [](CUevent* e, unsigned) -> CUresult { *e = reinterpret_cast<CUevent>(8); return 0; };
    k.EventRecord = [](CUevent, CUstream) -> CUresult { return 0; };
    k.EventQuery = [](CUevent) -> CUresult { return 0; };
    k.LaunchKernel = [](CUfunction f, unsigned, unsigned, unsigned, unsigned, unsigned, unsigned, unsigned, CUstream, void** par, void**) -> CUresult {
      const CUdeviceptr s = *static_cast<CUdeviceptr*>(par[0]), t = *static_cast<CUdeviceptr*>(par[1]), d = *static_cast<CUdeviceptr*>(par[2]); const PupArgs& a = *static_cast<PupArgs*>(par[3]);
      const Quadro in{reinterpret_cast<void*>(s), a.srcPitch * 16, a.inW, a.inH, true, 3};
      if (f == reinterpret_cast<CUfunction>(2)) { ++g_silhuetas; Silhueta q; lerSilhueta(in, q); for (size_t i = 0; i < q.tem.size(); ++i) reinterpret_cast<uint32_t*>(d)[i] = q.tem[i]; return 0; }
      const Quadro out{reinterpret_cast<void*>(d), a.dstPitch * 16, a.outW, a.outH, true, 3};
      if (a.copia) { copiar(in, out, a.ox, a.oy); return 0; }
      ++g_desenhos; Desenho k; k.larg = a.outW; k.alt = a.outH; k.bx = a.blocosX; k.by = (a.outH + kBloco - 1) / kBloco; k.triEm = uint32_t(a.triEm); k.dados.resize(g_mem[t] / 4); std::memcpy(k.dados.data(), reinterpret_cast<void*>(t), g_mem[t]); desenhar(k, in, out); return 0; };
    return k; }();
  return c;
}
} // namespace gpuapi

// ---- o Premiere
struct Quad { std::vector<float> p; int w, h; };
static std::vector<std::unique_ptr<Quad>> g_quadros;
static std::map<int, std::function<PrParam(PrTime)>> g_valor; // controle -> valor no instante
static std::map<int, std::vector<PrTime>> g_teclas;
static int g_clipe[2], g_seq[2]; static bool g_lanca = false; static intptr_t g_contexto = 1;
static const PrTime kSeg = 254016000000LL;
static prSuiteError criar(csSDK_uint32, PrPixelFormat, int w, int h, int, int, prFieldType, PPixHand* o) { if (g_faltaQuadro > 0) { --g_faltaQuadro; return suiteError_OutOfMemory; } g_quadros.push_back(std::make_unique<Quad>(Quad{std::vector<float>(size_t(w) * h * 4), w, h})); *o = reinterpret_cast<PPixHand>(g_quadros.back().get()); return suiteError_NoError; }
static prSuiteError purga(csSDK_uint32, size_t n, size_t* o) { ++g_purgas; if (g_purgaResolve) g_faltaKernel = g_faltaMem = g_faltaQuadro = 0; *o = n; return suiteError_NoError; }
static PrSDKGPUDeviceSuite g_gpu; static PrSDKPPixSuite g_px; static PrSDKPPix2Suite g_px2; static PrSDKVideoSegmentSuite g_seg; static PrSDKMemoryManagerSuite g_mm; static SPBasicSuite g_sp;
static SPErr pega(const char* n, int32_t, const void** s) { *s = !strcmp(n, kPrSDKGPUDeviceSuite) ? (void*)&g_gpu : !strcmp(n, kPrSDKPPixSuite) ? (void*)&g_px : !strcmp(n, kPrSDKPPix2Suite) ? (void*)&g_px2 : !strcmp(n, kPrSDKVideoSegmentSuite) ? (void*)&g_seg : !strcmp(n, kPrSDKMemoryManagerSuite) ? (void*)&g_mm : nullptr; return *s ? kSPNoError : 1; }
static void ligar() {
  g_sp.AcquireSuite = pega; g_sp.ReleaseSuite = [](const char*, int32_t) -> SPErr { return kSPNoError; };
  g_gpu.GetDeviceInfo = [](csSDK_uint32, csSDK_uint32, PrGPUDeviceInfo* i) -> prSuiteError { *i = {}; i->outDeviceFramework = PrGPUDeviceFramework_CUDA; i->outContextHandle = reinterpret_cast<void*>(g_contexto); return suiteError_NoError; };
  g_gpu.CreateGPUPPix = criar; g_gpu.PurgeDeviceMemory = purga; g_gpu.GetGPUPPixData = [](PPixHand h, void** o) -> prSuiteError { *o = reinterpret_cast<Quad*>(h)->p.data(); return suiteError_NoError; };
  g_px.GetPixelFormat = [](PPixHand, PrPixelFormat* f) -> prSuiteError { *f = PrPixelFormat_GPU_BGRA_4444_32f; return suiteError_NoError; };
  g_px.GetBounds = [](PPixHand h, prRect* r) -> prSuiteError { auto* q = reinterpret_cast<Quad*>(h); r->left = r->top = 0; r->right = q->w; r->bottom = q->h; return suiteError_NoError; };
  g_px.GetRowBytes = [](PPixHand h, csSDK_int32* b) -> prSuiteError { *b = reinterpret_cast<Quad*>(h)->w * 16; return suiteError_NoError; };
  g_px.Dispose = [](PPixHand) -> prSuiteError { return suiteError_NoError; };
  g_px2.GetFieldOrder = [](PPixHand, prFieldType* f) -> prSuiteError { *f = prFieldsNone; return suiteError_NoError; };
  g_seg.GetParam = [](csSDK_int32, csSDK_int32 i, PrTime t, PrParam* o) -> prSuiteError { if (g_lanca) throw std::bad_alloc(); *o = g_valor[i + 1](t); return suiteError_NoError; };
  g_seg.GetNextKeyframeTime = [](csSDK_int32, csSDK_int32 i, PrTime t, PrTime* o, csSDK_int32*) -> prSuiteError { for (PrTime k : g_teclas[i + 1]) if (k > t) { *o = k; return suiteError_NoError; } return suiteError_NoKeyframeAfterInTime; };
  g_seg.AcquireOperatorOwnerNodeID = [](csSDK_int32, csSDK_int32* o) -> prSuiteError { *o = 2; return suiteError_NoError; };
  g_seg.AcquireInputNodeID = [](csSDK_int32 n, csSDK_int32, PrTime*, csSDK_int32* o) -> prSuiteError { if (n != 2) return suiteError_Fail; *o = 3; return suiteError_NoError; };
  g_seg.ReleaseVideoNodeID = [](csSDK_int32) -> prSuiteError { return suiteError_NoError; };
  g_seg.GetNodeProperty = [](csSDK_int32 n, const char* k, PrMemoryPtr* o) -> prSuiteError { const int v = !strcmp(k, kVideoSegmentProperty_Media_StreamFrameWidth) ? g_clipe[0] : !strcmp(k, kVideoSegmentProperty_Media_StreamFrameHeight) ? g_clipe[1] : !strcmp(k, kVideoSegmentProperty_Media_SequenceWidth) ? g_seq[0] : !strcmp(k, kVideoSegmentProperty_Media_SequenceHeight) ? g_seq[1] : 0; if (n != 3 || !v) return suiteError_Fail; *o = static_cast<PrMemoryPtr>(std::malloc(16)); std::snprintf(reinterpret_cast<char*>(*o), 16, "%d", v); return suiteError_NoError; };
  g_seg.GetVideoSegmentsProperties = [](PrTimelineID, prRect* b, csSDK_int32* n, csSDK_int32* d, PrTime* r, prFieldType* f) -> prSuiteError { b->left = b->top = 0; b->right = g_seq[0]; b->bottom = g_seq[1]; *n = *d = 1; *r = kSeg / 60; *f = prFieldsNone; return suiteError_NoError; };
  g_mm.PrDisposePtr = [](PrMemoryPtr p) { std::free(p); };
}
extern "C" prSuiteError xGPUFilterEntry(csSDK_uint32, csSDK_int32*, prBool, piSuitesPtr, PrGPUFilter*, PrGPUFilterInfo*);
static PrGPUFilter g_f; static piSuites g_ps; static PlugUtilFuncs g_util;
static PrParam inteiro(int v) { PrParam p = {}; p.mType = kPrParamType_Int32; p.mInt32 = v; return p; }
static PrParam sim(bool v) { PrParam p = {}; p.mType = kPrParamType_Bool; p.mBool = v; return p; }
static PrParam ponto(double x, double y) { PrParam p = {}; p.mType = kPrParamType_Point; p.mPoint.x = x; p.mPoint.y = y; return p; }
// O clipe, a sequência e os pinos (rx, ry, px, py em pixels do clipe). forma e modo como o Premiere manda: de 0.
static void cena(int w, int h, int sw, int sh, int forma, int modo, const std::vector<std::vector<float>>& ps) {
  g_clipe[0] = w; g_clipe[1] = h; g_seq[0] = sw; g_seq[1] = sh; g_teclas.clear();
  g_valor[P_DENSIDADE] = [](PrTime) { return inteiro(40); }; g_valor[P_FORMA] = [=](PrTime) { return inteiro(forma); }; g_valor[P_MODO] = [=](PrTime) { return inteiro(modo); };
  for (int i = 0; i < kMaxPinos; ++i) { const bool ha = i < int(ps.size()); const std::vector<float> v = ha ? ps[size_t(i)] : std::vector<float>(4, 0.f); g_valor[pUsa(i)] = [=](PrTime) { return sim(ha); }; g_valor[pBase(i)] = [=](PrTime) { return ponto(v[0] / w, v[1] / h); }; g_valor[pPos(i)] = [=](PrTime) { return ponto(v[2] / w, v[3] / h); }; }
}
static prSuiteError nasce(PrGPUFilterInstance& i) { i = {}; i.piSuites = &g_ps; i.inNodeID = 1; try { return g_f.CreateInstance(&i); } catch (...) { return 77; } } // 77 = a exceção passou para o Premiere
static prSuiteError quadro_(PrGPUFilterInstance& i, Cena& c, Quad*& o, PrTime t = 0) {
  Quad in{c.p, c.w, c.h}; PPixHand h = reinterpret_cast<PPixHand>(&in), s = nullptr; PrGPUFilterRenderParams r = {}; r.inClipTime = t; r.inRenderWidth = g_seq[0]; r.inRenderHeight = g_seq[1]; r.inRenderPARNum = r.inRenderPARDen = 1;
  prSuiteError e; try { e = g_f.Render(&i, &r, &h, 1, &s); } catch (...) { e = 77; } o = reinterpret_cast<Quad*>(s); return e;
}
int main() {
  ligar(); g_util.getSPBasicSuite = [] { return &g_sp; }; g_ps.utilFuncs = &g_util; csSDK_int32 ix = 0; PrGPUFilterInfo info = {}; xGPUFilterEntry(1, &ix, kPrTrue, &g_ps, &g_f, &info);
  Cena b = boneco(960, 540); PrGPUFilterInstance i; Quad* o = nullptr;
  const std::vector<std::vector<float>> pose = {{310, 260, 310, 200}, {480, 360, 480, 360}, {480, 115, 480, 115}};
  cena(960, 540, 960, 540, 0, 1, pose);
  // ---- carregar e desenhar
  const prSuiteError n0 = nasce(i), r0 = quadro_(i, b, o); certo(!n0 && !r0 && o && o->p[(size_t(200) * 960 + 310) * 4 + 3] > .99f, "o filtro nasce e desenha");
  std::vector<float> bom = o ? o->p : std::vector<float>(); g_f.DisposeInstance(&i);
  ++g_contexto; g_kernelErro = 218; certo(nasce(i) != suiteError_NoError, "a placa recusa o kernel: o filtro recusa o clipe ja ao nascer, e ele vai para a CPU"); g_kernelErro = 0;
  ++g_contexto; g_faltaKernel = 1; g_purgas = 0; certo(nasce(i) == suiteError_NoError && g_purgas == 1 && !quadro_(i, b, o) && o->p == bom, "sem memoria para o kernel: o Premiere solta a dele, e da certo");
  ++g_contexto; g_faltaKernel = 99; g_purgaResolve = false; certo(nasce(i) != suiteError_NoError, "nem assim: CPU"); g_faltaKernel = 0; certo(nasce(i) == suiteError_NoError && !quadro_(i, b, o) && o->p == bom, "e a falta de memoria nao fica marcada: o proximo tenta de novo");
  g_purgaResolve = true; ++g_contexto; nasce(i); g_faltaMem = 1; g_purgas = 0; certo(!quadro_(i, b, o) && o && o->p == bom && g_purgas == 1, "sem memoria no meio do render: solta e desenha, o clipe nao some");
  g_faltaQuadro = 1; g_purgas = 0; certo(!quadro_(i, b, o) && o && o->p == bom && g_purgas == 1, "sem memoria para o quadro de saida: idem");
  g_purgaResolve = false; ++g_contexto; nasce(i); g_faltaMem = 99; certo(quadro_(i, b, o) != suiteError_NoError, "sem memoria mesmo: devolve o erro, sem cair"); g_faltaMem = 0; g_purgaResolve = true;
  { g_lanca = true; const prSuiteError r = quadro_(i, b, o); g_lanca = false; certo(r && r != 77, "excecao no render nao passa para o Premiere"); PrGPUFilterInstance k; g_lanca = true; const prSuiteError n = nasce(k); g_lanca = false; certo(n && n != 77, "nem ao nascer"); }
  // ---- os menus: o Premiere conta de 0
  { const char* F[] = {"Image Outline", "Whole Frame"}; const char* M[] = {"Auto", "GPU", "CPU"};
    for (int f = 0; f < 2; ++f) for (int m = 0; m < 3; ++m) { cena(960, 540, 1920, 1080, f, m, pose); const bool placa = nasce(i) == suiteError_NoError; g_silhuetas = 0; if (placa) quadro_(i, b, o); certo(placa == (m != 2) && (!placa || g_silhuetas == (f == 0)), std::string(F[f]) + " + " + M[m]); }
    cena(960, 540, 1920, 1080, 2, 1, pose); certo(nasce(i) == suiteError_NoError, "contando de 1, se um dia contar: Whole Frame + Auto"); cena(960, 540, 1920, 1080, 1, 3, pose); certo(nasce(i) != suiteError_NoError, "e Image Outline + CPU"); }
  // ---- Auto: quem passa de onde a placa alcança vai para a CPU, quem não passa fica
  { auto placa = [&] { return nasce(i) == suiteError_NoError; };
    using P = std::vector<std::vector<float>>; const P base = {{480, 360, 480, 360}, {480, 115, 480, 115}};
    auto com = [&](std::vector<float> v) { P p = base; p.push_back(v); return p; };
    // PNG do tamanho da sequência, com sobra em volta da figura
    cena(960, 540, 960, 540, 0, 0, com({310, 260, 330, 180})); certo(placa(), "braco que sobe longe da borda: placa");
    cena(960, 540, 960, 540, 0, 0, com({310, 260, 330, 15})); certo(!placa(), "pino dentro, mas a mao passa da borda de cima: CPU");
    cena(960, 540, 960, 540, 0, 0, com({650, 260, 940, 500})); certo(placa(), "passar a direita e embaixo: a placa alcanca");
    // Clipe menor que a sequência: há folga antes da borda
    cena(400, 475, 960, 540, 0, 0, {{200, 305, 200, 305}, {30, 205, -200, 205}}); certo(placa(), "clipe menor: sai do clipe, mas nao da sequencia: placa");
    cena(400, 475, 960, 540, 0, 0, {{200, 305, 200, 305}, {30, 205, -270, 205}}); certo(!placa(), "e passando da sequencia: CPU");
    // Clipe maior que a sequência: a placa só tem o quadro do clipe
    cena(960, 540, 480, 270, 0, 0, com({650, 260, 690, 200})); certo(placa(), "clipe maior, pose dentro dele: placa");
    cena(960, 540, 480, 270, 0, 0, com({650, 260, 950, 260})); certo(!placa(), "clipe maior, a mao passa da direita dele: CPU");
    cena(960, 540, 960, 540, 1, 0, com({100, 100, 60, 60})); certo(!placa(), "Whole Frame: o canto do quadro passa da borda: CPU");
    // Com keyframes: só o meio do caminho passa
    cena(960, 540, 960, 540, 0, 0, com({310, 260, 310, 260})); g_teclas[pPos(2)] = {0, kSeg, 2 * kSeg}; auto anda = [](double alto) { return [=](PrTime t) { const double s = std::clamp(double(t) / double(kSeg), 0., 2.); return ponto(310. / 960, (260 - alto * (1 - std::fabs(s - 1))) / 540); }; };
    g_valor[pPos(2)] = anda(245); certo(!placa(), "com keyframe, passa so no meio: CPU"); g_valor[pPos(2)] = anda(90); certo(placa(), "com keyframe, nunca passa: placa");
    g_valor[pPos(2)] = anda(500); g_teclas[pPos(2)] = {0, kSeg, 700 * kSeg}; certo(!placa(), "keyframes por mais de 10 minutos, demais para conferir: CPU");
    // Quanto custa decidir, com 16 pinos e 60 s de keyframes a 60 quadros por segundo
    P m; for (int k = 0; k < 16; ++k) m.push_back({300.f + 24 * k, 260.f + 9 * (k % 5), 300.f + 24 * k, 260.f + 9 * (k % 5)}); cena(960, 540, 1920, 1080, 0, 0, m); for (int k = 0; k < 16; ++k) { g_teclas[pPos(k)] = {0, 60 * kSeg}; const auto v = m[size_t(k)]; g_valor[pPos(k)] = [=](PrTime t) { return ponto((v[0] + 40 * std::sin(double(t) / double(kSeg) * 5 + k)) / 960, v[1] / 540); }; }
    const double t0 = agora(); const bool deu = placa(); const double d = agora() - t0; std::printf("       16 pinos, 3600 quadros com keyframe: %.1f ms para decidir\n", d); certo(deu && d < 400, "decidir nao segura o Premiere");
    cena(960, 540, 960, 540, 0, 0, pose); const double t1 = agora(); for (int k = 0; k < 20; ++k) placa(); std::printf("       3 pinos sem keyframe: %.2f ms\n", (agora() - t1) / 20); }
  encerrar(); std::printf(g_ruim ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_ruim); return g_ruim;
}
