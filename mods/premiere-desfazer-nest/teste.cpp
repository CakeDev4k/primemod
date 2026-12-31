// O item no menu do clipe, com um TrackPopupMenu de mentira, e o carteiro dos comandos. Nada aparece na tela.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include <stdio.h>
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)
static std::vector<std::wstring> itens(HMENU m) {
    std::vector<std::wstring> r;
    for (int i = 0; i < GetMenuItemCount(m); i++) { wchar_t t[200] = L""; GetMenuStringW(m, i, t, 200, MF_BYPOSITION); r.push_back(t); }
    return r;
}
static std::string g_pediu;  // o que o último pedido diz
static int pedidos(const std::wstring& d) {
    int n = 0;
    g_pediu.clear();
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"\\pedidos\\desfazer-nest-" + Pid() + L"-*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return 0;
    do { n++; if (FILE* f = _wfopen((d + L"\\pedidos\\" + a.cFileName).c_str(), L"rb")) { char b[40] = {}; fread(b, 1, 39, f); fclose(f); g_pediu = b; } DeleteFileW((d + L"\\pedidos\\" + a.cFileName).c_str()); } while (FindNextFileW(h, &a));
    FindClose(h);
    return n;
}
static std::vector<UINT> g_veio;
static DWORD g_copias = 0;  // a área de transferência de verdade é da pessoa: não se mexe nela
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) { if (m == WM_COMMAND) { g_veio.push_back((UINT)w); if ((UINT)w == kCopiar) g_copias++; } return DefWindowProcW(h, m, w, l); }
static bool ate(const std::wstring& f, DWORD ms) {
    for (const DWORD t = GetTickCount(); GetTickCount() - t < ms; Sleep(5)) {
        MSG m;
        while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m);
        if (GetFileAttributesW(f.c_str()) == INVALID_FILE_ATTRIBUTES && !g_veio.empty()) return true;
    }
    return false;
}
int main() {
    wchar_t t[600]; GetTempPathW(600, t);
    const std::wstring base = std::wstring(t) + L"th-desfazer-" + Pid();
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
    const std::wstring d = Pasta(), dic = base + L"\\z.dat";
    { FILE* f = _wfopen(dic.c_str(), L"wb"); fputs("\"$$$/Menu/5500/Nest=&Aninhar...\"\n\"$$$/Menu/5501/Nest=Anidar...\"\n\"$$$/Menu/5500/Enable=Ativar\"\n", f); fclose(f); }
    LerIdioma(dic); LerIdioma(base + L"\\nao-existe"); CONFERE(g_aninhar.size() == 2);

    HMENU m = CreatePopupMenu();
    for (auto n : {L"Recortar", L"Copiar", L"&Aninhar...\tShift+A", L"Ativar", L"Renomear"}) AppendMenuW(m, MF_STRING, 100 + GetMenuItemCount(m), n);
    const auto antes = itens(m);
    std::vector<std::wstring> vistos; UINT responde = kComando;
    auto falso = [&](UINT) -> BOOL { vistos = itens(m); return responde; };
    CONFERE(Mostrar(m, TPM_RETURNCMD, nullptr, falso) == 0 && vistos.size() == 6 && vistos[3].size() && itens(m) == antes && pedidos(d) == 1);
    CONFERE(Mostrar(m, 0, nullptr, falso) == TRUE && pedidos(d) == 1);
    // "Ativar" sem a marca é clipe desligado; com a marca, ou cinza (sem clipe), não se diz nada.
    CONFERE(Mostrar(m, TPM_RETURNCMD, nullptr, falso) == 0 && pedidos(d) == 1 && g_pediu == "desligado");
    CheckMenuItem(m, 3, MF_BYPOSITION | MF_CHECKED); Mostrar(m, TPM_RETURNCMD, nullptr, falso); CONFERE(pedidos(d) == 1 && g_pediu.empty());
    CheckMenuItem(m, 3, MF_BYPOSITION | MF_UNCHECKED); EnableMenuItem(m, 3, MF_BYPOSITION | MF_GRAYED); Mostrar(m, TPM_RETURNCMD, nullptr, falso); CONFERE(pedidos(d) == 1 && g_pediu.empty()); EnableMenuItem(m, 3, MF_BYPOSITION | MF_ENABLED);
    // O comando do Premiere passa intacto, e um menu qualquer não ganha nada.
    responde = 103; CONFERE(Mostrar(m, TPM_RETURNCMD, nullptr, falso) == 103 && !pedidos(d) && itens(m) == antes);
    ModifyMenuW(m, 2, MF_BYPOSITION | MF_STRING, 102, L"Outra coisa"); Mostrar(m, TPM_RETURNCMD, nullptr, falso); CONFERE(vistos.size() == 5);
    DestroyMenu(m);

    // Uma janela com menu e duas abas, uma à mostra: o Copiar vai para a janela com o foco na aba certa.
    WNDCLASSW c = {}; c.lpfnWndProc = proc; c.lpszClassName = L"DroverLord - Teste"; c.hInstance = GetModuleHandleW(nullptr); RegisterClassW(&c);
    HMENU barra = CreateMenu(), ed = CreatePopupMenu(); AppendMenuW(ed, MF_STRING, kCopiar, L"Copy"); AppendMenuW(barra, MF_POPUP, (UINT_PTR)ed, L"Edit");
    HWND w = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, c.lpszClassName, L"", WS_POPUP, -3000, -3000, 200, 100, nullptr, barra, c.hInstance, nullptr);
    HWND lugar = CreateWindowW(c.lpszClassName, L"", WS_CHILD | WS_VISIBLE, 0, 0, 100, 50, w, nullptr, c.hInstance, nullptr);
    CreateWindowW(c.lpszClassName, L"", WS_CHILD, 0, 0, 10, 10, lugar, nullptr, c.hInstance, nullptr);
    HWND certa = CreateWindowW(c.lpszClassName, L"", WS_CHILD | WS_VISIBLE, 0, 0, 10, 10, lugar, nullptr, c.hInstance, nullptr);
    ShowWindow(w, SW_SHOWNOACTIVATE);
    g_lugar = lugar; CONFERE(AbaDaTimeline(GetCurrentThreadId()) == certa && Principal() == w);
    g_vez = []() WINAPI -> DWORD { return g_copias; };
    g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr); g_linha = CreateThread(nullptr, 0, Atender, nullptr, 0, nullptr); Sleep(150);
    auto pede = [&](const wchar_t* n) { const std::wstring f = d + L"\\desfazer-nest-" + Pid() + L"-" + n + L".fazer"; CloseHandle(CreateFileW((f + L".novo").c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr)); MoveFileW((f + L".novo").c_str(), f.c_str()); return f; };
    const std::wstring f = pede(L"copiar"); CONFERE(ate(f, 5000) && g_veio == std::vector<UINT>{kCopiar} && GetFocus() == certa);
    // Comando que o menu não tem: ninguém recebe nada.
    g_veio.clear(); CONFERE(!ate(pede(L"colar"), 800) && g_veio.empty());
    Wh_ModUninit(); CONFERE(!g_linha);
    DestroyWindow(w); DeleteFileW(dic.c_str()); RemoveDirectoryW((d + L"\\pedidos").c_str()); RemoveDirectoryW(d.c_str()); RemoveDirectoryW(base.c_str());
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
