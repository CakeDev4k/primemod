// Aninhar como o Pré-compor do After: a nossa janela no lugar de "Nested Sequence Name".
//
// A do Premiere abre e fica escondida embaixo. "Mover tudo" confirma nela, e quem aninha é
// o Premiere. "Deixar os atributos" cancela nela, e quem faz é o script (jsx/aninhar.jsx).
// Se a do Premiere não obedecer, ela reaparece e a pessoa segue por lá.
#include <windows.h>
#include <cmath>
#include <windowsx.h>
#include <d2d1.h>
#include <dwmapi.h>
#include <dwrite.h>
#include <stdlib.h>
#include <algorithm>
#include <map>
#include <string>

#ifndef TH_ESTADO
#define TH_ESTADO L"Software\\ThresholdMods\\premiere-aninhar"
#endif

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

std::map<std::wstring, bool> g_remover;  // títulos de Remove Attributes
std::map<std::wstring, std::wstring> g_titulos;  // título da janela -> começo do nome dos nests, por idioma
HHOOK g_ativa = nullptr, g_mensagens = nullptr;
HANDLE g_parar = nullptr, g_thread = nullptr;
HWND g_principal = nullptr, g_aba = nullptr, g_timeline = nullptr;  // g_aba: o último painel em foco

enum Parte { kNada, kDeixar, kMover, kAbrir, kOk, kCancelar };
struct {
    HWND h = nullptr, campo = nullptr, dela = nullptr, foco = nullptr;
    bool deixar = false, abrir = false, mexeu = false, mostrou = false, varios = false;
    int sobre = kNada, saida = kNada, voltas = 0;
    POINT lugar{};
    std::wstring prefixo, sugerido, clipe, impede, nome;
} g;
constexpr COLORREF kCinza = RGB(29, 29, 29);
COLORREF g_fundo = kCinza, g_destaque = RGB(20, 115, 230), g_letra = RGB(255, 255, 255), g_dentro = RGB(19, 19, 19);
HBRUSH g_brCampo = nullptr;
HFONT g_fonte = nullptr;
ID2D1Factory* g_d2d = nullptr;
IDWriteFactory* g_dw = nullptr;
ID2D1DCRenderTarget* g_rt = nullptr;
IDWriteTextFormat *g_txt = nullptr, *g_forte = nullptr;
constexpr int kW = 468, kH = 330;
constexpr D2D1_RECT_F kCampo = {148, 20, 444, 46};

template <class T> void solta(T*& p) { if (p) { p->Release(); p = nullptr; } }

// ------------------------------------------------------------------ textos

const wchar_t* tr(const wchar_t* pt, const wchar_t* en) { static const bool e = PRIMARYLANGID(GetUserDefaultUILanguage()) == LANG_PORTUGUESE; return e ? pt : en; }

