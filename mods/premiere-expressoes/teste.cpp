// A leitura da lista do Effect Controls e o campo de expressão, com objetos e janelas de mentira: nada aparece na tela.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include <windhawk_utils.h>
// A tabela de um objeto mora no meio de 64 MB do programa, como as do Premiere: perguntar ao Windows por ela percorre tudo isso.
static struct { char antes[32 << 20]; void* vt[8]; char depois[32 << 20]; } g_programa;
static int g_perguntas = 0, g_noPrograma = 0;
static SIZE_T perguntar(const void* p, MEMORY_BASIC_INFORMATION* m, SIZE_T n) { g_perguntas++; g_noPrograma += p >= (void*)&g_programa && p < (void*)(&g_programa + 1); return VirtualQuery(p, m, n); }
#define VirtualQuery(p, m, n) perguntar(p, m, n)
#include "mod.cpp"
#include "../premiere-curvas/versoes-teste.h"
#include <memory>
// O Puppet e o Texto animado têm cópias mais curtas desta leitura: passam pela mesma conferência.
#define lista listaPuppet
#include "../premiere-puppet/lista.h"
#undef lista
#define lista listaTexto
#include "../premiere-texto-animado/lista.h"
#undef lista
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)

// Um item como o do Premiere 27: tabela de funções, filhos, nome, topo, "não vale", aberto e rolagem nos lugares de sempre.
struct Item { alignas(8) char m[0x200]{}; std::vector<void*> filhos; int alt = 20; };
static int altura(void* p) { return *(int*)((char*)p + 0x1f0); }
static void nada() {}
static void** const g_vt = g_programa.vt;
static std::vector<std::unique_ptr<Item>> g_todos;
static std::vector<std::string*> g_textos;
static Item* item(const char* nome, int topo, int alt, bool aberto = false, bool some = false, std::vector<Item*> dentro = {}) {
    g_todos.push_back(std::make_unique<Item>());
    Item* i = g_todos.back().get();
    *(void***)i->m = g_vt;
    *(int*)(i->m + 0x1f0) = alt;
    const size_t n = strlen(nome);
    char* s = i->m + 0x50;
    if (n < 16) { memcpy(s, nome, n + 1); *(size_t*)(s + 0x18) = 15; }
    else { auto* t = new std::string(nome); g_textos.push_back(t); *(const char**)s = t->c_str(); *(size_t*)(s + 0x18) = n; }
    *(size_t*)(s + 0x10) = n;
    *(int*)(i->m + 0x70) = topo; i->m[0x85] = some; i->m[0x8d] = aberto; *(int*)(i->m + 0x9c) = 30;
    for (Item* d : dentro) { i->filhos.push_back(d->m); i->filhos.push_back(nullptr); }
    if (!dentro.empty()) { *(void**)(i->m + 0x38) = i->filhos.data(); *(void**)(i->m + 0x40) = i->filhos.data() + i->filhos.size(); }
    return i;
}
static std::vector<std::string> pedidos() {
    std::vector<std::string> r;
    const std::wstring d = dados() + L"\\pedidos\\";
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"expressao-*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return r;
    do { FILE* f = _wfopen((d + a.cFileName).c_str(), L"rb"); char b[999]{}; fread(b, 1, 998, f); fclose(f); r.push_back(b); DeleteFileW((d + a.cFileName).c_str()); } while (FindNextFileW(h, &a));
    FindClose(h);
    return r;
}
static void escreve(const wchar_t* nome, const std::string& t) { FILE* f = _wfopen((dados() + L"\\" + nome + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str(), L"wb"); fwrite(t.data(), 1, t.size(), f); fclose(f); Sleep(20); }
static int g_chegou = 0;
static LRESULT CALLBACK deBaixo(HWND h, UINT m, WPARAM w, LPARAM l) { g_chegou += m == WM_LBUTTONDOWN; return DefWindowProcW(h, m, w, l); }

// As posições lidas em cada Premiere de DLLs instalado, e um efeito lido com elas.
template <class Forma, class Lista> static void conferirForma(int ano, const char* quem, Forma& forma, std::atomic<bool>& largas, bool (*lerForma)(void* (*)(const char*, unsigned, unsigned)), bool (*ler)(void*, Lista&), std::string (*nome)(const Lista&)) {
    largas = false;
    const bool ok = lerForma(acharNaDll);
    const Forma f = forma;
    printf("Premiere %d, %s: efeitos %x filhos %x topo %x vale %x rolou %x altura %d desenha %d letra %d\n", ano, quem, f.efeitos, f.filhos, f.topo, f.naoVale, f.rolou, f.altura, f.desenha, largas ? 2 : 1);
    CONFERE(ok && f.lugar);
    // Lidos à mão no 14.9.0, no 24.0.0 e no 25.5.0. No 25 a DLL do painel só exporta uma função, e nada se acha pelo nome dela.
    if (ano == 2020) CONFERE(f.efeitos == 0x68 && f.filhos == 0x38 && f.topo == 0x70 && f.naoVale == 0x95 && f.rolou == 0xac && f.altura == 5 && f.desenha == 32);
    if (ano == 2024) CONFERE(f.efeitos == 0x90 && f.filhos == 0x40 && f.topo == 0x78 && f.naoVale == 0xa5 && f.rolou == 0xbc && f.altura == 4 && f.desenha == 28 && largas);
    if (ano == 2025) CONFERE(f.efeitos == 0x80 && f.filhos == 0x30 && f.topo == 0x68 && f.naoVale == 0x7d && f.rolou == 0x94 && f.altura == 2 && f.desenha == 29 && !largas);
    // Em português o primeiro nome da lista já é comprido, e tem de sair certo sem um curto antes dele. A tabela mora no programa.
    void** vt = g_programa.vt; void* era = vt[f.altura]; vt[f.altura] = (void*)+[](void*) { return 20; };
    alignas(8) static char ef[0x200], linha[0x200], painel[0x200]; for (char* p : {ef, linha, painel}) memset(p, 0, 0x200);
    alignas(8) static wchar_t texto[16] = L"Movimento"; void *par[] = {ef, nullptr}, *dentro[] = {linha, nullptr};
    // Do 25 em diante o nome é UTF-8, e até 15 letras ficam dentro do próprio objeto.
    auto nomear = [&](char* n, const wchar_t* largo, const char* fino) { if (!largas) { strcpy(n, fino); *(size_t*)(n + 0x10) = strlen(fino); *(size_t*)(n + 0x18) = 15; return; } const size_t t = wcslen(largo); *(size_t*)(n + 0x10) = t; *(size_t*)(n + 0x18) = t > 7 ? 15 : 7; if (t > 7) *(const wchar_t**)n = largo; else wcscpy((wchar_t*)n, largo); };
    *(void***)ef = vt; nomear(ef + f.topo - 0x20, texto, "Movimento"); *(int*)(ef + f.topo) = 40; *(int*)(ef + f.rolou) = 12;
    *(void***)linha = vt; nomear(linha + f.topo - 0x20, L"Posição", "Posição");
    *(void***)(ef + f.filhos) = dentro; *(void***)(ef + f.filhos + 8) = dentro + 2;
    *(void***)(painel + f.efeitos) = par; *(void***)(painel + f.efeitos + 8) = par + 2;
    Lista l; CONFERE(ler(painel, l) && l.rolou == 12 && nome(l) == "Movimento");
    vt[f.altura] = era; forma = {}; largas = false;
}
int main() {
    fala::g_lingua = fala::kPortugues;
    std::fill(g_vt, g_vt + 8, (void*)nada); g_vt[3] = (void*)altura;
    wchar_t t[600]; GetTempPathW(600, t);
    const std::wstring base = std::wstring(t) + L"th-expressoes-" + std::to_wstring(GetCurrentProcessId());
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str()); CreateDirectoryW(dados().c_str(), nullptr);

    cadaPremiereDeDlls([](int ano) {
        conferirForma<lista::Forma, lista::Lista>(ano, "Expressões", lista::g_forma, lista::g_largas, lista::lerForma, lista::ler, [](const lista::Lista& l) { return l.ps.empty() ? "" : l.ps[0].efeito; });
        // A correção do 2025 saiu primeiro no Expressões. Até a deles sair, o Puppet e o Texto animado precisam recusar lá, e não ler o lugar errado.
        if (ano == 2025) { CONFERE(!listaPuppet::lerForma(acharNaDll)); CONFERE(!listaTexto::lerForma(acharNaDll)); return; }
        conferirForma<listaPuppet::Forma, listaPuppet::Lista>(ano, "Puppet", listaPuppet::g_forma, listaPuppet::g_largas, listaPuppet::lerForma, listaPuppet::ler, [](const listaPuppet::Lista& l) { return l.efeitos.empty() ? "" : l.efeitos[0].nome; });
        conferirForma<listaTexto::Forma, listaTexto::Lista>(ano, "Texto animado", listaTexto::g_forma, listaTexto::g_largas, listaTexto::lerForma, listaTexto::ler, [](const listaTexto::Lista& l) { return l.efeitos.empty() ? "" : l.efeitos[0].nome; });
    });

    // ---- a lista: dois efeitos de mesmo nome, um grupo, uma linha escondida, um efeito fechado
    std::vector<Item*> es = {
        item("Motion", 0, 100, true, false, {item("Position", 20, 20), item("Scale Width", 40, 20, false, true), item("Rotation", 40, 60)}),
        item("Um efeito de nome bem comprido", 100, 100, true, false, {item("Grupo", 120, 60, true, false, {item("Amount", 140, 20), item("Amount ", 160, 20)}), item("Cor", 180, 20)}),
        item("Motion", 200, 20, false, false, {item("Position", 220, 20)}),
    };
    char* este = new char[0x200]();  // o objeto da lista
    std::vector<void*> ps; for (Item* e : es) { ps.push_back(e->m); ps.push_back(nullptr); }
    *(void***)este = g_vt; *(void**)(este + 0x90) = ps.data(); *(void**)(este + 0x98) = ps.data() + ps.size();
    lista::Lista l;
    CONFERE(lista::ler(este, l) && l.rolou == 30 && l.ps.size() == 7 && l.efeitos.size() == 3);
    if (l.ps.size() == 7) {
        auto e = [&](int i, const char* ef, const char* n, int vez, int total, int qual, int iguais, int topo) { const Prop& p = l.ps[i]; return p.efeito == ef && p.nome == n && p.vez == vez && p.total == total && p.qual == qual && p.iguais == iguais && (p.alt ? p.topo : -1) == topo; };
        CONFERE(e(0, "Motion", "Position", 0, 2, 0, 1, 20)); CONFERE(e(1, "Motion", "Scale Width", 0, 2, 0, 1, -1)); CONFERE(e(2, "Motion", "Rotation", 0, 2, 0, 1, 40));
        CONFERE(e(3, "Um efeito de nome bem comprido", "Amount", 0, 1, 0, 2, 140)); CONFERE(e(4, "Um efeito de nome bem comprido", "Amount", 0, 1, 1, 2, 160)); CONFERE(e(6, "Motion", "Position", 1, 2, 0, 1, -1));
    }
    // Até o 25, a fileira das máscaras vem antes das propriedades: não conta na ordem nem entre as sem nome, e não se clica nela.
    for (int p : {14, 24, 25}) CONFERE(lista::temFileira(p));
    for (int p : {26, 27}) CONFERE(!lista::temFileira(p));
    { std::vector<Item*> fs = {item("Motion", 0, 60, true, false, {item("Position", 20, 20)}), item("Blur", 60, 100, true, false, {item("", 80, 20), item("Amount", 100, 20), item("", 120, 20)})}; std::vector<void*> qs; for (Item* e : fs) { qs.push_back(e->m); qs.push_back(nullptr); }
      char* outro = new char[0x200](); *(void***)outro = g_vt; *(void**)(outro + 0x90) = qs.data(); *(void**)(outro + 0x98) = qs.data() + qs.size();
      for (bool m : {true, false}) { lista::Lista x; lista::g_fileiraDeMascaras = m; CONFERE(lista::ler(outro, x) && x.ps.size() == 4); if (x.ps.size() != 4) continue; const int k = m ? 1 : 0;
        CONFERE(x.ps[0].indice == 0 && x.ps[1].indice == 0 - k && x.ps[2].indice == 1 - k && x.ps[3].indice == 2 - k && x.ps[3].iguais == 2 - k && x.ps[3].qual == 1 - k); }
      lista::g_fileiraDeMascaras = false; delete[] outro; }
    // Efeito recolhido que ainda se diz aberto: a linha ficou com a posição velha, em cima da de outro efeito, e não vale.
    { *(int*)(es[2]->m + 0x70) = 200; es[2]->m[0x8d] = 1; char* q = (char*)es[2]->filhos[0]; const int era = *(int*)(q + 0x70); *(int*)(q + 0x70) = 20; lista::Lista x; CONFERE(lista::ler(este, x) && x.ps.size() == 7);
      if (x.ps.size() == 7) { CONFERE(x.ps[6].alt == 0); CONFERE(x.ps[0].alt == 20 && x.ps[2].alt > 0); } *(int*)(q + 0x70) = era; es[2]->m[0x8d] = 0; }
    // o que não tem a cara certa não é lido
    { lista::Lista x; void* era = ps[2]; ps[2] = (void*)8; CONFERE(!lista::ler(este, x)); ps[2] = era; *(void***)es[1]->m = (void**)este; CONFERE(!lista::ler(este, x)); *(void***)es[1]->m = g_vt; size_t* n = (size_t*)(es[0]->m + 0x60); *n = 5000; CONFERE(!lista::ler(este, x)); *n = 6; CONFERE(lista::ler(este, x)); }

    // ---- as linhas na janela
    WNDCLASSW k{}; k.lpfnWndProc = deBaixo; k.lpszClassName = L"ThExprPai"; RegisterClassW(&k);
    HWND pai = CreateWindowExW(WS_EX_NOACTIVATE, L"ThExprPai", L"", WS_POPUP, -9000, -9000, 500, 260, nullptr, nullptr, nullptr, nullptr);
    ShowWindow(pai, SW_SHOWNOACTIVATE);
    comecar(); CONFERE(g_ctl.load() != nullptr);
    l.pai = pai; l.este = este; l.vt = g_vt; l.r = {10, 30, 400, 230};
    auto chega = [&] { SendMessageW(g_ctl, kListou, 0, (LPARAM) new lista::Lista(l)); };
    chega();
    CONFERE(linhaEm({50, 25 + 0}) == -1 && linhaEm({50, 30 - 30 + 45}) == 2 && linhaEm({50, 65}) == -1 && linhaEm({50, 145}) == 3 && linhaEm({5, 45}) == -1);  // a Position rolou para fora; embaixo do nome aberto não é a linha
    CONFERE(g_iguais.empty());
    escreve(L"expressoes-sinais-", "Um efeito de nome bem comprido\t0\t1\t1\t500,700\nMotion\t0\t0\t0\t\nlixo\n"); olhar();
    CONFERE(g_sinais[0].inteiros && g_sinais[0].meus == (std::vector<long long>{500, 700}) && !g_sinais[1].inteiros && g_sinais[1].meus.empty());
    RECT r{};
    CONFERE(g_sinais.size() == 2 && g_iguais.size() == 1); if (!g_iguais.empty()) { GetWindowRect(g_iguais[0], &r); MapWindowPoints(nullptr, pai, (POINT*)&r, 2); CONFERE(r.left == 11 && r.top == 30 + 160 - 30 + 2); }
    // o mouse por cima mostra o da linha; sair tira
    MSG m{pai, WM_MOUSEMOVE, 0, MAKELPARAM(60, 48)}; CONFERE(!barra(m) && g_sobre == 2 && g_iguais.size() == 2); m.lParam = MAKELPARAM(60, 100); barra(m); CONFERE(g_sobre == -1 && g_iguais.size() == 1);

    // o trecho à vista se acha pelos três números, onde estiverem; sem eles, nada se apaga
    { alignas(16) static char obj[0x500]{}, dono[0x500]{}; lista::Escala e; CONFERE(!lista::escala(obj + 8, e)); *(void**)(obj + 0x170) = dono; *(long long*)(dono + 0x310) = 1778112000000; *(double*)(dono + 0x318) = .025; *(long long*)(dono + 0x320) = 6350400000; CONFERE(lista::escala(obj + 8, e) && e.ini == 1778112000000 && std::fabs(e.porPx - 6350400000.) < 1);
      *(double*)(dono + 0x318) = .05; CONFERE(!lista::escala(obj + 8, e)); }

    // ---- o véu entra no desenho: o da pessoa fica, o resto some um pouco, a agulha e as outras linhas não mudam
    { void** vt = tabelaD2D(); CONFERE(vt); Retangulo_Original = (decltype(Retangulo_Original))vt[kRetangulo]; Bitmap_Original = (decltype(Bitmap_Original))vt[kBitmap];
      ID2D1Factory* fa = nullptr; D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, IID{0x06152247, 0x6f50, 0x465a, {0x92, 0x45, 0x11, 0x8b, 0xfd, 0x3b, 0x60, 0x07}}, nullptr, (void**)&fa);
      D2D1_RENDER_TARGET_PROPERTIES pr{}; pr.pixelFormat = {DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_IGNORE}; ID2D1DCRenderTarget* rt = nullptr; CONFERE(SUCCEEDED(fa->CreateDCRenderTarget(&pr, &rt)));
      BITMAPINFO bi{}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), 100, -200, 1, 32, BI_RGB}; DWORD* px = nullptr; HDC dc = CreateCompatibleDC(nullptr); HBITMAP bm = CreateDIBSection(dc, &bi, DIB_RGB_COLORS, (void**)&px, nullptr, 0); HGDIOBJ eraBm = SelectObject(dc, bm);
      DWORD ic[256]{}; for (int y = 0; y < 16; y++) for (int x = 0; x < 16; x++) if (std::abs(x - 8) + std::abs(y - 8) <= 5) ic[y * 16 + x] = 0xffc0c0c0;
      D2D1_BITMAP_PROPERTIES bp{{DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_PREMULTIPLIED}, 96, 96}; ID2D1Bitmap* chave = nullptr; rt->CreateBitmap({16, 16}, ic, 64, &bp, &chave);
      ID2D1SolidColorBrush *fundo = nullptr, *agulha = nullptr; rt->CreateSolidColorBrush({.125f, .0625f, .0625f, 1}, &fundo); rt->CreateSolidColorBrush({1, 0, 0, 1}, &agulha);
      const RECT tudo{0, 0, 100, 200}; std::vector<Sinal> sinais{{"Motion", 0, 0, false, {}}}; float topo = 0, outra = 0; for (auto& p : l.ps) if (p.vez == 0) { if (p.nome == "Rotation") { sinais[0].indice = p.indice; topo = (float)(p.topo - l.rolou); } if (p.efeito != "Motion" && p.qual == 0) outra = (float)(p.topo - l.rolou); }
      const long long passo = 6350400000ll, t0 = 1000000; auto em = [&](int x, float y) { GdiFlush(); return (int)(px[((int)y + 10) * 100 + x] & 255); };
      auto pinta = [&](bool com) {
          Pintura p{&l, &sinais, {t0, (double)passo}, 100, 200}; rt->BindDC(dc, &tudo); rt->BeginDraw(); t_pintura = com ? &p : nullptr;
          const D2D1_RECT_F a{0, 0, 100, 200}, g{70, 0, 71, 200}, risco{0, topo + 20, 100, topo + 21}; Retangulo_Hook(rt, &a, fundo);
          for (float y : {topo, outra}) { for (int x = 2; x < 100; x += 2) { const D2D1_RECT_F r{x - 8.f, y + 3, x + 8.f, y + 19}; Bitmap_Hook(rt, chave, &r, 1, D2D1_BITMAP_INTERPOLATION_MODE_LINEAR, nullptr); } if (y == topo) Retangulo_Hook(rt, &risco, agulha); }
          Retangulo_Hook(rt, &g, agulha); p.fecha(); t_pintura = nullptr; CONFERE(p.meus.empty()); CONFERE(SUCCEEDED(rt->EndDraw())); };
      sinais[0].meus = {t0 + 50 * passo}; pinta(true);
      CONFERE(em(50, topo) == 0xc0 && em(20, topo) > 0x20 && em(20, topo) < 0x50 && em(43, topo) < 0x20 && em(70, topo) == 0 && em(20, outra) == 0xc0 && em(50, outra) == 0xc0); CONFERE((px[(int)(topo + 20) * 100 + 5] & 0xffffff) == 0xff0000);
      sinais[0].inteiros = true; pinta(true); CONFERE(em(50, topo) == 0xc0 && em(20, topo) < 0x50 && em(43, topo) > 0x20); sinais[0].inteiros = false;
      sinais[0].meus.clear(); pinta(true); CONFERE(em(50, topo) < 0x50 && em(50, topo) > 0x20); pinta(false); CONFERE(em(20, topo) == 0xc0);
      chave->AddRef(); CONFERE(chave->Release() == 1);  // nenhum ficou preso
      chave->Release(); fundo->Release(); agulha->Release(); rt->Release(); fa->Release();
      // O mesmo pela GDI+, que é quem desenha no 14.9 e no 24.
      HMODULE gp = LoadLibraryW(L"gdiplus.dll"); CONFERE(gp && gdip::pegar(gp)); struct { UINT v = 1; void* a = nullptr; BOOL b = 0, c = 0; } ent; ULONG_PTR ficha; ((int(WINAPI*)(ULONG_PTR*, void*, void*))(void*)GetProcAddress(gp, "GdiplusStartup"))(&ficha, &ent, nullptr);
      auto dela = [&](auto& f, const char* n) { f = (std::remove_reference_t<decltype(f)>)(void*)GetProcAddress(gp, n); CONFERE(f); }; dela(gdip::Retangulo_Original, "GdipFillRectangle"); dela(gdip::Imagem_Original, "GdipDrawImageRectRect");
      int (WINAPI *deDC)(HDC, void**), (WINAPI *soltaG)(void*), (WINAPI *deDados)(int, int, int, int, BYTE*, void**); dela(deDC, "GdipCreateFromHDC"); dela(soltaG, "GdipDeleteGraphics"); dela(deDados, "GdipCreateBitmapFromScan0");
      void *img = nullptr, *pf = nullptr, *pa = nullptr; deDados(16, 16, 64, 0xE200B, (BYTE*)ic, &img); gdip::criaPincel(0xff201010, &pf); gdip::criaPincel(0xffff0000, &pa);
      auto pintaG = [&](bool com) {
          void* g = nullptr; deDC(dc, &g); Pintura p{&l, &sinais, {t0, (double)passo}, 100, 200}; t_pintura = com ? &p : nullptr; gdip::Retangulo_Hook(g, pf, 0, 0, 100, 200);
          for (float y : {topo, outra}) { for (int x = 2; x < 100; x += 2) gdip::Imagem_Hook(g, img, x - 8.f, y + 3, 16, 16, 0, 0, 16, 16, 2, nullptr, nullptr, nullptr); if (y == topo) gdip::Retangulo_Hook(g, pa, 0, topo + 20, 100, 1); }
          gdip::Retangulo_Hook(g, pa, 70, 0, 1, 200); p.fecha(); t_pintura = nullptr; CONFERE(p.meus.empty() && !gdip::t_lapis.c); soltaG(g); };
      sinais[0].meus = {t0 + 50 * passo}; pintaG(true);
      CONFERE(em(50, topo) == 0xc0 && em(20, topo) > 0x20 && em(20, topo) < 0x50 && em(43, topo) < 0x20 && em(70, topo) == 0 && em(20, outra) == 0xc0 && em(50, outra) == 0xc0); CONFERE((px[(int)(topo + 20) * 100 + 5] & 0xffffff) == 0xff0000);
      sinais[0].inteiros = true; pintaG(true); CONFERE(em(50, topo) == 0xc0 && em(20, topo) < 0x50 && em(43, topo) > 0x20); sinais[0].inteiros = false;
      sinais[0].meus.clear(); pintaG(true); CONFERE(em(50, topo) < 0x50 && em(50, topo) > 0x20); pintaG(false); CONFERE(em(20, topo) == 0xc0);
      SelectObject(dc, eraBm); DeleteObject(bm); DeleteDC(dc); }
    // ---- de qual clipe são os sinais
    { const auto era = g_sinais; g_sinais = {{"A", 0, 0, false, {}}}; g_clipe = {1000, 2000, {}}; g_guardados = {{5000, 7000, {{"B", 0, 0, false, {}}}}}; ULONGLONG q = 10000;
      CONFERE(sinaisDe(1000, 2000, 5, q) == &g_sinais && sinaisDe(1200, 1500, 5, q) == &g_sinais && sinaisDe(1000, 2600, 5, q) == &g_sinais && !g_emprestado);
      CONFERE(sinaisDe(5002, 6998, 5, q) == &g_guardados[0].l && g_emprestado); CONFERE(sinaisDe(5002, 6998, 5, q + 1600) == nullptr && !g_emprestado); CONFERE(sinaisDe(8000, 9000, 5, q) == nullptr);
      g_clipe = {}; CONFERE(sinaisDe(8000, 9000, 5, q) == &g_sinais); g_guardados.clear(); g_sinais = era; }
    escreve(L"expressoes-sinais-", "clipe\t5\t900\nMotion\t0\t4\t0\t7\n"); { const auto era = g_sinais; olhar(); CONFERE(g_clipe.ini == 5 && g_clipe.fim == 900 && g_sinais.size() == 1 && g_guardados.size() == 1); g_sinais = era; g_clipe = {}; porIguais(); }

    // ---- tocando: o Premiere desenha a lista a cada quadro. A mesma lista não é mandada de novo, e a pergunta ao script segue adiada
    { std::vector<Item*> ef; for (int i = 0; i < 6; i++) { std::vector<Item*> d; for (int k = 0; k < 25; k++) d.push_back(item(k % 3 ? "Quantidade" : "Um nome de propriedade comprido", 20 + k * 20, 20)); ef.push_back(item("Efeito", i * 600, 520, true, false, d)); }
      std::vector<void*> pe; for (Item* e : ef) { pe.push_back(e->m); pe.push_back(nullptr); } static char outro[0x200], sub[0x600]; const float lugar[4] = {0, 0, 400, 200}; memcpy(sub + 0x524, lugar, 16);
      *(void***)outro = g_vt; *(void**)(outro + 0x90) = pe.data(); *(void**)(outro + 0x98) = pe.data() + pe.size(); *(void**)(outro + 0x40) = sub;
      Lista_Original = [](void*, void*, void*, void*) -> size_t { return 7; }; t_pintando = pai; auto chegaram = [] { MSG x; int n = 0; while (PeekMessageW(&x, g_ctl, kListou, kListou, PM_REMOVE)) { n++; DispatchMessageW(&x); } return n; };
      CONFERE(Lista_Hook(outro, nullptr, nullptr, nullptr) == 7 && chegaram() == 1 && g_lista.ps.size() == 150); g_perguntas = g_noPrograma = 0; for (int i = 0; i < 10; i++) Lista_Hook(outro, nullptr, nullptr, nullptr); const int n = chegaram();
      if (n || g_noPrograma || g_perguntas > 10 * 150) printf("  tocando: %d listas mandadas, %d perguntas, %d no programa\n", n, g_perguntas, g_noPrograma); CONFERE(!n && !g_noPrograma && g_perguntas < 10 * 150);
      LARGE_INTEGER f, a, z; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&a); for (int i = 0; i < 20; i++) { Lista_Hook(outro, nullptr, nullptr, nullptr); chegaram(); } QueryPerformanceCounter(&z); printf("150 propriedades: %.0f us por desenho\n", (z.QuadPart - a.QuadPart) * 1e6 / f.QuadPart / 20);
      *(int*)(ef[2]->m + 0x70) = 1300; Lista_Hook(outro, nullptr, nullptr, nullptr); CONFERE(chegaram() == 1);  // mudou de lugar
      *(void**)outro = nullptr; olhar(); CONFERE(!g_lista.pai && !g_pintada.pai); *(void***)outro = g_vt; Lista_Hook(outro, nullptr, nullptr, nullptr); CONFERE(chegaram() == 1 && g_lista.pai == pai);  // o painel sumiu e voltou igual
      KillTimer(g_ctl, kVer); t_pintando = nullptr; g_pintada = {}; chega(); porIguais(); }

    // ---- Alt + clique: só no cronômetro, e o Premiere não vê
    BYTE teclado[256]{}; GetKeyboardState(teclado);
    m = {pai, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(45, 48)}; teclado[VK_MENU] = 0; SetKeyboardState(teclado); CONFERE(!barra(m) && !g_campo.h);
    teclado[VK_MENU] = 0x80; SetKeyboardState(teclado); m.lParam = MAKELPARAM(200, 48); CONFERE(!barra(m) && !g_campo.h);
    // o Transform preso do Parent fica de fora
    k.lpszClassName = L"ThCurvasPreso-teste"; k.lpfnWndProc = DefWindowProcW; RegisterClassW(&k); HWND preso = CreateWindowExW(0, k.lpszClassName, L"", WS_CHILD | WS_VISIBLE, 28, 100, 200, 20, pai, nullptr, nullptr, nullptr); m.lParam = MAKELPARAM(45, 145); CONFERE(!barra(m) && !g_campo.h); DestroyWindow(preso);
    pedidos(); CONFERE(barra(m) && g_campo.h && g_segura); teclado[VK_MENU] = 0; SetKeyboardState(teclado);
    m.message = WM_LBUTTONUP; CONFERE(barra(m) && !barra(m));
    auto p = pedidos(); const std::string n = std::to_string(g_campo.n); CONFERE(p.size() == 1 && p[0] == "abrir\t" + n + "\tUm efeito de nome bem comprido\t0\t1\tAmount\t0\t2\t0");
    ShowWindow(g_campo.h, SW_HIDE);
    // enquanto lê, não aceita nada; resposta de outro pedido não vale
    aplicar(); CONFERE(pedidos().empty()); escreve(L"expressoes-", "abriu 999\n1 9\nerrado"); olhar(); CONFERE(g_campo.espera);
    escreve(L"expressoes-", "abriu " + n + "\n0 12.5 Quantidade certa\n"); olhar(); CONFERE(g_campo.p.nome == "Quantidade certa" && !g_campo.espera && !g_campo.tinha && g_campo.quanto == 12.5 && textoDele() == L"value");
    // o Premiere puxou o foco sem clique, logo depois de abrir: o campo fica e pega o foco de volta. Com clique, ou depois disso, some
    { MSG q; auto fecha = [&] { bool f = false; while (PeekMessageW(&q, g_campo.h, WM_CLOSE, WM_CLOSE, PM_REMOVE)) f = true; return f; }; auto volta = [&] { bool f = false; while (PeekMessageW(&q, g_campo.h, kVoltaFoco, kVoltaFoco, PM_REMOVE)) f = true; return f; };
      SendMessageW(g_campo.h, WM_ACTIVATE, WA_INACTIVE, (LPARAM)pai); CONFERE(volta() && !fecha());
      teclado[VK_LBUTTON] = 0x80; SetKeyboardState(teclado); SendMessageW(g_campo.h, WM_ACTIVATE, WA_INACTIVE, (LPARAM)pai); CONFERE(!volta() && fecha()); teclado[VK_LBUTTON] = 0; SetKeyboardState(teclado);
      SendMessageW(g_campo.h, WM_ACTIVATE, WA_INACTIVE, 0); CONFERE(!volta() && fecha());
      g_campo.pronto -= 2000; SendMessageW(g_campo.h, WM_ACTIVATE, WA_INACTIVE, (LPARAM)pai); CONFERE(!volta() && fecha()); }
    // Enter é linha nova, Ctrl+Enter e o Enter do numérico aplicam, com o texto inteiro
    SetWindowTextW(g_campo.edit, L"a = 1;\r\nvalue + a"); MSG tecla{g_campo.edit, WM_KEYDOWN, VK_RETURN, 0x01000000}; CONFERE(teclaDoCampo(tecla)); p = pedidos(); CONFERE(p.size() == 1 && p[0].starts_with("gravar\t") && p[0].ends_with("\t0\ta = 1;\r\nvalue + a") && g_campo.espera);
    escreve(L"expressoes-", "erro " + std::to_string(g_campo.n) + "\n\"b\" não existe aqui"); olhar(); CONFERE(g_campo.h && g_campo.erro && g_campo.recado == L"\"b\" não existe aqui" && textoDele() == L"a = 1;\r\nvalue + a");
    // clicar fora com erro à vista não insiste; sem erro, aplica
    SendMessageW(g_campo.h, WM_ACTIVATE, WA_INACTIVE, 0); CONFERE(pedidos().empty());
    HDC tela = GetDC(nullptr), d = CreateCompatibleDC(tela); HBITMAP b = CreateCompatibleBitmap(tela, 400, 212); SelectObject(d, b); RECT c; GetClientRect(g_campo.h, &c); pintarCampo(d, c); CONFERE(GetPixel(d, 0, 0) == tom(50)); DeleteDC(d); DeleteObject(b); ReleaseDC(nullptr, tela);
    aplicar(); pedidos(); escreve(L"expressoes-", "ok " + std::to_string(g_campo.n) + "\n"); olhar(); CONFERE(!g_campo.h && !g_teclas);
    // o "=" abre a que existe; apagar o texto tira, e Esc não muda nada
    SendMessageW(g_iguais[0], WM_LBUTTONDOWN, 0, 0); CONFERE(g_campo.h && g_campo.p.qual == 1); ShowWindow(g_campo.h, SW_HIDE); pedidos();
    escreve(L"expressoes-", "abriu " + std::to_string(g_campo.n) + "\n1 5\nlinha1\nação"); olhar(); CONFERE(g_campo.tinha && textoDele() == L"linha1\r\nação");
    SetWindowTextW(g_campo.edit, L"  \r\n"); aplicar(); p = pedidos(); CONFERE(p.size() == 1 && p[0].starts_with("tirar\t")); tecla = {g_campo.edit, WM_KEYDOWN, VK_ESCAPE, 0}; CONFERE(teclaDoCampo(tecla) && !g_campo.h && pedidos().empty());
    tecla.hwnd = pai; CONFERE(!teclaDoCampo(tecla));
    // uma lista nova pergunta pelos sinais; desligar desfaz tudo
    SendMessageW(g_ctl, WM_TIMER, kVer, 0); p = pedidos(); CONFERE(p.size() == 1 && p[0] == "ver");
    abrirNa(2); ShowWindow(g_campo.h, SW_HIDE); const HWND campo = g_campo.h; SendMessageW(g_ctl, kAcabou, 0, 0); CONFERE(!g_ctl.load() && !IsWindow(campo) && g_iguais.empty()); pedidos();
    DestroyWindow(pai);

    for (auto* f : {L"expressoes-", L"expressoes-sinais-"}) DeleteFileW((dados() + L"\\" + f + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str());
    RemoveDirectoryW((dados() + L"\\pedidos").c_str()); RemoveDirectoryW(dados().c_str()); RemoveDirectoryW(base.c_str());
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
