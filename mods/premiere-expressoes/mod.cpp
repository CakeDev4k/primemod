// Expressões dentro do Effect Controls, como no After: Alt + clique no cronômetro de uma propriedade abre um campo de texto.
//
// Aqui só se vê onde está cada linha (lista.h), se mostra o campo e se deixa o pedido; quem faz a conta e grava é o agente
// (agente.js). O sinal de igual à esquerda da linha diz que ali há uma expressão, e abre o campo também.
#include "../../nativo/compat/fala.h"
#include <windhawk_utils.h>
#include <windowsx.h>
#include <d2d1.h>
#include <functional>
#include <stdio.h>
#include "lista.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {
using lista::Prop;

// Tudo daqui para baixo vive na thread da tela.
std::atomic<bool> g_fim{false};
std::atomic<HWND> g_ctl{nullptr};
std::atomic<int> g_emVoo{0};
struct EmVoo { EmVoo() { g_emVoo++; } ~EmVoo() { g_emVoo--; } };
thread_local HWND t_pintando = nullptr;
constexpr UINT kListou = WM_APP + 1, kAcabou = WM_APP + 2, kDizer = WM_APP + 3, kVoltaFoco = WM_APP + 4;
void* g_area = nullptr;             // a área dos keyframes, ao lado da lista
RECT g_rArea{};
lista::Lista g_pintada;             // a lista do último desenho, antes de o aviso chegar a g_lista
constexpr UINT_PTR kVer = 1, kOlhar = 2;
constexpr int kLinha = 20, kCronometro = 52;  // a altura do nome; até onde vão a setinha e o cronômetro
constexpr COLORREF kSinal = RGB(236, 104, 88);  // o vermelho das expressões do After

lista::Lista g_lista;
// meus: onde estão os keyframes da pessoa, em ticks da sequência; inteiros: os que continuam com o desenho do Premiere.
struct Sinal { std::string efeito; int vez, indice; bool inteiros; std::vector<long long> meus; };
std::vector<Sinal> g_sinais;
// De qual clipe são: começo e fim na sequência. Os últimos ficam guardados: ao voltar a um clipe, não se espera o script.
struct DoClipe { long long ini = 0, fim = 0; std::vector<Sinal> l; };
DoClipe g_clipe;                      // só ini e fim: a lista é g_sinais
std::vector<DoClipe> g_guardados;
std::vector<HWND> g_iguais;       // uma janelinha por linha com expressão, mais a da linha sob o mouse
int g_sobre = -1;
bool g_segura = false;            // o clique que abriu o campo: a subida dele também não vai ao Premiere
int g_pedido = 0;
COLORREF g_fundo = RGB(29, 29, 29);

HINSTANCE eu() {
    HMODULE m = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)&g_fim, &m);
    return m;
}
// Duas cópias da DLL podem conviver um instante, na troca: cada uma com as classes dela.
std::wstring classe(const wchar_t* n) { wchar_t b[64]; swprintf(b, 64, L"%ls-%p", n, (void*)&g_fim); return b; }
std::wstring largo(const std::string& s) {
    std::wstring w(MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), w.data(), (int)w.size());
    return w;
}
bool escuro(COLORREF c) { return GetRValue(c) + GetGValue(c) + GetBValue(c) < 384; }
COLORREF tom(int d) {
    if (!escuro(g_fundo)) d = -d;
    auto f = [&](int v) { return std::clamp(v + d, 0, 255); };
    return RGB(f(GetRValue(g_fundo)), f(GetGValue(g_fundo)), f(GetBValue(g_fundo)));
}

