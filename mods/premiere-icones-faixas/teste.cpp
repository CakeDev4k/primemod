// As faixas lidas de fotos de verdade do 27.0.1, os desenhos, e os botões numa janela que não aparece na tela.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include <windows.h>
#include <objidl.h>
static HMENU g_menuVisto = nullptr; static int g_responde = 0;
static BOOL falsoMenu(HMENU m) { g_menuVisto = m; return g_responde; }
#define TrackPopupMenu(m, ...) falsoMenu(m)
static int g_postos = 0, g_fotos = 0, g_tintas = 0;  // quantas vezes o mod mexeu num botão, olhou a tela e pintou um ícone (a timeline de mentira também conta em g_tintas)
#define SetDIBitsToDevice(...) (g_tintas++, SetDIBitsToDevice(__VA_ARGS__))
#define SetWindowPos(...) (g_postos++, SetWindowPos(__VA_ARGS__))
#define BitBlt(...) (g_fotos++, BitBlt(__VA_ARGS__))
#include "mod.cpp"
using std::min; using std::max;
#include <gdiplus.h>
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)

static achar::Foto daImagem(Gdiplus::Bitmap& b) {
    achar::Foto f;
    if (b.GetLastStatus() != Gdiplus::Ok) return f;
    f.w = b.GetWidth(); f.h = b.GetHeight(); f.px.resize((size_t)f.w * f.h);
    Gdiplus::BitmapData d; Gdiplus::Rect r(0, 0, f.w, f.h);
    b.LockBits(&r, Gdiplus::ImageLockModeRead, PixelFormat32bppRGB, &d);
    for (int y = 0; y < f.h; y++) memcpy(&f.px[(size_t)y * f.w], (char*)d.Scan0 + y * d.Stride, (size_t)f.w * 4);
    b.UnlockBits(&d);
    return f;
}
static achar::Foto abrirFoto(const wchar_t* pasta, const wchar_t* nome) { Gdiplus::Bitmap b((std::wstring(pasta) + L"\\" + nome).c_str()); return daImagem(b); }
static achar::Foto cortar(const achar::Foto& f, const RECT& r) {
    achar::Foto t; t.w = r.right - r.left; t.h = r.bottom - r.top;
    for (int y = r.top; y < r.bottom; y++) for (int x = r.left; x < r.right; x++) t.px.push_back(x < f.w && y < f.h ? f.em(x, y) : 0);
    return t;
}
static std::string nomes(const std::vector<Fileira>& v) {
    std::string s;
    for (auto& x : v) s += (s.empty() ? "" : " ") + (x.n == kLegenda ? "C" : x.n > 0 ? "V" + std::to_string(x.n) : x.n < 0 ? "A" + std::to_string(-x.n) : "?");
    return s;
}
static achar::Linha lugar(int w, int h) { achar::Linha l; l.esq = 205; l.dir = w - 32; l.regua = 58; l.fundo = h - 28; l.tam = {w, h}; return l; }
// O visual antigo, em cinco rolagens fotografadas no 14.9: outra coluna, outra letra.
static void antigo(const wchar_t* pasta) {
    const achar::Foto todas = abrirFoto(pasta, L"fotos-2020.png");
    CONFERE(todas.w == 1180 && todas.h == 278);
    if (g_erros) return;
    achar::g_medida = 1;
    achar::Linha l; l.esq = 236; l.dir = 846; l.regua = 42; l.fundo = 250; l.tam = {878, 278};
    constexpr const char* kVai[5] = {"V4 V3 V2 V1 A1 A2 A3 A4", "V11 V10 V9 V8 A8 A9 A10 A11", "V18 V17 V16 V15 A12 A13 A14", "V23 V22 V21 V20 A13 A14", "V24 V23 V22 V21 A13 A14"};
    for (int i = 0; i < 5; i++) {
        const achar::Foto f = cortar(todas, {i * 236, 0, (i + 1) * 236, 278});
        const std::string s = nomes(fileiras(cortar(f, cabecalho(l)), l, 24));
        // As da ponta podem aparecer cortadas; o que se diz saber tem de estar certo e na ordem.
        if (s.find(kVai[i]) == std::string::npos) { printf("  2020, foto %d: %s\n", i, s.c_str()); g_erros++; }
        // O mesmo pela coluna que o Minimapa e os Selos fotografam.
        const RECT c = letras::coluna(l);
        const letras::Faixas k = letras::faixas(cortar(f, c), l, c.left);
        CONFERE(k.ok && k.vDe > 0 && k.aDe > 0);
        for (auto& x : fileiras(cortar(f, cabecalho(l)), l, 24)) CONFERE(x.n != kLegenda);
    }
    // A faixa de legenda do 24.0, com a V3 cortada logo embaixo.
    const achar::Foto lg = abrirFoto(pasta, L"foto-legenda-24.png");
    l.regua = 43; l.fundo = 214; l.tam = {1127, 242};
    const std::string s = nomes(fileiras(cortar(lg, cabecalho(l)), l, 3));
    if (s.rfind("C ", 0) != 0 || s.find("V2 V1 A1 A2 A3") == std::string::npos) { printf("  legenda do 24.0: %s\n", s.c_str()); g_erros++; }
    achar::g_medida = 0;
}
static void leitura(const achar::Foto& tl, const wchar_t* pasta) {
    const achar::Linha l = lugar(tl.w, tl.h);
    const achar::Foto c = cortar(tl, cabecalho(l));
    // A A1 está cortada pela divisa: o nome não se lê, e ela sai da vizinha.
    const std::string n = nomes(fileiras(c, l, 3));
    if (n != "V3 V2 V1 A1 A2 A3") printf("  leu %s\n", n.c_str());
    CONFERE(n == "V3 V2 V1 A1 A2 A3");
    CONFERE(nomes(fileiras(c, l, 2)) == "C V2 V1 A1 A2 A3");  // acima da última de vídeo só há legenda
    // Legenda de verdade, com a V3 e outras escondidas atrás dela: o "C1" é que diz, e não a contagem. O nome ao lado não atrapalha.
    const achar::Foto lg = abrirFoto(pasta, L"foto-legenda.png");
    { const std::string s = nomes(fileiras(cortar(lg, cabecalho(l)), l, 5)); if (s != "C V2 V1 A1 A2 A3") printf("  leu %s\n", s.c_str()); CONFERE(s == "C V2 V1 A1 A2 A3"); }
    { int cs = 0; for (auto& x : fileiras(c, l, 3)) cs += x.n == kLegenda; CONFERE(!cs); }
    {   // O nome da faixa de legenda encosta na última coluna da foto (26.5): o ícone cabe inteiro. Só a linha entre as faixas corta.
        achar::Foto k; k.w = 60; k.h = 60; k.px.assign(60 * 60, 0x0f0f0f);
        for (int x = 0; x < 60; x++) if (x < 20 || x > 30) k.px[10 * 60 + x] = k.px[50 * 60 + x] = 0x1a1a1a;
        for (int y = 26; y < 35; y++) for (int x = 36; x < 60; x++) if (y == 30 || (x * 7 + y * 3) % 5 < 2) k.px[y * 60 + x] = 0xb0b0b0;
        Vaga v = vaga(k, 30, 16, 2); CONFERE(v.topo == 22 && v.fim == 38 && v.fundo == 0x0f0f0f);
        v = vaga(k, 15, 16, 2); CONFERE(v.topo == 11 && v.fim == 23);
        v = vaga(k, 46, 16, 2); CONFERE(v.topo == 38 && v.fim == 50);
        v = vaga(k, 24, 16, 18); CONFERE(v.topo == 20);
    }
    // Uma timeline alta rolada em dez lugares: 27 faixas de vídeo e 3 de áudio. O que se diz saber tem de estar certo.
    const achar::Foto fotos = abrirFoto(pasta, L"fotos-faixas.png");
    constexpr int kVai[10][2] = {{1, 10}, {6, 15}, {11, 20}, {16, 25}, {13, 22}, {18, 27}, {3, 12}, {1, 10}, {2, 11}, {7, 16}};
    for (int i = 0; i < 10; i++) {
        achar::Linha k = lugar(900, 628);
        achar::Foto t; t.w = 190; t.h = 600; t.px.assign(190 * 600, fotos.em(i * 150 + 2, 200));
        for (int y = 0; y < 600; y++) for (int x = 0; x < 150; x++) t.px[(size_t)y * 190 + x] = fotos.em(i * 150 + x, y);
        const auto v = fileiras(cortar(t, cabecalho(k)), k, 27);
        int cima = 0, baixo = 99, som = 0;
        for (auto& x : v) if (x.n > 0) { cima = max(cima, x.n); baixo = min(baixo, x.n); } else if (x.n < 0) som++;
        if (cima != kVai[i][1] || baixo < kVai[i][0] || baixo > kVai[i][0] + 1 || som != 3) { printf("  foto %d: %s\n", i, nomes(v).c_str()); g_erros++; }
    }
    LARGE_INTEGER f, a, z; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&a);
    for (int i = 0; i < 100; i++) fileiras(c, l, 3);
    QueryPerformanceCounter(&z);
    const double ms = (z.QuadPart - a.QuadPart) * 10. / f.QuadPart;
    printf("ler as faixas: %.2f ms\n", ms); CONFERE(ms < 6);
}
static void figuras(const wchar_t* sai) {
    // Cada tipo tem um desenho, que cabe na grade e não se confunde com outro.
    std::vector<std::vector<float>> todos;
    for (auto& t : kTipos) {
        std::vector<float> v; float soma = 0, fora = 0;
        for (int y = -2; y < 18; y++) for (int x = -2; x < 18; x++) { const float k = desenhos::tinta(t.c, x + .5f, y + .5f, 1); v.push_back(k); soma += k; if (x < 0 || y < 0 || x > 15 || y > 15) fora += k; }
        if (soma < 25 || soma > 130 || fora > 0) printf("  %c: %.0f, fora %.1f\n", t.c, soma, fora);
        CONFERE(soma > 25 && soma < 130 && fora == 0);
        for (auto& o : todos) { float d = 0; for (size_t i = 0; i < v.size(); i++) d += std::abs(v[i] - o[i]); CONFERE(d > 30); }
        todos.push_back(v);
    }
    CONFERE(desenhos::tinta('.', 8, 8, 1) == 0);
    CONFERE(strlen(kDeVideo) + strlen(kDeAudio) == std::size(kTipos)); // "n" está nos dois; "c" em nenhum
    // Para olhar: todos, nas escalas do Windows, no escuro e no claro.
    achar::Foto f; f.w = 520; f.h = 330; f.px.assign((size_t)f.w * f.h, 0x101907);
    int y = 5;
    for (float e : {1.f, 1.5f, 2.f}) for (DWORD fundo : {0x101907u, 0xD8D8D8u}) {
        int x = 5; const int lado = (int)(20 * e);
        for (int j = y - 3; j < y + lado + 3; j++) for (int i = 0; i < f.w; i++) f.px[(size_t)j * f.w + i] = fundo;
        for (auto& t : kTipos) { const auto p = desenhar({nullptr, 1, t.c, 0, fundo}, lado, lado, e, t.c == 'i'); for (int j = 0; j < lado; j++) for (int i = 0; i < lado; i++) f.px[(size_t)(y + j) * f.w + x + i] = p[(size_t)j * lado + i]; x += lado + 10; }
        y += lado + 8;
    }
    Gdiplus::Bitmap b(f.w, f.h, f.w * 4, PixelFormat32bppRGB, (BYTE*)f.px.data());
    const CLSID png = {0x557cf406, 0x1a04, 0x11d3, {0x9a, 0x73, 0, 0, 0xf8, 0x1e, 0xf3, 0x2e}};
    b.Save((std::wstring(sai) + L"\\figuras.png").c_str(), &png, nullptr);
}
static const achar::Foto* g_mostra = nullptr;
static int g_rola = 0;
static DWORD g_relogio = 0;  // a cor do relógio da timeline (x 17 a 93, y 9 a 18), que muda a cada quadro tocando
static RECT g_area{};  // o que a pintura diz ter pintado
static LRESULT CALLBACK procTl(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_PAINT) {
        PAINTSTRUCT p; HDC d = BeginPaint(h, &p);
        // As faixas de vídeo rolam; o resto fica.
        BITMAPINFO bi{}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), g_mostra->w, -g_mostra->h, 1, 32, BI_RGB};
        std::vector<DWORD> q = g_mostra->px;
        for (int y = 60; y < 172; y++) for (int x = 0; x < g_mostra->w; x++) q[(size_t)y * g_mostra->w + x] = y + g_rola < 172 ? g_mostra->em(x, y + g_rola) : g_mostra->em(2, 100);
        if (g_relogio) for (int y = 9; y < 19; y++) for (int x = 17; x < 94; x++) q[(size_t)y * g_mostra->w + x] = g_relogio;
        SetDIBitsToDevice(d, 0, 0, g_mostra->w, g_mostra->h, 0, 0, 0, g_mostra->h, q.data(), &bi, DIB_RGB_COLORS);
        if (g_area.right) p.rcPaint = g_area;
        EndPaint_Hook(h, &p); return 0;
    }
    return DefWindowProcW(h, m, w, l);
}
static std::string pedido() {
    std::string r; const std::wstring d = dados() + L"\\pedidos\\"; WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"icones-faixas-*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return r;
    do { char b[64]{}; FILE* f = _wfopen((d + a.cFileName).c_str(), L"rb"); fread(b, 1, 63, f); fclose(f); r += b; DeleteFileW((d + a.cFileName).c_str()); } while (FindNextFileW(h, &a));
    FindClose(h); return r;
}
static void escrever(const char* t) { static int n = 0; const std::wstring c = dados() + L"\\icones-faixas-" + std::to_wstring(GetCurrentProcessId()) + L".txt"; FILE* f = _wfopen(c.c_str(), L"wb"); fputs(t, f); fclose(f);
    HANDLE h = CreateFileW(c.c_str(), FILE_WRITE_ATTRIBUTES, 7, nullptr, OPEN_EXISTING, 0, nullptr); FILETIME q; GetSystemTimeAsFileTime(&q); q.dwLowDateTime += ++n * 1000; SetFileTime(h, nullptr, nullptr, &q); CloseHandle(h); }
