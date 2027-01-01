// A janela de escolher cor, no lugar da do Windows: escura como os menus. Clicar fora ou Esc desiste.
#pragma once
#include "../../nativo/compat/fala.h"
#include "palco.h"
#include <windows.h>
#include <windowsx.h>
#include <gdiplus.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <string>
#include <vector>
namespace cor {
struct Hsv { double h = 0, s = 0, v = 0; };  // h de 0 a 360; s e v de 0 a 1
COLORREF paraRgb(const Hsv& c) {
    auto f = [&](double n) { const double k = std::fmod(n + c.h / 60, 6); return (int)std::lround(255 * (c.v - c.v * c.s * std::max(0., std::min({k, 4 - k, 1.})))); };
    return RGB(f(5), f(3), f(1));
}
// Cinza não tem matiz, e preto nem saturação: ficam os de antes, para a barra não pular para o vermelho.
Hsv paraHsv(COLORREF c, const Hsv& antes) {
    const double r = GetRValue(c) / 255., g = GetGValue(c) / 255., b = GetBValue(c) / 255., M = std::max({r, g, b}), d = M - std::min({r, g, b});
    Hsv x{antes.h, M > 0 ? d / M : antes.s, M};
    if (d > 0) { x.h = 60 * (M == r ? (g - b) / d : M == g ? 2 + (b - r) / d : 4 + (r - g) / d); if (x.h < 0) x.h += 360; }
    return x;
}
std::wstring texto(COLORREF c) { wchar_t t[8]; swprintf(t, 8, L"%02X%02X%02X", GetRValue(c), GetGValue(c), GetBValue(c)); return t; }
COLORREF deTexto(const std::wstring& t) { const unsigned v = wcstoul(t.c_str(), nullptr, 16); return RGB(v >> 16 & 255, v >> 8 & 255, v & 255); }

constexpr int kLarg = 272, kAlto = 354;  // a 100%
constexpr RECT kArea{16, 42, 256, 192}, kBarra{16, 206, 256, 218}, kVer{16, 232, 48, 264}, kCampo{56, 232, 216, 264}, kGotas{224, 232, 256, 264}, kCancelar{16, 306, 98, 338}, kUsar{106, 306, 256, 338};
enum Parte { kNada, kNaArea, kNaBarra, kNoCampo, kNasGotas, kNoUsar, kNoCancelar, kPronta };
struct Estado {
    Hsv c; std::wstring hex; std::vector<COLORREF> prontas; Parte pega = kNada, sobre = kNada; int qual = -1;
    bool todo = true;  // o código inteiro está marcado: a primeira letra o substitui
    float e = 1;
    COLORREF rgb() const { return paraRgb(c); }
    void por(COLORREF x) { c = paraHsv(x, c); hex = texto(x); todo = true; }
};
RECT lugarPronta(int i) { return {16 + i * 24 + i * 2 / 3, 273, 16 + i * 24 + i * 2 / 3 + 18, 289}; }
bool em(const RECT& r, double x, double y) { return x >= r.left && x < r.right && y >= r.top && y < r.bottom; }
Parte parteEm(const Estado& s, double x, double y, int& qual) {
    for (int i = 0; i < (int)s.prontas.size(); i++) if (em(lugarPronta(i), x, y)) { qual = i; return kPronta; }
    if (em({kBarra.left, kBarra.top - 5, kBarra.right, kBarra.bottom + 5}, x, y)) return kNaBarra;
    return em(kArea, x, y) ? kNaArea : em(kCampo, x, y) ? kNoCampo : em(kGotas, x, y) ? kNasGotas : em(kUsar, x, y) ? kNoUsar : em(kCancelar, x, y) ? kNoCancelar : kNada;
}
void arrastar(Estado& s, double x, double y) {
    const double u = std::clamp((x - kArea.left) / (kArea.right - kArea.left), 0., 1.);
    if (s.pega == kNaArea) { s.c.s = u; s.c.v = 1 - std::clamp((y - kArea.top) / (kArea.bottom - kArea.top), 0., 1.); }
    else if (s.pega == kNaBarra) s.c.h = std::min(359.99, u * 360);
    else return;
    s.hex = texto(s.rgb()); s.todo = true;
}
// Com seis letras o código vale na hora; com menos, a cor espera.
void letra(Estado& s, wchar_t c) {
    c = towupper(c);
    if (c == 8) { if (s.todo) s.hex.clear(); else if (!s.hex.empty()) s.hex.pop_back(); s.todo = false; return; }
    if (!((c >= L'0' && c <= L'9') || (c >= L'A' && c <= L'F'))) return;
    if (s.todo) s.hex.clear();
    s.todo = false;
    if (s.hex.size() < 6) s.hex += c;
    if (s.hex.size() == 6) s.c = paraHsv(deTexto(s.hex), s.c);
}
void colar(Estado& s, std::wstring t) {
    std::wstring r;
    for (wchar_t c : t) { if (iswxdigit(c)) r += towupper(c); else if (c != L'#' && c != L' ' && c != L'\r' && c != L'\n') return; }
    if (r.size() == 6) s.por(deTexto(r));
}

void desenhar(HDC dc, const Estado& s) {
    using namespace Gdiplus;
    const float e = s.e;
    const int w = (int)std::lround(kLarg * e), h = (int)std::lround(kAlto * e);
    Bitmap b(w, h, PixelFormat32bppRGB);
    {
        BitmapData d;
        Rect tudo(0, 0, w, h);
        b.LockBits(&tudo, ImageLockModeWrite, PixelFormat32bppRGB, &d);
        auto pinta = [&](const RECT& r, auto f) {
            const int x0 = (int)(r.left * e), x1 = (int)(r.right * e), y0 = (int)(r.top * e), y1 = (int)(r.bottom * e);
            for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) { const COLORREF c = paraRgb(f((x - x0) / (double)(x1 - x0 - 1), (y - y0) / (double)(y1 - y0 - 1))); ((DWORD*)((BYTE*)d.Scan0 + y * d.Stride))[x] = GetRValue(c) << 16 | GetGValue(c) << 8 | GetBValue(c); }
        };
        for (int y = 0; y < h; y++) std::fill_n((DWORD*)((BYTE*)d.Scan0 + y * d.Stride), w, (DWORD)(GetRValue(palco::kFundo) << 16 | GetGValue(palco::kFundo) << 8 | GetBValue(palco::kFundo)));
        pinta(kArea, [&](double x, double y) { return Hsv{s.c.h, x, 1 - y}; });
        pinta(kBarra, [&](double x, double) { return Hsv{std::min(359.99, x * 360), 1, 1}; });
        b.UnlockBits(&d);
    }
    Graphics g(&b);
    g.SetSmoothingMode(SmoothingModeAntiAlias);
    g.SetTextRenderingHint(TextRenderingHintClearTypeGridFit);
    g.ScaleTransform(e, e);
    auto cor = [](COLORREF c) { return Color(255, GetRValue(c), GetGValue(c), GetBValue(c)); };
    auto caixa = [&](const RECT& r, Color fundo, Color fio, float raio = 6) { palco::caixa(g, r, fundo, fio, raio); };
    auto escreve = [&](const std::wstring& t, const RECT& r, const wchar_t* letra_, float tam, Color c, StringAlignment onde) {
        FontFamily fam(letra_); Font f(&fam, tam, FontStyleRegular, UnitPixel); SolidBrush q(c);
        StringFormat m(StringFormat::GenericTypographic()); m.SetAlignment(onde); m.SetLineAlignment(StringAlignmentCenter); m.SetFormatFlags(StringFormatFlagsNoWrap | StringFormatFlagsMeasureTrailingSpaces);
        const RectF a((float)r.left, (float)r.top, (float)(r.right - r.left), (float)(r.bottom - r.top)); g.DrawString(t.c_str(), -1, &f, a, &m, &q);
        RectF o; g.MeasureString(t.c_str(), -1, &f, a, &m, &o); return o;
    };
    const Color fio(255, 74, 74, 82), fundo(255, 15, 15, 17), claro(255, 240, 240, 242), apagado(255, 150, 150, 156);
    auto bolinha = [&](float x, float y) { Pen p1(Color(255, 0, 0, 0), 3), p2(Color(255, 255, 255, 255), 1.6f); g.DrawEllipse(&p1, x - 6, y - 6, 12.f, 12.f); g.DrawEllipse(&p2, x - 6, y - 6, 12.f, 12.f); };
    palco::titulo(g, fala::em(L"Solid Color", L"Cor sólida", L"Color sólido"), kLarg);
    palco::arredondar(g, kArea, 6); palco::arredondar(g, kBarra, 6);
    bolinha((float)(kArea.left + s.c.s * (kArea.right - kArea.left)), (float)(kArea.top + (1 - s.c.v) * (kArea.bottom - kArea.top)));
    bolinha((float)(kBarra.left + s.c.h / 360 * (kBarra.right - kBarra.left)), (kBarra.top + kBarra.bottom) / 2.f);
    caixa(kVer, cor(s.rgb()), fio);
    caixa(kCampo, fundo, fio);
    escreve(L"#", {kCampo.left + 10, kCampo.top, kCampo.left + 24, kCampo.bottom}, L"Segoe UI", 13, apagado, StringAlignmentNear);
    const RECT t{kCampo.left + 24, kCampo.top, kCampo.right - 6, kCampo.bottom};
    if (s.todo && !s.hex.empty()) { const RectF o = escreve(s.hex, t, L"Segoe UI", 13, Color(0, 0, 0, 0), StringAlignmentNear); SolidBrush m(Color(255, 70, 70, 78)); g.FillRectangle(&m, o.X - 2, t.top + 6.f, o.Width + 4, 18.f); }
    const RectF o = escreve(s.hex, t, L"Segoe UI", 13, claro, StringAlignmentNear);
    if (!s.todo) { Pen p(claro, 1); const float x = s.hex.empty() ? (float)t.left : o.X + o.Width + 1.5f; g.DrawLine(&p, x, t.top + 8.f, x, t.bottom - 8.f); }
    caixa(kGotas, s.sobre == kNasGotas || s.pega == kNasGotas ? Color(255, 48, 48, 52) : fundo, fio);
    escreve(L"\uEF3C", kGotas, L"Segoe MDL2 Assets", 14, claro, StringAlignmentCenter);
    for (int i = 0; i < (int)s.prontas.size(); i++) caixa(lugarPronta(i), cor(s.prontas[i]), s.sobre == kPronta && s.qual == i ? claro : fio, 4);
    palco::botao(g, kCancelar, fala::em(L"Cancel", L"Cancelar", L"Cancelar"), false, s.sobre == kNoCancelar);
    palco::botao(g, kUsar, fala::em(L"Use This Color", L"Usar esta cor", L"Usar este color"), true, s.sobre == kNoUsar);
    palco::moldura(g, kLarg, kAlto);
    Graphics(dc).DrawImage(&b, 0, 0, w, h);
}