std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
void pedir(const std::string& texto) {
    static int vez = 0;
    std::wstring d = dados();
    if (d.empty()) return;
    CreateDirectoryW(d.c_str(), nullptr);
    d += L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    d += L"\\expressao-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
    // Sem compartilhar até fechar: o agente não lê o pedido pela metade.
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    DWORD n = 0;
    WriteFile(f, texto.data(), (DWORD)texto.size(), &n, nullptr);
    CloseHandle(f);
}
// O texto do arquivo, só se ele mudou desde a última vez.
bool lerNovo(const wchar_t* nome, FILETIME& visto, std::string& r) {
    const std::wstring c = dados() + L"\\" + nome + std::to_wstring(GetCurrentProcessId()) + L".txt";
    WIN32_FILE_ATTRIBUTE_DATA a;
    if (!GetFileAttributesExW(c.c_str(), GetFileExInfoStandard, &a) || !CompareFileTime(&a.ftLastWriteTime, &visto)) return false;
    HANDLE f = CreateFileW(c.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    const DWORD t = GetFileSize(f, nullptr);
    DWORD n = 0;
    r.assign(t < 4u << 20 ? t : 0, 0);
    ReadFile(f, r.data(), (DWORD)r.size(), &n, nullptr);
    CloseHandle(f);
    r.resize(n);
    visto = a.ftLastWriteTime;
    return true;
}

// ------------------------------------------------------------------ o campo

// Janela solta, sem laço próprio: se o mod for desligado com ela aberta, basta destruí-la.
struct Campo {
    HWND h = nullptr, edit = nullptr, antes = nullptr;
    HFONT letra = nullptr, codigo = nullptr;
    HBRUSH fundo = nullptr;
    Prop p;
    std::wstring recado, era;
    bool erro = false, espera = true, tinha = false, fecha = false, menu = false;  // espera: o agente ainda não respondeu; fecha: some quando ele disser ok
    double quanto = 20;
    int sobre = 0, n = 0;
    ULONGLONG pronto = 0;  // quando a resposta chegou e a pessoa pôde escrever
    RECT r[4]{};  // Prontas, Tirar, Cancelar, Aplicar
} g_campo;
HHOOK g_teclas = nullptr;
struct Nome { const wchar_t *en, *pt, *es; const wchar_t* aqui() const { return fala::em(en, pt, es); } };
const Nome kBotoes[4] = {{L"Presets", L"Prontas", L"Listas"}, {L"Remove", L"Tirar", L"Quitar"}, {L"Cancel", L"Cancelar", L"Cancelar"}, {L"Apply", L"Aplicar", L"Aplicar"}};
struct Pronta { Nome nome; const wchar_t* texto; };
// {q} é quanto tremer, na medida da propriedade.
const Pronta kProntas[] = {
    {{L"Wiggle", L"Tremer", L"Temblar"}, L"wiggle(3, {q})"},
    {{L"Wiggle in steps", L"Tremer em saltos", L"Temblar a saltos"}, L"posterizeTime(8);\r\nwiggle(8, {q})"},
    {{}, nullptr},
    {{L"Loop the animation", L"Repetir a animação", L"Repetir la animación"}, L"loopOut(\"cycle\")"},
    {{L"Loop back and forth", L"Repetir em vai e volta", L"Repetir de ida y vuelta"}, L"loopOut(\"pingpong\")"},
    {{L"Loop and add up", L"Repetir somando", L"Repetir sumando"}, L"loopOut(\"offset\")"},
    {{L"Bounce at the end", L"Quicar no fim", L"Rebotar al final"}, L"quicar(15)"},
    {{}, nullptr},
    {{L"Keep increasing", L"Aumentar sem parar", L"Aumentar sin parar"}, L"value + time * 90"},
    {{L"Pulse", L"Pulsar", L"Pulsar"}, L"value + Math.sin(time * 2 * Math.PI) * {q}"},
    {{L"Random every frame", L"Sortear a cada quadro", L"Al azar en cada fotograma"}, L"value + random(-{q}, {q})"},
};

std::string pedidoDe(const char* acao, const Prop& p, int n) {
    return std::string(acao) + "\t" + std::to_string(n) + "\t" + p.efeito + "\t" + std::to_string(p.vez) + "\t" + std::to_string(p.total) + "\t" + p.nome + "\t" + std::to_string(p.qual) + "\t" + std::to_string(p.iguais) + "\t" + std::to_string(p.indice);
}
std::wstring textoDele() {
    std::wstring s(GetWindowTextLengthW(g_campo.edit) + 1, 0);
    s.resize(GetWindowTextW(g_campo.edit, s.data(), (int)s.size()));
    return s;
}
void fecharCampo() {
    if (!g_campo.h) return;
    HWND volta = GetForegroundWindow() == g_campo.h ? g_campo.antes : nullptr;
    DestroyWindow(g_campo.h);
    if (volta && IsWindow(volta)) SetFocus(volta);
}
bool puxaramFoco(HWND quem) {
    if (!quem || GetWindowThreadProcessId(quem, nullptr) != GetCurrentThreadId() || GetTickCount64() - g_campo.pronto > 1000) return false;
    for (int b : {VK_LBUTTON, VK_RBUTTON, VK_MBUTTON}) if (GetKeyState(b) < 0 || GetAsyncKeyState(b) < 0) return false;
    return true;
}
void dizer(const std::wstring& t, bool erro) { g_campo.recado = t; g_campo.erro = erro; if (g_campo.h) InvalidateRect(g_campo.h, nullptr, FALSE); }
void mandar(const char* acao, const std::string& mais = "") {
    g_campo.espera = true;
    g_campo.n = ++g_pedido;
    pedir(pedidoDe(acao, g_campo.p, g_campo.n) + mais);
    dizer(L"Calculando…", false);
}
void aplicar() {
    if (!g_campo.h || g_campo.espera) return;
    const std::wstring t = textoDele();
    const bool vazio = t.find_first_not_of(L" \t\r\n") == std::wstring::npos;
    if (vazio && !g_campo.tinha) { fecharCampo(); return; }
    g_campo.era = t;
    if (vazio) mandar("tirar"); else mandar("gravar", "\t" + lista::estreito(t));  // apagou o texto: como no After, a expressão sai
}
void prontas() {
    HMENU m = CreatePopupMenu();
    for (int i = 0; i < (int)ARRAYSIZE(kProntas); i++) AppendMenuW(m, kProntas[i].texto ? MF_STRING : MF_SEPARATOR, i + 1, kProntas[i].texto ? kProntas[i].nome.aqui() : nullptr);
    POINT p = {g_campo.r[0].left, g_campo.r[0].bottom + 2};
    ClientToScreen(g_campo.h, &p);
    g_campo.menu = true;
    const int i = TrackPopupMenu(m, TPM_RETURNCMD | TPM_NONOTIFY, p.x, p.y, 0, g_campo.h, nullptr) - 1;
    DestroyMenu(m);
    if (!g_campo.h) return;
    g_campo.menu = false;
    if (i >= 0 && kProntas[i].texto) {
        std::wstring t = kProntas[i].texto;
        wchar_t q[32];
        swprintf(q, 32, L"%g", g_campo.quanto);
        for (size_t k; (k = t.find(L"{q}")) != std::wstring::npos;) t.replace(k, 3, q);
        SendMessageW(g_campo.edit, EM_SETSEL, 0, -1);
        SendMessageW(g_campo.edit, EM_REPLACESEL, TRUE, (LPARAM)t.c_str());  // assim o Ctrl+Z do campo desfaz
    }
    SetFocus(g_campo.edit);
}
void apertar(int i) {
    if (i == 2) { fecharCampo(); return; }
    if (g_campo.espera) return;
    if (i == 0) prontas();
    if (i == 1) { if (g_campo.tinha) mandar("tirar"); else fecharCampo(); }
    if (i == 3) aplicar();
}
void pintarCampo(HDC o, const RECT& c) {
    HDC d = CreateCompatibleDC(o);
    HBITMAP b = CreateCompatibleBitmap(o, c.right, c.bottom);
    HGDIOBJ vb = SelectObject(d, b), vl = SelectObject(d, g_campo.letra);
    auto enche = [&](RECT r, COLORREF k) { SetDCBrushColor(d, k); FillRect(d, &r, (HBRUSH)GetStockObject(DC_BRUSH)); };
    const int e = GetDpiForWindow(g_campo.h);
    auto m = [&](int v) { return MulDiv(v, e, 96); };
    const COLORREF tinta = escuro(g_fundo) ? RGB(224, 224, 224) : RGB(20, 20, 20), apagada = tom(110);
    enche(c, tom(50));
    RECT r = c;
    InflateRect(&r, -1, -1);
    enche(r, tom(10));
    RECT f;
    GetWindowRect(g_campo.edit, &f);
    MapWindowPoints(nullptr, g_campo.h, (POINT*)&f, 2);
    InflateRect(&f, m(6), m(5));
    enche(f, g_campo.erro ? kSinal : tom(60));
    InflateRect(&f, -1, -1);
    enche(f, tom(-10));
    SetBkMode(d, TRANSPARENT);
    RECT t = {m(12), m(6), c.right - m(12), m(28)};
    SetTextColor(d, kSinal);
    DrawTextW(d, L"=", 1, &t, DT_SINGLELINE | DT_VCENTER);
    t.left += m(14);
    SetTextColor(d, tinta);
    const std::wstring nome = largo(g_campo.p.nome) + L"  ·  " + largo(g_campo.p.efeito);
    DrawTextW(d, nome.c_str(), -1, &t, DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS | DT_NOPREFIX);
    RECT a = {m(12), g_campo.r[0].top - m(40), c.right - m(12), g_campo.r[0].top - m(5)};
    SetTextColor(d, g_campo.erro ? kSinal : apagada);
    const std::wstring diz = g_campo.recado.empty() ? fala::em(L"Ctrl + Enter applies, Esc cancels", L"Ctrl + Enter aplica, Esc cancela", L"Ctrl + Intro aplica, Esc cancela") : g_campo.recado;
    DrawTextW(d, diz.c_str(), -1, &a, DT_WORDBREAK | DT_END_ELLIPSIS | DT_NOPREFIX | DT_EDITCONTROL);
    for (int i = 0; i < 4; i++) {
        if (i == 1 && !g_campo.tinha) continue;
        enche(g_campo.r[i], tom((i == 3 ? 50 : 26) + (g_campo.sobre == i + 1 ? 16 : 0)));
        SetTextColor(d, g_campo.espera && i != 2 ? apagada : tinta);
        DrawTextW(d, kBotoes[i].aqui(), -1, &g_campo.r[i], DT_SINGLELINE | DT_VCENTER | DT_CENTER);
    }
    BitBlt(o, 0, 0, c.right, c.bottom, d, 0, 0, SRCCOPY);
    SelectObject(d, vl); SelectObject(d, vb);
    DeleteObject(b); DeleteDC(d);
}
LRESULT CALLBACK procCampo(HWND h, UINT m, WPARAM w, LPARAM l) {
    const POINT pt = {GET_X_LPARAM(l), GET_Y_LPARAM(l)};
    auto qual = [&] { for (int i = 0; i < 4; i++) if (PtInRect(&g_campo.r[i], pt) && (i != 1 || g_campo.tinha)) return i + 1; return 0; };
    switch (m) {
    case WM_ERASEBKGND: return 1;
    case WM_SETFOCUS: if (g_campo.edit) SetFocus(g_campo.edit); return 0;
    case WM_CTLCOLOREDIT: case WM_CTLCOLORSTATIC: SetTextColor((HDC)w, escuro(g_fundo) ? RGB(232, 232, 232) : RGB(16, 16, 16)); SetBkColor((HDC)w, tom(-10)); return (LRESULT)g_campo.fundo;
    case WM_PAINT: { PAINTSTRUCT ps; RECT c; HDC d = BeginPaint(h, &ps); GetClientRect(h, &c); pintarCampo(d, c); EndPaint(h, &ps); return 0; }
    case WM_MOUSEMOVE: {
        if (const int s = qual(); s != g_campo.sobre) { g_campo.sobre = s; InvalidateRect(h, nullptr, FALSE); }
        TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0};
        TrackMouseEvent(&t);
        return 0;
    }
    case WM_MOUSELEAVE: g_campo.sobre = 0; InvalidateRect(h, nullptr, FALSE); return 0;
    case WM_LBUTTONUP: if (const int s = qual()) apertar(s - 1); return 0;
    // O Alt que abriu o campo sobe aqui: sem isto, ele chamaria o menu do Premiere.
    case WM_SYSCOMMAND: if ((w & 0xfff0) == SC_KEYMENU) return 0; break;
    // Um painel do Premiere às vezes puxa o foco sozinho, logo depois do clique que abriu o campo, e ele sumia sem ninguém ter
    // clicado fora. Sem botão apertado, no primeiro segundo, o foco volta. Janela que trava a principal (um aviso) fica com ele.
    case kVoltaFoco: if (g_campo.edit && IsWindowEnabled(GetWindow(h, GW_OWNER))) SetFocus(g_campo.edit); return 0;
    case WM_ACTIVATE:
        if (LOWORD(w) == WA_INACTIVE && !g_campo.espera && !g_campo.menu && puxaramFoco((HWND)l)) { PostMessageW(h, kVoltaFoco, 0, 0); return 0; }
        // Clicou fora: aplica o que mudou, como no After. Se nada mudou, só some.
        if (LOWORD(w) == WA_INACTIVE && !g_campo.menu && g_campo.edit && !g_campo.espera) { if (textoDele() == g_campo.era) PostMessageW(h, WM_CLOSE, 0, 0); else if (!g_campo.erro) aplicar(); }
        return 0;
    case WM_CLOSE: fecharCampo(); return 0;
    case WM_NCDESTROY:
        DeleteObject(g_campo.letra); DeleteObject(g_campo.codigo); DeleteObject(g_campo.fundo);
        g_campo = {};
        if (g_teclas) { UnhookWindowsHookEx(g_teclas); g_teclas = nullptr; }
        break;
    }
    return DefWindowProcW(h, m, w, l);
}
// As teclas do campo chegam direto a ele, sem virar atalho do Premiere.
bool teclaDoCampo(const MSG& m) {
    if (!g_campo.h || (m.hwnd != g_campo.edit && m.hwnd != g_campo.h) || m.message < WM_KEYFIRST || m.message > WM_KEYLAST) return false;
    if (m.message == WM_KEYDOWN) {
        const bool ctrl = GetKeyState(VK_CONTROL) < 0;
        if (m.wParam == VK_ESCAPE) { fecharCampo(); return true; }
        // O Enter do teclado numérico também aplica, como no After.
        if (m.wParam == VK_RETURN && (ctrl || (m.lParam & 0x01000000))) { aplicar(); return true; }
        if (m.wParam == 'A' && ctrl) { SendMessageW(g_campo.edit, EM_SETSEL, 0, -1); return true; }
    }
    TranslateMessage(&m);
    DispatchMessageW(&m);
    return true;
}
LRESULT CALLBACK teclas(int n, WPARAM w, LPARAM l) {
    MSG* m = (MSG*)l;
    if (n == HC_ACTION && w == PM_REMOVE && teclaDoCampo(MSG(*m))) m->message = WM_NULL;
    return CallNextHookEx(nullptr, n, w, l);
}
// ponto: embaixo da linha, na tela.
void abrirCampo(const Prop& p, POINT ponto, HWND dono) {
    fecharCampo();
    MONITORINFO mi{};
    mi.cbSize = sizeof mi;
    if (!dono || !GetMonitorInfoW(MonitorFromPoint(ponto, MONITOR_DEFAULTTONEAREST), &mi)) return;
    const int e = GetDpiForWindow(dono);
    auto m = [&](int v) { return MulDiv(v, e, 96); };
    const int l = m(400), a = m(212);
    const int x = std::clamp<int>(ponto.x, mi.rcWork.left, std::max<int>(mi.rcWork.left, mi.rcWork.right - l));
    const int y = ponto.y + a > mi.rcWork.bottom ? std::max<int>(mi.rcWork.top, ponto.y - a - m(kLinha + 4)) : ponto.y;
    g_campo.p = p;
    g_campo.antes = GetFocus();
    g_campo.fundo = CreateSolidBrush(tom(-10));
    g_campo.letra = CreateFontW(-m(12), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
    g_campo.codigo = CreateFontW(-m(13), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, FIXED_PITCH, L"Consolas");
    const int bt = a - m(34), bb = a - m(10);
    g_campo.r[0] = {m(12), bt, m(88), bb};
    g_campo.r[1] = {m(94), bt, m(154), bb};
    g_campo.r[3] = {l - m(12) - m(76), bt, l - m(12), bb};
    g_campo.r[2] = {g_campo.r[3].left - m(82), bt, g_campo.r[3].left - m(6), bb};
    HWND h = CreateWindowExW(WS_EX_TOOLWINDOW, classe(L"ThExpressoesCampo").c_str(), fala::em(L"Expression", L"Expressão", L"Expresión"), WS_POPUP | WS_CLIPCHILDREN, x, y, l, a, dono, nullptr, eu(), nullptr);
    if (!h) { DeleteObject(g_campo.letra); DeleteObject(g_campo.codigo); DeleteObject(g_campo.fundo); g_campo = {}; return; }
    g_campo.h = h;
    g_campo.edit = CreateWindowExW(0, L"EDIT", L"", WS_CHILD | WS_VISIBLE | ES_MULTILINE | ES_AUTOVSCROLL | ES_WANTRETURN, m(19), m(36), l - m(38), bt - m(46) - m(36) - m(5), h, nullptr, eu(), nullptr);
    SendMessageW(g_campo.edit, WM_SETFONT, (WPARAM)g_campo.codigo, FALSE);
    SendMessageW(g_campo.edit, EM_LIMITTEXT, 20000, 0);
    SendMessageW(g_campo.edit, EM_SETREADONLY, TRUE, 0);
    g_teclas = SetWindowsHookExW(WH_GETMESSAGE, teclas, nullptr, GetCurrentThreadId());
    mandar("abrir");
    dizer(fala::em(L"Reading the property…", L"Lendo a propriedade…", L"Leyendo la propiedad…"), false);
    ShowWindow(h, SW_SHOWNOACTIVATE);
    SetForegroundWindow(h);
    SetFocus(g_campo.edit);
    if (g_ctl) SetTimer(g_ctl, kOlhar, 60, nullptr);
}
// "abriu 4\n1 20 Position\ntexto", "ok 4\n" ou "erro 4\nrecado".
void respondeu(const std::string& s) {
    const size_t a = s.find('\n');
    char tipo[16] = "";
    int n = 0;
    if (a == std::string::npos || sscanf(s.c_str(), "%15s %d", tipo, &n) != 2 || !g_campo.h || n != g_campo.n) return;
    std::string resto = s.substr(a + 1);
    g_campo.espera = false;
    g_campo.pronto = GetTickCount64();
    if (!strcmp(tipo, "ok")) { fecharCampo(); return; }
    if (!strcmp(tipo, "erro")) { dizer(largo(resto), true); if (GetFocus() != g_campo.edit && GetForegroundWindow() == g_campo.h) SetFocus(g_campo.edit); return; }
    const size_t b = resto.find('\n');
    int tinha = 0, onde = 0;
    sscanf(resto.c_str(), "%d %lf %n", &tinha, &g_campo.quanto, &onde);
    // O nome que a linha não tem de um lado, o script sabe.
    if (onde && b != std::string::npos && (size_t)onde < b) g_campo.p.nome = resto.substr(onde, b - onde);
    g_campo.tinha = tinha;
    std::wstring t;
    for (wchar_t c : largo(b == std::string::npos ? "" : resto.substr(b + 1))) { if (c == L'\n') t += L'\r'; t += c; }
    SendMessageW(g_campo.edit, EM_SETREADONLY, FALSE, 0);
    // Sem expressão, começa em "value", já escolhido: digitar por cima troca.
    g_campo.era = t.empty() ? L"value" : t;
    SetWindowTextW(g_campo.edit, g_campo.era.c_str());
    SendMessageW(g_campo.edit, EM_SETSEL, 0, -1);
    dizer(L"", false);
}

// ------------------------------------------------------------------ as linhas

// A linha neste ponto da janela, ou -1. O Transform do Parent, que o Curvas tranca, não é da pessoa.
int linhaEm(POINT p) {
    if (!g_lista.pai || !PtInRect(&g_lista.r, p)) return -1;
    const int y = p.y - g_lista.r.top + g_lista.rolou;
    for (size_t i = 0; i < g_lista.ps.size(); i++) if (g_lista.ps[i].alt > 0 && g_lista.ps[i].indice >= 0 && y >= g_lista.ps[i].topo && y < g_lista.ps[i].topo + std::min(kLinha, g_lista.ps[i].alt)) return (int)i;
    return -1;
}
bool preso(int i) {
    struct Busca { int topo, fundo; bool sim; } b{INT_MIN, INT_MIN, false};
    const int y = g_lista.ps[i].topo;
    for (auto& [t, a] : g_lista.efeitos) if (y >= t && y < t + a) b.topo = t - g_lista.rolou + g_lista.r.top, b.fundo = b.topo + a;
    EnumChildWindows(g_lista.pai, [](HWND h, LPARAM l) -> BOOL {
        wchar_t c[64];
        auto& q = *(Busca*)l;
        if (!GetClassNameW(h, c, 64) || wcsncmp(c, L"ThCurvasPreso", 13) || !IsWindowVisible(h)) return TRUE;
        RECT r;
        GetWindowRect(h, &r);
        MapWindowPoints(nullptr, GetParent(h), (POINT*)&r, 2);
        q.sim = r.top >= q.topo && r.top < q.fundo;
        return !q.sim;
    }, (LPARAM)&b);
    return b.sim;
}
void abrirNa(int i) {
    if (i < 0 || i >= (int)g_lista.ps.size() || preso(i)) return;
    const Prop p = g_lista.ps[i];
    POINT q = {g_lista.r.left + 18, g_lista.r.top + p.topo - g_lista.rolou + kLinha + 2};
    ClientToScreen(g_lista.pai, &q);
    abrirCampo(p, q, GetAncestor(g_lista.pai, GA_ROOT));
}
const Sinal* sinalEm(const std::vector<Sinal>& l, const Prop& p) { for (auto& s : l) if (s.vez == p.vez && s.indice == p.indice && s.efeito == p.efeito) return &s; return nullptr; }
const Sinal* sinalDe(const Prop& p) { return sinalEm(g_sinais, p); }
bool comSinal(const Prop& p) { return sinalDe(p); }

// ------------------------------------------------------------------ keyframes apagados

// Os sinais do clipe que está à vista, de t0 a t1. Trocou de clipe: os guardados valem até o script responder.
long long g_v0 = 0, g_v1 = 0;
ULONGLONG g_mudou = 0;
bool g_emprestado = false;
const std::vector<Sinal>* sinaisDe(long long t0, long long t1, double folga, ULONGLONG agora) {
    if (t0 != g_v0 || t1 != g_v1) { g_v0 = t0; g_v1 = t1; g_mudou = agora; }
    g_emprestado = false;
    auto perto = [&](long long a, long long b) { return std::fabs((double)(a - b)) <= folga; };
    const bool sabe = g_clipe.fim > g_clipe.ini;
    if (sabe && t0 >= g_clipe.ini - folga && t1 <= g_clipe.fim + folga) return &g_sinais;
    if (agora - g_mudou < 1500) for (auto& c : g_guardados) if (perto(c.ini, t0) && perto(c.fim, t1)) { g_emprestado = true; return &c.l; }
    // Esticado ou cortado numa ponta: continua sendo ele.
    return !sabe || perto(g_clipe.ini, t0) || perto(g_clipe.fim, t1) ? &g_sinais : nullptr;
}

// Cada keyframe é uma imagem de 16 x 16, com o centro no instante dele, e a agulha vem por último (medido no 14.9 e no 27.0.1).
// O véu entra no meio desse desenho, antes de ele ir para a tela. Mudar a tela depois de pronta fazia os keyframes piscarem acesos.
// Quem desenha é o Direct2D ou, no Premiere feito de DLLs (14.9 e 24), a GDI+. O que muda entre as duas fica em Mao.
using Alvo = ID2D1RenderTarget;
void (*Retangulo_Original)(Alvo*, const D2D1_RECT_F*, ID2D1Brush*);
void (*Bitmap_Original)(Alvo*, ID2D1Bitmap*, const D2D1_RECT_F*, float, D2D1_BITMAP_INTERPOLATION_MODE, const D2D1_RECT_F*);
constexpr float kVeu = .72f;
struct Mao {
    virtual bool comeca(const D2D1_COLOR_F& cor, float w, float h) = 0;  // falso: não deu, e nada foi mudado
    virtual void faixa(const D2D1_RECT_F& r, float opaco) = 0;
    virtual void losango(float x, float y, float meio) = 0;
    virtual void acaba() = 0;
};
struct Pintura {  // um desenho da área, do começo ao fim
    const lista::Lista* l;
    const std::vector<Sinal>* sinais;
    lista::Escala e;
    float w, h;
    D2D1_COLOR_F fundo{};
    bool temFundo = false;
    Mao* mao = nullptr;
    struct Meu { long long t; float longe; D2D1_RECT_F r; std::function<void()> desenha; };
    const Sinal* s = nullptr;  // a linha que está sendo desenhada
    float topo = 0;
    std::vector<Meu> meus;

    // O maior retângulo atrás de tudo dá a cor do fundo. cor: devolve se é uma cor só, e qual.
    template <class C> void retangulo(const D2D1_RECT_F& r, C cor) {
        if (temFundo || r.bottom - r.top < 60 || r.right - r.left < 60) return;
        temFundo = cor(fundo) && fundo.a == 1;
    }
    // guarda: devolve como desenhar esta imagem outra vez, mais tarde e uma vez só.
    template <class G> bool imagem(Mao& m, const D2D1_RECT_F& r, G guarda) {
        if (!temFundo || std::fabs(r.right - r.left - 16) > 1 || std::fabs(r.bottom - r.top - 16) > 1) return false;
        const float x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
        const Sinal* qual = nullptr;
        float em = 0;
        for (const Prop& p : l->ps) if (const float a = (float)(p.topo - l->rolou); p.alt > 0 && y >= a && y < a + kLinha) { qual = sinalEm(*sinais, p); em = a; break; }
        if (qual != s || em != topo) { fecha(); s = qual; topo = em; }
        if (!s) return false;
        mao = &m;
        for (long long k : s->meus) {
            const float longe = std::fabs((float)((double)(k - e.ini) / e.porPx) - x);
            if (longe > 1.2f) continue;
            Meu novo{k, longe, r, guarda()};
            // Dois no mesmo ponto: é da pessoa o mais perto do instante dela.
            for (Meu& v : meus) if (v.t == k) { if (longe < v.longe) std::swap(v, novo); novo.desenha(); return true; }
            meus.push_back(std::move(novo));
            return true;
        }
        return false;
    }
    // A linha acabou: o véu por cima de tudo, e os da pessoa por cima do véu.
    void fecha() {
        if (!s || !mao) return;
        const bool deu = mao->comeca(fundo, w, h);
        if (deu) mao->faixa({0, topo + 1, w, topo + kLinha - 1}, kVeu);
        for (const Meu& m : meus) {
            // Um respiro em volta: os vizinhos encostam, e o contorno se perderia. Os de repetir não têm vizinho por cima.
            if (deu && !s->inteiros) mao->losango((m.r.left + m.r.right) / 2, (m.r.top + m.r.bottom) / 2, 5.6f);
            m.desenha();
        }
        if (deu) mao->acaba();
        meus.clear();
        s = nullptr; mao = nullptr;
    }
};
thread_local Pintura* t_pintura = nullptr;

struct MaoD2D : Mao {
    Alvo* rt = nullptr;
    ID2D1SolidColorBrush* c = nullptr;
    bool comeca(const D2D1_COLOR_F& cor, float w, float h) override {
        if (FAILED(rt->CreateSolidColorBrush(cor, &c))) return false;
        const D2D1_RECT_F tudo{0, 0, w, h};
        rt->PushAxisAlignedClip(&tudo, D2D1_ANTIALIAS_MODE_ALIASED);
        return true;
    }
    void faixa(const D2D1_RECT_F& r, float opaco) override { c->SetOpacity(opaco); Retangulo_Original(rt, &r, c); c->SetOpacity(1); }
    void losango(float x, float y, float meio) override {
        constexpr float q = .70710678f;
        D2D1_MATRIX_3X2_F era;
        rt->GetTransform(&era);
        const D2D1_MATRIX_3X2_F vira{{{q * era._11, q * era._22, -q * era._11, q * era._22, x * era._11 + era._31, y * era._22 + era._32}}};
        const D2D1_RECT_F quadrado{-meio, -meio, meio, meio};
        rt->SetTransform(&vira);
        Retangulo_Original(rt, &quadrado, c);
        rt->SetTransform(&era);
    }
    void acaba() override { rt->PopAxisAlignedClip(); c->Release(); c = nullptr; }
};
thread_local MaoD2D t_d2d;
void Retangulo_Hook(Alvo* a, const D2D1_RECT_F* r, ID2D1Brush* b) {
    // Outra linha, ou a agulha: a de antes acabou.
    if (Pintura* p = t_pintura; p && r && b) {
        p->fecha();
        p->retangulo(*r, [&](D2D1_COLOR_F& cor) {
            static const IID solida = {0x2cd906a9, 0x12e2, 0x11dc, {0x9f, 0xed, 0x00, 0x11, 0x43, 0xa0, 0x55, 0xf9}};
            ID2D1SolidColorBrush* c = nullptr;
            if (FAILED(b->QueryInterface(solida, (void**)&c))) return false;
            cor = c->GetColor(); c->Release();
            return true;
        });
    }
    Retangulo_Original(a, r, b);
}
void Bitmap_Hook(Alvo* a, ID2D1Bitmap* b, const D2D1_RECT_F* r, float op, D2D1_BITMAP_INTERPOLATION_MODE m, const D2D1_RECT_F* f) {
    if (Pintura* p = t_pintura; p && b && r) {
        t_d2d.rt = a;
        const auto guarda = [&]() -> std::function<void()> {
            b->AddRef();
            return [=, r = *r, temF = f != nullptr, f = f ? *f : D2D1_RECT_F{}] { Bitmap_Original(a, b, &r, op, m, temF ? &f : nullptr); b->Release(); };
        };
        if (p->imagem(t_d2d, *r, guarda)) return;
    }
    Bitmap_Original(a, b, r, op, m, f);
}

// A GDI+ que o Premiere já tem aberta. As funções dela são C puro, e só o que se usa aqui é procurado.
namespace gdip {
using Cor = DWORD;  // AARRGGBB
int (WINAPI* Retangulo_Original)(void*, void*, float, float, float, float);
int (WINAPI* Imagem_Original)(void*, void*, float, float, float, float, float, float, float, float, int, void*, void*, void*);
int (WINAPI* tipoDoPincel)(void*, int*);
int (WINAPI* corDoPincel)(void*, Cor*);
int (WINAPI* criaPincel)(Cor, void**);
int (WINAPI* poeCor)(void*, Cor);
int (WINAPI* apagaPincel)(void*);
int (WINAPI* copiaImagem)(void*, void**);
int (WINAPI* apagaImagem)(void*);
int (WINAPI* copiaAjuste)(void*, void**);
int (WINAPI* apagaAjuste)(void*);
int (WINAPI* guarda)(void*, UINT*);
int (WINAPI* devolve)(void*, UINT);
int (WINAPI* anda)(void*, float, float, int);
int (WINAPI* gira)(void*, float, int);
bool pegar(HMODULE m) {
    bool tudo = true;
    auto um = [&](auto& f, const char* n) { f = (std::remove_reference_t<decltype(f)>)(void*)GetProcAddress(m, n); tudo = tudo && f; };
    um(tipoDoPincel, "GdipGetBrushType"); um(corDoPincel, "GdipGetSolidFillColor"); um(criaPincel, "GdipCreateSolidFill"); um(poeCor, "GdipSetSolidFillColor");
    um(apagaPincel, "GdipDeleteBrush"); um(copiaImagem, "GdipCloneImage"); um(apagaImagem, "GdipDisposeImage"); um(copiaAjuste, "GdipCloneImageAttributes");
    um(apagaAjuste, "GdipDisposeImageAttributes"); um(guarda, "GdipSaveGraphics"); um(devolve, "GdipRestoreGraphics"); um(anda, "GdipTranslateWorldTransform"); um(gira, "GdipRotateWorldTransform");
    return tudo;
}
struct Lapis : Mao {
    void* g = nullptr;
    void* c = nullptr;
    Cor cor = 0;
    bool comeca(const D2D1_COLOR_F& f, float, float) override {
        auto um = [](float v) { return (Cor)std::lround(v * 255); };
        cor = um(f.r) << 16 | um(f.g) << 8 | um(f.b);
        return !criaPincel(cor | 0xff000000, &c);
    }
    void faixa(const D2D1_RECT_F& r, float opaco) override {
        poeCor(c, cor | (Cor)std::lround(opaco * 255) << 24);
        Retangulo_Original(g, c, r.left, r.top, r.right - r.left, r.bottom - r.top);
        poeCor(c, cor | 0xff000000);
    }
    void losango(float x, float y, float meio) override {
        UINT era;
        if (guarda(g, &era)) return;
        anda(g, x - .5f, y - .5f, 0); gira(g, 45, 0);  // aqui o ponto (0, 0) é o meio do primeiro pixel, e não o canto dele
        Retangulo_Original(g, c, -meio, -meio, 2 * meio, 2 * meio);
        devolve(g, era);
    }
    void acaba() override { apagaPincel(c); c = nullptr; }
};
thread_local Lapis t_lapis;
int WINAPI Retangulo_Hook(void* g, void* b, float x, float y, float w, float h) {
    if (Pintura* p = t_pintura; p && b) {
        p->fecha();
        p->retangulo({x, y, x + w, y + h}, [&](D2D1_COLOR_F& cor) {
            int tipo = -1;
            Cor c = 0;
            if (tipoDoPincel(b, &tipo) || tipo || corDoPincel(b, &c)) return false;
            cor = {(c >> 16 & 255) / 255.f, (c >> 8 & 255) / 255.f, (c & 255) / 255.f, (c >> 24) / 255.f};
            return true;
        });
    }
    return Retangulo_Original(g, b, x, y, w, h);
}
int WINAPI Imagem_Hook(void* g, void* i, float x, float y, float w, float h, float ox, float oy, float ow, float oh, int un, void* aj, void* volta, void* dado) {
    if (Pintura* p = t_pintura; p && i) {
        t_lapis.g = g;
        const auto guardar = [&]() -> std::function<void()> {
            // As cópias valem até o fim da linha: a imagem e o ajuste são do Premiere, que pode soltar os dele assim que a chamada volta.
            void *ci = nullptr, *ca = nullptr;
            if (copiaImagem(i, &ci)) ci = nullptr;
            if (aj && copiaAjuste(aj, &ca)) ca = nullptr;
            return [=] {
                if (ci) { Imagem_Original(g, ci, x, y, w, h, ox, oy, ow, oh, un, ca, nullptr, nullptr); apagaImagem(ci); }
                if (ca) apagaAjuste(ca);
            };
        };
        if (p->imagem(t_lapis, {x, y, x + w, y + h}, guardar)) return 0;
    }
    return Imagem_Original(g, i, x, y, w, h, ox, oy, ow, oh, un, aj, volta, dado);
}
bool ganchos() {
    HMODULE m = GetModuleHandleW(L"HandlerEffectControls.dll") ? GetModuleHandleW(L"gdiplus.dll") : nullptr;
    void *r = m ? (void*)GetProcAddress(m, "GdipFillRectangle") : nullptr, *i = m ? (void*)GetProcAddress(m, "GdipDrawImageRectRect") : nullptr;
    return r && i && pegar(m) && Wh_SetFunctionHook(r, (void*)Retangulo_Hook, (void**)&Retangulo_Original) && Wh_SetFunctionHook(i, (void*)Imagem_Hook, (void**)&Imagem_Original);
}
}  // namespace gdip
// As funções do Direct2D não têm nome para procurar: saem da tabela de um alvo do mesmo tipo.
void** tabelaD2D() {
    static const IID fabrica = {0x06152247, 0x6f50, 0x465a, {0x92, 0x45, 0x11, 0x8b, 0xfd, 0x3b, 0x60, 0x07}};
    HMODULE m = LoadLibraryW(L"d2d1.dll");
    auto cria = m ? (HRESULT(WINAPI*)(D2D1_FACTORY_TYPE, REFIID, const D2D1_FACTORY_OPTIONS*, void**))(void*)GetProcAddress(m, "D2D1CreateFactory") : nullptr;
    ID2D1Factory* f = nullptr;
    ID2D1DCRenderTarget* rt = nullptr;
    void** vt = nullptr;
    if (!cria || FAILED(cria(D2D1_FACTORY_TYPE_SINGLE_THREADED, fabrica, nullptr, (void**)&f))) return nullptr;
    D2D1_RENDER_TARGET_PROPERTIES p{};
    p.pixelFormat = {DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_PREMULTIPLIED};
    if (SUCCEEDED(f->CreateDCRenderTarget(&p, &rt))) { vt = *(void***)rt; rt->Release(); }
    f->Release();
    return vt;
}
constexpr int kRetangulo = 17, kBitmap = 26;  // na tabela do ID2D1RenderTarget
// Põe um "=" em cada linha com expressão e, apagado, na linha sob o mouse. Fica na margem, onde o Premiere não desenha nada.
void porIguais() {
    std::vector<int> quais;
    RECT cli;
    const bool vale = g_lista.pai && IsWindowVisible(g_lista.pai) && GetClientRect(g_lista.pai, &cli);
    for (size_t i = 0; vale && i < g_lista.ps.size(); i++) {
        const Prop& p = g_lista.ps[i];
        const int y = g_lista.r.top + p.topo - g_lista.rolou;
        // Só inteiro na tela: pela metade, na beira da rolagem, o clique pegaria a linha de baixo.
        if (p.alt > 0 && y >= g_lista.r.top && y + kLinha <= g_lista.r.bottom && ((int)i == g_sobre || comSinal(p)) && quais.size() < 80) quais.push_back((int)i);
    }
    while (g_iguais.size() > quais.size()) { DestroyWindow(g_iguais.back()); g_iguais.pop_back(); }
    for (size_t k = 0; k < quais.size(); k++) {
        if (k < g_iguais.size() && (!IsWindow(g_iguais[k]) || GetParent(g_iguais[k]) != g_lista.pai)) { DestroyWindow(g_iguais[k]); g_iguais[k] = nullptr; }
        if (k == g_iguais.size()) g_iguais.push_back(nullptr);
        HWND& h = g_iguais[k];
        if (!h) h = CreateWindowExW(WS_EX_NOACTIVATE, classe(L"ThExpressoesIgual").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 10, 10, g_lista.pai, nullptr, eu(), nullptr);
        if (!h) { g_iguais.resize(k); return; }
        SetWindowLongPtrW(h, GWLP_USERDATA, quais[k]);
        SetWindowPos(h, HWND_TOP, g_lista.r.left + 1, g_lista.r.top + g_lista.ps[quais[k]].topo - g_lista.rolou + 2, 15, kLinha - 4, SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW);
        InvalidateRect(h, nullptr, FALSE);
    }
}
LRESULT CALLBACK procIgual(HWND h, UINT m, WPARAM w, LPARAM l) {
    const int i = (int)GetWindowLongPtrW(h, GWLP_USERDATA);
    switch (m) {
    case WM_ERASEBKGND: return 1;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_SETCURSOR: SetCursor(LoadCursorW(nullptr, IDC_HAND)); return TRUE;
    case WM_LBUTTONDOWN: abrirNa(i); return 0;
    case WM_PAINT: {
        PAINTSTRUCT ps;
        HDC d = BeginPaint(h, &ps);
        RECT c;
        GetClientRect(h, &c);
        SetDCBrushColor(d, g_fundo);
        FillRect(d, &c, (HBRUSH)GetStockObject(DC_BRUSH));
        const bool tem = i >= 0 && i < (int)g_lista.ps.size() && comSinal(g_lista.ps[i]);
        SetDCBrushColor(d, tem ? kSinal : tom(80));
        const int y = c.bottom / 2;
        for (int k : {-3, 1}) { RECT r = {3, y + k, 12, y + k + 2}; FillRect(d, &r, (HBRUSH)GetStockObject(DC_BRUSH)); }
        EndPaint(h, &ps);
        return 0;
    }
    }
    return DefWindowProcW(h, m, w, l);
}
// Verdadeiro se o evento é nosso, e o Premiere não deve vê-lo.
bool barra(const MSG& m) {
    if (m.message < WM_MOUSEFIRST || m.message > WM_MOUSELAST || !g_lista.pai || m.hwnd != g_lista.pai) return false;
    if (g_segura && m.message == WM_LBUTTONUP) { g_segura = false; return true; }
    const POINT p = {GET_X_LPARAM(m.lParam), GET_Y_LPARAM(m.lParam)};
    if (m.message == WM_MOUSEMOVE && !(m.wParam & (MK_LBUTTON | MK_RBUTTON | MK_MBUTTON))) {
        if (const int i = linhaEm(p); i != g_sobre) { g_sobre = i; porIguais(); if (i >= 0 && g_ctl) SetTimer(g_ctl, kOlhar, 200, nullptr); }
        return false;
    }
    if (m.message != WM_LBUTTONDOWN && m.message != WM_LBUTTONDBLCLK) return false;
    if (GetKeyState(VK_MENU) >= 0 || p.x - g_lista.r.left > kCronometro) return false;
    const int i = linhaEm(p);
    if (i < 0 || preso(i)) return false;
    g_segura = true;
    abrirNa(i);
    return true;
}
bool mesmaLista(const lista::Lista& a, const lista::Lista& b) {
    return a.pai == b.pai && a.este == b.este && a.vt == b.vt && a.rolou == b.rolou && a.efeitos == b.efeitos && EqualRect(&a.r, &b.r) && a.ps.size() == b.ps.size() && std::equal(a.ps.begin(), a.ps.end(), b.ps.begin(), [](const Prop& x, const Prop& y) { return x.topo == y.topo && x.alt == y.alt && x.nome == y.nome && x.efeito == y.efeito; });
}
void lerSinais() {
    static FILETIME visto{};
    std::string s;
    if (!lerNovo(L"expressoes-sinais-", visto, s)) return;
    g_sinais.clear();
    g_clipe = {};
    for (size_t i = 0, f; (f = s.find('\n', i)) != std::string::npos; i = f + 1) {
        const std::string l = s.substr(i, f - i);
        if (l.rfind("clipe\t", 0) == 0 && std::count(l.begin(), l.end(), '\t') == 2) { char* q; g_clipe.ini = strtoll(l.c_str() + 6, &q, 10); g_clipe.fim = strtoll(q, nullptr, 10); continue; }
        const size_t a = l.find('\t'), b = l.find('\t', a + 1), c = l.find('\t', b + 1), d = l.find('\t', c + 1);
        if (b == std::string::npos || c == std::string::npos || d == std::string::npos) continue;
        Sinal k{l.substr(0, a), atoi(l.c_str() + a + 1), atoi(l.c_str() + b + 1), l[c + 1] == '1', {}};
        for (const char* p = l.c_str() + d + 1; *p;) { char* q; const long long t = strtoll(p, &q, 10); if (q == p) break; k.meus.push_back(t); p = *q == ',' ? q + 1 : q; }
        g_sinais.push_back(std::move(k));
    }
    if (g_clipe.fim > g_clipe.ini) {
        std::erase_if(g_guardados, [](auto& c) { return c.ini == g_clipe.ini && c.fim == g_clipe.fim; });
        if (!g_sinais.empty()) g_guardados.insert(g_guardados.begin(), {g_clipe.ini, g_clipe.fim, g_sinais});
        if (g_guardados.size() > 40) g_guardados.pop_back();
    }
    porIguais();
    if (g_lista.pai && !IsRectEmpty(&g_rArea)) InvalidateRect(g_lista.pai, &g_rArea, FALSE);
}
void olhar() {
    static FILETIME visto{};
    std::string s;
    if (lerNovo(L"expressoes-", visto, s)) respondeu(s);
    lerSinais();
    POINT p;
    if (g_sobre >= 0 && GetCursorPos(&p)) {
        HWND h = WindowFromPoint(p);
        if (h != g_lista.pai && std::find(g_iguais.begin(), g_iguais.end(), h) == g_iguais.end()) { g_sobre = -1; porIguais(); }
    }
    if (g_lista.pai && !(lista::legivel(g_lista.este, 8) && *(void**)g_lista.este == g_lista.vt && IsWindow(g_lista.pai))) { g_lista = {}; g_pintada = {}; porIguais(); }
    // O script não respondeu com outra coisa: o que foi emprestado deixa de valer.
    if (g_emprestado && g_lista.pai && GetTickCount64() - g_mudou >= 1500) { g_emprestado = false; InvalidateRect(g_lista.pai, &g_rArea, FALSE); }
    // Com o campo aberto a resposta vem logo; sem ele, basta ver de vez em quando se um sinal mudou.
    SetTimer(g_ctl, kOlhar, g_campo.h ? 60 : g_sobre >= 0 ? 200 : 700, nullptr);
}
LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case kListou: {
        auto* n = (lista::Lista*)l;
        if (!g_fim && IsWindow(n->pai)) {
            const bool igual = mesmaLista(*n, g_lista);
            g_lista = std::move(*n);
            if (!igual) {
                g_sobre = -1;
                if (HDC d = GetDC(g_lista.pai)) { const COLORREF c = GetPixel(d, g_lista.r.left + 1, g_lista.r.top + 1); ReleaseDC(g_lista.pai, d); if (c != CLR_INVALID) g_fundo = c; }
                porIguais();
            }
            // Cada desenho pode ser outro clipe ou um keyframe mudado: pergunta quando sossegar. Tocando, a lista não para de
            // se desenhar, e a pergunta fica para depois.
            SetTimer(h, kVer, 350, nullptr);
        } else g_pintada = {};
        delete n;
        return 0;
    }
    case WM_TIMER:
        if (g_fim) return 0;
        if (w == kVer) { KillTimer(h, kVer); if (!g_campo.h) pedir("ver"); }
        if (w == kOlhar) olhar();
        return 0;
    // A bancada pergunta onde está cada linha (testes/bancada/expressoes.mjs).
    case kDizer: {
        std::string s = std::to_string((long long)(uintptr_t)g_lista.pai) + "\t" + std::to_string(g_lista.r.left) + "\t" + std::to_string(g_lista.r.top) + "\t" + std::to_string(g_lista.r.right) + "\t" + std::to_string(g_lista.r.bottom) + "\t" + std::to_string(g_lista.rolou) + "\t" + std::to_string((long long)(uintptr_t)g_area) + "\t" + std::to_string(g_rArea.left) + "\t" + std::to_string(g_rArea.right) + "\n";
        for (auto& p : g_lista.ps) s += pedidoDe("linha", p, 0) + "\t" + std::to_string(p.topo) + "\t" + std::to_string(p.alt) + "\t" + (comSinal(p) ? "1" : "0") + "\n";
        if (FILE* f = _wfopen((dados() + L"\\expressoes-linhas.txt").c_str(), L"wb")) { fwrite(s.data(), 1, s.size(), f); fclose(f); }
        return 1;
    }
    case kAcabou:
        fecharCampo();
        if (g_lista.pai) InvalidateRect(g_lista.pai, nullptr, FALSE);
        g_guardados.clear();
        g_sobre = -1; g_sinais.clear(); g_lista = {};
        porIguais();
        g_ctl = nullptr;
        DestroyWindow(h);
        for (auto* n : {L"ThExpressoesCtl", L"ThExpressoesCampo", L"ThExpressoesIgual"}) UnregisterClassW(classe(n).c_str(), eu());
        return 1;
    }
    return DefWindowProcW(h, m, w, l);
}
void comecar() {
    if (g_ctl || g_fim) return;
    const std::pair<const wchar_t*, WNDPROC> cs[] = {{L"ThExpressoesCtl", procCtl}, {L"ThExpressoesCampo", procCampo}, {L"ThExpressoesIgual", procIgual}};
    for (auto& [n, f] : cs) {
        const std::wstring nome = classe(n);
        WNDCLASSW k{};
        k.style = f == procCampo ? CS_DROPSHADOW : 0;
        k.hInstance = eu(); k.lpfnWndProc = f; k.lpszClassName = nome.c_str(); k.hCursor = LoadCursorW(nullptr, IDC_ARROW);
        RegisterClassW(&k);
    }
    g_ctl = CreateWindowExW(0, classe(L"ThExpressoesCtl").c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, eu(), nullptr);
    if (g_ctl) SetTimer(g_ctl, kOlhar, 700, nullptr);
}

