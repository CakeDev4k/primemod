// O efeito Text Motion no Premiere: os controles e a ponte com o motor (motor.h). Desenha na CPU: são só as letras, e
// 1080p leva poucos milissegundos.
#include "AEConfig.h"
#include "entry.h"
#include "SPBasic.h"
#include "AE_Effect.h"
#include "PrSDKAESupport.h"
#include "AE_EffectCB.h"
#include "AE_EffectCBSuites.h"
#include "AE_EffectSuites.h"
#include "AE_Macros.h"
#include "Param_Utils.h"
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <new>
#include "controles.h"
#include "flags.h"
#include "motor.h"
#include "pool.h"
using namespace txt;
namespace {
enum { P_ENTRADA = 0,
#define S(n, ...) P_##n,
#define M(n, ...) P_##n,
#define C(n, ...) P_##n,
#define K(n, ...) P_##n,
#define G(n, ...) P_##n,
#define F(n, ...) P_##n,
  TXT_CONTROLES
#undef S
#undef M
#undef C
#undef K
#undef G
#undef F
  P_TOTAL };

struct Formato {
  const SPBasicSuite* sp; PF_PixelFormatSuite1* p = nullptr;
  explicit Formato(const PF_InData* in) : sp(in->appl_id == 'PrMr' ? in->pica_basicP : nullptr) {
    const void* s = nullptr; if (sp && sp->AcquireSuite(kPFPixelFormatSuite, kPFPixelFormatSuiteVersion1, &s) == kSPNoError) p = static_cast<PF_PixelFormatSuite1*>(const_cast<void*>(s));
  }
  ~Formato() { if (p) sp->ReleaseSuite(kPFPixelFormatSuite, kPFPixelFormatSuiteVersion1); }
  Formato(const Formato&) = delete; Formato& operator=(const Formato&) = delete;
};
PF_Err Preparar(PF_InData* in_data, PF_OutData* out) {
  out->my_version = TXT_VERSAO; out->out_flags = TXT_FLAGS; out->out_flags2 = TXT_FLAGS2;
  const Formato f(in_data);
  if (f.p) {
    f.p->ClearSupportedPixelFormats(in_data->effect_ref);
    f.p->AddSupportedPixelFormat(in_data->effect_ref, PrPixelFormat_BGRA_4444_32f);
    f.p->AddSupportedPixelFormat(in_data->effect_ref, PrPixelFormat_BGRA_4444_8u);
  }
  return PF_Err_NONE;
}
PF_Err Controles(PF_InData* in_data, PF_OutData* out) {
  PF_ParamDef def;
#define S(n, id, nome, a, b, c, d, v) AEFX_CLR_STRUCT(def); PF_ADD_FLOAT_SLIDERX(nome, a, b, c, d, v, PF_Precision_TENTHS, 0, 0, id);
#define M(n, id, nome, q, v, l) AEFX_CLR_STRUCT(def); PF_ADD_POPUPX(nome, q, v, l, PF_ParamFlag_CANNOT_TIME_VARY, id);
#define C(n, id, nome, v) AEFX_CLR_STRUCT(def); PF_ADD_CHECKBOX(nome, "", v, PF_ParamFlag_CANNOT_TIME_VARY, id);
#define K(n, id, nome) AEFX_CLR_STRUCT(def); PF_ADD_COLOR(nome, 255, 90, 13, id);
#define G(n, id, nome) AEFX_CLR_STRUCT(def); PF_ADD_TOPIC(nome, id);
#define F(n, id) AEFX_CLR_STRUCT(def); PF_END_TOPIC(id);
  TXT_CONTROLES
#undef S
#undef M
#undef C
#undef K
#undef G
#undef F
  out->num_params = P_TOTAL;
  return PF_Err_NONE;
}
template <class T> void por(T& d, double v) { d = T(v); }
Ajustes lerAjustes(const PF_InData* in, PF_ParamDef* const* p) {
  Ajustes a;
#define S(n, ...) por(a.n, p[P_##n]->u.fs_d.value);
#define M(n, ...) a.n = p[P_##n]->u.pd.value;
#define C(n, ...) a.n = p[P_##n]->u.bd.value != 0;
#define K(n, ...) { const PF_Pixel c = p[P_##n]->u.cd.value; const float r = c.red / 255.f, g = c.green / 255.f, b = c.blue / 255.f; const bool pr = in->appl_id == 'PrMr'; a.n[0] = pr ? b : r; a.n[1] = g; a.n[2] = pr ? r : b; }
#define G(n, ...)
#define F(n, ...)
  TXT_CONTROLES
#undef S
#undef M
#undef C
#undef K
#undef G
#undef F
  if (in->time_scale) a.segundos = double(in->current_time) / in->time_scale;
  return a;
}
// A curva dos keyframes de um controle, vista de fora: o valor em cada instante. O Premiere não diz a um efeito onde estão os
// keyframes, mas antes do primeiro e depois do último o valor não muda, e é por aí que se acham as pontas.
void lerCurva(PF_InData* in_data, int qual, double agora, Curva& c) {
  if (!in_data->inter.checkout_param || !in_data->time_scale) return;
  const long long passo = std::max(1LL, in_data->time_step ? std::llabs((long long)in_data->time_step) : (long long)in_data->time_scale / 30), t = in_data->current_time;
  const long long longe = std::min(1LL << 30, (long long)in_data->time_scale * 21600);  // seis horas
  bool ruim = false;
  auto em = [&](long long q) {
    PF_ParamDef d; AEFX_CLR_STRUCT(d); q = std::clamp(q, -longe, longe);
    if (ruim || PF_CHECKOUT_PARAM(in_data, qual, A_long(q), in_data->time_step, in_data->time_scale, &d)) { ruim = true; return 0.; }
    const double v = d.u.fs_d.value; if (PF_CHECKIN_PARAM(in_data, &d)) ruim = true; return v;
  };
  const double a = em(-longe), b = em(longe); auto igual = [](double x, double y) { return std::fabs(x - y) < 1e-6; };
  if (ruim || igual(a, b)) return;
  // Com camada de ajuste por perto, current_time às vezes é o relógio de outro clipe. O valor denuncia: se o que o Premiere mandou não
  // está entre os dos quadros vizinhos (a folga de um quadro é do arredondamento), o tempo é de outro, e tudo o que sai dele erraria.
  // Vale então o valor que ele mandou, com o Easing. Ele chega em float, daí o milésimo.
  const double antes = em(t - passo), aqui = em(t), depois = em(t + passo);
  if (agora < std::min({antes, aqui, depois}) - 1e-3 || agora > std::max({antes, aqui, depois}) + 1e-3) return;
  // O último instante com o valor de antes, e o primeiro com o de depois: passos que dobram, e depois ao meio.
  auto ponta = [&](double v, int lado) {
    long long tem = t, nao = t, s = passo;
    if (igual(aqui, v)) { while (!ruim && std::llabs(nao) < longe && igual(em(nao), v)) { tem = nao; nao -= lado * s; s *= 2; } }
    else while (!ruim && std::llabs(tem) < longe && !igual(em(tem), v)) { nao = tem; tem += lado * s; s *= 2; }
    while (!ruim && std::llabs(tem - nao) > 1) { const long long m = (tem + nao) / 2; if (igual(em(m), v)) tem = m; else nao = m; }
    return tem;
  };
  const long long t0 = ponta(a, -1), t1 = ponta(b, 1), dura = t1 - t0;
  if (ruim || dura <= passo) return;
  c.tem = true; c.desde = double(t - t0) / in_data->time_scale; c.dura = float(double(dura) / in_data->time_scale); c.de = float(a / 100); c.ate = float(b / 100);
  const long long pula = std::max(1LL, (dura + 63) / 64); double torta = 0, v[65]; int n = 0;
  for (long long q = 0; n < 65; q = std::min(dura, q + pula)) {
    v[n] = em(t0 + q); c.x[n] = float(double(q) / double(dura)); c.v[n] = float(v[n] / 100); ++n; if (q == dura) break;
  }
  if (ruim) return;
  // Reta ou curva? A 24 e 25 quadros por segundo o tempo vem contado em quadros, e o keyframe quase nunca cai num inteiro: as pontas
  // achadas erram até um, e a reta parecia curva (o preset perdia o Easing). Os pontos do meio não têm esse erro: a reta é a deles.
  for (int i = 2; i < n - 2; ++i) torta = std::max(torta, std::fabs(v[i] - (v[1] + (v[n - 2] - v[1]) * double(i - 1) / double(n - 3))));
  c.n = n; c.t = float(std::clamp(double(t - t0) / double(dura), 0., 1.)); c.ha = torta > .6;
}
Quadro quadroDe(PF_InData* in_data, PF_EffectWorld* w) {
  Quadro q{w->data, int(w->rowbytes), int(w->width), int(w->height), false, in_data->appl_id == 'PrMr' ? 3 : 0};  // After: ARGB de 8 bits
  PrPixelFormat f = PrPixelFormat_BGRA_4444_8u; const Formato s(in_data);
  if (s.p) s.p->GetPixelFormat(w, &f);
  q.flutua = f == PrPixelFormat_BGRA_4444_32f; return q;
}
PF_Err Desenhar(PF_InData* in_data, PF_ParamDef* params[], PF_LayerDef* saida) {
  PF_EffectWorld* e = &params[P_ENTRADA]->u.ld;
  if (!e->data || !saida->data || e->width <= 0 || e->height <= 0) return PF_Err_NONE;
  const Quadro in = quadroDe(in_data, e), out = quadroDe(in_data, saida); Ajustes a = lerAjustes(in_data, params);
  lerCurva(in_data, P_entra, a.entra, a.cEntra); lerCurva(in_data, P_sai, a.sai, a.cSai);
  if (parado(a)) { copiar(in, out); return PF_Err_NONE; }
  // O Premiere pede um quadro por thread, e cada texto novo lido em 4K leva uns 250 MB: 8 juntos passavam de 1,9 GB. Três de cada vez
  // levam quase o mesmo tempo, porque cada quadro já usa todos os núcleos.
  static thr::Gate* vez = new thr::Gate(3);  // nunca destruída, como o pool
  const thr::GatePass passa(*vez);
  animar(*ler(in), a, in, out);
  return PF_Err_NONE;
}
} // namespace