std::wstring largo(const std::string& s) { std::wstring r(MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0), 0); MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), r.data(), (int)r.size()); return r; }
std::string estreito(const std::wstring& s) { std::string r(WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0, nullptr, nullptr), 0); WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), r.data(), (int)r.size(), nullptr, nullptr); return r; }
bool ler(const std::wstring& arquivo, std::string& b) {
    HANDLE f = CreateFileW(arquivo.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    DWORD t = GetFileSize(f, nullptr), n = 0;
    b.assign(t < 64u << 20 ? t : 0, 0);
    ReadFile(f, b.data(), (DWORD)b.size(), &n, nullptr);
    CloseHandle(f);
    b.resize(n);
    return true;
}
std::wstring reg(const std::wstring& chave, const wchar_t* nome) {
    wchar_t b[1024];
    DWORD n = sizeof b;
    return RegGetValueW(HKEY_CURRENT_USER, chave.c_str(), nome, RRF_RT_REG_SZ, nullptr, b, &n) == ERROR_SUCCESS ? b : L"";
}
void guardar(const wchar_t* nome, const wchar_t* v) { RegSetKeyValueW(HKEY_CURRENT_USER, TH_ESTADO, nome, REG_SZ, v, (DWORD)(wcslen(v) + 1) * 2); }

void lerIdioma(const std::wstring& arquivo) {
    std::string b;
    if (!ler(arquivo, b)) return;
    auto valor = [&](const char* k) { size_t i = b.find(k); if (i == std::string::npos) return std::string(); i += strlen(k); size_t f = b.find('"', i); return f == std::string::npos || f - i > 200 ? std::string() : b.substr(i, f - i); };
    std::string t = valor("/NestedSequenceNameDialog/kResDLGNestedSequenceNameDialogTitle="), p = valor("/MZ/NestedSequenceNamePrefix=");
    if (size_t i = p.find("@0"); i != std::string::npos) p.resize(i);
    if (std::string r = valor("/RemoveAttributesDialog/kResRemoveAttributesDialogTitle="); !r.empty()) g_remover[largo(r)] = true;
    if (!t.empty()) g_titulos[largo(t)] = largo(p.empty() ? "Nested Sequence " : p);
}
void lerIdiomas() {
    wchar_t exe[1024];
    DWORD n = GetModuleFileNameW(nullptr, exe, 1024);
    if (!n || n >= 1024) return;
    std::wstring d(exe, n);
    d = d.substr(0, d.rfind(L'\\') + 1) + L"Dictionaries\\";
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        std::wstring i = a.cFileName;
        if ((a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && i[0] != L'.') lerIdioma(d + i + L"\\zdictionary_PPRO_" + i + L".dat");
    } while (FindNextFileW(h, &a));
    FindClose(h);
}

// ------------------------------------------------------------------ recados com o agente

std::wstring pasta() {
    wchar_t p[1024];
    DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    if (!n || n > 900) return L"";
    std::wstring d = std::wstring(p) + L"\\ThresholdMods";
    CreateDirectoryW(d.c_str(), nullptr);
    CreateDirectoryW((d + L"\\pedidos").c_str(), nullptr);
    return d;
}
std::wstring resposta() { return pasta() + L"\\aninhar-" + std::to_wstring(GetCurrentProcessId()) + L".txt"; }
void entregar(const std::wstring& o, const std::string& t) {
    std::wstring d = pasta(), id = o + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64());
    if (d.empty()) return;
    // Escrito fora e movido pronto: o agente nunca lê metade.
    HANDLE f = CreateFileW((d + L"\\" + id).c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    DWORD n;
    WriteFile(f, t.data(), (DWORD)t.size(), &n, nullptr);
    CloseHandle(f);
    MoveFileW((d + L"\\" + id).c_str(), (d + L"\\pedidos\\" + id).c_str());
}

void pedir(const wchar_t* o, const std::wstring& nome) { entregar(L"aninhar-" + std::wstring(o), std::string(g.abrir ? "1" : "0") + "\t" + estreito(g.prefixo) + "\t" + estreito(nome)); }

// Comandos de menu que o script não tem: Make Subsequence, e Replace With Clip > From Source Monitor.
// Os dois só valem com a timeline em foco, e carregar o monitor de origem tira o foco dela.
constexpr UINT kCopiar = 11586, kTrocar = 32606;
bool temComando(HMENU m, UINT id) { return m && GetMenuState(m, id, MF_BYCOMMAND) != (UINT)-1; }
bool ePainel(HWND h) { wchar_t c[60]; return h && GetClassNameW(h, c, 60) && !wcsncmp(c, L"DroverLord", 10); }
// Só para quando o mod acabou de ligar e ainda não viu o foco mudar.
HWND abaEmFoco(DWORD thread) {
    for (int i = 0; i < 40; i++, Sleep(25)) {
        GUITHREADINFO t = {};
        t.cbSize = sizeof t;
        if (IsWindowEnabled(g_principal) && GetGUIThreadInfo(thread, &t) && ePainel(t.hwndFocus)) return t.hwndFocus;
    }
    return nullptr;
}
void focar(HWND aba, DWORD thread) {
    if (!IsWindow(aba)) return;
    AttachThreadInput(GetCurrentThreadId(), thread, TRUE);
    SetFocus(aba);
    // O Premiere só troca o painel ativo quando fica à toa: o comando logo em seguida iria para o de antes.
    Sleep(250);
    AttachThreadInput(GetCurrentThreadId(), thread, FALSE);
}
DWORD WINAPI atenderPedidos(void*) {
    const std::wstring base = pasta() + L"\\aninhar-" + std::to_wstring(GetCurrentProcessId()) + L"-";
    const DWORD thread = GetWindowThreadProcessId(g_principal, nullptr);
    const HWND aba = IsWindow(g_timeline) ? g_timeline : abaEmFoco(thread);
    const ULONGLONG fim = GetTickCount64() + 20000;
    while (GetTickCount64() < fim && WaitForSingleObject(g_parar, 15) != WAIT_OBJECT_0)
        for (auto [nome, id] : {std::pair(L"copiar", kCopiar), {L"trocar", kTrocar}, {L"foco", 0u}})
            if (DeleteFileW((base + nome + L".fazer").c_str())) {
                focar(aba, thread);
                if (!id) return 0;
                if (temComando(GetMenu(g_principal), id)) PostMessageW(g_principal, WM_COMMAND, id, 0);
            }
    return 0;
}

// ------------------------------------------------------------------ cores e desenho

double brilho(COLORREF c) { return (GetRValue(c) * .2126 + GetGValue(c) * .7152 + GetBValue(c) * .0722) / 255; }
COLORREF mistura(COLORREF a, COLORREF b, double q) { auto m = [q](int x, int y) { return (int)(x + (y - x) * q + .5); }; return RGB(m(GetRValue(a), GetRValue(b)), m(GetGValue(a), GetGValue(b)), m(GetBValue(a), GetBValue(b))); }
COLORREF tinta(double q) { return mistura(g_fundo, g_letra, q); }
D2D1_COLOR_F cor(COLORREF c) { return D2D1::ColorF(GetRValue(c) / 255.f, GetGValue(c) / 255.f, GetBValue(c) / 255.f); }

#ifndef TH_RAIZ
#define TH_RAIZ L"Software\\ThresholdMods\\"
#endif
// As cores do nosso Tema, quando ligado; senão, o fundo da janela do Premiere e o azul dele.
void lerCores(HWND dela) {
    const std::wstring r = TH_RAIZ, op = r + L"Config\\premiere-pro-theme\\Opcoes";
    const bool tema = reg(r + L"Config\\premiere-pro-theme", L"Ligado") == L"1";
    std::wstring p = reg(op, L"palette");
    std::string t;
    size_t i = std::string::npos;
    if (tema && p != L"custom" && ler(reg(r + L"Motor", L"Pasta") + L"\\mods\\paletas.js", t)) i = t.find("\"id\":\"" + (p.empty() ? "onyx" : estreito(p)) + "\"");
    auto pega = [&](const char* nome, COLORREF& c) {
        std::wstring v;
        if (p == L"custom") v = reg(op, (L"customTheme." + largo(nome)).c_str());
        else if (i != std::string::npos) { std::string k = std::string("\"") + nome + "\":\""; size_t j = t.find(k, i); if (j != std::string::npos && j < t.find('}', i)) v = largo(t.substr(j + k.size(), 7)); }
        unsigned x;
        if (!tema || swscanf(v.c_str(), L"#%6x", &x) != 1) return false;
        c = RGB(x >> 16 & 255, x >> 8 & 255, x & 255);
        return true;
    };
    g_fundo = kCinza;
    g_destaque = RGB(20, 115, 230);
    COLORREF c;
    if (pega("panel", c)) {
        std::wstring f = reg(op, L"strength");
        double q = f.empty() ? 1 : std::clamp(_wtoi(f.c_str()) / 100., 0., 1.);
        g_fundo = mistura(kCinza, c, q);
        g_dentro = pega("base", c) ? mistura(RGB(19, 19, 19), c, q) : mistura(g_fundo, 0, .35);
        g_letra = brilho(g_fundo) < .5 ? RGB(255, 255, 255) : RGB(0, 0, 0);
        // Texto que some no fundo não serve, mesmo que a paleta peça.
        if (pega("text", c) && std::abs(brilho(c) - brilho(g_fundo)) > .4) g_letra = c;
        if (reg(op, L"highlight") != L"false") pega("highlight", g_destaque);
        return;
    }
    // Ela está fora da tela: a cor vem do que ela mesma desenha, e não do que está à vista.
    RECT a;
    if (dela && GetClientRect(dela, &a) && a.right > 12 && a.bottom > 12) {
        HDC d = GetDC(nullptr), m = CreateCompatibleDC(d);
        HBITMAP b = CreateCompatibleBitmap(d, a.right, a.bottom);
        HGDIOBJ v = SelectObject(m, b);
        // 2 pede o quadro da composição, que pode ainda não existir; sem ele, ela pinta na hora.
        for (UINT como : {2u, 0u}) if (PrintWindow(dela, m, PW_CLIENTONLY | como)) if (COLORREF k = GetPixel(m, 6, a.bottom - 6); k != CLR_INVALID && k) { g_fundo = k; break; }
        SelectObject(m, v);
        DeleteObject(b); DeleteDC(m); ReleaseDC(nullptr, d);
    }
    g_letra = brilho(g_fundo) < .5 ? RGB(255, 255, 255) : RGB(0, 0, 0);
    g_dentro = mistura(g_fundo, 0, .35);
}

int esc(double v) { return (int)(v * GetDpiForWindow(g.h) / 96 + .5); }
bool podeDeixar() { return g.impede.empty(); }
D2D1_RECT_F onde(int p) {
    switch (p) {
    case kDeixar: return {20, 62, 448, 134};
    case kMover: return {20, 142, 448, 214};
    case kAbrir: return {20, 226, 300, 250};
    case kOk: return {254, 280, 332, 308};
    case kCancelar: return {342, 280, 444, 308};
    }
    return {};
}
int parteEm(LPARAM l) {
    float x = GET_X_LPARAM(l) * 96.f / GetDpiForWindow(g.h), y = GET_Y_LPARAM(l) * 96.f / GetDpiForWindow(g.h);
    for (int p : {kDeixar, kMover, kAbrir, kOk, kCancelar}) { auto r = onde(p); if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) return p == kDeixar && !podeDeixar() ? kNada : p; }
    return kNada;
}
bool recursos(HWND h) {
    if (!g_d2d && FAILED(D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, __uuidof(ID2D1Factory), nullptr, (void**)&g_d2d))) return false;
    if (!g_dw && FAILED(DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED, __uuidof(IDWriteFactory), (IUnknown**)&g_dw))) return false;
    if (!g_txt && FAILED(g_dw->CreateTextFormat(L"Segoe UI", nullptr, DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL, 12, L"", &g_txt))) return false;
    if (!g_forte && FAILED(g_dw->CreateTextFormat(L"Segoe UI", nullptr, DWRITE_FONT_WEIGHT_SEMI_BOLD, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL, 12, L"", &g_forte))) return false;
    g_forte->SetTextAlignment(DWRITE_TEXT_ALIGNMENT_CENTER);
    g_forte->SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER);
    if (g_rt) return true;
    // Numa imagem, e não direto na janela: a placa de vídeo passaria por cima do campo do nome.
    float d = (float)GetDpiForWindow(h);
    auto como = D2D1::RenderTargetProperties(D2D1_RENDER_TARGET_TYPE_DEFAULT, D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_IGNORE), d, d);
    if (FAILED(g_d2d->CreateDCRenderTarget(&como, &g_rt))) return false;
    g_rt->SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
    return true;
}
std::wstring curto(const std::wstring& s, size_t n) { return s.size() <= n ? s : s.substr(0, n - 1) + L"…"; }
void pintar(HDC dc, const RECT& area) {
    if (!recursos(g.h) || FAILED(g_rt->BindDC(dc, &area))) return;
    ID2D1SolidColorBrush* b = nullptr;
    if (FAILED(g_rt->CreateSolidColorBrush(cor(0), &b))) return;
    auto k = [&](COLORREF c) { b->SetColor(cor(c)); return b; };
    auto texto = [&](const std::wstring& s, D2D1_RECT_F r, COLORREF c, IDWriteTextFormat* f) { g_rt->DrawText(s.c_str(), (UINT32)s.size(), f, r, k(c), D2D1_DRAW_TEXT_OPTIONS_CLIP); };
    g_rt->BeginDraw();
    g_rt->Clear(cor(g_fundo));
    texto(tr(L"Nome da sequência:", L"Sequence name:"), {24, 25, 146, 46}, tinta(.78), g_txt);
    D2D1_ROUNDED_RECT cx = {{kCampo.left + .5f, kCampo.top + .5f, kCampo.right - .5f, kCampo.bottom - .5f}, 4, 4};
    g_rt->FillRoundedRectangle(cx, k(g_dentro));
    g_rt->DrawRoundedRectangle(cx, k(GetFocus() == g.campo ? g_destaque : tinta(.3)), 1.5f);

    auto opcao = [&](int p, bool sim, const std::wstring& t, const std::wstring& diz) {
        auto r = onde(p);
        bool ha = p != kDeixar || podeDeixar(), sobre = g.sobre == p && ha;
        D2D1_ELLIPSE o = {{r.left + 13, r.top + 13}, 6, 6};
        g_rt->DrawEllipse(o, k(sim ? g_destaque : tinta(!ha ? .22 : sobre ? .9 : .6)), sim ? 1.8f : 1.4f);
        if (sim) { o.radiusX = o.radiusY = 3; g_rt->FillEllipse(o, k(g_destaque)); }
        texto(t, {r.left + 30, r.top + 5, r.right, r.top + 22}, tinta(!ha ? .32 : sim || sobre ? .95 : .8), g_txt);
        texto(diz, {r.left + 30, r.top + 24, r.right - 4, r.bottom}, tinta(ha ? .55 : .38), g_txt);
    };
    std::wstring nome = g.clipe.empty() ? tr(L"o clipe", L"the clip") : L"\"" + curto(g.clipe, 34) + L"\"";
    opcao(kDeixar, g.deixar, tr(L"Deixar todos os atributos no clipe", L"Leave all attributes on the clip"),
          !podeDeixar() ? g.impede : tr(L"A sequência nova fica do tamanho da mídia e leva só ", L"The new sequence gets the media size and holds only ") + nome + tr(L". Movimento, efeitos e keyframes continuam no clipe.", L". Motion, effects and keyframes stay on the clip."));
    opcao(kMover, !g.deixar, tr(L"Mover todos os atributos para a nova sequência", L"Move all attributes into the new sequence"),
          tr(L"A sequência nova fica do tamanho da atual. Os clipes selecionados vão juntos para dentro, com tudo o que têm.", L"The new sequence gets the current size. The selected clips go inside together, with everything they have."));

    g_rt->DrawLine({24, 220.5f}, {444, 220.5f}, k(tinta(.1)));
    auto a = onde(kAbrir);
    D2D1_ROUNDED_RECT q = {{a.left + 7.5f, a.top + 6.5f, a.left + 19.5f, a.top + 18.5f}, 2, 2};
    if (g.abrir) {
        g_rt->FillRoundedRectangle(q, k(g_destaque));
        COLORREF v = brilho(g_destaque) > .6 ? RGB(0, 0, 0) : RGB(255, 255, 255);
        g_rt->DrawLine({a.left + 10.2f, a.top + 12.6f}, {a.left + 12.6f, a.top + 15}, k(v), 1.6f);
        g_rt->DrawLine({a.left + 12.6f, a.top + 15}, {a.left + 17, a.top + 9.8f}, k(v), 1.6f);
    } else g_rt->DrawRoundedRectangle(q, k(tinta(g.sobre == kAbrir ? .9 : .6)), 1.4f);
    texto(tr(L"Abrir a nova sequência", L"Open the new sequence"), {a.left + 30, a.top + 4, a.right, a.bottom}, tinta(g.abrir || g.sobre == kAbrir ? .95 : .8), g_txt);

    auto o = onde(kOk), c = onde(kCancelar);
    COLORREF bt = g.sobre == kOk ? mistura(g_destaque, RGB(255, 255, 255), .14) : g_destaque;
    g_rt->FillRoundedRectangle({o, 14, 14}, k(bt));
    texto(L"OK", o, brilho(bt) > .6 ? RGB(0, 0, 0) : RGB(255, 255, 255), g_forte);
    D2D1_RECT_F cb = {c.left + 1, c.top + 1, c.right - 1, c.bottom - 1};
    if (g.sobre == kCancelar) g_rt->FillRoundedRectangle({cb, 13, 13}, k(tinta(.1)));
    g_rt->DrawRoundedRectangle({cb, 13, 13}, k(tinta(.4)), 1.6f);
    texto(tr(L"Cancelar", L"Cancel"), c, tinta(.85), g_forte);
    solta(b);
    if (g_rt->EndDraw() == D2DERR_RECREATE_TARGET) { solta(g_rt); InvalidateRect(g.h, nullptr, FALSE); }
}
void repintar() { if (g.h) InvalidateRect(g.h, nullptr, FALSE); }

