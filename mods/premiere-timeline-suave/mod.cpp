// Timeline suave: a rolagem para os lados e o zoom deslizam em vez de pular.
//
// O Premiere trata a roda e redesenha como sempre. Só acrescento uma foto por cima da área dos clipes, que o Windows
// move enquanto ele trabalha (ver deslize.h). Nada do projeto é lido nem mudado.
#include <windhawk_utils.h>
#include <windowsx.h>

#include <atomic>
#include <string>

#include "deslize.h"
#include "achar.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

std::atomic<bool> g_fim{false};
std::atomic<int> g_emVoo{0};
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

// Tudo daqui para baixo vive na thread da tela.
constexpr UINT kAcabou = WM_APP + 1;
Deslize* g_d = nullptr;
std::atomic<int> g_curva{0}, g_duracao{100};  // as opções mudam em outra thread; valem a partir do giro seguinte
HWND g_de = nullptr, g_ctl = nullptr;  // a janela da timeline, e a minha, escondida, do relógio e da saída
bool g_dentro = false, g_naoDa = false;

// A placa nasce em outra thread quando o mod liga, para o primeiro giro não travar.
std::atomic<ID3D11Device*> g_placa{nullptr};
std::atomic<int> g_placaPronta{0};  // 1 pronta, 2 não deu
HANDLE g_criando = nullptr;
DWORD WINAPI criar(void*) {
    g_placa = Deslize::criarPlaca();
    g_placaPronta = g_placa ? 1 : 2;
    return 0;
}

std::wstring classe() { wchar_t b[64]; swprintf(b, 64, L"ThTimelineSuave-%p", (void*)&g_fim); return b; }
HINSTANCE eu() {
    HMODULE m = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)&g_fim, &m);
    return m;
}
void soltar() {
    // Também com a janela já fechada: a imagem, a placa e a camada são minhas, e ficavam para trás a cada timeline fechada.
    if (g_d) { g_d->fechar(); delete g_d; }
    g_d = nullptr;
    g_de = nullptr;
}
LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_TIMER) {
        if (g_d && !IsWindow(g_de)) soltar();
        if (g_d) g_d->vigiar();
        if (!g_d || !g_d->ativo()) KillTimer(h, 1);
        return 0;
    }
    if (m == kAcabou) { soltar(); g_ctl = nullptr; DestroyWindow(h); UnregisterClassW(classe().c_str(), eu()); return 1; }
    return DefWindowProcW(h, m, w, l);
}
bool preparar(HWND timeline) {
    if (g_naoDa || g_placaPronta != 1) return false;
    if (!g_ctl) {
        const std::wstring c = classe();
        WNDCLASSW k{};
        k.lpfnWndProc = procCtl; k.hInstance = eu(); k.lpszClassName = c.c_str();
        RegisterClassW(&k);
        g_ctl = CreateWindowExW(0, c.c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, k.hInstance, nullptr);
        if (!g_ctl) return false;
    }
    if (g_d && g_de != timeline) soltar();  // outra sequência aberta é outra janela
    if (!g_d) {
        g_d = new Deslize;
        g_de = timeline;
        // Sem placa ou com outro programa já dono da camada de cima: a timeline segue como é.
        if (!g_d->abrir(timeline, g_placa)) { delete g_d; g_d = nullptr; g_naoDa = true; Wh_Log(L"suave: sem DirectComposition"); return false; }
    }
    return true;
}
// A timeline embaixo do mouse, já com as medidas dela em achar::g_tl.
HWND timelineEm(const MSG& m) {
    const POINT tela = {GET_X_LPARAM(m.lParam), GET_Y_LPARAM(m.lParam)};
    for (HWND w = m.hwnd; w; w = GetAncestor(w, GA_PARENT)) {
        RECT r;
        if (achar::ehPainel(w) && GetWindowRect(w, &r) && PtInRect(&r, tela)) return achar::ehTimeline(w, false) ? w : nullptr;
        if (w == GetAncestor(w, GA_ROOT)) break;
    }
    return nullptr;
}

