// Ctrl + V na timeline cola a imagem ou os arquivos copiados fora do Premiere.
//
// O Premiere só cola o que ele mesmo copiou. Aqui a tecla é olhada antes dele: com uma imagem ou arquivos de outro programa na
// área de transferência, ela não chega ao Premiere, e o agente (agente.js) importa e põe na agulha.
// Vale em qualquer painel do Premiere, e não só na timeline: importar leva o foco para outro painel, e o segundo Ctrl + V não
// fazia nada. Texto, clipes do próprio Premiere, janelas de diálogo e campos de texto seguem como sempre.
#include <windhawk_utils.h>
#include <shellapi.h>
#include <gdiplus.h>
#include <atomic>
#include <string>
#include <vector>
#include "achar.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {
using Bytes = std::vector<BYTE>;

std::atomic<bool> g_fim{false};
std::atomic<int> g_emVoo{0};
struct EmVoo { EmVoo() { g_emVoo++; } ~EmVoo() { g_emVoo--; } };

// ------------------------------------------------------------------ pedido ao agente

std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
std::wstring numero() {
    static std::atomic<int> vez{0};
    return std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
}
bool gravar(const std::wstring& arquivo, const void* p, size_t n) {
    HANDLE f = CreateFileW(arquivo.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    DWORD foi = 0;
    const bool ok = WriteFile(f, p, (DWORD)n, &foi, nullptr) && foi == n;
    CloseHandle(f);
    if (!ok) DeleteFileW(arquivo.c_str());
    return ok;
}
// Na primeira linha, "imagem", "arquivos" ou "falhou"; depois, um caminho por linha.
void pedir(const std::wstring& texto) {
    const std::wstring d = dados(), nome = L"\\colar-arquivos-" + numero();
    if (d.empty()) return;
    std::string s(WideCharToMultiByte(CP_UTF8, 0, texto.data(), (int)texto.size(), nullptr, 0, nullptr, nullptr), 0);
    WideCharToMultiByte(CP_UTF8, 0, texto.data(), (int)texto.size(), s.data(), (int)s.size(), nullptr, nullptr);
    CreateDirectoryW(d.c_str(), nullptr);
    CreateDirectoryW((d + L"\\pedidos").c_str(), nullptr);
    // Pronto antes de ter o nome certo: o agente nunca lê pela metade.
    if (gravar(d + nome + L".novo", s.data(), s.size())) MoveFileExW((d + nome + L".novo").c_str(), (d + L"\\pedidos" + nome).c_str(), MOVEFILE_REPLACE_EXISTING);
}

// ------------------------------------------------------------------ área de transferência

struct Copiado {
    std::wstring arquivos;  // um por linha
    Bytes png, dib;
    bool alfa = false;      // o dib traz transparência
    bool tem() const { return !arquivos.empty() || !png.empty() || !dib.empty(); }
};
UINT formatoPng() { static const UINT f = RegisterClipboardFormatW(L"PNG"); return f; }
bool temDeFora() {
    if (!IsClipboardFormatAvailable(CF_HDROP) && !IsClipboardFormatAvailable(formatoPng()) && !IsClipboardFormatAvailable(CF_DIB)) return false;
    // O que o próprio Premiere copiou é ele quem cola.
    DWORD pid = 0;
    if (HWND dono = GetClipboardOwner()) GetWindowThreadProcessId(dono, &pid);
    return pid != GetCurrentProcessId();
}
Bytes copiar(UINT formato) {
    HANDLE h = GetClipboardData(formato);
    const size_t n = h ? GlobalSize(h) : 0;
    const BYTE* p = n && n < (1u << 30) ? (const BYTE*)GlobalLock(h) : nullptr;
    if (!p) return {};
    Bytes r(p, p + n);
    GlobalUnlock(h);
    return r;
}

struct Dib {
    int w = 0, h = 0;
    bool deCima = false;  // a primeira linha é a de cima
    size_t pontos = 0;    // onde eles começam
    const BITMAPINFO* info = nullptr;
};
bool abrirDib(const Bytes& b, Dib& d) {
    if (b.size() < sizeof(BITMAPINFOHEADER)) return false;
    d.info = (const BITMAPINFO*)b.data();
    const BITMAPINFOHEADER& c = d.info->bmiHeader;
    if (c.biSize < sizeof(BITMAPINFOHEADER) || c.biSize > b.size() || c.biWidth <= 0 || !c.biHeight || c.biWidth > 32767 || c.biHeight > 32767 || c.biHeight < -32767) return false;
    if (c.biCompression != BI_RGB && c.biCompression != BI_BITFIELDS) return false;
    d.w = c.biWidth; d.h = abs(c.biHeight); d.deCima = c.biHeight < 0;
    const size_t cores = c.biClrUsed ? c.biClrUsed : c.biBitCount <= 8 ? (size_t)1 << c.biBitCount : 0, linha = ((size_t)d.w * c.biBitCount + 31) / 32 * 4, cheio = linha * d.h;
    if (cores > 256 && c.biBitCount <= 8) return false;
    d.pontos = c.biSize + cores * 4 + (c.biCompression == BI_BITFIELDS && c.biSize == sizeof(BITMAPINFOHEADER) ? 12 : 0);
    // Alguns programas repetem as máscaras depois do cabeçalho grande.
    if (c.biCompression == BI_BITFIELDS && c.biSize > sizeof(BITMAPINFOHEADER) && b.size() == d.pontos + 12 + cheio) d.pontos += 12;
    return cheio && d.pontos + cheio <= b.size();
}
// Só o cabeçalho V5 diz que há transparência. Toda zerada quer dizer que o programa não a preencheu.
bool comAlfa(const Bytes& b) {
    Dib d;
    if (b.size() < sizeof(BITMAPV5HEADER) || !abrirDib(b, d) || d.info->bmiHeader.biSize < sizeof(BITMAPV5HEADER) || d.info->bmiHeader.biBitCount != 32) return false;
    const BITMAPV5HEADER& c = *(const BITMAPV5HEADER*)b.data();
    if (c.bV5AlphaMask != 0xff000000 || (c.bV5Compression == BI_BITFIELDS && (c.bV5RedMask != 0xff0000 || c.bV5GreenMask != 0xff00 || c.bV5BlueMask != 0xff))) return false;
    for (size_t i = d.pontos + 3, fim = d.pontos + (size_t)d.w * d.h * 4; i < fim; i += 4) if (b[i]) return true;
    return false;
}

Copiado ler(HWND dono) {
    Copiado r;
    bool abriu = false;
    // Quem acabou de copiar, ou um histórico de cópias, pode estar com ela aberta.
    for (int i = 0; i < 10 && !(abriu = OpenClipboard(dono)); i++) Sleep(10);
    if (!abriu) return r;
    // Arquivo antes da imagem: alguns programas põem os dois, e o arquivo é o original.
    if (HDROP h = (HDROP)GetClipboardData(CF_HDROP)) {
        const UINT n = DragQueryFileW(h, 0xffffffff, nullptr, 0);
        for (UINT i = 0; i < n && i < 500; i++) {
            std::wstring f(DragQueryFileW(h, i, nullptr, 0), 0);
            DragQueryFileW(h, i, f.data(), (UINT)f.size() + 1);
            if (!f.empty()) r.arquivos += f + L"\n";
        }
    }
    if (r.arquivos.empty()) {
        r.png = copiar(formatoPng());
        if (r.png.size() < 33 || memcmp(r.png.data(), "\x89PNG\r\n\x1a\n", 8)) r.png.clear();
    }
    if (!r.tem()) {
        r.dib = copiar(CF_DIBV5);
        r.alfa = comAlfa(r.dib);
        if (!r.alfa) r.dib = copiar(CF_DIB);
        Dib d;
        if (!abrirDib(r.dib, d)) r.dib.clear();
    }
    CloseClipboard();
    return r;
}

// ------------------------------------------------------------------ imagem em arquivo

bool salvarDib(const Bytes& b, bool alfa, const std::wstring& arquivo) {
    using namespace Gdiplus;
    Dib d;
    if (!abrirDib(b, d)) return false;
    ULONG_PTR gdi = 0;
    GdiplusStartupInput entrada;
    if (GdiplusStartup(&gdi, &entrada, nullptr) != Ok) return false;
    const CLSID png = {0x557cf406, 0x1a04, 0x11d3, {0x9a, 0x73, 0x00, 0x00, 0xf8, 0x1e, 0xf3, 0x2e}};
    bool ok = false;
    if (alfa) {
        const int linha = d.w * 4;
        BYTE* p = (BYTE*)b.data() + d.pontos;
        Bitmap m(d.w, d.h, d.deCima ? linha : -linha, PixelFormat32bppARGB, d.deCima ? p : p + (size_t)linha * (d.h - 1));
        ok = m.Save(arquivo.c_str(), &png, nullptr) == Ok;
    } else {
        // O Windows entende todo tipo de dib; a GDI+, não.
        BITMAPINFO bi{};
        bi.bmiHeader = {sizeof(BITMAPINFOHEADER), d.w, -d.h, 1, 32, BI_RGB};
        void* p = nullptr;
        HDC dc = CreateCompatibleDC(nullptr);
        if (HBITMAP h = CreateDIBSection(dc, &bi, DIB_RGB_COLORS, &p, nullptr, 0)) {
            HGDIOBJ v = SelectObject(dc, h);
            const bool foi = StretchDIBits(dc, 0, 0, d.w, d.h, 0, 0, d.w, d.h, b.data() + d.pontos, d.info, DIB_RGB_COLORS, SRCCOPY) > 0;
            GdiFlush();
            if (foi) { Bitmap m(d.w, d.h, d.w * 4, PixelFormat32bppRGB, (BYTE*)p); ok = m.Save(arquivo.c_str(), &png, nullptr) == Ok; }
            SelectObject(dc, v);
            DeleteObject(h);
        }
        DeleteDC(dc);
    }
    GdiplusShutdown(gdi);
    if (!ok) DeleteFileW(arquivo.c_str());
    return ok;
}
void mandar(const Copiado& c) {
    if (!c.arquivos.empty()) { pedir(L"arquivos\n" + c.arquivos); return; }
    const std::wstring d = dados(), f = d + L"\\colado-" + numero() + L".png";
    CreateDirectoryW(d.c_str(), nullptr);
    pedir((c.png.empty() ? salvarDib(c.dib, c.alfa, f) : gravar(f, c.png.data(), c.png.size())) ? L"imagem\n" + f : L"falhou");
}
// Uma imagem 4K leva uns décimos de segundo para virar arquivo: fora da thread da tela.
DWORD WINAPI trabalhar(void* p) {
    { Copiado* c = (Copiado*)p; mandar(*c); delete c; }
    g_emVoo--;
    return 0;
}

// ------------------------------------------------------------------ a tecla

// Por que um Ctrl + V não foi nosso. Só grava se existir o arquivo vazio %LOCALAPPDATA%\\ThresholdMods\\colar-registrar.
void anotar(const char* o) {
    const std::wstring d = dados();
    if (GetFileAttributesW((d + L"\\colar-registrar").c_str()) == INVALID_FILE_ATTRIBUTES) return;
    HANDLE f = CreateFileW((d + L"\\colar-registro.txt").c_str(), FILE_APPEND_DATA, FILE_SHARE_READ, nullptr, OPEN_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    const std::string s = std::to_string(GetTickCount64()) + " " + o + "\n";
    DWORD n;
    WriteFile(f, s.data(), (DWORD)s.size(), &n, nullptr);
    CloseHandle(f);
}

// O painel em foco, se a tecla puder ser nossa.
HWND painelEmFoco() {
    HWND f = GetFocus(), h = f;
    wchar_t c[64] = L"";
    if (!f) return nullptr;
    GetClassNameW(f, c, 64);
    if (wcsstr(_wcslwr(c), L"edit")) return nullptr;
    while (h && !achar::ehPainel(h)) h = GetAncestor(h, GA_PARENT);
    if (!h) return nullptr;
    // Os campos de texto do Premiere são desenhados no painel, sem janela própria. Fora da timeline, havendo texto copiado junto
    // (uma célula do Excel leva os dois), é ele que a pessoa quer colar.
    return !IsClipboardFormatAvailable(CF_UNICODETEXT) || achar::ehTimeline(h, true) ? h : nullptr;
}
bool colar() {
    if (!temDeFora()) { anotar("nada copiado de fora"); return false; }
    HWND h = painelEmFoco();
    if (!h) { anotar("foco fora dos paineis, ou texto copiado junto fora da timeline"); return false; }
    Copiado* c = new Copiado(ler(h));
    if (!c->tem()) { anotar("nao consegui ler o que foi copiado"); delete c; return false; }
    anotar("colado");
    g_emVoo++;
    if (HANDLE t = CreateThread(nullptr, 0, trabalhar, c, 0, nullptr)) CloseHandle(t);
    else trabalhar(c);
    return true;
}
bool g_minha = false;  // a tecla que está apertada foi nossa: a repetição dela também é
bool daGente(const MSG& m) {
    if (m.message != WM_KEYDOWN || m.wParam != 'V' || GetKeyState(VK_CONTROL) >= 0 || GetKeyState(VK_SHIFT) < 0 || GetKeyState(VK_MENU) < 0) return false;
    if (m.lParam & (1 << 30)) return g_minha;
    return g_minha = colar();
}
LRESULT CALLBACK mensagens(int n, WPARAM w, LPARAM l) {
    EmVoo v;
    MSG* m = (MSG*)l;
    if (n == HC_ACTION && w == PM_REMOVE && !g_fim && daGente(*m)) { anotar("pelo gancho de mensagens"); m->message = WM_NULL; m->wParam = 0; m->lParam = 0; }
    return CallNextHookEx(nullptr, n, w, l);
}

// O gancho acima fica mudo se outro programa puser o dele depois e não repassar. O Premiere entrega toda tecla por aqui, então a que
// passou por lá sem ser vista ainda é nossa. Quem já foi vista virou WM_NULL.
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
bool aCaminho(const MSG* m) {
    if (!m || m->message != WM_KEYDOWN || g_fim || !daGente(*m)) return false;
    anotar("na entrega");
    return true;
}
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return aCaminho(m) ? 0 : DispatchMessageW_Original(m); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return aCaminho(m) ? 0 : DispatchMessageA_Original(m); }

// ------------------------------------------------------------------ entrar e sair

DWORD threadDaTela() {
    DWORD t = 0;
    EnumWindows([](HWND h, LPARAM l) -> BOOL {
        DWORD p, t = GetWindowThreadProcessId(h, &p);
        if (p != GetCurrentProcessId() || !IsWindowVisible(h) || GetMenuItemCount(GetMenu(h)) < 5) return TRUE;
        *(DWORD*)l = t;
        return FALSE;
    }, (LPARAM)&t);
    return t;
}
HANDLE g_parar = nullptr, g_espera = nullptr;
DWORD WINAPI esperar(void*) {
    HHOOK gancho = nullptr;
    // A janela principal pode demorar a aparecer.
    while (!g_fim) {
        if (DWORD t = threadDaTela()) gancho = SetWindowsHookExW(WH_GETMESSAGE, mensagens, nullptr, t);
        // O Windows tira o gancho quando esta thread acaba: ela fica parada aqui até o mod sair.
        WaitForSingleObject(g_parar, gancho ? INFINITE : 1000);
    }
    if (gancho) UnhookWindowsHookEx(gancho);
    return 0;
}

}  // namespace

BOOL Wh_ModInit() {
    if (!WindhawkUtils::SetFunctionHook(DispatchMessageW, DispatchMessageW_Hook, &DispatchMessageW_Original) ||
        !WindhawkUtils::SetFunctionHook(DispatchMessageA, DispatchMessageA_Hook, &DispatchMessageA_Original)) return FALSE;
    g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    g_espera = g_parar ? CreateThread(nullptr, 0, esperar, nullptr, 0, nullptr) : nullptr;
    return g_espera != nullptr;
}
void Wh_ModBeforeUninit() {
    g_fim = true;
    SetEvent(g_parar);
    WaitForSingleObject(g_espera, 3000);
}
void Wh_ModUninit() {
    for (int i = 0; i < 300 && g_emVoo; i++) Sleep(10);
    if (g_emVoo) {
        // Uma imagem enorme ainda está sendo gravada: a DLL fica até o Premiere fechar.
        HMODULE eu;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&mensagens, &eu);
        return;
    }
    Sleep(50);
}
