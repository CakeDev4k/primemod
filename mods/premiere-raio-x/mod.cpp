// Raio-X do peso: o item no botão direito do clipe, e a janela com o resultado.
//
// Quem lê a sequência e cronometra os quadros é o script (agente.js). Aqui se mostra o que ele deixa em raiox-<pid>.txt, e o clique
// numa linha pede a ele para levar a agulha até o clipe. Fechar a janela no meio para a medição.
#include <windhawk_utils.h>
#include <windowsx.h>
#include <gdiplus.h>
#include <stdio.h>
#include <stdlib.h>
#include <algorithm>
#include <cmath>
#include "menu.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

constexpr UINT kComando = 0xE790, kAcabou = WM_APP + 1;
constexpr const wchar_t* kNome[3] = {L"Weight X-Ray", L"Raio-X do peso", L"Rayos X del peso"};

// O que a janela diz sozinha. O resto vem do agente, já no idioma pedido.
const wchar_t* tr(const wchar_t* en, const wchar_t* pt, const wchar_t* es) { return menu::g_idioma == menu::kPortugues ? pt : menu::g_idioma == menu::kEspanhol ? es : fala::outra(en, pt); }

// ------------------------------------------------------------------ o que o script conta

struct Clipe { int numero = 0, ms = 0, barra = 0, faixa = 0; std::wstring nome, motivo; };
struct Efeito { int parte = 0, vezes = 0; std::wstring nome; };
struct Conta { enum { kMedindo, kErro, kPronto } estado = kMedindo; int feitos = 0, total = 0; std::wstring texto; std::vector<Clipe> clipes; std::vector<Efeito> efeitos; };
std::vector<std::string> partir(const std::string& s, char c) {
    std::vector<std::string> r;
    for (size_t i = 0;;) { const size_t f = s.find(c, i); r.push_back(s.substr(i, f - i)); if (f == std::string::npos) return r; i = f + 1; }
}
bool ler(const std::string& s, Conta& c) {
    Conta n;
    const auto ls = partir(s, '\n');
    if (ls.size() < 2) return false;  // sem o fim de linha, está pela metade
    const auto p = partir(ls[0], '|');
    auto largo = [](const std::string& t) { return menu::largo(t.data(), t.size()); };
    if (p[0] == "medindo" && p.size() == 3) { n.feitos = atoi(p[1].c_str()); n.total = atoi(p[2].c_str()); }
    else if (p[0] == "erro" && p.size() == 2) { n.estado = Conta::kErro; n.texto = largo(p[1]); }
    else if (p[0] == "pronto" && p.size() == 2) { n.estado = Conta::kPronto; n.texto = largo(p[1]); }
    else return false;
    for (size_t i = 1; i < ls.size(); i++) {
        const auto k = partir(ls[i], '|');
        if (k[0] == "c" && k.size() == 7) n.clipes.push_back({atoi(k[1].c_str()), atoi(k[2].c_str()), std::clamp(atoi(k[3].c_str()), 0, 1000), atoi(k[4].c_str()), largo(k[5]), largo(k[6])});
        if (k[0] == "e" && k.size() == 4) n.efeitos.push_back({atoi(k[1].c_str()), atoi(k[2].c_str()), largo(k[3])});
    }
    c = std::move(n);
    return true;
}

// ------------------------------------------------------------------ o desenho, em pontos a 100%

constexpr int kLargo = 400, kTopo = 40, kLinha = 42, kLado = 16, kSecao = 28, kEfeito = 22;
int altura(const Conta& c) {
    if (c.estado != Conta::kPronto) return kTopo + 76;
    return kTopo + 26 + (int)c.clipes.size() * kLinha + (c.efeitos.empty() ? 0 : kSecao + (int)c.efeitos.size() * kEfeito) + (c.clipes.empty() ? 0 : 26) + 10;
}
int linhaDe(const Conta& c, float x, float y) {
    const int i = (int)std::floor((y - kTopo - 26) / kLinha);
    return c.estado == Conta::kPronto && x >= 0 && x < kLargo && y >= kTopo + 26 && i < (int)c.clipes.size() ? i : -1;
}
bool noFechar(float x, float y) { return x >= kLargo - 38 && y < kTopo; }

