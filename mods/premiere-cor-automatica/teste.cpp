// O menu do clipe e o das etiquetas, com um TrackPopupMenu de mentira: nada aparece na tela.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#undef Wh_Log
#define Wh_Log(...) ((void)0)  // sem motor, não há onde escrever
#include "mod.cpp"
#include <stdio.h>
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)
static std::vector<std::wstring> itens(HMENU m) {
    std::vector<std::wstring> r;
    for (int i = 0; i < GetMenuItemCount(m); i++) { wchar_t t[200] = L""; GetMenuStringW(m, i, t, 200, MF_BYPOSITION); r.push_back(t); }
    return r;
}
static std::vector<std::wstring> pedidos(const std::wstring& d) {
    std::vector<std::wstring> r;
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"\\pedidos\\*-*").c_str(), &a);
    if (h != INVALID_HANDLE_VALUE) { do { r.push_back(a.cFileName); DeleteFileW((d + L"\\pedidos\\" + a.cFileName).c_str()); } while (FindNextFileW(h, &a)); FindClose(h); }
    return r;
}
static HMENU etiquetas(int cores, bool linha, UINT id = 13124) {
    HMENU s = CreatePopupMenu();
    AppendMenuW(s, MF_STRING, 11320, L"Grupo");
    if (linha) AppendMenuW(s, MF_SEPARATOR, 0, nullptr);
    for (int i = 0; i < cores; i++) AppendMenuW(s, MF_STRING, id + i, L"cor");
    AppendMenuW(s, MF_STRING, 11359, L"Etiquetas...");
    return s;
}
static HMENU principal(HMENU sub) {
    HMENU raiz = CreateMenu(), editar = CreatePopupMenu();
    for (int i = 0; i < 40; i++) AppendMenuW(editar, MF_STRING, 500 + i, L"outro");
    AppendMenuW(editar, MF_POPUP, (UINT_PTR)sub, L"Etiqueta");
    AppendMenuW(raiz, MF_POPUP, (UINT_PTR)editar, L"Editar");
    return raiz;
}
static std::vector<UINT> g_veio;
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_COMMAND) { g_veio.push_back((UINT)w); return 0; }
    return DefWindowProcW(h, m, w, l);
}
static void andar(int ms) { for (ULONGLONG t = GetTickCount64(); GetTickCount64() - t < (ULONGLONG)ms; Sleep(2)) { MSG m; while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m); } }
static void dizer(const char* t) { FILE* f = _wfopen(recado().c_str(), L"wb"); fputs(t, f); fclose(f); }

int main() {
    wchar_t t[600]; GetTempPathW(600, t);
    std::wstring base = std::wstring(t) + L"th-cor-" + std::to_wstring(GetCurrentProcessId());
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
    const std::wstring d = dados(); CreateDirectoryW(d.c_str(), nullptr);
    const std::wstring dic = base + L"\\z.dat";
    { FILE* f = _wfopen(dic.c_str(), L"wb"); fputs("\"$$$/Menu/5500/Nest=&Aninhar...\"\n\"$$$/Menu/5501/Nest=&Aninhar...\"\n\"$$$/Menu/5502/Nest=&Aninhar...\"\n", f); fclose(f); }
    fala::g_lingua = fala::kPortugues; lerIdioma(dic);
    CONFERE(g_aninhar.size() == 3 && std::wstring(fala::em(L"Color by Type", L"Colorir por tipo", L"Colorear por tipo")) == L"Colorir por tipo");

    // as dezesseis cores são achadas pelo formato, em qualquer idioma
    { HMENU m = principal(etiquetas(16, true)); CONFERE(primeiraCor(m) == 13124); DestroyMenu(m); }
    { HMENU m = principal(etiquetas(15, true)); CONFERE(primeiraCor(m) == 0); DestroyMenu(m); }
    { HMENU m = principal(etiquetas(17, true)); CONFERE(primeiraCor(m) == 0); DestroyMenu(m); }
    { HMENU m = principal(etiquetas(16, false)); CONFERE(primeiraCor(m) == 0); DestroyMenu(m); }
    CONFERE(primeiraCor(nullptr) == 0);

    HMENU m = CreatePopupMenu();
    for (auto n : {L"Recortar", L"Copiar", L"&Aninhar...\tCtrl+G", L"Ativar", L"Renomear", L"Propriedades"}) AppendMenuW(m, MF_STRING, 100 + GetMenuItemCount(m), n);
    const auto antes = itens(m);
    std::vector<std::wstring> vistos; UINT responde = 0;
    auto falso = [&](UINT) -> BOOL { vistos = itens(m); return responde; };
    WNDCLASSW k{}; k.lpfnWndProc = proc; k.lpszClassName = L"ThCorTeste"; RegisterClassW(&k);
    HWND j = CreateWindowExW(0, L"ThCorTeste", L"", WS_OVERLAPPEDWINDOW, 0, 0, 100, 100, nullptr, principal(etiquetas(16, true)), nullptr, nullptr);
    HWND solto = CreateWindowExW(0, L"ThCorTeste", L"", WS_POPUP, 0, 0, 10, 10, j, nullptr, nullptr, nullptr);

    CONFERE(mostrar(m, TPM_RETURNCMD, j, falso) == 0 && vistos.size() == 7 && vistos[3] == L"Colorir por tipo" && itens(m) == antes && pedidos(d).empty());
    responde = 103; CONFERE(mostrar(m, TPM_RETURNCMD, j, falso) == 103 && pedidos(d).empty());
    // do pedido à cor, num painel solto: cada recado vira um comando só, e o fim encerra a escuta
    responde = kComando; CONFERE(mostrar(m, TPM_RETURNCMD, solto, falso) == 0);
    { auto p = pedidos(d); CONFERE(p.size() == 1 && p[0].starts_with(L"cor-tipo-" + std::to_wstring(GetCurrentProcessId()) + L"-")); }
    dizer("1 6\n"); andar(150); CONFERE(g_veio == std::vector<UINT>{13130});
    { auto p = pedidos(d); CONFERE(p.size() == 1 && p[0].starts_with(L"cor-feita-")); }
    dizer("2 0\n"); andar(150); CONFERE(g_veio.size() == 2 && g_veio[1] == 13124); pedidos(d);
    CONFERE(g_escutando); dizer("3 -1\n"); andar(150); CONFERE(!g_escutando && g_veio.size() == 2 && g_emVoo == 0 && GetFileAttributesW(recado().c_str()) == INVALID_FILE_ATTRIBUTES);
    // cor que não existe não vira comando nenhum
    mostrar(m, TPM_RETURNCMD, j, falso); pedidos(d); dizer("4 99\n"); andar(150); CONFERE(!g_escutando && g_veio.size() == 2);
    // sem o menu das etiquetas, nada é pedido
    SetMenu(j, nullptr); mostrar(m, TPM_RETURNCMD, j, falso); CONFERE(!g_escutando && pedidos(d).empty());
    DestroyMenu(m);
    DeleteFileW(dic.c_str()); RemoveDirectoryW((d + L"\\pedidos").c_str()); RemoveDirectoryW(d.c_str()); RemoveDirectoryW(base.c_str());
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
