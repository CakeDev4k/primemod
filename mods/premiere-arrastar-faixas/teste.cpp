// Exercita "Arrastar nas faixas" sem Premiere: uma timeline de mentira, fora da tela, com
// os ícones de verdade, que responde a clique, realce e demora como a de lá.
#include <windows.h>
#include <map>
#include <string>
#include <vector>
static POINT g_falsoMouse{}; static bool g_falsoBotao = false, g_falsoEsc = false;
static HDC g_tela = nullptr;
static float g_esc = 1;
static SHORT falsaTecla(int k) { return (k == VK_LBUTTON && g_falsoBotao) || (k == VK_ESCAPE && g_falsoEsc) ? (SHORT)0x8000 : 0; }
#define GetAsyncKeyState falsaTecla
static bool g_falsoAlt = false;
#define GetKeyState(k) (SHORT)((k) == VK_MENU && g_falsoAlt ? -127 : 0)
#define GetCursorPos(p) (*(p) = g_falsoMouse, TRUE)
#define ScreenToClient(h, p) TRUE
#define GetDC(h) g_tela
#define ReleaseDC(h, d) 1
#define GetDpiForWindow(h) (UINT)(96 * g_esc)
static int g_fotos = 0, g_postos = 0;  // quantas vezes o mod olhou a tela, e quantas mexeu nos botões
#define BitBlt(...) (g_fotos++, BitBlt(__VA_ARGS__))
#define SetWindowPos(...) (g_postos++, SetWindowPos(__VA_ARGS__))
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#define TH_SEM_DIARIO
#include "mod.cpp"
#include "faixas-icones.h"

static int g_erros = 0, g_cliques = 0;
static std::string tudo();
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s  [%s cliques %d fase %d]\n", __LINE__, #c, tudo().c_str(), g_cliques, (int)g.fase); g_erros++; } } while (0)

