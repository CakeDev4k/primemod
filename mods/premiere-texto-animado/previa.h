// A miniatura de cada preset no menu, feita pelo mesmo motor do efeito (efeitos/texto/src/motor.cpp): é o que vai para o texto.
#pragma once
#include <algorithm>
#include <functional>
#include <map>
#include <vector>
#include "../../nativo/compat/previa.h"
// A miniatura é pequena: aqui o motor trabalha na própria thread da tela, sem criar outras dentro do Premiere.
#define TXT_SEM_THREADS
namespace thr {
struct SoUma { void run(int n, const std::function<void(int, int)>& f) { if (n > 0) f(0, n); } };
inline SoUma& pool() { static SoUma p; return p; }
inline void shutdownPool() {}
}
#include "../../efeitos/texto/src/motor.cpp"
#include "previas.h"
namespace previa {
constexpr int kLarg = 96, kAlt = 30;
constexpr double kPausa = .7;
struct Folha { int w = 0, h = 0; std::vector<uint32_t> px; };
// O texto de amostra, na cor da linha. Sem palavras de um idioma só; quem anima por palavra ou por linha precisa de mais de uma.
inline const Folha& folha(int por, int w, int h, COLORREF tinta) {
    static std::map<std::vector<int>, Folha> guardadas;
    if (guardadas.size() > 24) guardadas.clear();
    Folha& f = guardadas[{por == txt::POR_PALAVRA || por == txt::POR_LINHA ? por : 1, w, h, (int)tinta}];
    if (f.w) return f;
    f.w = w; f.h = h; f.px.assign((size_t)w * h, 0);
    BITMAPINFO b{};
    b.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB, 0, 0, 0, 0, 0};
    uint32_t* p = nullptr;
    HDC d = CreateCompatibleDC(nullptr);
    HBITMAP m = CreateDIBSection(d, &b, DIB_RGB_COLORS, (void**)&p, nullptr, 0);
    if (m) {
        const bool linhas = por == txt::POR_LINHA;
        HFONT l = CreateFontW(-(linhas ? h * 38 / 100 : h * 58 / 100), 0, 0, 0, FW_BOLD, 0, 0, 0, DEFAULT_CHARSET, 0, 0, ANTIALIASED_QUALITY, 0, L"Segoe UI");
        HGDIOBJ vm = SelectObject(d, m), vl = SelectObject(d, l);
        SetBkMode(d, TRANSPARENT); SetTextColor(d, RGB(255, 255, 255));
        // Um respiro entre as letras: encostadas, o motor as leria como uma só.
        SetTextCharacterExtra(d, std::max(1, h / 18));
        if (linhas) for (int k = 0; k < 2; k++) { RECT r = {0, k * h / 2, w, (k + 1) * h / 2}; DrawTextW(d, L"Abcde", -1, &r, DT_CENTER | DT_VCENTER | DT_SINGLELINE); }
        else { RECT r = {0, 0, w, h}; DrawTextW(d, por == txt::POR_PALAVRA ? L"Ab Cd Ef" : L"Abcde", -1, &r, DT_CENTER | DT_VCENTER | DT_SINGLELINE); }
        GdiFlush();
        const uint32_t cor = GetRValue(tinta) << 16 | GetGValue(tinta) << 8 | GetBValue(tinta);
        for (size_t i = 0; i < f.px.size(); i++) if (const uint32_t a = p[i] >> 8 & 255) f.px[i] = a << 24 | cor;
        SelectObject(d, vl); SelectObject(d, vm); DeleteObject(l); DeleteObject(m);
    }
    DeleteDC(d);
    return f;
}
// O que cabe na miniatura: quem vem de muito longe, ou enorme, sairia dela em fatias. O jeito do movimento é o mesmo.
inline void caber(txt::Ajustes& a) {
    auto ate = [](float& v, float m) { v = std::clamp(v, -m, m); };
    if (!a.mascara) ate(a.y, 95);
    ate(a.x, 260); ate(a.escala, 190); ate(a.escalaX, 260); ate(a.desfoque, 22); ate(a.quiquePulo, 40);
}
// Quanto da animação passou neste instante; devolve quanto a miniatura inteira aparece, de 0 a 1. Parada, ela é o texto pronto.
// Cada volta começa e acaba nele, e o texto some e volta aos poucos: nem ao chegar o mouse nem ao repetir há salto.
inline float instante(txt::Ajustes& a, bool continuo, bool sai, double dura, double seg) {
    constexpr double kSome = .16, kVazio = .1;
    a.entra = 100; a.sai = 0;
    if (continuo) {
        const float f = float(std::clamp(seg / .35, 0., 1.));
        a.ondaY *= f; a.ondaGiro *= f; a.ondaEscala *= f; a.tremor *= f; a.segundos = std::max(0., seg); return 1;
    }
    if (seg < 0) return 1;
    // O bounce vem depois de chegar: o descanso espera ele acabar.
    const double balanca = std::min(1.4, txt::descansa(a)), volta = dura + kPausa + balanca + kSome + kVazio, t = std::fmod(seg, volta);
    if (sai) {
        const double u = t - balanca - .12, some = u - dura - kVazio;
        if (some > 0) return float(std::min(1., some / kSome));  // foi, e o texto volta para a próxima
        a.sai = float(std::clamp(u / dura, 0., 1.) * 100); a.cSai.tem = true; a.cSai.dura = float(dura); a.cSai.desde = u; return 1;
    }
    if (t < kSome) return float(1 - t / kSome);
    const double u = t - kSome - kVazio;
    a.entra = float(std::clamp(u / dura, 0., 1.) * 100); a.cEntra.tem = true; a.cEntra.dura = float(dura); a.cEntra.desde = u; return 1;
}
// n: o lugar em presets(). Falso: nada a desenhar.
inline bool fazer(size_t n, bool continuo, bool sai, uint32_t* px, int w, int h, double seg, COLORREF tinta) {
    static const std::vector<Previa> todas = previas();
    if (n >= todas.size() || w < 8 || h < 8) return false;
    txt::Ajustes a = todas[n].a;
    caber(a);
    const float aparece = instante(a, continuo, sai, todas[n].dura > 0 ? todas[n].dura : 1, seg);
    const Folha& f = folha(a.por, w, h, tinta);
    const txt::Quadro de{(void*)f.px.data(), w * 4, w, h, false, 3}, para{px, w * 4, w, h, false, 3};
    std::fill(px, px + (size_t)w * h, 0u);
    if (txt::parado(a)) txt::copiar(de, para); else txt::animar(*txt::ler(de), a, de, para);
    for (size_t i = 0; i < (size_t)w * h; i++) {
        // A borda some aos poucos: o que passa dela não acaba num corte reto.
        const int x = int(i) % w, y = int(i) / w, bx = std::min(x, w - 1 - x) + 1, by = std::min(y, h - 1 - y) + 1, fx = std::max(1, w / 12), fy = std::max(1, h / 7);
        const uint32_t p = px[i], al = uint32_t((p >> 24) * aparece * std::min(1.f, float(bx) / fx) * std::min(1.f, float(by) / fy) + .5f);
        px[i] = al << 24 | ((p >> 16 & 255) * al + 127) / 255 << 16 | ((p >> 8 & 255) * al + 127) / 255 << 8 | ((p & 255) * al + 127) / 255;
    }
    return true;
}
}  // namespace previa
