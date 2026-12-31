// O botão do Puppet na coluna de ferramentas. Quem deforma a imagem e recebe o mouse no monitor é o efeito
// Puppet Prime (efeitos/puppet); aqui se liga a ferramenta, e o script (agente.js) põe o efeito no clipe.
//
// O efeito roda neste mesmo programa e lê a propriedade "ThresholdPuppet" da janela principal: 2 = ferramenta
// ligada (clicar na imagem cria um pino), 1 = desligada. Ele responde com "ThPuppetVivo" (a hora do último aviso do monitor) e
// "ThPuppetNovos" (um bit por pino recém-criado, para o script ligar o cronômetro dele).
//
// O Premiere só entrega o monitor ao efeito escolhido no Effect Controls: o mod abre o painel e escolhe, clicando no nome dele.
#include "../../nativo/compat/fala.h"
#include <windhawk_utils.h>
#include <windowsx.h>
#include <gdiplus.h>
#include <stdio.h>
#include <atomic>
#include <string>
#include "barra.h"
#include "lista.h"
#include "idioma.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {
std::atomic<bool> g_fim{false};
std::atomic<int> g_emVoo{0};
struct EmVoo { EmVoo() { g_emVoo++; } ~EmVoo() { g_emVoo--; } };

// Daqui para baixo, só a thread da tela.
constexpr UINT kAcabou = WM_APP + 1, kListou = WM_APP + 2;
enum { DESLIGADO, ESPERANDO, ESCOLHENDO, LIGADO };
HWND g_ctl = nullptr, g_botao = nullptr, g_painel = nullptr, g_raiz = nullptr, g_recado = nullptr;
barra::Lugar g_lugar;
SIZE g_tam{};
int g_estado = DESLIGADO, g_vez = 0;
bool g_sobre = false;
ULONGLONG g_olhou = 0, g_pediu = 0;
int g_falhou = 0;  // leituras seguidas em que a coluna não foi reconhecida
std::wstring g_texto;
FILETIME g_visto{};
lista::Lista g_lista;               // a do último desenho do Effect Controls
lista::Lista g_vista;               // a última mandada para g_lista
ULONGLONG g_listou = 0, g_clicou = 0, g_escolhe = 0, g_sumiu = 0, g_tirou = 0;
int g_tentou = 0;
bool g_abriu = false, g_anima = true;

