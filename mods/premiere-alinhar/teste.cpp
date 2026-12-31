// O submenu no menu do clipe, com um TrackPopupMenu de mentira: nada aparece na tela.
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
// "pedido=texto" de cada um, e apaga.
static std::vector<std::string> pedidos(const std::wstring& d) {
    std::vector<std::string> r;
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"\\pedidos\\*-*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return r;
    do {
        const std::wstring c = d + L"\\pedidos\\" + a.cFileName;
        char b[64]{};
        if (FILE* f = _wfopen(c.c_str(), L"rb")) { fread(b, 1, 63, f); fclose(f); }
        const std::wstring n = a.cFileName;
        r.push_back(std::string(n.begin(), n.begin() + n.find(L'-')) + "=" + b);
        DeleteFileW(c.c_str());
    } while (FindNextFileW(h, &a));
    FindClose(h);
    return r;
}
int main() {
    wchar_t t[600]; GetTempPathW(600, t);
    const std::wstring base = std::wstring(t) + L"th-alinhar-" + std::to_wstring(GetCurrentProcessId());
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
    const std::wstring d = menu::dados(), dic = base + L"\\z.dat";
    { FILE* f = _wfopen(dic.c_str(), L"wb"); fputs("\"$$$/Menu/5500/Nest=&Aninhar...\"\n\"$$$/Menu/5501/Nest=SoAudio...\"\n\"$$$/Menu/5502/Nest=&Aninhar...\"\n", f); fclose(f); }
    menu::lerIdioma(dic, L"pt_BR"); menu::lerIdioma(base + L"\\nao-existe", L"xx");
    CONFERE(menu::g_aninhar.size() == 2 && menu::g_idioma == menu::kIngles);
    // Com os três idiomas instalados, vale o do menu, e não o do último arquivo lido.
    menu::g_aninhar.push_back({L"Nest...", menu::kIngles}); menu::g_aninhar.push_back({L"Anidar...", menu::kEspanhol});
    for (auto [nest, nosso] : {std::pair{L"&Nest...\tCtrl+G", L"Align and Distribute"}, {L"Anidar...", L"Alinear y distribuir"}, {L"Aninhar...", L"Alinhar e distribuir"}, {L"Nest...", L"Align and Distribute"}}) {
        HMENU q = CreatePopupMenu(); std::vector<std::wstring> v;
        for (auto n : {L"a", L"b", nest, L"c", L"d"}) AppendMenuW(q, MF_STRING, 100 + GetMenuItemCount(q), n);
        mostrar(q, TPM_RETURNCMD, nullptr, [&](UINT) -> BOOL { v = itens(q); return 0; });
        CONFERE(v.size() == 6 && v[3] == nosso); DestroyMenu(q);
    }

    HMENU m = CreatePopupMenu();
    for (auto n : {L"Recortar", L"Copiar", L"&Aninhar...\tCtrl+G", L"Ativar", L"Renomear", L"Propriedades"}) AppendMenuW(m, MF_STRING, 100 + GetMenuItemCount(m), n);
    const auto antes = itens(m);
    std::vector<std::wstring> vistos, dentro; UINT flagsVistas = 0, responde = 0;
    auto falso = [&](UINT f) -> BOOL { vistos = itens(m); HMENU s = GetSubMenu(m, 3); dentro = s ? itens(s) : std::vector<std::wstring>{}; flagsVistas = f; return responde; };

    CONFERE(mostrar(m, TPM_RETURNCMD, nullptr, falso) == 0 && vistos.size() == 7 && vistos[3] == L"Alinhar e distribuir" && dentro.size() == 12 && dentro[0] == L"Centralizar na tela" && dentro[1].empty() && dentro[11] == L"Distribuir na vertical");
    CONFERE(itens(m) == antes && pedidos(d).empty());
    // O comando do Premiere passa intacto; cada um dos nossos vira o pedido dele.
    responde = 103; CONFERE(mostrar(m, TPM_RETURNCMD, nullptr, falso) == 103 && pedidos(d).empty());
    const char* quer[] = {"tela", "", "esq", "meio-x", "dir", "", "topo", "meio-y", "base", "", "espaco-x", "espaco-y"};
    for (int i = 0; i < 12; i++) {
        responde = kComando + i;
        CONFERE(mostrar(m, i % 2 ? TPM_RETURNCMD : 0, nullptr, falso) == (i % 2 ? 0 : TRUE) && (flagsVistas & TPM_RETURNCMD));
        const auto p = pedidos(d);
        CONFERE(*quer[i] ? p.size() == 1 && p[0] == std::string("alinhar=") + quer[i] : p.empty());
    }
    // Um gancho chama o outro: um item só. E com o item de outro mod no mesmo lugar, cada um tira o seu.
    responde = 0; mostrar(m, TPM_RETURNCMD, nullptr, [&](UINT f) { return mostrar(m, f, nullptr, falso); }); CONFERE(vistos.size() == 7 && itens(m) == antes);
    mostrar(m, TPM_RETURNCMD, nullptr, [&](UINT f) { InsertMenuW(m, 3, MF_BYPOSITION, 999, L"Outro"); falso(f); DeleteMenu(m, 999, MF_BYCOMMAND); return 0; }); CONFERE(vistos.size() == 8 && itens(m) == antes);
    // Menu de áudio, e quem não quer aviso: nada muda.
    ModifyMenuW(m, 2, MF_BYPOSITION | MF_STRING, 102, L"SoAudio..."); mostrar(m, TPM_RETURNCMD, nullptr, falso); CONFERE(vistos.size() == 6);
    ModifyMenuW(m, 2, MF_BYPOSITION | MF_STRING, 102, L"Aninhar..."); mostrar(m, TPM_NONOTIFY, nullptr, falso); CONFERE(vistos.size() == 6);
    menu::g_fim = true; mostrar(m, TPM_RETURNCMD, nullptr, falso); CONFERE(vistos.size() == 6);
    DestroyMenu(m);

    DeleteFileW(dic.c_str()); RemoveDirectoryW((d + L"\\pedidos").c_str()); RemoveDirectoryW(d.c_str()); RemoveDirectoryW(base.c_str());
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
