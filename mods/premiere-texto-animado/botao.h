// O botão de animar (um T em movimento) na linha do Text, no Effect Controls: abre o mesmo menu do botão direito.
//
// Onde fica a linha, lista.h lê do Premiere enquanto ele desenha a lista. Se a leitura falhar, o botão não aparece e o
// botão direito da timeline continua valendo. Tudo aqui vive na thread da tela.
#pragma once
#include <windhawk_utils.h>
#include <commctrl.h>
#include "lista.h"
#include "menu.h"
namespace botao {
constexpr UINT kListou = WM_APP + 1, kAcabou = WM_APP + 2;
constexpr UINT_PTR kOlhar = 1, kDeNovo = 2;
constexpr int kLinha = 20;
inline std::atomic<HWND> g_ctl{nullptr};
inline thread_local HWND t_pintando = nullptr;
inline lista::Lista g_lista;
inline lista::Lista g_vista;           // a última que por() já atendeu, ou vai atender: igual a ela, nada muda
inline bool g_porCima = false;         // o Premiere pinta por cima do botão: ele se refaz a cada desenho
inline HWND g_botao = nullptr;
inline HFONT g_letra = nullptr;
inline HWND g_dica = nullptr;  // o nome do botão, ao parar o mouse nele
inline int g_dpi = 0;
inline bool g_sobre = false, g_aberto = false;
inline ULONGLONG g_fechou = 0;
inline COLORREF g_fundo = RGB(29, 29, 29);
inline std::vector<std::string> g_nomes{"Text"};  // o nome da camada de texto, em cada idioma instalado
inline void (*g_abrir)(HWND, POINT) = nullptr;
inline const wchar_t* (*g_nome)() = nullptr;

// O Premiere mostra "Text (o que está escrito)".
inline bool deTexto(const std::string& nome) {
    for (const auto& n : g_nomes) if (nome.starts_with(n) && (nome.size() == n.size() || nome[n.size()] == '(' || nome.substr(n.size()).starts_with(" (") || nome.substr(n.size()).starts_with("\xef\xbc\x88"))) return true;
    return false;
}
// A seção Graphics (Vector Motion, Text) fica numa lista à parte, vizinha da seção Video, que lista::ler já lê. O lugar dela
// não tem nome: procura perto da conhecida, e só vale item com a cara de uma linha (tabela do Premiere, nome, lugar possível).
inline std::atomic<int> g_onde{0};  // a distância em que apareceu; 0: ainda não
inline bool temTexto(const std::vector<lista::Lista::Efeito>& l) { return std::any_of(l.begin(), l.end(), [](auto& e) { return deTexto(e.nome); }); }
inline bool linhasDe(const char* v, std::vector<lista::Lista::Efeito>& r) {
    std::vector<char*> es;
    if (!lista::itens(v, 200, es) || es.empty()) return false;
    std::vector<lista::Lista::Efeito> l;
    for (char* f : es) {
        lista::Lista::Efeito e;
        if (!lista::doPremiere(*(void**)f) || !lista::nomeDe(f, e.nome) || e.nome.empty()) return false;
        if ((unsigned char)f[lista::g_forma.naoVale] > 1) return false;
        e.topo = *(int*)(f + lista::g_forma.topo);
        l.push_back(std::move(e));
    }
    // Até aqui só se leu. A função do item só é chamada na lista que tem o texto: num objeto de outro tipo, ela derrubaria o Premiere.
    if (!temTexto(l)) return false;
    for (size_t i = 0; i < es.size(); i++) {
        l[i].alt = lista::alturaDe(es[i]);
        if (l[i].alt < 0 || l[i].alt > 20000) return false;
        if (!es[i][lista::g_forma.naoVale]) r.push_back(std::move(l[i]));
    }
    return true;
}
// Num clipe sem texto a procura pela vizinhança não acha nada, e tocando ela se repetia a cada quadro: agora só de vez em quando.
// false: ficou para depois. O lugar que já se sabe é olhado sempre.
inline ULONGLONG g_procurou = 0;
inline bool lerGraficos(const char* este, std::vector<lista::Lista::Efeito>& efeitos) {
    if (temTexto(efeitos)) return true;
    const auto serve = [&](int d) {
        std::vector<lista::Lista::Efeito> l;
        if (!linhasDe(este + lista::g_forma.efeitos + d, l) || !temTexto(l)) return false;
        g_onde = d;
        efeitos.insert(efeitos.end(), l.begin(), l.end());
        return true;
    };
    if (g_onde && serve(g_onde)) return true;
    const ULONGLONG t = GetTickCount64();
    if (t - g_procurou < 250) return false;
    for (int d = 8; d <= 0x100; d += 8) for (int s : {d, -d}) if (lista::g_forma.efeitos + s >= 8 && serve(s)) return true;
    g_procurou = t;
    return true;
}
inline void lerNomes() {
    wchar_t exe[1024];
    const DWORD n = GetModuleFileNameW(nullptr, exe, 1024);
    if (!n || n >= 1024) return;
    std::wstring d(exe, n);
    d.resize(d.rfind(L'\\') + 1);
    d += L"Dictionaries\\";
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        const std::wstring i = a.cFileName;
        if (!(a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || i[0] == L'.') continue;
        HANDLE f = CreateFileW((d + i + L"\\zdictionary_PPRO_" + i + L".dat").c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
        if (f == INVALID_HANDLE_VALUE) continue;
        std::string b(std::min<DWORD>(GetFileSize(f, nullptr), 64u << 20), 0);
        DWORD lidos = 0;
        ReadFile(f, b.data(), (DWORD)b.size(), &lidos, nullptr);
        CloseHandle(f);
        b.resize(lidos);
        constexpr std::string_view k = "/AEFilters/Graphics/AEText/Name=";
        const size_t p = b.find(k), ini = p + k.size(), fim = p == std::string::npos ? p : b.find('"', ini);
        if (fim == std::string::npos || fim == ini || fim - ini > 80) continue;
        const std::string nome = b.substr(ini, std::min(fim, b.find("#{", ini)) - ini);
        if (std::find(g_nomes.begin(), g_nomes.end(), nome) == g_nomes.end()) g_nomes.push_back(nome);
    } while (FindNextFileW(h, &a));
    FindClose(h);
}

inline HINSTANCE eu() {
    HMODULE m = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)&g_ctl, &m);
    return m;
}
// Duas cópias da DLL podem conviver um instante, na troca: cada uma com as classes dela.
inline std::wstring classe(const wchar_t* n) { wchar_t b[64]; swprintf(b, 64, L"%ls-%p", n, (void*)&g_ctl); return b; }
inline COLORREF tom(int d) {
    if (GetRValue(g_fundo) + GetGValue(g_fundo) + GetBValue(g_fundo) >= 384) d = -d;
    auto f = [&](int v) { return std::clamp(v + d, 0, 255); };
    return RGB(f(GetRValue(g_fundo)), f(GetGValue(g_fundo)), f(GetBValue(g_fundo)));
}
inline int px(int v) { return MulDiv(v, g_dpi ? g_dpi : 96, 96); }
inline void tirar() { if (g_dica) { DestroyWindow(g_dica); g_dica = nullptr; } if (g_botao) { HWND b = g_botao; g_botao = nullptr; DestroyWindow(b); } g_sobre = false; }
// Na primeira camada de texto à vista. O efeito vale para o clipe inteiro: um botão só. Depois de animado, o Text Motion entra
// acima do Text e o empurra para fora da vista: aí o botão fica na linha dele.
inline void por() {
    if (g_aberto) return;  // com o menu na tela o botão fica: ele é o dono do menu
    const lista::Lista::Efeito* qual = nullptr;
    if (g_lista.pai && !menu::g_fim && IsWindowVisible(g_lista.pai)) for (const auto& e : g_lista.efeitos) {
        const int y = g_lista.r.top + e.topo - g_lista.rolou;
        // Só inteiro na tela: pela metade, na beira da rolagem, cobriria outra linha.
        if (e.alt <= 0 || y < g_lista.r.top || y + kLinha > g_lista.r.bottom) continue;
        if (deTexto(e.nome)) { qual = &e; break; }
        if (!qual && e.nome == "Text Motion") qual = &e;
    }
    if (!qual) { tirar(); return; }
    if (const int d = GetDpiForWindow(g_lista.pai); d != g_dpi || !g_letra) {
        g_dpi = d;
        if (g_letra) DeleteObject(g_letra);
        g_letra = CreateFontW(-px(13), 0, 0, 0, FW_BOLD, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
    }
    if (g_botao && GetParent(g_botao) != g_lista.pai) tirar();
    if (!g_botao) g_botao = CreateWindowExW(WS_EX_NOACTIVATE, classe(L"ThTextoBotao").c_str(), g_nome(), WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 10, 10, g_lista.pai, nullptr, eu(), nullptr);
    if (!g_botao) { g_vista = {}; return; }
    if (!g_dica && (g_dica = CreateWindowExW(WS_EX_TOPMOST | WS_EX_NOACTIVATE, TOOLTIPS_CLASSW, nullptr, WS_POPUP | TTS_ALWAYSTIP | TTS_NOPREFIX, 0, 0, 0, 0, g_botao, nullptr, eu(), nullptr))) {
        TOOLINFOW t = {.cbSize = (UINT)TTTOOLINFOW_V1_SIZE, .uFlags = TTF_SUBCLASS | TTF_IDISHWND, .hwnd = g_botao, .uId = (UINT_PTR)g_botao, .lpszText = (LPWSTR)g_nome()};
        SendMessageW(g_dica, TTM_ADDTOOLW, 0, (LPARAM)&t);
    }
    // À esquerda da seta de restaurar do Premiere, que fica na ponta da linha.
    const int w = px(26), dir = g_lista.r.right - px(28);
    if (dir - w < g_lista.r.left + px(110)) { tirar(); return; }  // painel estreito: cobriria o nome
    SetWindowPos(g_botao, HWND_TOP, dir - w, g_lista.r.top + qual->topo - g_lista.rolou + 1, w, kLinha - 2, SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW);
    InvalidateRect(g_botao, nullptr, FALSE);
}
inline LRESULT CALLBACK procBotao(HWND h, UINT m, WPARAM w, LPARAM l) {
    menu::EmVoo voo;
    switch (m) {
    case WM_ERASEBKGND: return 1;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_SETCURSOR: SetCursor(LoadCursorW(nullptr, IDC_HAND)); return TRUE;
    case WM_MOUSEMOVE: if (!g_sobre) { g_sobre = true; TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0}; TrackMouseEvent(&t); InvalidateRect(h, nullptr, FALSE); } return 0;
    case WM_MOUSELEAVE: g_sobre = false; InvalidateRect(h, nullptr, FALSE); return 0;
    case WM_LBUTTONDOWN: {
        // Clicar de novo com o menu aberto fecha: o mesmo clique não pode abri-lo outra vez.
        if (g_aberto || GetTickCount64() - g_fechou < 150) return 0;
        RECT r;
        GetWindowRect(h, &r);
        g_aberto = true; InvalidateRect(h, nullptr, FALSE);
        g_abrir(h, {r.left, r.bottom + 2});
        g_aberto = false; g_fechou = GetTickCount64();
        if (IsWindow(h)) InvalidateRect(h, nullptr, FALSE);
        if (g_ctl) por();
        return 0;
    }
    case WM_PAINT: {
        PAINTSTRUCT ps;
        RECT c;
        HDC d = BeginPaint(h, &ps);
        GetClientRect(h, &c);
        SetDCBrushColor(d, g_fundo);
        FillRect(d, &c, (HBRUSH)GetStockObject(DC_BRUSH));
        HGDIOBJ vb = SelectObject(d, GetStockObject(DC_BRUSH)), vp = SelectObject(d, GetStockObject(DC_PEN)), vl = SelectObject(d, g_letra);
        const COLORREF cor = tom(g_aberto ? 56 : g_sobre ? 44 : 28);
        SetDCBrushColor(d, cor); SetDCPenColor(d, cor);
        RoundRect(d, 0, 0, c.right, c.bottom, px(6), px(6));
        SetBkMode(d, TRANSPARENT);
        const COLORREF tinta = tom(g_sobre || g_aberto ? 215 : 185);
        SetTextColor(d, tinta);
        // Um T chegando, com o rastro atrás dele.
        RECT t = {px(11), 0, px(23), c.bottom - 1};
        DrawTextW(d, L"T", 1, &t, DT_SINGLELINE | DT_VCENTER | DT_CENTER | DT_NOPREFIX);
        SetDCBrushColor(d, tinta);
        for (int k = 0; k < 3; k++) {
            const int y = c.bottom / 2 + (k - 1) * px(4), x = px(k == 1 ? 3 : 6);
            RECT f = {x, y, px(k == 2 ? 10 : 11), y + std::max(1, px(1))};
            FillRect(d, &f, (HBRUSH)GetStockObject(DC_BRUSH));
        }
        SelectObject(d, vl); SelectObject(d, vp); SelectObject(d, vb);
        EndPaint(h, &ps);
        return 0;
    }
    }
    return DefWindowProcW(h, m, w, l);
}
inline COLORREF corDeFundo() {
    HDC d = GetDC(g_lista.pai);
    const COLORREF c = d ? GetPixel(d, g_lista.r.left + 1, g_lista.r.top + 1) : CLR_INVALID;
    if (d) ReleaseDC(g_lista.pai, d);
    return c;
}
// Com a lista igual o botão não se refaz a cada desenho. Isto pega o que muda sem ela mudar: o brilho da interface, e o Premiere pintando por cima.
inline void conferir() {
    if (!g_botao || g_aberto || !IsWindowVisible(g_botao)) return;
    RECT c;
    GetClientRect(g_botao, &c);
    const COLORREF fundo = corDeFundo(), era = g_fundo;
    HDC d = GetDC(g_botao);
    const COLORREF tem = d ? GetPixel(d, c.right - px(2), c.bottom / 2) : CLR_INVALID;
    if (d) ReleaseDC(g_botao, d);
    if (fundo != CLR_INVALID) g_fundo = fundo;
    if (g_fundo == era && tem != CLR_INVALID && tem != tom(g_sobre ? 44 : 28)) { static int vezes = 0; g_porCima = ++vezes > 1; }
    else if (g_fundo == era) return;
    InvalidateRect(g_botao, nullptr, FALSE);
}
inline LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    menu::EmVoo voo;
    switch (m) {
    case kListou: {
        auto* n = (lista::Lista*)l;
        if (!menu::g_fim && IsWindow(n->pai)) {
            g_lista = std::move(*n);
            if (const COLORREF c = corDeFundo(); c != CLR_INVALID) g_fundo = c;
            // Escondido o painel, o botão saiu: a mesma lista terá de pô-lo de volta.
            if (!IsWindowVisible(g_lista.pai)) g_vista = {};
            por();
        } else g_vista = {};
        delete n;
        return 0;
    }
    case WM_TIMER:
        // Um texto novo pode ter entrado enquanto não se procurava: mais um desenho, com tudo já parado.
        if (w == kDeNovo) { KillTimer(h, kDeNovo); if (g_vista.pai && IsWindow(g_vista.pai)) InvalidateRect(g_vista.pai, &g_vista.r, FALSE); return 0; }
        // O painel fechou ou mostra outra coisa: o objeto da lista não é mais aquele.
        if (g_lista.pai && !(IsWindow(g_lista.pai) && lista::legivel(g_lista.este, 8) && *(void**)g_lista.este == g_lista.vt)) { g_lista = {}; g_vista = {}; por(); }
        else conferir();
        return 0;
    case kAcabou:
        if (g_aberto) return 0;  // o menu ainda usa o nosso código
        g_lista = {}; g_vista = {}; tirar();
        if (g_letra) { DeleteObject(g_letra); g_letra = nullptr; }
        g_ctl = nullptr;
        DestroyWindow(h);
        for (auto* n : {L"ThTextoCtl", L"ThTextoBotao"}) UnregisterClassW(classe(n).c_str(), eu());
        return 1;
    }
    return DefWindowProcW(h, m, w, l);
}
inline void comecar() {
    if (g_ctl || menu::g_fim) return;
    for (auto [n, f] : {std::pair<const wchar_t*, WNDPROC>{L"ThTextoCtl", procCtl}, {L"ThTextoBotao", procBotao}}) {
        const std::wstring nome = classe(n);
        WNDCLASSW k{};
        k.hInstance = eu(); k.lpfnWndProc = f; k.lpszClassName = nome.c_str(); k.hCursor = LoadCursorW(nullptr, IDC_ARROW);
        RegisterClassW(&k);
    }
    g_ctl = CreateWindowExW(0, classe(L"ThTextoCtl").c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, eu(), nullptr);
    if (g_ctl) SetTimer(g_ctl, kOlhar, 700, nullptr);
}

