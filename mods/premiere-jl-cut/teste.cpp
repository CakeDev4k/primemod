// Exercita o J-Cut e L-Cut sem Premiere: uma timeline de mentira que anota as mensagens e as teclas que viram nela.
#include <windows.h>
#include <string>
static int g_real = 0;  // as teclas "de verdade" da pessoa: Alt 1, Shift 2, Ctrl 4
static HCURSOR g_cur = nullptr;
static float g_esc = 1;
#define GetDpiForWindow(h) (UINT)(96 * g_esc)
#define GetCursor() g_cur
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include "../premiere-arrastar-faixas/faixas-icones.h"
#include <filesystem>
#include <fstream>
namespace fs = std::filesystem;

static int g_erros = 0;
static std::string g_diario;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d (escala %.2f): %s\n   %s\n", __LINE__, g_esc, #c, g_diario.c_str()); g_erros++; } } while (0)
static HWND g_raiz, g_time, g_outro;
static HCURSOR g_seta, g_beira;
static int S(int v) { return (int)(v * g_esc + .5f); }
static SHORT WINAPI teclaReal(int k) { return (k == VK_MENU && g_real & 1) || (k == VK_SHIFT && g_real & 2) || (k == VK_CONTROL && g_real & 4) ? (SHORT)0xFF80 : 0; }
static void ret(HDC d, int x, int y, int w, int h, COLORREF c) { RECT r{x, y, x + w, y + h}; HBRUSH b = CreateSolidBrush(c); FillRect(d, &r, b); DeleteObject(b); }
static void pintar(HWND h, HDC d) {
    RECT c; GetClientRect(h, &c); ret(d, 0, 0, c.right, c.bottom, RGB(12, 12, 12));
    if (h != g_time) return;
    for (float x = S(205) + 5 * g_esc; x < S(768); x += 6.4f * g_esc) ret(d, (int)x, S(57) - S(5), std::max(1, (int)g_esc), S(5), RGB(141, 141, 141));
    for (int i = 0; i < 4; i++) for (int j = 0; j < 16; j++) for (int k = 0; k < 24; k++) {
        const unsigned v = kSyncNao[j * 24 + k];
        const int y = 130 + i * 41;
        if (v != 0x0F0F0F) ret(d, S(84 + k), S(y - 8 + j), S(85 + k) - S(84 + k), S(y - 7 + j) - S(y - 8 + j), RGB(v >> 16 & 255, v >> 8 & 255, v & 255));
    }
}
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    const char* n = m == WM_MOUSEMOVE ? "move" : m == WM_LBUTTONDOWN ? "aperta" : m == WM_LBUTTONUP ? "solta" : m == WM_KEYDOWN ? "tecla" : nullptr;
    if (n) {
        g_diario += n;
        const bool a = GetKeyState_Hook(VK_CONTROL) < 0;
        if (a) g_diario += "+ctrl";
        if (GetKeyState_Hook(VK_MENU) < 0 && !(g_real & 1)) g_diario += "+alt";
        if (m != WM_KEYDOWN && a != ((w & MK_CONTROL) != 0)) g_diario += "!mk";
        if (a != (GetAsyncKeyState_Hook(VK_LCONTROL) < 0) && !(g_real & 4)) g_diario += "!async";
        g_diario += ' ';
        return 0;
    }
    if (m == WM_PAINT) { PAINTSTRUCT s; HDC d = BeginPaint(h, &s); pintar(h, d); EndPaint(h, &s); return 0; }
    return m == WM_ERASEBKGND ? 1 : DefWindowProcW(h, m, w, l);
}
static std::string manda(UINT id, int x, int y, WPARAM w = 0, HWND h = nullptr) {
    g_diario.clear();
    MSG m{h ? h : g_time, id, w, MAKELPARAM(S(x), S(y)), 0, {}};
    despachar(&m, DispatchMessageW);
    return g_diario;
}
// Os pedidos deixados para o script, e o número do último jl-ver.
static std::string pedidos(const fs::path& d, int* numero = nullptr) {
    std::string r;
    std::vector<fs::path> l;
    std::error_code e;
    for (auto& f : fs::directory_iterator(d / "pedidos", e)) l.push_back(f.path());
    std::sort(l.begin(), l.end(), [](auto& a, auto& b) { auto n = [](const fs::path& p) { const std::string s = p.filename().string(); return s.substr(s.rfind('-')); }; return n(a) < n(b); });
    for (auto& f : l) {
        std::ifstream i(f); std::string t; std::getline(i, t); i.close();
        const std::string n = f.filename().string();
        r += n.substr(0, n.find('-', 3)) + (n.starts_with("jl-antes") ? "(" + t + ")" : "") + " ";
        if (numero && n.starts_with("jl-ver")) *numero = atoi(t.c_str());
        fs::remove(f);
    }
    return r;
}
static int g_fotos = 0;
static void medirFalso() {
    g_fotos++;
    g_alvos.clear();
    g_faixas = {{S(130), 1}, {S(171), 0}, {S(212), -1}, {S(253), -2}};
    g_t = {true, (double)S(205), 0, 1 / g_esc};
    g_mediu = GetTickCount64();
    if (g_temResposta) for (const Corte& c : g_r.cortes) g_alvos.push_back({c.faixa, (int)g_t.onde(c.quadro)});
}