// ------------------------------------------------------------------ a janela

// Fora da tela, e não escondida: o que some com a dona some também com a nossa janela, e o
// Premiere ficaria preso esperando uma resposta que ninguém pode dar.
void esconder() {
    RECT r;
    GetWindowRect(g.dela, &r);
    int x = GetSystemMetrics(SM_XVIRTUALSCREEN) - (r.right - r.left) - 200;
    if (r.left == x) return;
    g.lugar = {r.left, r.top};
    SetWindowPos(g.dela, nullptr, x, r.top, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
}
void devolver() { if (IsWindow(g.dela)) SetWindowPos(g.dela, nullptr, g.lugar.x, g.lugar.y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE); }
bool aparece(HWND h) { DWORD c = 0; DwmGetWindowAttribute(h, DWMWA_CLOAKED, &c, sizeof c); return IsWindowVisible(h) && !c; }
void marcar(int p) {
    if (p == kDeixar || p == kMover) { if (p == kDeixar && !podeDeixar()) return; g.deixar = p == kDeixar; }
    else if (p == kAbrir) g.abrir = !g.abrir;
    guardar(L"Escolha", g.deixar ? L"deixar" : L"mover");
    guardar(L"Abrir", g.abrir ? L"1" : L"0");
    repintar();
}
// OK ou Cancelar: a janela do Premiere precisa fechar primeiro, e só então o agente é avisado.
void sair(int p) {
    if (g.saida || !IsWindow(g.dela)) return;
    g.saida = p == kCancelar ? kNada + 100 : g.deixar && podeDeixar() ? kDeixar : kMover;
    g.voltas = 0;
    wchar_t t[256] = L"";
    GetWindowTextW(g.campo, t, 256);
    g.nome = t;
    size_t i = g.nome.find_first_not_of(L" \t"), f = g.nome.find_last_not_of(L" \t");
    g.nome = i == std::wstring::npos ? L"" : g.nome.substr(i, f - i + 1);
    HWND foco = g.foco && IsWindow(g.foco) ? g.foco : g.dela;
    ShowWindow(g.h, SW_HIDE);
    SetActiveWindow(g.dela);
    SetFocus(foco);
    // Com vários clipes, "Deixar" também parte do nest do Premiere.
    if (g.saida == kMover || (g.saida == kDeixar && g.varios)) { PostMessageW(foco, WM_KEYDOWN, VK_RETURN, 0x001C0001); PostMessageW(foco, WM_KEYUP, VK_RETURN, (LPARAM)0xC01C0001); }
    else PostMessageW(g.dela, WM_CLOSE, 0, 0);
}
// A resposta do agente: nome sugerido, clipe selecionado e o que impede "Deixar".
void escutar() {
    std::string b;
    std::wstring f = resposta();
    if (!ler(f, b)) return;
    DeleteFileW(f.c_str());
    std::wstring t = largo(b), c[4];
    size_t de = 0;
    for (int i = 0; i < 4; i++) { size_t ate = t.find(L'\t', de); c[i] = t.substr(de, ate == std::wstring::npos ? ate : ate - de); if (ate == std::wstring::npos) break; de = ate + 1; }
    g.sugerido = c[0]; g.clipe = c[1]; g.impede = c[2]; g.varios = c[3] == L"1";
    if (!podeDeixar()) g.deixar = false;
    if (!GetWindowTextLengthW(g.campo) && !g.sugerido.empty()) { SetWindowTextW(g.campo, g.sugerido.c_str()); SendMessageW(g.campo, EM_SETSEL, 0, -1); }
    repintar();
}
void mostrar() {
    g.mostrou = true;
    esconder();  // de novo: o Premiere pode ter posto a janela no lugar depois
    GUITHREADINFO i = {};
    i.cbSize = sizeof i;
    if (GetGUIThreadInfo(GetCurrentThreadId(), &i) && i.hwndFocus && (i.hwndFocus == g.dela || IsChild(g.dela, i.hwndFocus))) g.foco = i.hwndFocus;
    RECT r, w = {0, 0, esc(kW), esc(kH)};
    lerCores(g.dela);
    if (g_brCampo) DeleteObject(g_brCampo);
    g_brCampo = CreateSolidBrush(g_dentro);
    AdjustWindowRectExForDpi(&w, (DWORD)GetWindowLongPtrW(g.h, GWL_STYLE), FALSE, (DWORD)GetWindowLongPtrW(g.h, GWL_EXSTYLE), GetDpiForWindow(g.h));
    // No meio da janela principal; sem ela, onde a do Premiere estava.
    HWND pai = GetWindow(g.dela, GW_OWNER);
    if (!pai || !IsWindowVisible(pai) || IsIconic(pai) || !GetWindowRect(pai, &r)) { GetWindowRect(g.dela, &r); OffsetRect(&r, g.lugar.x - r.left, g.lugar.y - r.top); }
    int l = w.right - w.left, a = w.bottom - w.top, x = (r.left + r.right - l) / 2, y = (r.top + r.bottom - a) / 2;
    MONITORINFO m = {sizeof m, {}, {}, 0};
    if (GetMonitorInfoW(MonitorFromRect(&r, MONITOR_DEFAULTTONEAREST), &m)) { x = std::clamp<int>(x, m.rcWork.left, std::max<int>(m.rcWork.left, m.rcWork.right - l)); y = std::clamp<int>(y, m.rcWork.top, std::max<int>(m.rcWork.top, m.rcWork.bottom - a)); }
    SetWindowPos(g.h, HWND_TOP, x, y, l, a, SWP_SHOWWINDOW);
    int alto = esc(17);
    MoveWindow(g.campo, esc(kCampo.left + 8), esc((kCampo.top + kCampo.bottom) / 2) - alto / 2, esc(kCampo.right - kCampo.left - 16), alto, TRUE);
    // A cor do campo só existe agora: o que ele pintou antes sai.
    RedrawWindow(g.campo, nullptr, nullptr, RDW_INVALIDATE | RDW_ERASE | RDW_UPDATENOW);
    SetActiveWindow(g.h);
    SetFocus(g.campo);
}

LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_PAINT: {
        PAINTSTRUCT p;
        HDC d = BeginPaint(h, &p), t = CreateCompatibleDC(d);
        RECT c;
        GetClientRect(h, &c);
        HBITMAP b = CreateCompatibleBitmap(d, c.right, c.bottom);
        HGDIOBJ v = SelectObject(t, b);
        pintar(t, c);
        BitBlt(d, 0, 0, c.right, c.bottom, t, 0, 0, SRCCOPY);
        SelectObject(t, v);
        DeleteObject(b); DeleteDC(t);
        EndPaint(h, &p);
        return 0;
    }
    case WM_ERASEBKGND: return 1;
    case WM_CTLCOLOREDIT: SetTextColor((HDC)w, tinta(.92)); SetBkColor((HDC)w, g_dentro); return (LRESULT)g_brCampo;
    case WM_COMMAND: if (HIWORD(w) == EN_SETFOCUS || HIWORD(w) == EN_KILLFOCUS) repintar(); return 0;
    case WM_ACTIVATE: if (LOWORD(w) && g.mostrou && !g.saida) SetFocus(g.campo); return 0;
    case WM_LBUTTONDOWN: case WM_LBUTTONDBLCLK: if (int p = parteEm(l)) { if (p == kOk || p == kCancelar) sair(p); else marcar(p); } return 0;
    case WM_MOUSEMOVE: {
        if (int p = parteEm(l); p != g.sobre) { g.sobre = p; repintar(); }
        TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0};
        TrackMouseEvent(&t);
        return 0;
    }
    case WM_MOUSELEAVE: g.sobre = kNada; repintar(); return 0;
    case WM_CLOSE: sair(kCancelar); return 0;
    case WM_TIMER:
        if (!IsWindow(g.dela) || !IsWindowVisible(g.dela)) { DestroyWindow(h); return 0; }
        if (!g.mostrou) { mostrar(); return 0; }
        // Rede de segurança: se a nossa não está à vista, a do Premiere volta.
        if (!g.saida && !aparece(h) && ++g.voltas == 10) { g.saida = kNada + 100; devolver(); DestroyWindow(h); return 0; }
        if (!g.saida) escutar();
        // Não fechou: devolve a janela do Premiere, e a pessoa termina por ela.
        else if (++g.voltas == 50) { devolver(); SetActiveWindow(g.dela); }
        return 0;
    case WM_DESTROY:  // também quando a do Premiere, que é a dona, é destruída
        if (g.saida == kDeixar || g.saida == kMover) pedir(g.saida == kDeixar ? L"deixar" : L"mover", g.nome);  // Sempre o nome à vista: a conta do Premiere pode dar outro número.
        else pedir(L"nada", L"");
        if (g.saida == kDeixar && !g.varios) if (HANDLE t = CreateThread(nullptr, 0, atenderPedidos, nullptr, 0, nullptr)) CloseHandle(t);
        if (g.saida != kDeixar && g.saida != kMover) devolver();
        g = {};
        solta(g_rt); solta(g_txt); solta(g_forte); solta(g_dw); solta(g_d2d);
        if (g_fonte) DeleteObject(g_fonte);
        if (g_brCampo) DeleteObject(g_brCampo);
        g_fonte = nullptr; g_brCampo = nullptr;
        return 0;
    }
    return DefWindowProcW(h, m, w, l);
}

