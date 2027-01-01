// O menu do clipe, com um TrackPopupMenu de mentira: nada aparece na tela.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include <stdio.h>
// O mod Menus arruma o menu depois de nós, e esconde o que está apagado. O nome muda porque aqui já há uma função "itens".
#define itens doMenus
#include "../premiere-menus/itens.h"
#undef itens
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
// Um Premiere 2020 de mentira: a marca do "Ativar" só fica certa quando o menu vai abrir, e o comando troca o clipe.
static HWND g_falsa = nullptr; static bool g_ligado = true, g_travado = false; static int g_trocas = 0;
static LRESULT CALLBACK janelaFalsa(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_INITMENUPOPUP && GetMenuItemID((HMENU)w, 1) == 777) { CONFERE(LOWORD(l) == 1); CheckMenuItem((HMENU)w, 777, g_ligado ? MF_CHECKED : MF_UNCHECKED); EnableMenuItem((HMENU)w, 777, g_travado ? MF_GRAYED : MF_ENABLED); return 0; }
    if (m == WM_COMMAND && LOWORD(w) == 777) { g_ligado = !g_ligado; g_trocas++; return 0; }
    return DefWindowProcW(h, m, w, l);
}
static bool existe(const std::wstring& f) { return GetFileAttributesW(f.c_str()) != INVALID_FILE_ATTRIBUTES; }
static void vazio(const std::wstring& f) { CloseHandle(CreateFileW(f.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr)); }
int main() {
    wchar_t t[600]; GetTempPathW(600, t);
    std::wstring base = std::wstring(t) + L"th-null-ajuste-" + std::to_wstring(GetCurrentProcessId());
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
    const std::wstring d = dados(); CreateDirectoryW(d.c_str(), nullptr);

    // o dicionário: só os menus com vídeo, e o idioma escolhe os nomes
    const std::wstring dic = base + L"\\z.dat";
    { FILE* f = _wfopen(dic.c_str(), L"wb"); fputs("\"$$$/Menu/5500/Nest=&Aninhar...\"\n\"$$$/Menu/5501/Nest=SoAudio...\"\n\"$$$/Menu/5502/Nest=&Aninhar...\"\n\"$$$/Menu/5500/Enable=At&ivar\"\n", f); fclose(f); }
    lerIdioma(dic); lerIdioma(base + L"\\nao-existe");
    CONFERE(g_aninhar.size() == 2 && g_aninhar[0] == L"Aninhar..." );
    fala::g_lingua = fala::kIngles; CONFERE(std::wstring(nomeDo(kNull)) == L"Create Control Null");
    fala::g_lingua = fala::kEspanhol; CONFERE(std::wstring(nomeDo(kPausar)) == L"Pausar capas de ajuste");
    fala::g_lingua = fala::kPortugues; CONFERE(std::wstring(nomeDo(kNull)) == L"Criar null de controle");

    HMENU m = CreatePopupMenu();
    for (auto n : {L"Recortar", L"Copiar", L"&Aninhar...\tCtrl+G", L"Ativar", L"Renomear", L"Propriedades"}) AppendMenuW(m, MF_STRING, 100 + GetMenuItemCount(m), n);
    const auto antes = itens(m);
    std::vector<std::wstring> vistos; UINT flagsVistas = 0, responde = 0, estadoNull = 0;
    auto falso = [&](UINT f) -> BOOL { vistos = itens(m); flagsVistas = f; estadoNull = GetMenuState(m, kComando + kNull, MF_BYCOMMAND); return responde; };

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
    // Antes do 25.6 o null não tem como funcionar. O item fica e diz de que versão precisa: sumindo calado, parecia defeito (relato do 22.6.2).
    for (const int v : {1409, 2206, 2505}) {
        const auto era = itens(m); g_versao = v; responde = 0; mostrar(m, TPM_RETURNCMD, nullptr, falso);
        CONFERE(vistos.size() == 9 && vistos[3] == L"Criar null de controle\tPremiere 25.6+" && vistos[4] == L"Pausar camadas de ajuste" && vistos[5] == L"Religar camadas de ajuste (3)" && itens(m) == era);
        CONFERE(estadoNull != (UINT)-1 && !(estadoNull & (MF_GRAYED | MF_DISABLED)));
        // o clique vai para o agente, que responde com o motivo
        responde = kComando + kNull; mostrar(m, TPM_RETURNCMD, nullptr, falso); { auto p = pedidos(d); CONFERE(p.size() == 1 && p[0].starts_with(L"criar-null-")); }
    }
    responde = 0;
    for (const int v : {2506, 2700, 0}) { g_versao = v; mostrar(m, TPM_RETURNCMD, nullptr, falso); CONFERE(vistos.size() == 9 && vistos[3] == L"Criar null de controle"); }
    // Com o mod Menus como vem de fábrica (resumido, escondendo os apagados), ele continua à vista, no grupo PrimeMod.
    {
        doMenus::lerIdioma("\"$$$/Menu/5500/Nest=&Aninhar...\"\n\"$$$/Menu/5500/Copy=Copiar\"\n", L"pt_BR"); doMenus::nossos();
        HMENU g = CreatePopupMenu();
        for (auto n : {L"Recortar", L"Copiar", L"&Aninhar...\tCtrl+G", L"Ativar", L"Renomear", L"Propriedades"}) AppendMenuW(g, MF_STRING, 200 + GetMenuItemCount(g), n);
        for (int i = 0; i < 8; i++) AppendMenuW(g, MF_STRING | MF_GRAYED, 220 + i, (L"Apagado " + std::to_wstring(i)).c_str());
        int grupo = -1, apagados = 0;
        g_versao = 2206; mostrar(g, TPM_RETURNCMD, nullptr, [&](UINT) -> BOOL {
            const auto todos = doMenus::ler(g);
            auto anda = [&](auto&& eu, const std::vector<doMenus::No>& v) -> void { for (const auto& x : v) { if (x.item && x.item->i.wID == kComando + kNull) grupo = x.grupo; if (x.item && x.item->apagado()) apagados++; eu(eu, x.dentro); } };
            anda(anda, doMenus::arrumar(todos, L"resumo", true)); return 0; });
        CONFERE(grupo == doMenus::kMods && !apagados); g_versao = 0; DestroyMenu(g);
    }
    DestroyMenu(m);

    // Premiere 2020: o "Ativar" do menu Clipe, lido e trocado sem nada na tela
    CONFERE(g_ativar.size() == 1 && g_ativar[0] == L"Ativar" && !acharAtivar(nullptr).id && verAtivar({}) == 'x');
    WNDCLASSW cl = {}; cl.lpfnWndProc = janelaFalsa; cl.hInstance = GetModuleHandleW(nullptr); cl.lpszClassName = L"NullAjusteTeste"; RegisterClassW(&cl);
    const HMENU barra = CreateMenu(), arq = CreatePopupMenu(), clipe = CreatePopupMenu();
    AppendMenuW(arq, MF_STRING, 1, L"Abrir"); AppendMenuW(clipe, MF_STRING, 776, L"Renomear"); AppendMenuW(clipe, MF_STRING, 777, L"&Ativar\tShift+E"); AppendMenuW(barra, MF_POPUP, (UINT_PTR)arq, L"Arquivo"); AppendMenuW(barra, MF_POPUP, (UINT_PTR)clipe, L"Clipe");
    g_falsa = CreateWindowExW(WS_EX_TOOLWINDOW, L"NullAjusteTeste", L"t", WS_OVERLAPPEDWINDOW, 0, 0, 10, 10, nullptr, barra, cl.hInstance, nullptr);
    const std::wstring base2 = d + L"\\null-ajuste-" + std::to_wstring(GetCurrentProcessId()), pv = base2 + L"-ver.fazer", pt = base2 + L"-trocar.fazer";
    auto ver = [&] { vazio(pv); atenderPedidos([] { return g_falsa; }); char c = '?'; if (FILE* f = _wfopen((base2 + L".txt").c_str(), L"rb")) { c = (char)fgetc(f); fclose(f); } CONFERE(!existe(pv)); return c; };
    CONFERE(ver() == '1'); g_ligado = false; CONFERE(ver() == '0'); g_travado = true; CONFERE(ver() == 'x'); g_travado = false;
    vazio(pt); atenderPedidos([] { return g_falsa; }); for (MSG q; PeekMessageW(&q, nullptr, 0, 0, PM_REMOVE);) DispatchMessageW(&q); CONFERE(!existe(pt) && g_trocas == 1 && ver() == '1');
    // com uma janela por cima, nada é mandado e o pedido fica
    EnableWindow(g_falsa, FALSE); vazio(pt); atenderPedidos([] { return g_falsa; }); CONFERE(existe(pt) && g_trocas == 1); DeleteFileW(pt.c_str()); EnableWindow(g_falsa, TRUE);
    // o Menus desenha os itens: sem texto, vale o número, e só o dele
    auto desenhado = [&](UINT id) { DeleteMenu(clipe, 1, MF_BYPOSITION); AppendMenuW(clipe, MF_OWNERDRAW, id, nullptr); }; desenhado(777); CONFERE(!acharAtivar(g_falsa).id); desenhado(kAtivar); CONFERE(acharAtivar(g_falsa).id == kAtivar);
    DestroyWindow(g_falsa); DeleteFileW((base2 + L".txt").c_str());

    DeleteFileW((d + L"\\pausadas-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str()); DeleteFileW(dic.c_str());
    RemoveDirectoryW((d + L"\\pedidos").c_str()); RemoveDirectoryW(d.c_str()); RemoveDirectoryW(base.c_str());
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
