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
constexpr int kLargo = 140;  // até quatro colunas, a 100%
inline COLORREF cor(DWORD p) { return RGB(p >> 16 & 255, p >> 8 & 255, p & 255); }
// Numa timeline baixa (tela pequena, notebook) o Premiere arruma as ferramentas em duas ou três colunas, enchendo uma fileira de cada
// vez: o botão novo vai na primeira casa vaga, e não embaixo de tudo.
inline Lugar achar(const Foto& f, double e) {
    Lugar r;
    r.deitada = f.w > f.h;
    const int longo = r.deitada ? f.w : f.h, curto = r.deitada ? f.h : f.w;
    if (curto < 24 * e || curto > kLargo * e || longo < 200 * e) return r;
    auto em = [&](int a, int c) { return r.deitada ? f.em(a, c) : f.em(c, a); };
    const DWORD fundo = em(2, 2);
    struct Icone { int a0, a1, c0, c1; };
    std::vector<std::pair<int, int>> fileiras;
    for (int a = 0; a < longo; a++) {
        bool tem = false;
        for (int c = 0; c < curto && !tem; c++) tem = dif(em(a, c), fundo) > 22;
        if (!tem) continue;
        // A setinha de quem tem mais ferramentas atrás fica um pouco solta do ícone.
        if (!fileiras.empty() && a - fileiras.back().second <= 6 * e) fileiras.back().second = a; else fileiras.push_back({a, a});
    }
    const int m = (int)fileiras.size();
    if (m < 3 || m > 20) return r;
    std::vector<std::vector<Icone>> v(m);
    size_t colunas = 0;
    int n = 0;
    for (int k = 0; k < m; k++) {
        for (int c = 0; c < curto; c++) {
            int a0 = longo, a1 = -1;
            for (int a = fileiras[k].first; a <= fileiras[k].second; a++) if (dif(em(a, c), fundo) > 22) { a0 = std::min(a0, a); a1 = a; }
            if (a1 < 0) continue;
            if (!v[k].empty() && c - v[k].back().c1 <= 6 * e) { Icone& i = v[k].back(); i.c1 = c; i.a0 = std::min(i.a0, a0); i.a1 = std::max(i.a1, a1); }
            else v[k].push_back({a0, a1, c, c});
        }
        colunas = std::max(colunas, v[k].size());
        n += (int)v[k].size();
    }
    if (n < 8 || n > 20 || colunas > 4 || v[0].size() != colunas) return r;
    // Só a última fileira pode estar incompleta. Deitada, quem se enche é a linha de cima, e as de baixo acabam antes.
    size_t vaga = m;
    for (int k = m - 1; k >= 0; k--) if (v[k].size() < colunas) vaga = k;
    for (int k = 0; k + 1 < m; k++) if (v[k + 1].size() > v[k].size() || (!r.deitada && v[k].size() != colunas)) return r;
    auto centro = [&](const Icone& i) { return (i.a0 + i.a1) / 2.; };
    auto meio = [&](const Icone& i) { return (i.c0 + i.c1) / 2.; };
    const double passo = (centro(v[m - 1][0]) - centro(v[0][0])) / (m - 1);
    if (passo < 24 * e || passo > 44 * e) return r;
    std::vector<double> c(colunas, 0);
    std::vector<int> quantos(colunas, 0);
    const Icone *apagada = nullptr, *quadrado = nullptr;
    for (int k = 0, i = 0; k < m; k++) for (size_t j = 0; j < v[k].size(); j++, i++) {
        const Icone& q = v[k][j];
        if (std::fabs(centro(q) - centro(v[0][0]) - k * passo) > 4.5 * e || q.a1 - q.a0 > 30 * e || q.a1 - q.a0 < 8 * e || q.c1 - q.c0 > 30 * e) return r;
        if (colunas > 1 && std::fabs(meio(q) - meio(v[0][j])) > 4.5 * e) return r;
        if (j && (meio(q) - meio(v[k][j - 1]) < 24 * e || meio(q) - meio(v[k][j - 1]) > 44 * e)) return r;
        c[j] += meio(q);
        quantos[j]++;
        // A acesa é um quadrado cheio: os cantos de dentro têm cor.
        const int d = (int)(3 * e);
        const DWORD p = em(q.a0 + d, q.c0 + d);
        if (q.a1 - q.a0 > 20 * e && dif(p, fundo) > 60 && !dif(p, em(q.a1 - d, q.c1 - d))) { r.escolhida = i; r.aceso = cor(p); quadrado = &q; }
    }
    // Até o Premiere 24 a acesa não tem quadrado: é o próprio desenho dela que fica colorido, no meio dos cinzas. Com o destaque cinza no
    // Tema nenhum é colorido, e aí o botão aceso também é cinza.
    auto viva = [](DWORD p) { const int x = p >> 16 & 255, y = p >> 8 & 255, z = p & 255; return std::max({x, y, z}) - std::min({x, y, z}); };
    for (int k = 0, i = 0; k < m; k++) for (size_t j = 0; j < v[k].size(); j++, i++) {
        const Icone& q = v[k][j];
        if (&q == quadrado) continue;
        DWORD mais = fundo;
        for (int a = q.a0; a <= q.a1; a++) for (int x = q.c0; x <= q.c1; x++) if (const DWORD p = em(a, x); viva(p) > viva(mais)) mais = p;
        if (viva(mais) > viva(fundo) + 80) { if (!quadrado && r.escolhida < 0) { r.escolhida = i; r.aceso = cor(mais); } }
        else if (i && !apagada) apagada = &q;
    }
    // A tinta dos ícones: a cor mais longe do fundo num que não está aceso.
    int longe = 0;
    if (apagada) for (int a = apagada->a0; a <= apagada->a1; a++) for (int x = apagada->c0; x <= apagada->c1; x++) if (const int d = dif(em(a, x), fundo); d > longe) { longe = d; r.tinta = cor(em(a, x)); }
    r.fundo = cor(fundo);
    if (r.escolhida < 0 && apagada) { auto meia = [](int a, int b) { return (a * 45 + b * 55) / 100; }; r.aceso = RGB(meia(GetRValue(r.tinta), GetRValue(r.fundo)), meia(GetGValue(r.tinta), GetGValue(r.fundo)), meia(GetBValue(r.tinta), GetBValue(r.fundo))); }
    r.passo = (int)std::lround(passo);
    const size_t casa = vaga < (size_t)m ? v[vaga].size() : 0;
    r.meio = (int)std::lround(c[casa] / quantos[casa]);
    r.centro = (int)std::lround(centro(v[0][0]) + vaga * passo);
    r.quantas = n;
    r.ok = r.centro + 13 * e < longo;
    return r;
}
}  // namespace barra
