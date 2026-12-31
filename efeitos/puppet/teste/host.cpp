// Um Premiere de mentira: carrega o PuppetPrime.aex pronto, põe, arrasta e tira pinos pelo "monitor" e desenha
// na CPU.  host.exe PuppetPrime.aex
#include "AEConfig.h"
#include "entry.h"
#include "SPBasic.h"
#include "AE_Effect.h"
#include "PrSDKAESupport.h"
#include "AE_EffectCB.h"
#include "AE_EffectCBSuites.h"
#include "AE_EffectSuites.h"
#include "AE_EffectUI.h"
#include "AE_AdvEffectSuites.h"
#include "AE_Macros.h"
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>
#include "cena.h"
#include "../src/flags.h"
#include "../src/preparo.h"
using namespace pup;
static int g_ruim = 0;
static void certo(bool ok, const char* nome) { std::printf("%s %s\n", ok ? "ok    " : "FALHOU", nome); g_ruim += !ok; }
typedef PF_Err (*Entrada)(PF_Cmd, PF_InData*, PF_OutData*, PF_ParamDef*[], PF_LayerDef*, void*);
static std::vector<PF_ParamDef> g_defs(1);
static PF_CustomUIInfo g_ui; static int g_chaves[256];
static PF_Err porParam(PF_ProgPtr, PF_ParamIndex, PF_ParamDef* d) { g_defs.push_back(*d); return 0; }
static PF_Err porUi(PF_ProgPtr, PF_CustomUIInfo* u) { g_ui = *u; return 0; }
static PF_Err limpa(PF_ProgPtr) { return 0; }
static PF_Err soma(PF_ProgPtr, PrPixelFormat) { return 0; }
static PrPixelFormat g_fmt = PrPixelFormat_BGRA_4444_32f;
static PF_Err formato(PF_EffectWorld*, PrPixelFormat* f) { *f = g_fmt; return 0; }
static PF_Err uiParam(PF_ProgPtr, PF_ParamIndex i, const PF_ParamDef* d) { g_defs[i].ui_flags = d->ui_flags; return 0; }
static PF_Err chaves(PF_ProgPtr, PF_ParamIndex i, PF_KeyIndex* n) { *n = g_chaves[i] ? g_chaves[i] : PF_KeyIndex_NONE; return 0; }
static PF_PixelFormatSuite1 g_pf; static PF_ParamUtilsSuite3 g_pu;
static SPErr pega(const char* n, int32_t, const void** s) { *s = !strcmp(n, kPFPixelFormatSuite) ? (void*)&g_pf : !strcmp(n, kPFParamUtilsSuite) ? (void*)&g_pu : nullptr; return *s ? kSPNoError : 1; }
static SPErr larga(const char*, int32_t) { return kSPNoError; }
// O monitor mostra a imagem pela metade, com o canto em (30, 20).
static PF_Err comp(void*, PF_ContextH, A_long, A_long, PF_FixedPoint*) { return 0; }
static PF_Err paraTela(void*, PF_ContextH, PF_FixedPoint* p) { p->x = p->x / 2 + INT2FIX(30); p->y = p->y / 2 + INT2FIX(20); return 0; }
static PF_Err daTela(void*, PF_ContextH, PF_FixedPoint* p) { p->x = (p->x - INT2FIX(30)) * 2; p->y = (p->y - INT2FIX(20)) * 2; return 0; }
int wmain(int argc, wchar_t** argv) {
  HMODULE m = argc > 1 ? LoadLibraryW(argv[1]) : nullptr;
  auto f = m ? reinterpret_cast<Entrada>(GetProcAddress(m, "EffectMain")) : nullptr;
#ifdef __APPLE__ // no Mac o efeito so desenha na CPU: prometer a placa e nao ter o que entregar seria pior
  certo(f && !GetProcAddress(m, "xGPUFilterEntry") && GetProcAddress(m, "PluginDataEntryFunction2"), "o efeito carrega, com as duas entradas da CPU");
#else
  certo(f && GetProcAddress(m, "xGPUFilterEntry") && GetProcAddress(m, "PluginDataEntryFunction2"), "o efeito carrega, com as tres entradas");
#endif
  if (!f) return 1;
  g_pf.ClearSupportedPixelFormats = limpa; g_pf.AddSupportedPixelFormat = soma; g_pf.GetPixelFormat = formato;
  g_pu.PF_UpdateParamUI = uiParam; g_pu.PF_GetKeyframeCount = chaves;
  SPBasicSuite sp = {}; sp.AcquireSuite = pega; sp.ReleaseSuite = larga;
  PF_InData in = {}; PF_OutData out = {};
  in.appl_id = 'PrMr'; in.pica_basicP = &sp; in.inter.add_param = porParam; in.inter.register_ui = porUi; in.time_scale = 30; in.width = 960; in.height = 540;
  f(PF_Cmd_GLOBAL_SETUP, &in, &out, nullptr, nullptr, nullptr);
  certo(out.out_flags == A_long(PUP_FLAGS) && out.out_flags2 == A_long(PUP_FLAGS2), "os flags do codigo sao os do cartao");
  f(PF_Cmd_PARAMS_SETUP, &in, &out, nullptr, nullptr, nullptr);
  certo(out.num_params == P_TOTAL && g_defs.size() == P_TOTAL && (g_ui.events & PF_CustomEFlag_COMP), "controles e interface no monitor");
  Cena a = boneco(960, 540), b{960, 540, std::vector<float>(a.p.size())};
  std::vector<PF_ParamDef*> p; for (auto& d : g_defs) p.push_back(&d);
  auto mundo = [](Cena& c) { PF_LayerDef w = {}; w.data = reinterpret_cast<PF_PixelPtr>(c.p.data()); w.width = c.w; w.height = c.h; w.rowbytes = c.w * 16; return w; };
  g_defs[0].u.ld = mundo(a);
  for (int i = 0; i < kMaxPinos; ++i) for (int k : {pPos(i), pBase(i)}) { g_defs[k].u.td.x_value = INT2FIX(480); g_defs[k].u.td.y_value = INT2FIX(270); }
  auto desenha = [&](Cena& c) { PF_LayerDef w = mundo(c); return f(PF_Cmd_RENDER, &in, &out, p.data(), &w, nullptr); };
  certo(!desenha(b) && a.p == b.p, "sem pino, a imagem sai igual");
  PF_Context ctx = {}; ctx.w_type = PF_Window_COMP; PF_ContextPtr cp = &ctx;
  PF_EventExtra e = {}; e.contextH = &cp; e.cbs.layer_to_comp = comp; e.cbs.comp_to_layer = comp; e.cbs.source_to_frame = paraTela; e.cbs.frame_to_source = daTela;
  auto evento = [&](PF_EventType t, double x, double y, int mod = 0) { // x, y na imagem
    e.e_type = t; e.evt_out_flags = 0; e.u.do_click.screen_point.h = A_short(x / 2 + 30); e.u.do_click.screen_point.v = A_short(y / 2 + 20); e.u.do_click.modifiers = mod;
    for (auto& d : g_defs) d.uu.change_flags = 0;
    f(PF_Cmd_EVENT, &in, &out, p.data(), nullptr, &e); f(PF_Cmd_UPDATE_PARAMS_UI, &in, &out, p.data(), nullptr, nullptr);
  };
  auto em = [&](int i, double x, double y) { return std::fabs(FIX_2_FLOAT(g_defs[i].u.td.x_value) - x) < 0.6 && std::fabs(FIX_2_FLOAT(g_defs[i].u.td.y_value) - y) < 0.6; };
  evento(PF_Event_DO_CLICK, 310, 260);
  certo(g_defs[pUsa(0)].u.bd.value && em(pBase(0), 310, 260) && em(pPos(0), 310, 260) && !(g_defs[pPos(0)].ui_flags & PF_PUI_INVISIBLE), "clicar cria o pino, e ele aparece no painel");
  certo((g_defs[pPos(1)].ui_flags & PF_PUI_INVISIBLE) != 0 && (g_defs[pBase(0)].ui_flags & PF_PUI_INVISIBLE), "so ele");
  evento(PF_Event_DO_CLICK, 480, 360); evento(PF_Event_DO_CLICK, 480, 115);
  certo(g_defs[pUsa(2)].u.bd.value != 0, "tres pinos");
  evento(PF_Event_DO_CLICK, 314, 262);
  certo(!g_defs[pUsa(3)].u.bd.value && e.u.do_click.send_drag, "clicar num pino pega ele, sem criar outro");
  evento(PF_Event_DRAG, 334, 92);
  certo(em(pPos(0), 330, 90) && em(pBase(0), 310, 260) && g_defs[pPos(0)].uu.change_flags && !g_defs[pBase(0)].uu.change_flags, "arrastar muda so a posicao, sem pulo");
  certo(!desenha(b) && a.p != b.p && b.p[(size_t(90) * 960 + 330) * 4 + 3] > .99f && b.p[(size_t(260) * 960 + 320) * 4 + 3] < .01f, "o braco foi com o pino");
  { // 8 bits: o mesmo desenho
    std::vector<uint8_t> x(a.p.size()), y(a.p.size()); for (size_t i = 0; i < x.size(); ++i) x[i] = uint8_t(a.p[i] * 255 + .5f);
    PF_LayerDef w = g_defs[0].u.ld, s = w; w.data = reinterpret_cast<PF_PixelPtr>(x.data()); w.rowbytes = 960 * 4; s.data = reinterpret_cast<PF_PixelPtr>(y.data()); s.rowbytes = 960 * 4;
    const PF_LayerDef antes = g_defs[0].u.ld; g_defs[0].u.ld = w; g_fmt = PrPixelFormat_BGRA_4444_8u; f(PF_Cmd_RENDER, &in, &out, p.data(), &s, nullptr); g_fmt = PrPixelFormat_BGRA_4444_32f; g_defs[0].u.ld = antes;
    float pior = 0; for (size_t i = 0; i < y.size(); i += 4) for (int k = 0; k < 4; ++k) pior = std::max(pior, std::fabs(y[i + k] / 255.f * (k < 3 ? y[i + 3] / 255.f : 1) - b.p[i + k] * (k < 3 ? b.p[i + 3] : 1)));
    std::printf("8 bits x float: %.4f\n", pior); certo(pior < 0.012f, "8 bits igual ao float");
  }
  { // sair do quadro pede uma saída maior, e o desenho cai no lugar
    evento(PF_Event_DO_CLICK, 330, 90); evento(PF_Event_DRAG, 330, -60);
    out.width = out.height = 0; out.origin.h = out.origin.v = 0;
    f(PF_Cmd_FRAME_SETUP, &in, &out, p.data(), nullptr, nullptr);
    certo(out.height > 600 && out.origin.v >= 60, "pino fora do quadro pede uma saida maior");
    Cena g{int(out.width), int(out.height), std::vector<float>(size_t(out.width) * out.height * 4)};
    in.output_origin_x = out.origin.h; in.output_origin_y = out.origin.v; desenha(g); in.output_origin_x = in.output_origin_y = 0;
    certo(g.p[(size_t(out.origin.v - 60) * g.w + out.origin.h + 330) * 4 + 3] > .99f, "e a mao aparece la fora, sem corte");
  }
  { // Daqui até o fim do bloco os pinos são postos à mão, e depois voltam.
    const auto guarda = g_defs;
    auto pino = [&](int i, double rx, double ry, double px, double py) { g_defs[pUsa(i)].u.bd.value = 1; g_defs[pBase(i)].u.td.x_value = FLOAT2FIX(rx); g_defs[pBase(i)].u.td.y_value = FLOAT2FIX(ry); g_defs[pPos(i)].u.td.x_value = FLOAT2FIX(px); g_defs[pPos(i)].u.td.y_value = FLOAT2FIX(py); };
    auto pede = [&] { out.width = out.height = 0; out.origin.h = out.origin.v = 0; f(PF_Cmd_FRAME_SETUP, &in, &out, p.data(), nullptr, nullptr); };
    auto alfa = [](const Cena& c, int x, int y) { return c.p[(size_t(y) * c.w + x) * 4 + 3]; };
    // Um efeito anterior aumentou o quadro: a imagem está em 100,60 dentro dele, e os pontos seguem contados da imagem.
    pino(0, 310, 260, 330, 90); pino(1, 480, 360, 480, 360); pino(2, 480, 115, 480, 115); desenha(b);
    Cena maior{1160, 660, std::vector<float>(size_t(1160) * 660 * 4)}, sai = maior;
    for (int y = 0; y < 540; ++y) std::memcpy(&maior.p[(size_t(y + 60) * 1160 + 100) * 4], &a.p[size_t(y) * 960 * 4], 960 * 16);
    auto pior = [&] { float d = 0; for (int y = 0; y < 540; ++y) for (int x = 0; x < 960; ++x) d += std::fabs(alfa(sai, x + 100, y + 60) - alfa(b, x, y)); return d / (960 * 540); };
    g_defs[0].u.ld = mundo(maior); in.pre_effect_source_origin_x = 100; in.pre_effect_source_origin_y = 60; desenha(sai);
    std::printf("quadro aumentado antes: diferenca media %.4f\n", pior()); certo(alfa(sai, 430, 150) > .99f && pior() < .004f, "quadro aumentado por um efeito anterior: os pinos pegam o mesmo lugar da figura");
    for (int i = 0; i < 3; ++i) for (int k : {pBase(i), pPos(i)}) { g_defs[k].u.td.x_value += INT2FIX(100); g_defs[k].u.td.y_value += INT2FIX(60); }
    desenha(sai); certo(alfa(sai, 430, 150) > .99f && pior() < .004f, "e se os pontos ja chegam no lugar, nao anda duas vezes");
    in.pre_effect_source_origin_x = in.pre_effect_source_origin_y = 0; g_defs[0].u.ld = mundo(a);
    // Pinos longe para os quatro lados: a saída não passa de quatro quadros, e a figura cai no lugar.
    pino(0, 310, 260, -3000, 260); pino(1, 650, 260, 4000, 260); pino(2, 480, 115, 480, -3000); pino(3, 480, 360, 480, 3000); pede();
    std::printf("quatro lados: %dx%d\n", int(out.width), int(out.height)); certo(out.width > 960 && out.height > 540 && int64_t(out.width) * out.height <= int64_t(960) * 540 * 4, "pinos longe para os quatro lados: a saida nao passa de quatro quadros");
    // A pose passa só da direita: a origem certa é 0,0, e ela não pode ser lida como "o meio".
    g_defs[pUsa(3)].u.bd.value = 0; pino(0, 650, 260, 990, 260); pino(1, 480, 360, 480, 360); pino(2, 480, 115, 480, 115); pede();
    Cena g{int(out.width), int(out.height), std::vector<float>(size_t(out.width) * out.height * 4)}; const bool soDireita = out.width > 960 && !out.origin.h && !out.origin.v; desenha(g); desenha(b);
    bool mesma = true; for (int y = 0; y < 540; ++y) mesma &= !std::memcmp(&g.p[size_t(y) * g.w * 4], &b.p[size_t(y) * 960 * 4], 960 * 16);
    certo(soDireita && mesma && alfa(g, 989, 260) > .99f, "passar so da direita nao anda a imagem");
    for (size_t i = 0; i < g_defs.size(); ++i) g_defs[i] = guarda[i];
  }
  evento(PF_Event_DO_CLICK, 480, 115, PF_Mod_OPT_ALT_KEY);
  certo(!g_defs[pUsa(2)].u.bd.value && (g_defs[pPos(2)].ui_flags & PF_PUI_INVISIBLE), "Alt + clique tira o pino");
  g_chaves[pPos(2)] = 3;
  evento(PF_Event_DO_CLICK, 650, 260);
  certo(!g_defs[pUsa(2)].u.bd.value && g_defs[pUsa(3)].u.bd.value, "o pino novo nao herda os keyframes de um apagado");
#ifdef __APPLE__ // la nao ha o mod, e a ferramenta esta sempre na mao: o clique no monitor cria
  evento(PF_Event_DO_CLICK, 430, 490); certo(g_defs[pUsa(4)].u.bd.value != 0, "sem o mod, clicar cria");
#else
  HWND j = CreateWindowW(L"STATIC", L"", WS_OVERLAPPED, 0, 0, 9, 9, nullptr, nullptr, nullptr, nullptr);
  SetPropW(j, L"ThresholdPuppet", HANDLE(1)); Sleep(550); // o efeito procura o mod duas vezes por segundo
  evento(PF_Event_DO_CLICK, 430, 490); certo(!g_defs[pUsa(4)].u.bd.value, "ferramenta desligada: clicar nao cria");
  SetPropW(j, L"ThresholdPuppet", HANDLE(2));
  evento(PF_Event_DO_CLICK, 430, 490); certo(g_defs[pUsa(4)].u.bd.value != 0, "ferramenta ligada: cria");
#endif
  for (int i = 0; i < 20; ++i) evento(PF_Event_DO_CLICK, 100 + i * 40, 30);
  int n = 0; for (int i = 0; i < kMaxPinos; ++i) n += g_defs[pUsa(i)].u.bd.value != 0;
  certo(n == kMaxPinos, "no maximo 16 pinos, sem travar");
  f(PF_Cmd_GLOBAL_SETDOWN, &in, &out, nullptr, nullptr, nullptr);
  return g_ruim;
}
