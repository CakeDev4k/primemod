// O menu do espaço vazio, com um TrackPopupMenu e uma timeline de mentira: nada aparece na tela.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include <stdio.h>
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)
static std::vector<std::wstring> itens(HMENU m) { std::vector<std::wstring> r; for (int i = 0; i < GetMenuItemCount(m); i++) { wchar_t t[200] = L""; GetMenuStringW(m, i, t, 200, MF_BYPOSITION); r.push_back(t); } return r; }
static UINT achar_(HMENU m, const std::wstring& nome) {
    for (int i = 0; i < GetMenuItemCount(m); i++) { wchar_t t[200] = L""; GetMenuStringW(m, i, t, 200, MF_BYPOSITION); if (HMENU s = GetSubMenu(m, i)) { if (UINT r = achar_(s, nome)) return r; } else if (t == nome) return GetMenuItemID(m, i); }
    return 0;
}
static std::wstring g_d;
static std::vector<std::string> pedidos() {
    std::vector<std::string> r;
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((g_d + L"\\pedidos\\inserir-*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return r;
    do { const std::wstring f = g_d + L"\\pedidos\\" + a.cFileName; FILE* x = _wfopen(f.c_str(), L"rb"); char b[4000]; size_t n = fread(b, 1, sizeof b, x); fclose(x); r.push_back(std::string(b, n)); DeleteFileW(f.c_str()); } while (FindNextFileW(h, &a));
    FindClose(h);
    return r;
}
static Lugar g_lugar{true, true, 1, 120, 3};
static std::wstring g_escolhe; static std::vector<std::wstring> g_vistos; static int g_aberturas = 0;
int main() {
    wchar_t t[600]; GetTempPathW(600, t);
    const std::wstring base = std::wstring(t) + L"th-inserir-" + std::to_wstring(GetCurrentProcessId());
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
    g_d = dados(); CreateDirectoryW(g_d.c_str(), nullptr); fala::g_lingua = fala::kPortugues; g_listou = true;
    medir = [](HWND, POINT, const tempo::Cena&, bool) { return g_lugar; };
    abrir = [](HMENU m, POINT, HWND) { g_aberturas++; g_vistos = itens(m); return g_escolhe.empty() ? 0u : achar_(m, g_escolhe); };

    // o que o agente deixou
    const Pronto p = separar("C 25 90000 1\n#FF8800\nU\t000f\tvídeo & som.mp4\nlixo\n\nT\t\n");
    CONFERE(p.tem && p.cena.fps == 25 && p.cena.zero == 90000 && p.cena.pula && p.cores.size() == 1 && p.usados.size() == 1);
    CONFERE(p.usados[0].valor == L"000f");
    CONFERE(!separar("").tem && !separar("C 0 0 0").tem);
    CONFERE(rotulo(L"a&b\tc") == L"a&&b c" && rotulo(std::wstring(200, L'x')).size() == 47);
    CONFERE(ehMidia(L"a.PNG") && ehMidia(L"b.c.mp3") && !ehMidia(L"a.exe") && !ehMidia(L"png"));

    { BITMAP b; HBITMAP h = amostra(L"FF8800"); GetObjectW(h, sizeof b, &b); CONFERE(((DWORD*)b.bmBits)[b.bmWidth * 5 + 5] == 0xFFFF8800 && cor::deTexto(L"FF8800") == RGB(255, 136, 0)); soltarAmostras(); CONFERE(g_amostras.empty()); }
    {   // a janela de cor, sem abrir nada
        using namespace cor;
        for (COLORREF c : {RGB(255, 136, 0), RGB(1, 2, 3), RGB(0, 0, 0), RGB(255, 255, 255), RGB(18, 52, 86), RGB(200, 10, 199)}) CONFERE(paraRgb(paraHsv(c, {})) == c && deTexto(texto(c)) == c);
        CONFERE(paraHsv(RGB(90, 90, 90), {200, 1, 1}).h == 200);
        Estado s; s.por(RGB(224, 32, 32)); s.prontas = {RGB(0, 0, 255), RGB(255, 255, 0)}; int q = -1;
        CONFERE(parteEm(s, 100, 90, q) == kNaArea && parteEm(s, 100, 212, q) == kNaBarra && parteEm(s, 80, 248, q) == kNoCampo && parteEm(s, 240, 248, q) == kNasGotas && parteEm(s, 150, 320, q) == kNoUsar && parteEm(s, 45, 280, q) == kPronta && q == 1 && parteEm(s, 50, 320, q) == kNoCancelar && parteEm(s, 2, 2, q) == cor::kNada);
        s.pega = kNaBarra; arrastar(s, 16 + 240 / 3., 0); CONFERE(std::abs(s.c.h - 120) < 1); s.pega = kNaArea; arrastar(s, 900, -50); CONFERE(s.rgb() == RGB(0, 255, 0) && s.hex == L"00FF00");
        for (wchar_t c : std::wstring(L"12g3")) letra(s, c);
        CONFERE(s.hex == L"123" && s.rgb() == RGB(0, 255, 0)); for (wchar_t c : std::wstring(L"4569")) letra(s, c);
        CONFERE(s.hex == L"123456" && s.rgb() == RGB(0x12, 0x34, 0x56)); letra(s, 8); CONFERE(s.hex == L"12345");
        colar(s, L" #ff8800\r\n"); CONFERE(s.rgb() == RGB(255, 136, 0) && s.hex == L"FF8800"); colar(s, L"texto"); CONFERE(s.hex == L"FF8800");
        if (const wchar_t* f = _wgetenv(L"TH_FOTO")) {
            using namespace Gdiplus; ULONG_PTR k; GdiplusStartupInput x; GdiplusStartup(&k, &x, nullptr); { s.e = 1.5f; s.prontas.push_back(RGB(255, 255, 255)); Bitmap b((int)(kLarg * 1.5), (int)(kAlto * 1.5)); { Graphics g(&b); HDC d = g.GetHDC(); desenhar(d, s); g.ReleaseHDC(d); } if (const wchar_t* f2 = _wgetenv(L"TH_FOTO2")) { nome::Janela n; n.e = 1.5f; Bitmap c((int)(nome::kLarg * 1.5), (int)(nome::kAlto * 1.5)); { Graphics g(&c); HDC d = g.GetHDC(); nome::desenhar(d, n); g.ReleaseHDC(d); } const CLSID p2 = {0x557cf406, 0x1a04, 0x11d3, {0x9a, 0x73, 0, 0, 0xf8, 0x1e, 0xf3, 0x2e}}; c.Save(f2, &p2, nullptr); } const CLSID png = {0x557cf406, 0x1a04, 0x11d3, {0x9a, 0x73, 0, 0, 0xf8, 0x1e, 0xf3, 0x2e}}; b.Save(f, &png, nullptr); } GdiplusShutdown(k);
        }
    }
    // baixados: só mídia, o mais novo primeiro
    const std::wstring bx = base + L"\\bx"; CreateDirectoryW(bx.c_str(), nullptr);
    for (auto n : {L"velho.png", L"novo.mp4", L"nota.txt"}) { gravar(bx + L"\\" + n, "x", 1); Sleep(30); }
    { auto l = listar(bx, 12); CONFERE(l.size() == 2 && l[0].nome == L"novo.mp4" && listar(bx, 1).size() == 1 && listar(bx + L"\\nada", 5).empty()); g_baixados = l; }

    gravar(g_d + L"\\inserir-" + std::to_wstring(GetCurrentProcessId()) + L".txt", "C 25 0 0\n#FF8800\nT\tMeu\tC:\\m.mogrt\nU\t0a\tclipe\n", 46);
    HWND h = CreateWindowW(L"STATIC", L"", 0, 0, 0, 10, 10, nullptr, nullptr, nullptr, nullptr);
    auto clica = [&] { g_clique = {h, {5, 5}, true, false}; };
    HMENU vazio = CreatePopupMenu(); AppendMenuW(vazio, MF_STRING, kExcluir, L"Excluir com ondulação");
    const auto antes = itens(vazio);
    UINT volta = 0; std::wstring quer; UINT flags = 0;
    auto falso = [&](UINT f) -> BOOL { flags = f; g_vistos = itens(vazio); return quer.empty() ? (BOOL)volta : (BOOL)achar_(vazio, quer); };

    // no buraco: os nossos embaixo do item do Premiere, e o menu volta ao que era
    clica(); volta = kExcluir;
    CONFERE(mostrar(vazio, TPM_RETURNCMD, h, falso) == (BOOL)kExcluir && g_vistos.size() == 4 && g_vistos[2] == L"Criar aqui" && g_vistos[3] == L"Importar aqui" && itens(vazio) == antes && pedidos().empty());
    struct { const wchar_t* nome; const char* o; } casos[] = {{L"Camada de ajuste", "o=ajuste\n"}, {L"Camada de ajuste no clipe de baixo", "o=ajuste\nbaixo=1\n"}, {L"Null", "o=null\n"}, {L"Preto", "o=cor\ncor=000000\n"}, {L"#FF8800", "o=cor\ncor=FF8800\n"}, {L"Texto", "o=texto\n"}, {L"clipe", "o=item\nid=0a\nnome=clipe\n"}, {L"Quadrada, 1080 x 1080", "o=sequencia\nw=1080\nh=1080\nnome=Curta\n"}};
    perguntarNome = [](HWND, const std::wstring&) { return std::wstring(L"\nnome=Curta"); };
    CONFERE(nome::limpar(L"  Meu \r\ncorte ") == L"Meu   corte" && nome::limpar(L" \t ").empty());
    for (auto& c : casos) { clica(); quer = c.nome; CONFERE(mostrar(vazio, 0, h, falso) == TRUE && (flags & TPM_RETURNCMD)); auto l = pedidos(); CONFERE(l.size() == 1 && l[0] == std::string(c.o) + "quadro=120\nfolga=3\nfaixa=1"); if (l.size() != 1 || l[0].find(c.o)) printf("  %s", c.o); }
    clica(); quer = L"novo.mp4"; mostrar(vazio, 0, h, falso); { auto l = pedidos(); CONFERE(l.size() == 1 && l[0].starts_with("o=arquivos\nf=") && l[0].find("novo.mp4\nquadro=120") != std::string::npos); }
    quer.clear(); volta = 0;

    // o do clipe é comprido, o de outro painel não veio do nosso clique, e o da legenda não tem faixa que se leia
    HMENU clipe = CreatePopupMenu(); for (int i = 0; i < 20; i++) AppendMenuW(clipe, MF_STRING, i ? 100 + i : kExcluir, L"x");
    auto conta = [&](HMENU m) { int n = 0; mostrar(m, TPM_RETURNCMD, h, [&](UINT) -> BOOL { n = GetMenuItemCount(m); return 0; }); return n; };
    clica(); CONFERE(conta(clipe) == 20);
    g_clique = {}; CONFERE(conta(vazio) == 1);
    AppendMenuW(vazio, MF_STRING, 7, L"Adicionar legenda"); g_lugar.temFaixa = false; clica(); CONFERE(conta(vazio) == 2); DeleteMenu(vazio, 7, MF_BYCOMMAND); g_lugar.temFaixa = true;
    clica(); CONFERE(mostrar(vazio, TPM_NONOTIFY, h, [&](UINT) -> BOOL { CONFERE(GetMenuItemCount(vazio) == 1); return 0; }) == 0);

    // depois do último clipe o Premiere não abre nada: o menu é só nosso, e uma vez só
    clica(); g_escolhe = L"Null"; sozinho(); CONFERE(g_aberturas == 1 && g_vistos.size() == 2 && pedidos().size() == 1);
    sozinho(); CONFERE(g_aberturas == 1);
    clica(); g_clique.abriu = true; sozinho(); CONFERE(g_aberturas == 1);
    g_lugar.temFaixa = false; clica(); sozinho(); CONFERE(g_aberturas == 1); g_lugar.temFaixa = true;
    g_escolhe.clear(); clica(); sozinho(); CONFERE(g_aberturas == 2 && pedidos().empty());
    // régua que não se lê: entra na agulha
    g_lugar.quadro = -1; g_escolhe = L"Null"; clica(); sozinho(); { auto l = pedidos(); CONFERE(l.size() == 1 && l[0].find("quadro=-1") != std::string::npos); }

    // a imagem que entra pelo script, sem passar pela tela
    g_lugar.quadro = 10; auto* c = new Colar{}; c->c.arquivos = L"C:\\a.png\nC:\\b.mp4\n"; c->onde = L"\nquadro=10"; g_emVoo++; colar(c);
    { auto l = pedidos(); CONFERE(l.size() == 1 && l[0] == "o=arquivos\nf=C:\\a.png\nf=C:\\b.mp4\nquadro=10"); }
    // o texto: o agente pede com um arquivo vazio, e o comando do Premiere vai uma vez só para a janela que tem o menu
    {
        static int mandou = 0;
        HMENU barra = CreateMenu(); AppendMenuW(barra, MF_STRING, kTexto, L"Text");
        HWND j = CreateWindowExW(0, L"STATIC", L"", WS_OVERLAPPED, 0, 0, 10, 10, nullptr, nullptr, nullptr, nullptr); SetMenu(j, barra);
        SetWindowLongPtrW(j, GWLP_WNDPROC, (LONG_PTR)(WNDPROC)[](HWND w, UINT m, WPARAM a, LPARAM b) -> LRESULT { if (m == WM_COMMAND && a == kTexto) mandou++; return DefWindowProcW(w, m, a, b); });
        const std::wstring f = g_d + L"\\inserir-" + std::to_wstring(GetCurrentProcessId()) + L"-texto.fazer";
        CONFERE(g_emVoo == 1); g_texto.h = j;
        auto roda = [](DWORD ms) { MSG m; for (const DWORD a = GetTickCount(); GetTickCount() - a < ms; Sleep(5)) while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m); };
        roda(100); CONFERE(mandou == 0 && g_emVoo == 1);
        gravar(f, "", 0); roda(200); CONFERE(mandou == 1 && GetFileAttributesW(f.c_str()) == INVALID_FILE_ATTRIBUTES);
        DestroyWindow(j);
    }
    CONFERE(g_emVoo == 0);
    DestroyMenu(vazio); DestroyMenu(clipe);
    std::wstring apaga = base + L'\0'; SHFILEOPSTRUCTW op = {}; op.wFunc = FO_DELETE; op.pFrom = apaga.c_str(); op.fFlags = FOF_NO_UI; SHFileOperationW(&op);
    printf(g_erros ? "%d erro(s)\n" : "tudo certo\n", g_erros);
    return g_erros != 0;
}