// Os giros que alguém tira da fila enquanto este é atendido, com as mesmas teclas: foram junto com ele.
int g_mais = 0, g_comTeclas = 0;
LRESULT CALLBACK tirados(int n, WPARAM w, LPARAM l) {
    const MSG* m = (MSG*)l;
    if (n == HC_ACTION && w & PM_REMOVE && m->message == WM_MOUSEWHEEL && LOWORD(m->wParam) == g_comTeclas) g_mais += GET_WHEEL_DELTA_WPARAM(m->wParam);
    return CallNextHookEx(nullptr, n, w, l);
}
template <class F>
LRESULT entregar(const MSG* m, F original) {
    if (!m || g_fim || g_dentro) return original(m);
    if (m->message != WM_MOUSEWHEEL) {
        // A pessoa vai agir sobre o que vê: precisa ser a tela de verdade.
        const UINT i = m->message;
        if (g_d && g_d->ativo() && ((i >= WM_MOUSEFIRST && i <= WM_MOUSELAST && i != WM_MOUSEMOVE) || i == WM_KEYDOWN || i == WM_SYSKEYDOWN) &&
            m->wParam != VK_MENU && m->wParam != VK_CONTROL && m->wParam != VK_SHIFT) g_d->parar();
        return original(m);
    }
    // O gancho vale para todas as threads; o que é meu é da thread da timeline.
    if (g_ctl && GetWindowThreadProcessId(g_ctl, nullptr) != GetCurrentThreadId()) return original(m);
    const HWND h = m->wParam & (MK_LBUTTON | MK_RBUTTON | MK_MBUTTON) ? nullptr : timelineEm(*m);
    if (!h || !preparar(h)) return original(m);
    const auto& t = achar::g_tl;
    const int topo = std::max(0, t.regua - (int)(28 * t.e));
    // O começo das faixas é achado pela régua e varia uns pontos com a rolagem: no meio de um deslize, vale o de antes.
    static SIZE tam{};
    if (!g_d->ativo() || tam.cx != t.tam.cx || tam.cy != t.tam.cy) {
        // Até a última linha das faixas: numa sobra, a agulha de verdade apareceria já no lugar final, adiantada do resto dela.
        int fundo = t.tam.cy - (int)std::lround(24 * t.e);
        const int de = t.tam.cy - (int)(30 * t.e);
        achar::Foto pe;
        if (achar::fotografar(h, {t.esq, de, t.dir, t.tam.cy - (int)(14 * t.e)}, pe)) fundo = de + fimDasFaixas(pe, fundo - de);
        g_d->area({t.esq, topo, t.dir, fundo}, t.regua + (int)(4 * t.e) - topo);
    }
    tam = t.tam;
    POINT mouse{GET_X_LPARAM(m->lParam), GET_Y_LPARAM(m->lParam)};
    ScreenToClient(h, &mouse);
    const int naArea = std::max(0L, mouse.x - g_d->esquerda());
    g_d->curva = g_curva;
    g_d->duracao = g_duracao;
    const bool vai = g_d->antes(GET_WHEEL_DELTA_WPARAM(m->wParam), (m->wParam & (MK_SHIFT | MK_CONTROL)) | (GetKeyState(VK_MENU) < 0 ? 1 << 8 : 0), naArea);
    g_dentro = true;
    g_mais = 0; g_comTeclas = LOWORD(m->wParam);
    HHOOK gancho = vai ? SetWindowsHookExW(WH_GETMESSAGE, tirados, nullptr, GetCurrentThreadId()) : nullptr;
    const LRESULT r = original(m);
    if (gancho) UnhookWindowsHookEx(gancho);
    g_dentro = false;
    if (vai && g_d && IsWindow(h)) {
        g_d->juntou(g_mais);
        g_d->depois();
        if (g_d->ativo()) SetTimer(g_ctl, 1, 10, nullptr);
    }
    return r;
}

decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageW_Original); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageA_Original); }

}  // namespace

static void lerOpcoes() {
    PCWSTR s = Wh_GetStringSetting(L"curva");
    g_curva = !wcscmp(s, L"media") ? Deslize::MEDIA : !wcscmp(s, L"forte") ? Deslize::FORTE : !wcscmp(s, L"saida") ? Deslize::SAIDA : Deslize::LEVE;
    Wh_FreeStringSetting(s);
    const int d = Wh_GetIntSetting(L"duracao");
    g_duracao = d > 0 ? d : 100;
}

BOOL Wh_ModInit() {
    lerOpcoes();
    g_criando = CreateThread(nullptr, 0, criar, nullptr, 0, nullptr);
    return WindhawkUtils::SetFunctionHook(DispatchMessageW, DispatchMessageW_Hook, &DispatchMessageW_Original) &&
           WindhawkUtils::SetFunctionHook(DispatchMessageA, DispatchMessageA_Hook, &DispatchMessageA_Original);
}
void Wh_ModSettingsChanged() { lerOpcoes(); }
void Wh_ModBeforeUninit() {
    g_fim = true;
    // Quem criou a janela e a camada é que tem de desfazer: a thread da tela.
    DWORD_PTR r = 0;
    if (HWND h = g_ctl) SendMessageTimeoutW(h, kAcabou, 0, 0, SMTO_NORMAL, 5000, &r);
}
void Wh_ModUninit() {
    for (int i = 0; i < 100 && (g_emVoo.load() || g_ctl); i++) Sleep(10);
    if (g_criando) { WaitForSingleObject(g_criando, INFINITE); CloseHandle(g_criando); g_criando = nullptr; }
    if (ID3D11Device* p = g_placa.exchange(nullptr); p && !g_ctl) p->Release();
    if (g_emVoo.load() || g_ctl) {
        // Mensagem ou janela nossa ainda de pé: a DLL fica até o Premiere fechar.
        HMODULE m;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&DispatchMessageW_Hook, &m);
    }
}
