// "Desfazer nest" no menu do clipe, e os dois comandos de menu que o script não tem.
//
// O item só deixa um pedido para o agente. Quem copia e cola os clipes é o próprio Premiere: é o único
// jeito de nada se perder (máscaras, alças, texto, transições). Copiar e Colar valem para o painel em
// foco, e por isso a aba da timeline ganha o foco antes de cada um.
#include "../../nativo/compat/fala.h"
#include <windhawk_utils.h>
#include <stdlib.h>
#include <string>
#include <vector>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

static std::vector<std::wstring> g_aninhar;  // "Nest...", em cada idioma instalado
static std::vector<std::wstring> g_ativar;   // "Enable", idem
static HWND g_lugar = nullptr;               // onde moram as abas da timeline, uma por sequência
static HANDLE g_parar = nullptr, g_linha = nullptr;
constexpr UINT kComando = 0xE7D8;
// Os números do Copiar e do Colar são os do Windows para esses comandos, iguais do 24 ao 27.
constexpr UINT kCopiar = 57634, kColar = 57637;

static std::wstring Largo(const char* p, size_t n) {
    std::wstring s(MultiByteToWideChar(CP_UTF8, 0, p, (int)n, nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, p, (int)n, s.data(), (int)s.size());
    return s;
}
// "&Nest...\tShift+A" e "Nest..." são o mesmo item.
static std::wstring Limpo(const std::wstring& s) {
    std::wstring r;
    for (wchar_t c : s) {
        if (c == L'\t') break;
        if (c != L'&') r += c;
    }
    return r;
}
static void LerIdioma(const std::wstring& arquivo) {
    HANDLE f = CreateFileW(arquivo.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    std::string b(GetFileSize(f, nullptr), 0);
    DWORD lidos = 0;
    if (b.size() < 64u << 20) ReadFile(f, b.data(), (DWORD)b.size(), &lidos, nullptr);
    CloseHandle(f);
    b.resize(lidos);
    // Os três menus de clipe da timeline: vídeo, áudio e os dois juntos.
    for (const char* menu : {"/Menu/5500/", "/Menu/5501/", "/Menu/5502/"}) for (auto [item, lista] : {std::pair("Nest=", &g_aninhar), {"Enable=", &g_ativar}}) {
        const std::string c = std::string(menu) + item;
        const size_t i = b.find(c);
        if (i == std::string::npos) continue;
        const size_t ini = i + c.size(), fim = b.find('"', ini);
        if (fim != std::string::npos && fim != ini && fim - ini <= 200) lista->push_back(Limpo(Largo(&b[ini], fim - ini)));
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
        if ((a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && i[0] != L'.') LerIdioma(d + i + L"\\zdictionary_PPRO_" + i + L".dat");
    } while (FindNextFileW(h, &a));
    FindClose(h);
}

static std::wstring Pasta() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    if (!n || n > 900) return L"";
    const std::wstring d = std::wstring(p) + L"\\ThresholdMods";
    CreateDirectoryW(d.c_str(), nullptr);
    CreateDirectoryW((d + L"\\pedidos").c_str(), nullptr);
    return d;
}
static std::wstring Pid() { return std::to_wstring(GetCurrentProcessId()); }

// Muda a cada cópia, de qualquer programa: diz quando o Premiere acabou de copiar. O teste põe outro no lugar.
static DWORD (WINAPI *g_vez)() = GetClipboardSequenceNumber;

static bool EAba(HWND h) {
    wchar_t c[60];
    return h && GetClassNameW(h, c, 60) && !wcsncmp(c, L"DroverLord", 10);
}
static HWND Principal() {
    HWND achada = nullptr;
    EnumWindows([](HWND h, LPARAM p) -> BOOL {
        DWORD pid = 0;
        GetWindowThreadProcessId(h, &pid);
        if (pid != GetCurrentProcessId() || !GetMenu(h)) return TRUE;
        *(HWND*)p = h;
        return FALSE;
    }, (LPARAM)&achada);
    return achada;
}
// A aba à mostra é a da sequência aberta agora.
static HWND AbaDaTimeline(DWORD thread) {
    if (!IsWindow(g_lugar)) {
        GUITHREADINFO t = {sizeof(t)};
        if (GetGUIThreadInfo(thread, &t) && EAba(t.hwndFocus)) g_lugar = GetParent(t.hwndFocus);
    }
    for (HWND h = IsWindow(g_lugar) ? GetWindow(g_lugar, GW_CHILD) : nullptr; h; h = GetWindow(h, GW_HWNDNEXT)) {
        if (IsWindowVisible(h) && EAba(h)) return h;
    }
    return nullptr;
}
static bool Focar(HWND aba, DWORD thread) {
    if (!aba) return false;
    AttachThreadInput(GetCurrentThreadId(), thread, TRUE);
    SetFocus(aba);
    // O Premiere só troca o painel ativo quando fica à toa: o comando logo em seguida iria para o de antes.
    Sleep(250);
    AttachThreadInput(GetCurrentThreadId(), thread, FALSE);
    return true;
}

// O agente pede cada comando com um arquivo vazio. Apagado, foi mandado; se fica, o agente desiste dele.
static DWORD WINAPI Atender(void*) {
    const std::wstring pasta = Pasta(), base = pasta + L"\\desfazer-nest-" + Pid() + L"-";
    if (pasta.empty()) return 0;
    HANDLE olho = FindFirstChangeNotificationW(pasta.c_str(), FALSE, FILE_NOTIFY_CHANGE_FILE_NAME);
    if (olho == INVALID_HANDLE_VALUE) return 0;
    HANDLE dois[] = {g_parar, olho};
    while (WaitForMultipleObjects(2, dois, FALSE, INFINITE) == WAIT_OBJECT_0 + 1) {
        FindNextChangeNotification(olho);
        for (auto [nome, id] : {std::pair(L"copiar", kCopiar), {L"colar", kColar}, {L"foco", 0u}}) {
            const std::wstring pedido = base + nome + L".fazer";
            if (GetFileAttributesW(pedido.c_str()) == INVALID_FILE_ATTRIBUTES) continue;
            const HWND principal = Principal();
            const DWORD thread = principal ? GetWindowThreadProcessId(principal, nullptr) : 0;
            // Janela do Premiere aberta por cima: o comando iria para ela, ou para lugar nenhum.
            if (!thread || !IsWindowEnabled(principal) || !Focar(AbaDaTimeline(thread), thread)) continue;
            const DWORD vez = g_vez();
            if (id && (GetMenuState(GetMenu(principal), id, MF_BYCOMMAND) == (UINT)-1 || !PostMessageW(principal, WM_COMMAND, id, 0))) continue;
            // Só o Copiar tem fim que se veja. Clipe demais demora: enquanto o agente quiser, espera.
            for (int i = 0; id == kCopiar && g_vez() == vez && i < 3000; i++) {
                if (WaitForSingleObject(g_parar, 10) == WAIT_OBJECT_0 || GetFileAttributesW(pedido.c_str()) == INVALID_FILE_ATTRIBUTES) break;
            }
            if (id != kCopiar || g_vez() != vez) DeleteFileW(pedido.c_str());
        }
    }
    FindCloseChangeNotification(olho);
    return 0;
}

// O clipe clicado está desligado? No menu dele, "Ativar" vem sem a marca. O script do 2020 não sabe responder isto.
static bool Desligado(HMENU m) {
    for (int i = 0; i < GetMenuItemCount(m); i++) {
        wchar_t t[256];
        if (GetMenuStringW(m, i, t, 256, MF_BYPOSITION) <= 0) continue;
        const std::wstring s = Limpo(t);
        for (const auto& v : g_ativar) if (s == v) return !(GetMenuState(m, i, MF_BYPOSITION) & (MF_CHECKED | MF_GRAYED | MF_DISABLED));
    }
    return false;
}
static void Pedir(bool desligado) {
    const std::wstring d = Pasta();
    if (d.empty()) return;
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    HANDLE f = CreateFileW((d + L"\\pedidos\\desfazer-nest-" + Pid() + L"-" + std::to_wstring(GetTickCount64())).c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    DWORD n = 0;
    if (desligado) WriteFile(f, "desligado", 9, &n, nullptr);
    CloseHandle(f);
}

// Posição logo depois de "Aninhar...", ou -1 em qualquer outro menu.
static int OndeEntra(HMENU m) {
    const int n = GetMenuItemCount(m);
    if (n < 5 || n > 80) return -1;
    for (int i = 0; i < n; i++) {
        wchar_t t[256];
        if (GetMenuStringW(m, i, t, 256, MF_BYPOSITION) <= 0) continue;
        const std::wstring s = Limpo(t);
        for (const auto& v : g_aninhar) {
            if (s == v) return i + 1;
        }
    }
    return -1;
}

template <typename F>
static BOOL Mostrar(HMENU menu, UINT flags, HWND dono, F original) {
    const int pos = OndeEntra(menu);
    if (pos < 0 || GetMenuState(menu, kComando, MF_BYCOMMAND) != (UINT)-1) return original(flags);
    MENUINFO info = {sizeof(info), MIM_STYLE, 0, 0, nullptr, 0, 0};
    GetMenuInfo(menu, &info);
    const bool devolve = flags & TPM_RETURNCMD;
    // Quem recebe o comando por posição, ou não quer aviso, leria o nosso item como outro.
    if (!devolve && ((info.dwStyle & MNS_NOTIFYBYPOS) || (flags & TPM_NONOTIFY))) return original(flags);
    MENUITEMINFOW item = {};
    item.cbSize = sizeof(item);
    item.fMask = MIIM_ID | MIIM_STRING | MIIM_FTYPE;
    item.wID = kComando;
    item.dwTypeData = const_cast<wchar_t*>(fala::em(L"Unnest", L"Desfazer nest", L"Deshacer anidamiento"));
    if (!InsertMenuItemW(menu, pos, TRUE, &item)) return original(flags);
    // O clique direito acabou de dar o foco à timeline.
    if (const HWND foco = GetFocus(); EAba(foco)) g_lugar = GetParent(foco);
    SetLastError(0);
    const BOOL escolhido = original(flags | TPM_RETURNCMD);
    const DWORD erro = GetLastError();
    DeleteMenu(menu, kComando, MF_BYCOMMAND);
    if ((UINT)escolhido == kComando) {
        Pedir(Desligado(menu));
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
    if (g_aninhar.empty()) {
        Wh_Log(L"menu do clipe não encontrado nos dicionários");
        return FALSE;
    }
    if (!WindhawkUtils::SetFunctionHook(TrackPopupMenu, TrackPopupMenu_Hook, &TrackPopupMenu_Original) ||
        !WindhawkUtils::SetFunctionHook(TrackPopupMenuEx, TrackPopupMenuEx_Hook, &TrackPopupMenuEx_Original)) return FALSE;
    g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    g_linha = CreateThread(nullptr, 0, Atender, nullptr, 0, nullptr);
    return TRUE;
}
void Wh_ModUninit() {
    if (g_parar) SetEvent(g_parar);
    if (g_linha) {
        WaitForSingleObject(g_linha, INFINITE);
        CloseHandle(g_linha);
    }
    if (g_parar) CloseHandle(g_parar);
    g_linha = g_parar = nullptr;
}
