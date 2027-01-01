// A tecla, o que é nosso e o que não é, e a imagem que sai. Roda numa estação do Windows só do teste: a área de
// transferência de quem está usando o PC não é tocada.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "achar.h"
static bool g_ehTl = true;
static HWND g_foco;
static bool g_ctrl = true, g_shift = false;
namespace achar { static bool falsaTimeline(HWND, bool) { return g_ehTl; } }
static HWND falsoFoco() { return g_foco; }
static SHORT falsaTecla(int k) { return (k == VK_CONTROL && g_ctrl) || (k == VK_SHIFT && g_shift) ? (SHORT)0x8000 : 0; }
static HWND g_dono;
static HWND falsoDono() { return g_dono; }
#define ehTimeline falsaTimeline
#define GetFocus falsoFoco
#define GetKeyState falsaTecla
#define GetClipboardOwner falsoDono
#include "mod.cpp"
#undef GetClipboardOwner
#include <stdio.h>
#include <shlobj.h>
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)

static void por(UINT f, const Bytes& b) { HGLOBAL h = GlobalAlloc(GMEM_MOVEABLE, b.size()); memcpy(GlobalLock(h), b.data(), b.size()); GlobalUnlock(h); SetClipboardData(f, h); }
static void area(HWND h, std::vector<std::pair<UINT, Bytes>> l) { CONFERE(OpenClipboard(h)); EmptyClipboard(); for (auto& [f, b] : l) por(f, b); CloseClipboard(); }
static Bytes drop(const std::wstring& nomes) { Bytes b(sizeof(DROPFILES)); ((DROPFILES*)b.data())->pFiles = sizeof(DROPFILES); ((DROPFILES*)b.data())->fWide = TRUE; auto p = (const BYTE*)nomes.data(); b.insert(b.end(), p, p + nomes.size() * 2); b.insert(b.end(), 2, 0); return b; }
// 2 x 2: vermelho e verde em cima, azul e branco embaixo.
static const DWORD kCor[4] = {0xffff0000, 0x8000ff00, 0xff0000ff, 0x00ffffff};
static Bytes dib(int bits, int cabeca, bool deCima, bool mascaras, bool alfa, bool sobra = false) {
    Bytes b(cabeca);
    BITMAPV5HEADER& c = *(BITMAPV5HEADER*)b.data();
    c.bV5Size = cabeca; c.bV5Width = 2; c.bV5Height = deCima ? -2 : 2; c.bV5Planes = 1; c.bV5BitCount = bits; c.bV5Compression = mascaras ? BI_BITFIELDS : BI_RGB;
    DWORD m[3] = {0xff0000, 0xff00, 0xff};
    if (cabeca >= (int)sizeof(BITMAPV5HEADER)) { c.bV5RedMask = m[0]; c.bV5GreenMask = m[1]; c.bV5BlueMask = m[2]; c.bV5AlphaMask = alfa ? 0xff000000 : 0; c.bV5CSType = LCS_sRGB; }
    if ((mascaras && cabeca == 40) || sobra) b.insert(b.end(), (BYTE*)m, (BYTE*)m + 12);
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
        const DWORD k = kCor[(deCima ? y : 1 - y) * 2 + x];
        b.push_back(k); b.push_back(k >> 8); b.push_back(k >> 16);
        if (bits == 32) b.push_back(k >> 24); else if (x) { b.push_back(0); b.push_back(0); }
    }
    return b;
}
static std::vector<DWORD> abrir(const std::wstring& f) {
    ULONG_PTR g; Gdiplus::GdiplusStartupInput e; Gdiplus::GdiplusStartup(&g, &e, nullptr);
    std::vector<DWORD> r;
    { Gdiplus::Bitmap m(f.c_str()); for (UINT y = 0; y < m.GetHeight(); y++) for (UINT x = 0; x < m.GetWidth(); x++) { Gdiplus::Color c; m.GetPixel(x, y, &c); r.push_back(c.GetValue()); } }
    Gdiplus::GdiplusShutdown(g);
    return r;
}
static std::wstring g_base;
static std::vector<std::wstring> pedidos() {
    for (int i = 0; i < 500 && g_emVoo; i++) Sleep(10);
    std::vector<std::wstring> r;
    const std::wstring d = g_base + L"\\ThresholdMods\\pedidos\\";
    WIN32_FIND_DATAW a; HANDLE h = FindFirstFileW((d + L"colar-arquivos-*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return r;
    do {
        HANDLE f = CreateFileW((d + a.cFileName).c_str(), GENERIC_READ, 0, nullptr, OPEN_EXISTING, 0, nullptr);
        std::string s(GetFileSize(f, nullptr), 0); DWORD n; ReadFile(f, s.data(), (DWORD)s.size(), &n, nullptr); CloseHandle(f); DeleteFileW((d + a.cFileName).c_str());
        std::wstring w(MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0), 0); MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), w.data(), (int)w.size()); r.push_back(w);
    } while (FindNextFileW(h, &a));
    FindClose(h);
    return r;
}
// true se a tecla não chegou ao Premiere
static bool aperta(LPARAM l = 1, WPARAM k = 'V', WPARAM tira = PM_REMOVE) { MSG m{g_foco, WM_KEYDOWN, k, l, 0, {}}; mensagens(HC_ACTION, tira, (LPARAM)&m); return m.message == WM_NULL; }

