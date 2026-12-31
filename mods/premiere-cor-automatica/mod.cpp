// Cor automática: "Colorir por tipo" no botão direito dos clipes da timeline.
//
// O tipo de cada clipe quem descobre é o script (cor.jsx), que seleciona um grupo por vez. A cor de um clipe da timeline
// só muda pelo menu Editar > Etiqueta: aqui ele é achado pelo formato, e não pelo nome, que muda com o idioma.
#include "../../nativo/compat/fala.h"
#include <windhawk_utils.h>
#include <stdio.h>
#include <atomic>
#include <string>
#include <vector>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

constexpr UINT kComando = 0xE7C0;
constexpr int kCores = 16;
std::vector<std::wstring> g_aninhar;  // "Nest...", em cada idioma instalado
std::atomic<bool> g_fim{false};
std::atomic<int> g_emVoo{0};
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

std::wstring largo(const char* p, size_t n) {
    std::wstring s(MultiByteToWideChar(CP_UTF8, 0, p, (int)n, nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, p, (int)n, s.data(), (int)s.size());
    return s;
}
// "&Nest...\tCtrl+X" e "Nest..." são o mesmo item.
std::wstring limpo(const std::wstring& s) {
    std::wstring r;
    for (wchar_t c : s) { if (c == L'\t') break; if (c != L'&') r += c; }
    return r;
}
void lerIdioma(const std::wstring& arquivo) {
    HANDLE f = CreateFileW(arquivo.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    std::string b(GetFileSize(f, nullptr), 0);
    DWORD lidos = 0;
    if (b.size() < 64u << 20) ReadFile(f, b.data(), (DWORD)b.size(), &lidos, nullptr);
    CloseHandle(f);
    b.resize(lidos);
    for (const char* c : {"/Menu/5500/Nest=", "/Menu/5501/Nest=", "/Menu/5502/Nest="}) {
        const size_t i = b.find(c), ini = i + strlen(c), fim = i == std::string::npos ? i : b.find('"', ini);
        if (fim == std::string::npos || fim == ini || fim - ini > 200) continue;
        g_aninhar.push_back(limpo(largo(&b[ini], fim - ini)));
    }
}
void lerIdiomas() {
    wchar_t exe[1024];
    const DWORD n = GetModuleFileNameW(nullptr, exe, 1024);
    if (!n || n >= 1024) return;
    std::wstring d(exe, n);
    d.resize(d.rfind(L'\\') + 1);
    d += L"Dictionaries\\";
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        const std::wstring i = a.cFileName;
        if ((a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && i[0] != L'.') lerIdioma(d + i + L"\\zdictionary_PPRO_" + i + L".dat");
    } while (FindNextFileW(h, &a));
    FindClose(h);
}

// O submenu das etiquetas: "Selecionar grupo", uma linha, dezesseis cores seguidas. Devolve o comando da primeira, ou 0.
UINT primeiraCor(HMENU m, int fundo = 0) {
    const int n = m ? GetMenuItemCount(m) : 0;
    if (n < 1 || n > 200) return 0;
    if (n >= kCores + 1 && n <= kCores + 5) for (int i = 1; i + kCores <= n; i++) {
        const UINT id = GetMenuItemID(m, i);
        if (!(GetMenuState(m, i - 1, MF_BYPOSITION) & MF_SEPARATOR) || !id || id == (UINT)-1) continue;
        int k = 1;
        while (k < kCores && GetMenuItemID(m, i + k) == id + k) k++;
        // Uma a mais em sequência é outro menu, com outra coisa dentro.
        if (k == kCores && (i + k == n || GetMenuItemID(m, i + k) != id + k)) return id;
    }
    if (fundo < 3) for (int i = 0; i < n; i++) if (const UINT r = primeiraCor(GetSubMenu(m, i), fundo + 1)) return r;
    return 0;
}
// O painel pode estar solto, numa janela sem menu: sobe até a principal.
HWND comMenu(HWND h) {
    for (h = GetAncestor(h, GA_ROOT); h; h = GetWindow(h, GW_OWNER)) if (GetMenu(h)) return h;
    return nullptr;
}

std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
void pedir(const wchar_t* qual) {
    static std::atomic<int> vez{0};
    std::wstring d = dados();
    if (d.empty()) return;
    CreateDirectoryW(d.c_str(), nullptr);
    d += L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    d += std::wstring(L"\\") + qual + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f != INVALID_HANDLE_VALUE) CloseHandle(f);
}
std::wstring recado() { return dados() + L"\\cor-comando-" + std::to_wstring(GetCurrentProcessId()) + L".txt"; }
bool lerRecado(int& numero, int& cor) {
    HANDLE f = CreateFileW(recado().c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    char b[48]{};
    DWORD n = 0;
    ReadFile(f, b, 47, &n, nullptr);
    CloseHandle(f);
    return sscanf(b, "%d %d", &numero, &cor) == 2;
}

// Escuta o script enquanto ele troca a seleção, e aplica a cor de cada grupo. Sem notícia por 6 s, desiste.
struct Escuta { HWND janela; UINT primeira; };
std::atomic<bool> g_escutando{false};
DWORD WINAPI escutar(void* p) {
    const Escuta e = *(Escuta*)p;
    delete (Escuta*)p;
    int feito = 0;
    for (ULONGLONG ultima = GetTickCount64(); !g_fim && GetTickCount64() - ultima < 6000; Sleep(15)) {
        int numero = 0, cor = 0;
        if (!lerRecado(numero, cor) || numero == feito) continue;
        feito = numero;
        ultima = GetTickCount64();
        if (cor < 0 || cor >= kCores) break;
        DWORD_PTR r;
        if (!SendMessageTimeoutW(e.janela, WM_COMMAND, e.primeira + cor, 0, SMTO_ABORTIFHUNG, 5000, &r)) break;
        pedir(L"cor-feita");
    }
    DeleteFileW(recado().c_str());
    g_escutando = false;
    g_emVoo--;
    return 0;
}
void colorir(HWND dono) {
    const HWND j = comMenu(dono);
    const UINT primeira = j ? primeiraCor(GetMenu(j)) : 0;
    if (!primeira) { Wh_Log(L"cor: não achei o menu das etiquetas"); return; }
    if (g_escutando.exchange(true)) return;
    DeleteFileW(recado().c_str());
    g_emVoo++;
    auto* e = new Escuta{j, primeira};
    if (HANDLE t = CreateThread(nullptr, 0, escutar, e, 0, nullptr)) { CloseHandle(t); pedir(L"cor-tipo"); return; }
    delete e;
    g_emVoo--;
    g_escutando = false;
}

// Logo depois de "Nest...", ou -1 em qualquer outro menu.
int ondeEntra(HMENU m) {
    const int n = GetMenuItemCount(m);
    if (n < 5 || n > 80) return -1;
    for (int i = 0; i < n; i++) {
        wchar_t t[256];
        if (GetMenuStringW(m, i, t, 256, MF_BYPOSITION) <= 0) continue;
        const std::wstring s = limpo(t);
        for (const auto& v : g_aninhar) if (s == v) return i + 1;
    }
    return -1;
}

template <typename F>
BOOL mostrar(HMENU menu, UINT flags, HWND dono, F original) {
    EmVoo v;
    const int pos = g_fim ? -1 : ondeEntra(menu);
    if (pos < 0 || GetMenuState(menu, kComando, MF_BYCOMMAND) != (UINT)-1) return original(flags);
    MENUINFO info = {sizeof(info), MIM_STYLE, 0, 0, nullptr, 0, 0};
    GetMenuInfo(menu, &info);
    const bool devolve = flags & TPM_RETURNCMD;
    // Quem recebe o comando por posição, ou não quer aviso, leria o nosso item como outro.
    if (!devolve && ((info.dwStyle & MNS_NOTIFYBYPOS) || (flags & TPM_NONOTIFY))) return original(flags);
    std::wstring nome = fala::em(L"Color by Type", L"Colorir por tipo", L"Colorear por tipo");
    MENUITEMINFOW item = {};
    item.cbSize = sizeof(item);
    item.fMask = MIIM_ID | MIIM_STRING | MIIM_FTYPE;
    item.wID = kComando;
    item.dwTypeData = nome.data();
    InsertMenuItemW(menu, pos, TRUE, &item);
    SetLastError(0);
    const BOOL escolhido = original(flags | TPM_RETURNCMD);
    const DWORD erro = GetLastError();
    DeleteMenu(menu, kComando, MF_BYCOMMAND);
    if ((UINT)escolhido == kComando) {
        colorir(dono);
        return devolve ? 0 : TRUE;
    }
    if (!devolve) {
        if (escolhido) PostMessageW(dono, WM_COMMAND, (WPARAM)(UINT)escolhido, 0);
        return escolhido || !erro ? TRUE : FALSE;
    }
    SetLastError(erro);
    return escolhido;
}

decltype(&TrackPopupMenu) TrackPopupMenu_Original;
decltype(&TrackPopupMenuEx) TrackPopupMenuEx_Original;
BOOL WINAPI TrackPopupMenu_Hook(HMENU m, UINT f, int x, int y, int r, HWND h, const RECT* p) {
    return mostrar(m, f, h, [&](UINT g) { return TrackPopupMenu_Original(m, g, x, y, r, h, p); });
}
BOOL WINAPI TrackPopupMenuEx_Hook(HMENU m, UINT f, int x, int y, HWND h, LPTPMPARAMS p) {
    return mostrar(m, f, h, [&](UINT g) { return TrackPopupMenuEx_Original(m, g, x, y, h, p); });
}

}  // namespace

BOOL Wh_ModInit() {
    lerIdiomas();
    if (g_aninhar.empty()) {
        Wh_Log(L"menu do clipe não encontrado nos dicionários");
        return FALSE;
    }
    return WindhawkUtils::SetFunctionHook(TrackPopupMenu, TrackPopupMenu_Hook, &TrackPopupMenu_Original) &&
           WindhawkUtils::SetFunctionHook(TrackPopupMenuEx, TrackPopupMenuEx_Hook, &TrackPopupMenuEx_Original);
}
void Wh_ModBeforeUninit() { g_fim = true; }
void Wh_ModUninit() {
    for (int i = 0; i < 100 && g_emVoo; i++) Sleep(10);
    if (g_emVoo) {
        // Um menu aberto ou a escuta ainda de pé: a DLL fica até o Premiere fechar.
        HMODULE eu;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&escutar, &eu);
        return;
    }
    Sleep(50);
}
