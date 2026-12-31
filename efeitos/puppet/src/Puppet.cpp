// O efeito Puppet Prime no Premiere: os controles, o desenho na CPU e os pinos no Program Monitor.
//
// Quem recebe o mouse no monitor é este efeito, pela interface que a Adobe dá aos efeitos (PF_Cmd_EVENT). Por
// isso mover um pino é mudar um controle: keyframe, Ctrl+Z e projeto salvo são os do próprio Premiere.
// O botão da barra de ferramentas é do mod (mods/premiere-puppet/mod.cpp), que diz pela propriedade "ThresholdPuppet" da
// janela principal se a ferramenta está ligada: 2 = ligada, 1 = desligada, nada = sem o mod.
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
#include "Param_Utils.h"
#include "adobesdk/DrawbotSuite.h"

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

#include <algorithm>
#include <cmath>
#include <new>

#include "cpu.h"
#include "flags.h"
#include "gpu.h"
#include "preparo.h"

using namespace pup;
namespace {

bool noPremiere(const PF_InData* in) { return in->appl_id == 'PrMr'; }

template <class T> struct Suite {
  const SPBasicSuite* sp; const char* nome; int32_t ver; T* p = nullptr;
  Suite(const PF_InData* in, const char* n, int32_t v) : sp(in->pica_basicP), nome(n), ver(v) {
    const void* s = nullptr;
    if (sp && sp->AcquireSuite(n, v, &s) == kSPNoError) p = static_cast<T*>(const_cast<void*>(s));
  }
  ~Suite() { if (p) sp->ReleaseSuite(nome, ver); }
  Suite(const Suite&) = delete;
  Suite& operator=(const Suite&) = delete;
};

PF_Err Preparar(PF_InData* in_data, PF_OutData* out) {
  out->my_version = PUP_VERSAO;
  out->out_flags = PUP_FLAGS;
  out->out_flags2 = PUP_FLAGS2;
  if (noPremiere(in_data)) {
    Suite<PF_PixelFormatSuite1> pf(in_data, kPFPixelFormatSuite, kPFPixelFormatSuiteVersion1);
    if (pf.p) {
      pf.p->ClearSupportedPixelFormats(in_data->effect_ref);
      pf.p->AddSupportedPixelFormat(in_data->effect_ref, PrPixelFormat_BGRA_4444_32f);
      pf.p->AddSupportedPixelFormat(in_data->effect_ref, PrPixelFormat_BGRA_4444_8u);
    }
  }
  return PF_Err_NONE;
}

PF_Err Controles(PF_InData* in_data, PF_OutData* out) {
  PF_ParamDef def;
  AEFX_CLR_STRUCT(def);
  PF_ADD_FLOAT_SLIDERX("Mesh Density", 8, 96, 8, 96, 40, PF_Precision_INTEGER, 0, PF_ParamFlag_CANNOT_TIME_VARY, idDe(P_DENSIDADE));
  PF_ADD_POPUPX("Mesh Shape", 2, FORMA_IMAGEM, "Image Outline|Whole Frame", PF_ParamFlag_CANNOT_TIME_VARY, idDe(P_FORMA));
  PF_ADD_POPUPX("Render Mode", 3, MODO_AUTO, "Auto|GPU (Fast)|CPU (Free Movement)", PF_ParamFlag_CANNOT_TIME_VARY, idDe(P_MODO));
  for (int i = 0; i < kMaxPinos; ++i) {
    char nome[32];
    AEFX_CLR_STRUCT(def);
    std::snprintf(nome, sizeof nome, "Pin %d", i + 1);
    def.ui_flags = PF_PUI_INVISIBLE;
    PF_ADD_POINT(nome, 50, 50, FALSE, idDe(pPos(i)));
    AEFX_CLR_STRUCT(def);
    std::snprintf(nome, sizeof nome, "Pin %d Rest", i + 1);
    def.ui_flags = PF_PUI_INVISIBLE;
    def.flags = PF_ParamFlag_CANNOT_TIME_VARY;
    PF_ADD_POINT(nome, 50, 50, FALSE, idDe(pBase(i)));
    AEFX_CLR_STRUCT(def);
    std::snprintf(nome, sizeof nome, "Pin %d On", i + 1);
    def.ui_flags = PF_PUI_INVISIBLE;
    PF_ADD_CHECKBOX(nome, "", FALSE, PF_ParamFlag_CANNOT_TIME_VARY, idDe(pUsa(i)));
  }
  PF_CustomUIInfo ci;
  AEFX_CLR_STRUCT(ci);
  ci.events = PF_CustomEFlag_COMP;
  ci.comp_ui_alignment = ci.layer_ui_alignment = ci.preview_ui_alignment = PF_UIAlignment_NONE;
  const PF_Err e = (*in_data->inter.register_ui)(in_data->effect_ref, &ci);
  anotar("register_ui %d", int(e));
  out->num_params = P_TOTAL;
  return PF_Err_NONE;
}

Pinos lerPinos(PF_ParamDef* const* p) {
  Pinos r;
  for (int i = 0; i < kMaxPinos; ++i) {
    if (!p[pUsa(i)]->u.bd.value) continue;
    const PF_PointDef &a = p[pBase(i)]->u.td, &b = p[pPos(i)]->u.td;
    r.v[r.n++] = {float(FIX_2_FLOAT(a.x_value)), float(FIX_2_FLOAT(a.y_value)), float(FIX_2_FLOAT(b.x_value)), float(FIX_2_FLOAT(b.y_value))};
  }
  return r;
}

// Um efeito anterior que aumentou o quadro (um Transform, uma sombra) põe a imagem mais para dentro dele, e o Premiere diz quanto. Os
// pontos do painel seguem contados da imagem, e sem somar isso os pinos pegavam outro lugar da figura. Mas há quadro que já chega com os
// pontos no lugar. Quem desempata é a imagem: vale o jeito em que mais pinos caem em cima dela.
void acertar(const PF_InData* in, const Silhueta& s, Pinos& p) {
  const float ox = float(in->pre_effect_source_origin_x), oy = float(in->pre_effect_source_origin_y);
  if (ox == 0 && oy == 0) return;
  auto caem = [&](const Pinos& q) {
    int n = 0;
    for (int i = 0; i < q.n; ++i) {
      const int c = int(std::floor(q.v[i].rx / s.lado())) + 1, l = int(std::floor(q.v[i].ry / s.lado())) + 1;
      n += c >= 0 && l >= 0 && c < s.cols && l < s.lins && s.tem[size_t(l) * s.cols + c];
    }
    return n;
  };
  Pinos q = p;
  for (int i = 0; i < q.n; ++i) { Pino& v = q.v[i]; v = {v.rx + ox, v.ry + oy, v.px + ox, v.py + oy}; }
  if (caem(q) >= caem(p)) p = q;
}

Quadro quadroDe(PF_InData* in_data, PF_EffectWorld* w) {
  Quadro q{w->data, int(w->rowbytes), int(w->width), int(w->height), false, 0};
  if (!noPremiere(in_data)) return q; // After: ARGB de 8 bits
  q.alfa = 3;
  PrPixelFormat f = PrPixelFormat_BGRA_4444_8u;
  Suite<PF_PixelFormatSuite1> pf(in_data, kPFPixelFormatSuite, kPFPixelFormatSuiteVersion1);
  if (pf.p) pf.p->GetPixelFormat(w, &f);
  q.flutua = f == PrPixelFormat_BGRA_4444_32f;
  return q;
}

std::shared_ptr<const Pronta> contas(PF_InData* in_data, PF_ParamDef* const* p, bool comImagem) {
  Pinos pinos = lerPinos(p);
  if (parado(pinos)) return nullptr;
  PF_EffectWorld* e = &p[P_ENTRADA]->u.ld;
  if (e->width <= 0 || e->height <= 0) return nullptr;
  Silhueta s;
  const bool inteira = !comImagem || !e->data || p[P_FORMA]->u.pd.value == FORMA_QUADRO, desloca = e->data && (in_data->pre_effect_source_origin_x || in_data->pre_effect_source_origin_y);
  if (!inteira || desloca) lerSilhueta(quadroDe(in_data, e), s);
  if (desloca) acertar(in_data, s, pinos);
  if (inteira) { s.medir(int(e->width), int(e->height)); s.encher(); }
  return preparar(s, pinos, int(p[P_DENSIDADE]->u.fs_d.value));
}

// O quanto a saída cresce de cada lado. Um pino longe demais não pode pedir um quadro gigante: até um quadro a mais de cada lado, e nunca
// mais que quatro quadros de área. Com pinos para todos os lados eram nove, 1,2 GB em 4K. Passando disso, cada eixo cresce até o dobro, e
// os dois lados dele repartem.
Folga pedida(const Folga& f, int w, int h) {
  int l = std::min(f.e, w), t = std::min(f.c, h), r = std::min(f.d, w), b = std::min(f.b, h);
  if (int64_t(w + l + r) * (h + t + b) > int64_t(w) * h * 4) {
    if (l + r > w) { l = int(int64_t(w) * l / (l + r)); r = w - l; }
    if (t + b > h) { t = int(int64_t(h) * t / (t + b)); b = h - t; }
  }
  return {l, t, r, b};
}

// Antes de desenhar na CPU, o Premiere pergunta o tamanho da saída: a imagem mais o que a pose joga para fora.
PF_Err Tamanho(PF_InData* in_data, PF_OutData* out, PF_ParamDef* params[]) {
  const PF_LayerDef* e = &params[P_ENTRADA]->u.ld;
  const auto c = contas(in_data, params, true);
  if (!c) return PF_Err_NONE;
  const int w = int(e->width), h = int(e->height);
  const auto [l, t, r, b] = pedida(c->folga, w, h);
  anotar("cpu tamanho %dx%d dados %d folga %d,%d,%d,%d", w, h, e->data != nullptr, l, t, r, b);
  if (!(l | t | r | b)) return PF_Err_NONE;
  out->width = w + l + r;
  out->height = h + t + b;
  out->origin.h = A_short(l);
  out->origin.v = A_short(t);
  return PF_Err_NONE;
}

PF_Err Desenhar(PF_InData* in_data, PF_ParamDef* params[], PF_LayerDef* saida) {
  PF_EffectWorld* e = &params[P_ENTRADA]->u.ld;
  const Quadro in = quadroDe(in_data, e), out = quadroDe(in_data, saida);
  const auto c = contas(in_data, params, true);
  int ox = 0, oy = 0; // canto da saída no plano da imagem
  if (in.larg != out.larg || in.alt != out.alt) {
    // Origem 0,0 pode ser a certa (a pose só passa à direita e embaixo) ou o Premiere que não a disse: se o tamanho é o que se pediu em
    // Tamanho(), vale o canto de lá. Supor o meio andava a imagem inteira.
    const Folga f = c ? pedida(c->folga, in.larg, in.alt) : Folga{};
    if (in_data->output_origin_x || in_data->output_origin_y) { ox = -int(in_data->output_origin_x); oy = -int(in_data->output_origin_y); }
    else if (in.larg + f.e + f.d == out.larg && in.alt + f.c + f.b == out.alt) { ox = -f.e; oy = -f.c; }
    else { ox = -(out.larg - in.larg) / 2; oy = -(out.alt - in.alt) / 2; }
  }
  anotar("cpu %dx%d (imagem em %d,%d) -> %dx%d em %d,%d %s t=%d/%u", in.larg, in.alt, int(in_data->pre_effect_source_origin_x), int(in_data->pre_effect_source_origin_y), out.larg, out.alt, ox, oy, c ? "deforma" : "copia", int(in_data->current_time), unsigned(in_data->time_scale));
  if (c) desenhar(*c->desenho(out.larg, out.alt, ox, oy), in, out);
  else copiar(in, out, ox, oy);
  return PF_Err_NONE;
}

// ------------------------------------------------------------ interface
// Só os pinos que existem aparecem no Effect Controls.
void mostrar(PF_InData* in_data, PF_ParamDef* params[]) {
  Suite<PF_ParamUtilsSuite3> pu(in_data, kPFParamUtilsSuite, kPFParamUtilsSuiteVersion3);
  if (!pu.p) return;
  for (int i = 0; i < kMaxPinos; ++i) {
    PF_ParamDef d = *params[pPos(i)];
    const bool usa = params[pUsa(i)]->u.bd.value != 0;
    if (usa == !(d.ui_flags & PF_PUI_INVISIBLE)) continue;
    d.ui_flags = usa ? d.ui_flags & ~PF_PUI_INVISIBLE : d.ui_flags | PF_PUI_INVISIBLE;
    pu.p->PF_UpdateParamUI(in_data->effect_ref, pPos(i), &d);
  }
}

BOOL CALLBACK achaJanela(HWND h, LPARAM r) {
  DWORD pid = 0;
  GetWindowThreadProcessId(h, &pid);
  if (pid != GetCurrentProcessId() || !GetPropW(h, L"ThresholdPuppet")) return TRUE;
  *reinterpret_cast<HWND*>(r) = h;
  return FALSE;
}
// A janela principal, onde o mod e o efeito deixam recados um para o outro. Sem o mod ligado, nenhuma.
HWND janelaDoMod() {
  static HWND h = nullptr;
  if (h && IsWindow(h) && GetPropW(h, L"ThresholdPuppet")) return h;
  h = nullptr;
  static ULONGLONG olhou = 0; // sem o mod, não procura a cada movimento do mouse
  const ULONGLONG t = GetTickCount64();
  if (t - olhou < 500) return nullptr;
  olhou = t;
  EnumWindows(achaJanela, reinterpret_cast<LPARAM>(&h));
  return h;
}
INT_PTR recado(HWND h, const wchar_t* n) { return h ? reinterpret_cast<INT_PTR>(GetPropW(h, n)) : 0; }
void deixar(HWND h, const wchar_t* n, INT_PTR v) { if (h) SetPropW(h, n, reinterpret_cast<HANDLE>(v)); }
bool ferramentaLigada() { HWND h = janelaDoMod(); return !h || recado(h, L"ThresholdPuppet") == 2; }

struct Ponto { double x, y; };
Ponto naTela(PF_InData* in_data, PF_EventExtra* e, PF_Fixed x, PF_Fixed y) {
  PF_FixedPoint p = {x, y};
  e->cbs.layer_to_comp(e->cbs.refcon, e->contextH, in_data->current_time, in_data->time_scale, &p);
  e->cbs.source_to_frame(e->cbs.refcon, e->contextH, &p);
  return {FIX_2_FLOAT(p.x), FIX_2_FLOAT(p.y)};
}
PF_FixedPoint naImagem(PF_InData* in_data, PF_EventExtra* e, double x, double y) {
  PF_FixedPoint p = {FLOAT2FIX(x), FLOAT2FIX(y)};
  e->cbs.frame_to_source(e->cbs.refcon, e->contextH, &p);
  e->cbs.comp_to_layer(e->cbs.refcon, e->contextH, in_data->current_time, in_data->time_scale, &p);
  return p;
}
int pinoEm(PF_InData* in_data, PF_ParamDef* params[], PF_EventExtra* e, double x, double y) {
  int r = -1;
  double perto = 10; // pontos na tela
  for (int i = 0; i < kMaxPinos; ++i) {
    if (!params[pUsa(i)]->u.bd.value) continue;
    const Ponto t = naTela(in_data, e, params[pPos(i)]->u.td.x_value, params[pPos(i)]->u.td.y_value);
    const double d = std::hypot(t.x - x, t.y - y);
    if (d <= perto) { perto = d; r = i; }
  }
  return r;
}
int g_escolhido = -1; // só para pintar diferente; a interface roda numa linha de execução só

PF_Err Pintar(PF_InData* in_data, PF_ParamDef* params[], PF_EventExtra* e) {
  Suite<PF_EffectCustomUISuite2> ui(in_data, kPFEffectCustomUISuite, kPFEffectCustomUISuiteVersion2);
  Suite<PF_EffectCustomUISuite1> ui1(in_data, kPFEffectCustomUISuite, kPFEffectCustomUISuiteVersion1);
  Suite<DRAWBOT_DrawbotSuite1> db(in_data, kDRAWBOT_DrawSuite, kDRAWBOT_DrawSuite_Version1);
  Suite<DRAWBOT_SupplierSuite1> su(in_data, kDRAWBOT_SupplierSuite, kDRAWBOT_SupplierSuite_Version1);
  Suite<DRAWBOT_PathSuite1> pa(in_data, kDRAWBOT_PathSuite, kDRAWBOT_PathSuite_Version1);
  Suite<DRAWBOT_SurfaceSuite2> sf(in_data, kDRAWBOT_SurfaceSuite, kDRAWBOT_SurfaceSuite_Version2);
  Suite<DRAWBOT_SurfaceSuite1> sf1(in_data, kDRAWBOT_SurfaceSuite, kDRAWBOT_SurfaceSuite_Version1);
  DRAWBOT_DrawRef d = nullptr;
  DRAWBOT_SupplierRef s = nullptr;
  DRAWBOT_SurfaceRef t = nullptr;
  if (ui.p) ui.p->PF_GetDrawingReference(e->contextH, &d);
  else if (ui1.p) ui1.p->PF_GetDrawingReference(e->contextH, &d);
  static bool uma = false;
  if (!uma) { uma = true; anotar("drawbot ui %d/%d db %d su %d pa %d sf %d/%d ref %d", ui.p != nullptr, ui1.p != nullptr, db.p != nullptr, su.p != nullptr, pa.p != nullptr, sf.p != nullptr, sf1.p != nullptr, d != nullptr); }
  if (!d || !db.p || !su.p || !pa.p || (!sf.p && !sf1.p)) return PF_Err_NONE;
  db.p->GetSupplier(d, &s);
  db.p->GetSurface(d, &t);
  if (!s || !t) return PF_Err_NONE;
  auto bola = [&](Ponto c, float raio, DRAWBOT_ColorRGBA cor) {
    DRAWBOT_PathRef p = nullptr;
    DRAWBOT_BrushRef b = nullptr;
    DRAWBOT_PointF32 o = {float(c.x), float(c.y)};
    if (su.p->NewPath(s, &p) != kSPNoError || !p) return;
    pa.p->AddArc(p, &o, raio, 0, 360);
    if (su.p->NewBrush(s, &cor, &b) == kSPNoError && b) {
      if (sf.p) sf.p->FillPath(t, b, p, kDRAWBOT_FillType_Default);
      else sf1.p->FillPath(t, b, p, kDRAWBOT_FillType_Default);
      su.p->ReleaseObject(reinterpret_cast<DRAWBOT_ObjectRef>(b));
    }
    su.p->ReleaseObject(reinterpret_cast<DRAWBOT_ObjectRef>(p));
  };
  for (int i = 0; i < kMaxPinos; ++i) {
    if (!params[pUsa(i)]->u.bd.value) continue;
    const Ponto c = naTela(in_data, e, params[pPos(i)]->u.td.x_value, params[pPos(i)]->u.td.y_value);
    bola(c, 7.5f, {0.05f, 0.05f, 0.05f, 0.85f});
    bola(c, 6.f, {1.f, 0.82f, 0.1f, 1.f});
    if (i == g_escolhido) bola(c, 3.f, {0.1f, 0.1f, 0.1f, 1.f});
  }
  return PF_Err_NONE;
}

void mudou(PF_ParamDef* p) { p->uu.change_flags |= PF_ChangeFlag_CHANGED_VALUE; }
void por(PF_ParamDef* p, PF_FixedPoint v) { p->u.td.x_value = v.x; p->u.td.y_value = v.y; mudou(p); }

// Um lugar livre; de preferência um que nunca teve keyframe, para o pino novo não herdar o movimento de um apagado.
int lugarLivre(PF_InData* in_data, PF_ParamDef* params[]) {
  Suite<PF_ParamUtilsSuite3> pu(in_data, kPFParamUtilsSuite, kPFParamUtilsSuiteVersion3);
  int outro = -1;
  for (int i = 0; i < kMaxPinos; ++i) {
    if (params[pUsa(i)]->u.bd.value) continue;
    PF_KeyIndex n = 0;
    if (!pu.p || pu.p->PF_GetKeyframeCount(in_data->effect_ref, pPos(i), &n) != PF_Err_NONE || n <= 0) return i;
    if (outro < 0) outro = i;
  }
  return outro;
}

PF_Err Evento(PF_InData* in_data, PF_OutData* out, PF_ParamDef* params[], PF_EventExtra* e) {
  if (!e || !params || !e->contextH || (*e->contextH)->w_type != PF_Window_COMP) { if (e) anotar("evento %d fora do monitor", int(e->e_type)); return PF_Err_NONE; }
  auto& c = e->u.do_click;
  HWND mod = janelaDoMod();
  deixar(mod, L"ThPuppetVivo", INT_PTR(GetTickCount()) | 1); // o Premiere só entrega o monitor ao efeito escolhido no Effect Controls
  // Só na bancada: o Premiere pergunta ao Windows onde está o mouse, e a prova não pode mexer no mouse de quem usa o PC.
  if (const INT_PTR x = registrando() ? recado(mod, L"ThPuppetTesteX") : 0; x && e->e_type != PF_Event_DRAW) {
    PF_Point q;
    q.h = A_long(x - 1); q.v = A_long(recado(mod, L"ThPuppetTesteY") - 1);
    if (e->e_type == PF_Event_ADJUST_CURSOR) e->u.adjust_cursor.screen_point = q;
    else { c.screen_point = q; c.modifiers = PF_Modifiers(recado(mod, L"ThPuppetTesteAlt") ? PF_Mod_OPT_ALT_KEY : 0); }
  }
  if (e->e_type != PF_Event_DRAW && e->e_type != PF_Event_ADJUST_CURSOR)
    anotar("evento %d em %d,%d mod %x ultimo %d", int(e->e_type), int(c.screen_point.h), int(c.screen_point.v), unsigned(c.modifiers), int(c.last_time));
  switch (e->e_type) {
    case PF_Event_DRAW:
      e->evt_out_flags = PF_EO_HANDLED_EVENT;
      return Pintar(in_data, params, e);
    case PF_Event_DO_CLICK: {
      int i = pinoEm(in_data, params, e, c.screen_point.h, c.screen_point.v);
      if (i >= 0 && (c.modifiers & PF_Mod_OPT_ALT_KEY)) { // Alt + clique tira o pino
        params[pUsa(i)]->u.bd.value = FALSE;
        mudou(params[pUsa(i)]);
        mostrar(in_data, params);
        g_escolhido = -1;
      } else {
        if (i < 0) {
          if (!ferramentaLigada() || (i = lugarLivre(in_data, params)) < 0) return PF_Err_NONE;
          const PF_FixedPoint p = naImagem(in_data, e, c.screen_point.h, c.screen_point.v);
          anotar("pino %d em %.1f,%.1f", i + 1, FIX_2_FLOAT(p.x), FIX_2_FLOAT(p.y));
          por(params[pBase(i)], p);
          por(params[pPos(i)], p);
          params[pUsa(i)]->u.bd.value = TRUE;
          mudou(params[pUsa(i)]);
          mostrar(in_data, params);
          deixar(mod, L"ThPuppetNovos", recado(mod, L"ThPuppetNovos") | (INT_PTR(1) << i)); // o mod liga o cronômetro
        }
        g_escolhido = i;
        // O arrasto leva o quanto o clique errou o centro: o pino não pula para baixo do mouse.
        const Ponto t = naTela(in_data, e, params[pPos(i)]->u.td.x_value, params[pPos(i)]->u.td.y_value);
        c.send_drag = TRUE;
        c.continue_refcon[0] = i + 1;
        c.continue_refcon[1] = A_intptr_t(std::lround((t.x - c.screen_point.h) * 256));
        c.continue_refcon[2] = A_intptr_t(std::lround((t.y - c.screen_point.v) * 256));
      }
      e->evt_out_flags = PF_EO_HANDLED_EVENT;
      out->out_flags |= PF_OutFlag_REFRESH_UI;
      return PF_Err_NONE;
    }
    case PF_Event_DRAG: {
      const int i = int(c.continue_refcon[0]) - 1;
      if (i < 0 || i >= kMaxPinos) return PF_Err_NONE;
      por(params[pPos(i)], naImagem(in_data, e, c.screen_point.h + double(c.continue_refcon[1]) / 256, c.screen_point.v + double(c.continue_refcon[2]) / 256));
      c.send_drag = TRUE;
      e->evt_out_flags = PF_EO_HANDLED_EVENT;
      return PF_Err_NONE;
    }
    case PF_Event_ADJUST_CURSOR: {
      const auto& a = e->u.adjust_cursor;
      if (pinoEm(in_data, params, e, a.screen_point.h, a.screen_point.v) >= 0) e->u.adjust_cursor.set_cursor = PF_Cursor_FINGER_POINTER;
      else if (ferramentaLigada()) e->u.adjust_cursor.set_cursor = PF_Cursor_CROSSHAIRS;
      else return PF_Err_NONE;
      e->evt_out_flags = PF_EO_HANDLED_EVENT;
      return PF_Err_NONE;
    }
    default: return PF_Err_NONE;
  }
}
} // namespace