int main() {
    HWINSTA e = CreateWindowStationW(nullptr, 0, WINSTA_ALL_ACCESS, nullptr);
    if (!e || !SetProcessWindowStation(e)) { printf("sem estacao propria (%lu): nao rodei, para nao mexer no que esta copiado\n", GetLastError()); return 1; }
    HDESK k = CreateDesktopW(L"teste", nullptr, nullptr, 0, GENERIC_ALL, nullptr);
    if (!k || !SetThreadDesktop(k)) { printf("sem area de trabalho propria\n"); return 1; }
    wchar_t t[600]; GetTempPathW(600, t);
    g_base = std::wstring(t) + L"th-colar-" + std::to_wstring(GetCurrentProcessId()); CreateDirectoryW(g_base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", g_base.c_str());
    HWND tl = CreateWindowExW(0, L"STATIC", L"DroverLord - TabPanel Window", WS_POPUP, 0, 0, 400, 300, nullptr, nullptr, nullptr, nullptr), campo = CreateWindowExW(0, L"EDIT", L"", WS_CHILD, 0, 0, 50, 20, tl, nullptr, nullptr, nullptr), solta = CreateWindowExW(0, L"STATIC", L"outra", WS_POPUP, 0, 0, 40, 30, nullptr, nullptr, nullptr, nullptr);
    CONFERE(tl && campo && solta);
    g_foco = tl;

    // arquivos, com acento
    const std::wstring dois = std::wstring(L"C:\\vídeos\\ação 1.mp4") + L'\0' + L"C:\\b.png" + L'\0';
    area(tl, {{CF_HDROP, drop(dois)}});
    CONFERE(aperta()); auto p = pedidos(); CONFERE(p.size() == 1 && p[0] == L"arquivos\nC:\\vídeos\\ação 1.mp4\nC:\\b.png\n");
    // segurar a tecla cola uma vez só, e a repetição também não vaza
    CONFERE(aperta(1 | 1 << 30)); CONFERE(pedidos().empty());
    // com o gancho de mensagens mudo, a entrega pega; e a tecla já pega por ele não cola de novo
    { MSG m{tl, WM_KEYDOWN, 'V', 1, 0, {}}; CONFERE(aCaminho(&m)); CONFERE(pedidos().size() == 1); m.message = WM_NULL; CONFERE(!aCaminho(&m)); m.message = WM_KEYDOWN; m.wParam = 'C'; CONFERE(!aCaminho(&m)); CONFERE(pedidos().empty()); }
    // o que não é nosso segue para o Premiere
    CONFERE(!aperta(1, 'C')); CONFERE(!aperta(1, 'V', PM_NOREMOVE));
    g_ctrl = false; CONFERE(!aperta()); g_ctrl = true; g_shift = true; CONFERE(!aperta()); g_shift = false;
    // fora da timeline também cola, menos quando há texto junto: aí pode ser um campo de texto do Premiere
    g_ehTl = false; CONFERE(aperta()); CONFERE(pedidos().size() == 1);
    { const wchar_t s[] = L"texto"; const Bytes u((BYTE*)s, (BYTE*)s + sizeof s); area(tl, {{CF_HDROP, drop(dois)}, {CF_UNICODETEXT, u}}); CONFERE(!aperta()); CONFERE(!aperta(1 | 1 << 30)); g_ehTl = true; CONFERE(aperta()); CONFERE(pedidos().size() == 1); area(tl, {{CF_HDROP, drop(dois)}}); }
    g_foco = campo; CONFERE(!aperta()); g_foco = solta; CONFERE(!aperta()); g_foco = nullptr; CONFERE(!aperta()); g_foco = tl;
    g_dono = tl; CONFERE(!aperta()); g_dono = nullptr;  // copiado pelo próprio Premiere
    { const wchar_t s[] = L"texto"; area(tl, {{CF_UNICODETEXT, Bytes((BYTE*)s, (BYTE*)s + sizeof s)}}); CONFERE(!aperta()); }
    CONFERE(pedidos().empty());

    // imagem: cada jeito de guardar sai com as cores e o lado certos
    struct { int bits, cabeca; bool deCima, mascaras, alfa, sobra; } jeitos[] = {{24, 40, false, false, false, false}, {32, 40, false, false, false, false}, {32, 40, true, true, false, false}, {32, 124, false, true, true, false}, {32, 124, true, true, true, false}, {32, 124, false, true, true, true}, {32, 124, false, true, false, false}};
    for (auto& j : jeitos) {
        const Bytes b = dib(j.bits, j.cabeca, j.deCima, j.mascaras, j.alfa, j.sobra);
        const std::wstring f = g_base + L"\\x.png"; const bool a = comAlfa(b);
        CONFERE(a == j.alfa); CONFERE(salvarDib(b, a, f)); const auto v = abrir(f); CONFERE(v.size() == 4);
        for (size_t i = 0; i < v.size(); i++) { const bool ok = a ? v[i] == kCor[i] || (!(kCor[i] >> 24) && !(v[i] >> 24)) : v[i] == (kCor[i] | 0xff000000); if (!ok) printf("  %d bits, cabeca %d, ponto %zu: %08lx\n", j.bits, j.cabeca, i, v[i]); CONFERE(ok); }
    }
    // transparência toda zerada é de quem não a preencheu
    { Bytes b = dib(32, 124, false, true, true); for (size_t i = 127; i < b.size(); i += 4) b[i] = 0; CONFERE(!comAlfa(b)); }
    // pela tecla, do dib e do PNG
    area(tl, {{CF_DIB, dib(24, 40, false, false, false)}}); CONFERE(aperta()); p = pedidos(); CONFERE(p.size() == 1 && p[0].starts_with(L"imagem\n")); if (p.size() == 1) CONFERE(abrir(p[0].substr(7)).size() == 4);
    Bytes png; { salvarDib(dib(32, 124, false, true, true), true, g_base + L"\\y.png"); HANDLE h = CreateFileW((g_base + L"\\y.png").c_str(), GENERIC_READ, 0, nullptr, OPEN_EXISTING, 0, nullptr); png.resize(GetFileSize(h, nullptr)); DWORD n; ReadFile(h, png.data(), (DWORD)png.size(), &n, nullptr); CloseHandle(h); }
    area(tl, {{formatoPng(), png}, {CF_DIB, dib(24, 40, false, false, false)}}); CONFERE(aperta()); p = pedidos(); CONFERE(p.size() == 1); if (p.size() == 1) CONFERE(abrir(p[0].substr(7))[1] == kCor[1]);  // o PNG guarda a transparência
    // os dois juntos: vale o arquivo
    area(tl, {{CF_HDROP, drop(std::wstring(L"C:\\a.jpg") + L'\0')}, {CF_DIB, dib(24, 40, false, false, false)}}); CONFERE(aperta()); p = pedidos(); CONFERE(p.size() == 1 && p[0] == L"arquivos\nC:\\a.jpg\n");
    // estragados: nada cai, e a tecla segue
    for (size_t n : {4, 39, 41, 50}) { Bytes b = dib(24, 40, false, false, false); b.resize(n); area(tl, {{CF_DIB, b}}); aperta(); }
    { Bytes b = dib(24, 40, false, false, false); ((BITMAPINFOHEADER*)b.data())->biWidth = 30000; Dib d; CONFERE(!abrirDib(b, d)); ((BITMAPINFOHEADER*)b.data())->biClrUsed = 0xffffffff; CONFERE(!abrirDib(b, d)); }
    pedidos();
    // desligado, não pega nada
    area(tl, {{CF_HDROP, drop(std::wstring(L"C:\\a.jpg") + L'\0')}}); g_fim = true; CONFERE(!aperta());
    // tamanho de verdade
    { Bytes b(40 + 3840 * 2160 * 4, 0x55); BITMAPINFOHEADER c{40, 3840, 2160, 1, 32, BI_RGB}; memcpy(b.data(), &c, 40); const ULONGLONG a = GetTickCount64(); CONFERE(salvarDib(b, false, g_base + L"\\4k.png")); printf("4K em %llu ms\n", GetTickCount64() - a); }
    system((std::string("rmdir /s /q \"") + std::string(g_base.begin(), g_base.end()) + "\"").c_str());
    printf(g_erros ? "%d falha(s)\n" : "tudo certo\n", g_erros);
    return g_erros != 0;
}
