// "Criar null de controle", "Pausar camadas de ajuste" e "Religar" no menu do clipe da timeline.
//
// Só acrescenta os itens e deixa um arquivo de pedido; quem faz é o agente (agente.js), pela API de script.
#include <windhawk_utils.h>
#include <stdlib.h>
#include <string>
#include <vector>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

enum { kNull, kPausar, kReligar, kQuantos };
const wchar_t* g_nomes[kQuantos] = {L"Create Control Null", L"Pause Adjustment Layers", L"Resume Adjustment Layers"};
const wchar_t* const kPedidos[kQuantos] = {L"criar-null", L"pausar-ajuste", L"religar-ajuste"};
constexpr UINT kComando = 0xE7E0;
std::vector<std::wstring> g_aninhar;  // "Nest...", em cada idioma instalado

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
// Os menus de clipe com vídeo: só vídeo (5500) e vídeo com áudio (5502). No de áudio nada disto serve.
void lerIdioma(const std::wstring& arquivo, const std::wstring& idioma) {
    HANDLE f = CreateFileW(arquivo.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    std::string b(GetFileSize(f, nullptr), 0);
    DWORD lidos = 0;
    if (b.size() < 64u << 20) ReadFile(f, b.data(), (DWORD)b.size(), &lidos, nullptr);
    CloseHandle(f);
    b.resize(lidos);
    for (const char* c : {"/Menu/5500/Nest=", "/Menu/5502/Nest="}) {
        const size_t i = b.find(c), ini = i + strlen(c), fim = i == std::string::npos ? i : b.find('"', ini);
        if (fim == std::string::npos || fim == ini || fim - ini > 200) continue;
        g_aninhar.push_back(limpo(largo(&b[ini], fim - ini)));
        if (idioma.starts_with(L"pt")) { g_nomes[kNull] = L"Criar null de controle"; g_nomes[kPausar] = L"Pausar camadas de ajuste"; g_nomes[kReligar] = L"Religar camadas de ajuste"; }
        else if (idioma.starts_with(L"es")) { g_nomes[kNull] = L"Crear nulo de control"; g_nomes[kPausar] = L"Pausar capas de ajuste"; g_nomes[kReligar] = L"Reactivar capas de ajuste"; }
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
        if ((a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && i[0] != L'.') lerIdioma(d + i + L"\\zdictionary_PPRO_" + i + L".dat", i);
    } while (FindNextFileW(h, &a));
    FindClose(h);
}

std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
// Quantas camadas o agente diz que estão pausadas na sequência aberta. Sem o arquivo, nenhuma.
int pausadas() {
    HANDLE f = CreateFileW((dados() + L"\\pausadas-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return 0;
    char b[16]{};
    DWORD n = 0;
    ReadFile(f, b, 15, &n, nullptr);
    CloseHandle(f);
    return atoi(b);
}
void pedir(int qual) {
    std::wstring d = dados();
    if (d.empty()) return;
    CreateDirectoryW(d.c_str(), nullptr);
    d += L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    d += std::wstring(L"\\") + kPedidos[qual] + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64());
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f != INVALID_HANDLE_VALUE) CloseHandle(f);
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
    int pos = ondeEntra(menu);
    if (pos < 0 || GetMenuState(menu, kComando, MF_BYCOMMAND) != (UINT)-1) return original(flags);
    MENUINFO info = {sizeof(info), MIM_STYLE, 0, 0, nullptr, 0, 0};
    GetMenuInfo(menu, &info);
    const bool devolve = flags & TPM_RETURNCMD;
    // Quem recebe o comando por posição, ou não quer aviso, leria o nosso item como outro.
    if (!devolve && ((info.dwStyle & MNS_NOTIFYBYPOS) || (flags & TPM_NONOTIFY))) return original(flags);
    const int fora = pausadas();
    for (int i = 0; i < kQuantos; i++) {
        if (i == kReligar && !fora) continue;
        std::wstring nome = g_nomes[i];
        if (i == kReligar) nome += L" (" + std::to_wstring(fora) + L")";
        MENUITEMINFOW item = {};
        item.cbSize = sizeof(item);
        item.fMask = MIIM_ID | MIIM_STRING | MIIM_FTYPE;
        item.wID = kComando + i;
        item.dwTypeData = nome.data();
        if (InsertMenuItemW(menu, pos, TRUE, &item)) pos++;
    }
    SetLastError(0);
    const BOOL escolhido = original(flags | TPM_RETURNCMD);
    const DWORD erro = GetLastError();
    for (int i = 0; i < kQuantos; i++) DeleteMenu(menu, kComando + i, MF_BYCOMMAND);
    if ((UINT)escolhido >= kComando && (UINT)escolhido < kComando + kQuantos) {
        pedir((UINT)escolhido - kComando);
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
