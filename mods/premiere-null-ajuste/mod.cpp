// "Criar null de controle", "Pausar camadas de ajuste" e "Religar" no menu do clipe da timeline.
//
// Só acrescenta os itens e deixa um arquivo de pedido; quem faz é o agente (agente.js), pela API de script.
#include "../../nativo/compat/fala.h"
#include <windhawk_utils.h>
#include <stdlib.h>
#include <string>
#include <vector>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

enum { kNull, kPausar, kReligar, kQuantos };
const wchar_t* nomeDo(int i) {
    return i == kNull ? fala::em(L"Create Control Null", L"Criar null de controle", L"Crear nulo de control")
         : i == kPausar ? fala::em(L"Pause Adjustment Layers", L"Pausar camadas de ajuste", L"Pausar capas de ajuste")
         : fala::em(L"Resume Adjustment Layers", L"Religar camadas de ajuste", L"Reactivar capas de ajuste");
}
const wchar_t* const kPedidos[kQuantos] = {L"criar-null", L"pausar-ajuste", L"religar-ajuste"};
constexpr UINT kComando = 0xE7E0;
std::vector<std::wstring> g_aninhar;  // "Nest...", em cada idioma instalado
std::vector<std::wstring> g_ativar;   // "Enable", idem
int g_versao = 0;                     // a do Premiere: 2506 é a 25.6
HANDLE g_parar = nullptr, g_linha = nullptr;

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
void lerIdioma(const std::wstring& arquivo) {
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
    }
    if (const size_t i = b.find("/Menu/5500/Enable="); i != std::string::npos) {
        const size_t ini = i + strlen("/Menu/5500/Enable="), fim = b.find('"', ini);
        if (fim != std::string::npos && fim != ini && fim - ini <= 200) g_ativar.push_back(limpo(largo(&b[ini], fim - ini)));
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

int versao() {
    wchar_t exe[1024];
    const DWORD n = GetModuleFileNameW(nullptr, exe, 1024), tam = n && n < 1024 ? GetFileVersionInfoSizeW(exe, nullptr) : 0;
    std::vector<BYTE> d(tam);
    VS_FIXEDFILEINFO* v = nullptr;
    UINT t = 0;
    return tam && GetFileVersionInfoW(exe, 0, tam, d.data()) && VerQueryValueW(d.data(), L"\\", (void**)&v, &t) && v ? HIWORD(v->dwFileVersionMS) * 100 + LOWORD(v->dwFileVersionMS) : 0;
}

// ---- No Premiere 2020 o script não lê nem muda se um clipe está ligado, e no 24.0 muda sem entrar no histórico. O "Ativar" do menu
// Clipe faz as duas coisas, para o que está escolhido na timeline, e entra no histórico: a marca dele diz se está ligado, e o comando
// troca. Quem escolhe os clipes é o agente.
constexpr UINT kAtivar = 11515;  // o número dele no 14.9 e no 24.0, para quando o mod Menus desenha os itens e o texto não se lê
struct Ativar { HWND janela = nullptr; HMENU menu = nullptr; int lugar = 0, qual = 0; UINT id = 0; };
Ativar acharAtivar(HWND janela) {
    const HMENU barra = GetMenu(janela);
    for (int i = 0; i < GetMenuItemCount(barra); i++) {
        const HMENU m = GetSubMenu(barra, i);
        for (int j = 0; m && j < GetMenuItemCount(m); j++) {
            wchar_t t[256] = L"";
            GetMenuStringW(m, j, t, 256, MF_BYPOSITION);
            const std::wstring s = limpo(t);
            const UINT id = GetMenuItemID(m, j);
            bool e = s.empty() && id == kAtivar;
            for (const auto& v : g_ativar) e = e || s == v;
            if (e && id && id != (UINT)-1) return {janela, m, i, j, id};
        }
    }
    return {};
}
HWND principal() {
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
// '1' ligado, '0' desligado, 'x' não dá para trocar (faixa travada, ou nada escolhido).
char verAtivar(const Ativar& a) {
    DWORD_PTR r;
    // O Premiere só acerta as marcas de um menu quando ele vai abrir: este é o aviso disso, e nada aparece na tela.
    if (!a.id || !SendMessageTimeoutW(a.janela, WM_INITMENUPOPUP, (WPARAM)a.menu, MAKELPARAM(a.lugar, FALSE), SMTO_ABORTIFHUNG, 3000, &r)) return 'x';
    const UINT e = GetMenuState(a.menu, a.qual, MF_BYPOSITION);
    return e == (UINT)-1 || (e & (MF_GRAYED | MF_DISABLED)) ? 'x' : e & MF_CHECKED ? '1' : '0';
}
// O agente pede com um arquivo vazio e espera ele sumir. A resposta de "ver" fica pronta antes disso.
void atenderPedidos(HWND (*qual)()) {
    const std::wstring base = dados() + L"\\null-ajuste-" + std::to_wstring(GetCurrentProcessId());
    if (const std::wstring p = base + L"-ver.fazer"; GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES) {
        const char r = verAtivar(acharAtivar(qual()));
        HANDLE f = CreateFileW((base + L".txt").c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
        DWORD n = 0;
        if (f != INVALID_HANDLE_VALUE) { WriteFile(f, &r, 1, &n, nullptr); CloseHandle(f); }
        if (n) DeleteFileW(p.c_str());
    }
    if (const std::wstring p = base + L"-trocar.fazer"; GetFileAttributesW(p.c_str()) != INVALID_FILE_ATTRIBUTES) {
        const HWND janela = qual();
        const Ativar a = acharAtivar(janela);
        // Uma janela do Premiere por cima: o comando iria para lugar nenhum. O pedido fica, e o agente desiste dele.
        if (a.id && IsWindowEnabled(janela) && PostMessageW(janela, WM_COMMAND, a.id, 0)) DeleteFileW(p.c_str());
    }
}
DWORD WINAPI Atender(void*) {
    const std::wstring d = dados();
    if (d.empty()) return 0;
    CreateDirectoryW(d.c_str(), nullptr);
    HANDLE olho = FindFirstChangeNotificationW(d.c_str(), FALSE, FILE_NOTIFY_CHANGE_FILE_NAME);
    if (olho == INVALID_HANDLE_VALUE) return 0;
    HANDLE dois[] = {g_parar, olho};
    while (WaitForMultipleObjects(2, dois, FALSE, INFINITE) == WAIT_OBJECT_0 + 1) {
        FindNextChangeNotification(olho);
        atenderPedidos(principal);
    }
    FindCloseChangeNotification(olho);
    DeleteFileW((d + L"\\null-ajuste-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str());
    return 0;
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
        std::wstring nome = nomeDo(i);
        // O null move os outros clipes pelo Parenting, que só existe do 25.6 em diante. Antes disso o item fica e diz o que falta: sumindo
        // calado, parecia defeito. O motivo vai no lugar dos atalhos, depois da tabulação: até ali o mod Menus reconhece o nome. E não vai
        // apagado porque o Menus, de fábrica, esconde os apagados; quem clicar recebe o motivo do agente.
        if (i == kNull && g_versao && g_versao < 2506) nome += L"\tPremiere 25.6+";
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
    g_versao = versao();
    lerIdiomas();
    if (g_aninhar.empty()) {
        Wh_Log(L"menu do clipe não encontrado nos dicionários");
        return FALSE;
    }
    if (!WindhawkUtils::SetFunctionHook(TrackPopupMenu, TrackPopupMenu_Hook, &TrackPopupMenu_Original) ||
        !WindhawkUtils::SetFunctionHook(TrackPopupMenuEx, TrackPopupMenuEx_Hook, &TrackPopupMenuEx_Original)) return FALSE;
    if (g_versao) {
        g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr);
        g_linha = CreateThread(nullptr, 0, Atender, nullptr, 0, nullptr);
    }
    return TRUE;
}
void Wh_ModUninit() {
    if (g_parar) SetEvent(g_parar);
    if (g_linha) { WaitForSingleObject(g_linha, INFINITE); CloseHandle(g_linha); }
    if (g_parar) CloseHandle(g_parar);
    g_linha = g_parar = nullptr;
}