struct Linha { char tipo; int y; bool on[5]; };  // tipo: C, V ou A; y é o centro
static std::vector<Linha> g_l;
static int g_demora = 0, g_mic = 0, g_fonte = 0, g_apertos = 0, g_hover = -1, g_hoverC = 0, g_ap = -1, g_apC = 0;
static bool g_comNome = true;
static bool g_realce = true, g_surda = false;
static COLORREF g_base = 0x0F0F0F;
static void icone(int x, int y, const unsigned* v, DWORD realce, bool escuro = false) {
    for (int j = 0; j < 16; j++) for (int i = 0; i < 24; i++) {
        unsigned c = v[j * 24 + i];
        if (c == 0x0F0F0F) c = realce ? realce : g_base;
        else if (escuro) c = 0x202020;
        SetPixel(g_tela, x + i, y - 8 + j, RGB(c >> 16 & 255, c >> 8 & 255, c & 255));
    }
}
static int g_antigo = 0;  // o visual do 24, com as colunas mais afastadas
static int col0(int c) { return kLugares[g_antigo][c] - 12; }
static void pintar() {
    RECT r = {0, 0, 210, 700}; HBRUSH b = CreateSolidBrush(g_base); HDC d = g_tela;
    // Desenha a 100% e amplia: serve para as outras escalas do Windows.
    HDC m = CreateCompatibleDC(d); HBITMAP bm = CreateCompatibleBitmap(d, 210, 700); HGDIOBJ v = SelectObject(m, bm);
    g_tela = m; FillRect(m, &r, b); DeleteObject(b);
    for (int i = 0; i < (int)g_l.size(); i++) {
        auto& l = g_l[i]; auto h = [&](int c) { return g_realce && g_hover == i && g_hoverC == c ? 0x2E2E2Eu : 0u; };
        icone(col0(0), l.y, l.on[0] ? kFechado : kAberto, h(0)); icone(col0(1), l.y, l.on[1] ? kAlvoSim : kAlvoNao, h(1)); icone(col0(2), l.y, l.on[2] ? kSyncSim : kSyncNao, h(2));
        if (l.tipo == 'A') {
            icone(col0(3), l.y, l.on[3] ? kMSim : kMNao, h(3)); icone(col0(4) + 24 + 3 * g_antigo, l.y, kMic, 0);
            icone(col0(4), l.y, kSNao, l.on[4] ? 0xE6C83Cu : h(4), l.on[4]);
        } else {
            icone(col0(3), l.y, l.on[3] ? kOlhoNao : l.on[0] ? kOlhoFraco : kOlhoSim, h(3));
            if (g_comNome) SetTextColor(m, RGB(200, 200, 200)), SetBkMode(m, TRANSPARENT), TextOutW(m, col0(3) + 27, l.y - 8, L"Subtitle", 8);
        }
    }
    g_tela = d; SetStretchBltMode(d, HALFTONE); SetBrushOrgEx(d, 0, 0, nullptr);
    if (g_esc == 1) BitBlt(d, 0, 0, 210, 700, m, 0, 0, SRCCOPY); else StretchBlt(d, 0, 0, (int)(210 * g_esc), (int)(700 * g_esc), m, 0, 0, 210, 700, SRCCOPY);
    GdiFlush(); SelectObject(m, v); DeleteObject(bm); DeleteDC(m);
}
static bool acha(LPARAM p, int& l, int& c) {
    float x = GET_X_LPARAM(p) / g_esc, y = GET_Y_LPARAM(p) / g_esc; l = -1;
    c = x < 12 ? -9 : x < 36 ? -1 : (int)(x - 36) / 24;
    if (g_antigo) { c = x < 42 ? -1 : 5; for (int k = 0; k < 5; k++) if (std::abs(x - kLugares[1][k]) <= 12) c = k; }
    for (int i = 0; i < (int)g_l.size(); i++) if (std::abs(g_l[i].y - y) <= 8) l = i;
    return l >= 0;
}
static bool g_noAperto = false; static int g_pintou = 0; static RECT g_area{};  // fora da tela o Windows diz que nada foi pintado: aqui se diz onde
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM p) {
    int l, c;
    if (m >= WM_MOUSEFIRST && m <= WM_MOUSELAST && w >> 16) { printf("FALHOU: a marca chegou ao Premiere\n"); g_erros++; }
    switch (m) {
    case WM_MOUSEMOVE: acha(p, l, c); if (l != g_hover || c != g_hoverC) { g_hover = l; g_hoverC = c; pintar(); } return 0;
    case WM_LBUTTONDOWN: g_apertos++; g_ap = acha(p, l, c) ? l : -1; g_apC = c;
        // O Premiere 27 troca a faixa alvo já ao apertar.
        if (g_noAperto && g_ap >= 0 && c == 1) { g_cliques++; g_l[l].on[1] = !g_l[l].on[1]; g_ap = -1; pintar(); }
        return 0;
    case WM_LBUTTONUP:
        if (acha(p, l, c) && l == g_ap && c == g_apC) {
            g_cliques++;
            if (c == -1) g_fonte++; else if (c == 5) g_mic++;
            else if (c >= 0 && c < 5 && !g_surda && (c < 4 || g_l[l].tipo == 'A')) { g_l[l].on[c] = !g_l[l].on[c]; if (g_demora) SetTimer(h, 1, g_demora, nullptr); else pintar(); }
        }
        g_ap = -1; return 0;
    case WM_TIMER: KillTimer(h, 1); pintar(); return 0;
    case WM_PAINT: { g_pintou++; PAINTSTRUCT ps; BeginPaint(h, &ps); if (g_area.right) ps.rcPaint = g_area; EndPaint_Hook(h, &ps); return 0; }
    }
    return DefWindowProcW(h, m, w, p);
}
static HWND g_jan = nullptr;
static void agenteDiz(int ativo, int num, int vivas = 0, int seq = 5) { HANDLE a = CreateFileW((dados() + L"\\solo-video-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str(), GENERIC_WRITE, FILE_SHARE_READ, nullptr, CREATE_ALWAYS, 0, nullptr); char b[32]; DWORD n; WriteFile(a, b, sprintf(b, "%d %d %d %d", ativo, num, vivas, seq), &n, nullptr); CloseHandle(a); }
// O pedido que a DLL deixou; apaga depois de ler.
static std::string pedido() { std::wstring d = dados() + L"\\pedidos\\"; WIN32_FIND_DATAW x; HANDLE h = FindFirstFileW((d + L"solo-video-*").c_str(), &x); if (h == INVALID_HANDLE_VALUE) return ""; FindClose(h); HANDLE a = CreateFileW((d + x.cFileName).c_str(), GENERIC_READ, 0, nullptr, OPEN_EXISTING, 0, nullptr); char b[32]{}; DWORD n; ReadFile(a, b, 31, &n, nullptr); CloseHandle(a); DeleteFileW((d + x.cFileName).c_str()); return b; }
static void bombear(int ms) { ULONGLONG f = GetTickCount64() + ms; MSG m; do { while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m); Sleep(1); } while (GetTickCount64() < f); }
static void real(UINT m, float x, float y) {
    g_falsoMouse = {(LONG)(x * g_esc), (LONG)(y * g_esc)}; g_falsoBotao = m != WM_LBUTTONUP;
    PostMessageW(g_jan, m, g_falsoBotao ? MK_LBUTTON : 0, MAKELPARAM(g_falsoMouse.x, g_falsoMouse.y)); bombear(4);
}
static void puxa(float x, float a, float b, int passos = 6, int fim = 400) {
    g_falsoBotao = false; PostMessageW(g_jan, WM_MOUSEMOVE, 0, MAKELPARAM((int)(x * g_esc), (int)(a * g_esc))); bombear(3);
    real(WM_LBUTTONDOWN, x, a);
    for (int i = 1; i <= passos; i++) real(WM_MOUSEMOVE, x, a + (b - a) * i / passos);
    real(WM_LBUTTONUP, x, b); bombear(fim);
}
static std::string col(int c) { std::string s; for (auto& l : g_l) s += l.on[c] ? '1' : '0'; return s; }
static std::string tudo() { std::string s; for (int c = 0; c < 5; c++) s += col(c) + ' '; return s; }
static void nova() {
    g_l.clear(); int y = 20;
    for (int i = 0; i < 3; i++, y += 25) g_l.push_back({'C', y, {false, true, true, false, false}});
    for (int i = 0; i < 8; i++, y += 17) g_l.push_back({'V', y, {false, true, true, false, false}});
    y += 4;
    for (int i = 0; i < 8; i++, y += 17) g_l.push_back({'A', y, {false, true, true, false, false}});
    g_mic = g_fonte = g_cliques = g_apertos = 0; g_hover = -1; pintar();
}

// Sem argumento: tudo. Com uma escala (1, 1.25…): só ela. O .ps1 roda as escalas lado a lado.
int main(int n, char** v) {
    setvbuf(stdout, nullptr, _IONBF, 0);
    static ThApi api{}; api.inteiro = [](size_t, const wchar_t*) { return 1; }; api.ganchar = [](size_t, void* alvo, void*, void** o) { *o = alvo; return 1; }; EndPaint_Original = EndPaint; Th_Conectar(&api, 0);
    wchar_t tmp[MAX_PATH]; GetTempPathW(MAX_PATH, tmp); std::wstring casa = std::wstring(tmp) + L"mods-solo-" + std::to_wstring(GetCurrentProcessId()); CreateDirectoryW(casa.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", casa.c_str()); CreateDirectoryW(dados().c_str(), nullptr);
    { WNDCLASSW s{}; s.hInstance = eu(); std::wstring k = classe(L"ThSolo"); s.lpfnWndProc = procS; s.lpszClassName = k.c_str(); RegisterClassW(&s); }
    WNDCLASSW c{}; c.lpfnWndProc = proc; c.lpszClassName = L"FaixasFalsas"; RegisterClassW(&c);
    g_jan = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, c.lpszClassName, L"DroverLord - TabPanel Window", WS_POPUP, -4000, 0, 515, 1400, nullptr, nullptr, nullptr, nullptr);
    ShowWindow(g_jan, SW_SHOWNOACTIVATE);
    BITMAPINFO bi{}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), 515, -1400, 1, 32, BI_RGB}; void* px;
    g_tela = CreateCompatibleDC(nullptr); SelectObject(g_tela, CreateDIBSection(g_tela, &bi, 0, &px, nullptr, 0));
    g_gancho = SetWindowsHookExW(WH_GETMESSAGE, mensagens, nullptr, GetCurrentThreadId());
    auto Y = [](int i) { return (float)g_l[i].y; };
    // O visual antigo se descobre pela imagem, e o novo volta sozinho.
    g_antigo = 1; nova(); g_l[3].on[0] = g_l[12].on[3] = g_l[13].on[4] = true; g_l[4].on[2] = false; pintar();
    { Foto f; fotografar(g_jan, f); auto fs = faixas(f); CONFERE(fs.size() == g_l.size() && kX == kLugares[1]);
      for (size_t i = 0; i < std::min(fs.size(), g_l.size()); i++) for (int c = 0; c < 5; c++) { int s = estado(f, fs[i].y, c); if (s >= 0) CONFERE((s & 1) == (int)g_l[i].on[c]); else CONFERE(c == 4 && g_l[i].tipo != 'A'); } }
    kX = kLugares[0]; nova(); puxa(54, Y(1), Y(5)); CONFERE(col(0) == "0111110000000000000");  // já no primeiro clique
    nova(); puxa(164, Y(12), Y(15)); CONFERE(col(4) == "0000000000001111000" && g_mic == 0);
    g_antigo = 0; nova(); { Foto f; fotografar(g_jan, f); CONFERE(faixas(f).size() == g_l.size() && kX == kLugares[0]); }
    const float so = n > 1 ? (float)atof(v[1]) : 0;
    for (float esc : {1.f, 1.25f, 1.5f, 1.75f, 2.f}) for (int demora : {0, 120}) {
        if (so && so != esc) continue;
        g_esc = esc; g_demora = demora; int antes = g_erros;
        nova(); g_l[3].on[0] = g_l[4].on[2] = g_l[5].on[3] = g_l[12].on[3] = g_l[13].on[4] = true; g_l[4].on[2] = false; g_l[6].on[1] = false; pintar();
        { Foto f; fotografar(g_jan, f); auto fs = faixas(f); CONFERE(fs.size() == g_l.size());
          for (size_t i = 0; i < std::min(fs.size(), g_l.size()); i++) for (int c = 0; c < 5; c++) { int s = estado(f, fs[i].y, c), quer = c == 4 && g_l[i].tipo != 'A' ? -1 : g_l[i].on[c] | (c >= 3 && g_l[i].tipo == 'A' ? 2 : 0); if (s != quer) { printf("  %.2f: faixa %d coluna %d leu %d, era %d (y %.1f, centro %d)\n", esc, (int)i, c, s, quer, fs[i].y, g_l[i].y); g_erros++; } } }
        nova(); real(WM_LBUTTONDOWN, 48, Y(4)); real(WM_LBUTTONUP, 48, Y(4)); bombear(150); CONFERE(col(0) == "0000100000000000000" && g_apertos == 1 && g.fase == kNada);
        // Cada coluna, para baixo e para cima; as que já estão iguais não são tocadas.
        nova(); g_l[6].on[3] = true; pintar(); puxa(120, Y(3), Y(8)); CONFERE(col(3) == "0001111110000000000" && g_cliques == 5);
        puxa(120, Y(8), Y(3)); CONFERE(col(3) == "0000000000000000000");
        nova(); puxa(72, Y(12), Y(4), 3); CONFERE(col(1) == "1111000000000111111");
        nova(); g_l[5].on[2] = false; pintar(); puxa(96, Y(3), Y(7)); CONFERE(col(2) == "1110000011111111111");
        puxa(96, Y(7), Y(3)); CONFERE(col(2) == "1111111111111111111");
        nova(); g_l[5].on[0] = true; pintar(); puxa(48, Y(1), Y(13), 2); CONFERE(col(0) == "0111111111111100000");
        puxa(48, Y(13), Y(1), 1); CONFERE(col(0) == "0000000000000000000");
        nova(); g_l[13].on[3] = true; pintar(); puxa(120, Y(11), Y(16)); CONFERE(col(3) == "0000000000011111100");
        nova(); puxa(144, Y(12), Y(15)); CONFERE(col(4) == "0000000000001111000" && g_mic == 0);
        // O olho não passa para o M do áudio, nem o S para o nome das faixas de vídeo.
        nova(); puxa(120, Y(8), Y(15)); CONFERE(col(3) == "0000000011100000000");
        nova(); puxa(144, Y(13), Y(6)); CONFERE(col(4) == "0000000000011100000");
        // Faixa travada tem o olho mais fraco: continua valendo como aceso.
        nova(); g_l[5].on[0] = true; pintar(); puxa(120, Y(7), Y(3)); CONFERE(col(3) == "0001111100000000000");
        // Vai e volta não desfaz.
        nova(); g_falsoBotao = false; real(WM_LBUTTONDOWN, 72, Y(3)); for (int i : {5, 8, 4, 3, 7}) real(WM_MOUSEMOVE, 72, Y(i)); bombear(300); real(WM_LBUTTONUP, 72, Y(7)); bombear(150); CONFERE(col(1) == "1110000001111111111");
        // Fora do que o mod cuida: o Premiere recebe tudo como sempre.
        nova(); puxa(168, Y(12), Y(15)); CONFERE(g_apertos == 1 && g_mic == 0 && g.fase == kNada);
        nova(); puxa(24, Y(5), Y(9)); CONFERE(g_apertos == 1 && g_fonte == 0);
        nova(); puxa(190, Y(5), Y(9)); CONFERE(g_apertos == 1 && g_cliques == 0);
        // Solo de vídeo: só nas faixas de vídeo com o lugar livre.
        g_ps.clear(); g_ps.emplace_back(); g_ps[0].h = g_jan; g_soloAtivo = false; g_lote = {}; g_num = g_seq = 0; g_pediu = 0;
        nova(); arrumar(g_ps[0]); CONFERE(g_ps[0].linhas && g_ps[0].bs.empty());
        g_comNome = false; for (int i = 0; i < 3; i++) g_l.erase(g_l.begin()); pintar(); arrumar(g_ps[0]);
        CONFERE(g_ps[0].bs.size() == 8);
        if (g_ps[0].bs.size() == 8) {
            auto aperta = [](int i) { HWND h = g_ps[0].bs[i].h; SendMessageW(h, WM_LBUTTONDOWN, 0, MAKELPARAM(5, 5)); SendMessageW(h, WM_LBUTTONUP, 0, MAKELPARAM(5, 5)); };
            auto ouve = [] { bombear(5); ouvirAgente(); seguir(); };
            auto acesos = [] { std::string s; for (auto& b : g_ps[0].bs) s += b.aceso ? '1' : '0'; return s; };
            auto olhos = [] { return col(3).substr(0, 8); };
            // Espera só o que o clique pede: a tela muda e o pedido sai, sem o agente responder nada.
            auto assenta = [] { for (int i = 0; i < 100 && g_lote.h; i++) bombear(10); return pedido(); };
            RECT r; GetClientRect(g_ps[0].bs[2].h, &r); CONFERE(r.right == (int)(24 * esc + .5f)); POINT o{}; ClientToScreen(g_ps[0].bs[2].h, &o); RECT jr; GetWindowRect(g_jan, &jr); CONFERE(std::abs(o.y - jr.top + r.bottom / 2.f - Y(2) * esc) < 1.2f * esc + .5f);  // um ponto da leitura e meio do arredondamento
            // Com o Tema, o cabeçalho ao lado do S tem outro tom, e há uma linha entre as faixas: o botão continua os dois, sem remendo.
            { const float div = std::floor(g_ps[0].bs[2].y - g_ps[0].alto + 1); const int cx = kX[kSolo];
              auto enche = [&](float x0, float y0, float x1, float y1, COLORREF c) { RECT q = {(LONG)(x0 * esc), (LONG)(y0 * esc), (LONG)(x1 * esc), (LONG)(y1 * esc)}; HBRUSH b = CreateSolidBrush(c); FillRect(g_tela, &q, b); DeleteObject(b); };
              enche((float)cx - 9, 0, 210, 700, 0x191919); enche(0, div - 1, 210, div + 1, 0x404040); GdiFlush();
              g_ps[0].cru.clear(); arrumar(g_ps[0]); CONFERE(g_ps[0].bs.size() == 8);
              GetClientRect(g_ps[0].bs[2].h, &r); BITMAPINFO bi{}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), r.right, -r.bottom, 1, 32, BI_RGB}; DWORD* q = nullptr; HDC md = CreateCompatibleDC(nullptr); HBITMAP mb = CreateDIBSection(md, &bi, DIB_RGB_COLORS, (void**)&q, nullptr, 0); HGDIOBJ mv = SelectObject(md, mb);
              pintarS(g_ps[0].bs[2].h, md); GdiFlush(); int meio = 0, linha = 0, outro = 0;
              for (int y = 0; y < r.bottom; y++) { const DWORD k = q[y * r.right + 1] & 0xFFFFFF; if (dif(k, 0x191919) <= 1) meio++; else if (dif(k, 0x404040) <= 0x28 && k > 0x191919) linha++; else outro++; CONFERE(k == (q[y * r.right + r.right - 2] & 0xFFFFFF)); }
              if (outro || !linha || meio < r.bottom * 2 / 3) printf("  S ao lado: %d fundo, %d linha, %d outro, de %ld\n", meio, linha, outro, r.bottom); CONFERE(!outro && linha && meio >= r.bottom * 2 / 3);
              SelectObject(md, mv); DeleteObject(mb); DeleteDC(md); pintar(); g_ps[0].cru.clear(); arrumar(g_ps[0]); }
            g_falsoBotao = false; agenteDiz(0, 0); g_cliques = 0; g_l[1].on[3] = true; pintar();
            // O S acende dentro do próprio clique, e os olhos mudam sem esperar ninguém.
            aperta(2); CONFERE(acesos() == "00100000"); bombear(1); CONFERE(olhos() == "11011111" && g_cliques == 6);
            CONFERE(assenta() == "1 liga 01000000 11011111");
            // Somar outra, tirar uma, e tirar a última: volta como estava, com a V que já era escondida.
            aperta(5); CONFERE(acesos() == "00100100"); CONFERE(assenta() == "2 muda 11011111 11011011" && olhos() == "11011011");
            agenteDiz(1, 2, 2); ouve(); CONFERE(g_soloAtivo && g_vivas == 2);
            aperta(2); CONFERE(assenta() == "3 muda 11011011 11111011" && olhos() == "11111011");
            aperta(5); CONFERE(acesos() == "00000000"); CONFERE(assenta() == "4 sai 11111011 01000000" && olhos() == "01000000");
            // Vários cliques sem respirar: conta o que foi pedido, e não a tela atrasada.
            agenteDiz(0, 4); ouve(); aperta(0); aperta(3); aperta(0); CONFERE(acesos() == "00010000"); CONFERE(assenta() == "7 liga 01000000 11101111" && olhos() == "11101111");
            aperta(3); aperta(3); CONFERE(assenta() == "9 muda 11101111 11101111" && olhos() == "11101111" && acesos() == "00010000");
            // O agente atrasado repete o de antes: não apaga o que a pessoa acabou de acender.
            agenteDiz(0, 4); ouve(); CONFERE(g_soloAtivo); agenteDiz(1, 9, 1); ouve();
            // Outra faixa acesa fora da tela: tirar a última daqui não encerra o solo.
            agenteDiz(1, 9, 2); ouve(); aperta(3); CONFERE(g_soloAtivo && assenta() == "10 muda 11101111 11111111");
            agenteDiz(0, 10); ouve(); for (int i = 0; i < 8; i++) g_l[i].on[3] = false; pintar();
            // Painel recarregado no meio do solo: sem lembrança aqui, quem devolve é o agente.
            for (int i = 0; i < 8; i++) g_l[i].on[3] = i != 4; pintar(); agenteDiz(1, 10, 1); ouve(); CONFERE(acesos() == "00001000"); g_cliques = 0;
            aperta(4); CONFERE(assenta() == "11 sai 11110111 11110111" && g_cliques == 0 && acesos() == "00000000");
            agenteDiz(0, 11); for (int i = 0; i < 8; i++) g_l[i].on[3] = false; pintar(); ouve();
            // Olho que não obedece: não insiste (outro clique poderia desfazer), avisa o agente e segue.
            g_surda = true; aperta(6); bombear(900); CONFERE(!g_lote.h && pedido() == "12 liga 00000000 11111101"); g_surda = false; g_soloAtivo = false; agenteDiz(0, 12); ouve();
            // A divisória arrastada: a cada movimento os S já estão no lugar, sem esperar o relógio.
            { float pior = 0; for (int k = 0; k < 20; k++) { for (auto& l : g_l) l.y += k < 10 ? 5 : -5; pintar(); PostMessageW(g_jan, WM_MOUSEMOVE, MK_LBUTTON, MAKELPARAM((int)(300 * esc), 300)); MSG m; for (int n = 0; n < 6 && PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE); n++) DispatchMessageW(&m);
                if (g_ps[0].bs.size() != 8) { pior = 999; break; } for (int i = 0; i < 8; i++) { POINT q{}; ClientToScreen(g_ps[0].bs[i].h, &q); GetClientRect(g_ps[0].bs[i].h, &r); pior = std::max(pior, std::abs(q.y - jr.top + r.bottom / 2.f - Y(i) * esc) / esc); } }
              if (pior >= 2.2f) printf("  pior distancia %.1f\n", pior); CONFERE(pior < 2.2f); }
            // Pintou direto, sem passar pela fila, e a thread segue ocupada: os S já estão no lugar quando a pintura acaba.
            { float pior = 0; for (int k = 0; k < 6; k++) { for (auto& l : g_l) l.y += k < 3 ? 17 : -17; pintar(); InvalidateRect(g_jan, nullptr, FALSE); UpdateWindow(g_jan);
                if (g_ps[0].bs.size() != 8) { pior = 999; break; } for (int i = 0; i < 8; i++) { POINT q{}; ClientToScreen(g_ps[0].bs[i].h, &q); GetClientRect(g_ps[0].bs[i].h, &r); pior = std::max(pior, std::abs(q.y - jr.top + r.bottom / 2.f - Y(i) * esc) / esc); } }
              if (pior >= 2.2f) printf("  pior distancia pintando direto %.1f\n", pior); CONFERE(pior < 2.2f); }
            // Um programa que espia o redesenho antes de atender, como o Premiere: ele tem de acontecer, e logo.
            { bombear(30); g_pintou = 0; InvalidateRect(g_jan, nullptr, FALSE); MSG m; int voltas = 0;
              for (; voltas < 200 && !g_pintou; voltas++) { PeekMessageW(&m, nullptr, 0, 0, PM_NOREMOVE); if (PeekMessageW(&m, nullptr, 0, WM_PAINT - 1, PM_REMOVE) || PeekMessageW(&m, nullptr, WM_PAINT + 1, 0xFFFF, PM_REMOVE) || PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m); }
              CONFERE(g_pintou && voltas < 40); }
            // Solta e fica parado: o relógio rápido se desliga.
            bombear(500); CONFERE(!g_rapido);
            // Tocando: o relógio da timeline muda a cada quadro, e as faixas não. Um olhar por desenho, e nada se refaz.
            { auto tique = [](int k) { RECT q = {(LONG)(17 * g_esc), (LONG)(9 * g_esc), (LONG)(93 * g_esc), (LONG)(18 * g_esc)}; HBRUSH b = CreateSolidBrush(RGB(60 + k * 7 % 190, 90, 200)); FillRect(g_tela, &q, b); DeleteObject(b); GdiFlush(); };
              tique(99); arrumar(g_ps[0]); arrumar(g_ps[0]); g_fotos = g_postos = g_pintou = 0; const ULONGLONG t0 = GetTickCount64();
              for (int k = 0; k < 40; k++) { tique(k); InvalidateRect(g_jan, nullptr, FALSE); bombear(16); }
              const int batidas = (int)((GetTickCount64() - t0) / 100) + 3; if (g_postos || g_fotos > g_pintou + batidas) printf("  tocando: %d desenhos, %d olhares, %d botoes postos\n", g_pintou, g_fotos, g_postos); CONFERE(g_pintou > 20 && !g_postos && g_fotos <= g_pintou + batidas);
              LARGE_INTEGER a, b, q; QueryPerformanceFrequency(&q); QueryPerformanceCounter(&a); for (int k = 0; k < 100; k++) { tique(k); arrumar(g_ps[0]); } QueryPerformanceCounter(&b); if (esc == 1 && !demora) printf("tocando %.2f ms por olhar\n", (b.QuadPart - a.QuadPart) * 10. / q.QuadPart);
              // Só a agulha, nos clipes, ou só o relógio: nem se olha.
              auto so = [](RECT q) { g_area = {(LONG)(q.left * g_esc), (LONG)(q.top * g_esc), (LONG)(q.right * g_esc), (LONG)(q.bottom * g_esc)}; g_fotos = 0; InvalidateRect(g_jan, nullptr, FALSE); UpdateWindow(g_jan); g_area = {}; return g_fotos; };
              CONFERE(!so({300, 0, 310, 600}) && !so({17, 9, 93, 18}) && so({17, 9, 310, 600}) == 1);
              // Rolou logo depois: os S andam, com o relógio diferente e tudo.
              for (auto& l : g_l) l.y += 17; pintar(); InvalidateRect(g_jan, nullptr, FALSE); bombear(30); { POINT q{}; ClientToScreen(g_ps[0].bs[3].h, &q); GetClientRect(g_ps[0].bs[3].h, &r); CONFERE(std::abs(q.y - jr.top + r.bottom / 2.f - Y(3) * esc) / esc < 2.2f); } for (auto& l : g_l) l.y -= 17; pintar(); bombear(250); }
            g_comSolo = false; g_ps[0].cru.clear(); arrumar(g_ps[0]); CONFERE(g_ps[0].bs.empty()); g_comSolo = true;
        }
        // Sessenta sequências abertas antes: as abas escondidas não atrasam os S da que acabou de abrir.
        { largar(); std::vector<HWND> abas; for (int i = 0; i < 60; i++) { abas.push_back(CreateWindowExW(0, L"STATIC", L"", WS_POPUP, 0, 0, 9, 9, nullptr, nullptr, nullptr, nullptr)); g_ps.emplace_back(); g_ps.back().h = abas.back(); g_ps.back().linhas = i % 2; }
          g_ps.emplace_back(); g_ps.back().h = g_jan; g_procura = 0; g_batida = 0; int n = 0;
          auto tem = [] { auto p = std::find_if(g_ps.begin(), g_ps.end(), [](const Painel& x) { return x.h == g_jan; }); return p != g_ps.end() && p->bs.size() == 8; };
          while (n < 50 && !tem()) { batida(); n++; }
          if (n > 8) printf("  a aba nova esperou %d batidas\n", n); CONFERE(n <= 8); for (HWND h : abas) DestroyWindow(h); }
        largar(); g_comNome = true; g_soloAtivo = false;
        if (g_erros > antes) printf("  (escala %.2f, demora %d)\n", esc, demora);
    }
    g_esc = 1; g_demora = 0;
    g_noAperto = true; nova(); puxa(72, Y(4), Y(9)); CONFERE(col(1) == "1111000000111111111" && g_cliques == 6);
    // O Premiere guarda os movimentos: só o DOWN e o UP passam pela fila.
    nova(); real(WM_LBUTTONDOWN, 72, Y(4)); g_falsoMouse = {72, (LONG)Y(9)}; bombear(300); CONFERE(col(1) == "1111000000111111111"); real(WM_LBUTTONUP, 72, Y(9)); bombear(100); CONFERE(g_cliques == 6 && g.fase == kNada);
    g_noAperto = false;
    if (so && so != 1) { printf(g_erros ? "%.2f: %d erros\n" : "%.2f: tudo certo\n", so, g_erros); return g_erros != 0; }
    // Shift continua sendo o "todas" do Premiere.
    nova(); PostMessageW(g_jan, WM_LBUTTONDOWN, MK_LBUTTON | MK_SHIFT, MAKELPARAM(48, (int)Y(3))); bombear(5); CONFERE(g.fase == kNada);
    nova(); g_falsoAlt = true; puxa(48, Y(3), Y(8)); g_falsoAlt = false; CONFERE(col(0) == "0000000000000000000");
    // Esc no meio para ali; botão que não responde não vira clique em mais nada.
    nova(); g_falsoBotao = false; real(WM_LBUTTONDOWN, 72, Y(3)); real(WM_MOUSEMOVE, 72, Y(4)); g_falsoEsc = true; bombear(40); g_falsoEsc = false; real(WM_MOUSEMOVE, 72, Y(9)); real(WM_LBUTTONUP, 72, Y(9)); bombear(100); CONFERE(col(1).substr(5) == "11111111111111" && g.fase == kNada);
    // Tema claro e fundo colorido.
    for (COLORREF f : {RGB(35, 35, 35), RGB(20, 26, 44)}) { g_base = f; nova(); puxa(48, Y(3), Y(8)); CONFERE(col(0) == "0001111110000000000"); puxa(96, Y(3), Y(8)); CONFERE(col(2) == "1110000001111111111"); }
    g_base = 0x0F0F0F;
    // Outro painel, com outra coisa desenhada: nada é tomado.
    nova(); { RECT r = {0, 0, 210, 700}; FillRect(g_tela, &r, (HBRUSH)GetStockObject(GRAY_BRUSH)); } real(WM_LBUTTONDOWN, 48, 100); CONFERE(g.fase == kNada); real(WM_LBUTTONUP, 48, 100);
    // Custo de um aperto, e nada vazando.
    nova(); Foto ff; LARGE_INTEGER a, b, q; QueryPerformanceFrequency(&q); DWORD g0 = GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS); QueryPerformanceCounter(&a);
    for (int i = 0; i < 200; i++) { fotografar(g_jan, ff); faixas(ff); } QueryPerformanceCounter(&b);
    CONFERE(GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS) <= g0); printf("leitura %.2f ms\n", (b.QuadPart - a.QuadPart) * 1000. / q.QuadPart / 200);
    // Timeline parada, como durante a reprodução: a imagem igual quase não custa.
    { std::vector<DWORD> cru; bool igual = false; fotografar(g_jan, ff, &cru, &igual); QueryPerformanceCounter(&a); for (int i = 0; i < 200; i++) { igual = false; fotografar(g_jan, ff, &cru, &igual); CONFERE(igual); } QueryPerformanceCounter(&b); printf("parada %.2f ms\n", (b.QuadPart - a.QuadPart) * 1000. / q.QuadPart / 200); }
    // Entra sozinho quando a janela principal aparece, funciona, e sai no meio de um arrasto.
    UnhookWindowsHookEx(g_gancho); g_gancho = nullptr; CONFERE(Wh_ModInit()); bombear(100); CONFERE(!g_gancho);
    { HMENU mm = CreateMenu(); for (int i = 0; i < 6; i++) AppendMenuW(mm, MF_STRING, 1 + i, L"x");
      HWND pr = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, c.lpszClassName, L"", WS_OVERLAPPED, -4000, 0, 300, 200, nullptr, mm, nullptr, nullptr); ShowWindow(pr, SW_SHOWNOACTIVATE); bombear(1300); CONFERE(g_gancho);
      nova(); puxa(48, Y(3), Y(8)); CONFERE(col(0) == "0001111110000000000");
      nova(); g_falsoBotao = false; real(WM_LBUTTONDOWN, 72, Y(3)); real(WM_MOUSEMOVE, 72, Y(6)); Wh_ModBeforeUninit(); int q0 = g_cliques; real(WM_MOUSEMOVE, 72, Y(9)); real(WM_LBUTTONUP, 72, Y(9)); bombear(200); CONFERE(g.fase == kNada && g_cliques <= q0 + 1); DestroyWindow(pr); }
    DestroyWindow(g_jan);
    printf(g_erros ? "%d erros\n" : "tudo certo\n", g_erros); return g_erros != 0;
}