// ------------------------------------------------------------------ Premiere

using Desenha = size_t (*)(void*, void*, void*, void*);
Desenha Lista_Original;

size_t Lista_Hook(void* este, void* dc, void* c, void* d) {
    EmVoo voo;
    const size_t r = Lista_Original(este, dc, c, d);
    HWND h = t_pintando;
    RECT cli;
    if (h && !g_fim && GetClientRect(h, &cli)) {
        lista::Lista n;
        n.pai = h; n.este = este; n.vt = *(void**)este;
        if (!lista::lugarDe(este, cli, n.r) || !lista::ler(este, n)) return r;
        comecar();
        HWND ctl = g_ctl;
        // Tocando, é a mesma lista a cada quadro: ela já foi, e só se adia a pergunta ao script (procCtl).
        if (ctl && mesmaLista(n, g_pintada)) { SetTimer(ctl, kVer, 350, nullptr); return r; }
        g_pintada = n;
        auto* p = new lista::Lista(std::move(n));
        if (!ctl || !PostMessageW(ctl, kListou, 0, (LPARAM)p)) { g_pintada.este = nullptr; delete p; }
    }
    return r;
}
Desenha Area_Original;
size_t Area_Hook(void* este, void* dc, void* c, void* d) {
    EmVoo voo;
    RECT cli;
    // A área divide a janela com a lista, que se desenha antes.
    HWND h = g_pintada.pai;
    Pintura p{&g_pintada};
    if (h && !g_fim && GetClientRect(h, &cli) && lista::lugarDe(este, cli, g_rArea)) {
        g_area = este;
        p.w = (float)(g_rArea.right - g_rArea.left); p.h = (float)(g_rArea.bottom - g_rArea.top);
        if ((!g_sinais.empty() || !g_guardados.empty()) && g_rArea.left >= g_pintada.r.right && lista::escala(este, p.e))
            if ((p.sinais = sinaisDe(p.e.ini, p.e.ini + (long long)(p.w * p.e.porPx), p.e.porPx * 2 + 1, GetTickCount64())) && !p.sinais->empty()) t_pintura = &p;
    }
    const size_t r = Area_Original(este, dc, c, d);
    p.fecha();
    t_pintura = nullptr;
    return r;
}
decltype(&BeginPaint) BeginPaint_Original;
HDC WINAPI BeginPaint_Hook(HWND h, PAINTSTRUCT* p) { EmVoo voo; HDC d = BeginPaint_Original(h, p); t_pintando = h; return d; }
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo voo; return m && !g_fim && barra(*m) ? 0 : DispatchMessageW_Original(m); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo voo; return m && !g_fim && barra(*m) ? 0 : DispatchMessageA_Original(m); }