HINSTANCE eu() {
    HMODULE m = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)&g_fim, &m);
    return m;
}
std::wstring classe(const wchar_t* n) { wchar_t b[64]; swprintf(b, 64, L"%ls-%p", n, (void*)&g_fim); return b; }  // na troca, duas cópias convivem um instante
std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
void pedir(const wchar_t* qual, const std::string& texto) {
    std::wstring d = dados() + L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    d += std::wstring(L"\\") + qual + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64());
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    DWORD n;
    WriteFile(f, texto.data(), (DWORD)texto.size(), &n, nullptr);
    CloseHandle(f);
}
// "número|texto": o texto vazio diz que deu certo.
bool resposta(int& vez, std::wstring& texto) {
    const std::wstring c = dados() + L"\\puppet-" + std::to_wstring(GetCurrentProcessId()) + L".txt";
    WIN32_FILE_ATTRIBUTE_DATA a;
    if (!GetFileAttributesExW(c.c_str(), GetFileExInfoStandard, &a) || !CompareFileTime(&a.ftLastWriteTime, &g_visto)) return false;
    HANDLE f = CreateFileW(c.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    char b[1024];
    DWORD n = 0;
    ReadFile(f, b, sizeof b, &n, nullptr);
    CloseHandle(f);
    const std::string s(b, n);
    const size_t p = s.find('|');
    if (p == std::string::npos) return false;
    g_visto = a.ftLastWriteTime;
    vez = atoi(s.c_str());
    texto.assign(1024, 0);
    texto.resize(MultiByteToWideChar(CP_UTF8, 0, s.data() + p + 1, (int)(s.size() - p - 1), texto.data(), 1024));
    return true;
}

double escala() { return g_painel ? GetDpiForWindow(g_painel) / 96. : 1; }
void avisarEfeito() { if (g_raiz) SetPropW(g_raiz, L"ThresholdPuppet", (HANDLE)(INT_PTR)(g_estado == LIGADO || g_estado == ESCOLHENDO ? 2 : 1)); }
void repintar() { if (g_botao) InvalidateRect(g_botao, nullptr, FALSE); }
void calar() { if (g_recado) DestroyWindow(g_recado); g_recado = nullptr; }
// O recado fica ao lado do botão, some sozinho e não tira o foco de ninguém.
void dizer(const std::wstring& t) {
    calar();
    g_texto = t;
    if (!g_botao || t.empty()) return;
    const double e = escala();
    RECT b, m{0, 0, (LONG)(260 * e), 0};
    GetWindowRect(g_botao, &b);
    HDC d = GetDC(nullptr);
    HFONT f = CreateFontW((int)(-12 * e), 0, 0, 0, 400, 0, 0, 0, 1, 0, 0, 5, 0, L"Segoe UI");
    HGDIOBJ v = SelectObject(d, f);
    DrawTextW(d, t.c_str(), -1, &m, DT_CALCRECT | DT_WORDBREAK | DT_NOPREFIX);
    SelectObject(d, v);
    DeleteObject(f);
    ReleaseDC(nullptr, d);
    const int w = m.right + (int)(20 * e), h = m.bottom + (int)(14 * e);
    MONITORINFO mi{sizeof mi};
    GetMonitorInfoW(MonitorFromWindow(g_botao, MONITOR_DEFAULTTONEAREST), &mi);
    const int x = b.right + 6 + w > mi.rcWork.right ? b.left - 6 - w : b.right + 6, y = std::min<int>(b.top, mi.rcWork.bottom - h);
    g_recado = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT, classe(L"ThPuppetRecado").c_str(), L"", WS_POPUP, x, y, w, h, g_raiz, nullptr, eu(), nullptr);
    if (!g_recado) return;
    SetWindowRgn(g_recado, CreateRoundRectRgn(0, 0, w + 1, h + 1, 8, 8), FALSE);
    ShowWindow(g_recado, SW_SHOWNOACTIVATE);
    SetTimer(g_ctl, 3, 5000, nullptr);
}
INT_PTR doEfeito(const wchar_t* n) { return g_raiz ? (INT_PTR)GetPropW(g_raiz, n) : 0; }
// O monitor é do efeito agora? Com ele escolhido, o Premiere avisa umas quatro vezes por segundo.
bool vivo(DWORD ms) { const INT_PTR v = doEfeito(L"ThPuppetVivo"); return v && GetTickCount() - (DWORD)v < ms; }
HWND comMenu() { for (HWND h = g_raiz; h; h = GetWindow(h, GW_OWNER)) if (GetMenu(h)) return h; return nullptr; }
bool listaVale() {
    if (g_lista.pai && lista::legivel(g_lista.este, 8) && *(void**)g_lista.este == g_lista.vt && IsWindow(g_lista.pai) && IsWindowVisible(g_lista.pai)) return true;
    g_lista = {}; g_vista = {};
    return false;
}
const lista::Lista::Efeito* nosso() {
    for (auto& e : g_lista.efeitos) if (e.nome == "Puppet Prime") return &e;
    return nullptr;
}
// Um passo para o efeito ficar escolhido: abre o painel, rola até o nome dele, ou clica no nome.
void escolherEfeito() {
    const ULONGLONG t = GetTickCount64();
    if (t - g_clicou < 250 || GetAsyncKeyState(VK_LBUTTON) < 0) return;
    if (!listaVale() || g_lista.efeitos.empty()) {
        if (g_abriu) return;
        const HWND j = comMenu();
        if (const UINT c = j ? idioma::comando(GetMenu(j), idioma::nomes()) : 0) PostMessageW(j, WM_COMMAND, c, 0);
        g_abriu = true; g_clicou = t;
        return;
    }
    const auto* e = nosso();
    if (!e || g_tentou > 8) return;
    const int y = g_lista.r.top + e->topo - g_lista.rolou + 10, x = g_lista.r.left + 80;
    POINT p{x, (g_lista.r.top + g_lista.r.bottom) / 2};
    g_clicou = t; g_tentou++;
    if (y < g_lista.r.top + 8 || y > g_lista.r.bottom - 8) {
        ClientToScreen(g_lista.pai, &p);
        const int voltas = std::clamp<int>((y < g_lista.r.top + 8 ? g_lista.r.top + 40 - y : g_lista.r.bottom - 40 - y) / 40, -30, 30);
        PostMessageW(g_lista.pai, WM_MOUSEWHEEL, MAKEWPARAM(0, (short)((voltas ? voltas : y < g_lista.r.top ? 1 : -1) * WHEEL_DELTA)), MAKELPARAM(p.x, p.y));
        return;
    }
    const LPARAM l = MAKELPARAM(x, y);
    PostMessageW(g_lista.pai, WM_MOUSEMOVE, 0, l);
    PostMessageW(g_lista.pai, WM_LBUTTONDOWN, MK_LBUTTON, l);
    PostMessageW(g_lista.pai, WM_LBUTTONUP, 0, l);
}
void desligar() { g_estado = DESLIGADO; avisarEfeito(); repintar(); }
void apertar() {
    calar();
    if (g_estado != DESLIGADO) { desligar(); return; }
    g_estado = ESPERANDO;
    g_pediu = GetTickCount64();
    g_vez = (int)(g_pediu & 0x3fffffff);
    pedir(L"puppet-ligar", std::to_string(g_vez));
    SetTimer(g_ctl, 2, 25, nullptr);
    repintar();
}

