// Clicar na timeline não para o vídeo.
//
// Medido no 27.0.1: clicar num clipe, no vazio ou no cabeçalho nunca parou; quem para é o clique na régua, e o mod
// Gestos do mouse usa a régua para levar a agulha até o clique. Aqui nada muda no clique: se o vídeo tocava quando o
// botão desceu, ao soltar fica um pedido, e o agente (agente.js) toca de novo caso o Premiere tenha parado.
//
// Tocando ou não: o Premiere não conta isso a um mod. O relógio no canto da timeline conta, porque muda a cada
// quadro. Ele é olhado umas 9 vezes por segundo, e só no painel em que o mouse está ou esteve.
#include <windhawk_utils.h>
#include <windowsx.h>
#include <atomic>
#include <string>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

std::atomic<bool> g_fim{false};
std::atomic<int> g_emVoo{0};
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

constexpr ULONGLONG kPasso = 110, kVale = 330;  // entre uma olhada e outra; por quanto tempo a última mudança vale
constexpr int kSeguidas = 3;                    // uma mudança só pode ser um clique ou o realce do mouse
constexpr int kRelogio[4] = {10, 4, 110, 26};   // onde ele fica, em 96 dpi

struct Relogio {
    HWND h = nullptr;
    unsigned long long soma = 0;
    int seguidas = 0;
    ULONGLONG mudou = 0, olhou = 0;
};
// O painel do mouse e o último visto tocando: quem chega na timeline e já clica não espera as olhadas.
Relogio g_mouse, g_ultimo;
bool g_tocava = false, g_desceu = false;

bool ehPainel(HWND h) {
    wchar_t t[48] = L"";
    InternalGetWindowText(h, t, 48);
    return !wcscmp(t, L"DroverLord - TabPanel Window");
}
RECT lugar(HWND h) {
    const float e = GetDpiForWindow(h) / 96.f;
    return {(LONG)(kRelogio[0] * e), (LONG)(kRelogio[1] * e), (LONG)(kRelogio[2] * e), (LONG)(kRelogio[3] * e)};
}
// Um resumo dos pontos do relógio; 0 se não deu para ler.
unsigned long long ler(HWND h) {
    const RECT r = lugar(h);
    const int l = r.right - r.left, a = r.bottom - r.top;
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), l, -a, 1, 32, BI_RGB};
    void* p = nullptr;
    unsigned long long s = 0;
    HDC o = GetDC(h);
    if (!o) return 0;
    HDC d = CreateCompatibleDC(o);
    if (HBITMAP b = CreateDIBSection(d, &bi, DIB_RGB_COLORS, &p, nullptr, 0)) {
        HGDIOBJ v = SelectObject(d, b);
        if (BitBlt(d, 0, 0, l, a, o, r.left, r.top, SRCCOPY)) {
            GdiFlush();
            s = 1469598103934665603ull;
            for (int i = 0; i < l * a; i++) s = (s ^ (((DWORD*)p)[i] & 0xffffff)) * 1099511628211ull;
        }
        SelectObject(d, v);
        DeleteObject(b);
    }
    DeleteDC(d);
    ReleaseDC(h, o);
    return s;
}
void olhar(Relogio& r, ULONGLONG t) {
    if (!r.h || t - r.olhou < kPasso) return;
    if (!IsWindow(r.h) || !IsWindowVisible(r.h)) { r = {}; return; }
    r.olhou = t;
    const auto s = ler(r.h);
    if (r.soma && s && s != r.soma) { r.seguidas++; r.mudou = t; }
    else if (t - r.mudou > kVale) r.seguidas = 0;
    r.soma = s;
}
bool tocando(const Relogio& r, HWND h, ULONGLONG t) { return h && r.h == h && r.seguidas >= kSeguidas && t - r.mudou <= kVale; }

void pedir() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    if (!n || n > 900) return;
    std::wstring d = std::wstring(p) + L"\\ThresholdMods";
    CreateDirectoryW(d.c_str(), nullptr);
    d += L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    d += L"\\seguir-tocando-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64());
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f != INVALID_HANDLE_VALUE) CloseHandle(f);
}

