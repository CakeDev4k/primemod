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
static int g_linhas = 0;  // quantas linhas da tela o mod copiou
#define BitBlt(a, b, c, w, h, ...) (g_linhas += (h), BitBlt(a, b, c, w, h, __VA_ARGS__))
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

// Uma timeline numa janela invisível, mas com imagem própria: 34 linhas de régua, as faixas, e a barra embaixo.
static double g_rola = 2000;
static void pintarJanela(HDC d) {
    Foto f = timeline(1, g_rola), t; t.w = f.w; t.h = 340; t.px.assign((size_t)t.w * t.h, 0x1d1d1d);
    for (int x = 0; x < t.w; x++) if (const int q = x + (int)g_rola; sorteio(q / 7) % 3 == 0 && q % 7 < 3) for (int y = 6; y < 28; y++) t.px[(size_t)y * t.w + x] = 0xb0b0b0;
    std::copy(f.px.begin(), f.px.end(), t.px.begin() + (size_t)34 * t.w);
    BITMAPINFO bi{}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), t.w, -t.h, 1, 32, BI_RGB, 0, 0, 0, 0, 0};
    SetDIBitsToDevice(d, 0, 0, t.w, t.h, 0, 0, 0, t.h, t.px.data(), &bi, DIB_RGB_COLORS); GdiFlush();
}
static LRESULT CALLBACK procJanela(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_PAINT) { PAINTSTRUCT p; HDC d = BeginPaint(h, &p); pintarJanela(d); EndPaint(h, &p); return 0; }
    return DefWindowProcW(h, m, w, l);
}
static HWND abrirJanela() {
    WNDCLASSW k{}; k.lpfnWndProc = procJanela; k.lpszClassName = L"ThSuaveTl"; RegisterClassW(&k);
    HWND h = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED | WS_EX_TRANSPARENT, L"ThSuaveTl", L"DroverLord - TabPanel Window", WS_POPUP, 0, 0, 600, 340, nullptr, nullptr, nullptr, nullptr);
    SetLayeredWindowAttributes(h, 0, 0, LWA_ALPHA); ShowWindow(h, SW_SHOWNOACTIVATE); UpdateWindow(h);
    achar::g_tl = {}; achar::g_tl.h = h; achar::g_tl.tam = {600, 340}; achar::g_tl.dir = 600; achar::g_tl.regua = 30; achar::g_tl.fundo = 312; achar::g_tl.visto = GetTickCount64();
    return h;
}
// Um giro da roda. O Premiere anda 30 pontos a cada 120, e junta: com a Timeline leve ligada, os giros da fila entram nesta mesma mensagem.
static void girar(HWND h, int fila) {
    for (int i = 0; i < fila; i++) PostMessageW(h, WM_MOUSEWHEEL, MAKEWPARAM(0, -120), MAKELPARAM(300, 150));
    const MSG m{h, WM_MOUSEWHEEL, MAKEWPARAM(0, -120), MAKELPARAM(300, 150), 0, {}};
    achar::g_tl.visto = GetTickCount64();
    entregar(&m, [&](const MSG* q) -> LRESULT {
        int giro = GET_WHEEL_DELTA_WPARAM(q->wParam);
        for (MSG p; PeekMessageW(&p, h, WM_MOUSEWHEEL, WM_MOUSEWHEEL, PM_NOREMOVE | PM_NOYIELD) && PeekMessageW(&p, h, WM_MOUSEWHEEL, WM_MOUSEWHEEL, PM_REMOVE | PM_NOYIELD);) giro += GET_WHEEL_DELTA_WPARAM(p.wParam);
        g_rola += -giro / 4; InvalidateRect(h, nullptr, FALSE); UpdateWindow(h); return 0;
    });
}
static void naJanela() {
    ID3D11Device* placa = nullptr; D3D_FEATURE_LEVEL n;
    if (FAILED(D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_WARP, nullptr, D3D11_CREATE_DEVICE_BGRA_SUPPORT, nullptr, 0, D3D11_SDK_VERSION, &placa, &n, nullptr))) { printf("sem Direct3D aqui: a parte da janela fica sem teste\n"); return; }
    g_placa = placa; g_placaPronta = 1;
    HWND h = abrirJanela(); girar(h, 0); CONFERE(g_d && g_de == h); if (!g_d) return;
    // Um giro anda 30. Três numa mensagem só andam 90, e o próximo, sozinho, tem de ser previsto em 30.
    auto porGiro = [] { const auto& k = g_d->sabido_[0]; return k.giro ? (double)k.passo * -120 / k.giro : 0.; };
    CONFERE(std::fabs(porGiro() - 30) < 1.5); g_d->parar(); girar(h, 2);
    if (std::fabs(porGiro() - 30) >= 1.5) printf("  tres giros juntos: aprendeu %.0f por giro, sao 30\n", porGiro()); CONFERE(std::fabs(porGiro() - 30) < 1.5);
    g_d->parar(); girar(h, 0); CONFERE(std::fabs(porGiro() - 30) < 1.5 && g_d->palpite_ == 30);
    // Esperando a régua, a cada 10 ms: copia só a régua, e não a timeline inteira.
    { g_d->pendente_ = true; g_d->conferir_ = true; g_linhas = 0; const int r = g_d->regua_; LARGE_INTEGER f, a, z; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&a); g_d->verRegua(); QueryPerformanceCounter(&z);
      if (g_linhas > r) printf("  olhando a regua: %d linhas copiadas, ela tem %d\n", g_linhas, r); CONFERE(r > 0 && g_linhas == r); printf("olhar a regua: %.2f ms\n", (z.QuadPart - a.QuadPart) * 1000. / f.QuadPart); }
    DestroyWindow(h); soltar();
    // Fechar a janela de uma sequência e abrir outra não deixa nada para trás.
    const DWORD era = GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS);
    for (int i = 0; i < 8; i++) { h = abrirJanela(); girar(h, 0); CONFERE(g_d); DestroyWindow(h); soltar(); }
    const int sobrou = (int)GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS) - (int)era; if (sobrou > 1) printf("  8 trocas de sequencia: %d objetos do Windows perdidos\n", sobrou); CONFERE(sobrou <= 1);
    g_naoDa = false; if (g_ctl) SendMessageW(g_ctl, kAcabou, 0, 0); CONFERE(!g_ctl && !g_d);
    const ULONG donos = (placa->AddRef(), placa->Release()); if (donos != 1) printf("  a placa ainda tem %lu donos\n", donos); CONFERE(donos == 1); placa->Release(); g_placa = nullptr;
}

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
    // O pé da timeline: a foto vai até a linha em que a barra de rolagem começa, com agulha, clipe ou risco de faixa no caminho.
    for (int borda : {6, 4, 9}) {
        Foto f; f.w = 400; f.h = 16; f.px.assign(400 * 16, 0xff0f0f0f);
        for (int y = 0; y < 16; y++) for (int x = 0; x < 400; x++) if (y >= borda && y < borda + 13) f.px[y * 400 + x] = 0xff191919; else if (y < borda && (x == 90 || y == 1)) f.px[y * 400 + x] = 0xffe86e6e;
        CONFERE(fimDasFaixas(f, 2) == borda);
        for (int y = 0; y < borda; y++) for (int x = 200; x < 330; x++) f.px[y * 400 + x] = 0xff8f0f91;
        CONFERE(fimDasFaixas(f, 2) == borda);
        std::fill(f.px.begin(), f.px.end(), 0xff0f0f0f);
        CONFERE(fimDasFaixas(f, 7) == 7);
    }
    CONFERE(!soltas);
    naJanela();
    printf(g_erros ? "%d erros\n" : "tudo certo\n", g_erros);
    return g_erros != 0;
}