extern "C" DllExport PF_Err PluginDataEntryFunction2(PF_PluginDataPtr inPtr, PF_PluginDataCB2 inPluginDataCallBackPtr, SPBasicSuite*, const char*, const char*) {
  PF_Err result = PF_Err_INVALID_CALLBACK;
  result = PF_REGISTER_EFFECT_EXT2(inPtr, inPluginDataCallBackPtr, PUP_NOME, PUP_MATCH, PUP_GRUPO, AE_RESERVED_INFO, "EffectMain", "");
  return result;
}

extern "C" DllExport PF_Err EffectMain(PF_Cmd cmd, PF_InData* in_data, PF_OutData* out_data, PF_ParamDef* params[], PF_LayerDef* output, void* extra) {
  try {
    switch (cmd) {
      case PF_Cmd_ABOUT: std::snprintf(out_data->return_msg, sizeof out_data->return_msg, "Puppet Prime 0.1.0\rThreshold Editor"); return PF_Err_NONE;
      case PF_Cmd_GLOBAL_SETUP: return Preparar(in_data, out_data);
      case PF_Cmd_GLOBAL_SETDOWN: esquecer(); encerrar(); return PF_Err_NONE;
      case PF_Cmd_PARAMS_SETUP: return Controles(in_data, out_data);
      case PF_Cmd_FRAME_SETUP: return Tamanho(in_data, out_data, params);
      case PF_Cmd_RENDER: return Desenhar(in_data, params, output);
      case PF_Cmd_UPDATE_PARAMS_UI: mostrar(in_data, params); return PF_Err_NONE;
      case PF_Cmd_EVENT: return Evento(in_data, out_data, params, static_cast<PF_EventExtra*>(extra));
      default: return PF_Err_NONE;
    }
  } catch (const std::bad_alloc&) {
    return PF_Err_OUT_OF_MEMORY;
  } catch (...) {
    return PF_Err_INTERNAL_STRUCT_DAMAGED;
  }
}
