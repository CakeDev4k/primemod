// Acha a timeline do Premiere pela imagem dela: régua, faixas e onde cada parte começa.
// Cópia do que o mod Gestos do mouse faz (premiere-gestos-mouse/mod.cpp). Mudou lá, mude aqui:
// o teste deste mod não percebe a diferença.
#pragma once
#include <windows.h>
#include <algorithm>
#include <cmath>
#include <vector>
namespace achar {
struct Foto {
    int w = 0, h = 0;
    std::vector<DWORD> px;
    DWORD em(int x, int y) const { return px[(size_t)y * w + x]; }
};
bool fotografar(HWND j, RECT r, Foto& f) {
    f.w = r.right - r.left; f.h = r.bottom - r.top;
    if (f.w < 8 || f.h < 1 || f.w > 16000 || f.h > 8000) return false;
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), f.w, -f.h, 1, 32, BI_RGB};
    void* p = nullptr;
    HDC o = GetDC(j), d = CreateCompatibleDC(o);
    HBITMAP b = CreateDIBSection(d, &bi, DIB_RGB_COLORS, &p, nullptr, 0);
    bool ok = false;
    if (b) {
        HGDIOBJ v = SelectObject(d, b);
        ok = BitBlt(d, 0, 0, f.w, f.h, o, r.left, r.top, SRCCOPY);
        GdiFlush();
        if (ok) f.px.assign((DWORD*)p, (DWORD*)p + (size_t)f.w * f.h);
        SelectObject(d, v);
        DeleteObject(b);
    }
    DeleteDC(d);
    ReleaseDC(j, o);
    return ok;
}
int dif(DWORD a, DWORD b) {
    int m = 0;
    for (int s = 0; s < 24; s += 8) m = std::max(m, std::abs((int)(a >> s & 255) - (int)(b >> s & 255)));
    return m;
}

// Os risquinhos de uma régua de tempo: finos e à mesma distância, muito ou pouco afastados conforme
// o zoom. Vale em qualquer tema, porque só compara cada ponto com os vizinhos.
struct Regua { int y = -1, esq = 0, dir = 0, vao = 0, bons = 0; };
bool linhaDeRegua(const Foto& f, int y, Regua& r) {
    static thread_local std::vector<int> xs;
    xs.clear();
    for (int x = 4; x < f.w - 4;) {
        int n = 0;
        while (n < 4 && x + n < f.w - 4 && dif(f.em(x + n, y), f.em(x - 1, y)) > 40) n++;
        if (n >= 1 && n <= 3 && dif(f.em(x + n, y), f.em(x - 1, y)) < 12) { xs.push_back(x); x += n + 1; }
        else x += std::max(1, n);
    }
    // A maior sequência de vãos iguais. A agulha esconde alguns riscos, e a pontinha dela parece um a mais.
    r = {};
    // Por isso o vão se tenta com o vizinho e com o seguinte.
    for (size_t i = 0; i + 1 < xs.size(); i++) for (size_t prox = i + 1; prox < std::min(i + 3, xs.size()); prox++) {
        const int vao = xs[prox] - xs[i];
        if (vao < 4 || (int)xs.size() - (int)i <= r.bons) continue;
        int fim = xs[prox], bons = 1, fora = 0;
        for (size_t k = prox + 1; k < xs.size() && fora < 3; k++) {
            const int d = xs[k] - fim, vezes = std::max(1, (int)std::lround(d / (double)vao));
            if (vezes > 2 + 60 / vao) break;
            // A conta quebrada do zoom faz um vão variar de um ponto.
            if (std::abs(d - vezes * vao) > vezes) { fora++; continue; }
            bons += vezes == 1;
            fora = 0;
            fim = xs[k];
        }
        if (bons >= 3 && (bons > r.bons || (bons == r.bons && fim - xs[i] > r.dir - r.esq))) r = {y, xs[i], fim, vao, bons};
    }
    // Com um risco tapado logo no começo, a conta parte do seguinte: volta aos que caem no mesmo compasso.
    for (size_t i = xs.size(); i-- > 0 && r.vao;) {
        const int d = r.esq - xs[i], vezes = (int)std::lround(d / (double)r.vao);
        if (d <= 0) continue;
        if (vezes > 2 + 60 / r.vao) break;
        if (vezes >= 1 && std::abs(d - vezes * r.vao) <= vezes) r.esq = xs[i];
    }
    return (r.dir - r.esq) * 3 > f.w;  // letras também têm traços finos, mas não ocupam o painel
}
// Os riscos são de pé: três linhas seguidas precisam dizer o mesmo. Vale a linha com mais riscos certos;
// as de baixo, onde a agulha afina e atrapalha a conta, só dizem até onde a régua desce.
bool acharRegua(const Foto& f, Regua& r) {
    Regua a, b;
    int iguais = 0;
    r = {};
    for (int y = 0; y < f.h; y++, b = a) {
        if (!linhaDeRegua(f, y, a)) { a = {}; iguais = 0; continue; }
        iguais = a.vao == b.vao && a.dir == b.dir ? iguais + 1 : 1;
        if (iguais >= 3 && a.bons > r.bons) r = a;
        else if (r.y == y - 1 && a.dir == r.dir) r.y = y;
    }
    return r.y >= 0;
}