HINSTANCE eu() {
    HMODULE m = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)&eu, &m);
    return m;
}
// Cada vez que o mod liga, a DLL é outra: a classe precisa ser desta.
std::wstring classe() { wchar_t b[60]; swprintf(b, 60, L"ThAninhar-%p", (void*)eu()); return b; }

void abrir(HWND dela, const std::wstring& prefixo) {
    WNDCLASSW c{};
    std::wstring n = classe();
    c.lpfnWndProc = proc; c.hInstance = eu(); c.lpszClassName = n.c_str(); c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    RegisterClassW(&c);
    g = {};
    g.h = CreateWindowExW(WS_EX_DLGMODALFRAME, n.c_str(), tr(L"Aninhar", L"Nest"), WS_POPUP | WS_CAPTION | WS_SYSMENU | WS_CLIPCHILDREN, 0, 0, 10, 10, dela, nullptr, eu(), nullptr);
    if (!g.h) return;
    g.dela = dela; g.prefixo = prefixo;
    g.deixar = reg(TH_ESTADO, L"Escolha") == L"deixar"; g.abrir = reg(TH_ESTADO, L"Abrir") == L"1";
    g.campo = CreateWindowExW(0, L"EDIT", L"", WS_CHILD | WS_VISIBLE | ES_AUTOHSCROLL, 0, 0, 10, 10, g.h, nullptr, eu(), nullptr);
    g_fonte = CreateFontW(-esc(12), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
    SendMessageW(g.campo, WM_SETFONT, (WPARAM)g_fonte, 0);
    SendMessageW(g.campo, EM_LIMITTEXT, 200, 0);
    DeleteFileW(resposta().c_str());
    esconder();
    SetTimer(g.h, 1, 30, nullptr);
    pedir(L"abriu", L"");
}

// ------------------------------------------------------------------ Remove Attributes

// Um botão no canto livre da janela do Premiere, à esquerda do OK. O resto dela fica como é.
struct { HWND h = nullptr, dela = nullptr; int n = -1, voltas = 0; bool sobre = false; } g_rem;
constexpr int kRW = 206, kRH = 28;
std::wstring respostaRemover() { return pasta() + L"\\atributos-" + std::to_wstring(GetCurrentProcessId()) + L".txt"; }
void pintarRemover(HDC dc, const RECT& area) {
    if (!recursos(g_rem.h) || FAILED(g_rt->BindDC(dc, &area))) return;
    ID2D1SolidColorBrush* b = nullptr;
    if (FAILED(g_rt->CreateSolidColorBrush(cor(0), &b))) return;
    auto k = [&](COLORREF c) { b->SetColor(cor(c)); return b; };
    const bool da = g_rem.n > 0;
    D2D1_ROUNDED_RECT q = {{1, 1, kRW - 1.f, kRH - 1.f}, 13, 13};
    std::wstring t = g_rem.n < 0 ? tr(L"Procurando o Parent…", L"Looking for Parent…") : !g_rem.n ? tr(L"Sem Parent na seleção", L"No Parent in selection") : std::wstring(tr(L"Tirar só o Parent", L"Remove Parent only")) + L" (" + std::to_wstring(g_rem.n) + L")";
    g_rt->BeginDraw();
    g_rt->Clear(cor(g_fundo));
    if (da && g_rem.sobre) g_rt->FillRoundedRectangle(q, k(tinta(.1)));
    g_rt->DrawRoundedRectangle(q, k(da ? g_destaque : tinta(.2)), 1.6f);
    g_rt->DrawText(t.c_str(), (UINT32)t.size(), g_forte, D2D1_RECT_F{6, 0, kRW - 6.f, (float)kRH}, k(tinta(da ? .95 : .4)), D2D1_DRAW_TEXT_OPTIONS_CLIP);
    solta(b);
    if (g_rt->EndDraw() == D2DERR_RECREATE_TARGET) { solta(g_rt); InvalidateRect(g_rem.h, nullptr, FALSE); }
}
LRESULT CALLBACK procRemover(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_PAINT: {
        PAINTSTRUCT p;
        RECT c;
        GetClientRect(h, &c);
        HDC d = BeginPaint(h, &p), t = CreateCompatibleDC(d);
        HBITMAP b = CreateCompatibleBitmap(d, c.right, c.bottom);
        HGDIOBJ v = SelectObject(t, b);
        pintarRemover(t, c);
        BitBlt(d, 0, 0, c.right, c.bottom, t, 0, 0, SRCCOPY);
        SelectObject(t, v);
        DeleteObject(b); DeleteDC(t);
        EndPaint(h, &p);
        return 0;
    }
    case WM_ERASEBKGND: return 1;
    case WM_SETCURSOR: SetCursor(LoadCursorW(nullptr, IDC_ARROW)); return TRUE;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_MOUSEMOVE: {
        if (!g_rem.sobre) { g_rem.sobre = true; InvalidateRect(h, nullptr, FALSE); }
        TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0};
        TrackMouseEvent(&t);
        return 0;
    }
    case WM_MOUSELEAVE: g_rem.sobre = false; InvalidateRect(h, nullptr, FALSE); return 0;
    case WM_LBUTTONUP:
        // Fecha a do Premiere como o Cancelar: as caixinhas dela não valem aqui.
        if (g_rem.n > 0) { g_rem.n = 0; entregar(L"atributos-tirar", ""); PostMessageW(g_rem.dela, WM_CLOSE, 0, 0); }
        return 0;
    case WM_TIMER: {
        RECT c, e;
        GetClientRect(g_rem.dela, &c);
        GetWindowRect(h, &e);
        MapWindowPoints(nullptr, g_rem.dela, (POINT*)&e, 2);
        const double f = GetDpiForWindow(g_rem.dela) / 96.;
        const int x = (int)(20 * f + .5), larg = (int)(kRW * f + .5), alto = (int)(kRH * f + .5), y = c.bottom - (int)(18 * f + .5) - alto;
        if (e.left != x || e.top != y || e.right - e.left != larg || !IsWindowVisible(h)) SetWindowPos(h, HWND_TOP, x, y, larg, alto, SWP_NOACTIVATE | SWP_SHOWWINDOW);
        // O fundo é o que a janela mostra ali do lado, para o botão não parecer um remendo.
        HDC d = GetDC(g_rem.dela);
        if (COLORREF k = GetPixel(d, x / 2, y + alto / 2); k != CLR_INVALID && k && k != g_fundo) { g_fundo = k; InvalidateRect(h, nullptr, FALSE); }
        ReleaseDC(g_rem.dela, d);
        std::string b;
        if (g_rem.n < 0 && ler(respostaRemover(), b)) { DeleteFileW(respostaRemover().c_str()); g_rem.n = atoi(b.c_str()); InvalidateRect(h, nullptr, FALSE); }
        else if (g_rem.n < 0 && ++g_rem.voltas > 160) { g_rem.n = 0; InvalidateRect(h, nullptr, FALSE); }
        return 0;
    }
    case WM_DESTROY: g_rem = {}; solta(g_rt); solta(g_txt); solta(g_forte); solta(g_dw); solta(g_d2d); return 0;
    }
    return DefWindowProcW(h, m, w, l);
}
void porRemover(HWND dela) {
    WNDCLASSW c{};
    std::wstring n = classe() + L"-R";
    c.lpfnWndProc = procRemover; c.hInstance = eu(); c.lpszClassName = n.c_str();
    RegisterClassW(&c);
    g_rem = {};
    g_rem.dela = dela;
    g_rem.h = CreateWindowExW(0, n.c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 10, 10, dela, nullptr, eu(), nullptr);
    if (!g_rem.h) return;
    lerCores(dela);
    DeleteFileW(respostaRemover().c_str());
    SetTimer(g_rem.h, 1, 50, nullptr);
    entregar(L"atributos-abriu", "");
}