inline decltype(&BeginPaint) BeginPaint_Original;
inline HDC WINAPI BeginPaint_Hook(HWND h, PAINTSTRUCT* p) { menu::EmVoo v; HDC d = BeginPaint_Original(h, p); t_pintando = h; return d; }
using Desenha = size_t (*)(void*, void*, void*, void*);
inline Desenha Lista_Original;
inline size_t Lista_Hook(void* este, void* dc, void* c, void* d) {
    menu::EmVoo v;
    const size_t r = Lista_Original(este, dc, c, d);
    HWND h = t_pintando;
    RECT cli;
    if (!h || menu::g_fim || !GetClientRect(h, &cli)) return r;
    comecar();
    lista::Lendo lendo;
    lista::Lista n;
    n.pai = h; n.este = este; n.vt = *(void**)este;
    if (!g_ctl || !lista::lugarDe(este, cli, n.r) || !lista::ler(este, n)) return r;
    if (!lerGraficos((const char*)este, n.efeitos)) SetTimer(g_ctl, kDeNovo, 300, nullptr);
    // Tocando, o Premiere desenha a mesma lista a cada quadro: o botão já está no lugar, e refazê-lo custava mais que ler a lista.
    if (n == g_vista) {
        // Sem esta marca na janela, a pintura dela passa por cima dos filhos.
        if (g_botao && (g_porCima || !(GetWindowLongW(h, GWL_STYLE) & WS_CLIPCHILDREN))) InvalidateRect(g_botao, nullptr, FALSE);
        return r;
    }
    auto* p = new lista::Lista(n);
    if (PostMessageW(g_ctl, kListou, 0, (LPARAM)p)) g_vista = std::move(n); else delete p;
    return r;
}
// Chamado ao ligar o mod. false: esta versão do Premiere não tem a cara esperada.
inline bool ganchar() {
    HMODULE motor = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)g_thApi->ganchar, &motor);
    auto achar = (lista::Achar)(void*)GetProcAddress(motor, "thVirtual");
    void* f = achar && lista::lerForma(achar) ? achar("EffectControlsListView@HandlerEffectControls@@", 8, lista::g_forma.desenha) : nullptr;
    if (!f) return false;
    lerNomes();
    return WindhawkUtils::SetFunctionHook(BeginPaint, BeginPaint_Hook, &BeginPaint_Original) && Wh_SetFunctionHook(f, (void*)Lista_Hook, (void**)&Lista_Original);
}
// Já aberto quando o mod liga: pede um desenho para saber onde fica a linha.
inline void redesenhar() {
    EnumWindows([](HWND h, LPARAM) -> BOOL {
        DWORD p;
        GetWindowThreadProcessId(h, &p);
        if (p == GetCurrentProcessId() && IsWindowVisible(h)) RedrawWindow(h, nullptr, nullptr, RDW_INVALIDATE | RDW_ALLCHILDREN);
        return TRUE;
    }, 0);
}
// Quem criou as janelas é que tem de desfazer: a thread da tela.
inline void acabar() { DWORD_PTR r = 0; if (HWND h = g_ctl) SendMessageTimeoutW(h, kAcabou, 0, 0, SMTO_NORMAL, 5000, &r); }
}  // namespace botao
