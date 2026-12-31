// O item do menu, a leitura do resultado e a janela, desenhada numa imagem: nada aparece na tela.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)
static void salvar(const Conta& c, const std::wstring& f, float e, int sobre) {
    using namespace Gdiplus;
    gdi();
    Bitmap b((int)(kLargo * e), (int)(altura(c) * e), PixelFormat32bppRGB);
    { Graphics g(&b); HDC d = g.GetHDC(); desenhar(d, c, e, sobre, false); g.ReleaseHDC(d); }
    UINT n = 0, t = 0; GetImageEncodersSize(&n, &t); std::vector<char> v(t); auto* k = (ImageCodecInfo*)v.data(); GetImageEncoders(n, t, k);
    for (UINT i = 0; i < n; i++) if (!wcscmp(k[i].MimeType, L"image/png")) CONFERE(b.Save(f.c_str(), &k[i].Clsid, nullptr) == Ok);
}
int main(int n, char** a) {
    const std::wstring sai = n > 1 ? menu::largo(a[1], strlen(a[1])) : L".";
    SetEnvironmentVariableW(L"LOCALAPPDATA", sai.c_str());
    menu::g_idioma = menu::kPortugues;
    Conta c;
    CONFERE(ler("medindo|3|24\n", c) && c.estado == Conta::kMedindo && c.feitos == 3 && c.total == 24);
    salvar(c, sai + L"\\medindo.png", 1.5f, -1);
    CONFERE(!ler("pronto|x", c) && !ler("", c) && !ler("outra|1\n", c) && c.total == 24);  // pela metade: fica o que havia
    CONFERE(ler("erro|Pare o v\xC3\xAD""deo para medir\n", c) && c.estado == Conta::kErro && c.texto == L"Pare o v\u00eddeo para medir");
    salvar(c, sai + L"\\erro.png", 1.5f, -1);
    CONFERE(ler("pronto|Quadro mais lento: 412 ms. Mais leve: 38 ms\nc|0|210|1000|3|entrevista_camera_principal_final.mp4|Warp Stabilizer e v\xC3\xAD""deo 4K\nc|1|96|457|2|Abertura|nest e Lumetri Color\nc|2|41|195|5|fundo.png|imagem 8K\nc|3|9|43|1|b-roll|v\xC3\xAD""deo\nc|quebrada\ne|52|1|Warp Stabilizer\ne|14|12|Lumetri Color\n", c));
    CONFERE(c.clipes.size() == 4 && c.efeitos.size() == 2 && c.clipes[1].faixa == 2 && c.clipes[1].ms == 96 && c.efeitos[1].vezes == 12);
    salvar(c, sai + L"\\pronto.png", 1.5f, 1);
    menu::g_idioma = menu::kIngles; salvar(c, sai + L"\\pronto-en.png", 1.5f, 1); menu::g_idioma = menu::kPortugues;
    CONFERE(linhaDe(c, 50, kTopo + 27) == 0 && linhaDe(c, 50, kTopo + 26 + 3 * kLinha + 5) == 3 && linhaDe(c, 50, kTopo + 26 + 4 * kLinha + 1) == -1 && linhaDe(c, 50, 10) == -1 && noFechar(kLargo - 5, 5) && !noFechar(20, 5));

    menu::g_aninhar = {{L"Aninhar...", menu::kPortugues}};
    HMENU m = CreatePopupMenu();
    for (auto t : {L"Recortar", L"Copiar", L"&Aninhar...", L"Ativar", L"Renomear"}) AppendMenuW(m, MF_STRING, 100 + GetMenuItemCount(m), t);
    wchar_t t[80] = L"";
    CONFERE(mostrar(m, TPM_RETURNCMD, nullptr, [&](UINT) -> BOOL { GetMenuStringW(m, 3, t, 80, MF_BYPOSITION); return 103; }) == 103 && !wcscmp(t, L"Raio-X do peso") && GetMenuItemCount(m) == 5 && !g_janela);
    DestroyMenu(m);

    // A janela de verdade, fora da tela: o clique pede o clipe, o X fecha e manda parar.
    const HWND dono = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, L"Static", L"", WS_POPUP, -3000, -3000, 10, 10, nullptr, nullptr, nullptr, nullptr);
    auto pedidos = [&] { std::vector<std::wstring> r; WIN32_FIND_DATAW x; HANDLE h = FindFirstFileW((menu::dados() + L"\\pedidos\\raiox-*").c_str(), &x); if (h != INVALID_HANDLE_VALUE) { do { r.push_back(x.cFileName); DeleteFileW((menu::dados() + L"\\pedidos\\" + x.cFileName).c_str()); } while (FindNextFileW(h, &x)); FindClose(h); } return r; };
    pedidos();
    WNDCLASSW k{}; const std::wstring nome = classe(); k.hInstance = eu(); k.lpfnWndProc = proc; k.lpszClassName = nome.c_str(); RegisterClassW(&k);
    g_janela = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, nome.c_str(), L"", WS_POPUP, -3000, -3000, 100, 100, dono, nullptr, eu(), nullptr);
    CONFERE(g_janela);
    g_conta = c;
    const float e = escala();
    SendMessageW(g_janela, WM_LBUTTONUP, 0, MAKELPARAM((int)(60 * e), (int)((kTopo + 26 + 2 * kLinha + 9) * e)));
    { const auto p = pedidos(); CONFERE(p.size() == 1 && p[0].starts_with(L"raiox-ir-")); }
    if (FILE* f = _wfopen(arquivo().c_str(), L"wb")) { fputs("medindo|5|9\n", f); fclose(f); }
    SendMessageW(g_janela, WM_TIMER, 1, 0); CONFERE(g_conta.feitos == 5);
    SendMessageW(g_janela, WM_LBUTTONUP, 0, MAKELPARAM((int)((kLargo - 10) * e), (int)(10 * e)));
    { const auto p = pedidos(); CONFERE(!g_janela && p.size() == 1 && p[0].starts_with(L"raiox-parar-") && GetFileAttributesW(arquivo().c_str()) == INVALID_FILE_ATTRIBUTES); }
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