Gdiplus::Color tinta(COLORREF c, int a = 255) { return Gdiplus::Color((BYTE)a, GetRValue(c), GetGValue(c), GetBValue(c)); }
void pintarBotao(HDC o, RECT r) {
    const double e = r.right / 24.;
    HDC d = CreateCompatibleDC(o);
    HBITMAP b = CreateCompatibleBitmap(o, r.right, r.bottom);
    HGDIOBJ v = SelectObject(d, b);
    {
        using namespace Gdiplus;
        Graphics g(d);
        g.Clear(tinta(g_lugar.fundo));
        g.SetSmoothingMode(SmoothingModeAntiAlias);
        g.ScaleTransform((REAL)e, (REAL)e);
        GraphicsPath q;
        q.AddArc(0.f, 0.f, 6.f, 6.f, 180, 90); q.AddArc(17.5f, 0.f, 6.f, 6.f, 270, 90); q.AddArc(17.5f, 17.5f, 6.f, 6.f, 0, 90); q.AddArc(0.f, 17.5f, 6.f, 6.f, 90, 90);
        q.CloseFigure();
        if (g_estado != DESLIGADO) { SolidBrush f(tinta(g_lugar.aceso, g_estado == LIGADO ? 255 : 130)); g.FillPath(&f, &q); }
        else if (g_sobre) { SolidBrush f(tinta(g_lugar.tinta, 28)); g.FillPath(&f, &q); }
        const COLORREF k = g_estado != DESLIGADO ? RGB(255, 255, 255) : g_lugar.tinta;
        // Um alfinete inclinado, com o pontinho onde ele prende.
        SolidBrush cheio(tinta(k));
        Pen fino(tinta(k), 1.4f);
        fino.SetStartCap(LineCapRound); fino.SetEndCap(LineCapRound);
        g.TranslateTransform(12.6f, 11.4f);
        g.RotateTransform(40);
        PointF corpo[] = {{-3.6f, -7.6f}, {3.6f, -7.6f}, {2.5f, -5.9f}, {2.5f, -2.2f}, {5.f, 1.f}, {-5.f, 1.f}, {-2.5f, -2.2f}, {-2.5f, -5.9f}};
        g.FillPolygon(&cheio, corpo, 8);
        g.DrawLine(&fino, 0.f, 1.f, 0.f, 8.2f);
    }
    BitBlt(o, 0, 0, r.right, r.bottom, d, 0, 0, SRCCOPY);
    SelectObject(d, v);
    DeleteObject(b);
    DeleteDC(d);
}
LRESULT CALLBACK procBotao(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT p; RECT r; HDC d = BeginPaint(h, &p); GetClientRect(h, &r); pintarBotao(d, r); EndPaint(h, &p); return 0; }
    case WM_ERASEBKGND: return 1;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_SETCURSOR: SetCursor(LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW)); return TRUE;
    case WM_LBUTTONDOWN: case WM_LBUTTONDBLCLK: apertar(); return 0;
    case WM_MOUSEMOVE:
        if (!g_sobre) { g_sobre = true; TRACKMOUSEEVENT t{sizeof t, TME_LEAVE, h, 0}; TrackMouseEvent(&t); repintar(); SetTimer(g_ctl, 4, 600, nullptr); }
        return 0;
    case WM_MOUSELEAVE: g_sobre = false; KillTimer(g_ctl, 4); repintar(); return 0;
    case WM_LBUTTONUP: case WM_RBUTTONDOWN: case WM_RBUTTONUP: return 0;
    }
    return DefWindowProcW(h, m, w, l);
}
LRESULT CALLBACK procRecado(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m != WM_PAINT) return DefWindowProcW(h, m, w, l);
    PAINTSTRUCT p;
    RECT r;
    HDC d = BeginPaint(h, &p);
    GetClientRect(h, &r);
    const double e = escala();
    HBRUSH b = CreateSolidBrush(RGB(38, 38, 38));
    FillRect(d, &r, b);
    DeleteObject(b);
    HFONT f = CreateFontW((int)(-12 * e), 0, 0, 0, 400, 0, 0, 0, 1, 0, 0, 5, 0, L"Segoe UI");
    HGDIOBJ v = SelectObject(d, f);
    SetBkMode(d, TRANSPARENT);
    SetTextColor(d, RGB(230, 230, 230));
    InflateRect(&r, (int)(-10 * e), (int)(-7 * e));
    DrawTextW(d, g_texto.c_str(), -1, &r, DT_WORDBREAK | DT_NOPREFIX);
    SelectObject(d, v);
    DeleteObject(f);
    EndPaint(h, &p);
    return 0;
}

