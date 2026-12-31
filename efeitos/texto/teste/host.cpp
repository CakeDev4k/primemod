// Um Premiere de mentira: carrega o TextMotion.aex pronto, lê os controles e desenha.  texto-host.exe TextMotion.aex
#include "AEConfig.h"
#include "entry.h"
#include "SPBasic.h"
#include "AE_Effect.h"
#include "PrSDKAESupport.h"
#include "AE_EffectCB.h"
#include "AE_EffectCBSuites.h"
#include "AE_EffectSuites.h"
#include "AE_Macros.h"
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdio>
#include <cstring>
#include <set>
#include <string>
#include <vector>
#include "../src/flags.h"
static int g_ruim = 0;
static void certo(bool ok, const char* n) { std::printf("%s %s\n", ok ? "ok    " : "FALHOU", n); g_ruim += !ok; }
typedef PF_Err (*Entrada)(PF_Cmd, PF_InData*, PF_OutData*, PF_ParamDef*[], PF_LayerDef*, void*);
static std::vector<PF_ParamDef> g_defs(1);
static PF_Err porParam(PF_ProgPtr, PF_ParamIndex, PF_ParamDef* d) { g_defs.push_back(*d); return 0; }
static PF_Err limpa(PF_ProgPtr) { return 0; }
static PF_Err soma(PF_ProgPtr, PrPixelFormat) { return 0; }
static PF_Err formato(PF_EffectWorld*, PrPixelFormat* f) { *f = PrPixelFormat_BGRA_4444_32f; return 0; }
static PF_PixelFormatSuite1 g_pf;
static SPErr pega(const char* n, int32_t, const void** s) { *s = !strcmp(n, kPFPixelFormatSuite) ? (void*)&g_pf : nullptr; return *s ? kSPNoError : 1; }
static SPErr larga(const char*, int32_t) { return kSPNoError; }
// Keyframes de mentira no In, de 0 (instante 100) a 100 (instante 400), com a forma de g_forma. Como no Premiere, o valor antes e depois não muda.
static double (*g_forma)(double) = nullptr; static int g_pedidos = 0;
static double g_t0 = 100, g_t1 = 400;
static double noTempo(double t) { return 100 * (t <= g_t0 ? 0 : t >= g_t1 ? 1 : g_forma((t - g_t0) / (g_t1 - g_t0))); }
static PF_Err empresta(PF_ProgPtr, PF_ParamIndex i, A_long t, A_long, A_u_long, PF_ParamDef* d) { *d = g_defs[size_t(i)]; ++g_pedidos; if (g_forma && !strcmp(d->PF_DEF_NAME, "In")) d->u.fs_d.value = noTempo(t); return 0; }
static PF_Err devolve(PF_ProgPtr, PF_ParamDef*) { return 0; }
int wmain(int argc, wchar_t** argv) {
  HMODULE m = argc > 1 ? LoadLibraryW(argv[1]) : nullptr; auto f = m ? reinterpret_cast<Entrada>(GetProcAddress(m, "EffectMain")) : nullptr;
  certo(f && GetProcAddress(m, "PluginDataEntryFunction2"), "o efeito carrega, com as duas entradas"); if (!f) return 1;
  g_pf.ClearSupportedPixelFormats = limpa; g_pf.AddSupportedPixelFormat = soma; g_pf.GetPixelFormat = formato;
  SPBasicSuite sp = {}; sp.AcquireSuite = pega; sp.ReleaseSuite = larga; PF_InData in = {}; PF_OutData out = {};
  in.appl_id = 'PrMr'; in.pica_basicP = &sp; in.inter.add_param = porParam; in.inter.checkout_param = empresta; in.inter.checkin_param = devolve; in.time_scale = 30;
  f(PF_Cmd_GLOBAL_SETUP, &in, &out, nullptr, nullptr, nullptr); certo(out.out_flags == A_long(TXT_FLAGS) && out.out_flags2 == A_long(TXT_FLAGS2), "os flags do codigo sao os do cartao");
  f(PF_Cmd_PARAMS_SETUP, &in, &out, nullptr, nullptr, nullptr); certo(out.num_params == A_long(g_defs.size()), "a conta dos controles bate");
  std::set<A_long> ids; int grupo = 0; bool abre = true; for (size_t i = 1; i < g_defs.size(); ++i) { ids.insert(g_defs[i].uu.id); grupo += g_defs[i].param_type == PF_Param_GROUP_START; grupo -= g_defs[i].param_type == PF_Param_GROUP_END; abre &= grupo >= 0; }
  certo(ids.size() == g_defs.size() - 1 && !grupo && abre, "sem ID repetido, e os grupos fecham");
  auto acha = [&](const char* n) -> PF_ParamDef& { for (auto& d : g_defs) if (!strcmp(d.PF_DEF_NAME, n)) return d; certo(false, n); return g_defs[0]; };
  for (auto& d : g_defs) { if (d.param_type == PF_Param_FLOAT_SLIDER) d.u.fs_d.value = d.u.fs_d.dephault; if (d.param_type == PF_Param_POPUP) d.u.pd.value = d.u.pd.dephault; if (d.param_type == PF_Param_CHECKBOX) d.u.bd.value = d.u.bd.dephault; if (d.param_type == PF_Param_COLOR) d.u.cd.value = d.u.cd.dephault; }
  const int W = 960, H = 540; std::vector<float> a(size_t(W) * H * 4), b(a.size()); std::vector<PF_ParamDef*> p; for (auto& d : g_defs) p.push_back(&d);
  for (int k = 0; k < 5; ++k) for (int y = 220; y < 320; ++y) for (int x = 200 + k * 110; x < 260 + k * 110; ++x) for (int c = 0; c < 4; ++c) a[(size_t(y) * W + x) * 4 + c] = 1;
  auto mundo = [&](std::vector<float>& v) { PF_LayerDef w = {}; w.data = reinterpret_cast<PF_PixelPtr>(v.data()); w.width = W; w.height = H; w.rowbytes = W * 16; return w; };
  g_defs[0].u.ld = mundo(a); auto desenha = [&] { std::fill(b.begin(), b.end(), 7.f); PF_LayerDef w = mundo(b); return f(PF_Cmd_RENDER, &in, &out, p.data(), &w, nullptr); };
  auto em = [&](int x, int y) { return b[(size_t(y) * W + x) * 4 + 3]; };
  certo(!desenha() && a == b, "recem-posto, o texto sai igual");
  acha("In").u.fs_d.value = 50; certo(!desenha() && em(230, 270) > .99f && em(670, 270) < .01f, "In em 50: a primeira letra chegou, a ultima ainda nao");
  acha("In").u.fs_d.value = 0; desenha(); certo(em(230, 270) == 0, "In em 0: nada");
  acha("In").u.fs_d.value = 100; acha("Out").u.fs_d.value = 100; desenha(); certo(em(670, 270) == 0, "Out em 100: nada");
  acha("Out").u.fs_d.value = 0; acha("Wave").u.fs_d.value = 50; in.current_time = 5; desenha(); auto antes = b; in.current_time = 9; desenha(); certo(antes != b, "a onda anda com o tempo, sem keyframe");
  acha("Wave").u.fs_d.value = 0; acha("In").u.fs_d.value = 45; acha("Tint").u.fs_d.value = 100; acha("Opacity").u.fs_d.value = 100; desenha(); bool laranja = false; for (size_t i = 0; i < b.size(); i += 4) laranja |= b[i + 3] > .9f && b[i + 2] > b[i] + .2f; certo(laranja, "a tinta vem na ordem certa dos canais");
  // A curva dos keyframes chega a cada letra.
  acha("Tint").u.fs_d.value = 0; acha("Opacity").u.fs_d.value = 100; acha("Position Y").u.fs_d.value = 100; in.time_scale = 1000; in.time_step = 10;
  auto noInstante = [&](int t, double (*g)(double)) { g_forma = g; in.current_time = t; acha("In").u.fs_d.value = noTempo(t); g_pedidos = 0; desenha(); return b; };
  auto reta = [](double x) { return x; }; auto macia = [](double x) { return x * x * (3 - 2 * x); }; auto passa = [](double x) { const double u = 1 - x; return 1 - u * u * (u * 2.7 - 1.7); };
  const auto r1 = noInstante(220, reta); g_forma = nullptr; desenha(); certo(r1 == b, "keyframe reto: o Easing do preset, como sem keyframe");
  const auto m1 = noInstante(220, macia); g_forma = nullptr; desenha(); certo(m1 != b, "keyframe com curva: a letra anda pela curva"); noInstante(220, macia); std::printf("       %d leituras por quadro\n", g_pedidos); certo(g_pedidos < 160, "sem ler demais");
  certo(noInstante(350, passa) != a && noInstante(400, passa) == a && noInstante(5000, passa) == a, "curva que passa do 100 vale, e no ultimo keyframe o texto e o de antes");
  { const auto z = noInstante(100, macia); bool vazio = true; for (float q : z) vazio &= q == 0; certo(vazio, "no primeiro keyframe, nada"); } g_forma = nullptr;
  // O bounce comeca no ultimo keyframe e acaba sozinho.
  acha("Bounce Amount").u.fs_d.value = 30; certo(noInstante(450, reta) != a && noInstante(450, macia) != a, "depois do ultimo keyframe a letra balanca"); certo(noInstante(6000, reta) == a, "e para no lugar");
  g_forma = nullptr; in.current_time = 450; desenha(); certo(b == a, "sem keyframe, sem bounce"); acha("Bounce Amount").u.fs_d.value = 0; certo(noInstante(450, reta) == a, "em 0, nada muda"); g_forma = nullptr;
  { // A 24 e 25 quadros por segundo o Premiere conta o tempo em quadros, e o keyframe do preset (0,45 s, 0,9 s) cai entre dois. Reta continua reta.
    int trocou = 0, perdeu = 0; g_t0 = 90000;
    for (int fps : {24, 25, 30, 50, 60}) for (double dura : {.35, .45, .5, .7, .9, 1.1, 1.5}) for (double fora : {0., .3, .5, .8}) {
      in.time_scale = fps; in.time_step = 1; g_t0 = 90000 + fora; g_t1 = g_t0 + dura * fps; const int meio = int((g_t0 + g_t1) / 2);
      const auto k = noInstante(meio, reta); g_forma = nullptr; desenha(); trocou += k != b;
      if (dura * fps > 6) { const auto z = noInstante(meio - 1, macia); g_forma = nullptr; desenha(); perdeu += z == b; } }
    std::printf("       %d de 140 retas viraram curva, %d curvas viraram reta\n", trocou, perdeu); certo(!trocou, "keyframe reto entre dois quadros: ainda o Easing do preset"); certo(!perdeu, "e a curva curta ainda e curva");
    // Camada de ajuste por perto: o valor é o certo, e o tempo é o de outro clipe.
    in.time_scale = 25; g_t0 = 90000; g_t1 = 90025; g_forma = macia; acha("In").u.fs_d.value = 50; acha("Bounce Amount").u.fs_d.value = 30;
    bool vale = true; for (int longe : {-90000, -4000, 30, 90000}) { in.current_time = 90012 + longe; g_forma = macia; desenha(); const auto k = b; g_forma = nullptr; desenha(); vale &= k == b; } certo(vale, "relogio de outro clipe: vale o valor do quadro, com o Easing");
    g_forma = macia; in.current_time = 90012; acha("In").u.fs_d.value = noTempo(90012.4); desenha(); { const auto k = b; g_forma = nullptr; desenha(); certo(k != b, "meio quadro de arredondamento nao tira a curva"); }
    acha("Bounce Amount").u.fs_d.value = 0; g_forma = nullptr; g_t0 = 100; g_t1 = 400; in.time_scale = 1000; in.time_step = 10; }
  f(PF_Cmd_GLOBAL_SETDOWN, &in, &out, nullptr, nullptr, nullptr); std::printf(g_ruim ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_ruim); return g_ruim;
}