// O 2025 trocou o visual do Premiere.
int versaoMaior() {
    wchar_t exe[1024];
    const DWORD n = GetModuleFileNameW(nullptr, exe, 1024), t = n && n < 1024 ? GetFileVersionInfoSizeW(exe, nullptr) : 0;
    std::vector<char> b(t);
    VS_FIXEDFILEINFO* v = nullptr;
    UINT u = 0;
    return t && GetFileVersionInfoW(exe, 0, t, b.data()) && VerQueryValueW(b.data(), L"\\", (void**)&v, &u) && v ? HIWORD(v->dwFileVersionMS) : 99;
}

}  // namespace

BOOL Wh_ModInit() {
    lista::g_fileiraDeMascaras = versaoMaior() < 25;
    HMODULE motor = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)g_thApi->ganchar, &motor);
    auto achar = (lista::Achar)(void*)GetProcAddress(motor, "thVirtual");
    void* f = achar && lista::lerForma(achar) ? achar("EffectControlsListView@HandlerEffectControls@@", 8, lista::g_forma.desenha) : nullptr;
    if (!f) { Wh_Log(L"não achei a lista do Effect Controls"); return FALSE; }
    void* ar = achar("EffectControlsKeyframeView@HandlerEffectControls@@", 8, lista::g_forma.desenha);
    // Sem nenhum dos dois como esperado, os keyframes ficam todos com o desenho do Premiere, e o resto funciona igual.
    void** vt = ar ? tabelaD2D() : nullptr;
    const bool direto = vt && Wh_SetFunctionHook(vt[kRetangulo], (void*)Retangulo_Hook, (void**)&Retangulo_Original) && Wh_SetFunctionHook(vt[kBitmap], (void*)Bitmap_Hook, (void**)&Bitmap_Original);
    if (ar && (gdip::ganchos() || direto)) Wh_SetFunctionHook(ar, (void*)Area_Hook, (void**)&Area_Original);
    return Wh_SetFunctionHook(f, (void*)Lista_Hook, (void**)&Lista_Original) && WindhawkUtils::SetFunctionHook(BeginPaint, BeginPaint_Hook, &BeginPaint_Original) &&
           WindhawkUtils::SetFunctionHook(DispatchMessageW, DispatchMessageW_Hook, &DispatchMessageW_Original) && WindhawkUtils::SetFunctionHook(DispatchMessageA, DispatchMessageA_Hook, &DispatchMessageA_Original);
}
// Já aberto quando o mod liga: pede um desenho para saber onde fica.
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
    Sleep(50);
}
