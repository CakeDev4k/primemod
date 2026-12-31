// O mod contra uma janela de verdade (fora da tela): depois de cada roteiro, a
// fila do Windows com o mod tem de ser idêntica à fila sem ele.
#define WH_EDITING
#include "mod.cpp"

#include <cstdio>
#include <cstdlib>
#include <functional>
#include <vector>

static HWND g_raiz, g_h;
static std::function<void()> g_roteiro;
static std::vector<int> g_giros;
static int g_pedidosPorGiro = 300;
static void Pedir(int l, int t, int r, int b, BOOL e = FALSE);
static LRESULT CALLBACK Proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_MOUSEWHEEL) {
        g_giros.push_back(GET_WHEEL_DELTA_WPARAM(w));
        for (int i = 0; i < g_pedidosPorGiro; i++) Pedir(0, 0, 1, 1, FALSE);
        return 0;
    }
    if (m == WM_APP) {
        g_roteiro();
        return 0;
    }
    if (m == WM_PAINT) {
        PAINTSTRUCT p;
        BeginPaint_Hook(h, &p);
        EndPaint(h, &p);
        return 0;
    }
    return DefWindowProcW(h, m, w, l);
}
static void Pedir(int l, int t, int r, int b, BOOL e) {
    RECT x{l, t, r, b};
    InvalidateRect_Hook(g_h, &x, e);
}
static void Enxurrada() {
    for (int i = 0; i < 40; i++) Pedir(0, 0, 1, 1);
}
static HRGN Rodar(LONG modo, const std::function<void()>& f) {
    ShowWindow(g_h, SW_SHOWNA);
    SetWindowPos(g_h, nullptr, 0, 0, 400, 300, SWP_NOZORDER | SWP_NOACTIVATE);
    ValidateRect(g_h, nullptr);
    g_painel->modo = modo;
    g_roteiro = f;
    MSG m{};
    m.hwnd = g_h;
    m.message = WM_APP;
    DispatchMessageW_Hook(&m);
    HRGN r = CreateRectRgn(0, 0, 0, 0);
    GetUpdateRgn(g_h, r, FALSE);
    return r;
}
static int g_falhas = 0;
/*
    A dvaui.dll dos Premieres instalados, só lida. O mod acredita que tudo que tira área da fila passa
    pelos ganchos dele; se uma versão usar outra função para isso, um pedaço da timeline ficaria velho.
*/
static void FilaDoPremiere(const wchar_t* ano) {
    wchar_t arq[MAX_PATH];
    swprintf(arq, MAX_PATH, L"C:\\Program Files\\Adobe\\Adobe Premiere Pro %ls\\dvaui.dll", ano);
    HMODULE m = LoadLibraryExW(arq, nullptr, LOAD_LIBRARY_AS_IMAGE_RESOURCE);
    if (!m) return printf("pulado: sem %ls\n", ano), void();
    const BYTE* b = (const BYTE*)((ULONG_PTR)m & ~(ULONG_PTR)3);
    const auto* nt = (const IMAGE_NT_HEADERS*)(b + ((const IMAGE_DOS_HEADER*)b)->e_lfanew);
    const auto* i = (const IMAGE_IMPORT_DESCRIPTOR*)(b + nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT].VirtualAddress);
    bool pede = false, atende = false, outro = false;
    for (; i->Name; i++) {
        if (_stricmp((const char*)b + i->Name, "USER32.dll")) continue;
        for (auto* t = (const IMAGE_THUNK_DATA*)(b + i->OriginalFirstThunk); t->u1.AddressOfData; t++) {
            if (IMAGE_SNAP_BY_ORDINAL(t->u1.Ordinal)) continue;
            const char* n = ((const IMAGE_IMPORT_BY_NAME*)(b + t->u1.AddressOfData))->Name;
            pede |= !strcmp(n, "InvalidateRect");
            atende |= !strcmp(n, "BeginPaint");
            for (const char* x : {"ExcludeUpdateRgn", "ScrollDC", "EndDeferWindowPos", "SetWindowRgn", "LockWindowUpdate", "PrintWindow"})
                if (!strcmp(n, x)) outro = true, printf("       %ls usa %s\n", ano, n);
        }
    }
    FreeLibrary(m);
    const bool ok = pede && atende && !outro;
    printf("%s a fila do Premiere %ls so muda por onde o mod ve\n", ok ? "ok   " : "FALHA", ano);
    g_falhas += !ok;
}
static LONG64 g_marca = 0;
static void Caso(const char* nome, bool devePular, const std::function<void()>& f) {
    HRGN a = Rodar(kDesligado, f);
    const LONG64 antes = g_marca = g_painel->pulados;
    HRGN b = Rodar(kPular, f);
    const bool pulou = g_painel->pulados > antes;
    const LONG64 e = g_painel->errados;
    const LONG64 feitos = g_painel->pulados;
    DeleteObject(Rodar(kConferir, f));
    g_painel->pulados = feitos;  // no modo conferir ele também conta
    const bool ok = EqualRgn(a, b) && (!devePular || pulou) && g_painel->errados == e;
    printf("%s %s\n", ok ? "ok   " : "FALHA", nome);
    g_falhas += !ok;
    DeleteObject(a);
    DeleteObject(b);
}

