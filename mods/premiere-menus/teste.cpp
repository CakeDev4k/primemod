#include <atomic>
// O menu do clipe de verdade (o do Premiere 27), arrumado e desenhado numa imagem: nada aparece na tela.
#define WH_MOD
#include <sstream>
#include <thread>
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include "../premiere-texto-animado/presets.h"
#include "../premiere-texto-animado/previa.h"
#include <stdio.h>
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)
static std::map<std::wstring, std::wstring> g_op;
static std::vector<std::wstring> itensDe(HMENU m) {
    std::vector<std::wstring> r;
    for (int i = 0; i < GetMenuItemCount(m); i++) {
        MENUITEMINFOW x = {.cbSize = sizeof(x), .fMask = MIIM_DATA};
        GetMenuItemInfoW(m, i, TRUE, &x);
        const auto* l = (const Linha*)x.dwItemData;
        r.push_back(!t_s || !t_s->vivas.count(l) ? L"?" : l->que == Linha::kSep ? L"-" : l->texto);
    }
    return r;
}
static bool tem(const std::vector<std::wstring>& v, const wchar_t* t) { return std::find(v.begin(), v.end(), t) != v.end(); }
static HMENU sub(HMENU m, const wchar_t* t) { const auto v = itensDe(m); const auto i = std::find(v.begin(), v.end(), t); return i == v.end() ? nullptr : GetSubMenu(m, (int)(i - v.begin())); }
// Tudo o que o Premiere pode olhar depois: igual antes e depois.
static std::wstring retrato(HMENU m) {
    std::wstring r;
    for (const Item& x : itens::ler(m)) { wchar_t b[200]; swprintf(b, 200, L"|%x %x %u %p %p %p|", x.i.fType, x.i.fState, x.i.wID, x.i.hSubMenu, (void*)x.i.dwItemData, x.i.hbmpItem); r += x.texto + b + (x.i.hSubMenu ? retrato(x.i.hSubMenu) : L""); }
    return r;
}
static int g_abriu = 0; static bool g_viuOriginal = true; static std::wstring g_retrato; static HMENU g_raiz;
static LRESULT CALLBACK premiere(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_INITMENUPOPUP) { g_abriu++; if ((HMENU)w == g_raiz && retrato(g_raiz) != g_retrato) g_viuOriginal = false; }
    return DefWindowProcW(h, m, w, l);
}
static void png(HBITMAP b, const std::wstring& arq) {
    static const CLSID k = {0x557cf406, 0x1a04, 0x11d3, {0x9a, 0x73, 0, 0, 0xf8, 0x1e, 0xf3, 0x2e}};
    Gdiplus::Bitmap(b, nullptr).Save(arq.c_str(), &k, nullptr);
}
// Faz o que o Windows faz: mede, põe em colunas e pede o desenho. Devolve o tamanho.
static SIZE foto(HWND dono, HMENU m, const std::wstring& arq, int sobre) {
    struct P { RECT r; MENUITEMINFOW i; };
    std::vector<P> v; int x = 4, y = 4, w = 0, H = 0; size_t col = 0;
    auto fecha = [&] { for (size_t k = col; k < v.size(); k++) v[k].r.right = v[k].r.left + w; };
    for (int k = 0; k < GetMenuItemCount(m); k++) {
        MENUITEMINFOW i = {.cbSize = sizeof(i), .fMask = MIIM_DATA | MIIM_FTYPE | MIIM_STATE | MIIM_ID};
        GetMenuItemInfoW(m, k, TRUE, &i);
        MEASUREITEMSTRUCT t = {ODT_MENU, 0, i.wID, 0, 0, i.dwItemData};
        CONFERE(SendMessageW(dono, WM_MEASUREITEM, 0, (LPARAM)&t));
        if (i.fType & MFT_MENUBREAK) { fecha(); col = v.size(); x += w; y = 4; w = 0; }
        v.push_back({{x, y, 0, y + (int)t.itemHeight}, i}); y += t.itemHeight; w = std::max<int>(w, t.itemWidth + GetSystemMetrics(SM_CXMENUCHECK)); H = std::max(H, y);
    }
    fecha();
    const SIZE z = {x + w + 4, H + 4};
    HDC t = GetDC(nullptr), dc = CreateCompatibleDC(t); HBITMAP b = CreateCompatibleBitmap(t, z.cx, z.cy); HGDIOBJ a = SelectObject(dc, b);
    RECT r = {0, 0, z.cx, z.cy}; FillRect(dc, &r, t_s->fundo);
    for (size_t k = 0; k < v.size(); k++) {
        SaveDC(dc);
        DRAWITEMSTRUCT d = {ODT_MENU, 0, v[k].i.wID, ODA_DRAWENTIRE, (v[k].i.fState & MFS_DISABLED ? ODS_GRAYED : 0u) | (v[k].i.fState & MFS_CHECKED ? ODS_CHECKED : 0u) | ((int)k == sobre ? ODS_SELECTED : 0u) | ODS_NOACCEL, (HWND)m, dc, v[k].r, v[k].i.dwItemData};
        CONFERE(SendMessageW(dono, WM_DRAWITEM, 0, (LPARAM)&d));
        RestoreDC(dc, -1);
    }
    SelectObject(dc, a); png(b, arq); DeleteObject(b); DeleteDC(dc); ReleaseDC(nullptr, t);
    return z;
}
// O menu do Windows de verdade, numa área de trabalho que ninguém vê.
static struct { HMENU m; HWND dono; std::wstring sai, modo; int passo; bool aviso; HWND raiz; } g_v;
static std::vector<HWND> abertos() {
    std::vector<HWND> r;
    EnumThreadWindows(GetCurrentThreadId(), [](HWND h, LPARAM p) { wchar_t c[20]; GetClassNameW(h, c, 20); if (!wcscmp(c, L"#32768") && IsWindowVisible(h)) ((std::vector<HWND>*)p)->push_back(h); return TRUE; }, (LPARAM)&r);
    return r;
}
static HBITMAP fotoDe(HWND h) {
    RECT r; GetWindowRect(h, &r);
    HDC t = GetDC(nullptr), dc = CreateCompatibleDC(t); HBITMAP b = CreateCompatibleBitmap(t, r.right - r.left, r.bottom - r.top); HGDIOBJ a = SelectObject(dc, b);
    PrintWindow(h, dc, 0);
    SelectObject(dc, a); DeleteDC(dc); ReleaseDC(nullptr, t);
    return b;
}
static void CALLBACK passo(HWND, UINT, UINT_PTR id, DWORD) {
    const auto v = abertos();
    if (v.empty()) return;
    const auto itens = itensDe(g_v.m);
    auto onde = [&](const wchar_t* t) { const auto i = std::find(itens.begin(), itens.end(), t); return i == itens.end() ? -1 : (int)(i - itens.begin()); };
    const int alvo = onde(g_v.modo == L"grupos" ? L"Time" : g_v.modo == L"resumo" ? L"More" : L"Time Interpolation");
    switch (g_v.passo++) {
        case 0: g_v.raiz = v[0]; PostMessageW(v[0], 0x1E5, alvo, 0); PostMessageW(v[0], 0x1E3, 0, 0); break;  // escolhe a pasta e abre
        case 3: {
            CONFERE(v.size() == 2);
            for (HWND h : v) CONFERE(t_s && t_s->janelas.count(h));  // o menu e o submenu, os dois com a borda
            for (HWND h : v) { HRGN g = CreateRectRgn(0, 0, 0, 0); CONFERE((GetWindowRgn(h, g) == COMPLEXREGION) == (g_semDwm && t_s->v.borda != 1)); DeleteObject(g); }
            for (size_t k = 0; k < v.size(); k++) { HBITMAP b = fotoDe(v[k]); png(b, g_v.sai + L"\\real-" + g_v.modo + (v[k] == g_v.raiz ? L"" : L"-dentro") + L".png"); DeleteObject(b); }
            for (HWND h : v) if (h != g_v.raiz) PostMessageW(h, WM_KEYDOWN, VK_LEFT, 0);
            PostMessageW(g_v.dono, WM_KEYDOWN, VK_LEFT, 0); break;
        }
        case 5: PostMessageW(g_v.dono, WM_KEYDOWN, 'N', 0); PostMessageW(g_v.dono, WM_KEYUP, 'N', 0); break;  // Nest..., pela letra
        case 9: CONFERE(g_v.modo == L"grupos"); EndMenu(); break;
    }
}
static void deVerdade() {
    g_v.dono = CreateWindowW(L"th-menus", L"", WS_POPUP | WS_VISIBLE, 100, 100, 10, 10, nullptr, nullptr, nullptr, nullptr);
    SetForegroundWindow(g_v.dono);
    g_abriu = 0;
    for (auto [modo, flags] : {std::pair{L"resumo", TPM_RETURNCMD}, {L"grupos", TPM_RETURNCMD}, {L"colunas", TPM_RETURNCMD}, {L"normal", TPM_RETURNCMD | TPM_NONOTIFY}}) {
        for (MSG q; PeekMessageW(&q, nullptr, WM_KEYFIRST, WM_KEYLAST, PM_REMOVE);) {}  // a tecla que sobrou do menu de antes
        g_op[L"organizar"] = modo; g_v.modo = modo; g_v.passo = 0;
        g_op[L"borda"] = modo == std::wstring(L"resumo") ? L"redonda" : modo == std::wstring(L"grupos") ? L"pouco" : modo == std::wstring(L"colunas") ? L"reta" : L"";
        g_semDwm = modo == std::wstring(L"grupos") || modo == std::wstring(L"colunas");  // dois como no Windows 10
        const UINT_PTR t = SetTimer(nullptr, 0, 60, passo);
        const BOOL r = mostrar(g_v.m, flags, g_v.dono, [&](HMENU m, UINT f) { return TrackPopupMenuEx(m, f, 20, 20, g_v.dono, nullptr); });
        KillTimer(nullptr, t);
        if (modo == std::wstring(L"grupos")) { CONFERE(r == 0); } else { CONFERE(r == 123); if (r != 123) printf("  %ls devolveu %d\n", modo, (int)r); }
        CONFERE(retrato(g_v.m) == g_retrato);
    }
    CONFERE(g_viuOriginal);
    DestroyWindow(g_v.dono);
}
// Um menu com miniaturas, aberto de verdade: a da linha escolhida anda, as outras ficam paradas.
static int g_quadros = 0; static double g_ultimo = -1; static HMENU g_comPrevia;
// Lê a janela do menu o tempo todo, de outra thread, como o olho: a linha da miniatura nunca pode aparecer sem o fundo dela.
static std::atomic<HWND> g_espia{nullptr}; static RECT g_linha{}; static int g_lidas = 0, g_piscou = 0;
static DWORD WINAPI espiar(void*) {
    COLORREF fundo = CLR_INVALID;
    while (HWND h = g_espia) {
        HDC d = GetDC(h), m = CreateCompatibleDC(d); const int w = 6, a = g_linha.bottom - g_linha.top; HBITMAP b = CreateCompatibleBitmap(d, w, a); HGDIOBJ v = SelectObject(m, b);
        BitBlt(m, 0, 0, w, a, d, g_linha.right - 114, g_linha.top, SRCCOPY); const COLORREF c = GetPixel(m, 3, a / 2);
        SelectObject(m, v); DeleteObject(b); DeleteDC(m); ReleaseDC(h, d);
        if (fundo == CLR_INVALID) fundo = c; g_lidas++; g_piscou += c != fundo;
    }
    return 0;
}
static void asPrevias(const std::wstring& sai) {
    static ThPrevia p = {"", previa::kLarg, previa::kAlt, [](UINT c, uint32_t* px, int w, int h, double s, COLORREF t) { if (s > 0) { g_quadros++; g_ultimo = s; } return previa::fazer(c - 500, kPresets[c - 500].pasta == 2, false, px, w, h, s, t); }};
    memcpy(p.marca, kThPrevia, 16); g_comPrevia = CreatePopupMenu(); HMENU m = g_comPrevia;
    for (UINT i = 0; i < 21; i++) { MENUITEMINFOW x = {.cbSize = sizeof(x), .fMask = MIIM_ID | MIIM_STRING | MIIM_DATA, .wID = 500 + i, .dwItemData = (ULONG_PTR)&p, .dwTypeData = (LPWSTR)kPresets[i].nomes[0]}; InsertMenuItemW(m, i, TRUE, &x); }
    MENUITEMINFOW solto = {.cbSize = sizeof(solto), .fMask = MIIM_ID | MIIM_STRING | MIIM_DATA, .wID = 900, .dwItemData = 77, .dwTypeData = (LPWSTR)L"Sem"}; InsertMenuItemW(m, 21, TRUE, &solto);
    g_op = {{L"icones", L"cor"}, {L"tamanho", L"medio"}, {L"organizar", L"normal"}}; const auto era = retrato(m);
    HWND dono = CreateWindowW(L"th-menus", L"", WS_POPUP | WS_VISIBLE, 100, 100, 10, 10, nullptr, nullptr, nullptr, nullptr); SetForegroundWindow(dono);
    static int passos; static std::wstring onde; passos = 0; onde = sai;
    const UINT_PTR t = SetTimer(nullptr, 0, 60, [](HWND, UINT, UINT_PTR, DWORD) {
        const auto v = abertos(); if (v.empty()) return;
        if (passos == 0) PostMessageW(v[0], 0x1E5 /* MN_SELECTITEM */, 4, 0);
        if (passos == 9) { HBITMAP b = fotoDe(v[0]); png(b, onde + L"\\previas.png"); DeleteObject(b); }
        static HANDLE olho;
        if (passos == 3) { GetMenuItemRect(nullptr, g_comPrevia, 4, &g_linha); MapWindowPoints(nullptr, v[0], (POINT*)&g_linha, 2); g_espia = v[0]; olho = CreateThread(nullptr, 0, espiar, nullptr, 0, nullptr); }
        if (passos == 15) { g_espia = nullptr; WaitForSingleObject(olho, 2000); CloseHandle(olho); printf("linha lida %d vezes, sem o fundo em %d\n", g_lidas, g_piscou); CONFERE(g_lidas > 100 && !g_piscou); }
        if (passos == 16) PostMessageW(v[0], 0x1E5, 11, 0);
        if (passos == 18) { CONFERE(t_s && t_s->viva && t_s->viva->comando == 511 && g_ultimo < .3); }  // linha nova: a animação recomeça
        if (passos++ == 20) EndMenu();
    });
    mostrar(m, TPM_RETURNCMD, dono, [&](HMENU n, UINT f) { return TrackPopupMenuEx(n, f, 20, 20, dono, nullptr); });
    KillTimer(nullptr, t); printf("quadros da miniatura: %d em %d ms\n", g_quadros, passos * 60); CONFERE(g_quadros > 12 && retrato(m) == era && !t_s);
    const int ficou = g_quadros; const ULONGLONG a = GetTickCount64(); for (MSG q; GetTickCount64() - a < 150;) { while (PeekMessageW(&q, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&q); Sleep(5); } CONFERE(g_quadros == ficou);
    DestroyMenu(m); DestroyWindow(dono);
}
int main() {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    // Um menu só abre na área de trabalho em que nasceu: o teste inteiro roda na invisível.
    HDESK d = CreateDesktopW((L"th-menus-" + std::to_wstring(GetCurrentProcessId())).c_str(), nullptr, nullptr, 0, GENERIC_ALL, nullptr);
    const bool invisivel = d && SetThreadDesktop(d);
    CloseHandle(CreateThread(nullptr, 0, [](void*) -> DWORD { Sleep(20000); printf("FALHOU: o teste travou\n"); fflush(stdout); TerminateProcess(GetCurrentProcess(), 9); return 0; }, nullptr, 0, nullptr));
    int nargs; PWSTR* args = CommandLineToArgvW(GetCommandLineW(), &nargs);
    const std::wstring sai = args[1];
    static ThApi api = {nullptr, nullptr, [](size_t, const wchar_t* n) { return g_op[n] == L"true" ? 1 : 0; }, [](size_t, const wchar_t* n) { return _wcsdup(g_op[n].c_str()); }, [](wchar_t* p) { free(p); }, [](size_t, const wchar_t*) {}};
    Th_Conectar(&api, 0);
    Gdiplus::GdiplusStartupInput gi; Gdiplus::GdiplusStartup(&g_gdi, &gi, nullptr);
    CONFERE(acharSubclasse());

    // Dicionário de mentira, com as manhas do de verdade.
    itens::lerIdioma("\"$$$/Premiere/Menu/5500/Nest=Nest...\"\n\"$$$/Premiere/Menu/5500/Cut=Cut\"\n\"$$$/Premiere/Menu/5500/Edit/Label=Label\"\n\"$$$/Premiere/Menu/5500/Multi-Camera/Enable=Nada\"\n"
        "\"$$$/Premiere/Menu/5500/RestoreCaptions=Restore Captions from Source Clip#{comment}DVAPR\"\n\"$$$/Premiere/Menu/6100/Copy=NaoEDoClipe\"\n\"$$$/Premiere/Menu/MainMenu/Clip/VideoOptions/FitToFrame=Fit to frame\"\n", L"en_US");
    CONFERE(itens::sabe(L"&Nest...\tCtrl+X") && itens::sabe(L"Nest…")->aninhar && itens::sabe(L"Label")->essencial && !itens::sabe(L"Nada") && !itens::sabe(L"NaoEDoClipe") && itens::sabe(L"Restore Captions from Source Clip") && itens::sabe(L"Fit to frame")->grupo == itens::kImagem);
    itens::g_sabe.clear();
    // Os dicionários do Premiere instalado, quando há um. O caminho vem do teste.ps1.
    if (nargs > 2) for (auto i : {L"en_US", L"pt_BR"}) {
        FILE* f = _wfopen((std::wstring(args[2]) + L"\\" + i + L"\\zdictionary_PPRO_" + i + L".dat").c_str(), L"rb");
        CONFERE(f); if (!f) continue;
        std::string b(8 << 20, 0); b.resize(fread(b.data(), 1, b.size(), f)); fclose(f);
        itens::lerIdioma(b, i); figuras::lerJanela(b); figuras::lerGraficos(b); figuras::lerBarra(b);
    } else { printf("sem Premiere aqui: pulei o menu de verdade\n"); return g_erros; }
    itens::nossos();
    // Os dois idiomas estão instalados: vale o do menu, e não o do último arquivo lido.
    for (auto [nest, quer] : {std::pair{L"Aninhar…", itens::kPortugues}, {L"Nest...", itens::kIngles}}) {
        std::vector<Item> v(5); v[2].texto = nest; itens::arrumar(v, L"resumo", true); CONFERE(itens::g_idioma == quer);
    }
    CONFERE(itens::sabe(L"Aninhar…") && itens::sabe(L"Aninhar…")->aninhar);

    WNDCLASSW c{}; c.lpfnWndProc = premiere; c.lpszClassName = L"th-menus"; RegisterClassW(&c);
    HWND dono = CreateWindowW(L"th-menus", L"", WS_POPUP, 0, 0, 10, 10, nullptr, nullptr, nullptr, nullptr);
    // O menu de um clipe de verdade, item por item. '*' apagado, '+' marcado, '>' submenu.
    HMENU m = CreatePopupMenu(), dentro = CreatePopupMenu(); g_raiz = m;
    for (auto t : {L"Frame Sampling", L"Frame Blending", L"Optical Flow"}) AppendMenuW(dentro, MF_STRING | (t[6] == L'S' ? MF_CHECKED : 0), 900 + GetMenuItemCount(dentro), t);
    std::vector<std::wstring> nomes;
    for (std::wstring t : {L"Cut\tCtrl+X", L"Copy\tCtrl+C", L"*Paste Attributes...", L"Remove Attributes...", L"Clear", L"Ripple Delete", L"-", L"Edit Original", L"*Edit in Adobe Photoshop", L"*License...", L"Replace With After Effects Composition", L"*>Replace With Clip", L"Render and Replace...", L"*Restore Unrendered", L"*Restore Captions from Source Clip", L"*Export As Motion Graphics Template...", L"-",
             L"+Enable", L"*Unlink", L"*Group", L"*Ungroup", L"*Synchronize", L"*Merge Clips...", L"&Nest...", L"Colorir por tipo", L"Duplicar nest", L"Criar null de controle", L"Pausar camadas de ajuste", L"Make Subsequence", L"*>Multi-Camera", L"-", L">Label", L"-", L"Speed/Duration...", L"Scene Edit Detection...", L"-", L"Frame Hold Options...", L"Add Frame Hold", L"Insert Frame Hold Segment", L"Field Options...", L">Time Interpolation",
             L"Scale to Frame Size", L"Fit to frame", L"Fill frame", L"Adjustment Layer", L"-", L"*Link Media...", L"Make Offline...", L"-", L"Rename...", L"Reveal in Project", L"Reveal in Explorer..."}) {
        UINT f = MF_STRING; UINT_PTR id = 100 + GetMenuItemCount(m);
        if (t == L"-") { AppendMenuW(m, MF_SEPARATOR, 0, nullptr); continue; }
        if (t[0] == L'*') { f |= MF_GRAYED; t.erase(0, 1); } else if (t[0] == L'+') { f |= MF_CHECKED; t.erase(0, 1); }
        if (t[0] == L'>') { f |= MF_POPUP; t.erase(0, 1); if (t == L"Time Interpolation") id = (UINT_PTR)dentro; else { HMENU q = CreatePopupMenu(); AppendMenuW(q, MF_STRING, 950, L"Violet"); id = (UINT_PTR)q; } }
        AppendMenuW(m, f, id, t.c_str());
        CONFERE(itens::sabe(t)); if (!itens::sabe(t)) wprintf(L"  sem icone: %ls\n", t.c_str());
        if (!(f & MF_GRAYED)) { std::wstring n; for (wchar_t k : t) { if (k == L'\t') break; n += k; } nomes.push_back(n); }
    }
    // Um dado do Premiere no item, que tem que voltar.
    { MENUITEMINFOW i = {.cbSize = sizeof(i), .fMask = MIIM_DATA}; i.dwItemData = 0x1234; SetMenuItemInfoW(m, 4, TRUE, &i); }
    g_retrato = retrato(m);

    // Abre como o Windows: o aviso, e o que o teste quiser olhar. Depois confere que tudo voltou.
    auto abre = [&](auto olha, UINT flags = TPM_RETURNCMD) {
        g_abriu = 0;
        const BOOL r = mostrar(m, flags, dono, [&](HMENU n, UINT) { if (!(flags & TPM_NONOTIFY)) SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)n, 0); olha(); return 123; });
        CONFERE(r == 123 && !t_s && g_viuOriginal && retrato(m) == g_retrato);
    };
    // Nada do que dava para usar se perde, em nenhum modo: conta os itens de verdade, em todos os níveis.
    auto todos = [&] {
        std::vector<std::wstring> r;
        auto anda = [&](auto&& eu, HMENU n) -> void { const auto v = itensDe(n); for (size_t k = 0; k < v.size(); k++) { HMENU d = GetSubMenu(n, (int)k); if (d && nosso(*t_s, d)) eu(eu, d); else if (GetMenuItemID(n, (int)k) || d) if (v[k] != L"-") r.push_back(v[k]); } };
        anda(anda, m); std::sort(r.begin(), r.end()); return r;
    };
    auto querTodos = nomes; std::sort(querTodos.begin(), querTodos.end());
    g_op = {{L"esconder", L"true"}, {L"icones", L"cor"}, {L"tamanho", L"medio"}};
    for (auto modo : {L"normal", L"resumo", L"grupos", L"colunas"}) {
        g_op[L"organizar"] = modo;
        abre([&] {
            CONFERE(todos() == querTodos && g_abriu == 1);
            const auto v = itensDe(m); const std::wstring o = modo;
            CONFERE(v.front() != L"-" && v.back() != L"-"); for (size_t k = 1; k < v.size(); k++) CONFERE(v[k] != L"-" || v[k - 1] != L"-");
            if (o == L"resumo") { CONFERE(v.size() < 22 && tem(v, L"Cut") && tem(v, L"&Nest...") && tem(v, L"Label") && !tem(v, L"Edit Original") && tem(itensDe(sub(m, L"More")), L"Edit Original") && itensDe(sub(m, L"PrimeMod")).size() == 4); foto(dono, sub(m, L"More"), sai + L"\\mais.png", 2); }
            if (o == L"grupos") { CONFERE(v.size() < 14 && tem(itensDe(sub(m, L"Time")), L"Speed/Duration...") && tem(itensDe(sub(m, L"Media")), L"Edit Original")); foto(dono, sub(m, L"Time"), sai + L"\\tempo.png", 0); }
            const SIZE z = foto(dono, m, sai + L"\\" + modo + L".png", 1);
            const double e = t_s->dpi / 96.;
            if (o == L"colunas") CONFERE(z.cy / e < 520 && tem(v, L"Edit") && tem(v, L"PrimeMod"));
            // Um submenu do Premiere se veste ao abrir, e outra vez se abrir de novo.
            for (int k = 0; k < 2; k++) { SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)dentro, 0); CONFERE(itensDe(dentro).size() == 3 && itensDe(dentro)[1] == L"Frame Blending"); }
            // Aviso sobre uma pasta nossa não chega ao Premiere.
            if (!t_s->nossos.empty()) { const int n = g_abriu; SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)t_s->nossos[0], 0); CONFERE(g_abriu == n); }
        });
    }
    // Teclado: a letra sublinhada escolhe; repetida, anda; sem dono, nada.
    g_op[L"organizar"] = L"resumo";
    abre([&] {
        const auto v = itensDe(m); auto tecla = [&](wchar_t k) { return SendMessageW(dono, WM_MENUCHAR, MAKEWPARAM(k, MF_POPUP), (LPARAM)m); };
        LRESULT r = tecla(L'n'); CONFERE(HIWORD(r) == MNC_EXECUTE && v[LOWORD(r)] == L"&Nest...");
        r = tecla(L'c'); CONFERE(HIWORD(r) == MNC_SELECT && v[LOWORD(r)] == L"Cut"); CONFERE(HIWORD(tecla(L'9')) == MNC_IGNORE);
    });
    // Sem aviso de abertura, tudo já sai pronto. Sem esconder, os apagados ficam. Outros visuais.
    abre([&] { CONFERE(itensDe(dentro).size() == 3 && itensDe(dentro)[0] == L"Frame Sampling"); }, TPM_RETURNCMD | TPM_NONOTIFY);
    g_op = {{L"organizar", L"normal"}, {L"esconder", L"false"}, {L"icones", L"cinza"}, {L"tamanho", L"compacto"}};
    abre([&] { CONFERE(tem(itensDe(m), L"Unlink")); foto(dono, m, sai + L"\\compacto.png", 1); });
    g_op = {{L"organizar", L"resumo"}, {L"esconder", L"true"}, {L"icones", L"nao"}, {L"tamanho", L"folgado"}, {L"fundo", L"#F4F4F5"}, {L"destaque", L"#E5484D"}};
    abre([&] { foto(dono, m, sai + L"\\claro.png", 1); });
    // Menu dentro de menu, menu por posição e mod desligando: passam direto.
    abre([&] { const auto v = itensDe(m); mostrar(dentro, 0, dono, [&](HMENU, UINT) { CONFERE(itensDe(dentro)[0] == L"?"); return 0; }); CONFERE(itensDe(m) == v); });
    MENUINFO i = {.cbSize = sizeof(i), .fMask = MIM_STYLE, .dwStyle = MNS_NOTIFYBYPOS}; SetMenuInfo(m, &i);
    mostrar(m, 0, dono, [&](HMENU, UINT) { CONFERE(!t_s); return 0; }); i.dwStyle = 0; SetMenuInfo(m, &i);
    // Um menu qualquer só muda de roupa, e nada some dele.
    HMENU p = CreatePopupMenu(); AppendMenuW(p, MF_STRING, 1, L"Paste"); AppendMenuW(p, MF_GRAYED, 2, L"Outro"); AppendMenuW(p, MF_OWNERDRAW, 3, (LPCWSTR)77);
    mostrar(p, 0, dono, [&](HMENU, UINT) { SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)p, 0); const auto v = itensDe(p); CONFERE(v.size() == 3 && v[1] == L"Outro" && v[2] == L"?"); return 0; });
    // As cores das etiquetas: vêm das preferências do Premiere, só nas dezesseis do fim, e a escolhida leva a marca por cima.
    { const auto e = lerEtiquetas("<BE.Prefs.LabelColors.1>255\n</BE.Prefs.LabelColors.1>\n<BE.Prefs.LabelColors.10>65280\n<BE.Prefs.LabelColors.2>x"); const Etiquetas f;
      CONFERE(e.c[1] == RGB(255, 0, 0) && e.c[10] == RGB(0, 255, 0) && e.c[0] == f.c[0] && e.c[2] == f.c[2]); }
    for (const bool grupo : {false, true}) for (const int quantas : {16, 15}) {
        g_op = {{L"icones", L"cor"}, {L"tamanho", L"medio"}, {L"organizar", L"resumo"}};
        HMENU q = CreatePopupMenu(), et = CreatePopupMenu();
        if (grupo) { AppendMenuW(et, MF_STRING, 7, L"Select Label Group"); AppendMenuW(et, MF_SEPARATOR, 0, nullptr); }
        for (int k = 0; k < quantas; k++) AppendMenuW(et, MF_STRING | (k == 5 ? MF_CHECKED : 0), 100 + k * 3, (L"Cor " + std::to_wstring(k)).c_str());
        AppendMenuW(q, MF_STRING, 1, L"Paste"); AppendMenuW(q, MF_POPUP, (UINT_PTR)et, L"Label");
        const auto era = retrato(q);
        mostrar(q, 0, dono, [&](HMENU, UINT) {
            SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)q, 0); SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)et, 0);
            int com = 0; COLORREF ultima = 0;
            for (const Item& x : itens::ler(et)) if (const auto* l = (const Linha*)x.i.dwItemData; l->etiqueta != CLR_INVALID) { com++; ultima = l->etiqueta; }
            CONFERE(com == (quantas == 16 ? 16 : 0) && (!com || ultima == etiquetas().c[15]));
            if (com) foto(dono, et, sai + (grupo ? L"\\etiquetas-grupo.png" : L"\\etiquetas.png"), 3);
            return 0; });
        CONFERE(retrato(q) == era); DestroyMenu(q);
    }
    // O Window: painéis com ícone e o visto numa coluna própria; as extensões com a figura da pasta delas, ou um símbolo.
    {
        const std::wstring p = sai + L"\\extensoes\\", q = p + L"com.teste\\";
        for (const auto& d : {p, q, q + L"CSXS", q + L"janela"}) CreateDirectoryW(d.c_str(), nullptr);
        auto grava = [](const std::wstring& a, const std::string& b) { HANDLE h = CreateFileW(a.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr); DWORD n; WriteFile(h, b.data(), (DWORD)b.size(), &n, nullptr); CloseHandle(h); };
        grava(q + L"janela\\icone.ico", "x");
        grava(q + L"CSXS\\manifest.xml", "<Menu>Minha Extensão</Menu><Icon Type=\"DarkNormal\">../../fora.png</Icon><Menu>Outra</Menu>");
        std::unordered_map<std::wstring, std::wstring> r;
        figuras::lerPasta(p, r);
        CONFERE(r.size() == 2 && r[L"Minha Extensão"] == q + L"janela\\icone.ico" && r[L"Outra"] == q + L"janela\\icone.ico");
        CONFERE(!figuras::abrir(q + L"janela\\icone.ico", 18) && !figuras::abrir(q + L"nada.png", 18));
        CONFERE(figuras::simbolo(L"Cut Prime").nossa && figuras::simbolo(L"Cut Prime").letra == 0xE8C6 && figuras::simbolo(L"Desconhecida").letra == figuras::kPeca && !figuras::simbolo(L"Copy Pasta").nossa);
        CONFERE(figuras::alinha(L"Left") == 'e' && figuras::alinha(L"&Base") == 'b' && !figuras::alinha(L"Cut"));
        figuras::lerJanela("\"$$$/Premiere/Menu/MainMenu/Window/Extensions=Extensions\"\n\"$$$/Premiere/Handlers/Effects/Effects=Effects#{comment}x\"\n\"$$$/Premiere/Handlers/Info/Info=Info\"\n\"$$$/Premiere/Handlers/Tools/Tools=Tools\"\n\"$$$/Premiere/Handlers/History/History=History\"\n\"$$$/Premiere/Libraries/UIF/Projects=Projects\"\n");
        figuras::emIngles();
        CONFERE(figuras::g_janela.count(L"Effects") && figuras::g_extensoes.count(L"Extensions"));
        // Todo símbolo existe na fonte do Windows: um que falte sai como um quadrado.
        HDC dc = GetDC(nullptr); HFONT f = fonte(14, FW_NORMAL, L"Segoe Fluent Icons"); HGDIOBJ era = SelectObject(dc, f);
        auto naFonte = [&](wchar_t c) { WORD g; GetGlyphIndicesW(dc, &c, 1, &g, GGI_MARK_NONEXISTING_GLYPHS); if (g == 0xFFFF) printf("sem desenho: %x\n", c); CONFERE(g != 0xFFFF); };
        if (temFonte(L"Segoe Fluent Icons")) { for (const auto& x : figuras::kPaineis) naFonte(x.i.letra); for (const auto& x : figuras::kEmIngles) naFonte(x.i.letra); for (const auto& x : figuras::kConhecidas) naFonte(x.letra); for (const auto& x : figuras::kBarra) naFonte(x.i.letra); for (const auto& x : figuras::kGraficos) if (x.i.letra) naFonte(x.i.letra); naFonte(figuras::kPainel); naFonte(figuras::kPeca); }
        SelectObject(dc, era); DeleteObject(f); ReleaseDC(nullptr, dc);
        for (const wchar_t* icones : {L"cor", L"cinza", L"nao"}) {
            g_op = {{L"icones", icones}, {L"tamanho", L"medio"}, {L"organizar", L"normal"}, {L"esconder", L"false"}};
            HMENU w = CreatePopupMenu(), ex = CreatePopupMenu(), cl = CreatePopupMenu(), al = CreatePopupMenu();
            for (auto t : {L"Animation Composer", L"AutoPrime", L"Copy Pasta", L"Cut Prime", L"Drevu", L"Frey", L"Grid Maker", L"JotNotes", L"KPrime", L"KPrime Settings", L"Magic Bullet Colorista V", L"PrimeChat (beta)", L"PrimeDrop", L"PrimeLevel", L"PrimeMod", L"PrimeNotes", L"PrimeSearch", L"PrimeSFX", L"PrimeTrack (beta)", L"PrimeTune", L"Red Giant Universe Dashboard", L"Film Impact Dashboard", L"Qualquer Outra"})
                AppendMenuW(ex, MF_STRING | (!wcscmp(t, L"PrimeMod") || !wcscmp(t, L"PrimeSearch") ? MF_CHECKED : 0), 1, t);
            for (auto t : {L"Mode", L"Workspaces", L"Extensions", L"Adobe Stock", L"AI Assistant (beta)", L"Audio Clip Mixer", L"Audio Meters", L"Color Controls", L"Effect Controls\tShift+5", L"Effects\tShift+7", L"Essential Sound", L"Frame.io", L"Graphics Templates", L"History", L"Info", L"Libraries", L"Markers", L"Media Browser\tShift+8", L"Program Monitor", L"Projects", L"Properties", L"Sequence Index", L"Text", L"Timecode", L"Timelines", L"Tools", L"Video Scopes", L"Painel Novo"})
                if (!wcscmp(t, L"Extensions")) AppendMenuW(w, MF_POPUP, (UINT_PTR)ex, t); else AppendMenuW(w, MF_STRING | (wcsstr(t, L"Effect") ? MF_CHECKED : 0) | (!wcscmp(t, L"Color Controls") ? MF_GRAYED : 0), 1, t);
            for (auto t : {L"Center in Frame", L"-", L"Left", L"Horizontal Center", L"Right", L"-", L"Top", L"Vertical Center", L"Bottom", L"-", L"Distribute Horizontally", L"Distribute Vertically"}) AppendMenuW(al, *t == L'-' ? MF_SEPARATOR : MF_STRING, 1, *t == L'-' ? nullptr : t);
            AppendMenuW(cl, MF_STRING, 1, L"Cut"); AppendMenuW(cl, MF_POPUP, (UINT_PTR)al, L"Align and Distribute");
            const auto antes = retrato(w) + retrato(cl); const std::wstring fim = std::wstring(L"-") + icones + L".png";
            auto linhaDe = [&](HMENU h, int k) { MENUITEMINFOW x = {.cbSize = sizeof(x), .fMask = MIIM_DATA}; GetMenuItemInfoW(h, k, TRUE, &x); return (const Linha*)x.dwItemData; };
            mostrar(w, 0, dono, [&](HMENU, UINT) {
                SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)w, 0); SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)ex, 0);
                CONFERE(linhaDe(w, 3)->vista && linhaDe(w, 9)->icone == 0xE945 && linhaDe(w, 27)->icone == figuras::kPainel && linhaDe(ex, 3)->icone == 0xE8C6 && linhaDe(ex, 22)->icone == figuras::kPeca);
                foto(dono, w, sai + L"\\window" + fim, 8); foto(dono, ex, sai + L"\\extensoes" + fim, 4); return 0; });
            mostrar(cl, 0, dono, [&](HMENU, UINT) {
                SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)cl, 0); SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)al, 0);
                CONFERE(linhaDe(al, 2)->alinha == 'e' && linhaDe(al, 11)->alinha == 'v' && !linhaDe(al, 2)->vista && linhaDe(cl, 1)->alinha == 'e' && !linhaDe(cl, 0)->alinha);
                foto(dono, al, sai + L"\\alinhar" + fim, 3); return 0; });
            CONFERE(retrato(w) + retrato(cl) == antes); DestroyMenu(w); DestroyMenu(cl);
        }
        // O botão direito num texto, no monitor: os de alinhar são os do Premiere.
        g_op = {{L"icones", L"cinza"}, {L"tamanho", L"medio"}, {L"organizar", L"resumo"}, {L"esconder", L"true"}};
        HMENU mo = CreatePopupMenu(), av = CreatePopupMenu(), nu = CreatePopupMenu(), fo = CreatePopupMenu();
        for (auto t : {L"Left", L"Center Horizontally", L"Right", L"Top", L"Center Vertically", L"Bottom"}) AppendMenuW(av, MF_STRING, 1, t);
        for (auto t : {L"Nudge Left by 1", L"Nudge Right by 1", L"Nudge Up by 5", L"Nudge Down by 5"}) AppendMenuW(nu, MF_STRING, 1, t);
        for (auto t : {L"Increase Font Size by 1", L"Decrease Font Size by 5"}) AppendMenuW(fo, MF_STRING, 1, t);
        for (auto t : {L"Edit Properties", L"-", L"Cut\tCtrl+X", L"Copy\tCtrl+C", L"Clear", L"Duplicate", L"-"}) AppendMenuW(mo, *t == L'-' ? MF_SEPARATOR : MF_STRING, 1, *t == L'-' ? nullptr : t);
        AppendMenuW(mo, MF_POPUP, (UINT_PTR)av, L"Align to Video Frame"); AppendMenuW(mo, MF_SEPARATOR, 0, nullptr); AppendMenuW(mo, MF_POPUP, (UINT_PTR)nu, L"Nudge"); AppendMenuW(mo, MF_POPUP, (UINT_PTR)fo, L"Font Size");
        const auto antesM = retrato(mo);
        mostrar(mo, 0, dono, [&](HMENU, UINT) {
            for (HMENU h : {mo, av, nu, fo}) {
                SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)h, 0);
                for (int k = 0; k < GetMenuItemCount(h); k++) { MENUITEMINFOW x = {.cbSize = sizeof(x), .fMask = MIIM_DATA}; GetMenuItemInfoW(h, k, TRUE, &x); const auto* l = (const Linha*)x.dwItemData; CONFERE(l->que == Linha::kSep || l->icone || l->alinha); }
            }
            foto(dono, mo, sai + L"\\monitor.png", 7); foto(dono, av, sai + L"\\monitor-alinhar.png", 1); foto(dono, nu, sai + L"\\monitor-mover.png", 1); foto(dono, fo, sai + L"\\monitor-letra.png", 1); return 0; });
        CONFERE(retrato(mo) == antesM); DestroyMenu(mo);
        g_op = {{L"icones", L"cor"}, {L"tamanho", L"medio"}, {L"organizar", L"resumo"}};
    }
    // Abrir mil vezes não deixa resto.
    const DWORD g0 = GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS), u0 = GetGuiResources(GetCurrentProcess(), GR_USEROBJECTS); const auto t0 = GetTickCount64();
    for (int k = 0; k < 1000; k++) mostrar(m, 0, dono, [&](HMENU, UINT) { SendMessageW(dono, WM_INITMENUPOPUP, (WPARAM)m, 0); return 0; });
    CONFERE(GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS) <= g0 + 2 && GetGuiResources(GetCurrentProcess(), GR_USEROBJECTS) <= u0 + 2 && retrato(m) == g_retrato);
    printf("%.2f ms para arrumar o menu\n", (GetTickCount64() - t0) / 1000.);
    g_op = {{L"esconder", L"true"}, {L"icones", L"cor"}, {L"tamanho", L"medio"}}; g_v.m = m; g_v.sai = sai;
    if (invisivel) deVerdade(); else printf("sem área de trabalho invisível: pulei o menu de verdade\n");
    // A barra de cima: com o menu do Windows de verdade, aberto pelo teclado e escolhido pela letra.
    if (invisivel) {
        g_op = {{L"organizar", L"resumo"}, {L"esconder", L"true"}, {L"icones", L"cor"}, {L"tamanho", L"medio"}};
        HMENU barra = CreateMenu(), et = CreatePopupMenu(); static HMENU jan; jan = CreatePopupMenu();
        for (int k = 0; k < 16; k++) AppendMenuW(et, MF_STRING, 300 + k, (L"Cor " + std::to_wstring(k)).c_str());
        AppendMenuW(jan, MF_STRING, 501, L"Cut\tCtrl+X"); AppendMenuW(jan, MF_POPUP, (UINT_PTR)et, L"Label"); AppendMenuW(jan, MF_SEPARATOR, 0, nullptr); AppendMenuW(jan, MF_GRAYED, 502, L"Apagado");
        for (int k = 0; k < 42; k++) AppendMenuW(jan, MF_STRING | (k == 3 ? MF_CHECKED : 0), 510 + k, (L"Painel " + std::to_wstring(k)).c_str());
        AppendMenuW(jan, MF_STRING, 599, L"&Zebra");
        for (auto t : {L"&File", L"&Edit", L"&Clip", L"&Sequence", L"&Window"}) AppendMenuW(barra, MF_POPUP, (UINT_PTR)(t[1] == L'W' ? jan : CreatePopupMenu()), t);
        static int veio = 0, passos = 0; static std::wstring onde, era; onde = sai; era = retrato(barra); static HMENU daBarraM; daBarraM = barra;
        static WNDPROC p0 = premiere;
        WNDCLASSW cb{}; cb.lpszClassName = L"th-menus-barra"; cb.lpfnWndProc = [](HWND h, UINT q, WPARAM w, LPARAM l) -> LRESULT { if (q == WM_COMMAND) { veio = LOWORD(w); CONFERE(retrato(daBarraM) == era); } return p0(h, q, w, l); };
        RegisterClassW(&cb);
        HWND j = CreateWindowW(L"th-menus-barra", L"", WS_OVERLAPPEDWINDOW | WS_VISIBLE, 50, 50, 600, 300, nullptr, barra, nullptr, nullptr);
        SetForegroundWindow(j);
        CONFERE(acharPrincipal() == j); g_principal = j; acompanhar(j, true);
        for (MSG q; PeekMessageW(&q, nullptr, WM_KEYFIRST, WM_KEYLAST, PM_REMOVE);) {}
        const UINT_PTR t = SetTimer(nullptr, 0, 80, [](HWND, UINT, UINT_PTR, DWORD) {
            const auto v = abertos(); if (v.empty()) return;
            if (passos++ == 2) {
                RECT r; GetWindowRect(v[0], &r); MONITORINFO mi = {.cbSize = sizeof(mi)}; GetMonitorInfoW(MonitorFromWindow(v[0], MONITOR_DEFAULTTONEAREST), &mi);
                CONFERE(t_s && t_s == g_barra.get() && t_s->janelas.count(v[0]) && tem(itensDe(jan), L"Apagado") && itensDe(jan).size() == 47);
                if (GetSystemMetrics(SM_CYSCREEN) >= 1000 * (int)t_s->dpi / 96) CONFERE(r.bottom - r.top <= mi.rcWork.bottom - mi.rcWork.top);
                HBITMAP b = fotoDe(v[0]); png(b, onde + L"\\barra.png"); DeleteObject(b);
                PostMessageW(g_principal, WM_KEYDOWN, 'Z', 0); PostMessageW(g_principal, WM_KEYUP, 'Z', 0);
            } else if (passos > 12) { CONFERE(!"a letra não escolheu"); EndMenu(); }
        });
        SendMessageW(j, WM_SYSCOMMAND, SC_KEYMENU, 'w');
        KillTimer(nullptr, t);
        for (MSG q; PeekMessageW(&q, nullptr, 0, 0, PM_REMOVE);) DispatchMessageW(&q);
        CONFERE(passos > 2 && veio == 599 && !t_s && !g_barra && !g_emVoo && retrato(barra) == era);
        // Um menu de botão direito na mesma janela não passa por aqui, e depois de sair nada mais muda.
        SendMessageW(j, WM_ENTERMENULOOP, TRUE, 0); CONFERE(!g_barra); SendMessageW(j, WM_EXITMENULOOP, TRUE, 0);
        // Os menus da barra, item por item: nenhum fica sem figura.
        g_op = {{L"icones", L"cinza"}, {L"tamanho", L"medio"}};
        acompanhar(j, true); SendMessageW(j, WM_ENTERMENULOOP, FALSE, 0); CONFERE(!!g_barra);
        for (auto [nome, itensDele] : {
                 std::pair{L"file", L"New|Open Project...\tCtrl+O|Open Production...|Open Team Project...|Open Recent|-|Close\tCtrl+W|Close Project\tCtrl+Shift+W|Close Production|Close All Projects|Close All Other Projects|Refresh All Projects|Save\tCtrl+S|Save As...\tCtrl+Shift+S|Save a Copy...|Save as Template...|Save All|Revert|-|Link Media...|Make Offline...|-|Adobe Dynamic Link|-|Import from Media Browser|Import...\tCtrl+I|Import Recent File|Import Web and Mobile Projects|Create in Adobe Firefly...|Brainstorm in Adobe Firefly Boards...|Search Adobe Stock...|-|Export|-|Get Media File Properties for|-|Project Settings|Production Settings|-|Project Manager...|-|Exit\tCtrl+Q"},
                 std::pair{L"edit", L"Undo|Redo|-|Cut|Copy|Paste|Paste Insert|Paste Attributes...|Remove Attributes...|Clear|Ripple Delete|-|Duplicate|Select All|Select All Matching|Deselect All|-|Find...|Find Next|-|Label|Edit Original|Edit in Adobe Audition|Edit in Adobe Photoshop|-|Keyboard Shortcuts...|Preferences"},
                 std::pair{L"sequence", L"Sequence Settings...|-|Render Effects In to Out|Render In to Out|Render Selection|Render Audio|Delete Render Files|Delete Render Files In to Out|-|Match Frame|Reverse Match Frame|Add Edit|Add Edit to All Tracks|Trim Edit|-|Extend Selected Edit to Playhead|-|Apply Video Transition|Apply Audio Transition|Apply Default Transitions to Selection|-|Lift|Extract|-|Zoom In|Zoom Out|Close Gap|Go to Gap|-|Snap in Timeline|Linked Selection|Selection Follows Playhead|Show Through Edits|-|Normalize Mix Track...|Make Subsequence|Auto Reframe Sequence...|Simplify Sequence...|-|Add Tracks...|Delete Tracks...|Captions"},
                 std::pair{L"markers", L"Mark In|Mark Out|Mark Clip|Mark Selection|Mark Split|-|Go to In|Go to Out|Go to Split|-|Clear In|Clear Out|Clear In and Out|-|Add Marker|Go to Next Marker|Go to Previous Marker|Clear Selected Marker|Clear Markers|Edit Marker...|-|Add Chapter Marker...|Add Flash Cue Marker...|-|Ripple Sequence Markers|Copy Paste Includes Sequence Markers"},
                 std::pair{L"view", L"Playback Resolution|Paused Resolution|High Quality Playback|Display Mode|Magnification|-|Show Rulers|Show Guides|Lock Guides|Add Guide...|Clear Guides|Snap in Program Monitor|Guide Templates"},
                 std::pair{L"help", L"Premiere Help...|Premiere In-App Tutorials...|Premiere Online Tutorials...|-|Provide Feedback...|-|System Compatibility Report...|Keyboard...|Reveal Log Files...|-|About Premiere..."},
             }) {
            HMENU h = CreatePopupMenu(); std::wstringstream ss(itensDele); int k = 0;
            for (std::wstring t; std::getline(ss, t, L'|');) AppendMenuW(h, t == L"-" ? MF_SEPARATOR : MF_STRING, 1, t == L"-" ? nullptr : t.c_str());
            SendMessageW(j, WM_INITMENUPOPUP, (WPARAM)h, 0);
            for (; k < GetMenuItemCount(h); k++) { MENUITEMINFOW q = {.cbSize = sizeof(q), .fMask = MIIM_DATA}; GetMenuItemInfoW(h, k, TRUE, &q); const auto* l = (const Linha*)q.dwItemData; if (l && l->que == Linha::kItem && !l->icone && !l->alinha) { printf("sem figura: %ls > %ls\n", nome, l->texto.c_str()); g_erros++; } }
            foto(j, h, sai + L"\\barra-" + nome + L".png", 1);
        }
        SendMessageW(j, WM_EXITMENULOOP, FALSE, 0);
        acompanhar(j, false); SendMessageW(j, WM_ENTERMENULOOP, FALSE, 0); CONFERE(!g_barra && !t_s);
        // O Premiere abrindo pode passar do prazo do primeiro recado: tenta de novo até entrar.
        g_principal = nullptr; g_prazo = 50; g_chega = CreateEventW(nullptr, TRUE, FALSE, nullptr);
        { const DWORD eu = GetCurrentThreadId(); std::thread p([&] { SetThreadDesktop(GetThreadDesktop(eu)); procurar(nullptr); });
          Sleep(400);  // a janela não atende
          for (int k = 0; k < 250 && WaitForSingleObject(p.native_handle(), 10) == WAIT_TIMEOUT; k++) for (MSG q; PeekMessageW(&q, nullptr, 0, 0, PM_REMOVE);) DispatchMessageW(&q);
          SetEvent(g_chega); p.join(); CloseHandle(g_chega); g_chega = nullptr; g_prazo = 5000; }
        CONFERE(g_principal == j); SendMessageW(j, WM_ENTERMENULOOP, FALSE, 0); CONFERE(!!g_barra); DestroyWindow(j); CONFERE(!g_barra && !t_s && !g_principal && !g_emVoo);
    }
    asPrevias(sai);
    g_fim = true; mostrar(m, 0, dono, [&](HMENU, UINT) { CONFERE(!t_s); return 0; });
    CONFERE(GetProcAddress(LoadLibraryW(L"win32u.dll"), "NtUserTrackPopupMenuEx"));
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