ULONG_PTR g_gdi = 0;
bool gdi() {
    if (g_gdi) return true;
    Gdiplus::GdiplusStartupInput s;
    if (Gdiplus::GdiplusStartup(&g_gdi, &s, nullptr) != Gdiplus::Ok) g_gdi = 0;
    return g_gdi;
}
void redondo(Gdiplus::GraphicsPath& p, float x, float y, float w, float h, float r) {
    const float d = std::min({r, w / 2, h / 2}) * 2;
    if (d <= 0) return;
    p.AddArc(x, y, d, d, 180, 90);
    p.AddArc(x + w - d, y, d, d, 270, 90);
    p.AddArc(x + w - d, y + h - d, d, d, 0, 90);
    p.AddArc(x, y + h - d, d, d, 90, 90);
    p.CloseFigure();
}
// Do verde ao vermelho, conforme o quanto perto do mais pesado.
Gdiplus::Color calor(int mil) {
    constexpr int k[3][3] = {{92, 200, 130}, {240, 186, 70}, {232, 66, 62}};
    const float t = std::clamp(mil / 1000.f, 0.f, 1.f) * 2;
    const int i = std::min(1, (int)t);
    auto c = [&](int q) { return (BYTE)std::lround(k[i][q] + (k[i + 1][q] - k[i][q]) * (t - i)); };
    return Gdiplus::Color(255, c(0), c(1), c(2));
}
void desenhar(HDC o, const Conta& c, float e, int sobre, bool fecha) {
    using namespace Gdiplus;
    if (!gdi()) return;
    const int w = (int)std::lround(kLargo * e), h = (int)std::lround(altura(c) * e);
    Bitmap b(w, h, PixelFormat32bppRGB);
    {
        Graphics g(&b);
        g.Clear(Color(255, 30, 30, 32));
        g.ScaleTransform(e, e);
        g.SetSmoothingMode(SmoothingModeAntiAlias);
        g.SetPixelOffsetMode(PixelOffsetModeHalf);
        g.SetTextRenderingHint(TextRenderingHintClearTypeGridFit);
        const SolidBrush forte(Color(255, 242, 242, 244)), fraco(Color(255, 160, 160, 168)), trilho(Color(255, 52, 52, 56)), realce(Color(255, 44, 44, 48)), marca(Color(255, 217, 39, 45));
        Font titulo(L"Segoe UI", 13, FontStyleBold, UnitPixel), nome(L"Segoe UI", 12, FontStyleBold, UnitPixel), texto(L"Segoe UI", 11.5f, FontStyleRegular, UnitPixel);
        StringFormat esq, dir;
        for (StringFormat* s : {&esq, &dir}) { s->SetFormatFlags(StringFormatFlagsNoWrap); s->SetTrimming(StringTrimmingEllipsisCharacter); s->SetLineAlignment(StringAlignmentCenter); }
        dir.SetAlignment(StringAlignmentFar);
        const float l = kLargo - 2 * kLado;
        auto por = [&](const std::wstring& s, const Font& f, const Brush& k, float x, float y, float lw, float a, const StringFormat& sf) { g.DrawString(s.c_str(), -1, &f, RectF(x, y, lw, a), &sf, &k); };
        por(menu::nosso(kNome), titulo, forte, kLado - 3, 4, l - 30, kTopo - 8, esq);
        {
            if (fecha) g.FillRectangle(&realce, kLargo - 38, 0, 38, kTopo);
            Pen x(Color(255, 190, 190, 196), 1.4f);
            g.DrawLine(&x, kLargo - 24.f, 15.f, kLargo - 14.f, 25.f); g.DrawLine(&x, kLargo - 14.f, 15.f, kLargo - 24.f, 25.f);
        }
        if (c.estado == Conta::kErro) {
            StringFormat quebra;
            g.DrawString(c.texto.c_str(), -1, &texto, RectF(kLado - 3, kTopo + 4, l, 60), &quebra, &forte);
        } else if (c.estado == Conta::kMedindo) {
            por(c.total ? tr(L"Timing frame ", L"Cronometrando quadro ", L"Midiendo fotograma ") + std::to_wstring(std::min(c.feitos + 1, c.total)) + tr(L" of ", L" de ", L" de ") + std::to_wstring(c.total) : std::wstring(tr(L"Reading the clips", L"Lendo os clipes", L"Leyendo los clips")), texto, forte, kLado - 3, kTopo + 2, l, 20, esq);
            GraphicsPath a, d;
            redondo(a, kLado, kTopo + 30, l, 6, 3);
            g.FillPath(&trilho, &a);
            if (c.total && c.feitos) { redondo(d, kLado, kTopo + 30, std::max(6.f, l * c.feitos / c.total), 6, 3); g.FillPath(&marca, &d); }
            por(tr(L"Premiere may stutter for a few seconds", L"O Premiere pode engasgar por uns segundos", L"Premiere puede trabarse unos segundos"), texto, fraco, kLado - 3, kTopo + 44, l, 20, esq);
        } else {
            por(c.texto, texto, fraco, kLado - 3, kTopo - 2, l, 20, esq);
            float y = kTopo + 26;
            for (int i = 0; i < (int)c.clipes.size(); i++, y += kLinha) {
                const Clipe& k = c.clipes[i];
                if (i == sobre) g.FillRectangle(&realce, 0.f, y, (float)kLargo, (float)kLinha);
                por(L"V" + std::to_wstring(k.faixa), texto, fraco, kLado - 3, y + 3, 30, 18, esq);
                por(k.nome, nome, forte, kLado + 26, y + 3, l - 26 - 182, 18, esq);
                por(k.motivo, texto, fraco, kLado + l - 180, y + 3, 130, 18, dir);
                por(L"~" + std::to_wstring(k.ms) + L" ms", nome, forte, kLado + l - 54, y + 3, 57, 18, dir);
                GraphicsPath a, d;
                redondo(a, kLado, y + 27, l, 5, 2.5f);
                redondo(d, kLado, y + 27, std::max(5.f, l * k.barra / 1000), 5, 2.5f);
                const SolidBrush cor(calor(k.barra));
                g.FillPath(&trilho, &a);
                g.FillPath(&cor, &d);
            }
            if (!c.efeitos.empty()) {
                por(tr(L"Heaviest effects", L"Efeitos que mais pesam", L"Efectos que más pesan"), nome, forte, kLado - 3, y + 6, l, 20, esq);
                y += kSecao;
                for (const Efeito& k : c.efeitos) {
                    por(k.nome, texto, forte, kLado - 3, y, l - 130, kEfeito, esq);
                    por(tr(L"in ", L"em ", L"en ") + std::to_wstring(k.vezes) + (k.vezes == 1 ? tr(L" clip, ", L" clipe, ", L" clip, ") : tr(L" clips, ", L" clipes, ", L" clips, ")) + std::to_wstring(k.parte) + L"%", texto, fraco, kLado + l - 137, y, 140, kEfeito, dir);
                    y += kEfeito;
                }
            }
            if (!c.clipes.empty()) por(tr(L"Click a clip to go to it. Time per frame, estimated", L"Clique num clipe para ir até ele. Tempo por quadro, estimado", L"Haz clic en un clip para ir a él. Tiempo por fotograma, estimado"), texto, fraco, kLado - 3, y + 5, l, 20, esq);
        }
        const Pen fio(Color(255, 70, 70, 76), 1);
        g.DrawRectangle(&fio, .5f, .5f, kLargo - 1.f, altura(c) - 1.f);
    }
    Graphics t(o);
    t.DrawImage(&b, 0, 0, w, h);
}