int main() {
    // O teste passa de 5 s sem ler mensagens num PC ocupado. O Windows então dá a janela por travada e mexe
    // na fila de redesenho por conta própria, e a comparação acusava o mod.
    DisableProcessWindowsGhosting();
#define ORIG(f) f##_Original = f
    ORIG(BeginPaint); ORIG(ValidateRect); ORIG(ValidateRgn); ORIG(RedrawWindow); ORIG(UpdateWindow);
    ORIG(ScrollWindow); ORIG(ScrollWindowEx); ORIG(ShowWindow); ORIG(SetWindowPos);
    ORIG(DispatchMessageW); ORIG(DispatchMessageA); ORIG(InvalidateRect);
    WNDCLASSW c{};
    c.lpfnWndProc = Proc;
    c.lpszClassName = L"LeveTeste";
    RegisterClassW(&c);
    g_raiz = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, L"LeveTeste", L"", WS_POPUP | WS_VISIBLE,
                             -20000, -20000, 800, 600, nullptr, nullptr, nullptr, nullptr);
    g_h = CreateWindowW(L"LeveTeste", L"", WS_CHILD | WS_VISIBLE, 0, 0, 400, 300, g_raiz, nullptr, nullptr, nullptr);

    Caso("repetidos e contidos", true, [] { Enxurrada(); for (int i = 0; i < 500; i++) Pedir(i % 7 * 50, 0, i % 7 * 50 + 40, 100 + i % 3 * 50); });
    Caso("área grande logo no primeiro pedido", true, [] { Pedir(0, 0, 400, 300); for (int i = 0; i < 100; i++) Pedir(i, i, i + 9, i + 9); });
    if (g_painel->pulados - g_marca != 100 + 1 - 32) { printf("FALHA pulou %lld de 69\n", g_painel->pulados - g_marca); g_falhas++; }
    Caso("redesenho no meio", true, [] { Enxurrada(); Pedir(10, 10, 90, 90); UpdateWindow_Hook(g_h); Pedir(10, 10, 90, 90); });
    Caso("ValidateRect parcial no meio", true, [] { Enxurrada(); Pedir(10, 10, 90, 90); RECT r{20, 20, 60, 60}; ValidateRect_Hook(g_h, &r); Pedir(10, 10, 90, 90); });
    Caso("ValidateRgn no meio", true, [] { Enxurrada(); Pedir(10, 10, 90, 90); ValidateRgn_Hook(g_h, nullptr); Pedir(10, 10, 90, 90); });
    Caso("RedrawWindow que valida", true, [] { Enxurrada(); Pedir(10, 10, 90, 90); RedrawWindow_Hook(g_h, nullptr, nullptr, RDW_VALIDATE); Pedir(10, 10, 90, 90); });
    Caso("rolagem move a fila", true, [] { Enxurrada(); Pedir(10, 10, 50, 50); ScrollWindowEx_Hook(g_h, 100, 0, nullptr, nullptr, nullptr, nullptr, 0); Pedir(10, 10, 50, 50); });
    Caso("janela cresce sem redesenhar", true, [] {
        SetWindowPos_Hook(g_h, nullptr, 0, 0, 100, 100, SWP_NOZORDER | SWP_NOREDRAW | SWP_NOACTIVATE);
        Enxurrada(); Pedir(0, 0, 400, 300);
        SetWindowPos_Hook(g_h, nullptr, 0, 0, 400, 300, SWP_NOZORDER | SWP_NOREDRAW | SWP_NOACTIVATE);
        Pedir(0, 0, 400, 300); });
    Caso("crescimento que o mod não vê", true, [] {
        SetWindowPos(g_h, nullptr, 0, 0, 100, 100, SWP_NOZORDER | SWP_NOREDRAW | SWP_NOACTIVATE);
        Enxurrada(); Pedir(0, 0, 400, 300);
        SetWindowPos(g_h, nullptr, 0, 0, 400, 300, SWP_NOZORDER | SWP_NOREDRAW | SWP_NOACTIVATE);
        Pedir(0, 0, 400, 300); });
    Caso("escondida e mostrada", true, [] { ShowWindow_Hook(g_h, SW_HIDE); Enxurrada(); Pedir(10, 10, 90, 90); ShowWindow_Hook(g_h, SW_SHOWNA); ValidateRect_Hook(g_h, nullptr); Pedir(10, 10, 90, 90); Pedir(10, 10, 90, 90); });
    Caso("fora da janela", false, [] { Enxurrada(); Pedir(500, 0, 600, 100); Pedir(-50, -50, 10, 10); Pedir(390, 290, 900, 900); });
    Caso("com apagar fundo", false, [] { Enxurrada(); Pedir(10, 10, 90, 90); Pedir(10, 10, 90, 90, TRUE); });
    Caso("poucos pedidos: não mexe", false, [] { for (int i = 0; i < 20; i++) Pedir(0, 0, 50, 50); });

    // Sorteio com semente fixa: mistura tudo, inclusive mais áreas do que cabem.
    for (int s = 0; s < 400; s++) {
        char nome[32];
        snprintf(nome, 32, "sorteio %d", s);
        auto f = [s] {
            srand(s);
            Enxurrada();
            for (int i = 0; i < 400; i++) {
                const int l = rand() % 420 - 10, t = rand() % 320 - 10, k = rand() % 100;
                if (k < 2) UpdateWindow_Hook(g_h);
                else if (k < 4) { RECT r{l, t, l + 80, t + 80}; ValidateRect_Hook(g_h, &r); }
                else if (k < 5) ScrollWindowEx_Hook(g_h, rand() % 40 - 20, 0, nullptr, nullptr, nullptr, nullptr, SW_INVALIDATE);
                else if (k < 6) SetWindowPos_Hook(g_h, nullptr, 0, 0, 200 + rand() % 200, 150 + rand() % 150, SWP_NOZORDER | SWP_NOREDRAW | SWP_NOACTIVATE);
                else if (k < 7) InvalidateRect_Hook(g_h, nullptr, FALSE);
                else Pedir(l, t, l + rand() % 60, t + rand() % 60, k == 8);
            }
        };
        HRGN a = Rodar(kDesligado, f), b = Rodar(kPular, f);
        if (!EqualRgn(a, b)) { printf("FALHA %s\n", nome); g_falhas++; }
        DeleteObject(a);
        DeleteObject(b);
        const LONG64 e = g_painel->errados;
        DeleteObject(Rodar(kConferir, f));
        if (g_painel->errados != e) { printf("FALHA conferencia %s\n", nome); g_falhas++; }
    }
    // Giros em fila: o que chega à janela depois de juntar.
    {
        RECT q;
        GetWindowRect(g_h, &q);
        struct G { int d; int teclas = 0; int dx = 0; };
        const auto giros = [&](std::initializer_list<G> l) {
            g_giros.clear();
            for (const G& x : l) PostMessageW(g_h, WM_MOUSEWHEEL, MAKEWPARAM(x.teclas, x.d), MAKELPARAM(q.left + 50 + x.dx, q.top + 50));
            MSG m;
            while (PeekMessageW(&m, nullptr, WM_MOUSEWHEEL, WM_MOUSEWHEEL, PM_REMOVE)) DispatchMessageW_Hook(&m);
            return g_giros;
        };
        using V = std::vector<int>;
        const auto giro = [&](const char* nome, V esperado, V veio) {
            const bool ok = esperado == veio;
            printf("%s giros: %s", ok ? "ok   " : "FALHA", nome);
            if (!ok) for (int d : veio) printf(" %d", d);
            printf("\n");
            g_falhas += !ok;
        };
        g_painel->modo = kPular;
        g_painel->juntar = 1;
        g_pedidosPorGiro = 20;
        giro("janela leve fica como está", {120, 120, 120}, giros({{120}, {120}, {120}}));
        g_pedidosPorGiro = 300;
        giro("o primeiro prova que ela é pesada", {120, 240}, giros({{120}, {120}, {120}}));
        giro("fila vira um só", {-360}, giros({{-120}, {-120}, {-120}}));
        giro("ida e volta não se anulam", {240, -120, 120}, giros({{120}, {120}, {-120}, {120}}));
        giro("Ctrl no meio separa", {120, 240, 120}, giros({{120}, {120, MK_CONTROL}, {120, MK_CONTROL}, {120}}));
        giro("mouse em outro lugar separa", {120, 120}, giros({{120}, {120, 0, 60}}));
        giro("giro fino não soma", {40, 40, 40}, giros({{40}, {40}, {40}}));
        giro("no máximo seis por vez", {720, 240}, giros({{120}, {120}, {120}, {120}, {120}, {120}, {120}, {120}}));
        giro("roda rápida, já somada pelo mouse", {600, 240}, giros({{240}, {360}, {240}}));
        giro("arrastando com o botão não soma", {120, 120}, giros({{120, MK_LBUTTON}, {120, MK_LBUTTON}}));
        // Uma tecla na fila, só desta janela: nada é enviado ao Windows.
        g_painel->juntar = 0;
        giro("desligado no painel", {120, 120}, giros({{120}, {120}}));
        g_painel->juntar = 1;
        g_painel->modo = kDesligado;
        giro("mod desligado", {120, 120}, giros({{120}, {120}}));
    }
    // Trava de versão e modo seguro, numa chave só do teste.
    g_chave = L"Software\\ThresholdMods\\teste-leve";
    g_nomeUnico = L"Local\\ThresholdMods-teste-leve";
    const auto estado = [] {
        static wchar_t b[32];
        DWORD t = sizeof(b);
        b[0] = 0;
        RegGetValueW(HKEY_CURRENT_USER, g_chave, L"Estado", RRF_RT_REG_SZ, nullptr, b, &t);
        return b;
    };
    const auto conferir = [&](const char* nome, bool ok) { printf("%s %s\n", ok ? "ok   " : "FALHA", nome); g_falhas += !ok; };
    RegDeleteTreeW(HKEY_CURRENT_USER, g_chave);
    conferir("versao: do 2020 em diante", VersaoAceita(14) && VersaoAceita(24) && VersaoAceita(27) && VersaoAceita(30) && !VersaoAceita(13) && !VersaoAceita(0));
    for (const wchar_t* ano : {L"2020", L"2024"}) FilaDoPremiere(ano);
    conferir("versao errada nao liga", !PodeLigar(false) && !wcscmp(estado(), L"versao"));
    g_prazo = 150;
    conferir("versao certa liga depois", PodeLigar(true) && !wcscmp(estado(), L"carregando"));
    Sleep(500);
    conferir("passou do prazo: ligado", !wcscmp(estado(), L"ligado"));
    HANDLE meu = g_unico;
    conferir("segundo Premiere nao mexe no estado", PodeLigar(true) && !g_unico && !wcscmp(estado(), L"ligado"));
    g_unico = meu;
    Encerrar();
    conferir("desligado limpo", !wcscmp(estado(), L"desligado"));
    g_prazo = 60000;
    conferir("liga de novo", PodeLigar(true));
    conferir("desligar cedo nao vira queda", (Encerrar(), PodeLigar(true)));
    Encerrar();
    Anotar(L"Estado", L"carregando"); // o Premiere caiu durante a carga
    conferir("queda na carga: modo seguro", !PodeLigar(true) && !wcscmp(estado(), L"seguro"));
    conferir("continua no modo seguro", !PodeLigar(true));
    Anotar(L"Estado", L"desligado"); // o que o painel faz ao religar
    conferir("religado no painel", PodeLigar(true));
    Encerrar();
    RegDeleteTreeW(HKEY_CURRENT_USER, g_chave);
    // Quanto custa decidir, comparado com pedir ao Windows.
    LARGE_INTEGER q0, q1, fr;
    QueryPerformanceFrequency(&fr);
    double us[2];
    for (LONG m : {0, 1}) {
        DeleteObject(Rodar(m, [&] { Enxurrada(); QueryPerformanceCounter(&q0); for (int i = 0; i < 100000; i++) Pedir(i % 30 * 12, 0, i % 30 * 12 + 10, 200); QueryPerformanceCounter(&q1); }));
        us[m] = (q1.QuadPart - q0.QuadPart) * 1e6 / fr.QuadPart / 100000;
    }
    printf("por pedido: %.2f us sem o mod, %.3f us com o mod\n", us[0], us[1]);
    printf("conferidos %lld errados %lld em voo %d falhas %d\n", g_painel->conferidos, g_painel->errados, g_emVoo.load(), g_falhas);
    return g_falhas || g_emVoo ? 1 : 0;
}