bool ehPainel(HWND h) {
    wchar_t c[64], t[64];
    return GetClassNameW(h, c, 64) && !wcscmp(c, L"DroverLord - Window Class") && GetWindowTextW(h, t, 64) && !wcscmp(t, L"DroverLord - TabPanel Window");
}
// As ferramentas são o único painel estreito sem nenhuma janela dentro (fora a nossa e a de outra cópia deste mod).
BOOL CALLBACK temFilha(HWND h, LPARAM p) {
    wchar_t c[64] = {};
    GetClassNameW(h, c, 64);
    if (IsWindowVisible(h) && wcsncmp(c, L"ThPuppet", 8)) { *(bool*)p = true; return FALSE; }
    return TRUE;
}
bool serve(HWND h, barra::Lugar& l) {
    if (!ehPainel(h) || !IsWindowVisible(h)) return false;
    RECT r;
    GetClientRect(h, &r);
    const double e = GetDpiForWindow(h) / 96.;
    if (std::min(r.right, r.bottom) > barra::kLargo * e || std::max(r.right, r.bottom) < 200 * e) return false;
    bool tem = false;
    EnumChildWindows(h, temFilha, (LPARAM)&tem);
    if (tem) return false;
    barra::Foto f;
    if (!barra::fotografar(h, r.right, r.bottom, f)) return false;
    // O nosso botão não pode contar como uma ferramenta: na foto, o lugar dele fica vazio.
    if (RECT b; h == g_painel && g_botao && GetWindowRect(g_botao, &b)) {
        MapWindowPoints(nullptr, h, (POINT*)&b, 2);
        const DWORD fundo = f.em(2, 2);
        for (int y = std::max(0L, b.top); y < std::min<int>(f.h, b.bottom); y++) for (int x = std::max(0L, b.left); x < std::min<int>(f.w, b.right); x++) f.px[(size_t)y * f.w + x] = fundo;
    }
    l = barra::achar(f, e);
    return l.ok;
}
struct Busca { HWND h = nullptr; barra::Lugar l; };
BOOL CALLBACK olharFilha(HWND h, LPARAM p) {
    Busca& b = *(Busca*)p;
    if (!serve(h, b.l)) return TRUE;
    b.h = h;
    return FALSE;
}
BOOL CALLBACK olharJanela(HWND h, LPARAM p) {
    DWORD pid;
    GetWindowThreadProcessId(h, &pid);
    if (pid == GetCurrentProcessId() && IsWindowVisible(h) && !IsIconic(h)) EnumChildWindows(h, olharFilha, p);
    return !((Busca*)p)->h;
}
void tirarBotao() { calar(); if (g_botao) DestroyWindow(g_botao); g_botao = nullptr; g_painel = nullptr; }
void procurar() {
    if (g_raiz && IsWindow(g_raiz) && IsIconic(g_raiz)) return;  // minimizado nada se desenha: a foto sairia vazia
    Busca b;
    if (g_painel && IsWindow(g_painel) && serve(g_painel, b.l)) b.h = g_painel;
    // Uma foto tirada no meio de um redesenho não reconhece a coluna, e o botão sumia por segundos. Só acredita na terceira seguida.
    else if (g_botao && IsWindow(g_painel) && IsWindowVisible(g_painel) && ++g_falhou < 3) { g_olhou = GetTickCount64() - 3500; return; }
    else { tirarBotao(); EnumWindows(olharJanela, (LPARAM)&b); }
    g_falhou = 0;
    if (!b.h) return;
    g_painel = b.h;
    g_raiz = GetAncestor(b.h, GA_ROOT);
    g_lugar = b.l;
    const double e = escala();
    const int t = (int)std::lround(24 * e), a = b.l.centro - t / 2, c = b.l.meio - t / 2 + 1, x = b.l.deitada ? a : c, y = b.l.deitada ? c : a;
    if (!g_botao) {
        g_botao = CreateWindowExW(WS_EX_NOACTIVATE, classe(L"ThPuppet").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, x, y, t, t, g_painel, nullptr, eu(), nullptr);
        if (!g_botao) return;
    }
    SetWindowPos(g_botao, HWND_TOP, x, y, t, t, SWP_NOACTIVATE | SWP_SHOWWINDOW);
    avisarEfeito();
    repintar();
}
void passo() {
    RECT r{};
    if (g_painel && IsWindow(g_painel)) GetClientRect(g_painel, &r);
    const ULONGLONG t = GetTickCount64();
    const bool mudou = r.right != g_tam.cx || r.bottom != g_tam.cy;
    if (GetAsyncKeyState(VK_LBUTTON) < 0 || (!mudou && t - g_olhou < (g_botao ? 4000u : 1500u))) return;
    g_olhou = t;
    if (mudou) tirarBotao();
    procurar();
    r = {};
    if (g_painel) GetClientRect(g_painel, &r);
    g_tam = {r.right, r.bottom};
}
void esperar() {
    int vez = 0;
    std::wstring t;
    if (g_estado != ESPERANDO) { KillTimer(g_ctl, 2); return; }
    if (resposta(vez, t) && vez == g_vez) {
        KillTimer(g_ctl, 2);
        if (t.empty()) { g_estado = ESCOLHENDO; g_escolhe = GetTickCount64(); g_tentou = 0; g_abriu = false; g_sumiu = 0; avisarEfeito(); repintar(); SetTimer(g_ctl, 5, 60, nullptr); }
        else { desligar(); dizer(t); }
    } else if (GetTickCount64() - g_pediu > 10000) { desligar(); dizer(fala::em(L"Premiere did not respond. Try again", L"O Premiere não respondeu. Tente de novo", L"Premiere no respondió. Inténtalo de nuevo")); }
}
// Com a ferramenta ligada: mantém o efeito escolhido e liga o cronômetro dos pinos novos.
void cuidar() {
    if (g_estado != ESCOLHENDO && g_estado != LIGADO) { KillTimer(g_ctl, 5); return; }
    const ULONGLONG t = GetTickCount64();
    if (const INT_PTR n = doEfeito(L"ThPuppetNovos"); (n || (g_tirou && t - g_tirou > 120)) && GetAsyncKeyState(VK_LBUTTON) >= 0) {
        RemovePropW(g_raiz, L"ThPuppetNovos");
        g_tirou = 0;
        pedir(L"puppet-animar", std::to_string((long long)n) + (g_anima ? " 1" : " 0"));
    }
    // Um aviso de antes do clique não prova nada: vale o que chegou depois.
    if (vivo(g_estado == ESCOLHENDO ? 200 : 900)) {
        if (g_estado == ESCOLHENDO) { g_estado = LIGADO; repintar(); }
        g_sumiu = 0; g_tentou = 0;
        return;
    }
    if (g_estado == ESCOLHENDO) {
        if (t - g_escolhe > 5000) { g_estado = LIGADO; g_sumiu = t; repintar(); dizer(fala::em(L"Click Puppet Prime in Effect Controls to move the pins", L"Clique em Puppet Prime, no Effect Controls, para mexer nos pinos", L"Haz clic en Puppet Prime, en Effect Controls, para mover los pines")); }
        else escolherEfeito();
        return;
    }
    // Tocando, minimizado ou com uma janela aberta, o aviso também para: só age quando a lista desenhada depois disso disser o motivo.
    if (!g_sumiu) { g_sumiu = t; return; }
    if (t - g_sumiu < 600 || !listaVale() || g_lista.efeitos.empty() || g_listou < g_sumiu) return;
    if (nosso()) escolherEfeito();   // escolheu outra coisa e voltou para um clipe com o Puppet
    else if (g_lista.efeitos.size() > 1) desligar();  // outro clipe, sem o Puppet: o botão põe nele
}
LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_TIMER) {
        if (g_fim) return 0;
        if (w == 1) passo();
        else if (w == 2) esperar();
        else if (w == 5) cuidar();
        else if (w == 3) { KillTimer(h, 3); calar(); }
        else if (w == 4) { KillTimer(h, 4); if (g_sobre && !g_recado) dizer(fala::em(L"Puppet: click the image to add pins and drag. Alt + click removes a pin. Esc exits", L"Puppet: clique na imagem para criar pinos e puxe. Alt + clique tira um pino. Esc sai", L"Puppet: haz clic en la imagen para crear pines y arrastra. Alt + clic quita un pin. Esc sale")); }
        return 0;
    }
    if (m == kListou) {
        auto* n = (lista::Lista*)l;
        if (!g_fim && IsWindow(n->pai)) { g_lista = std::move(*n); g_listou = GetTickCount64(); } else g_vista = {};
        delete n;
        return 0;
    }
    if (m == kAcabou) {
        g_lista = {};
        tirarBotao();
        if (g_raiz) for (const wchar_t* c : {L"ThresholdPuppet", L"ThPuppetVivo", L"ThPuppetNovos"}) RemovePropW(g_raiz, c);
        g_ctl = nullptr;
        DestroyWindow(h);
        for (const wchar_t* c : {L"ThPuppet", L"ThPuppetRecado", L"ThPuppetCtl"}) UnregisterClassW(classe(c).c_str(), eu());
        return 1;
    }
    return DefWindowProcW(h, m, w, l);
}
void comecar() {
    WNDCLASSW k{};
    k.hInstance = eu();
    const std::pair<const wchar_t*, WNDPROC> cs[] = {{L"ThPuppetCtl", procCtl}, {L"ThPuppet", procBotao}, {L"ThPuppetRecado", procRecado}};
    for (auto& [n, p] : cs) { const std::wstring c = classe(n); k.lpfnWndProc = p; k.lpszClassName = c.c_str(); RegisterClassW(&k); }
    g_ctl = CreateWindowExW(0, classe(L"ThPuppetCtl").c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, k.hInstance, nullptr);
    if (g_ctl) SetTimer(g_ctl, 1, 250, nullptr);
}

