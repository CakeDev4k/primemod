// Acha a coluna de ferramentas pela imagem: um ícone embaixo do outro, sempre à mesma distância, e nada mais.
// Vale em qualquer tema, idioma e lado (em pé ou deitada), porque só compara com o fundo.
#pragma once
#include <windows.h>
#include <algorithm>
#include <cmath>
#include <vector>
namespace barra {
struct Foto {
    int w = 0, h = 0;
    std::vector<DWORD> px;
    DWORD em(int x, int y) const { return px[(size_t)y * w + x]; }
};
inline bool fotografar(HWND j, int w, int h, Foto& f) {
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB};
    void* p = nullptr;
    HDC o = GetDC(j), d = CreateCompatibleDC(o);
    HBITMAP b = CreateDIBSection(d, &bi, DIB_RGB_COLORS, &p, nullptr, 0);
    bool ok = false;
    if (b) {
        HGDIOBJ v = SelectObject(d, b);
        ok = BitBlt(d, 0, 0, w, h, o, 0, 0, SRCCOPY);
        GdiFlush();
        if (ok) { f.w = w; f.h = h; f.px.assign((DWORD*)p, (DWORD*)p + (size_t)w * h); }
        SelectObject(d, v);
        DeleteObject(b);
    }
    DeleteDC(d);
    ReleaseDC(j, o);
    return ok;
}
inline int dif(DWORD a, DWORD b) {
    int m = 0;
    for (int s = 0; s < 24; s += 8) m = std::max(m, std::abs((int)(a >> s & 255) - (int)(b >> s & 255)));
    return m;
}
// centro, meio: do lugar do botão novo, ao longo da coluna e atravessado. passo: de um ícone ao outro. escolhida: a ferramenta acesa.
struct Lugar { bool ok = false, deitada = false; int centro = 0, meio = 0, passo = 0, quantas = 0, escolhida = -1; COLORREF fundo = 0, tinta = RGB(200, 200, 200), aceso = RGB(20, 115, 230); };
inline COLORREF cor(DWORD p) { return RGB(p >> 16 & 255, p >> 8 & 255, p & 255); }
inline Lugar achar(const Foto& f, double e) {
    Lugar r;
    r.deitada = f.w > f.h;
    const int longo = r.deitada ? f.w : f.h, curto = r.deitada ? f.h : f.w;
    if (curto < 24 * e || curto > 110 * e || longo < 200 * e) return r;
    auto em = [&](int a, int c) { return r.deitada ? f.em(a, c) : f.em(c, a); };
    const DWORD fundo = em(2, 2);
    struct Icone { int a0, a1, c0, c1; };
    std::vector<Icone> v;
    for (int a = 0; a < longo; a++) {
        int c0 = curto, c1 = -1;
        for (int c = 0; c < curto; c++) if (dif(em(a, c), fundo) > 22) { c0 = std::min(c0, c); c1 = c; }
        if (c1 < 0) continue;
        // A setinha de quem tem mais ferramentas atrás fica um pouco solta do ícone.
        if (!v.empty() && a - v.back().a1 <= 6 * e) { Icone& i = v.back(); i.a1 = a; i.c0 = std::min(i.c0, c0); i.c1 = std::max(i.c1, c1); }
        else v.push_back({a, a, c0, c1});
    }
    const int n = (int)v.size();
    if (n < 8 || n > 20) return r;
    auto centro = [&](const Icone& i) { return (i.a0 + i.a1) / 2.; };
    const double passo = (centro(v[n - 1]) - centro(v[0])) / (n - 1);
    if (passo < 24 * e || passo > 44 * e) return r;
    double c = 0;
    for (int i = 0; i < n; i++) {
        if (std::fabs(centro(v[i]) - centro(v[0]) - i * passo) > 4.5 * e || v[i].a1 - v[i].a0 > 30 * e || v[i].a1 - v[i].a0 < 8 * e || v[i].c1 - v[i].c0 > 30 * e) return r;
        c += (v[i].c0 + v[i].c1) / 2.;
        // A acesa é um quadrado cheio: os cantos de dentro têm cor.
        const int k = (int)(3 * e);
        const DWORD p = em(v[i].a0 + k, v[i].c0 + k);
        if (v[i].a1 - v[i].a0 > 20 * e && dif(p, fundo) > 60 && !dif(p, em(v[i].a1 - k, v[i].c1 - k))) { r.escolhida = i; r.aceso = cor(p); }
    }
    // A tinta dos ícones: a cor mais longe do fundo num que não está aceso.
    const Icone& q = v[r.escolhida == 1 ? 2 : 1];
    int longe = 0;
    for (int a = q.a0; a <= q.a1; a++) for (int x = q.c0; x <= q.c1; x++) if (const int d = dif(em(a, x), fundo); d > longe) { longe = d; r.tinta = cor(em(a, x)); }
    r.fundo = cor(fundo);
    r.passo = (int)std::lround(passo);
    r.meio = (int)std::lround(c / n);
    r.centro = (int)std::lround(centro(v[0]) + n * passo);
    r.quantas = n;
    r.ok = r.centro + 13 * e < longo;
    return r;
}
}  // namespace barra