LRESULT CALLBACK ativou(int n, WPARAM w, LPARAM l) {
    // Cada aba da timeline é uma janela, e o Nest só sai da que está em foco: é essa que precisa voltar depois.
    if (n == HCBT_SETFOCUS && !g.h && w && IsChild(g_principal, (HWND)w)) g_aba = (HWND)w;
    if (n == HCBT_ACTIVATE && !g.h) {
        wchar_t t[256];
        const bool tem = GetWindowTextW((HWND)w, t, 256) > 0;
        if (tem && !g_rem.h && g_remover.count(t)) porRemover((HWND)w);
        else if (tem) if (auto i = g_titulos.find(t); i != g_titulos.end()) { g_timeline = g_aba; abrir((HWND)w, i->second); }
    }
    return CallNextHookEx(g_ativa, n, w, l);
}
bool tecla(WPARAM w) {
    if (w == VK_RETURN) sair(kOk);
    else if (w == VK_ESCAPE) sair(kCancelar);
    else if (w == VK_UP || w == VK_DOWN) marcar(w == VK_UP ? kDeixar : kMover);
    else return w == VK_TAB;
    return true;
}
// O laço da janela do Premiere trata as teclas como dele: as nossas são entregues aqui.
LRESULT CALLBACK mensagens(int n, WPARAM w, LPARAM l) {
    MSG* m = (MSG*)l;
    if (n == HC_ACTION && w == PM_REMOVE && g.h && m->message >= WM_KEYFIRST && m->message <= WM_KEYLAST && (m->hwnd == g.h || m->hwnd == g.campo)) {
        MSG c = *m;
        m->message = WM_NULL;
        if (!(c.message == WM_KEYDOWN && tecla(c.wParam))) { TranslateMessage(&c); DispatchMessageW(&c); }
        return 0;
    }
    return CallNextHookEx(g_mensagens, n, w, l);
}

