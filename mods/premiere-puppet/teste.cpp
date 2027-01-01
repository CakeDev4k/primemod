// Uma coluna de ferramentas de mentira, com as medidas da de verdade (27.0.1): o botão entra no lugar, atende e sai.
#include <windhawk_utils.h>
// Quantas vezes se pergunta ao Windows pela tabela de um objeto: ela mora nas constantes do Premiere, uma região enorme, e cada pergunta a percorre inteira.
static struct { char antes[32 << 20]; void* vt[8]; char depois[32 << 20]; } g_programa;
static int g_noPrograma = 0;
static SIZE_T perguntar(const void* p, MEMORY_BASIC_INFORMATION* m, SIZE_T n) { g_noPrograma += p >= (void*)&g_programa && p < (void*)(&g_programa + 1); return VirtualQuery(p, m, n); }
#define VirtualQuery(p, m, n) perguntar(p, m, n)
#include "mod.cpp"
#include <stdio.h>
#include <vector>
static int g_ruim = 0, g_salto = 0, g_acesa = 0, g_n = 11;
static bool g_antigo = false;
static bool g_deitada = false;
static int g_colunas = 1;
static void certo(bool ok, const char* n) { printf("%s %s\n", ok ? "ok    " : "FALHOU", n); g_ruim += !ok; }
// y0, y1, x0, x1 de cada ícone, como medidos na tela.
static const int kIcones[11][4] = {{5, 28, 11, 34}, {43, 53, 14, 31}, {74, 90, 13, 32}, {106, 120, 15, 30}, {138, 154, 13, 32}, {169, 184, 15, 30}, {202, 218, 15, 32}, {234, 250, 16, 32}, {265, 282, 15, 32}, {298, 314, 16, 32}, {325, 348, 11, 34}};
static UINT g_comando = 0;
static LRESULT CALLBACK procRaiz(HWND h, UINT m, WPARAM w, LPARAM l) { if (m == WM_COMMAND) g_comando = LOWORD(w); return DefWindowProcW(h, m, w, l); }
static LRESULT CALLBACK procPainel(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m != WM_PAINT) return DefWindowProcW(h, m, w, l);
    PAINTSTRUCT p; RECT r;
    HDC d = BeginPaint(h, &p);
    GetClientRect(h, &r);
    HBRUSH f = CreateSolidBrush(RGB(28, 8, 12)), cinza = CreateSolidBrush(RGB(200, 190, 190)), a = CreateSolidBrush(RGB(224, 68, 68));
    FillRect(d, &r, f);
    auto ret = [&](int y0, int y1, int x0, int x1, HBRUSH b) { RECT q = g_deitada ? RECT{y0, x0, y1 + 1, x1 + 1} : RECT{x0, y0, x1 + 1, y1 + 1}; FillRect(d, &q, b); };
    for (int i = 0; i < g_n; i++) {
        int q[4]; memcpy(q, kIcones[i], sizeof q);
        if (i == 6) { q[0] += g_salto; q[1] += g_salto; }
        // Em duas colunas, uma fileira de cada vez.
        const int sobe = 32 * (i / g_colunas - i), lado = 32 * (i % g_colunas); q[0] += sobe; q[1] += sobe; q[2] += lado; q[3] += lado;
        HBRUSH k = i == g_acesa && g_antigo ? a : cinza;
        if (i == g_acesa && !g_antigo) ret(5 + 32 * i + sobe, 28 + 32 * i + sobe, 11 + lado, 34 + lado, a);
        ret(q[0] + (i ? 0 : 4), q[0] + 3, q[2] + 3, q[3] - 3, k);
        ret(q[1] - 1, q[1], q[2] + 3, q[3] - 3, k);
        ret(q[0] + 4, q[1] - 3, (q[2] + q[3]) / 2, (q[2] + q[3]) / 2 + 1, k);
    }
    for (HBRUSH b : {f, cinza, a}) DeleteObject(b);
    EndPaint(h, &p);
    return 0;
}
static void rodar(int ms) {
    MSG m;
    for (const ULONGLONG t = GetTickCount64(); GetTickCount64() - t < (ULONGLONG)ms;) { while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) { TranslateMessage(&m); DispatchMessageW(&m); } Sleep(2); }
}
template <class F> static bool ate(F f, int ms = 6000) { for (int i = 0; i < ms / 20; i++) { if (f()) return true; rodar(20); } return f(); }
int wmain(int argc, wchar_t** argv) {
    fala::g_lingua = fala::kPortugues;
    const std::wstring pasta = argc > 1 ? argv[1] : L".";
    SetEnvironmentVariableW(L"LOCALAPPDATA", pasta.c_str());
    CreateDirectoryW((pasta + L"\\ThresholdMods").c_str(), nullptr);
    CreateDirectoryW((pasta + L"\\ThresholdMods\\pedidos").c_str(), nullptr);
    WNDCLASSW k{};
    k.hInstance = GetModuleHandleW(nullptr); k.lpfnWndProc = procPainel; k.lpszClassName = L"DroverLord - Window Class"; RegisterClassW(&k);
    k.lpfnWndProc = procRaiz; k.lpszClassName = L"Principal"; RegisterClassW(&k);
    // Atrás de tudo e fora do caminho: a pessoa pode estar usando o PC.
    HWND raiz = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_LAYERED, L"Principal", L"", WS_POPUP, 0, 0, 1000, 620, nullptr, nullptr, k.hInstance, nullptr);
    SetLayeredWindowAttributes(raiz, 0, 1, LWA_ALPHA);
    ShowWindow(raiz, SW_SHOWNOACTIVATE);
    HWND outro = CreateWindowExW(0, L"DroverLord - Window Class", L"DroverLord - TabPanel Window", WS_CHILD | WS_VISIBLE, 0, 0, 46, 560, raiz, nullptr, k.hInstance, nullptr);
    CreateWindowExW(0, L"STATIC", L"extensao", WS_CHILD | WS_VISIBLE, 0, 0, 46, 560, outro, nullptr, k.hInstance, nullptr);
    HWND p = CreateWindowExW(0, L"DroverLord - Window Class", L"DroverLord - TabPanel Window", WS_CHILD | WS_VISIBLE, 60, 0, 46, 560, raiz, nullptr, k.hInstance, nullptr);
    rodar(100);
    barra::Foto f;
    barra::fotografar(p, 46, 560, f);
    barra::Lugar l = barra::achar(f, 1);
    printf("lugar: ok %d centro %d meio %d passo %d quantas %d escolhida %d\n", l.ok, l.centro, l.meio, l.passo, l.quantas, l.escolhida);
    certo(l.ok && l.quantas == 11 && l.passo == 32 && std::abs(l.centro - 369) <= 1 && std::abs(l.meio - 23) <= 1, "acha as 11 ferramentas e o lugar da proxima");
    certo(l.escolhida == 0 && l.aceso == RGB(224, 68, 68) && l.fundo == RGB(28, 8, 12) && l.tinta == RGB(200, 190, 190), "le as cores do tema");
    // No visual antigo a acesa é só o desenho colorido; a tinta dos outros continua a deles, seja qual for a acesa
    g_antigo = true;
    for (int qual : {0, 1, 4}) { g_acesa = qual; InvalidateRect(p, nullptr, TRUE); rodar(60); barra::fotografar(p, 46, 560, f); l = barra::achar(f, 1); certo(l.ok && l.quantas == 11 && l.escolhida == qual && l.aceso == RGB(224, 68, 68) && l.tinta == RGB(200, 190, 190), "no visual antigo, o destaque e o do desenho aceso"); }
    g_acesa = -1; InvalidateRect(p, nullptr, TRUE); rodar(60); barra::fotografar(p, 46, 560, f); l = barra::achar(f, 1);
    certo(l.ok && l.escolhida == -1 && std::abs(GetRValue(l.aceso) - GetBValue(l.aceso)) < 20 && l.aceso != l.tinta, "sem cor nenhuma, o botao aceso e cinza");
    g_antigo = false; g_acesa = 0; InvalidateRect(p, nullptr, TRUE); rodar(60);
    g_salto = 9; InvalidateRect(p, nullptr, TRUE); rodar(60); barra::fotografar(p, 46, 560, f);
    certo(!barra::achar(f, 1).ok, "coluna torta nao e a das ferramentas");
    g_salto = 0; InvalidateRect(p, nullptr, TRUE); rodar(60);
    barra::fotografar(p, 46, 375, f);
    certo(!barra::achar(f, 1).ok, "sem espaco embaixo, o botao nao entra");
    g_deitada = true; SetWindowPos(p, nullptr, 60, 0, 560, 46, SWP_NOZORDER); InvalidateRect(p, nullptr, TRUE); rodar(60); barra::fotografar(p, 560, 46, f);
    l = barra::achar(f, 1);
    certo(l.ok && l.deitada && std::abs(l.centro - 369) <= 1, "tambem com a coluna deitada");
    // Timeline baixa: o Premiere põe as ferramentas em duas colunas. A casa vaga é a do lado da última, ou a da fileira de baixo.
    g_deitada = false; g_colunas = 2;
    for (int n : {11, 10}) {
        g_n = n; SetWindowPos(p, nullptr, 60, 0, 110, 300, SWP_NOZORDER); InvalidateRect(p, nullptr, TRUE); rodar(60); barra::fotografar(p, 110, 300, f);
        l = barra::achar(f, 1);
        printf("duas colunas, %d: ok %d centro %d meio %d passo %d quantas %d escolhida %d\n", n, l.ok, l.centro, l.meio, l.passo, l.quantas, l.escolhida);
        certo(l.ok && l.quantas == n && std::abs(l.centro - 177) <= 1 && std::abs(l.meio - (n == 11 ? 55 : 23)) <= 1 && l.escolhida == 0 && l.tinta == RGB(200, 190, 190), "em duas colunas, a casa vaga");
    }
    g_colunas = 3; g_n = 11; SetWindowPos(p, nullptr, 60, 0, 130, 220, SWP_NOZORDER); InvalidateRect(p, nullptr, TRUE); rodar(60); barra::fotografar(p, 130, 220, f);
    l = barra::achar(f, 1); certo(l.ok && l.quantas == 11 && std::abs(l.centro - 113) <= 1 && std::abs(l.meio - 87) <= 1, "e em tres");
    {   // O botão posto ao lado da última ferramenta não esconde ninguém nem conta como mais uma.
        g_colunas = 2; SetWindowPos(p, nullptr, 60, 0, 110, 300, SWP_NOZORDER); InvalidateRect(p, nullptr, TRUE); rodar(60);
        g_painel = p; g_botao = CreateWindowExW(0, L"STATIC", L"", WS_CHILD | WS_VISIBLE | SS_WHITERECT, 43, 165, 24, 24, p, nullptr, nullptr, nullptr); rodar(60);
        // De outra classe, ele seria uma filha do painel: só a conta é que interessa aqui.
        barra::fotografar(p, 110, 300, f); certo(barra::achar(f, 1).quantas == 12, "sem apagar da foto, ele contaria");
        DestroyWindow(g_botao); g_botao = nullptr; g_painel = nullptr;
    }
    g_colunas = 1; g_n = 11; SetWindowPos(p, nullptr, 60, 0, 46, 560, SWP_NOZORDER); InvalidateRect(p, nullptr, TRUE); rodar(60);

    DispatchMessageW_Original = DispatchMessageW;
    ULONG_PTR gdi; Gdiplus::GdiplusStartupInput gi; Gdiplus::GdiplusStartup(&gdi, &gi, nullptr);
    comecar();
    certo(ate([] { return g_botao != nullptr; }), "o botao aparece");
    RECT b; GetWindowRect(g_botao, &b); MapWindowPoints(nullptr, p, (POINT*)&b, 2);
    certo(GetParent(g_botao) == p && std::abs((b.top + b.bottom) / 2 - 369) <= 1 && b.right - b.left == 24, "no lugar da 12a ferramenta, e nao no painel vizinho");
    certo(GetPropW(raiz, L"ThresholdPuppet") == (HANDLE)1, "desligado, o efeito sabe");
    HWND era = g_botao;
    g_olhou = 0; rodar(400);
    certo(g_botao == era && g_lugar.quantas == 11, "olhar de novo nao conta o proprio botao");
    auto pedidos = [&] { WIN32_FIND_DATAW a; HANDLE h = FindFirstFileW((pasta + L"\\ThresholdMods\\pedidos\\puppet-ligar-*").c_str(), &a); if (h == INVALID_HANDLE_VALUE) return 0; int n = 0; do { n++; DeleteFileW((pasta + L"\\ThresholdMods\\pedidos\\" + a.cFileName).c_str()); } while (FindNextFileW(h, &a)); FindClose(h); return n; };
    pedidos();
    auto responde = [&](const char* t) { FILE* a = _wfopen((pasta + L"\\ThresholdMods\\puppet-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str(), L"wb"); fprintf(a, "%d|%s", g_vez, t); fclose(a); };
    SendMessageW(g_botao, WM_LBUTTONDOWN, 0, 0);
    certo(g_estado == ESPERANDO && pedidos() == 1 && GetPropW(raiz, L"ThresholdPuppet") == (HANDLE)1, "o clique pede o efeito e espera");
    // Um menu como o do Premiere: o painel certo sai pelo nome, sem o atalho.
    HMENU barraDeMenus = CreateMenu(), janela = CreatePopupMenu();
    AppendMenuW(janela, MF_STRING, 32643, L"Effects\tShift+7"); AppendMenuW(janela, MF_STRING, 32645, L"&Effect Controls\tShift+5");
    AppendMenuW(barraDeMenus, MF_POPUP, (UINT_PTR)janela, L"&Window");
    certo(idioma::noDicionario("x\n\"$$$/Premiere/Handlers/EffectControls/EffectControls=Controles de efeitos\"\n") == L"Controles de efeitos" && idioma::noDicionario("nada").empty(), "o nome do painel sai do dicionario");
    certo(idioma::comando(barraDeMenus, {L"Effect Controls"}) == 32645 && !idioma::comando(barraDeMenus, {L"Outro"}), "e o comando dele, do menu");
    SetPropW(raiz, L"ThPuppetVivo", nullptr);
    responde("");
    certo(ate([] { return g_estado == ESCOLHENDO; }) && GetPropW(raiz, L"ThresholdPuppet") == (HANDLE)2, "com o efeito no clipe, falta o Premiere entregar o monitor a ele");
    // Um Effect Controls de mentira: o segundo efeito é o nosso, e o clique tem de cair no nome dele.
    static void* vt = nullptr; static void** este = &vt;
    g_lista.pai = p; g_lista.este = (void*)este; g_lista.vt = *(void**)este; g_lista.r = {0, 0, 46, 400}; g_lista.rolou = 20;
    g_lista.efeitos = {{"Motion", 0, 100}, {"Puppet Prime", 120, 60}};
    g_clicou = 0;
    static int cliqueY = -1;
    SetWindowLongPtrW(p, GWLP_WNDPROC, (LONG_PTR)(WNDPROC)[](HWND h, UINT m, WPARAM w, LPARAM l) -> LRESULT { if (m == WM_LBUTTONDOWN) { cliqueY = GET_Y_LPARAM(l); SetPropW(g_raiz, L"ThPuppetVivo", (HANDLE)(INT_PTR)(GetTickCount() | 1)); } return procPainel(h, m, w, l); });
    const bool soltos = GetAsyncKeyState(VK_LBUTTON) >= 0;
    if (soltos) certo(ate([] { return cliqueY == 110; }), "clica no nome do Puppet, contando a rolagem");
    else SetPropW(raiz, L"ThPuppetVivo", (HANDLE)(INT_PTR)(GetTickCount() | 1));
    certo(ate([] { return g_estado == LIGADO; }), "o monitor e do efeito: a ferramenta liga");
    auto animar = [&] { WIN32_FIND_DATAW a; const std::wstring d = pasta + L"\\ThresholdMods\\pedidos\\"; HANDLE h = FindFirstFileW((d + L"puppet-animar-*").c_str(), &a); if (h == INVALID_HANDLE_VALUE) return std::string(); FindClose(h); char b[64] = {}; if (FILE* f = _wfopen((d + a.cFileName).c_str(), L"rb")) { fread(b, 1, 63, f); fclose(f); } DeleteFileW((d + a.cFileName).c_str()); return std::string(b); };
    while (!animar().empty()) {}
    SetPropW(raiz, L"ThPuppetNovos", (HANDLE)5);
    std::string foi;
    certo(ate([&] { SetPropW(raiz, L"ThPuppetVivo", (HANDLE)(INT_PTR)(GetTickCount() | 1)); foi = animar(); return !foi.empty(); }) && foi == "5 1" && !GetPropW(raiz, L"ThPuppetNovos"), "pino novo: pede o cronometro dele, uma vez");
    // Outro clipe, sem o Puppet.
    SetPropW(raiz, L"ThPuppetVivo", (HANDLE)1);
    certo(ate([] { if (g_sumiu) { g_lista.efeitos = {{"Motion", 0, 100}, {"Opacity", 100, 40}}; g_listou = GetTickCount64(); } return g_estado == DESLIGADO; }), "escolheu um clipe sem o Puppet: a ferramenta sai");
    g_lista = {};
    auto ligar = [&] { Sleep(20); SendMessageW(g_botao, WM_LBUTTONDOWN, 0, 0); responde(""); return ate([&] { SetPropW(raiz, L"ThPuppetVivo", (HANDLE)(INT_PTR)(GetTickCount() | 1)); return g_estado == LIGADO; }); };
    certo(ligar(), "e liga de novo");
    MSG m{p, WM_LBUTTONDOWN, 0, 0};
    entregar(&m, DispatchMessageW_Original);
    certo(g_estado == DESLIGADO && GetPropW(raiz, L"ThresholdPuppet") == (HANDLE)1, "escolher outra ferramenta desliga");
    Sleep(20);
    SendMessageW(g_botao, WM_LBUTTONDOWN, 0, 0); responde("Escolha um clipe s\xc3\xb3");
    certo(ate([] { return g_recado != nullptr; }) && g_estado == DESLIGADO && g_texto == L"Escolha um clipe s\u00f3", "sem clipe, diz o motivo e nao liga");
    Sleep(20);
    ligar();
    m = {p, WM_KEYDOWN, VK_ESCAPE, 0};
    entregar(&m, DispatchMessageW_Original);
    certo(g_estado == DESLIGADO, "Esc sai");
    SetWindowPos(p, nullptr, 0, 0, 46, 370, SWP_NOMOVE | SWP_NOZORDER);
    certo(ate([] { return !g_botao; }), "painel encolheu: o botao sai em vez de cobrir");
    SetWindowPos(p, nullptr, 0, 0, 46, 560, SWP_NOMOVE | SWP_NOZORDER);
    certo(ate([] { return g_botao != nullptr; }), "e volta quando cabe");
    // A lista do Effect Controls, desenhada a cada quadro enquanto toca: igual, só é mandada de novo com a ferramenta em uso.
    { static char item[0x200], este[0x200], sub[0x600]; static void* par[2] = {item, nullptr}; for (void*& f : g_programa.vt) f = (void*)(int (*)(void*))[](void*) { return 60; };
      *(void***)item = g_programa.vt; memcpy(item + 0x50, "Puppet Prime", 13); *(size_t*)(item + 0x60) = 12; *(size_t*)(item + 0x68) = 15; *(int*)(item + 0x70) = 40;
      *(void***)este = g_programa.vt; *(void**)(este + 0x90) = par; *(void**)(este + 0x98) = par + 2; *(void**)(este + 0x40) = sub; const float lugar[4] = {0, 0, 80, 300}; memcpy(sub + 0x524, lugar, 16);
      SetWindowPos(p, nullptr, 0, 0, 90, 560, SWP_NOMOVE | SWP_NOZORDER); Lista_Original = [](void*, void*, void*, void*) -> size_t { return 7; }; t_pintando = p; g_lista = {}; g_vista = {};
      auto chegou = [&] { g_listou = 0; for (int i = 0; i < 5; i++) Lista_Hook(este, nullptr, nullptr, nullptr); MSG x; while (PeekMessageW(&x, g_ctl, kListou, kListou, PM_REMOVE)) DispatchMessageW(&x); return g_listou != 0; };
      g_estado = DESLIGADO; certo(chegou() && g_lista.efeitos.size() == 1 && nosso(), "a lista do Effect Controls chega");
      certo(!chegou(), "igual, com a ferramenta desligada, nao e mandada de novo");
      g_estado = LIGADO; certo(chegou(), "com a ferramenta ligada, cada desenho conta"); g_estado = DESLIGADO;
      *(int*)(item + 0x70) = 60; certo(chegou() && g_lista.efeitos[0].topo == 60, "mudou de lugar: chega");
      *(void**)este = nullptr; certo(!listaVale(), "o painel mostra outra coisa: a lista nao vale"); *(void***)este = g_programa.vt; certo(chegou() && nosso(), "e a mesma lista, de volta, chega outra vez");
      certo(!g_noPrograma, "ninguem percorre a memoria do programa"); g_lista = {}; }
    g_linha = 0;
    SendMessageW(g_ctl, kAcabou, 0, 0);
    certo(!g_ctl && !g_botao && !GetPropW(raiz, L"ThresholdPuppet") && !FindWindowExW(p, nullptr, nullptr, nullptr), "desligar o mod nao deixa nada");
    return g_ruim;
}
