// O menu do clipe, com um TrackPopupMenu de mentira: nada aparece na tela.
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
static std::vector<std::wstring> pedidos(const std::wstring& d) {
    std::vector<std::wstring> r;
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"\\pedidos\\*-*").c_str(), &a);
    if (h != INVALID_HANDLE_VALUE) { do { r.push_back(a.cFileName); DeleteFileW((d + L"\\pedidos\\" + a.cFileName).c_str()); } while (FindNextFileW(h, &a)); FindClose(h); }
    return r;
}
int main() {
    wchar_t t[600]; GetTempPathW(600, t);
    std::wstring base = std::wstring(t) + L"th-null-ajuste-" + std::to_wstring(GetCurrentProcessId());
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
    const std::wstring d = dados(); CreateDirectoryW(d.c_str(), nullptr);

    // o dicionário: só os menus com vídeo, e o idioma escolhe os nomes
    const std::wstring dic = base + L"\\z.dat";
    { FILE* f = _wfopen(dic.c_str(), L"wb"); fputs("\"$$$/Menu/5500/Nest=&Aninhar...\"\n\"$$$/Menu/5501/Nest=SoAudio...\"\n\"$$$/Menu/5502/Nest=&Aninhar...\"\n", f); fclose(f); }
    lerIdioma(dic, L"pt_BR"); lerIdioma(base + L"\\nao-existe", L"xx");
    CONFERE(g_aninhar.size() == 2 && g_aninhar[0] == L"Aninhar..." && std::wstring(g_nomes[kNull]) == L"Criar null de controle");

    HMENU m = CreatePopupMenu();
    for (auto n : {L"Recortar", L"Copiar", L"&Aninhar...\tCtrl+G", L"Ativar", L"Renomear", L"Propriedades"}) AppendMenuW(m, MF_STRING, 100 + GetMenuItemCount(m), n);
    const auto antes = itens(m);
    std::vector<std::wstring> vistos; UINT flagsVistas = 0, responde = 0;
    auto falso = [&](UINT f) -> BOOL { vistos = itens(m); flagsVistas = f; return responde; };

    // sem nada pausado: dois itens depois de Aninhar, e o menu volta ao que era
    CONFERE(mostrar(m, TPM_RETURNCMD, nullptr, falso) == 0 && vistos.size() == 8 && vistos[3] == L"Criar null de controle" && vistos[4] == L"Pausar camadas de ajuste" && itens(m) == antes && pedidos(d).empty());
    // o comando do Premiere passa intacto; o nosso vira pedido e o Premiere não vê nada
    responde = 103; CONFERE(mostrar(m, TPM_RETURNCMD, nullptr, falso) == 103 && pedidos(d).empty());
    responde = kComando + kNull; CONFERE(mostrar(m, TPM_RETURNCMD, nullptr, falso) == 0);
    { auto p = pedidos(d); CONFERE(p.size() == 1 && p[0].starts_with(L"criar-null-" + std::to_wstring(GetCurrentProcessId()) + L"-")); }
    responde = kComando + kPausar; CONFERE(mostrar(m, 0, nullptr, falso) == TRUE && (flagsVistas & TPM_RETURNCMD));
    { auto p = pedidos(d); CONFERE(p.size() == 1 && p[0].starts_with(L"pausar-ajuste-")); }
    // com camadas pausadas aparece o Religar, com a conta
    { FILE* f = _wfopen((d + L"\\pausadas-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str(), L"wb"); fputs("3", f); fclose(f); }
    responde = kComando + kReligar; mostrar(m, TPM_RETURNCMD, nullptr, falso); CONFERE(vistos.size() == 9 && vistos[5] == L"Religar camadas de ajuste (3)" && itens(m) == antes);
    { auto p = pedidos(d); CONFERE(p.size() == 1 && p[0].starts_with(L"religar-ajuste-")); }
    // o caminho de um gancho para o outro (TrackPopupMenu chama o Ex) não repete os itens
    responde = 0; mostrar(m, TPM_RETURNCMD, nullptr, [&](UINT f) { return mostrar(m, f, nullptr, falso); }); CONFERE(vistos.size() == 9 && itens(m) == antes);
    // menu de áudio, de outro painel, e quem lê por posição: nada muda
    ModifyMenuW(m, 2, MF_BYPOSITION | MF_STRING, 102, L"SoAudio..."); mostrar(m, TPM_RETURNCMD, nullptr, falso); CONFERE(vistos.size() == 6);
    ModifyMenuW(m, 2, MF_BYPOSITION | MF_STRING, 102, L"Aninhar..."); mostrar(m, TPM_NONOTIFY, nullptr, falso); CONFERE(vistos.size() == 6);
    DestroyMenu(m);

    DeleteFileW((d + L"\\pausadas-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str()); DeleteFileW(dic.c_str());
    RemoveDirectoryW((d + L"\\pedidos").c_str()); RemoveDirectoryW(d.c_str()); RemoveDirectoryW(base.c_str());
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
