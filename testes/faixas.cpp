// Exercita "Arrastar nas faixas" sem Premiere: uma timeline de mentira, fora da tela, com
// os ícones de verdade, que responde a clique, realce e demora como a de lá.
#include <windows.h>
#include <map>
#include <string>
#include <vector>
static POINT g_falsoMouse{}; static bool g_falsoBotao = false, g_falsoEsc = false;
static HDC g_tela = nullptr;
static float g_esc = 1;
static SHORT falsaTecla(int k) { return (k == VK_LBUTTON && g_falsoBotao) || (k == VK_ESCAPE && g_falsoEsc) ? (SHORT)0x8000 : 0; }
#define GetAsyncKeyState falsaTecla
static bool g_falsoAlt = false;
#define GetKeyState(k) (SHORT)((k) == VK_MENU && g_falsoAlt ? -127 : 0)
#define GetCursorPos(p) (*(p) = g_falsoMouse, TRUE)
#define ScreenToClient(h, p) TRUE
#define GetDC(h) g_tela
#define ReleaseDC(h, d) 1
#define GetDpiForWindow(h) (UINT)(96 * g_esc)
#define WH_MOD
#include "../nativo/compat/windhawk_api.h"
#define TH_SEM_DIARIO
#include "../nativo/mods/premiere-arrastar-faixas.cpp"
#include "faixas-icones.h"

static int g_erros = 0, g_cliques = 0;
static std::string tudo();
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s  [%s cliques %d fase %d]\n", __LINE__, #c, tudo().c_str(), g_cliques, (int)g.fase); g_erros++; } } while (0)