DWORD WINAPI esperar(void*) {
    while (WaitForSingleObject(g_parar, 0) != WAIT_OBJECT_0) {
        // A janela principal pode demorar a aparecer.
        if (!g_ativa) {
            DWORD t = 0;
            g_principal = nullptr;
            EnumWindows([](HWND h, LPARAM l) -> BOOL {
                DWORD p, t = GetWindowThreadProcessId(h, &p);
                if (p != GetCurrentProcessId() || !IsWindowVisible(h) || GetMenuItemCount(GetMenu(h)) < 5) return TRUE;
                *(DWORD*)l = t;
                g_principal = h;
                return FALSE;
            }, (LPARAM)&t);
            if (t && (g_mensagens = SetWindowsHookExW(WH_GETMESSAGE, mensagens, nullptr, t))) g_ativa = SetWindowsHookExW(WH_CBT, ativou, nullptr, t);
        }
        // O Windows tira o gancho quando esta thread acaba: ela fica parada aqui até o mod sair.
        WaitForSingleObject(g_parar, g_ativa ? INFINITE : 1000);
    }
    if (g_ativa) UnhookWindowsHookEx(g_ativa);
    if (g_mensagens) UnhookWindowsHookEx(g_mensagens);
    return 0;
}

}  // namespace

BOOL Wh_ModInit() {
    lerIdiomas();
    if (g_titulos.empty()) { Wh_Log(L"janela de aninhar não encontrada nos dicionários"); return FALSE; }
    g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    g_thread = CreateThread(nullptr, 0, esperar, nullptr, 0, nullptr);
    return g_thread != nullptr;
}
void Wh_ModAfterInit() {}
void Wh_ModSettingsChanged() {}
void Wh_ModBeforeUninit() {
    SetEvent(g_parar);
    WaitForSingleObject(g_thread, 3000);
    DWORD_PTR q;
    // Destruir só pode ser na thread da janela: um relógio que já vê a dona sumida faz isso.
    if (HWND h = g.h) { devolver(); g.dela = nullptr; SendMessageTimeoutW(h, WM_TIMER, 1, 0, SMTO_ABORTIFHUNG, 3000, &q); }
    if (HWND h = g_rem.h) SendMessageTimeoutW(h, WM_CLOSE, 0, 0, SMTO_ABORTIFHUNG, 3000, &q);
    UnregisterClassW((classe() + L"-R").c_str(), eu());
    UnregisterClassW(classe().c_str(), eu());
    CloseHandle(g_thread); CloseHandle(g_parar);
}
void Wh_ModUninit() {}