int main(int n, char** a) {
    if (n > 1) g_esc = (float)atof(a[1]);
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    const fs::path base = fs::temp_directory_path() / ("th-jl-" + std::to_string(GetCurrentProcessId())), d = base / "ThresholdMods";
    fs::create_directories(d / "pedidos");
    SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
    GetKeyState_Original = teclaReal; GetAsyncKeyState_Original = teclaReal;
    g_seta = LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW); g_beira = LoadCursorW(nullptr, (LPCWSTR)IDC_SIZEWE); g_cur = g_seta;
    WNDCLASSW k{}; k.lpfnWndProc = proc; k.lpszClassName = L"ThTeste"; k.style = CS_OWNDC; RegisterClassW(&k);
    g_raiz = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"ThTeste", L"raiz", WS_POPUP, 0, 0, S(1100), S(500), nullptr, nullptr, nullptr, nullptr);
    auto cria = [](int x, int w) { return CreateWindowExW(0, L"ThTeste", L"DroverLord - TabPanel Window", WS_CHILD | WS_VISIBLE, S(x), 0, S(w), S(500), g_raiz, nullptr, nullptr, nullptr); };
    g_time = cria(0, 800); g_outro = cria(800, 300);
    SetWindowPos(g_raiz, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    for (HWND h : {g_time, g_outro}) RedrawWindow(h, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW);

    // a resposta do script
    Resposta r;
    CONFERE(lerResposta("7 25 90000 1\n0 300\n-1 450\n", r) && r.numero == 7 && r.cena.fps == 25 && r.cena.zero == 90000 && r.cena.pula && r.cortes.size() == 2 && r.cortes[1].faixa == -1 && r.cortes[1].quadro == 450);
    r = {}; CONFERE(lerResposta("8 24 0 0\n\n", r) && r.cortes.empty()); CONFERE(!lerResposta("", r) && !lerResposta("7 0 0 0\n", r));

    medir = medirFalso;
    int num = 0;
    auto responde = [&](const char* cortes) { pedidos(d, &num); static int vez = 0; const fs::path f = d / ("jl-cut-" + std::to_string(GetCurrentProcessId()) + ".txt"); { std::ofstream o(f); o << num << " 25 0 0\n" << cortes; } fs::last_write_time(f, fs::file_time_type::clock::now() + std::chrono::seconds(++vez)); };
    // Um passo com o mouse longe pede a lista; o corte de V1 fica no quadro 300: x = 505.
    CONFERE(manda(WM_MOUSEMOVE, 400, 171) == "move ");
    responde("0 300\n");
    CONFERE(manda(WM_MOUSEMOVE, 420, 171) == "move " && g_alvos.size() == 1);
    CONFERE(manda(WM_MOUSEMOVE, 505, 171) == "move+ctrl ");
    CONFERE(manda(WM_MOUSEMOVE, 509, 171) == "move+ctrl " && manda(WM_MOUSEMOVE, 515, 171) == "move ");
    CONFERE(manda(WM_MOUSEMOVE, 505, 212) == "move " && manda(WM_MOUSEMOVE, 505, 130) == "move ");  // outra faixa, com um corte no mesmo lugar
    CONFERE(manda(WM_MOUSEMOVE, 505, 340) == "move ");  // longe de todas as faixas
    // uma tecla da pessoa manda mais
    for (int t : {1, 2}) { g_real = t; CONFERE(manda(WM_MOUSEMOVE, 505, 171) == "move "); } g_real = 0;
    // o arrasto inteiro, mesmo longe do corte e de outra faixa; um atalho no meio não leva o Ctrl
    pedidos(d); g_cur = g_beira;
    CONFERE(manda(WM_LBUTTONDOWN, 505, 171, MK_LBUTTON) == "aperta+ctrl ");
    CONFERE(manda(WM_MOUSEMOVE, 600, 250, MK_LBUTTON) == "move+ctrl ");
    CONFERE(manda(WM_KEYDOWN, 0, 0, 'S') == "tecla ");
    CONFERE(manda(WM_LBUTTONUP, 600, 250) == "solta+ctrl ");
    { const std::string p = pedidos(d); CONFERE(p.starts_with("jl-antes(300 30) jl-depois ")); if (!p.starts_with("jl-antes(300 30)")) printf("   %s\n", p.c_str()); }
    // Depois de uma tecla a ferramenta pode ser outra: só volta quando a seta aparece de novo.
    Sleep(130); manda(WM_MOUSEMOVE, 400, 171); responde("0 300\n");
    CONFERE(manda(WM_MOUSEMOVE, 505, 171) == "move ");
    g_cur = g_seta; manda(WM_MOUSEMOVE, 420, 171); CONFERE(manda(WM_MOUSEMOVE, 505, 171) == "move+ctrl ");
    // Até o 25 o clipe vinculado iria junto: o Alt solta. Com um corte do outro lado, no mesmo lugar e também selecionado, vão os dois.
    CONFERE(!g_antigo && !ehAntigo()); g_antigo = true; pedidos(d);
    CONFERE(manda(WM_MOUSEMOVE, 505, 171) == "move+ctrl+alt " && manda(WM_LBUTTONDOWN, 505, 171, MK_LBUTTON) == "aperta+ctrl+alt " && manda(WM_MOUSEMOVE, 560, 171, MK_LBUTTON) == "move+ctrl+alt " && manda(WM_LBUTTONUP, 560, 171) == "solta+ctrl+alt ");
    Sleep(130); manda(WM_MOUSEMOVE, 400, 171); responde("0 300\n-1 300\n"); manda(WM_MOUSEMOVE, 420, 171);
    CONFERE(manda(WM_MOUSEMOVE, 505, 171) == "move+ctrl " && manda(WM_MOUSEMOVE, 505, 212) == "move+ctrl ");
    g_antigo = false; Sleep(130); manda(WM_MOUSEMOVE, 400, 171); responde("0 300\n"); manda(WM_MOUSEMOVE, 420, 171);
    CONFERE(manda(WM_MOUSEMOVE, 505, 171) == "move+ctrl ");
    // beirada qualquer: o Premiere faz o que sempre fez, mas o script fica sabendo; no meio do clipe, nada
    pedidos(d); g_cur = g_beira;
    CONFERE(manda(WM_LBUTTONDOWN, 300, 171, MK_LBUTTON) == "aperta " && manda(WM_MOUSEMOVE, 320, 171, MK_LBUTTON) == "move " && manda(WM_LBUTTONUP, 320, 171) == "solta ");
    CONFERE(pedidos(d) == "jl-antes(95 30) jl-depois ");
    g_cur = g_seta; manda(WM_LBUTTONDOWN, 300, 171, MK_LBUTTON); manda(WM_LBUTTONUP, 300, 171); CONFERE(pedidos(d).empty());
    // soltou fora: o próximo movimento sem botão encerra
    Sleep(130); manda(WM_MOUSEMOVE, 400, 171); responde("0 300\n"); manda(WM_MOUSEMOVE, 505, 171); g_cur = g_beira; manda(WM_LBUTTONDOWN, 505, 171, MK_LBUTTON); g_cur = g_seta;
    CONFERE(g_arrasto && manda(WM_MOUSEMOVE, 400, 171) == "move " && !g_arrasto);
    // Medir é uma foto da timeline inteira: uma por clique, também com a resposta do script chegando nele; e nenhuma se não há o que medir.
    g_cur = g_seta; Sleep(130); manda(WM_MOUSEMOVE, 400, 171); responde("0 300\n"); g_fotos = 0;
    manda(WM_LBUTTONDOWN, 300, 171, MK_LBUTTON); CONFERE(g_fotos == 1); manda(WM_LBUTTONUP, 300, 171);
    g_fotos = 0; g_real = 1; manda(WM_LBUTTONDOWN, 300, 171, MK_LBUTTON); manda(WM_LBUTTONUP, 300, 171); g_real = 0; CONFERE(g_fotos == 0);
    // Esc no meio do arrasto acaba com ele; uma edição no meio dele não deixa o script comparar o antes com o depois.
    auto pega = [&] { g_cur = g_seta; Sleep(130); manda(WM_MOUSEMOVE, 400, 171); responde("0 300\n"); manda(WM_MOUSEMOVE, 420, 171); g_cur = g_beira; manda(WM_LBUTTONDOWN, 505, 171, MK_LBUTTON); CONFERE(g_arrasto); };
    pega(); manda(WM_KEYDOWN, 0, 0, VK_ESCAPE); CONFERE(manda(WM_MOUSEMOVE, 600, 171, MK_LBUTTON) == "move " && manda(WM_LBUTTONUP, 600, 171) == "solta "); CONFERE(pedidos(d) == "jl-antes(300 30) ");
    pega(); g_real = 4; manda(WM_KEYDOWN, 0, 0, 'Z'); g_real = 0; CONFERE(manda(WM_LBUTTONUP, 600, 171) == "solta+ctrl "); CONFERE(pedidos(d) == "jl-antes(300 30) ");
    pega(); manda(WM_KEYDOWN, 0, 0, VK_SHIFT); manda(WM_LBUTTONUP, 600, 171); CONFERE(pedidos(d) == "jl-antes(300 30) jl-depois ");
    // as opções
    Sleep(130); manda(WM_MOUSEMOVE, 400, 171); responde("0 300\n");
    g_rolar = false; CONFERE(manda(WM_MOUSEMOVE, 505, 171) == "move "); g_rolar = true; CONFERE(manda(WM_MOUSEMOVE, 505, 171) == "move+ctrl ");
    pedidos(d); g_chaves = false; g_cur = g_beira; manda(WM_LBUTTONDOWN, 505, 171, MK_LBUTTON); manda(WM_LBUTTONUP, 510, 171); CONFERE(pedidos(d).empty()); g_chaves = true;
    // outro painel, e o mod saindo
    g_cur = g_seta; CONFERE(manda(WM_MOUSEMOVE, 100, 171, 0, g_outro) == "move ");
    g_fim = true; CONFERE(manda(WM_LBUTTONDOWN, 505, 171, MK_LBUTTON) == "aperta ");
    DestroyWindow(g_raiz);
    std::error_code e; fs::remove_all(base, e);
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