static std::string vistos() { std::string s; for (auto& b : g_bs) { s += b.tipo; } return s; }
static int altura(int i) { RECT r; GetWindowRect(g_bs[i].h, &r); MapWindowPoints(nullptr, g_painel, (POINT*)&r, 2); return r.top + g_bs[i].topo + 10; }
static void botoes(const achar::Foto& tl) {
    g_mostra = &tl;
    WNDCLASSW k{}; k.lpfnWndProc = procTl; k.lpszClassName = L"ThIconesTl"; RegisterClassW(&k);
    const std::wstring c = classe(L"ThIcone"); k.lpfnWndProc = procIcone; k.hInstance = eu(); k.lpszClassName = c.c_str(); RegisterClassW(&k);
    HWND h = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED, L"ThIconesTl", L"DroverLord - TabPanel Window", WS_POPUP, 0, 0, tl.w, tl.h, nullptr, nullptr, nullptr, nullptr);
    SetLayeredWindowAttributes(h, 0, 0, LWA_ALPHA);  // invisível, mas com imagem própria
    ShowWindow(h, SW_SHOWNOACTIVATE);
    g_linha = GetCurrentThreadId(); g_painel = h; g_lugar = lugar(tl.w, tl.h); g_lugar.h = h;
    auto pinta = [&] { InvalidateRect(h, nullptr, FALSE); UpdateWindow(h); };
    escrever("4 pt\nVvta\nAzUe\n"); CONFERE(ouvir() && !ouvir()); pinta();
    if (vistos() != "atvzUe") printf("  botoes: %s\n", vistos().c_str());
    CONFERE(vistos() == "atvzUe");
    if (g_bs.size() == 6) {
        for (int i = 0; i < 6; i++) { constexpr int kY[6] = {70, 111, 152, 182, 222, 263}; if (std::abs(altura(i) - kY[i]) > 2) { printf("  icone %d em %d, devia %d\n", i, altura(i), kY[i]); g_erros++; } }
        // A A1 encosta na divisa: o botão dela para ali.
        RECT r; GetClientRect(g_bs[3].h, &r); CONFERE(r.right == 20 && r.bottom < 20 && r.bottom >= 11 && g_bs[3].topo < 0);
        // Rolou: na volta da pintura os ícones já estão no lugar novo.
        g_rola = 7; pinta(); CONFERE(vistos().ends_with("tvzUe") && std::abs(altura((int)g_bs.size() - 5) - 103) <= 2 && std::abs(altura((int)g_bs.size() - 1) - 262) <= 2);
        g_rola = 0; pinta(); CONFERE(vistos() == "atvzUe" && std::abs(altura(1) - 110) <= 2);
        // Imagem igual: nada se mexe.
        const HWND era = g_bs[1].h; pinta(); CONFERE(g_bs.size() == 6 && g_bs[1].h == era);
        // Tocando, só o relógio muda: nada se refaz. Uma pintura longe das faixas nem se olha. E, com o relógio andando, a rolagem continua valendo.
        g_relogio = 0x1000; pinta(); g_postos = 0; for (int i = 1; i < 20; i++) { g_relogio = 0x1000 + i * 0x0a0b0c; pinta(); } if (g_postos) printf("  tocando: %d botoes postos\n", g_postos); CONFERE(!g_postos);
        // A janela que pinta por cima dos filhos ganha os ícones de volta; a que os poupa não os faz pintar outra vez.
        for (LONG poupa : {0L, (LONG)WS_CLIPCHILDREN}) { SetWindowLongW(h, GWL_STYLE, (GetWindowLongW(h, GWL_STYLE) & ~WS_CLIPCHILDREN) | poupa); for (auto& b : g_bs) UpdateWindow(b.h); g_tintas = -1; pinta(); for (auto& b : g_bs) UpdateWindow(b.h); if (g_tintas != (poupa ? 0 : 6)) printf("  poupa %ld: %d icones pintados\n", poupa, g_tintas); CONFERE(g_tintas == (poupa ? 0 : 6)); }
        for (RECT q : {RECT{260, 0, 270, 300}, RECT{17, 9, 93, 18}}) { g_area = q; g_fotos = 0; pinta(); CONFERE(!g_fotos); } g_area = {17, 9, 270, 300}; g_fotos = 0; pinta(); CONFERE(g_fotos == 1); g_area = {};
        { LARGE_INTEGER f, a, z; double ms = 0; QueryPerformanceFrequency(&f); for (int i = 0; i < 50; i++) { HDC d = GetDC(h); const RECT q{60, 9, 94, 18}; HBRUSH b = CreateSolidBrush(RGB(i * 5, 90, 200)); FillRect(d, &q, b); DeleteObject(b); ReleaseDC(h, d); GdiFlush(); QueryPerformanceCounter(&a); arrumar(); QueryPerformanceCounter(&z); ms += (z.QuadPart - a.QuadPart) * 1000. / f.QuadPart; } printf("tocando: %.3f ms por quadro\n", ms / 50); }
        g_relogio = 0x334455; g_rola = 7; pinta(); CONFERE(g_postos && std::abs(altura((int)g_bs.size() - 5) - 103) <= 2); g_relogio = 0; g_rola = 0; pinta(); CONFERE(vistos() == "atvzUe");
        // O menu: o automático marcado, ou a escolha; e o pedido diz a faixa certa.
        pedido(); g_responde = 4;
        SendMessageW(g_bs[1].h, WM_LBUTTONUP, 0, 0); const std::string p1 = pedido(); CONFERE(p1 == "4 V2 t");
        g_responde = 1; SendMessageW(g_bs[4].h, WM_LBUTTONUP, 0, 0); CONFERE(pedido() == "4 A2 -");
        g_responde = 0; SendMessageW(g_bs[4].h, WM_LBUTTONUP, 0, 0); CONFERE(pedido().empty());
    }
    { HMENU m = montarMenu(-2, 'U'); wchar_t t[64]; CONFERE(GetMenuItemCount(m) == 7 && !(GetMenuState(m, 1, MF_BYCOMMAND) & MF_CHECKED) && (GetMenuState(m, 3, MF_BYCOMMAND) & MF_CHECKED)); GetMenuStringW(m, 3, t, 64, MF_BYCOMMAND); CONFERE(!wcscmp(t, L"Música")); DestroyMenu(m);
      m = montarMenu(1, 'v'); CONFERE((GetMenuState(m, 1, MF_BYCOMMAND) & MF_CHECKED) && !(GetMenuState(m, 2, MF_BYCOMMAND) & MF_CHECKED)); DestroyMenu(m); }
    // Pedido que ninguém pegou ganha outro nome, com o mesmo texto; atendido, o mod para de insistir.
    { pedido(); pedir(L"icones-faixas-tipo", "1 V1 t"); const std::wstring era = g_pedido.onde; insistir(); CONFERE(g_pedido.onde == era);
      g_pedido.t -= 800; insistir(); CONFERE(g_pedido.onde != era && GetFileAttributesW(era.c_str()) == INVALID_FILE_ATTRIBUTES && pedido() == "1 V1 t"); g_pedido.t -= 800; insistir(); CONFERE(g_pedido.onde.empty()); }
    CONFERE(escolha(1, 2, 9).empty() && escolha(1, -3, 2) == "1 A3 z");
    // Faixa vazia não tem ícone; as opções tiram os de um tipo; e a de cima passa a ser legenda.
    escrever("5 en\nVv.t\nA...\n"); ouvir(); mudou(); CONFERE(vistos() == "tv");
    escrever("6 en\nVvi\nAooo\n"); ouvir(); mudou(); CONFERE(vistos() == "civooo");
    { const int n = (int)g_bs.size(); g_responde = 2; if (n) SendMessageW(g_bs[0].h, WM_LBUTTONUP, 0, 0); CONFERE(pedido().empty()); }  // legenda é sempre legenda
    g_comAudio = false; mudou(); CONFERE(vistos() == "civ"); g_comLegenda = false; g_comVideo = false; mudou(); CONFERE(g_bs.empty()); g_comAudio = g_comLegenda = g_comVideo = true;
    // Cabeçalho estreito: sem lugar, sem ícone; alargou, eles voltam.
    g_lugar.esq = 190; mudou(); CONFERE(g_bs.empty()); g_lugar.esq = 225; mudou(); CONFERE(vistos() == "civooo"); g_lugar.esq = 205;
    // Sem sequência: nada.
    escrever("7 en\nV\nA\n"); ouvir(); mudou(); CONFERE(g_bs.empty());
    CONFERE(!lerTipos("", g_tipos) && !lerTipos("8 pt\nVvv", g_tipos) && g_tipos.versao == 7);
    // Ida e volta não deixa nada para trás.
    escrever("9 en\nVvit\nAooo\n"); ouvir(); mudou(); const DWORD gdi = GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS), usr = GetGuiResources(GetCurrentProcess(), GR_USEROBJECTS);
    for (int i = 0; i < 50; i++) { g_rola = i % 9; pinta(); } g_rola = 0; pinta();
    CONFERE(GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS) <= gdi + 2 && GetGuiResources(GetCurrentProcess(), GR_USEROBJECTS) <= usr + 1);
    LARGE_INTEGER f, a, z; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&a); for (int i = 0; i < 100; i++) arrumar(); QueryPerformanceCounter(&z);
    printf("timeline parada: %.3f ms\n", (z.QuadPart - a.QuadPart) * 10. / f.QuadPart);
    esconder(); CONFERE(!FindWindowExW(h, nullptr, c.c_str(), nullptr)); DestroyWindow(h);
}
int wmain(int, wchar_t** argumentos) {
    fala::g_lingua = fala::kPortugues;
    setvbuf(stdout, nullptr, _IONBF, 0);
    Gdiplus::GdiplusStartupInput gi; ULONG_PTR gk; Gdiplus::GdiplusStartup(&gk, &gi, nullptr);
    EndPaint_Original = EndPaint;
    wchar_t t[600]; GetTempPathW(600, t);
    const std::wstring base = std::wstring(t) + L"th-icones-" + std::to_wstring(GetCurrentProcessId());
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str()); CreateDirectoryW(dados().c_str(), nullptr);
    const achar::Foto tl = abrirFoto(argumentos[2], L"foto-timeline.png");
    CONFERE(tl.w == 420 && tl.h == 313);
    if (!g_erros) { leitura(tl, argumentos[2]); antigo(argumentos[2]); figuras(argumentos[1]); botoes(tl); }
    DeleteFileW((dados() + L"\\icones-faixas-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str());
    RemoveDirectoryW((dados() + L"\\pedidos").c_str()); RemoveDirectoryW(dados().c_str()); RemoveDirectoryW(base.c_str());
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