std::atomic<DWORD> g_linha{0};
template <class F> LRESULT entregar(const MSG* m, F original) {
    if (!m || g_fim) return original(m);
    if (!g_linha && m->hwnd && ehPainel(m->hwnd)) { DWORD zero = 0; if (g_linha.compare_exchange_strong(zero, GetCurrentThreadId())) comecar(); }
    if (g_linha == GetCurrentThreadId() && g_estado != DESLIGADO) {
        // Esc, ou escolher outra ferramenta, sai do Puppet. O Esc não segue: no Premiere ele faria outra coisa.
        if (m->message == WM_KEYDOWN && m->wParam == VK_ESCAPE) { desligar(); return 0; }
        if (m->message == WM_LBUTTONDOWN && m->hwnd == g_painel) desligar();
        if (m->message == WM_LBUTTONDOWN && GetKeyState(VK_MENU) < 0) g_tirou = GetTickCount64();  // Alt + clique tirou um pino: a linha dele sai
    }
    return original(m);
}
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageW_Original); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageA_Original); }
ULONG_PTR g_gdi = 0;

thread_local HWND t_pintando = nullptr;
decltype(&BeginPaint) BeginPaint_Original;
HDC WINAPI BeginPaint_Hook(HWND h, PAINTSTRUCT* p) { EmVoo v; HDC d = BeginPaint_Original(h, p); t_pintando = h; return d; }
using Desenha = size_t (*)(void*, void*, void*, void*);
Desenha Lista_Original;
size_t Lista_Hook(void* este, void* dc, void* c, void* d) {
    EmVoo v;
    const size_t r = Lista_Original(este, dc, c, d);
    HWND h = t_pintando, ctl = g_ctl;
    RECT cli;
    if (!h || !ctl || g_fim || !GetClientRect(h, &cli)) return r;
    lista::Lista n;
    n.pai = h; n.este = este; n.vt = *(void**)este;
    if (!lista::lugarDe(este, cli, n.r) || !lista::ler(este, n)) return r;
    // Tocando, a mesma lista é desenhada a cada quadro. Com a ferramenta desligada só interessa a última, e ela já foi.
    if (g_estado == DESLIGADO && n == g_vista) return r;
    auto* p = new lista::Lista(n);
    if (PostMessageW(ctl, kListou, 0, (LPARAM)p)) g_vista = std::move(n); else delete p;
    return r;
}
// Sem a lista, o resto funciona: a pessoa é que clica no efeito.
void olharLista() {
    HMODULE motor = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)g_thApi->ganchar, &motor);
    auto achar = (lista::Achar)(void*)GetProcAddress(motor, "thVirtual");
    void* f = achar && lista::lerForma(achar) ? achar("EffectControlsListView@HandlerEffectControls@@", 8, lista::g_forma.desenha) : nullptr;
    if (!f || !WindhawkUtils::SetFunctionHook(BeginPaint, BeginPaint_Hook, &BeginPaint_Original) || !Wh_SetFunctionHook(f, (void*)Lista_Hook, (void**)&Lista_Original)) Wh_Log(L"não achei a lista do Effect Controls");
}
}  // namespace

