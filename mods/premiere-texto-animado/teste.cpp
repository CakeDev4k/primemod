// O submenu no menu do clipe, com um TrackPopupMenu de mentira: nada aparece na tela.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include <windhawk_utils.h>
#include <commctrl.h>
// Quantas vezes se pergunta ao Windows por memória, quantas delas pela tabela de um objeto (caras: ela mora nas constantes do programa, uma região enorme), e quantas vezes o botão é mexido.
static int g_perguntas = 0, g_noPrograma = 0, g_postos = 0, g_refeitos = 0;
static char *g_tabelas = nullptr, *g_fimTabelas = nullptr;
static SIZE_T perguntar(const void* p, MEMORY_BASIC_INFORMATION* m, SIZE_T n) { g_perguntas++; g_noPrograma += p >= g_tabelas && p < g_fimTabelas; return VirtualQuery(p, m, n); }
// Fora da tela o Windows não devolve cor nenhuma: aqui se diz qual é a do painel e a do botão.
static COLORREF g_corPainel = CLR_INVALID, g_corBotao = CLR_INVALID; static HWND* g_qualBotao = nullptr;
static COLORREF falsoPixel(HDC d) { return g_qualBotao && WindowFromDC(d) == *g_qualBotao ? g_corBotao : g_corPainel; }
#define GetPixel(d, x, y) falsoPixel(d)
#define VirtualQuery(p, m, n) perguntar(p, m, n)
#define SetWindowPos(...) (g_postos++, SetWindowPos(__VA_ARGS__))
#define InvalidateRect(...) (g_refeitos++, InvalidateRect(__VA_ARGS__))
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
// Um item do Effect Controls como o do Premiere 27: função da altura, nome, topo e rolagem nos lugares de sempre.
struct Item { alignas(8) char m[0x200]{}; };
static int altura(void* p) { return *(int*)((char*)p + 0x1f0); }
static void nada() {}
// A tabela mora no meio de 64 MB do programa, como as do Premiere.
static struct { char antes[32 << 20]; void* vt[8]; char depois[32 << 20]; } g_programa;
static void** const g_vt = g_programa.vt;
static int g_chamou = 0;
static int perigosa(void*) { g_chamou++; return 20; }
static void* g_vtOutra[8] = {(void*)nada, (void*)nada, (void*)nada, (void*)perigosa, (void*)nada, (void*)nada, (void*)nada, (void*)nada};
static void item(Item& i, const char* nome, int topo, int alt, int rolou) {
    *(void***)i.m = g_vt; *(int*)(i.m + 0x1f0) = alt; *(int*)(i.m + 0x70) = topo; *(int*)(i.m + 0x9c) = rolou;
    const size_t n = strlen(nome); char* s = i.m + 0x50; *(size_t*)(s + 0x10) = n;
    if (n < 16) { memcpy(s, nome, n + 1); *(size_t*)(s + 0x18) = 15; } else { *(const char**)s = _strdup(nome); *(size_t*)(s + 0x18) = n; }
}
static void rodar(int ms) { const auto f = GetTickCount64() + ms; do { for (MSG m; PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE);) DispatchMessageW(&m); Sleep(5); } while (GetTickCount64() < f); }
static void foto(HWND h, const std::wstring& arq) {  // BMP simples
    RECT c; GetClientRect(h, &c); const int w = c.right, a = c.bottom; HDC o = GetDC(h), d = CreateCompatibleDC(o); BITMAPINFO bi{}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), w, a, 1, 32, BI_RGB, 0, 0, 0, 0, 0}; void* p; HBITMAP b = CreateDIBSection(o, &bi, 0, &p, nullptr, 0); HGDIOBJ v = SelectObject(d, b);
    PrintWindow(h, d, 0); GdiFlush(); BITMAPFILEHEADER bf{0x4d42, DWORD(54 + w * a * 4), 0, 0, 54}; if (FILE* f = _wfopen(arq.c_str(), L"wb")) { fwrite(&bf, 14, 1, f); fwrite(&bi.bmiHeader, 40, 1, f); fwrite(p, w * a * 4, 1, f); fclose(f); }
    SelectObject(d, v); DeleteObject(b); DeleteDC(d); ReleaseDC(h, o);
}
static size_t desenhaNada(void*, void*, void*, void*) { return 7; }
static void oBotao(const std::wstring& d, const std::wstring& sai) {
    using namespace botao;
    std::fill(g_vt, g_vt + 8, (void*)nada); g_vt[3] = (void*)altura; g_tabelas = (char*)&g_programa; g_fimTabelas = (char*)(&g_programa + 1);
    CONFERE(deTexto("Text") && deTexto("Text (blablabla)") && !deTexto("Text Motion") && !deTexto("Texture") && !deTexto("Shape (Text)"));
    g_nomes.push_back("Texto"); g_nomes.push_back("\xe3\x83\x86\xe3\x82\xad\xe3\x82\xb9\xe3\x83\x88"); CONFERE(deTexto("Texto (oi)") && deTexto("\xe3\x83\x86\xe3\x82\xad\xe3\x82\xb9\xe3\x83\x88 (a)"));
    WNDCLASSW k{}; k.lpszClassName = L"th-texto-pai"; k.lpfnWndProc = DefWindowProcW; k.hbrBackground = CreateSolidBrush(RGB(17, 17, 17)); RegisterClassW(&k);
    HWND pai = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"th-texto-pai", L"", WS_POPUP | WS_CLIPCHILDREN, -3000, 0, 460, 300, nullptr, nullptr, nullptr, nullptr); ShowWindow(pai, SW_SHOWNOACTIVATE); UpdateWindow(pai);
    // A lista: o lugar dela na janela, e três efeitos, com o texto no meio.
    static Item es[3]; item(es[0], "Motion", 0, 60, 10); item(es[1], "Text (blablabla)", 60, 200, 10); item(es[2], "Text Motion", 260, 40, 10);
    // Como no 27: o texto mora na lista da seção Graphics, à parte da de Video. E uma vizinha que não é lista de linhas.
    static void* pares[4] = {es[0].m, nullptr, es[2].m, nullptr}; static void* graf[2] = {es[1].m, nullptr}; alignas(8) static char este[0x200], sub[0x600]; *(void***)este = g_vt; *(void**)(este + 0x90) = pares; *(void**)(este + 0x98) = pares + 4; *(void**)(este + 0xd8) = graf; *(void**)(este + 0xe0) = graf + 2; *(void**)(este + 0xb0) = este; *(void**)(este + 0xb8) = este + 64; *(void**)(este + 0x40) = sub;
    const float lugar[4] = {0, 0, 430, 300}; memcpy(sub + 0x524, lugar, 16);
    Lista_Original = desenhaNada; g_nome = [] { return L"Animar"; }; t_pintando = pai;
    CONFERE(Lista_Hook(este, nullptr, nullptr, nullptr) == 7); rodar(60);
    CONFERE(g_dica && SendMessageW(g_dica, TTM_GETTOOLCOUNT, 0, 0) == 1); CONFERE(g_botao && IsWindowVisible(g_botao)); if (!g_botao) return;
    auto onde = [&] { RECT r; GetWindowRect(g_botao, &r); MapWindowPoints(nullptr, pai, (POINT*)&r, 2); return r; };
    RECT r = onde(); CONFERE(r.top == 51 && r.bottom == 69 && r.right <= 430 - 24 && r.right > 380 && r.left > 200);
    foto(pai, sai + L"\\botao.bmp");
    auto desenha = [&](int n, int espera = 0) { for (int i = 0; i < n; i++) { Lista_Hook(este, nullptr, nullptr, nullptr); if (espera) rodar(espera); } };
    auto porDesenho = [&](const char* o) { LARGE_INTEGER f, a, b; QueryPerformanceFrequency(&f); rodar(20); QueryPerformanceCounter(&a); for (int i = 0; i < 100; i++) { desenha(1); for (MSG m; PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE);) DispatchMessageW(&m); } QueryPerformanceCounter(&b); printf("%s: %.1f us por desenho\n", o, (b.QuadPart - a.QuadPart) * 1e4 / f.QuadPart); };
    // Tocando, a mesma lista é desenhada a cada quadro: o botão não se mexe nem se refaz, e ninguém percorre a memória do programa.
    g_noPrograma = g_postos = g_refeitos = 0; desenha(20, 6); if (g_noPrograma || g_postos || g_refeitos) printf("  tocando: %d perguntas no programa, %d vezes posto, %d refeito\n", g_noPrograma, g_postos, g_refeitos); CONFERE(!g_noPrograma && !g_postos && !g_refeitos && g_botao);
    porDesenho("com texto");
    // Janela que pinta por cima dos filhos: aí ele se refaz.
    SetWindowLongW(pai, GWL_STYLE, GetWindowLongW(pai, GWL_STYLE) & ~WS_CLIPCHILDREN); g_postos = g_refeitos = 0; desenha(5, 6); CONFERE(g_refeitos == 5 && !g_postos); SetWindowLongW(pai, GWL_STYLE, GetWindowLongW(pai, GWL_STYLE) | WS_CLIPCHILDREN);
    // O que muda sem a lista mudar: o brilho da interface, e alguém pintando por cima do botão. Uma vez, ele se refaz; de novo, passa a se refazer sempre.
    { rodar(20); auto olha = [] { g_refeitos = 0; SendMessageW(g_ctl, WM_TIMER, kOlhar, 0); const int n = g_refeitos; rodar(10); return n; };
      const COLORREF era = g_fundo; g_qualBotao = &g_botao; g_corPainel = era; g_corBotao = tom(28); CONFERE(!olha() && g_fundo == era);
      g_corPainel = RGB(60, 60, 60); CONFERE(olha() == 1 && g_fundo == RGB(60, 60, 60)); g_corBotao = tom(28); CONFERE(!olha()); g_corPainel = era; CONFERE(olha() == 1 && g_fundo == era); g_corBotao = tom(28); CONFERE(!olha());
      g_corBotao = RGB(200, 0, 0); CONFERE(olha() == 1 && !g_porCima); g_corBotao = tom(28); CONFERE(!olha()); g_corBotao = RGB(200, 0, 0); CONFERE(olha() == 1 && g_porCima); g_corBotao = tom(28); g_refeitos = 0; desenha(3, 6); CONFERE(g_refeitos == 3); g_porCima = false; g_corPainel = g_corBotao = CLR_INVALID; }
    // Escondeu e voltou com a mesma lista: o botão volta.
    ShowWindow(pai, SW_HIDE); for (auto& i : es) *(int*)(i.m + 0x9c) = 11; desenha(1, 20); CONFERE(!g_botao); ShowWindow(pai, SW_SHOWNOACTIVATE); desenha(1, 20); CONFERE(g_botao && IsWindowVisible(g_botao)); for (auto& i : es) *(int*)(i.m + 0x9c) = 10; desenha(1, 20);
    // Rolou: vai junto. Fora da vista, some. Volta.
    for (auto& i : es) *(int*)(i.m + 0x9c) = 40;
    Lista_Hook(este, nullptr, nullptr, nullptr); rodar(40); CONFERE(g_botao && onde().top == 21);
    for (auto& i : es) *(int*)(i.m + 0x9c) = 70;
    // O Text saiu de vista e o Text Motion não: o botão vai para a linha dele.
    Lista_Hook(este, nullptr, nullptr, nullptr); rodar(40); CONFERE(g_botao && onde().top == 191);
    for (auto& i : es) *(int*)(i.m + 0x9c) = 290;
    Lista_Hook(este, nullptr, nullptr, nullptr); rodar(40); CONFERE(!g_botao);
    for (auto& i : es) *(int*)(i.m + 0x9c) = 0;
    Lista_Hook(este, nullptr, nullptr, nullptr); rodar(40); CONFERE(g_botao != nullptr);
    // O clique abre o menu embaixo dele, uma vez; o mesmo clique que fecha não abre de novo.
    static int abriu = 0; static POINT p; g_abrir = [](HWND, POINT q) { abriu++; p = q; };
    SendMessageW(g_botao, WM_LBUTTONDOWN, 0, 0); SendMessageW(g_botao, WM_LBUTTONDOWN, 0, 0); RECT t; GetWindowRect(g_botao, &t); CONFERE(abriu == 1 && p.x == t.left && p.y == t.bottom + 2);
    // Painel estreito, clipe sem texto e painel fechado: sem botão.
    const float fino[4] = {0, 0, 150, 300}; memcpy(sub + 0x524, fino, 16); Lista_Hook(este, nullptr, nullptr, nullptr); rodar(40); CONFERE(!g_botao); memcpy(sub + 0x524, lugar, 16);
    item(es[1], "Opacity", 60, 200, 0); *(int*)(es[2].m + 0x70) = 900; Lista_Hook(este, nullptr, nullptr, nullptr); rodar(40); CONFERE(!g_botao);
    // Sem texto no clipe, a vizinhança não é revirada a cada quadro, e função de objeto desconhecido nunca é chamada.
    { static Item outro; item(outro, "Shape", 0, 20, 0); *(void***)outro.m = g_vtOutra; static void* par[2] = {outro.m, nullptr}; *(void**)(este + 0xf0) = par; *(void**)(este + 0xf8) = par + 2;
      rodar(300); g_chamou = 0; desenha(1); CONFERE(!g_chamou); g_perguntas = 0; desenha(20); if (g_perguntas > 20 * 12) printf("  sem texto: %d perguntas em 20 desenhos\n", g_perguntas); CONFERE(g_perguntas <= 20 * 12); porDesenho("sem texto");
      // E um texto que entra num lugar ainda desconhecido, no meio disso, aparece logo que sossega.
      g_onde = 0; desenha(1); rodar(260); desenha(1); g_refeitos = 0; item(outro, "Texto (novo)", 60, 200, 0); desenha(1); CONFERE(!g_botao); rodar(450); CONFERE(g_refeitos == 1); desenha(1, 20); CONFERE(g_botao != nullptr);
      *(void**)(este + 0xf0) = *(void**)(este + 0xf8) = nullptr; g_onde = 0; desenha(1, 20); CONFERE(!g_botao); rodar(300); }
    item(es[1], "Texto (oi)", 60, 200, 0); Lista_Hook(este, nullptr, nullptr, nullptr); rodar(40); CONFERE(g_botao != nullptr);
    *(void**)este = nullptr; SendMessageW(g_ctl, WM_TIMER, kOlhar, 0); CONFERE(!g_botao); *(void***)este = g_vt; Lista_Hook(este, nullptr, nullptr, nullptr); rodar(40); CONFERE(g_botao != nullptr);
    acabar(); CONFERE(!g_ctl && !g_botao && !FindWindowExW(pai, nullptr, nullptr, nullptr)); DestroyWindow(pai);
}
// As miniaturas: toda linha tem uma, ela anda, e a entrada termina com o texto inteiro.
static void asPrevias(const std::wstring& sai) {
    const int w = previa::kLarg, h = previa::kAlt; const COLORREF t = RGB(230, 230, 230);
    auto fez = [&](UINT i, double s) { std::vector<uint32_t> v((size_t)w * h, 0xdeadbeef); if (!g_previa.desenhar(kComando + i, v.data(), w, h, s, t)) v.clear(); return v; };
    auto soma = [](const std::vector<uint32_t>& v) { long long r = 0; for (uint32_t p : v) r += p >> 24; return r; };
    for (UINT i = 0; i < kN; i++) CONFERE(::previas()[i].a.por >= 1 && ::previas().size() == kN);
    LARGE_INTEGER f, a, b; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&a); int n = 0;
    for (UINT i = 0; i < kN * 2; i++) {
        if (kPresets[i % kN].pasta && i >= kN) continue;
        const auto p = fez(i, -1); const long long cheio = soma(fez(i, 0)); (void)cheio; bool anda = false; auto antes = fez(i, 0);
        for (double s = .1; s < 2; s += .1, n++) { auto x = fez(i, s); anda |= x != antes; antes = std::move(x); }
        // Parada é o texto inteiro, o mouse chega sem salto, e nada acaba num corte reto na borda.
        CONFERE(soma(p) == soma(fez(i, 0)) && soma(p) > 3000);
        { double salto = 0, corte = 0; auto a = fez(i, 0); for (double s = .016; s < 4.5; s += .016) { auto x = fez(i, s); double d = 0; for (size_t k = 0; k < x.size(); k++) { d += std::abs(int(x[k] >> 24) - int(a[k] >> 24)); const int cx = int(k) % w, cy = int(k) / w; if (!cx || !cy || cx == w - 1 || cy == h - 1) corte = std::max(corte, double(x[k] >> 24)); } salto = std::max(salto, d / soma(p)); a = std::move(x); }
          if (kPresets[i % kN].pasta == 2) salto = 0;  /* o Tremor salta de propósito */
          if (salto > .6 || corte > 70) printf("  preset %u: salto %.2f, borda %.0f\n", i, salto, corte); CONFERE(salto <= .6 && corte <= 70); }
        if (soma(p) < 400 || !anda) printf("  preset %u: parada %lld, anda %d\n", i, soma(p), anda);
        CONFERE(soma(p) >= 400 && anda);
        for (const auto& v : {p}) for (uint32_t c : v) if ((c >> 16 & 255) > c >> 24 || (c & 255) > c >> 24) { CONFERE(!"premultiplicado"); break; }
    }
    QueryPerformanceCounter(&b); printf("miniatura: %.2f ms\n", (b.QuadPart - a.QuadPart) * 1000. / f.QuadPart / n);
    const auto fim = fez(0, 1.4), inicioSaida = fez(kN, 0), nada = fez(0, .2); CONFERE(soma(fim) == soma(inicioSaida) && soma(fim) > 3000 && soma(nada) == 0);
    std::vector<uint32_t> v(4); CONFERE(!g_previa.desenhar(kComando + kN * 2, v.data(), w, h, 0, t) && !g_previa.desenhar(3, v.data(), w, h, 0, t));
    // O que o Menus aceita como prévia: só a nossa marca, em memória que existe.
    porItem(CreatePopupMenu(), kComando, L"x"); int solto = 5; CONFERE(thPrevia((ULONG_PTR)&g_previa) == &g_previa && !thPrevia(0) && !thPrevia(42) && !thPrevia((ULONG_PTR)&solto) && !thPrevia(0x7ffffff0000));
    // Folha: cada preset numa linha, parado e em oito instantes.
    const int cols = 16; std::vector<uint32_t> F((size_t)w * cols * h * kN, 0xff1f1f1f);
    for (UINT i = 0; i < kN; i++) for (int k = 0; k < cols; k++) { const auto m = fez(i, k ? (k - 1) * .13 : -1); for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { const uint32_t p = m[y * w + x], q = 255 - (p >> 24); uint32_t r = 0xff000000; for (int s : {0, 8, 16}) r |= ((p >> s & 255) + 0x1f * q / 255) << s; F[((size_t)i * h + y) * w * cols + k * w + x] = r; } }
    BITMAPFILEHEADER bf{0x4d42, DWORD(54 + F.size() * 4), 0, 0, 54}; BITMAPINFOHEADER bi{40, w * cols, -int(h * kN), 1, 32, BI_RGB, 0, 0, 0, 0, 0}; if (FILE* o = _wfopen((sai + L"\\previas.bmp").c_str(), L"wb")) { fwrite(&bf, 14, 1, o); fwrite(&bi, 40, 1, o); fwrite(F.data(), F.size() * 4, 1, o); fclose(o); }
}
int main(int argc, char** argv) {
    wchar_t t[600]; GetTempPathW(600, t);
    const std::wstring base = std::wstring(t) + L"th-texto-" + std::to_wstring(GetCurrentProcessId());
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
    const std::wstring d = menu::dados(), dic = base + L"\\z.dat";
    { FILE* f = _wfopen(dic.c_str(), L"wb"); fputs("\"$$$/Menu/5500/Nest=&Aninhar...\"\n\"$$$/Menu/5501/Nest=SoAudio...\"\n\"$$$/Menu/5502/Nest=&Aninhar...\"\n", f); fclose(f); }
    menu::lerIdioma(dic, L"pt_BR"); menu::lerIdioma(base + L"\\nao-existe", L"xx");
    CONFERE(menu::g_aninhar.size() == 2 && menu::g_idioma == menu::kIngles);
    menu::g_aninhar.push_back({L"Nest...", menu::kIngles}); menu::g_aninhar.push_back({L"Anidar...", menu::kEspanhol});
    HMENU m = CreatePopupMenu();
    for (auto n : {L"Recortar", L"Copiar", L"&Aninhar...\tCtrl+G", L"Ativar", L"Renomear", L"Propriedades"}) AppendMenuW(m, MF_STRING, 100 + GetMenuItemCount(m), n);
    const auto antes = itens(m); std::vector<std::wstring> vistos, dentro[5]; UINT responde = 0;
    auto falso = [&](UINT) -> BOOL { vistos = itens(m); HMENU s = GetSubMenu(m, 3); dentro[3] = itens(s); for (int k = 0; k < 4; k++) dentro[k == 3 ? 4 : k] = itens(GetSubMenu(s, k)); return responde; };
    UINT continuos = 0, quiques = 0; for (const auto& p : kPresets) { continuos += p.pasta == 2; quiques += p.pasta == 3; }
    CONFERE(mostrar(m, TPM_RETURNCMD, nullptr, falso) == 0 && vistos.size() == 7 && vistos[3] == L"Animar texto" && dentro[3].size() == 6 && dentro[3][3] == L"Bounce" && dentro[3][5] == L"Tirar a animação");
    CONFERE(dentro[0].size() == kN - continuos - quiques && dentro[4].size() == quiques && quiques == 7 && dentro[4][0] == L"Leve" && dentro[0] == dentro[1] && dentro[2].size() == continuos && dentro[0][0] == L"Surgir" && itens(m) == antes && pedidos(d).empty());
    responde = 103; CONFERE(mostrar(m, TPM_RETURNCMD, nullptr, falso) == 103 && pedidos(d).empty());
    auto pede = [&](UINT c) { responde = c; CONFERE(mostrar(m, TPM_RETURNCMD, nullptr, falso) == 0); const auto p = pedidos(d); return p.size() == 1 ? p[0] : std::string("nada"); };
    CONFERE(pede(kComando) == "texto=entra 0" && pede(kComando + 3) == "texto=entra 3" && pede(kComando + kN + 3) == "texto=sai 3" && pede(kComando + kN - 1) == "texto=quique " + std::to_string(kN - 1) && pede(kComando + kN - quiques - 1) == "texto=continuo " + std::to_string(kN - quiques - 1) && pede(kComando + kN * 2) == "texto=tirar");
    // Em inglês, o menu e os presets mudam juntos.
    menu::g_aninhar.push_back({L"Nest...", menu::kIngles}); ModifyMenuW(m, 2, MF_BYPOSITION | MF_STRING, 102, L"Nest..."); responde = 0; mostrar(m, TPM_RETURNCMD, nullptr, falso); CONFERE(vistos[3] == L"Animate Text" && dentro[0][0] == L"Rise");
    CONFERE(pedido(5) == "entra 5"); memcpy(g_previa.marca, kThPrevia, 16); asPrevias(argc > 1 ? std::wstring(argv[1], argv[1] + strlen(argv[1])) : base); oBotao(d, argc > 1 ? std::wstring(argv[1], argv[1] + strlen(argv[1])) : base);
    menu::g_fim = true; const auto agora = itens(m); mostrar(m, TPM_RETURNCMD, nullptr, [&](UINT) { vistos = itens(m); return 0; }); CONFERE(vistos == agora);
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