struct Linha { char tipo; int y; bool on[5]; };  // tipo: C, V ou A; y é o centro
static std::vector<Linha> g_l;
static int g_demora = 0, g_mic = 0, g_fonte = 0, g_apertos = 0, g_hover = -1, g_hoverC = 0, g_ap = -1, g_apC = 0;
static bool g_realce = true, g_surda = false;
static COLORREF g_base = 0x0F0F0F;
static void icone(int x, int y, const unsigned* v, DWORD realce, bool escuro = false) {
    for (int j = 0; j < 16; j++) for (int i = 0; i < 24; i++) {
        unsigned c = v[j * 24 + i];
        if (c == 0x0F0F0F) c = realce ? realce : g_base;
        else if (escuro) c = 0x202020;
        SetPixel(g_tela, x + i, y - 8 + j, RGB(c >> 16 & 255, c >> 8 & 255, c & 255));
    }
}
static void pintar() {
    RECT r = {0, 0, 210, 700}; HBRUSH b = CreateSolidBrush(g_base); HDC d = g_tela;
    // Desenha a 100% e amplia: serve para as outras escalas do Windows.
    HDC m = CreateCompatibleDC(d); HBITMAP bm = CreateCompatibleBitmap(d, 210, 700); HGDIOBJ v = SelectObject(m, bm);
    g_tela = m; FillRect(m, &r, b); DeleteObject(b);
    for (int i = 0; i < (int)g_l.size(); i++) {
        auto& l = g_l[i]; auto h = [&](int c) { return g_realce && g_hover == i && g_hoverC == c ? 0x2E2E2Eu : 0u; };
        icone(36, l.y, l.on[0] ? kFechado : kAberto, h(0)); icone(60, l.y, l.on[1] ? kAlvoSim : kAlvoNao, h(1)); icone(84, l.y, l.on[2] ? kSyncSim : kSyncNao, h(2));
        if (l.tipo == 'A') {
            icone(108, l.y, l.on[3] ? kMSim : kMNao, h(3)); icone(156, l.y, kMic, 0);
            icone(132, l.y, kSNao, l.on[4] ? 0xE6C83Cu : h(4), l.on[4]);
        } else {
            icone(108, l.y, l.on[3] ? kOlhoNao : l.on[0] ? kOlhoFraco : kOlhoSim, h(3));
            SetTextColor(m, RGB(200, 200, 200)); SetBkMode(m, TRANSPARENT); TextOutW(m, 135, l.y - 8, L"Subtitle", 8);
        }
    }
    g_tela = d; SetStretchBltMode(d, HALFTONE); SetBrushOrgEx(d, 0, 0, nullptr);
    if (g_esc == 1) BitBlt(d, 0, 0, 210, 700, m, 0, 0, SRCCOPY); else StretchBlt(d, 0, 0, (int)(210 * g_esc), (int)(700 * g_esc), m, 0, 0, 210, 700, SRCCOPY);
    GdiFlush(); SelectObject(m, v); DeleteObject(bm); DeleteDC(m);
}
static bool acha(LPARAM p, int& l, int& c) {
    float x = GET_X_LPARAM(p) / g_esc, y = GET_Y_LPARAM(p) / g_esc; l = -1;
    c = x < 12 ? -9 : x < 36 ? -1 : (int)(x - 36) / 24;
    for (int i = 0; i < (int)g_l.size(); i++) if (std::abs(g_l[i].y - y) <= 8) l = i;
    return l >= 0;
}
static bool g_noAperto = false;
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM p) {
    int l, c;
    if (m >= WM_MOUSEFIRST && m <= WM_MOUSELAST && w >> 16) { printf("FALHOU: a marca chegou ao Premiere\n"); g_erros++; }
    switch (m) {
    case WM_MOUSEMOVE: acha(p, l, c); if (l != g_hover || c != g_hoverC) { g_hover = l; g_hoverC = c; pintar(); } return 0;
    case WM_LBUTTONDOWN: g_apertos++; g_ap = acha(p, l, c) ? l : -1; g_apC = c;
        // O Premiere 27 troca a faixa alvo já ao apertar.
        if (g_noAperto && g_ap >= 0 && c == 1) { g_cliques++; g_l[l].on[1] = !g_l[l].on[1]; g_ap = -1; pintar(); }
        return 0;
    case WM_LBUTTONUP:
        if (acha(p, l, c) && l == g_ap && c == g_apC) {
            g_cliques++;
            if (c == -1) g_fonte++; else if (c == 5) g_mic++;
            else if (c >= 0 && c < 5 && !g_surda && (c < 4 || g_l[l].tipo == 'A')) { g_l[l].on[c] = !g_l[l].on[c]; if (g_demora) SetTimer(h, 1, g_demora, nullptr); else pintar(); }
        }
        g_ap = -1; return 0;
    case WM_TIMER: KillTimer(h, 1); pintar(); return 0;
    }
    return DefWindowProcW(h, m, w, p);
}
static HWND g_jan = nullptr;
static void bombear(int ms) { ULONGLONG f = GetTickCount64() + ms; MSG m; do { while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m); Sleep(1); } while (GetTickCount64() < f); }
static void real(UINT m, float x, float y) {
    g_falsoMouse = {(LONG)(x * g_esc), (LONG)(y * g_esc)}; g_falsoBotao = m != WM_LBUTTONUP;
    PostMessageW(g_jan, m, g_falsoBotao ? MK_LBUTTON : 0, MAKELPARAM(g_falsoMouse.x, g_falsoMouse.y)); bombear(4);
}
static void puxa(float x, float a, float b, int passos = 6, int fim = 400) {
    g_falsoBotao = false; PostMessageW(g_jan, WM_MOUSEMOVE, 0, MAKELPARAM((int)(x * g_esc), (int)(a * g_esc))); bombear(3);
    real(WM_LBUTTONDOWN, x, a);
    for (int i = 1; i <= passos; i++) real(WM_MOUSEMOVE, x, a + (b - a) * i / passos);
    real(WM_LBUTTONUP, x, b); bombear(fim);
}
static std::string col(int c) { std::string s; for (auto& l : g_l) s += l.on[c] ? '1' : '0'; return s; }
static std::string tudo() { std::string s; for (int c = 0; c < 5; c++) s += col(c) + ' '; return s; }
static void nova() {
    g_l.clear(); int y = 20;
    for (int i = 0; i < 3; i++, y += 25) g_l.push_back({'C', y, {false, true, true, false, false}});
    for (int i = 0; i < 8; i++, y += 17) g_l.push_back({'V', y, {false, true, true, false, false}});
    y += 4;
    for (int i = 0; i < 8; i++, y += 17) g_l.push_back({'A', y, {false, true, true, false, false}});
    g_mic = g_fonte = g_cliques = g_apertos = 0; g_hover = -1; pintar();
}

