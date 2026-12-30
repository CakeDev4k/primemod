// Um painel de mentira com um relógio que muda quando mandam, atrás das outras janelas. O tempo é o do teste.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include <stdio.h>
#include <vector>
static int g_erros = 0, g_num = 0;
static ULONGLONG g_t = 100000;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)
static HWND g_tl, g_outro;
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_PAINT) {
        PAINTSTRUCT s; HDC d = BeginPaint(h, &s); RECT r; GetClientRect(h, &r); FillRect(d, &r, (HBRUSH)GetStockObject(BLACK_BRUSH));
        wchar_t t[20]; swprintf(t, 20, L"00:00:%02d:%02d", h == g_tl ? g_num / 25 : 0, h == g_tl ? g_num % 25 : 0);
        SetTextColor(d, RGB(255, 90, 90)); SetBkMode(d, TRANSPARENT); TextOutW(d, 14, 6, t, (int)wcslen(t));
        // a agulha e as faixas também mudam, fora do relógio: não contam
        RECT a{200 + g_num, 60, 203 + g_num, 200}; FillRect(d, &a, (HBRUSH)GetStockObject(WHITE_BRUSH)); EndPaint(h, &s); return 0;
    }
    return DefWindowProcW(h, m, w, l);
}
static void manda(HWND h, UINT m, int x, int y, WPARAM w = 0) { MSG k{h, m, w, MAKELPARAM(x, y), 0, {}}; antes(k, g_t); depois(k, g_t); }
// ms de Premiere ligado; toca: o relógio anda. Uma mensagem qualquer a cada 40 ms, como as de verdade.
static void passa(int ms, bool toca) { for (int i = 0; i < ms; i += 40) { g_t += 40; if (toca) g_num++; RedrawWindow(g_tl, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW); manda(g_tl, WM_TIMER, 0, 0); } }
static int pedidos(const std::wstring& d) {
    int n = 0; WIN32_FIND_DATAW a; HANDLE h = FindFirstFileW((d + L"\\pedidos\\seguir-tocando-*").c_str(), &a);
    if (h != INVALID_HANDLE_VALUE) { do { n++; DeleteFileW((d + L"\\pedidos\\" + a.cFileName).c_str()); } while (FindNextFileW(h, &a)); FindClose(h); }
    return n;
}
int main() {
    wchar_t t[600]; GetTempPathW(600, t);
    const std::wstring base = std::wstring(t) + L"th-tocar-" + std::to_wstring(GetCurrentProcessId()), d = base + L"\\ThresholdMods";
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
    WNDCLASSW c{}; c.lpfnWndProc = proc; c.lpszClassName = L"ThTocar"; RegisterClassW(&c);
    auto cria = [&](const wchar_t* n, int y) { HWND h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"ThTocar", n, WS_POPUP, 0, y, 500, 220, nullptr, nullptr, nullptr, nullptr); SetWindowPos(h, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW); return h; };
    g_tl = cria(L"DroverLord - TabPanel Window", 0); g_outro = cria(L"DroverLord - TabPanel Window", 240);
    HWND nada = cria(L"Outra coisa", 480);
    auto clica = [&](HWND h, int x, int y) { manda(h, WM_LBUTTONDOWN, x, y, MK_LBUTTON); g_t += 60; manda(h, WM_LBUTTONUP, x, y); return pedidos(d); };

    // parado: clicar não pede nada, nem com a agulha pulando a cada clique
    manda(g_tl, WM_MOUSEMOVE, 300, 40); passa(800, false); CONFERE(ler(g_tl) != 0 && !clica(g_tl, 300, 40));
    for (int i = 0; i < 4; i++) { manda(g_tl, WM_LBUTTONDOWN, 300, 40, MK_LBUTTON); g_num += 9; g_t += 60; manda(g_tl, WM_LBUTTONUP, 300, 40); passa(160, false); CONFERE(!pedidos(d)); }
    passa(600, false);
    // tocando: um pedido ao soltar, nunca ao apertar
    passa(800, true); manda(g_tl, WM_LBUTTONDOWN, 300, 40, MK_LBUTTON); CONFERE(!pedidos(d)); passa(80, false); manda(g_tl, WM_LBUTTONUP, 300, 40); CONFERE(pedidos(d) == 1);
    // continuou: vários cliques seguidos valem todos
    passa(120, false); for (int i = 0; i < 3; i++) { passa(480, true); CONFERE(clica(g_tl, 260, 120) == 1); }
    // parou, e pouco depois clicou
    passa(400, false); CONFERE(!clica(g_tl, 300, 40));
    // espaço para o vídeo; o clique logo em seguida não toca de novo
    passa(800, true); manda(g_tl, WM_KEYDOWN, 0, 0, VK_SPACE); CONFERE(!clica(g_tl, 300, 40));
    // no próprio relógio: é para digitar um tempo
    passa(800, true); CONFERE(!clica(g_tl, 50, 12)); passa(800, true); CONFERE(clica(g_tl, 300, 40) == 1);
    // arrastar a agulha com o vídeo parado muda o relógio, e isso não é tocar
    passa(800, false); manda(g_tl, WM_LBUTTONDOWN, 300, 40, MK_LBUTTON);
    for (int i = 0; i < 20; i++) { g_t += 60; g_num++; RedrawWindow(g_tl, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW); manda(g_tl, WM_MOUSEMOVE, 300 + i, 40, MK_LBUTTON); }
    manda(g_tl, WM_LBUTTONUP, 320, 40); CONFERE(!pedidos(d)); CONFERE(!clica(g_tl, 300, 40));
    // setas seguradas também não
    passa(600, false); for (int i = 0; i < 12; i++) { manda(g_tl, WM_KEYDOWN, 0, 0, VK_RIGHT); passa(40, true); } CONFERE(!clica(g_tl, 300, 40));
    // clique em outro painel, e a volta direto para a timeline que segue tocando
    passa(800, true); manda(g_outro, WM_MOUSEMOVE, 50, 50); passa(400, true); CONFERE(!clica(g_outro, 60, 60)); passa(400, true);
    manda(nada, WM_MOUSEMOVE, 5, 5); CONFERE(!clica(nada, 5, 5)); passa(200, true); manda(g_tl, WM_MOUSEMOVE, 300, 40); CONFERE(clica(g_tl, 300, 40) == 1);
    // a janela some
    passa(400, true); DestroyWindow(g_tl); passa(200, false); CONFERE(!g_mouse.h && !clica(g_outro, 60, 60));

    HDC o = GetDC(nullptr); ReleaseDC(nullptr, o);
    const DWORD gdi = GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS);
    LARGE_INTEGER a, b, f; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&a);
    for (int i = 0; i < 300; i++) ler(g_outro);
    QueryPerformanceCounter(&b); CONFERE(GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS) <= gdi);
    printf("olhada %.2f ms\n", (b.QuadPart - a.QuadPart) * 1000. / f.QuadPart / 300);
    RemoveDirectoryW((d + L"\\pedidos").c_str()); RemoveDirectoryW(d.c_str()); RemoveDirectoryW(base.c_str());
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
