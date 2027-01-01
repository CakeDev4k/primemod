// A janelinha que abre no meio da tela em que a pessoa clicou, escura como os menus. Serve à de cor e à de nome.
#pragma once
#include <windows.h>
#include <gdiplus.h>
#include <atomic>
#include <string>
namespace palco {
constexpr COLORREF kFundo = RGB(24, 24, 27), kBorda = RGB(82, 82, 90);
inline Gdiplus::Color cor(COLORREF c) { return Gdiplus::Color(255, GetRValue(c), GetGValue(c), GetBValue(c)); }
inline bool g_windows = false;  // o Windows 11 arredonda e faz a borda; no 10, quem faz somos nós
inline void caixa(Gdiplus::Graphics& g, const RECT& r, Gdiplus::Color fundo, Gdiplus::Color fio, float raio = 4) {
    Gdiplus::GraphicsPath p; const float x = r.left + .5f, y = r.top + .5f, l = r.right - r.left - 1.f, a = r.bottom - r.top - 1.f, d = raio * 2;
    p.AddArc(x, y, d, d, 180, 90); p.AddArc(x + l - d, y, d, d, 270, 90); p.AddArc(x + l - d, y + a - d, d, d, 0, 90); p.AddArc(x, y + a - d, d, d, 90, 90); p.CloseFigure();
    Gdiplus::SolidBrush f(fundo); Gdiplus::Pen q(fio, 1); g.FillPath(&f, &p); g.DrawPath(&q, &p);
}
// Os cantos de um desenho reto, cobertos com o fundo.
inline void arredondar(Gdiplus::Graphics& g, const RECT& r, float raio) {
    const float x = r.left - 1.f, y = r.top - 1.f, l = r.right - r.left + 2.f, a = r.bottom - r.top + 2.f, d = raio * 2;
    Gdiplus::GraphicsPath p(Gdiplus::FillModeAlternate);
    p.AddRectangle(Gdiplus::RectF(x, y, l, a)); p.StartFigure();
    p.AddArc(x + 1, y + 1, d, d, 180, 90); p.AddArc(x + l - 1 - d, y + 1, d, d, 270, 90); p.AddArc(x + l - 1 - d, y + a - 1 - d, d, d, 0, 90); p.AddArc(x + 1, y + a - 1 - d, d, d, 90, 90); p.CloseFigure();
    Gdiplus::SolidBrush f(cor(kFundo)); g.FillPath(&f, &p);
}
inline void escrever(Gdiplus::Graphics& g, const wchar_t* t, const RECT& r, const wchar_t* letra, float tam, Gdiplus::Color c, Gdiplus::StringAlignment onde) {
    Gdiplus::FontFamily fam(letra); Gdiplus::Font f(&fam, tam, Gdiplus::FontStyleRegular, Gdiplus::UnitPixel); Gdiplus::SolidBrush q(c);
    Gdiplus::StringFormat m(Gdiplus::StringFormat::GenericTypographic()); m.SetAlignment(onde); m.SetLineAlignment(Gdiplus::StringAlignmentCenter); m.SetFormatFlags(Gdiplus::StringFormatFlagsNoWrap);
    g.DrawString(t, -1, &f, Gdiplus::RectF((float)r.left, (float)r.top, (float)(r.right - r.left), (float)(r.bottom - r.top)), &m, &q);
}
// O principal é claro; o outro, só um contorno.
inline void botao(Gdiplus::Graphics& g, const RECT& r, const wchar_t* t, bool principal, bool sobre) {
    using Gdiplus::Color;
    if (principal) caixa(g, r, sobre ? Color(255, 255, 255, 255) : Color(255, 228, 228, 232), Color(0, 0, 0, 0), 6);
    else caixa(g, r, sobre ? Color(255, 52, 52, 58) : Color(255, 36, 36, 40), Color(255, 62, 62, 68), 6);
    escrever(g, t, r, L"Segoe UI Semibold", 13, principal ? Color(255, 18, 18, 20) : Color(255, 214, 214, 220), Gdiplus::StringAlignmentCenter);
}
inline void titulo(Gdiplus::Graphics& g, const wchar_t* t, int larg) { escrever(g, t, {16, 12, larg - 16, 34}, L"Segoe UI Semibold", 14, Gdiplus::Color(255, 244, 244, 246), Gdiplus::StringAlignmentNear); }
// Por cima de tudo, por último.
inline void moldura(Gdiplus::Graphics& g, int larg, int alto) { if (!g_windows) caixa(g, {0, 0, larg, alto}, Gdiplus::Color(0, 0, 0, 0), cor(kBorda), 8); }
inline bool bordaDoWindows(HWND h) {
    HMODULE m = LoadLibraryExW(L"dwmapi.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
    if (!m) return false;
    auto por = (HRESULT(WINAPI*)(HWND, DWORD, LPCVOID, DWORD))(void*)GetProcAddress(m, "DwmSetWindowAttribute");
    const int redondo = 2;  // DWMWCP_ROUND
    const bool ok = por && SUCCEEDED(por(h, 33, &redondo, sizeof redondo)) && SUCCEEDED(por(h, 34, &kBorda, sizeof kBorda));
    FreeLibrary(m);
    return ok;
}
// Abre, roda até fim ou parar, e fecha. dados vai no GWLP_USERDATA; pronta é chamada com a janela feita e ainda escondida.
template <typename F>
void abrir(HWND dono, POINT onde, int w, int h, float e, const wchar_t* nome, WNDPROC proc, void* dados, const bool& fim, const std::atomic<bool>& parar, F pronta) {
    HMODULE eu = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)proc, &eu);
    // Duas cópias da DLL podem conviver um instante, na troca: cada uma com a classe dela.
    const std::wstring classe = nome + std::to_wstring((ULONG_PTR)eu);
    WNDCLASSW c = {};
    c.style = CS_DROPSHADOW | CS_DBLCLKS; c.lpfnWndProc = proc; c.hInstance = eu; c.lpszClassName = classe.c_str();
    ULONG_PTR gdi = 0;
    Gdiplus::GdiplusStartupInput entrada;
    if (!RegisterClassW(&c)) return;
    if (Gdiplus::GdiplusStartup(&gdi, &entrada, nullptr) != Gdiplus::Ok) { UnregisterClassW(classe.c_str(), eu); return; }
    MONITORINFO m = {sizeof m};
    GetMonitorInfoW(MonitorFromPoint(onde, MONITOR_DEFAULTTONEAREST), &m);
    const int x = (m.rcWork.left + m.rcWork.right - w) / 2, y = (m.rcWork.top + m.rcWork.bottom - h) / 2;
    if (HWND hw = CreateWindowExW(WS_EX_TOOLWINDOW, classe.c_str(), L"", WS_POPUP | WS_CLIPCHILDREN, x, y, w, h, GetAncestor(dono, GA_ROOT), nullptr, eu, nullptr)) {
        g_windows = bordaDoWindows(hw);
        if (!g_windows) SetWindowRgn(hw, CreateRoundRectRgn(0, 0, w + 1, h + 1, (int)(16 * e), (int)(16 * e)), FALSE);
        SetWindowLongPtrW(hw, GWLP_USERDATA, (LONG_PTR)dados);
        HWND foco = pronta(hw);
        ShowWindow(hw, SW_SHOW);
        SetForegroundWindow(hw); SetFocus(foco);
        SetTimer(hw, 1, 200, nullptr);  // para notar o mod sendo desligado
        MSG g;
        while (!fim && !parar) {
            const BOOL r = GetMessageW(&g, nullptr, 0, 0);
            if (r <= 0) { if (!r) PostQuitMessage((int)g.wParam); break; }
            // Enter e Esc são da janela, mesmo com o cursor no campo.
            if (g.message == WM_KEYDOWN && IsChild(hw, g.hwnd) && (g.wParam == VK_RETURN || g.wParam == VK_ESCAPE)) { SendMessageW(hw, WM_KEYDOWN, g.wParam, g.lParam); continue; }
            TranslateMessage(&g); DispatchMessageW(&g);
        }
        SetWindowLongPtrW(hw, GWLP_USERDATA, 0);
        DestroyWindow(hw);
    }
    Gdiplus::GdiplusShutdown(gdi);
    UnregisterClassW(classe.c_str(), eu);
}
}  // namespace palco