// Sem argumento: tudo. Com uma escala (1, 1.25…): só ela. O .ps1 roda as escalas lado a lado.
int main(int n, char** v) {
    setvbuf(stdout, nullptr, _IONBF, 0);
    WNDCLASSW c{}; c.lpfnWndProc = proc; c.lpszClassName = L"FaixasFalsas"; RegisterClassW(&c);
    g_jan = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, c.lpszClassName, L"DroverLord - TabPanel Window", WS_POPUP, -4000, 0, 515, 1400, nullptr, nullptr, nullptr, nullptr);
    ShowWindow(g_jan, SW_SHOWNOACTIVATE);
    BITMAPINFO bi{}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), 515, -1400, 1, 32, BI_RGB}; void* px;
    g_tela = CreateCompatibleDC(nullptr); SelectObject(g_tela, CreateDIBSection(g_tela, &bi, 0, &px, nullptr, 0));
    g_gancho = SetWindowsHookExW(WH_GETMESSAGE, mensagens, nullptr, GetCurrentThreadId());
    auto Y = [](int i) { return (float)g_l[i].y; };
    const float so = n > 1 ? (float)atof(v[1]) : 0;
    for (float esc : {1.f, 1.25f, 1.5f, 1.75f, 2.f}) for (int demora : {0, 120}) {
        if (so && so != esc) continue;
        g_esc = esc; g_demora = demora; int antes = g_erros;
        nova(); g_l[3].on[0] = g_l[4].on[2] = g_l[5].on[3] = g_l[12].on[3] = g_l[13].on[4] = true; g_l[4].on[2] = false; g_l[6].on[1] = false; pintar();
        { Foto f; fotografar(g_jan, f); auto fs = faixas(f); CONFERE(fs.size() == g_l.size());
          for (size_t i = 0; i < std::min(fs.size(), g_l.size()); i++) for (int c = 0; c < 5; c++) { int s = estado(f, fs[i].y, c), quer = c == 4 && g_l[i].tipo != 'A' ? -1 : g_l[i].on[c] | (c >= 3 && g_l[i].tipo == 'A' ? 2 : 0); if (s != quer) { printf("  %.2f: faixa %d coluna %d leu %d, era %d (y %.1f, centro %d)\n", esc, (int)i, c, s, quer, fs[i].y, g_l[i].y); g_erros++; } } }
        nova(); real(WM_LBUTTONDOWN, 48, Y(4)); real(WM_LBUTTONUP, 48, Y(4)); bombear(150); CONFERE(col(0) == "0000100000000000000" && g_apertos == 1 && g.fase == kNada);
        // Cada coluna, para baixo e para cima; as que já estão iguais não são tocadas.
        nova(); g_l[6].on[3] = true; pintar(); puxa(120, Y(3), Y(8)); CONFERE(col(3) == "0001111110000000000" && g_cliques == 5);
        puxa(120, Y(8), Y(3)); CONFERE(col(3) == "0000000000000000000");
        nova(); puxa(72, Y(12), Y(4), 3); CONFERE(col(1) == "1111000000000111111");
        nova(); g_l[5].on[2] = false; pintar(); puxa(96, Y(3), Y(7)); CONFERE(col(2) == "1110000011111111111");
        puxa(96, Y(7), Y(3)); CONFERE(col(2) == "1111111111111111111");
        nova(); g_l[5].on[0] = true; pintar(); puxa(48, Y(1), Y(13), 2); CONFERE(col(0) == "0111111111111100000");
        puxa(48, Y(13), Y(1), 1); CONFERE(col(0) == "0000000000000000000");
        nova(); g_l[13].on[3] = true; pintar(); puxa(120, Y(11), Y(16)); CONFERE(col(3) == "0000000000011111100");
        nova(); puxa(144, Y(12), Y(15)); CONFERE(col(4) == "0000000000001111000" && g_mic == 0);
        // O olho não passa para o M do áudio, nem o S para o nome das faixas de vídeo.
        nova(); puxa(120, Y(8), Y(15)); CONFERE(col(3) == "0000000011100000000");
        nova(); puxa(144, Y(13), Y(6)); CONFERE(col(4) == "0000000000011100000");
        // Faixa travada tem o olho mais fraco: continua valendo como aceso.
        nova(); g_l[5].on[0] = true; pintar(); puxa(120, Y(7), Y(3)); CONFERE(col(3) == "0001111100000000000");
        // Vai e volta não desfaz.
        nova(); g_falsoBotao = false; real(WM_LBUTTONDOWN, 72, Y(3)); for (int i : {5, 8, 4, 3, 7}) real(WM_MOUSEMOVE, 72, Y(i)); bombear(300); real(WM_LBUTTONUP, 72, Y(7)); bombear(150); CONFERE(col(1) == "1110000001111111111");
        // Fora do que o mod cuida: o Premiere recebe tudo como sempre.
        nova(); puxa(168, Y(12), Y(15)); CONFERE(g_apertos == 1 && g_mic == 0 && g.fase == kNada);
        nova(); puxa(24, Y(5), Y(9)); CONFERE(g_apertos == 1 && g_fonte == 0);
        nova(); puxa(190, Y(5), Y(9)); CONFERE(g_apertos == 1 && g_cliques == 0);
        if (g_erros > antes) printf("  (escala %.2f, demora %d)\n", esc, demora);
    }
    g_esc = 1; g_demora = 0;
    g_noAperto = true; nova(); puxa(72, Y(4), Y(9)); CONFERE(col(1) == "1111000000111111111" && g_cliques == 6);
    // O Premiere guarda os movimentos: só o DOWN e o UP passam pela fila.
    nova(); real(WM_LBUTTONDOWN, 72, Y(4)); g_falsoMouse = {72, (LONG)Y(9)}; bombear(300); CONFERE(col(1) == "1111000000111111111"); real(WM_LBUTTONUP, 72, Y(9)); bombear(100); CONFERE(g_cliques == 6 && g.fase == kNada);
    g_noAperto = false;
    if (so && so != 1) { printf(g_erros ? "%.2f: %d erros\n" : "%.2f: tudo certo\n", so, g_erros); return g_erros != 0; }
    // Shift continua sendo o "todas" do Premiere.
    nova(); PostMessageW(g_jan, WM_LBUTTONDOWN, MK_LBUTTON | MK_SHIFT, MAKELPARAM(48, (int)Y(3))); bombear(5); CONFERE(g.fase == kNada);
    nova(); g_falsoAlt = true; puxa(48, Y(3), Y(8)); g_falsoAlt = false; CONFERE(col(0) == "0000000000000000000");
    // Esc no meio para ali; botão que não responde não vira clique em mais nada.
    nova(); g_falsoBotao = false; real(WM_LBUTTONDOWN, 72, Y(3)); real(WM_MOUSEMOVE, 72, Y(4)); g_falsoEsc = true; bombear(40); g_falsoEsc = false; real(WM_MOUSEMOVE, 72, Y(9)); real(WM_LBUTTONUP, 72, Y(9)); bombear(100); CONFERE(col(1).substr(5) == "11111111111111" && g.fase == kNada);
    // Tema claro e fundo colorido.
    for (COLORREF f : {RGB(35, 35, 35), RGB(20, 26, 44)}) { g_base = f; nova(); puxa(48, Y(3), Y(8)); CONFERE(col(0) == "0001111110000000000"); puxa(96, Y(3), Y(8)); CONFERE(col(2) == "1110000001111111111"); }
    g_base = 0x0F0F0F;
    // Outro painel, com outra coisa desenhada: nada é tomado.
    nova(); { RECT r = {0, 0, 210, 700}; FillRect(g_tela, &r, (HBRUSH)GetStockObject(GRAY_BRUSH)); } real(WM_LBUTTONDOWN, 48, 100); CONFERE(g.fase == kNada); real(WM_LBUTTONUP, 48, 100);
    // Custo de um aperto, e nada vazando.
    nova(); Foto ff; LARGE_INTEGER a, b, q; QueryPerformanceFrequency(&q); DWORD g0 = GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS); QueryPerformanceCounter(&a);
    for (int i = 0; i < 200; i++) { fotografar(g_jan, ff); faixas(ff); } QueryPerformanceCounter(&b);
    CONFERE(GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS) <= g0); printf("leitura %.2f ms\n", (b.QuadPart - a.QuadPart) * 1000. / q.QuadPart / 200);
    // Entra sozinho quando a janela principal aparece, funciona, e sai no meio de um arrasto.
    UnhookWindowsHookEx(g_gancho); g_gancho = nullptr; CONFERE(Wh_ModInit()); bombear(100); CONFERE(!g_gancho);
    { HMENU mm = CreateMenu(); for (int i = 0; i < 6; i++) AppendMenuW(mm, MF_STRING, 1 + i, L"x");
      HWND pr = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, c.lpszClassName, L"", WS_OVERLAPPED, -4000, 0, 300, 200, nullptr, mm, nullptr, nullptr); ShowWindow(pr, SW_SHOWNOACTIVATE); bombear(1300); CONFERE(g_gancho);
      nova(); puxa(48, Y(3), Y(8)); CONFERE(col(0) == "0001111110000000000");
      nova(); g_falsoBotao = false; real(WM_LBUTTONDOWN, 72, Y(3)); real(WM_MOUSEMOVE, 72, Y(6)); Wh_ModBeforeUninit(); int q0 = g_cliques; real(WM_MOUSEMOVE, 72, Y(9)); real(WM_LBUTTONUP, 72, Y(9)); bombear(200); CONFERE(g.fase == kNada && g_cliques <= q0 + 1); DestroyWindow(pr); }
    DestroyWindow(g_jan);
    printf(g_erros ? "%d erros\n" : "tudo certo\n", g_erros); return g_erros != 0;
}