extern "C" DllExport PF_Err PluginDataEntryFunction2(PF_PluginDataPtr inPtr, PF_PluginDataCB2 inPluginDataCallBackPtr, SPBasicSuite*, const char*, const char*) {
  PF_Err result = PF_Err_INVALID_CALLBACK;
  result = PF_REGISTER_EFFECT_EXT2(inPtr, inPluginDataCallBackPtr, TXT_NOME, TXT_MATCH, TXT_GRUPO, AE_RESERVED_INFO, "EffectMain", "");
  return result;
}
extern "C" DllExport PF_Err EffectMain(PF_Cmd cmd, PF_InData* in_data, PF_OutData* out_data, PF_ParamDef* params[], PF_LayerDef* output, void*) {
  try {
    switch (cmd) {
      case PF_Cmd_ABOUT: std::snprintf(out_data->return_msg, sizeof out_data->return_msg, "Text Motion 0.2.0\rThreshold Editor"); return PF_Err_NONE;
      case PF_Cmd_GLOBAL_SETUP: return Preparar(in_data, out_data);
      case PF_Cmd_GLOBAL_SETDOWN: encerrar(); return PF_Err_NONE;
      case PF_Cmd_PARAMS_SETUP: return Controles(in_data, out_data);
      case PF_Cmd_RENDER: return Desenhar(in_data, params, output);
      default: return PF_Err_NONE;
    }
  } catch (const std::bad_alloc&) { return PF_Err_OUT_OF_MEMORY; } catch (...) { return PF_Err_INTERNAL_STRUCT_DAMAGED; }
}
