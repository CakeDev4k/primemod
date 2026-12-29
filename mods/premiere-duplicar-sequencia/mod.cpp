// "Duplicar sequência" no menu do painel da timeline e "Duplicar nest" no menu do clipe.
//
// O mod só acrescenta os itens e avisa o painel, por um arquivo de pedido. Quem
// duplica é o próprio Premiere, pela API de script.
#include <windhawk_utils.h>
#include <stdlib.h>
#include <string>
#include <vector>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

static const wchar_t* g_rotulo = L"Duplicate Sequence";
static const wchar_t* g_nest = L"Duplicate Nest";
static std::vector<std::wstring> g_vizinhos;  // "Reveal Sequence in Project", em cada idioma instalado
static std::vector<std::wstring> g_aninhar;   // "Nest...", idem
constexpr UINT kComando = 0xE7D5, kComandoNest = 0xE7D6;

static std::wstring Largo(const char* p, size_t n) {
    std::wstring s(MultiByteToWideChar(CP_UTF8, 0, p, (int)n, nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, p, (int)n, s.data(), (int)s.size());
    return s;
}

// "&Reveal...\tCtrl+X" e "Reveal..." são o mesmo item.
static std::wstring Limpo(const std::wstring& s) {
    std::wstring r;
    for (wchar_t c : s) {
        if (c == L'\t') break;
        if (c != L'&') r += c;
    }
    return r;
}

static void LerIdioma(const std::wstring& arquivo, const std::wstring& idioma) {
    HANDLE f = CreateFileW(arquivo.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    std::string b(GetFileSize(f, nullptr), 0);
    DWORD lidos = 0;
    if (b.size() < 64u << 20) ReadFile(f, b.data(), (DWORD)b.size(), &lidos, nullptr);
    CloseHandle(f);
    b.resize(lidos);
    auto guarda = [&](const char* chave, std::vector<std::wstring>& onde) {
        const size_t i = b.find(chave);
        if (i == std::string::npos) return false;
        const size_t ini = i + strlen(chave), fim = b.find('"', ini);
        if (fim == std::string::npos || fim == ini || fim - ini > 200) return false;
        onde.push_back(Limpo(Largo(&b[ini], fim - ini)));
        return true;
    };
    const bool pt = idioma.starts_with(L"pt"), es = idioma.starts_with(L"es");
    if (guarda("/TimelinePanelMenu/RevealSequenceInProject=", g_vizinhos)) {
        if (pt) g_rotulo = L"Duplicar sequência";
        else if (es) g_rotulo = L"Duplicar secuencia";
    }
    // Os três menus de clipe da timeline: vídeo, áudio e os dois juntos.
    for (const char* c : {"/Menu/5500/Nest=", "/Menu/5501/Nest=", "/Menu/5502/Nest="}) {
        if (!guarda(c, g_aninhar)) continue;
        if (pt) g_nest = L"Duplicar nest";
        else if (es) g_nest = L"Duplicar anidamiento";
    }
}

static void LerIdiomas() {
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
        if ((a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && i[0] != L'.') {
            LerIdioma(d + i + L"\\zdictionary_PPRO_" + i + L".dat", i);
        }
    } while (FindNextFileW(h, &a));
    FindClose(h);
}

// Posição logo depois de um dos vizinhos, ou -1 em qualquer outro menu.
static int OndeEntra(HMENU m, const std::vector<std::wstring>& vizinhos) {
    const int n = GetMenuItemCount(m);
    if (n < 5 || n > 80) return -1;
    for (int i = 0; i < n; i++) {
        wchar_t t[256];
        if (GetMenuStringW(m, i, t, 256, MF_BYPOSITION) <= 0) continue;
        const std::wstring s = Limpo(t);
        for (const auto& v : vizinhos) {
            if (s == v) return i + 1;
        }
    }
    return -1;
}

static void Pedir(bool nest) {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    if (!n || n > 900) return;
    std::wstring d = std::wstring(p) + L"\\ThresholdMods";
    CreateDirectoryW(d.c_str(), nullptr);
    d += L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    d += (nest ? L"\\duplicar-nest-" : L"\\duplicar-") + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64());
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f != INVALID_HANDLE_VALUE) CloseHandle(f);
}

template <typename F>
static BOOL Mostrar(HMENU menu, UINT flags, HWND dono, F original) {
    int pos = OndeEntra(menu, g_vizinhos);
    const bool nest = pos < 0;
    if (nest) pos = OndeEntra(menu, g_aninhar);
    const UINT comando = nest ? kComandoNest : kComando;
    if (pos < 0 || GetMenuState(menu, comando, MF_BYCOMMAND) != (UINT)-1) return original(flags);
    MENUINFO info = {sizeof(info), MIM_STYLE, 0, 0, nullptr, 0, 0};
    GetMenuInfo(menu, &info);
    const bool devolve = flags & TPM_RETURNCMD;
    // Quem recebe o comando por posição, ou não quer aviso, leria o nosso item como outro.
    if (!devolve && ((info.dwStyle & MNS_NOTIFYBYPOS) || (flags & TPM_NONOTIFY))) return original(flags);
    MENUITEMINFOW item = {};
    item.cbSize = sizeof(item);
    item.fMask = MIIM_ID | MIIM_STRING | MIIM_FTYPE;
    item.wID = comando;
    item.dwTypeData = const_cast<wchar_t*>(nest ? g_nest : g_rotulo);
    if (!InsertMenuItemW(menu, pos, TRUE, &item)) return original(flags);
    SetLastError(0);
    const BOOL escolhido = original(flags | TPM_RETURNCMD);
    const DWORD erro = GetLastError();
    DeleteMenu(menu, comando, MF_BYCOMMAND);
    if ((UINT)escolhido == comando) {
        Pedir(nest);
        return devolve ? 0 : TRUE;
    }
    if (!devolve) {
        if (escolhido) PostMessageW(dono, WM_COMMAND, (WPARAM)(UINT)escolhido, 0);
        return escolhido || !erro ? TRUE : FALSE;
    }
    SetLastError(erro);
    return escolhido;
}

using TrackPopupMenu_t = decltype(&TrackPopupMenu);
using TrackPopupMenuEx_t = decltype(&TrackPopupMenuEx);
static TrackPopupMenu_t TrackPopupMenu_Original;
static TrackPopupMenuEx_t TrackPopupMenuEx_Original;

static BOOL WINAPI TrackPopupMenu_Hook(HMENU m, UINT f, int x, int y, int r, HWND h, const RECT* p) {
    return Mostrar(m, f, h, [&](UINT g) { return TrackPopupMenu_Original(m, g, x, y, r, h, p); });
}
static BOOL WINAPI TrackPopupMenuEx_Hook(HMENU m, UINT f, int x, int y, HWND h, LPTPMPARAMS p) {
    return Mostrar(m, f, h, [&](UINT g) { return TrackPopupMenuEx_Original(m, g, x, y, h, p); });
}

BOOL Wh_ModInit() {
    LerIdiomas();
    if (g_vizinhos.empty() && g_aninhar.empty()) {
        Wh_Log(L"menu da timeline não encontrado nos dicionários");
        return FALSE;
    }
    return WindhawkUtils::SetFunctionHook(TrackPopupMenu, TrackPopupMenu_Hook, &TrackPopupMenu_Original) &&
           WindhawkUtils::SetFunctionHook(TrackPopupMenuEx, TrackPopupMenuEx_Hook, &TrackPopupMenuEx_Original);
}