// O ícone de sync, igual em toda faixa e que só a timeline tem (o mesmo que "Arrastar nas faixas" procura).
constexpr const char* kSync[2][14] = {
    {"0000000000000000",
     "0062000000000000",
     "0028200000000000",
     "0032824998000000",
     "0090282009999800",
     "0090028209999900",
     "0089942824009900",
     "0000000282009900",
     "0089999428209900",
     "0090000002824900",
     "0090000003282400",
     "0089999998028200",
     "0000000000002700",
     "0000000000000000"},
    {"0000000000000000",
     "0000000000000000",
     "0000000000000000",
     "0099999999000000",
     "0090000009999800",
     "0090000009999900",
     "0099999999009900",
     "0000000000009900",
     "0099999999009900",
     "0090000009999900",
     "0090000009999800",
     "0099999999000000",
     "0000000000000000",
     "0000000000000000"}};
float parecido(const Foto& f, float e, int cy, int qual) {
    float a[224], ma = 0, mb = 0, ab = 0, aa = 0, bb = 0;
    for (int i = 0; i < 224; i++) {
        const int x = (int)((8 + i % 16 + .5f) * e), y = (int)((cy - 7 + i / 16 + .5f) * e);
        const DWORD c = x < f.w && y >= 0 && y < f.h ? f.em(x, y) : 0;
        a[i] = ((c & 255) + (c >> 8 & 255) + (c >> 16 & 255)) / 3.f;
        ma += a[i] / 224; mb += (kSync[qual][i / 16][i % 16] - '0') / 224.f;
    }
    for (int i = 0; i < 224; i++) { const float p = a[i] - ma, q = kSync[qual][i / 16][i % 16] - '0' - mb; ab += p * q; aa += p * p; bb += q * q; }
    return aa < 224 * 9 ? 0 : std::abs(ab) / std::sqrt(aa * bb);
}

float escala(HWND h) { return GetDpiForWindow(h) / 96.f; }
bool ehPainel(HWND h) {
    wchar_t t[48] = L"";
    InternalGetWindowText(h, t, 48);
    return !wcscmp(t, L"DroverLord - TabPanel Window");
}
// Onde a coluna do sync e as faixas começam, a 100%: no visual novo e no antigo (até o 24), medidos no 27.0.1 e no 24.0.
struct Medida { int sync, faixas; };
constexpr Medida kMedidas[2] = {{80, 205}, {94, 236}};
int g_medida = 0;
bool temFaixas(HWND h, float e, int alto) {
    for (int m : {g_medida, 1 - g_medida}) {
        Foto f;
        if (!fotografar(h, {(LONG)(kMedidas[m].sync * e), 0, (LONG)((kMedidas[m].sync + 32) * e) + 1, alto}, f)) return false;
        for (int y = 60; y < alto / e - 8; y++) if (parecido(f, e, y, 0) > .7f || parecido(f, e, y, 1) > .7f) { g_medida = m; return true; }
    }
    return false;
}

struct Linha {  // a timeline, em pontos da janela
    HWND h = nullptr;
    SIZE tam{};
    int esq = 0, dir = 0, regua = 0, fundo = 0;  // regua: a linha de baixo dela; as faixas vão daí até o fundo
    float e = 1;
    ULONGLONG visto = 0;
    bool dentro(POINT p) const { return p.x >= esq && p.x < dir && p.y > regua + 3 * e && p.y < fundo; }
};
Linha g_tl;
bool ehTimeline(HWND h, bool denovo) {
    RECT c;
    if (!GetClientRect(h, &c)) return false;
    const bool mesma = g_tl.h == h && g_tl.tam.cx == c.right && g_tl.tam.cy == c.bottom;
    if (mesma && !denovo && GetTickCount64() - g_tl.visto < 1000) return true;
    const float e = escala(h);
    if (c.right < 260 * e || c.bottom < 120 * e || !temFaixas(h, e, c.bottom)) return false;
    Foto f;
    Regua r;
    const int topo = (int)(24 * e);
    if (!fotografar(h, {0, topo, c.right, (LONG)(76 * e)}, f)) return false;
    if (acharRegua(f, r) && r.dir > c.right / 2) {
        // O começo das faixas fica no máximo um vão antes do primeiro risco, ou dois se a agulha tapa um; de fábrica é em kMedidas.
        g_tl = {h, {c.right, c.bottom}, std::clamp((int)(kMedidas[g_medida].faixas * e), r.esq - 2 * r.vao + 1, r.esq), 0, r.y + topo, 0, e, 0};
    } else if (!mesma) {
        // Com o zoom no máximo quase não há riscos: valem as medidas de fábrica até aparecerem.
        g_tl = {h, {c.right, c.bottom}, (int)(kMedidas[g_medida].faixas * e), 0, (int)((g_medida ? 43 : 56) * e), 0, e, 0};
    }
    g_tl.dir = (int)(c.right - 32 * e);
    g_tl.fundo = (int)(c.bottom - 28 * e);
    g_tl.visto = GetTickCount64();
    return true;
}

}  // namespace achar
