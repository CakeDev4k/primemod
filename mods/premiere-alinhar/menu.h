// Itens nossos no botão direito do clipe da timeline, logo depois de "Aninhar...", e os pedidos ao agente.
// Usado por "Alinhar e distribuir" e "Raio-X do peso": as cópias são iguais, e um teste confere.
#pragma once
#include "../../nativo/compat/fala.h"
#include <windows.h>
#include <atomic>
#include <string>
#include <vector>
namespace menu {
enum Idioma { kIngles, kPortugues, kEspanhol };
inline Idioma g_idioma = kIngles;  // o do último menu aberto. O instalador põe todos os idiomas: ter o arquivo não diz qual está em uso
// nomes: em inglês, português e espanhol. Menu em outro idioma: o que o agente deixou.
inline const wchar_t* nosso(const wchar_t* const (&nomes)[3]) { return g_idioma ? nomes[g_idioma] : fala::outra(nomes[0], nomes[1]); }
struct Aninhar { std::wstring texto; Idioma idioma; };
inline std::vector<Aninhar> g_aninhar;  // "Nest...", em cada idioma instalado
inline std::atomic<bool> g_fim{false};
inline std::atomic<int> g_emVoo{0};
inline bool g_dentro = false;  // um gancho chama o outro: o item entra uma vez só. Menu é sempre da thread da tela
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

inline std::wstring largo(const char* p, size_t n) {
    std::wstring s(MultiByteToWideChar(CP_UTF8, 0, p, (int)n, nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, p, (int)n, s.data(), (int)s.size());
    return s;
}
// "&Nest...\tCtrl+X" e "Nest..." são o mesmo item.
inline std::wstring limpo(const std::wstring& s) {
    std::wstring r;
    for (wchar_t c : s) { if (c == L'\t') break; if (c != L'&') r += c; }
    return r;
}
// Os menus de clipe com vídeo: só vídeo (5500) e vídeo com áudio (5502). No de áudio nada disto serve.
inline void lerIdioma(const std::wstring& arquivo, const std::wstring& idioma) {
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
        g_aninhar.push_back({limpo(largo(&b[ini], fim - ini)), idioma.starts_with(L"pt") ? kPortugues : idioma.starts_with(L"es") ? kEspanhol : kIngles});
    }
}
inline bool lerIdiomas() {
    wchar_t exe[1024];
    const DWORD n = GetModuleFileNameW(nullptr, exe, 1024);
    if (!n || n >= 1024) return false;
    std::wstring d(exe, n);
    d.resize(d.rfind(L'\\') + 1);
    d += L"Dictionaries\\";
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return false;
    do {
        const std::wstring i = a.cFileName;
        if ((a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && i[0] != L'.') lerIdioma(d + i + L"\\zdictionary_PPRO_" + i + L".dat", i);
    } while (FindNextFileW(h, &a));
    FindClose(h);
    return !g_aninhar.empty();
}

inline std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
inline void pedir(const std::wstring& qual, const std::string& texto = "") {
    static std::atomic<int> vez{0};
    std::wstring d = dados();
    if (d.empty()) return;
    CreateDirectoryW(d.c_str(), nullptr);
    const std::wstring p = d + L"\\pedidos";
    CreateDirectoryW(p.c_str(), nullptr);
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    const std::wstring nome = L"\\" + qual + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
    // Pronto antes de ter o nome certo: o agente nunca lê pela metade.
    HANDLE f = CreateFileW((d + nome + L".novo").c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    DWORD n;
    WriteFile(f, texto.data(), (DWORD)texto.size(), &n, nullptr);
    CloseHandle(f);
    MoveFileExW((d + nome + L".novo").c_str(), (p + nome).c_str(), MOVEFILE_REPLACE_EXISTING);
}

// Logo depois de "Nest...", ou -1 em qualquer outro menu. O idioma em que ele está escrito é o do Premiere.
inline int ondeEntra(HMENU m) {
    const int n = GetMenuItemCount(m);
    if (n < 5 || n > 80) return -1;
    for (int i = 0; i < n; i++) {
        wchar_t t[256];
        if (GetMenuStringW(m, i, t, 256, MF_BYPOSITION) <= 0) continue;
        const std::wstring s = limpo(t);
        for (const auto& v : g_aninhar) if (s == v.texto) { g_idioma = v.idioma; return i + 1; }
    }
    return -1;
}
// O item é um só, em primeiro ou com submenu; os comandos dele vão de primeiro a primeiro + quantos - 1.
// por(menu, posição) o insere; fez(comando) é chamado se a pessoa escolher um nosso.
template <typename Original, typename Por, typename Fez>
BOOL mostrar(HMENU m, UINT flags, HWND dono, UINT primeiro, UINT quantos, Original original, Por por, Fez fez) {
    EmVoo v;
    const int pos = g_fim || g_dentro ? -1 : ondeEntra(m);
    if (pos < 0) return original(flags);
    MENUINFO info = {sizeof(info), MIM_STYLE, 0, 0, nullptr, 0, 0};
    GetMenuInfo(m, &info);
    const bool devolve = flags & TPM_RETURNCMD;
    // Quem recebe o comando por posição, ou não quer aviso, leria o nosso item como outro.
    if (!devolve && ((info.dwStyle & MNS_NOTIFYBYPOS) || (flags & TPM_NONOTIFY))) return original(flags);
    if (!por(m, pos)) return original(flags);
    g_dentro = true;
    SetLastError(0);
    const BOOL escolhido = original(flags | TPM_RETURNCMD);
    const DWORD erro = GetLastError();
    g_dentro = false;
    // Os outros mods já tiraram os itens deles, na ordem contrária à que puseram.
    DeleteMenu(m, pos, MF_BYPOSITION);
    if ((UINT)escolhido >= primeiro && (UINT)escolhido < primeiro + quantos) { fez((UINT)escolhido - primeiro); return devolve ? 0 : TRUE; }
    if (!devolve) {
        if (escolhido) PostMessageW(dono, WM_COMMAND, (WPARAM)(UINT)escolhido, 0);
        return escolhido || !erro ? TRUE : FALSE;
    }
    SetLastError(erro);
    return escolhido;
}
// Um menu aberto ainda usa o nosso código: aí a DLL fica até o Premiere fechar.
inline bool sair(bool livre = true) {
    for (int i = 0; i < 100 && g_emVoo; i++) Sleep(10);
    if (g_emVoo || !livre) {
        HMODULE eu;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&g_fim, &eu);
        return false;
    }
    Sleep(50);
    return true;
}
}  // namespace menu
