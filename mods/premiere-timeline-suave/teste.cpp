// As contas da Timeline suave, sem Premiere e sem janela: o que mede a rolagem e o zoom nas fotos, as curvas e as opções.
#include <windows.h>
#include <windowsx.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <deque>
#include <map>
#include <string>
#include <vector>
#include <d3d11.h>
#include <dcomp.h>
#include <dxgi1_2.h>
#include <windhawk_utils.h>
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#define private public  // o caminho da câmera é interno
#include "mod.cpp"
#undef private

static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)

static uint32_t sorteio(uint32_t x) { x ^= x >> 16; x *= 0x45d9f3b; x ^= x >> 16; x *= 0x45d9f3b; return x ^ x >> 16; }
// Sete faixas de clipes. A miniatura não estica com o zoom, como no Premiere.
static Foto timeline(double zoom, double rola, int semente = 0) {
    Foto f; f.w = 600; f.h = 280; f.px.assign((size_t)f.w * f.h, 0x1d1d1d);
    auto bloco = [&](int x0, int y0, int x1, int y1, uint32_t c) { for (int y = y0; y < y1; y++) for (int x = std::max(0, x0); x < std::min(f.w, x1); x++) f.px[(size_t)y * f.w + x] = c; };
    static const uint32_t cor[] = {0x607db2, 0x8c68aa, 0x549276, 0xaa8050};
    for (int v = 0; v < 7; v++) for (int x = 0, i = 0; x < 9000; i++) {
        const uint32_t s = sorteio(semente + v * 7919 + i);
        const int l = 40 + s % 200, e = (int)std::lround(x * zoom - rola), d = (int)std::lround((x + l) * zoom - rola), y = v * 40;
        if (d > 0 && e < f.w) { bloco(e, y + 2, d - 1, y + 38, cor[s % 4]); bloco(e + 2, y + 4, std::min(d - 2, e + 26), y + 36, 0x202020 + (s >> 8 & 0x7f7f7f)); }
        x += l + (s >> 12 & 1 ? 0 : s >> 20 & 31);
    }
    return f;
}

static const wchar_t *g_curvaOp = L"", *g_duracaoOp = L"0";
static int soltas = 0;
static int inteiro(size_t, const wchar_t*) { return _wtoi(g_duracaoOp); }
static wchar_t* textoOp(size_t, const wchar_t*) { soltas++; return _wcsdup(g_curvaOp); }
static void soltarOp(wchar_t* p) { soltas--; free(p); }
static void logOp(size_t, const wchar_t*) {}

int main() {
    // Rolagem: acerta o quanto, e recusa outro lugar da timeline.
    {
        const Foto a = timeline(1, 2000);
        for (int d : {1, 30, -30, 120, -245, 400}) { int r = 9999; CONFERE(quantoRolou(a, timeline(1, 2000 + d), 0, r) && r == d); }
        int r = 9999;
        CONFERE(!quantoRolou(a, timeline(1, 2000, 5000), 0, r));
        CONFERE(!quantoRolou(a, timeline(1.112, 2300), 0, r));  // zoom não é rolagem
    }
    // Zoom em volta do mouse, com a miniatura do mesmo tamanho; e no começo da timeline, em volta da ponta esquerda.
    for (double s : {1.112, 1 / 1.112, 1.15}) {
        const int mouse = 250;
        const Foto a = timeline(1, 2000), b = timeline(s, (2000 + mouse) * s - mouse);
        Escala e;
        CONFERE(medirZoom(a, b, mouse, e, s));
        if (std::fabs(e.s / s - 1) > .006 || std::fabs(e.s * mouse + e.t - mouse) > 2) printf("  zoom %.3f: medi %.4f, o mouse foi para %.1f\n", s, e.s, e.s * mouse + e.t);
        CONFERE(std::fabs(e.s / s - 1) < .006 && std::fabs(e.s * mouse + e.t - mouse) <= 2);
        CONFERE(medirZoom(timeline(1, 0), timeline(s, 0), mouse, e, s) && std::fabs(e.s / s - 1) < .006 && std::fabs(e.t) <= 2);
    }
    {
        Escala e;
        CONFERE(!medirZoom(timeline(1, 2000), timeline(1, 2000), 250, e, 1.112));        // nada mudou
        CONFERE(!medirZoom(timeline(1, 2000), timeline(1, 2000, 5000), 250, e, 1.112));  // outra timeline
    }
    // Toda curva sai do começo, chega ao fim, não volta, e a velocidade declarada é a do caminho.
    for (auto [entra, sai] : {std::pair{1, 1}, {3, 3}, {6, 6}, {0, 2}, {1, 3}, {1, 6}}) {
        Deslize d;
        d.cam_.dura = .3; d.cam_.entra = entra; d.cam_.sai = sai;
        // Parado, e já andando no limite que mirar() aceita.
        for (double v0 : {0., (sai + 2) * 100 / .3}) {
            if (entra != 1 && v0) continue;  // em movimento, mirar() usa sempre a partida comum
            const Deslize::Trilho c{50, v0, 150};
            double x, v, antes = 50;
            d.ponto(c, 0, x, v); CONFERE(std::fabs(x - 50) < 1e-6 && (!entra || std::fabs(v - v0) < 1e-6));
            for (int i = 1; i <= 300; i++) {
                double y, z, w;
                d.ponto(c, i / 300., x, v);
                if (x < antes - 1e-6 || x > 150 + 1e-6) { printf("  curva %d/%d com %.0f: %.4f depois de %.4f\n", entra, sai, v0, x, antes); g_erros++; break; }
                antes = x;
                if (i < 300) { d.ponto(c, i / 300. - 1e-5, y, w); d.ponto(c, i / 300. + 1e-5, z, w); CONFERE(std::fabs((z - y) / (2e-5 * .3) - v) < 1); }
            }
            CONFERE(std::fabs(x - 150) < 1e-6 && std::fabs(v) < 1e-6);
        }
    }
    // As opções do painel chegam, e o que vier errado vira o de fábrica.
    static const ThApi api = {nullptr, nullptr, inteiro, textoOp, soltarOp, logOp};
    Th_Conectar(&api, 1);
    struct Op { const wchar_t *curva, *duracao; int c, d; };
    for (const Op& o : {Op{L"leve", L"100", Deslize::LEVE, 100}, {L"media", L"50", Deslize::MEDIA, 50}, {L"forte", L"300", Deslize::FORTE, 300}, {L"saida", L"200", Deslize::SAIDA, 200}, {L"outra", L"x", Deslize::LEVE, 100}}) {
        g_curvaOp = o.curva; g_duracaoOp = o.duracao;
        Wh_ModSettingsChanged();
        CONFERE(g_curva == o.c && g_duracao == o.d);
    }
    CONFERE(!soltas);
    printf(g_erros ? "%d erros\n" : "tudo certo\n", g_erros);
    return g_erros != 0;
}