// Antes de o Premiere receber a mensagem.
void antes(const MSG& m, ULONGLONG t) {
    switch (m.message) {
    case WM_MOUSEMOVE:
        if (m.hwnd != g_mouse.h && !(m.wParam & (MK_LBUTTON | MK_RBUTTON | MK_MBUTTON)) && ehPainel(m.hwnd)) g_mouse = m.hwnd == g_ultimo.h ? g_ultimo : Relogio{m.hwnd};
        break;
    // Setas andam a agulha, espaço e K param, a roda no monitor anda um quadro: o relógio muda sem estar tocando.
    case WM_KEYDOWN: case WM_SYSKEYDOWN: case WM_MOUSEWHEEL:
        g_mouse.seguidas = g_ultimo.seguidas = 0;
        break;
    case WM_LBUTTONDOWN: {
        const RECT r = lugar(m.hwnd);
        const POINT p = {GET_X_LPARAM(m.lParam), GET_Y_LPARAM(m.lParam)};
        g_desceu = true;
        // Clicar no próprio relógio é para digitar um tempo.
        g_tocava = (tocando(g_mouse, m.hwnd, t) || tocando(g_ultimo, m.hwnd, t)) && !PtInRect(&r, p);
        break;
    }
    }
}
void depois(const MSG& m, ULONGLONG t) {
    if (m.message == WM_LBUTTONUP) {
        g_desceu = false;
        // O pulo da agulha no clique não é o vídeo andando: a próxima olhada só anota onde ela ficou.
        g_mouse.soma = g_ultimo.soma = 0;
        if (g_tocava) pedir();
        g_tocava = false;
        return;
    }
    // Com o botão apertado, é a mão que leva a agulha. Se ele foi solto fora do Premiere, o mouse conta.
    if (m.message == WM_MOUSEMOVE && !(m.wParam & MK_LBUTTON)) g_desceu = false;
    if (g_desceu) return;
    olhar(g_mouse, t);
    if (g_mouse.seguidas >= kSeguidas) g_ultimo = g_mouse;
    else if (g_ultimo.h != g_mouse.h) olhar(g_ultimo, t);
}

LRESULT despachar(const MSG* m, LRESULT(WINAPI* f)(const MSG*)) {
    if (!m || g_fim) return f(m);
    const MSG c = *m;
    antes(c, GetTickCount64());
    const LRESULT r = f(m);
    if (!g_fim) depois(c, GetTickCount64());
    return r;
}
// Só a linha das janelas do Premiere mexe no que está guardado aqui: a primeira em que o mouse passar num painel.
std::atomic<DWORD> g_linha{0};
bool daTela(const MSG* m) {
    if (!g_linha && m && m->message >= WM_MOUSEFIRST && m->message <= WM_MOUSELAST && ehPainel(m->hwnd)) g_linha = GetCurrentThreadId();
    return g_linha == GetCurrentThreadId();
}
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return daTela(m) ? despachar(m, DispatchMessageW_Original) : DispatchMessageW_Original(m); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return daTela(m) ? despachar(m, DispatchMessageA_Original) : DispatchMessageA_Original(m); }

}  // namespace

BOOL Wh_ModInit() {
#define LIGAR(f) WindhawkUtils::SetFunctionHook(f, f##_Hook, &f##_Original)
    return LIGAR(DispatchMessageW) && LIGAR(DispatchMessageA);
}
void Wh_ModBeforeUninit() { g_fim = true; }
void Wh_ModUninit() {
    for (int i = 0; i < 100 && g_emVoo; i++) Sleep(10);
    if (g_emVoo) {
        // Uma janela aberta de dentro de um clique ainda está na pilha: a DLL fica até o Premiere fechar.
        HMODULE eu;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&DispatchMessageW_Hook, &eu);
        return;
    }
    Sleep(50);
}
