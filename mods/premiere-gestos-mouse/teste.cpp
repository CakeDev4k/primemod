// Exercita os Gestos do mouse sem Premiere: uma timeline, um monitor e uns Controles de efeito de
// mentira, com réguas e ícones de verdade, que anotam cada mensagem e as teclas que viram nela.
#include <windows.h>
#include <string>
#include <thread>
static int g_real = 0;  // as teclas "de verdade" da pessoa: Alt 1, Shift 2, Ctrl 4
static HCURSOR g_cur = nullptr;
static float g_esc = 1;
#define GetDpiForWindow(h) (UINT)(96 * g_esc)
#define GetCursor() g_cur
#define WindowFromPoint(p) (HWND) nullptr
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include "../premiere-arrastar-faixas/faixas-icones.h"

static int g_erros = 0;
static std::string g_diario;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d (escala %.2f): %s\n   %s\n", __LINE__, g_esc, #c, g_diario.c_str()); g_erros++; } } while (0)

static HWND g_raiz, g_time, g_mon, g_img, g_efe;
static int S(int v) { return (int)(v * g_esc + .5f); }
static bool g_semRegua = false;
static float g_vao = 6.4f;
static int g_agulha = 400;
static int g_correu = 0;  // quanto a timeline andou para o lado; um giro anda 37
static int g_rolou = 0;  // quanto as faixas desceram
static COLORREF g_fundo = RGB(12, 12, 12), g_traco = RGB(141, 141, 141);

static SHORT WINAPI teclaReal(int k) { return (k == VK_MENU && g_real & kAlt) || (k == VK_SHIFT && g_real & kShift) || (k == VK_CONTROL && g_real & kCtrl) ? (SHORT)0xFF80 : 0; }
static SHORT WINAPI teclaRealA(int) { return 0; }
static BOOL WINAPI mouseReal(LPPOINT p) { *p = {-1, -1}; return TRUE; }