struct Janela { Estado s; bool fim = false, serve = false; };
COLORREF daTela() { POINT p; GetCursorPos(&p); HDC d = GetDC(nullptr); const COLORREF c = GetPixel(d, p.x, p.y); ReleaseDC(nullptr, d); return c; }
std::wstring copiado(HWND h) {
    std::wstring r;
    if (!OpenClipboard(h)) return r;
    if (HANDLE x = GetClipboardData(CF_UNICODETEXT)) if (const wchar_t* p = (const wchar_t*)GlobalLock(x)) { r.assign(p, wcsnlen(p, std::min<size_t>(GlobalSize(x) / 2, 32))); GlobalUnlock(x); }
    CloseClipboard();
    return r;
}
LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    auto* j = (Janela*)GetWindowLongPtrW(h, GWLP_USERDATA);
    if (!j) return DefWindowProcW(h, m, w, l);
    Estado& s = j->s;
    const double x = GET_X_LPARAM(l) / s.e, y = GET_Y_LPARAM(l) / s.e;
    auto pintar = [&] { InvalidateRect(h, nullptr, FALSE); };
    switch (m) {
        case WM_ERASEBKGND: return 1;
        case WM_PAINT: { PAINTSTRUCT p; desenhar(BeginPaint(h, &p), s); EndPaint(h, &p); return 0; }
        case WM_LBUTTONDOWN: case WM_LBUTTONDBLCLK: {
            int q = -1;
            const Parte p = parteEm(s, x, y, q);
            if (p == kPronta) s.por(s.prontas[q]);
            else if (p == kNoUsar) { j->serve = s.hex.size() == 6; j->fim = j->serve; }
            else if (p == kNoCancelar) j->fim = true;
            else if (p == kNoCampo) s.todo = true;
            else if (p == kNaArea && m == WM_LBUTTONDBLCLK) { j->serve = j->fim = true; }
            else if (p == kNaArea || p == kNaBarra || p == kNasGotas) { s.pega = p; SetCapture(h); arrastar(s, x, y); }
            pintar(); return 0;
        }
        case WM_MOUSEMOVE: {
            if (s.pega == kNasGotas) s.por(daTela());  // segura no conta-gotas, leva até a cor e solta
            else if (s.pega) arrastar(s, x, y);
            else { int q = -1; const Parte p = parteEm(s, x, y, q); if (p == s.sobre && q == s.qual) return 0; s.sobre = p; s.qual = q; }
            pintar(); return 0;
        }
        case WM_LBUTTONUP: if (s.pega) { s.pega = kNada; ReleaseCapture(); pintar(); } return 0;
        case WM_CAPTURECHANGED: s.pega = kNada; return 0;
        case WM_SETCURSOR: SetCursor(LoadCursorW(nullptr, (LPCWSTR)(s.pega == kNasGotas || s.sobre == kNaArea ? IDC_CROSS : s.sobre == kNoCampo ? IDC_IBEAM : IDC_ARROW))); return TRUE;
        case WM_KEYDOWN:
            if (w == VK_ESCAPE) j->fim = true;
            else if (w == VK_RETURN) j->serve = j->fim = s.hex.size() == 6;
            else if (w == 'V' && GetKeyState(VK_CONTROL) < 0) { colar(s, copiado(h)); pintar(); }
            return 0;
        case WM_CHAR: if (GetKeyState(VK_CONTROL) >= 0) { letra(s, (wchar_t)w); pintar(); } return 0;
        case WM_ACTIVATE: if (LOWORD(w) == WA_INACTIVE) j->fim = true; return 0;
        case WM_CLOSE: j->fim = true; return 0;
    }
    return DefWindowProcW(h, m, w, l);
}
// "RRGGBB", ou "" se a pessoa desistiu. onde: na tela.
std::wstring escolher(HWND dono, POINT onde, COLORREF inicio, const std::vector<std::wstring>& ultimas, float e, const std::atomic<bool>& parar) {
    Janela j;
    j.s.e = e; j.s.por(inicio);
    for (const auto& u : ultimas) j.s.prontas.push_back(deTexto(u));
    for (COLORREF c : {RGB(255, 255, 255), RGB(0, 0, 0), RGB(229, 57, 53), RGB(255, 179, 0), RGB(67, 160, 71), RGB(0, 172, 193), RGB(30, 136, 229), RGB(142, 36, 170), RGB(236, 64, 122), RGB(120, 120, 124)}) if (j.s.prontas.size() < 10 && std::find(j.s.prontas.begin(), j.s.prontas.end(), c) == j.s.prontas.end()) j.s.prontas.push_back(c);
    palco::abrir(dono, onde, (int)std::lround(kLarg * e), (int)std::lround(kAlto * e), e, L"ThInserirCor-", proc, &j, j.fim, parar, [](HWND h) { return h; });
    return j.serve && !parar ? texto(j.s.rgb()) : L"";
}
}  // namespace cor
