// O nome da sequência nova. O campo é o do Windows: acento, colar, desfazer e teclado japonês já vêm prontos.
#pragma once
#include "../../nativo/compat/fala.h"
#include "palco.h"
#include <windowsx.h>
#include <cmath>
namespace nome {
constexpr int kLarg = 340, kAlto = 142;  // a 100%
constexpr RECT kCampo{16, 42, 324, 76}, kCancelar{124, 94, 220, 126}, kCriar{228, 94, 324, 126};
constexpr COLORREF kFundo = RGB(15, 15, 17);
struct Janela { HWND campo = nullptr; HBRUSH fundo = nullptr; float e = 1; int sobre = 0; bool fim = false; std::wstring nome; };
// Uma linha só e sem sobras: o pedido ao agente vai uma coisa por linha.
std::wstring limpar(std::wstring s) {
    for (auto& c : s) if (c < 32) c = L' ';
    const size_t a = s.find_first_not_of(L' ');
    return a == std::wstring::npos ? L"" : s.substr(a, s.find_last_not_of(L' ') - a + 1);
}
int botaoEm(const Janela& j, LPARAM l) {  // 1 cancela, 2 cria
    const POINT p{(LONG)(GET_X_LPARAM(l) / j.e), (LONG)(GET_Y_LPARAM(l) / j.e)};
    return PtInRect(&kCancelar, p) ? 1 : PtInRect(&kCriar, p) ? 2 : 0;
}
void desenhar(HDC dc, const Janela& j) {
    using namespace Gdiplus;
    Bitmap b((int)std::lround(kLarg * j.e), (int)std::lround(kAlto * j.e), PixelFormat32bppRGB);
    Graphics g(&b);
    g.Clear(palco::cor(palco::kFundo)); g.SetSmoothingMode(SmoothingModeAntiAlias); g.SetTextRenderingHint(TextRenderingHintClearTypeGridFit); g.ScaleTransform(j.e, j.e);
    palco::titulo(g, fala::em(L"Sequence Name", L"Nome da sequência", L"Nombre de la secuencia"), kLarg);
    palco::caixa(g, kCampo, palco::cor(kFundo), Color(255, 120, 120, 130), 6);
    palco::botao(g, kCancelar, fala::em(L"Cancel", L"Cancelar", L"Cancelar"), false, j.sobre == 1);
    palco::botao(g, kCriar, fala::em(L"Create", L"Criar", L"Crear"), true, j.sobre == 2);
    palco::moldura(g, kLarg, kAlto);
    Graphics(dc).DrawImage(&b, 0, 0, b.GetWidth(), b.GetHeight());
}
void aceitar(Janela& j) {
    std::wstring t(GetWindowTextLengthW(j.campo) + 1, 0);
    t.resize(GetWindowTextW(j.campo, t.data(), (int)t.size()));
    j.nome = limpar(t);
    if (!j.nome.empty()) j.fim = true;  // vazio espera
}
LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    auto* j = (Janela*)GetWindowLongPtrW(h, GWLP_USERDATA);
    if (!j) return DefWindowProcW(h, m, w, l);
    switch (m) {
        case WM_ERASEBKGND: return 1;
        case WM_PAINT: { PAINTSTRUCT p; desenhar(BeginPaint(h, &p), *j); EndPaint(h, &p); return 0; }
        case WM_CTLCOLOREDIT: SetTextColor((HDC)w, RGB(240, 240, 242)); SetBkColor((HDC)w, kFundo); return (LRESULT)j->fundo;
        case WM_LBUTTONDOWN: if (const int b = botaoEm(*j, l); b == 1) j->fim = true; else if (b) aceitar(*j); SetFocus(j->campo); return 0;
        case WM_MOUSEMOVE: if (const int s = botaoEm(*j, l); s != j->sobre) { j->sobre = s; InvalidateRect(h, nullptr, FALSE); } return 0;
        case WM_SETCURSOR: if ((HWND)w == h) { SetCursor(LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW)); return TRUE; } break;
        case WM_KEYDOWN: if (w == VK_RETURN) aceitar(*j); else if (w == VK_ESCAPE) j->fim = true; return 0;
        case WM_ACTIVATE: if (LOWORD(w) == WA_INACTIVE) j->fim = true; else SetFocus(j->campo); return 0;
        case WM_CLOSE: j->fim = true; return 0;
    }
    return DefWindowProcW(h, m, w, l);
}
// "" se a pessoa desistiu.
std::wstring perguntar(HWND dono, POINT onde, const std::wstring& sugestao, float e, const std::atomic<bool>& parar) {
    Janela j;
    j.e = e; j.fundo = CreateSolidBrush(kFundo);
    HFONT letra = CreateFontW(-(int)std::lround(14 * e), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
    palco::abrir(dono, onde, (int)std::lround(kLarg * e), (int)std::lround(kAlto * e), e, L"ThInserirNome-", proc, &j, j.fim, parar, [&](HWND h) {
        auto p = [&](int v) { return (int)std::lround(v * e); };
        j.campo = CreateWindowExW(0, L"EDIT", sugestao.c_str(), WS_CHILD | WS_VISIBLE | ES_AUTOHSCROLL, p(kCampo.left + 10), p(kCampo.top + 8), p(kCampo.right - kCampo.left - 20), p(19), h, nullptr, nullptr, nullptr);
        SendMessageW(j.campo, WM_SETFONT, (WPARAM)letra, 0);
        SendMessageW(j.campo, EM_LIMITTEXT, 120, 0);
        SendMessageW(j.campo, EM_SETSEL, 0, -1);  // digitar já troca a sugestão
        return j.campo;
    });
    DeleteObject(letra); DeleteObject(j.fundo);
    return parar ? L"" : j.fim ? j.nome : L"";
}
}  // namespace nome
