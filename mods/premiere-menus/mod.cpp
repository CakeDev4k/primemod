// Os menus do Premiere com outro visual, os de botão direito e os da barra de cima, e o do clipe arrumado: resumido, em grupos ou em colunas.
//
// O menu continua sendo o do Windows: os comandos, o teclado e os submenus são os de sempre. Entramos na última porta antes de
// ele abrir (NtUserTrackPopupMenuEx), depois que o Premiere e os outros mods puseram os itens deles, desenhamos cada linha, e
// ao fechar tudo volta a ser como era: quem pôs um item o encontra no mesmo lugar.
// Os da barra (File, Edit...) não passam por essa porta: quem avisa é a janela principal, ao começar e ao terminar.
#include <windhawk_utils.h>
#include <windowsx.h>
#include <commctrl.h>
#include <dwmapi.h>
#include <gdiplus.h>
#include <shlobj.h>
#include <atomic>
#include <map>
#include <memory>
#include <mutex>
#include <set>
#include "itens.h"
#include "figuras.h"
#include "../../nativo/compat/previa.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {
using itens::Item;
using itens::No;

std::atomic<bool> g_fim{false};
std::atomic<int> g_emVoo{0};
struct EmVoo { EmVoo() { g_emVoo++; } ~EmVoo() { g_emVoo--; } };

// Pelo número: a comctl32 antiga e a nova têm as três, mas só a nova diz o nome.
decltype(&SetWindowSubclass) g_por;
decltype(&RemoveWindowSubclass) g_tirar;
decltype(&DefSubclassProc) g_seguir;
bool acharSubclasse() {
    HMODULE c = LoadLibraryW(L"comctl32.dll");
    auto f = [&](int n) { return (void*)GetProcAddress(c, MAKEINTRESOURCEA(n)); };
    if (!c) return false;
    g_por = (decltype(g_por))f(410);
    g_tirar = (decltype(g_tirar))f(412);
    g_seguir = (decltype(g_seguir))f(413);
    return g_por && g_tirar && g_seguir;
}

// ------------------------------------------------------------------ escolhas e cores
struct Visual {
    std::wstring organizar = L"resumo";
    bool esconder = true;
    int altura = 28, icones = 2;  // 2: coloridos, 1: discretos, 0: nenhum
    DWORD borda = 2;  // os números do Windows 11: 1 reta, 3 pouco arredondada, 2 arredondada
    COLORREF fundo = RGB(31, 31, 31), sobre = 0, texto = 0, fraco = 0, linha = 0, textoSobre = 0;
};
int luz(COLORREF c) { return (GetRValue(c) * 299 + GetGValue(c) * 587 + GetBValue(c) * 114) / 1000; }
COLORREF mistura(COLORREF a, COLORREF b, double q) {
    auto m = [&](int x, int y) { return (int)(x + (y - x) * q + .5); };
    return RGB(m(GetRValue(a), GetRValue(b)), m(GetGValue(a), GetGValue(b)), m(GetBValue(a), GetBValue(b)));
}
std::wstring opcao(PCWSTR nome) {
    PCWSTR s = Wh_GetStringSetting(nome);
    std::wstring r = s ? s : L"";
    Wh_FreeStringSetting(s);
    return r;
}
bool cor(PCWSTR nome, COLORREF& c) {
    unsigned v;
    if (swscanf(opcao(nome).c_str(), L"#%6x", &v) != 1) return false;
    c = RGB(v >> 16 & 255, v >> 8 & 255, v & 255);
    return true;
}
Visual lerVisual() {
    Visual v;
    if (const auto o = opcao(L"organizar"); !o.empty()) v.organizar = o;
    v.esconder = Wh_GetIntSetting(L"esconder") != 0;
    const auto t = opcao(L"tamanho"), i = opcao(L"icones");
    v.altura = t == L"compacto" ? 23 : t == L"folgado" ? 34 : 28;
    const auto b = opcao(L"borda");
    v.borda = b == L"reta" ? 1 : b == L"pouco" ? 3 : 2;
    v.icones = i == L"nao" ? 0 : i == L"cinza" ? 1 : 2;
    // Com o Tema ligado, a cor de menu do Windows já é a dele. Sem ele é o branco do Windows, que não combina com o Premiere.
    if (!cor(L"fundo", v.fundo)) if (const COLORREF c = GetSysColor(COLOR_MENU); luz(c) < 110) v.fundo = c;
    const bool claro = luz(v.fundo) > 140;
    v.texto = claro ? RGB(24, 24, 27) : RGB(236, 236, 238);
    v.fraco = mistura(v.fundo, v.texto, .45);
    v.linha = mistura(v.fundo, v.texto, .14);
    if (!cor(L"destaque", v.sobre)) v.sobre = mistura(v.fundo, v.texto, .13);
    v.textoSobre = luz(v.sobre) > 150 ? RGB(18, 18, 20) : RGB(255, 255, 255);
    return v;
}
// Uma cor por assunto, clara no fundo escuro e escura no claro.
COLORREF corDe(int grupo, const Visual& v) {
    static constexpr COLORREF k[itens::kGrupos + 1] = {RGB(255, 138, 128), RGB(144, 184, 255), RGB(255, 202, 104), RGB(126, 217, 160), RGB(120, 214, 228), RGB(201, 164, 255), RGB(255, 112, 112), RGB(176, 176, 182), RGB(176, 176, 182)};
    if (v.icones < 2) return mistura(v.fundo, v.texto, .7);
    return luz(v.fundo) > 140 ? mistura(k[grupo], RGB(0, 0, 0), .45) : k[grupo];
}
constexpr wchar_t kIconeDoGrupo[itens::kGrupos + 1] = {0xE70F, 0xE8B2, 0xE823, 0xE8B9, 0xE767, 0xE8B7, 0xE74C, 0xE712, 0xE712};

// ------------------------------------------------------------------ as cores das etiquetas
// O Premiere manda só o nome de cada uma. A cor está nas preferências dele, onde a pessoa pode trocar; sem elas, as de fábrica.
struct Etiquetas { COLORREF c[16] = {RGB(62, 10, 174), RGB(0, 75, 103), RGB(42, 85, 7), RGB(117, 17, 135), RGB(5, 85, 91), RGB(61, 74, 0),
                                    RGB(140, 2, 53), RGB(137, 58, 4), RGB(97, 0, 183), RGB(18, 45, 154), RGB(1, 78, 69),
                                    RGB(132, 13, 88), RGB(111, 90, 69), RGB(13, 93, 39), RGB(93, 59, 6), RGB(111, 102, 25)}; };