BOOL Wh_ModInit() {
    Gdiplus::GdiplusStartupInput in;
    if (Gdiplus::GdiplusStartup(&g_gdi, &in, nullptr) != Gdiplus::Ok) return FALSE;
    g_anima = Wh_GetIntSetting(L"anima") != 0;
    olharLista();
    return WindhawkUtils::SetFunctionHook(DispatchMessageW, DispatchMessageW_Hook, &DispatchMessageW_Original) &&
           WindhawkUtils::SetFunctionHook(DispatchMessageA, DispatchMessageA_Hook, &DispatchMessageA_Original);
}
void Wh_ModSettingsChanged() { g_anima = Wh_GetIntSetting(L"anima") != 0; }
// Já aberto quando o mod liga: pede um desenho para saber onde ficam os efeitos.
void Wh_ModAfterInit() {
    EnumWindows([](HWND h, LPARAM) -> BOOL {
        DWORD p;
        GetWindowThreadProcessId(h, &p);
        if (p == GetCurrentProcessId() && IsWindowVisible(h)) RedrawWindow(h, nullptr, nullptr, RDW_INVALIDATE | RDW_ALLCHILDREN);
        return TRUE;
    }, 0);
}
void Wh_ModBeforeUninit() {
    g_fim = true;
    // Quem criou as janelas é que tem de desfazer: a thread da tela.
    DWORD_PTR r = 0;
    if (HWND h = g_ctl) SendMessageTimeoutW(h, kAcabou, 0, 0, SMTO_NORMAL, 5000, &r);
}
void Wh_ModUninit() {
    for (int i = 0; i < 100 && (g_emVoo.load() || g_ctl); i++) Sleep(10);
    if (g_emVoo.load() || g_ctl) {
        // Mensagem ou janela nossa ainda de pé: a DLL fica até o Premiere fechar.
        HMODULE m;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&DispatchMessageW_Hook, &m);
        return;
    }
    Gdiplus::GdiplusShutdown(g_gdi);
    Sleep(50);
}