// ------------------------------------------------------------------ a janela, na thread da tela

HWND g_janela = nullptr;
Conta g_conta;
FILETIME g_visto{};
int g_sobre = -1;
bool g_fechaX = false;

HINSTANCE eu() {
    HMODULE m = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)&g_conta, &m);
    return m;
}
// Duas cópias da DLL podem conviver um instante, na troca: cada uma com a classe dela.
std::wstring classe() { wchar_t b[64]; swprintf(b, 64, L"ThRaioX-%p", (void*)&g_conta); return b; }
std::wstring arquivo() { return menu::dados() + L"\\raiox-" + std::to_wstring(GetCurrentProcessId()) + L".txt"; }
float escala() { return g_janela ? GetDpiForWindow(g_janela) / 96.f : 1; }
void caber() {
    SetWindowPos(g_janela, nullptr, 0, 0, (int)std::lround(kLargo * escala()), (int)std::lround(altura(g_conta) * escala()), SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE);
    // A lista pronta é mais alta que o aviso de espera: a janela não pode passar da tela.
    RECT r;
    MONITORINFO mi{sizeof mi};
    GetWindowRect(g_janela, &r);
    GetMonitorInfoW(MonitorFromWindow(g_janela, MONITOR_DEFAULTTONEAREST), &mi);
    const int x = std::max<int>(mi.rcWork.left, std::min<int>(r.left, mi.rcWork.right - (r.right - r.left))), y = std::max<int>(mi.rcWork.top, std::min<int>(r.top, mi.rcWork.bottom - (r.bottom - r.top)));
    if (x != r.left || y != r.top) SetWindowPos(g_janela, nullptr, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
    InvalidateRect(g_janela, nullptr, FALSE);
}
void olhar() {
    WIN32_FILE_ATTRIBUTE_DATA a;
    if (!GetFileAttributesExW(arquivo().c_str(), GetFileExInfoStandard, &a) || !CompareFileTime(&a.ftLastWriteTime, &g_visto)) return;
    HANDLE f = CreateFileW(arquivo().c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    std::string s(std::min<DWORD>(GetFileSize(f, nullptr), 65536), 0);
    DWORD n = 0;
    ReadFile(f, s.data(), (DWORD)s.size(), &n, nullptr);
    CloseHandle(f);
    s.resize(n);
    g_visto = a.ftLastWriteTime;
    if (ler(s, g_conta)) { g_sobre = -1; caber(); }
}
LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    const float e = GetDpiForWindow(h) / 96.f, x = GET_X_LPARAM(l) / e, y = GET_Y_LPARAM(l) / e;
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT p; HDC d = BeginPaint(h, &p); desenhar(d, g_conta, e, g_sobre, g_fechaX); EndPaint(h, &p); return 0; }
    case WM_ERASEBKGND: return 1;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;  // os atalhos continuam no Premiere
    case WM_TIMER: olhar(); return 0;
    case WM_NCHITTEST: {
        POINT p{GET_X_LPARAM(l), GET_Y_LPARAM(l)};
        ScreenToClient(h, &p);
        return p.y / e < kTopo && !noFechar(p.x / e, p.y / e) ? HTCAPTION : HTCLIENT;
    }
    case WM_MOUSEMOVE: {
        const int s = linhaDe(g_conta, x, y);
        const bool f = noFechar(x, y);
        if (s != g_sobre || f != g_fechaX) { g_sobre = s; g_fechaX = f; InvalidateRect(h, nullptr, FALSE); }
        TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0};
        TrackMouseEvent(&t);
        return 0;
    }
    case WM_MOUSELEAVE: g_sobre = -1; g_fechaX = false; InvalidateRect(h, nullptr, FALSE); return 0;
    case WM_SETCURSOR: SetCursor(LoadCursorW(nullptr, (LPCWSTR)(g_sobre >= 0 ? IDC_HAND : IDC_ARROW))); return TRUE;
    case WM_LBUTTONUP:
        if (noFechar(x, y)) DestroyWindow(h);
        else if (const int i = linhaDe(g_conta, x, y); i >= 0) menu::pedir(L"raiox-ir", std::to_string(g_conta.clipes[i].numero));
        return 0;
    case WM_DPICHANGED: caber(); return 0;
    case kAcabou: DestroyWindow(h); UnregisterClassW(classe().c_str(), eu()); if (g_gdi) Gdiplus::GdiplusShutdown(g_gdi); g_gdi = 0; return 1;
    case WM_DESTROY:
        KillTimer(h, 1);
        g_janela = nullptr;
        menu::pedir(L"raiox-parar");
        DeleteFileW(arquivo().c_str());
        return 0;
    }
    return DefWindowProcW(h, m, w, l);
}
void abrir(HWND dono) {
    g_conta = {};
    g_sobre = -1;
    g_visto = {};
    // O resultado da vez passada não pode aparecer como se fosse deste.
    DeleteFileW(arquivo().c_str());
    if (!g_janela) {
        WNDCLASSW k{};
        k.hInstance = eu();
        k.lpfnWndProc = proc;
        k.style = CS_DROPSHADOW;
        const std::wstring c = classe();
        k.lpszClassName = c.c_str();
        RegisterClassW(&k);
        POINT p;
        GetCursorPos(&p);
        g_janela = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, c.c_str(), menu::nosso(kNome), WS_POPUP, p.x, p.y, 100, 100, GetAncestor(dono, GA_ROOT), nullptr, eu(), nullptr);
        if (!g_janela) return;
        SetTimer(g_janela, 1, 80, nullptr);
    }
    caber();
    ShowWindow(g_janela, SW_SHOWNOACTIVATE);
    menu::pedir(L"raiox-medir", std::to_string((int)menu::g_idioma));
}