Etiquetas lerEtiquetas(const std::string& prefs) {
    Etiquetas e;
    for (int i = 0; i < 16; i++) {
        const std::string k = "<BE.Prefs.LabelColors." + std::to_string(i) + ">";
        const size_t p = prefs.find(k);
        if (p != std::string::npos && prefs[p + k.size()] >= '0' && prefs[p + k.size()] <= '9') e.c[i] = strtoul(&prefs[p + k.size()], nullptr, 10) & 0xFFFFFF;
    }
    return e;
}
// "27.0", como o Premiere chama a pasta desta versão.
std::wstring versaoDaqui() {
    HRSRC r = FindResourceW(nullptr, MAKEINTRESOURCEW(1), RT_VERSION);
    HGLOBAL g = r ? LoadResource(nullptr, r) : nullptr;
    const DWORD* p = g ? (const DWORD*)LockResource(g) : nullptr;
    for (DWORD i = 0, n = r ? SizeofResource(nullptr, r) / 4 : 0; p && i + 3 < n; i++) if (p[i] == 0xFEEF04BD) return std::to_wstring(HIWORD(p[i + 2])) + L"." + std::to_wstring(LOWORD(p[i + 2]));
    return L"";
}
const Etiquetas& etiquetas() {
    static Etiquetas e;
    static FILETIME lido{};
    static std::mutex um;
    std::lock_guard<std::mutex> l(um);
    wchar_t d[MAX_PATH];
    const std::wstring v = versaoDaqui();
    if (v.empty() || FAILED(SHGetFolderPathW(nullptr, CSIDL_PERSONAL, nullptr, SHGFP_TYPE_CURRENT, d))) return e;
    const std::wstring base = std::wstring(d) + L"\\Adobe\\Premiere Pro\\" + v + L"\\";
    // Pode haver mais de um perfil: vale o usado por último.
    std::wstring f;
    FILETIME novo{};
    WIN32_FIND_DATAW a;
    WIN32_FILE_ATTRIBUTE_DATA t;
    HANDLE h = FindFirstFileW((base + L"Profile-*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return e;
    do {
        const std::wstring q = base + a.cFileName + L"\\Adobe Premiere Pro Prefs";
        if (GetFileAttributesExW(q.c_str(), GetFileExInfoStandard, &t) && CompareFileTime(&t.ftLastWriteTime, &novo) > 0) { novo = t.ftLastWriteTime; f = q; }
    } while (FindNextFileW(h, &a));
    FindClose(h);
    if (f.empty() || !CompareFileTime(&novo, &lido)) return e;
    HANDLE q = CreateFileW(f.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (q == INVALID_HANDLE_VALUE) return e;
    const DWORD n = GetFileSize(q, nullptr);
    std::string b(n < 16u << 20 ? n : 0, 0);
    DWORD lidos = 0;
    ReadFile(q, b.data(), (DWORD)b.size(), &lidos, nullptr);
    CloseHandle(q);
    b.resize(lidos);
    e = lerEtiquetas(b);
    lido = novo;
    return e;
}
// Onde começam as dezesseis cores no menu, ou -1: são as últimas, sem submenu, sozinhas ou depois de uma linha.
int primeiraEtiqueta(const std::vector<Item>& v, bool daEtiqueta) {
    const int n = (int)v.size(), p = n - 16;
    if (p < 0 || (p && !v[p - 1].separador())) return -1;
    bool seguidas = true;
    for (int i = p; i < n; i++) {
        if (v[i].separador() || v[i].i.hSubMenu || v[i].texto.empty() || (v[i].i.fType & (MFT_OWNERDRAW | MFT_BITMAP))) return -1;
        seguidas = seguidas && v[i].i.wID == v[p].i.wID + (i - p);
    }
    return daEtiqueta || (p && seguidas) ? p : -1;
}

// ------------------------------------------------------------------ o menu aberto
struct Linha { enum { kItem, kSep, kTitulo } que = kItem; std::wstring texto, atalho; wchar_t icone = 0; int grupo = itens::kOutros; bool pasta = false; HBITMAP figura = nullptr; COLORREF etiqueta = CLR_INVALID; int altura = 0; HICON marca = nullptr; char alinha = 0; bool vista = false, selo = false; COLORREF corDoSelo = 0; const ThPrevia* previa = nullptr; UINT comando = 0; };  // vista: lista de painéis, com a coluna do visto antes do ícone
struct Estado { std::vector<Item> antes; std::vector<std::unique_ptr<Linha>> linhas; MENUINFO info{}; };
struct Sessao {
    HMENU raiz = nullptr;
    HWND dono = nullptr;
    Visual v;
    int dpi = 96;
    HFONT fonte = nullptr, forte = nullptr, icones = nullptr, miudos = nullptr;
    HBRUSH fundo = nullptr;
    std::map<HMENU, Estado> menus;
    std::vector<HMENU> nossos;  // as pastas que criamos
    std::set<const Linha*> vivas;
    std::set<HWND> janelas;     // as que já têm a nossa borda
    // As prévias: a que está sob o mouse anda, e as outras ficam paradas num instante.
    UINT_PTR relogio = 0;
    const Linha* viva = nullptr;
    ULONGLONG desde = 0;
};
thread_local Sessao* t_s = nullptr;  // um menu por thread
int px(const Sessao& s, int n) { return MulDiv(n, s.dpi, 96); }

void separa(const std::wstring& t, Linha& l) {
    const size_t p = t.find(L'\t');
    l.texto = t.substr(0, p);
    if (p != std::wstring::npos) l.atalho = t.substr(p + 1);
}
bool nosso(const Sessao& s, HMENU m) { return std::find(s.nossos.begin(), s.nossos.end(), m) != s.nossos.end(); }

// Uma vez por quadro: acha a linha sob o mouse e pede ao Windows que desenhe só a miniatura dela.
void CALLBACK andar(HWND, UINT, UINT_PTR, DWORD) {
    Sessao* s = t_s;
    if (!s || !s->relogio) return;
    const Linha* agora = nullptr;
    HWND onde = nullptr;
    RECT r{};
    for (HWND h : s->janelas) {
        HMENU m = IsWindowVisible(h) ? (HMENU)SendMessageW(h, 0x1E1 /* MN_GETHMENU */, 0, 0) : nullptr;
        for (int i = 0, n = m ? GetMenuItemCount(m) : 0; i < n && !agora; i++) {
            MENUITEMINFOW x = {.cbSize = sizeof(x), .fMask = MIIM_DATA | MIIM_STATE};
            if (!GetMenuItemInfoW(m, i, TRUE, &x) || !(x.fState & MFS_HILITE) || !s->vivas.count((const Linha*)x.dwItemData)) continue;
            const Linha* l = (const Linha*)x.dwItemData;
            if (l->previa && GetMenuItemRect(nullptr, m, i, &r)) { agora = l; onde = h; }
        }
    }
    if (agora != s->viva) { s->viva = agora; s->desde = GetTickCount64(); }
    if (!agora) return;
    MapWindowPoints(nullptr, onde, (POINT*)&r, 2);
    r.left = r.right - px(*s, agora->previa->larg + 20);
    InvalidateRect(onde, &r, FALSE);
}
void ligarPrevias(Sessao& s) { if (!s.relogio) s.relogio = SetTimer(nullptr, 0, 15, andar); }

enum Lista { kComum, kDoWindow, kDeExtensoes, kDeAlinhar, kDeAlinharTexto };
void montar(Sessao& s, Estado& e, HMENU m, const std::vector<No>& nos, bool temFundo, int cores = -1, Lista lista = kComum) {
    UINT pos = 0;
    const Etiquetas* deCor = cores >= 0 ? &etiquetas() : nullptr;  // olha as preferências no disco: uma vez por menu, não por cor
    for (const No& n : nos) {
        auto l = std::make_unique<Linha>();
        MENUITEMINFOW i = {.cbSize = sizeof(i)};
        l->grupo = n.grupo;
        if (n.que == No::kItem) {
            i = n.item->i;
            // Quem já desenha o próprio item, ou põe uma figura no lugar do texto, continua desenhando.
            if (i.fType & (MFT_OWNERDRAW | MFT_BITMAP)) {
                i.fMask &= ~(MIIM_STRING | MIIM_BITMAP);
                if (i.fType & MFT_BITMAP) { i.fMask = (i.fMask & ~MIIM_FTYPE) | MIIM_BITMAP; i.fType &= ~MFT_BITMAP; }
                InsertMenuItemW(m, pos++, TRUE, &i);
                continue;
            }
            separa(n.item->texto, *l);
            if (const auto* k = itens::sabe(n.item->texto)) l->icone = k->icone;
            if (const char a = lista == kDeAlinhar || (l->icone && l->grupo == itens::kMods) ? figuras::alinha(n.item->texto) : 0) { l->alinha = a; l->grupo = itens::kMods; }
            if (!s.raiz && lista == kComum && !l->icone && !l->alinha) if (const auto k = figuras::g_daBarra.find(itens::limpo(n.item->texto)); k != figuras::g_daBarra.end()) { l->icone = k->second.letra; l->grupo = k->second.grupo; }
            if (!l->icone && !l->alinha) if (const auto* g = figuras::grafico(n.item->texto, lista == kDeAlinharTexto)) { l->icone = g->i.letra; l->grupo = g->i.grupo; l->alinha = g->desenho; }
            if (lista == kDoWindow || lista == kDeExtensoes) {
                const auto nome = itens::limpo(n.item->texto);
                l->vista = true;
                if (lista == kDeExtensoes) {
                    const auto k = figuras::simbolo(nome);
                    l->icone = k.letra;
                    l->selo = k.nossa && s.v.icones;
                    l->corDoSelo = k.cor;
                    l->grupo = itens::kMods;
                    if (s.v.icones && (!k.nossa || k.figura)) l->marca = figuras::daExtensao(nome, px(s, 20));
                } else {
                    const auto k = figuras::g_janela.find(nome);
                    const figuras::Icone c = k == figuras::g_janela.end() ? figuras::Icone{figuras::kPainel, itens::kOutros} : k->second;
                    l->icone = c.letra; l->grupo = c.grupo;
                }
            }
            l->pasta = i.hSubMenu;
            if (const int c = (int)(n.item - e.antes.data()) - cores; deCor && c >= 0 && c < 16) l->etiqueta = deCor->c[c];
            if ((UINT_PTR)i.hbmpItem > 16) l->figura = i.hbmpItem;  // até 11 são os botões de janela do Windows
            if ((l->previa = thPrevia(i.dwItemData))) { l->comando = i.wID; ligarPrevias(s); }
            i.fMask = MIIM_FTYPE | MIIM_STATE | MIIM_ID | MIIM_SUBMENU | MIIM_DATA | MIIM_CHECKMARKS;
            i.fType &= ~(MFT_MENUBARBREAK | MFT_MENUBREAK);
        } else {
            i.fMask = MIIM_FTYPE | MIIM_STATE | MIIM_ID | MIIM_DATA;
            if (n.que == No::kLinha) { l->que = Linha::kSep; i.fType = MFT_SEPARATOR; }
            else {
                l->texto = itens::nome(n.grupo);
                l->icone = kIconeDoGrupo[n.grupo];
                if (n.que == No::kTitulo) { l->que = Linha::kTitulo; i.fState = MFS_DISABLED; }
                else {
                    HMENU f = CreatePopupMenu();
                    if (!f) continue;
                    s.nossos.push_back(f);
                    if (temFundo) { MENUINFO b = {.cbSize = sizeof(b), .fMask = MIM_BACKGROUND, .hbrBack = s.fundo}; SetMenuInfo(f, &b); }
                    montar(s, e, f, n.dentro, temFundo);
                    l->pasta = true;
                    i.fMask |= MIIM_SUBMENU;
                    i.hSubMenu = f;
                }
            }
        }
        i.fType |= MFT_OWNERDRAW | (n.coluna ? MFT_MENUBREAK : 0);
        i.dwItemData = (ULONG_PTR)l.get();
        if (InsertMenuItemW(m, pos, TRUE, &i)) { pos++; s.vivas.insert(l.get()); e.linhas.push_back(std::move(l)); }
    }
}
// RemoveMenu, nunca DeleteMenu: os submenus são do Premiere.
void esvaziar(HMENU m) { while (GetMenuItemCount(m) > 0 && RemoveMenu(m, 0, MF_BYPOSITION)) {} }

void devolver(Sessao& s, HMENU m) {
    const auto it = s.menus.find(m);
    if (it == s.menus.end()) return;
    Estado e = std::move(it->second);
    s.menus.erase(it);
    if (!IsMenu(m)) return;
    esvaziar(m);
    for (UINT p = 0; const Item& x : e.antes) {
        MENUITEMINFOW i = x.i;
        std::wstring t = x.texto;
        i.dwTypeData = t.data();
        // Os tipos antigos e os novos não podem ir juntos no mesmo pedido.
        if (i.fType & (MFT_BITMAP | MFT_SEPARATOR | MFT_OWNERDRAW)) i.fMask &= ~MIIM_STRING;
        if (i.fType & MFT_BITMAP) i.fType &= ~MFT_BITMAP;
        InsertMenuItemW(m, p++, TRUE, &i);
    }
    e.info.fMask = MIM_BACKGROUND;
    SetMenuInfo(m, &e.info);
    for (const auto& l : e.linhas) s.vivas.erase(l.get());
}
void vestir(Sessao& s, HMENU m) {
    if (s.menus.count(m) || nosso(s, m)) return;
    auto antes = itens::ler(m);
    if (antes.empty()) return;
    bool daEtiqueta = false, deAlinhar = false;
    Lista lista = figuras::doWindow(antes) ? kDoWindow : kComum;
    for (const auto& [_, pai] : s.menus) for (const Item& x : pai.antes) if (x.i.hSubMenu == m) if (const auto* k = itens::sabe(x.texto)) { daEtiqueta |= k->icone == itens::kEtiqueta && k->grupo == itens::kClipe; deAlinhar |= k->grupo == itens::kMods && figuras::alinha(x.texto); }
    if (deAlinhar) lista = kDeAlinhar;
    else for (const auto& [_, pai] : s.menus) for (const Item& x : pai.antes) if (x.i.hSubMenu == m) if (const auto* g = figuras::grafico(x.texto, false); g && g->abre) lista = kDeAlinharTexto;
    for (const auto& [_, pai] : s.menus) if (figuras::doWindow(pai.antes)) for (const Item& x : pai.antes) if (x.i.hSubMenu == m) lista = figuras::g_extensoes.count(itens::limpo(x.texto)) ? kDeExtensoes : kDoWindow;
    Estado& e = s.menus[m];
    e.antes = std::move(antes);
    e.info = {.cbSize = sizeof(MENUINFO), .fMask = MIM_BACKGROUND};
    GetMenuInfo(m, &e.info);
    const auto nos = itens::arrumar(e.antes, m == s.raiz ? s.v.organizar : L"normal", s.v.esconder);
    esvaziar(m);
    MENUINFO b = {.cbSize = sizeof(b), .fMask = MIM_BACKGROUND, .hbrBack = s.fundo};
    SetMenuInfo(m, &b);
    montar(s, e, m, nos, true, primeiraEtiqueta(e.antes, daEtiqueta), lista);
    // O Window tem mais de quarenta itens: em vez de rolar, as linhas encolhem até caber na tela.
    MONITORINFO tela = {.cbSize = sizeof(tela)};
    int linhas = 0, n = 0, alto = px(s, s.v.altura);
    // A miniatura pede uma linha um pouco mais alta.
    for (const auto& l : e.linhas) if (l->previa) alto = std::max(alto, px(s, l->previa->alt + 2));
    for (const No& x : nos) { if (x.que == No::kLinha) linhas++; else n++; }
    if (n && s.v.organizar != L"colunas" && GetMonitorInfoW(MonitorFromWindow(s.dono, MONITOR_DEFAULTTONEAREST), &tela))
        alto = std::clamp<int>((tela.rcWork.bottom - tela.rcWork.top - px(s, 12) - linhas * px(s, 9)) / n, std::min(alto, px(s, 20)), alto);
    for (const auto& l : e.linhas) l->altura = alto;
}
void vestirTudo(Sessao& s, HMENU m, int fundo = 0) {
    vestir(s, m);
    if (fundo > 6) return;
    for (int i = 0; i < GetMenuItemCount(m); i++) if (HMENU d = GetSubMenu(m, i)) vestirTudo(s, d, fundo + 1);
}

// ------------------------------------------------------------------ a borda da janela
bool g_semDwm = false;  // só o teste muda: o caminho do Windows 10 num Windows 11
bool noDwm(HWND h, DWORD borda, COLORREF linha) {
    if (g_semDwm || FAILED(DwmSetWindowAttribute(h, 33 /* DWMWA_WINDOW_CORNER_PREFERENCE */, &borda, sizeof(borda)))) return false;
    DwmSetWindowAttribute(h, 34 /* DWMWA_BORDER_COLOR */, &linha, sizeof(linha));
    return true;
}
void bordar(Sessao& s, HWND h) {
    wchar_t c[8];
    if (!h || s.janelas.count(h) || !GetClassNameW(h, c, 8) || wcscmp(c, L"#32768")) return;
    s.janelas.insert(h);
    if (noDwm(h, s.v.borda, s.v.linha) || s.v.borda == 1) return;
    // O Windows 10 não arredonda: a janela é recortada, sem o contorno suave.
    RECT r;
    GetWindowRect(h, &r);
    const int d = px(s, s.v.borda == 2 ? 16 : 8);
    if (HRGN g = CreateRoundRectRgn(0, 0, r.right - r.left + 1, r.bottom - r.top + 1, d, d); g && !SetWindowRgn(h, g, TRUE)) DeleteObject(g);
}
// O Windows guarda a janela de um menu para o próximo: ela volta a ser como era.
void desbordar(Sessao& s) {
    for (HWND h : s.janelas) if (IsWindow(h)) {
        if (!noDwm(h, 0, 0xFFFFFFFF /* a cor de fábrica */)) SetWindowRgn(h, nullptr, FALSE);
    }
    s.janelas.clear();
}

// ------------------------------------------------------------------ desenho
SIZE medida(HDC dc, HFONT f, const std::wstring& t) {
    HGDIOBJ a = SelectObject(dc, f);
    RECT r{};
    DrawTextW(dc, t.c_str(), (int)t.size(), &r, DT_CALCRECT | DT_SINGLELINE);
    SelectObject(dc, a);
    return {r.right, r.bottom};
}
int margem(const Sessao& s, const Linha& l) { return px(s, s.v.icones ? l.vista ? 60 : 42 : 28); }  // onde o texto começa
void medir(const Sessao& s, const Linha& l, MEASUREITEMSTRUCT& m) {
    if (l.que == Linha::kSep) { m.itemHeight = px(s, 9); m.itemWidth = px(s, 40); return; }
    HDC dc = GetDC(nullptr);
    const bool titulo = l.que == Linha::kTitulo;
    int w = (titulo ? px(s, 16) : margem(s, l)) + medida(dc, titulo ? s.forte : s.fonte, l.texto).cx + px(s, l.pasta ? 34 : 20);
    if (!l.atalho.empty()) w += px(s, 26) + medida(dc, s.fonte, l.atalho).cx;
    if (l.previa) w += px(s, 14 + l.previa->larg);
    ReleaseDC(nullptr, dc);
    m.itemHeight = l.altura ? l.altura : px(s, s.v.altura);
    m.itemWidth = std::max(0, w - GetSystemMetrics(SM_CXMENUCHECK));  // o Windows soma a largura da marca
}
void escrever(HDC dc, HFONT f, COLORREF c, const std::wstring& t, RECT r, UINT como) {
    HGDIOBJ a = SelectObject(dc, f);
    SetTextColor(dc, c);
    DrawTextW(dc, t.c_str(), (int)t.size(), &r, como | DT_SINGLELINE | DT_VCENTER);
    SelectObject(dc, a);
}
void redondo(HDC dc, float x, float y, float L, float A, float o, COLORREF cor) {
    Gdiplus::Graphics g(dc);
    g.SetSmoothingMode(Gdiplus::SmoothingModeAntiAlias);
    Gdiplus::GraphicsPath p;
    p.AddArc(x, y, o, o, 180, 90); p.AddArc(x + L - o, y, o, o, 270, 90); p.AddArc(x + L - o, y + A - o, o, o, 0, 90); p.AddArc(x, y + A - o, o, o, 90, 90);
    p.CloseFigure();
    Gdiplus::SolidBrush c(Gdiplus::Color(255, GetRValue(cor), GetGValue(cor), GetBValue(cor)));
    g.FillPath(&c, &p);
}
void miniatura(HDC dc, const Sessao& s, const Linha& l, bool anda, COLORREF tinta, int w, int h) {
    const int L = px(s, l.previa->larg), A = std::min(px(s, l.previa->alt), h - 2);
    BITMAPINFO b{};
    b.bmiHeader = {sizeof(BITMAPINFOHEADER), L, -A, 1, 32, BI_RGB, 0, 0, 0, 0, 0};
    uint32_t* p = nullptr;
    HBITMAP m = A > 0 ? CreateDIBSection(dc, &b, DIB_RGB_COLORS, (void**)&p, nullptr, 0) : nullptr;
    if (!m) return;
    const double seg = !anda ? -1 : s.viva == &l ? (GetTickCount64() - s.desde) / 1000. : 0;
    if (l.previa->desenhar(l.comando, p, L, A, seg, tinta)) {
        HDC de = CreateCompatibleDC(dc);
        HGDIOBJ v = SelectObject(de, m);
        GdiFlush();
        AlphaBlend(dc, w - px(s, 10) - L, (h - A) / 2, L, A, de, 0, 0, L, A, {AC_SRC_OVER, 0, 255, AC_SRC_ALPHA});
        SelectObject(de, v);
        DeleteDC(de);
    }
    DeleteObject(m);
}
void desenhar(const Sessao& s, const Linha& l, const DRAWITEMSTRUCT& d) {
    const int w = d.rcItem.right - d.rcItem.left, h = d.rcItem.bottom - d.rcItem.top;
    if (w <= 0 || h <= 0) return;
    // Montado fora da tela: sem piscar ao passar o mouse.
    HDC dc = CreateCompatibleDC(d.hDC);
    HBITMAP b = CreateCompatibleBitmap(d.hDC, w, h);
    if (!dc || !b) { if (dc) DeleteDC(dc); if (b) DeleteObject(b); return; }
    HGDIOBJ velho = SelectObject(dc, b);
    RECT r = {0, 0, w, h};
    FillRect(dc, &r, s.fundo);
    SetBkMode(dc, TRANSPARENT);
    const Visual& v = s.v;
    const bool apagado = d.itemState & (ODS_DISABLED | ODS_GRAYED), sobre = (d.itemState & ODS_SELECTED) && !apagado && l.que == Linha::kItem;
    if (l.que == Linha::kSep) {
        RECT f = {px(s, 12), h / 2, w - px(s, 12), h / 2 + std::max(1, px(s, 1))};
        HBRUSH p = CreateSolidBrush(v.linha);
        FillRect(dc, &f, p);
        DeleteObject(p);
    } else if (l.que == Linha::kTitulo) {
        escrever(dc, s.forte, v.icones == 2 ? corDe(l.grupo, v) : v.fraco, l.texto, {px(s, 14), 0, w, h}, DT_LEFT | DT_NOPREFIX);
    } else {
        if (sobre) redondo(dc, (float)px(s, 5), (float)px(s, 1), w - 2.f * px(s, 5) - 1, h - 2.f * px(s, 1) - 1, (float)px(s, 10), v.sobre);
        const COLORREF t = apagado ? v.fraco : sobre ? v.textoSobre : v.texto;
        const bool visto = l.vista && v.icones;
        const RECT ic = {px(s, visto ? 30 : 12), 0, px(s, visto ? 50 : 32), h};
        if (visto && (d.itemState & ODS_CHECKED)) escrever(dc, s.icones, t, L"\xE73E", {px(s, 9), 0, px(s, 27), h}, DT_CENTER | DT_NOPREFIX);
        const COLORREF ci = apagado ? v.fraco : sobre && luz(v.sobre) > 90 ? v.textoSobre : corDe(l.grupo, v);
        if (l.etiqueta != CLR_INVALID) {
            const int q = px(s, 14), x = px(s, v.icones ? 22 : 16) - q / 2, y = (h - q) / 2;
            const COLORREF c = apagado ? mistura(v.fundo, l.etiqueta, .4) : l.etiqueta, o = mistura(c, v.texto, .35);  // o contorno segura as escuras no fundo escuro
            HGDIOBJ p = SelectObject(dc, CreateSolidBrush(c)), n = SelectObject(dc, CreatePen(PS_SOLID, 1, o));
            RoundRect(dc, x, y, x + q, y + q, px(s, 4), px(s, 4));
            DeleteObject(SelectObject(dc, p));
            DeleteObject(SelectObject(dc, n));
            if (d.itemState & ODS_CHECKED) escrever(dc, s.icones, luz(c) > 140 ? RGB(0, 0, 0) : RGB(255, 255, 255), L"\xE73E", {x - q, 0, x + 2 * q, h}, DT_CENTER | DT_NOPREFIX);
        } else if (!visto && (d.itemState & ODS_CHECKED)) escrever(dc, s.icones, t, L"\xE73E", {px(s, v.icones ? 12 : 8), 0, px(s, v.icones ? 32 : 26), h}, DT_CENTER | DT_NOPREFIX);
        else if (l.figura) {
            BITMAP f{};
            GetObjectW(l.figura, sizeof(f), &f);
            HDC de = CreateCompatibleDC(dc);
            HGDIOBJ a = SelectObject(de, l.figura);
            const int q = px(s, 16), fw = std::min<int>(q, f.bmWidth), fh = std::min<int>(q, f.bmHeight), x = px(s, v.icones ? 22 : 16) - fw / 2, y = (h - fh) / 2;
            if (f.bmBitsPixel == 32) AlphaBlend(dc, x, y, fw, fh, de, 0, 0, f.bmWidth, f.bmHeight, {AC_SRC_OVER, 0, 255, AC_SRC_ALPHA});
            else StretchBlt(dc, x, y, fw, fh, de, 0, 0, f.bmWidth, f.bmHeight, SRCCOPY);
            SelectObject(de, a);
            DeleteDC(de);
        } else if (v.icones && l.marca && !apagado) { const int q = px(s, 20); DrawIconEx(dc, (ic.left + ic.right - q) / 2, (h - q) / 2, l.marca, q, q, 0, nullptr, DI_NORMAL); }
        else if (v.icones && l.alinha) { const int q = px(s, 15); figuras::desenhar(dc, l.alinha, (float)(ic.left + (ic.right - ic.left - q) / 2), (float)((h - q) / 2), (float)q, ci); }
        else if (l.selo && !apagado) {
            const int q = px(s, 20);
            redondo(dc, (float)((ic.left + ic.right - q) / 2), (float)((h - q) / 2), q - 1.f, q - 1.f, (float)px(s, 9), l.corDoSelo);
            escrever(dc, s.miudos, luz(l.corDoSelo) > 140 ? RGB(12, 12, 14) : RGB(255, 255, 255), std::wstring(1, l.icone), ic, DT_CENTER | DT_NOPREFIX);
        } else if (v.icones && l.icone) escrever(dc, s.icones, ci, std::wstring(1, l.icone), ic, DT_CENTER | DT_NOPREFIX);
        escrever(dc, s.fonte, t, l.texto, {margem(s, l), 0, w - px(s, 12), h}, DT_LEFT | (d.itemState & ODS_NOACCEL ? DT_HIDEPREFIX : 0));
        if (!l.atalho.empty()) escrever(dc, s.fonte, sobre ? t : v.fraco, l.atalho, {0, 0, w - px(s, 16), h}, DT_RIGHT | DT_NOPREFIX);
        if (l.previa) miniatura(dc, s, l, sobre, sobre ? t : mistura(v.fundo, v.texto, .75), w, h);
        if (l.pasta) escrever(dc, s.icones, sobre ? t : v.fraco, L"\xE76C", {w - px(s, 30), 0, w - px(s, 10), h}, DT_CENTER | DT_NOPREFIX);
    }
    BitBlt(d.hDC, d.rcItem.left, d.rcItem.top, w, h, dc, 0, 0, SRCCOPY);
    SelectObject(dc, velho);
    DeleteObject(b);
    DeleteDC(dc);
    // A seta do submenu o Windows põe por cima depois, preta. Fora da área dele, ela não sai.
    ExcludeClipRect(d.hDC, d.rcItem.left, d.rcItem.top, d.rcItem.right, d.rcItem.bottom);
}

// Item desenhado perde a letra de atalho do Windows: a sublinhada, ou a primeira.
LRESULT letra(const Sessao& s, HMENU m, wchar_t c) {
    c = (wchar_t)(UINT_PTR)CharUpperW((LPWSTR)(UINT_PTR)c);
    int certos[2] = {-1, -1}, quantos[2] = {0, 0};
    for (int n = GetMenuItemCount(m), i = 0; i < n; i++) {
        MENUITEMINFOW x = {.cbSize = sizeof(x), .fMask = MIIM_DATA | MIIM_STATE};
        if (!GetMenuItemInfoW(m, i, TRUE, &x) || (x.fState & MFS_DISABLED) || !s.vivas.count((const Linha*)x.dwItemData)) continue;
        const std::wstring& t = ((const Linha*)x.dwItemData)->texto;
        const size_t p = t.find(L'&');
        const bool tem = p != std::wstring::npos && p + 1 < t.size();
        if (t.empty() || (wchar_t)(UINT_PTR)CharUpperW((LPWSTR)(UINT_PTR)(tem ? t[p + 1] : t[0])) != c) continue;
        if (!quantos[!tem]++) certos[!tem] = i;
    }
    for (int k : {0, 1}) if (quantos[k]) return MAKELRESULT(certos[k], quantos[k] == 1 ? MNC_EXECUTE : MNC_SELECT);
    return MAKELRESULT(0, MNC_IGNORE);
}

LRESULT CALLBACK doDono(HWND h, UINT msg, WPARAM w, LPARAM l, UINT_PTR, DWORD_PTR) {
    Sessao* s = t_s;
    if (!s) return g_seguir(h, msg, w, l);
    switch (msg) {
        case WM_INITMENUPOPUP: {
            HMENU m = (HMENU)w;
            if (HIWORD(l)) break;  // o menu do canto da janela é do Windows
            if (nosso(*s, m)) return 0;
            // O Premiere acerta os itens agora: ele encontra o menu dele, e só depois nós.
            devolver(*s, m);
            const LRESULT r = g_seguir(h, msg, w, l);
            vestir(*s, m);
            return r;
        }
        case WM_ENTERIDLE: if (w == MSGF_MENU) bordar(*s, (HWND)l); break;
        case WM_UNINITMENUPOPUP: if (nosso(*s, (HMENU)w)) return 0; break;
        case WM_MENUSELECT: if (l && nosso(*s, (HMENU)l)) return 0; break;
        case WM_MEASUREITEM: {
            auto* m = (MEASUREITEMSTRUCT*)l;
            if (m->CtlType == ODT_MENU && s->vivas.count((const Linha*)m->itemData)) { medir(*s, *(const Linha*)m->itemData, *m); return TRUE; }
            break;
        }
        case WM_DRAWITEM: {
            const auto* d = (const DRAWITEMSTRUCT*)l;
            if (d->CtlType == ODT_MENU && s->vivas.count((const Linha*)d->itemData)) { bordar(*s, WindowFromDC(d->hDC)); desenhar(*s, *(const Linha*)d->itemData, *d); return TRUE; }
            break;
        }
        case WM_MENUCHAR: if (s->menus.count((HMENU)l) || nosso(*s, (HMENU)l)) return letra(*s, (HMENU)l, (wchar_t)LOWORD(w)); break;
    }
    return g_seguir(h, msg, w, l);
}

HFONT fonte(int alto, int peso, PCWSTR nome) { return CreateFontW(-alto, 0, 0, 0, peso, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, nome); }
bool temFonte(PCWSTR nome) {
    HDC dc = GetDC(nullptr);
    bool tem = false;
    EnumFontFamiliesW(dc, nome, [](const LOGFONTW*, const TEXTMETRICW*, DWORD, LPARAM p) { *(bool*)p = true; return 0; }, (LPARAM)&tem);
    ReleaseDC(nullptr, dc);
    return tem;
}
void comecar(Sessao& s, HMENU m, HWND dono) {
    s.raiz = m;
    s.dono = dono;
    s.v = lerVisual();
    s.dpi = std::max(96u, GetDpiForWindow(dono));
    static const PCWSTR letras = temFonte(L"Segoe UI Variable Text") ? L"Segoe UI Variable Text" : L"Segoe UI";
    static const PCWSTR desenhos = temFonte(L"Segoe Fluent Icons") ? L"Segoe Fluent Icons" : L"Segoe MDL2 Assets";  // Windows 11 e 10
    s.fonte = fonte(px(s, 13), FW_NORMAL, letras);
    s.forte = fonte(px(s, 12), FW_SEMIBOLD, letras);
    s.icones = fonte(px(s, 14), FW_NORMAL, desenhos);
    s.miudos = fonte(px(s, 13), FW_BOLD, desenhos);
    s.fundo = CreateSolidBrush(s.v.fundo);
}
void terminar(Sessao& s) {
    if (s.relogio) { KillTimer(nullptr, s.relogio); s.relogio = 0; }
    desbordar(s);
    for (HMENU n : s.nossos) if (IsMenu(n)) esvaziar(n);
    while (!s.menus.empty()) devolver(s, s.menus.begin()->first);
    for (HMENU n : s.nossos) DestroyMenu(n);
    for (HGDIOBJ o : {(HGDIOBJ)s.fonte, (HGDIOBJ)s.forte, (HGDIOBJ)s.icones, (HGDIOBJ)s.miudos, (HGDIOBJ)s.fundo}) if (o) DeleteObject(o);
}

template <typename Original>
BOOL mostrar(HMENU m, UINT flags, HWND dono, Original original) {
    EmVoo voo;
    // Quem recebe o comando pela posição leria o item errado: esse menu fica como é.
    MENUINFO info = {.cbSize = sizeof(info), .fMask = MIM_STYLE};
    if (g_fim || t_s || !dono || !IsMenu(m) || GetWindowThreadProcessId(dono, nullptr) != GetCurrentThreadId() || !GetMenuInfo(m, &info) || (info.dwStyle & MNS_NOTIFYBYPOS)) return original(m, flags);
    Sessao s;
    comecar(s, m, dono);
    if (!g_por(dono, doDono, (UINT_PTR)&g_fim, 0)) { terminar(s); return original(m, flags); }
    t_s = &s;
    if (flags & TPM_NONOTIFY) vestirTudo(s, m);  // sem aviso de abertura, tem que ser antes
    const BOOL r = original(m, flags);
    const DWORD erro = GetLastError();
    t_s = nullptr;
    g_tirar(dono, doDono, (UINT_PTR)&g_fim);
    terminar(s);
    SetLastError(erro);
    return r;
}

// ------------------------------------------------------------------ a barra de cima
std::unique_ptr<Sessao> g_barra;  // só a thread da janela principal mexe
HWND g_principal = nullptr;
std::atomic<bool> g_entrou{false};
const UINT kEntrar = RegisterWindowMessageW(L"ThMenusBarra");

void fecharBarra(HWND h) {
    if (!g_barra) return;
    if (t_s == g_barra.get()) t_s = nullptr;
    g_tirar(h, doDono, (UINT_PTR)&g_fim);
    terminar(*g_barra);
    g_barra.reset();
    g_emVoo--;
}
LRESULT CALLBACK daBarra(HWND h, UINT msg, WPARAM w, LPARAM l, UINT_PTR, DWORD_PTR) {
    if (msg == WM_ENTERMENULOOP && !w) {  // com w, é um menu de botão direito
        fecharBarra(h);
        if (!g_fim && !t_s && GetMenu(h)) {
            auto s = std::make_unique<Sessao>();
            comecar(*s, nullptr, h);
            // Aqui nada some nem muda de lugar: a pessoa procura pela posição.
            s->v.organizar = L"normal";
            s->v.esconder = false;
            if (g_por(h, doDono, (UINT_PTR)&g_fim, 0)) { g_barra = std::move(s); t_s = g_barra.get(); g_emVoo++; } else terminar(*s);
        }
    } else if (msg == WM_EXITMENULOOP && !w) {
        // O comando escolhido só chega depois, e já encontra o menu como era.
        const LRESULT r = g_seguir(h, msg, w, l);
        fecharBarra(h);
        return r;
    } else if (msg == WM_NCDESTROY) {
        fecharBarra(h);
        g_tirar(h, daBarra, (UINT_PTR)&g_fim);
        g_principal = nullptr;
    }
    return g_seguir(h, msg, w, l);
}
// Só a thread dona de uma janela pode acompanhar as mensagens dela: o gancho dura o tempo de um recado.
LRESULT CALLBACK naThreadDela(int n, WPARAM w, LPARAM l) {
    const auto* c = (const CWPSTRUCT*)l;
    if (n == HC_ACTION && c->message == kEntrar && c->hwnd == g_principal) {
        if (c->wParam) g_entrou = g_por(c->hwnd, daBarra, (UINT_PTR)&g_fim, 0) != 0;
        else if (!g_barra) g_tirar(c->hwnd, daBarra, (UINT_PTR)&g_fim);
    }
    return CallNextHookEx(nullptr, n, w, l);
}
DWORD g_prazo = 5000;  // o teste encurta
bool acompanhar(HWND h, bool sim) {  // falso: o recado não chegou, porque a janela está ocupada
    const DWORD t = h ? GetWindowThreadProcessId(h, nullptr) : 0;
    HHOOK g = t ? SetWindowsHookExW(WH_CALLWNDPROC, naThreadDela, nullptr, t) : nullptr;
    if (!g) return false;
    DWORD_PTR r;
    g_entrou = false;
    SendMessageTimeoutW(h, kEntrar, sim, 0, SMTO_NORMAL, g_prazo, &r);
    UnhookWindowsHookEx(g);
    return g_entrou;
}
HWND acharPrincipal() {
    HWND h = nullptr;
    EnumWindows([](HWND x, LPARAM l) -> BOOL {
        DWORD p;
        GetWindowThreadProcessId(x, &p);
        if (p != GetCurrentProcessId() || !IsWindowVisible(x) || GetMenuItemCount(GetMenu(x)) < 5) return TRUE;
        *(HWND*)l = x;
        return FALSE;
    }, (LPARAM)&h);
    return h;
}

// TrackPopupMenu e TrackPopupMenuEx acabam os dois aqui, depois dos ganchos de todos os mods.
using Abrir_t = BOOL(WINAPI*)(HMENU, UINT, int, int, HWND, LPTPMPARAMS);
Abrir_t Abrir_Original;
BOOL WINAPI Abrir_Hook(HMENU m, UINT f, int x, int y, HWND h, LPTPMPARAMS p) {
    return mostrar(m, f, h, [&](HMENU n, UINT g) { return Abrir_Original(n, g, x, y, h, p); });
}

bool lerIdiomas() {
    wchar_t exe[1024];
    const DWORD n = GetModuleFileNameW(nullptr, exe, 1024);
    if (!n || n >= 1024) return false;
    std::wstring d(exe, n);
    d.resize(d.rfind(L'\\') + 1);
    d += L"Dictionaries\\";
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return false;
    do {
        const std::wstring i = a.cFileName;
        if (!(a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || i[0] == L'.') continue;
        HANDLE f = CreateFileW((d + i + L"\\zdictionary_PPRO_" + i + L".dat").c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
        if (f == INVALID_HANDLE_VALUE) continue;
        const DWORD t = GetFileSize(f, nullptr);
        std::string b(t < 64u << 20 ? t : 0, 0);
        DWORD lidos = 0;
        ReadFile(f, b.data(), (DWORD)b.size(), &lidos, nullptr);
        CloseHandle(f);
        b.resize(lidos);
        itens::lerIdioma(b, i);
        figuras::lerJanela(b);
        figuras::lerGraficos(b);
        figuras::lerBarra(b);
    } while (FindNextFileW(h, &a));
    FindClose(h);
    return !itens::g_sabe.empty();
}
ULONG_PTR g_gdi = 0;
HANDLE g_procura = nullptr, g_chega = nullptr;
// O mod pode entrar antes de a janela principal aparecer, e ela, abrindo, demora a atender: tenta até entrar.
DWORD WINAPI procurar(void*) {
    do { if (HWND h = acharPrincipal()) { g_principal = h; if (acompanhar(h, true)) break; } } while (WaitForSingleObject(g_chega, 1000) == WAIT_TIMEOUT);
    return 0;
}
}  // namespace

BOOL Wh_ModInit() {
    if (!lerIdiomas()) { Wh_Log(L"menus não encontrados nos dicionários"); return FALSE; }
    itens::nossos();
    figuras::emIngles();
    if (!acharSubclasse()) return FALSE;
    HMODULE w = GetModuleHandleW(L"win32u.dll");
    auto alvo = w ? (Abrir_t)(void*)GetProcAddress(w, "NtUserTrackPopupMenuEx") : nullptr;
    if (!alvo) { Wh_Log(L"este Windows não tem a porta dos menus"); return FALSE; }
    Gdiplus::GdiplusStartupInput i;
    if (Gdiplus::GdiplusStartup(&g_gdi, &i, nullptr) != Gdiplus::Ok) return FALSE;
    if (!WindhawkUtils::SetFunctionHook(alvo, Abrir_Hook, &Abrir_Original)) return FALSE;
    g_chega = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    g_procura = CreateThread(nullptr, 0, procurar, nullptr, 0, nullptr);
    return TRUE;
}
void Wh_ModBeforeUninit() {
    g_fim = true;
    if (g_chega) SetEvent(g_chega);
    if (g_procura) { WaitForSingleObject(g_procura, 6000); CloseHandle(g_procura); g_procura = nullptr; }
    acompanhar(g_principal, false);
}
void Wh_ModUninit() {
    for (int i = 0; i < 100 && g_emVoo; i++) Sleep(10);
    if (g_emVoo) {
        // Um menu aberto ainda usa o nosso código: a DLL fica até o Premiere fechar.
        HMODULE eu;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&g_fim, &eu);
        return;
    }
    Sleep(50);
    figuras::soltar();
    if (g_gdi) Gdiplus::GdiplusShutdown(g_gdi);
}