static void ret(HDC d, int x, int y, int w, int h, COLORREF c) { RECT r{x, y, x + w, y + h}; HBRUSH b = CreateSolidBrush(c); FillRect(d, &r, b); DeleteObject(b); }
static void regua(HDC d, int x0, int x1, int y, int agulha, float vao = 6.4f) {
    int i = 0;
    for (float x = (float)S(x0) + 5; x < S(x1); x += vao * g_esc, i++) ret(d, (int)x, S(y) - S(i % 10 ? 5 : 12), std::max(1, (int)g_esc), S(i % 10 ? 5 : 12), g_traco);
    ret(d, S(agulha), S(y) - S(12), S(9), S(12), RGB(70, 150, 255));
}
static int g_antigo = 0;  // o visual do 24
static bool g_imaAceso = false;
static COLORREF g_aceso = RGB(45, 140, 235);
static void pintar(HWND h, HDC d) {
    RECT c; GetClientRect(h, &c); ret(d, 0, 0, c.right, c.bottom, g_fundo);
    if (h == g_time) {
        if (!g_semRegua) {
            // Riscos e numeros correm juntos, presos a regiao da regua.
            HRGN so = CreateRectRgn(S(205), 0, S(768), c.bottom); SelectClipRgn(d, so); DeleteObject(so);
            const float v = g_vao * g_esc, ini = std::fmod((float)g_correu * g_esc + 5 + 4000 * v, v);
            for (float x = S(205) + ini; x < S(768); x += v) ret(d, (int)x, S(57) - S(5), std::max(1, (int)g_esc), S(5), g_traco);
            for (int i = -20; i < 40; i++) ret(d, S(220 + i * 90 + g_correu), S(36), S(12 + (i & 3) * 9 + (i & 7) * 3), S(7), g_traco);
            // A agulha afina embaixo ate virar um risco.
            ret(d, S(g_agulha - 4), S(45), S(9), S(8), RGB(70, 150, 255));
            for (int k = 0; k < 4; k++) ret(d, S(g_agulha - 3 + k), S(53 + k), S(g_agulha + 4 - k) - S(g_agulha - 3 + k), S(54 + k) - S(53 + k), RGB(70, 150, 255));
            SelectClipRgn(d, nullptr);
        }
        ret(d, S(205), S(58), S(80), S(2), RGB(255, 255, 0));
        // Os botões do alto: o primeiro sempre aceso, o do meio é o ímã, com o desenho dele por cima.
        const COLORREF aceso = g_fundo > 0x808080 ? RGB(190, 190, 195) : RGB(75, 75, 75);
        if (g_antigo) { for (int x : {57, 64}) ret(d, S(x), S(31), S(3), S(10), g_imaAceso ? g_aceso : RGB(180, 180, 180)); ret(d, S(127), S(30), S(7), S(9), RGB(180, 180, 180)); }
        else ret(d, S(12), S(28), S(24), S(24), aceso);
        if (g_imaAceso && !g_antigo) ret(d, S(44), S(28), S(24), S(24), aceso);
        ret(d, S(52), S(35), S(2), S(10), g_traco); ret(d, S(58), S(35), S(2), S(10), g_traco); ret(d, S(52), S(35), S(8), S(2), g_traco);
        for (int i = 0; i < 6; i++) {
            int y = 130 + i * 41 + g_rolou;
            for (int j = 0; j < 16; j++) for (int k = 0; k < 24; k++) {
                unsigned v = kSyncNao[j * 24 + k];
                if (v != 0x0F0F0F) ret(d, S(84 + 14 * g_antigo + k), S(y - 8 + j), S(85 + 14 * g_antigo + k) - S(84 + 14 * g_antigo + k), S(y - 7 + j) - S(y - 8 + j), g_fundo > 0x808080 ? RGB(255 - (v >> 16 & 255), 255 - (v >> 8 & 255), 255 - (v & 255)) : RGB(v >> 16 & 255, v >> 8 & 255, v & 255));
            }
            ret(d, S(40), S(y - 3 - i), S(10 + i * 3), S(6 + i), RGB(200, 200, 200));
        }
    } else if (h == g_mon) regua(d, 12, 420, 380, 40);
    else if (h == g_efe) regua(d, 260, 480, 50, 300);
}
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    const char* n = m == WM_MOUSEWHEEL ? "roda" : m == WM_LBUTTONDOWN ? "aperta" : m == WM_LBUTTONUP ? "solta" : m == WM_MBUTTONDOWN ? "meio" : m == WM_MBUTTONUP ? "meio-solta" : m == WM_LBUTTONDBLCLK ? "duplo" : m == WM_MOUSEMOVE && t_f.sim && t_f.teclas == (kEsq | kShift) ? "puxa" : nullptr;
    if (n) {
        POINT p{GET_X_LPARAM(l), GET_Y_LPARAM(l)}, q;
        if (m == WM_MOUSEWHEEL) ScreenToClient(h, &p);
        std::string t = std::string(h == g_time ? "T:" : h == g_mon ? "M:" : h == g_efe ? "E:" : "I:") + n;
        // O Premiere olha as teclas, o mouse e a mensagem: os três precisam contar a mesma história.
        if (GetAsyncKeyState_Hook(VK_MENU) < 0) t += "+alt";
        if (GetKeyState_Hook(VK_CONTROL) < 0) t += "+ctrl";
        if (GetKeyState_Hook(VK_SHIFT) < 0) t += "+shift";
        if (GetKeyState_Hook(VK_LBUTTON) < 0) t += "+esq";
        if (m == WM_MOUSEWHEEL) t += "(" + std::to_string(GET_WHEEL_DELTA_WPARAM(w)) + ")";
        if (t_f.sim) { GetCursorPos_Hook(&q); ScreenToClient(h, &q); if (q.x != p.x || q.y != p.y) t += "!mouse"; if (((w & MK_SHIFT) != 0) != ((t_f.teclas & kShift) != 0)) t += "!mk"; }
        t += "@" + std::to_string((int)(p.x / g_esc + .5f)) + "," + std::to_string((int)(p.y / g_esc + .5f)) + " ";
        g_diario += t;
        if (m == WM_MOUSEWHEEL && h == g_time && GetKeyState_Hook(VK_CONTROL) < 0) { g_rolou += GET_WHEEL_DELTA_WPARAM(w) / 120 * 23; InvalidateRect(h, nullptr, FALSE); }
        if (m == WM_MOUSEWHEEL && h == g_time && t_f.sim && !t_f.teclas) { g_correu += GET_WHEEL_DELTA_WPARAM(w) / 120 * 37; InvalidateRect(h, nullptr, FALSE); }
        return 0;
    }
    if (m == WM_PAINT) { PAINTSTRUCT s; HDC d = BeginPaint(h, &s); pintar(h, d); EndPaint(h, &s); return 0; }
    if (m == WM_ERASEBKGND) return 1;
    return DefWindowProcW(h, m, w, l);
}
// Ampliadas, as janelas não cabem lado a lado na tela, e fora dela não há imagem para ler.
static void mostra(HWND h) {
    static int onde = 0;
    const int x = h == g_time ? 0 : -S(800);
    if (x == onde) return;
    onde = x;
    SetWindowPos(g_raiz, nullptr, x, 0, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
    for (HWND j : {g_time, g_mon, g_efe}) RedrawWindow(j, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW);
}
static void manda(HWND h, UINT id, int x, int y, WPARAM w = 0, bool tela = false) {
    mostra(h);
    POINT p{S(x), S(y)};
    if (tela) ClientToScreen(h, &p);
    MSG m{h, id, w, MAKELPARAM(p.x, p.y), 0, p};
    despachar(&m, DispatchMessageW);
}
static void gira(HWND h, int x, int y, int d, int k = 0, WPARAM mk = 0) { g_real = k; g_diario.clear(); manda(h, WM_MOUSEWHEEL, x, y, MAKEWPARAM(mk, d), true); g_real = 0; }
static void clica(int x, int y, int x2, int y2, int k = 0) { g_real = k; g_diario.clear(); manda(g_time, WM_LBUTTONDOWN, x, y, MK_LBUTTON); manda(g_time, WM_MOUSEMOVE, x2, y2, MK_LBUTTON); manda(g_time, WM_LBUTTONUP, x2, y2); g_real = 0; }
static HWND cria(HWND pai, const wchar_t* t, int x, int y, int w, int h) { return CreateWindowExW(0, L"ThTeste", t, (pai ? WS_CHILD : WS_POPUP) | WS_VISIBLE, S(x), S(y), S(w), S(h), pai, nullptr, nullptr, nullptr); }
static void redesenha() { for (HWND h : {g_time, g_mon, g_efe}) RedrawWindow(h, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW); g_tl = {}; }
static bool comeca(const char* t) { return g_diario.rfind(t, 0) == 0; }

int main(int n, char** a) {
    if (n > 1) g_esc = (float)atof(a[1]);
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    GetKeyState_Original = teclaReal; GetAsyncKeyState_Original = teclaRealA; GetCursorPos_Original = mouseReal;
    HCURSOR seta = LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW); g_cur = seta;
    WNDCLASSW k{}; k.lpfnWndProc = proc; k.lpszClassName = L"ThTeste"; k.style = CS_DBLCLKS | CS_OWNDC; RegisterClassW(&k);
    // Atrás de tudo e sem ativar; GetDC lê a janela mesmo coberta.
    g_raiz = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"ThTeste", L"raiz", WS_POPUP, 0, 0, S(1800), S(500), nullptr, nullptr, nullptr, nullptr);
    const wchar_t* P = L"DroverLord - TabPanel Window";
    g_time = cria(g_raiz, P, 0, 0, 800, 500); g_efe = cria(g_raiz, P, 800, 0, 500, 400); g_mon = cria(g_raiz, P, 1300, 0, 440, 420); g_img = cria(g_mon, L"SubWindow", 10, 10, 420, 340);
    SetWindowPos(g_raiz, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);

    for (int tema = 0; tema < 2; tema++) {
        if (tema) { g_fundo = RGB(225, 225, 230); g_traco = RGB(90, 90, 90); }
        g_rolou = 0; redesenha();
        // roda: com e sem Alt trocam de lugar; o resto passa igual
        gira(g_time, 500, 200, 120); CONFERE(g_diario == "T:roda+alt(120)@500,200 ");
        CONFERE(std::abs(g_tl.regua / g_esc - 57) < 3.5 && g_tl.esq / g_esc > 198 && g_tl.esq / g_esc < 212 && g_tl.dir / g_esc > 765);
        gira(g_time, 500, 200, -240, kAlt); CONFERE(g_diario == "T:roda(-240)@500,200 ");
        gira(g_time, 500, 200, 120, kCtrl, MK_CONTROL); CONFERE(g_diario == "T:roda+ctrl(120)@500,200 "); g_rolou = 0; redesenha();
        gira(g_time, 500, 200, 120, kShift, MK_SHIFT); CONFERE(g_diario == "T:roda+shift(120)@500,200 ");
        gira(g_time, 100, 200, 120); CONFERE(g_diario == "T:roda(120)@100,200 ");
        gira(g_time, 500, 485, 120); CONFERE(g_diario == "T:roda(120)@500,485 ");
        gira(g_time, 500, 200, 120, 0, MK_LBUTTON); CONFERE(g_diario == "T:roda(120)@500,200 ");
        gira(g_efe, 300, 200, 120); CONFERE(g_diario == "E:roda(120)@300,200 ");
        gira(g_mon, 200, 200, 120); CONFERE(g_diario == "M:roda(120)@200,200 ");
        // no meio de um redesenho a régua some: vale o que já se sabia
        g_semRegua = true; RedrawWindow(g_time, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW); g_tl.visto = 0;
        gira(g_time, 500, 200, 120); CONFERE(comeca("T:roda+alt"));
        // zoom no maximo, sem nenhum risco: medidas de fabrica
        redesenha(); gira(g_time, 500, 200, 120); CONFERE(comeca("T:roda+alt") && g_tl.esq == (int)(205 * g_esc));
        g_antigo = 1; g_tl = {}; redesenha(); gira(g_time, 500, 200, 120); CONFERE(comeca("T:roda+alt") && g_tl.esq == (int)(236 * g_esc)); g_antigo = 0; g_tl = {}; redesenha();
        g_semRegua = false;
        for (float v : {5.f, 9.3f, 32.2f, 71.f, 140.f, 300.f}) {
            g_vao = v; redesenha(); gira(g_time, 230, 200, 120);
            if (!(comeca("T:roda+alt") && std::abs(g_tl.regua / g_esc - 57) < 3.5 && g_tl.esq / g_esc > 196 && g_tl.esq / g_esc < 212)) { printf("FALHOU vao %.1f tema %d: regua %d, faixas de %d a %d\n", v, tema, g_tl.regua, g_tl.esq, g_tl.dir); g_erros++; }
            gira(g_time, 180, 200, 120); CONFERE(comeca("T:roda(120)"));
        }
        for (float v : {5.8f, 6.4f, 9.3f, 32.2f, 71.f}) for (int a = 205; a < 760; a += 13) {
            g_vao = v; g_agulha = a; redesenha(); ehTimeline(g_time, true);
            if (std::abs(g_tl.regua / g_esc - 57) > 3.5 || g_tl.esq / g_esc < 196 || g_tl.esq / g_esc > 212) { printf("FALHOU agulha %d vao %.1f: regua %d, faixas de %d\n", a, v, g_tl.regua, g_tl.esq); g_erros++; }
        }
        g_vao = 6.4f; g_agulha = 400; redesenha();

        // quadro a quadro
        gira(g_mon, 200, 200, -120, kShift, MK_SHIFT); CONFERE(comeca("M:roda(-120)@") && g_diario.find('!') == std::string::npos && (g_diario.find(",37") != std::string::npos || g_diario.find(",380") != std::string::npos));
        gira(g_mon, 200, 400, 120, kShift, MK_SHIFT); CONFERE(comeca("M:roda+shift"));
        gira(g_efe, 350, 200, 120, kShift, MK_SHIFT); CONFERE(comeca("M:roda(120)@") && g_diario.find('!') == std::string::npos);
        gira(g_efe, 100, 200, 120, kShift, MK_SHIFT); CONFERE(comeca("E:roda+shift"));
        gira(g_efe, 350, 200, 120, kShift | kCtrl, MK_SHIFT | MK_CONTROL); CONFERE(comeca("E:"));

        // clique
        clica(500, 200, 501, 200); CONFERE(comeca("T:aperta@500,200 T:solta@501,200 T:aperta+esq@500,5") && g_diario.find('!') == std::string::npos);
        // com o ímã aceso, a agulha é puxada com Shift até o mesmo ponto; apagado, ou com a opção desligada, é um clique só
        g_imaAceso = true; redesenha();
        clica(500, 200, 500, 200); CONFERE(g_diario.find("T:aperta+esq@500,") != std::string::npos && g_diario.find("T:puxa+shift+esq@500,") != std::string::npos && g_diario.find("T:solta+shift@500,") != std::string::npos && g_diario.find('!') == std::string::npos);
        g_ima = false; clica(500, 200, 500, 200); CONFERE(g_diario.find("puxa") == std::string::npos); g_ima = true;
        g_imaAceso = false; redesenha(); clica(500, 200, 500, 200); CONFERE(g_diario.find("aperta+esq") != std::string::npos && g_diario.find("puxa") == std::string::npos && g_diario.find("shift") == std::string::npos);
        // no visual antigo o ímã aceso é o desenho de outra cor: azul de fábrica, ou a do Tema
        for (COLORREF cor : {RGB(45, 140, 235), RGB(229, 93, 93)}) { g_aceso = cor; g_antigo = 1; g_tl = {}; g_imaAceso = true; redesenha(); clica(500, 200, 500, 200); CONFERE(g_diario.find("T:puxa+shift+esq@500,") != std::string::npos); }
        g_imaAceso = false; redesenha(); clica(500, 200, 500, 200); CONFERE(g_diario.find("aperta+esq") != std::string::npos && g_diario.find("puxa") == std::string::npos); g_antigo = 0; g_tl = {}; redesenha();
        clica(500, 200, 540, 200); CONFERE(g_diario == "T:aperta@500,200 T:solta@540,200 ");
        clica(500, 200, 500, 200, kShift); CONFERE(g_diario == "T:aperta+shift@500,200 T:solta+shift@500,200 ");
        clica(100, 200, 100, 200); CONFERE(g_diario == "T:aperta@100,200 T:solta@100,200 ");
        clica(500, 40, 500, 40); CONFERE(g_diario == "T:aperta@500,40 T:solta@500,40 ");
        g_cur = LoadCursorW(nullptr, (LPCWSTR)IDC_SIZEWE); clica(500, 200, 500, 200); CONFERE(g_diario == "T:aperta@500,200 T:solta@500,200 "); g_cur = seta;
        g_diario.clear(); manda(g_time, WM_LBUTTONDBLCLK, 500, 200, MK_LBUTTON); manda(g_time, WM_LBUTTONUP, 500, 200); CONFERE(g_diario == "T:duplo@500,200 T:solta@500,200 ");

        // botão do meio: um passo a cada 5% à vista; o Premiere não vê o botão
        g_correu = 0; redesenha();
        g_diario.clear(); manda(g_time, WM_MBUTTONDOWN, 500, 200, MK_MBUTTON); CONFERE(g_p.sim && g_diario.empty());
        manda(g_time, WM_MOUSEMOVE, 502, 200, MK_MBUTTON); CONFERE(g_diario.empty());
        // a timeline fica junto da mao, ida e volta, mesmo com um passo que o mod nao conhecia
        int longe = 0, x = 500;
        for (; x <= 700; x += 5) { manda(g_time, WM_MOUSEMOVE, x, 200, MK_MBUTTON); longe = std::max(longe, std::abs(g_correu - (x - 500))); }
        CONFERE(longe <= 30 && std::abs(g_p.passoX / g_esc - 37) < 2 && g_diario.find("+") == std::string::npos);
        for (longe = 0; x >= 300; x -= 5) { manda(g_time, WM_MOUSEMOVE, x, 200, MK_MBUTTON); longe = std::max(longe, std::abs(g_correu - (x - 500))); }
        CONFERE(longe <= 45);
        x += 5;
        // para baixo: o passo de verdade (23) se aprende olhando o cabeçalho
        g_diario.clear(); for (int y = 200; y <= 292; y += 4) manda(g_time, WM_MOUSEMOVE, x, y, MK_MBUTTON);
        CONFERE(std::abs(g_rolou - 92) <= 23 && g_diario.find("+ctrl") != std::string::npos && std::abs(g_p.passoY / g_esc - 23) < 2);
        g_diario.clear(); manda(g_time, WM_MBUTTONUP, x, 292); CONFERE(!g_p.sim && g_diario.empty() && GetCapture() != g_time);
        g_rolou = 0; redesenha();
        // solto fora daqui: larga sozinho
        manda(g_time, WM_MBUTTONDOWN, 500, 200, MK_MBUTTON); manda(g_time, WM_MOUSEMOVE, 600, 200, 0); CONFERE(!g_p.sim);
        g_diario.clear(); manda(g_time, WM_MBUTTONDOWN, 100, 200, MK_MBUTTON); CONFERE(!g_p.sim && g_diario == "T:meio@100,200 ");

        // Descarregado no meio de um puxão: o mouse que o mod segurou é solto pela thread da timeline.
        manda(g_time, WM_MBUTTONDOWN, 500, 200, MK_MBUTTON); manda(g_time, WM_MOUSEMOVE, 540, 200, MK_MBUTTON); CONFERE(g_p.sim && GetCapture() == g_time);
        { std::thread sai(Wh_ModBeforeUninit); while (!g_fim) Sleep(1);
          for (MSG q; WaitForSingleObject(sai.native_handle(), 5) == WAIT_TIMEOUT;) while (PeekMessageW(&q, g_time, 0, 0, PM_REMOVE)) despachar(&q, DispatchMessageW);
          sai.join(); }
        CONFERE(!g_p.sim && GetCapture() != g_time); if (GetCapture() == g_time) ReleaseCapture(); g_fim = false; g_p = {};
        g_diario.clear();

        // desligado: tudo passa como veio
        g_zoom = g_meio = g_clique = g_quadro = false;
        gira(g_time, 500, 200, 120); CONFERE(g_diario == "T:roda(120)@500,200 ");
        gira(g_mon, 200, 200, 120, kShift, MK_SHIFT); CONFERE(comeca("M:roda+shift"));
        clica(500, 200, 500, 200); CONFERE(g_diario == "T:aperta@500,200 T:solta@500,200 ");
        g_diario.clear(); manda(g_time, WM_MBUTTONDOWN, 500, 200, MK_MBUTTON); CONFERE(g_diario == "T:meio@500,200 ");
        g_zoom = g_meio = g_clique = g_quadro = true;
    }
    LARGE_INTEGER t0, t1, fr; QueryPerformanceFrequency(&fr); QueryPerformanceCounter(&t0);
    for (int i = 0; i < 20; i++) ehTimeline(g_time, true);
    QueryPerformanceCounter(&t1);
    printf("escala %.2f: %s, achar a timeline leva %.2f ms\n", g_esc, g_erros ? "COM FALHA" : "ok", (t1.QuadPart - t0.QuadPart) * 1000. / fr.QuadPart / 20);
    return g_erros != 0;
}