template <typename F>
BOOL mostrar(HMENU m, UINT flags, HWND dono, F original) {
    return menu::mostrar(m, flags, dono, kComando, 1, original, [](HMENU q, int pos) { return InsertMenuW(q, pos, MF_BYPOSITION | MF_STRING, kComando, menu::nosso(kNome)) != 0; }, [&](UINT) { abrir(dono); });
}
decltype(&TrackPopupMenu) TrackPopupMenu_Original;
decltype(&TrackPopupMenuEx) TrackPopupMenuEx_Original;
BOOL WINAPI TrackPopupMenu_Hook(HMENU m, UINT f, int x, int y, int r, HWND h, const RECT* p) {
    return mostrar(m, f, h, [&](UINT g) { return TrackPopupMenu_Original(m, g, x, y, r, h, p); });
}
BOOL WINAPI TrackPopupMenuEx_Hook(HMENU m, UINT f, int x, int y, HWND h, LPTPMPARAMS p) {
    return mostrar(m, f, h, [&](UINT g) { return TrackPopupMenuEx_Original(m, g, x, y, h, p); });
}

}  // namespace

BOOL Wh_ModInit() {
    if (!menu::lerIdiomas()) { Wh_Log(L"menu do clipe não encontrado nos dicionários"); return FALSE; }
    return WindhawkUtils::SetFunctionHook(TrackPopupMenu, TrackPopupMenu_Hook, &TrackPopupMenu_Original) &&
           WindhawkUtils::SetFunctionHook(TrackPopupMenuEx, TrackPopupMenuEx_Hook, &TrackPopupMenuEx_Original);
}
void Wh_ModBeforeUninit() {
    menu::g_fim = true;
    // Quem criou a janela é que tem de desfazer: a thread da tela.
    DWORD_PTR r = 0;
    if (HWND h = g_janela) SendMessageTimeoutW(h, kAcabou, 0, 0, SMTO_NORMAL, 5000, &r);
}
void Wh_ModUninit() { menu::sair(!g_janela); }
