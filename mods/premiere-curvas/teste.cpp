// Exercita o gráfico numa janela fora da tela, sem Premiere: desenha, arrasta,
// aplica, fala pelo cano e desliga. Uso: grafico.exe <pasta das imagens>
#include <windows.h>
#include <d2d1.h>
#include <dwrite.h>
#include <string>
#include <map>
#include <vector>
static std::map<std::wstring, std::wstring> g_op{{L"destaque", L""}, {L"travar", L"1"}, {L"ancora", L"1"}};
// O laço anda pelo mouse de verdade: aqui ele é de mentira, para não mexer no da pessoa.
static POINT g_falsoMouse{}; static bool g_falsoBotao = false, g_falsoEsc = false; static HWND g_falsaTimeline = nullptr, g_falsoFoco = nullptr;
static std::vector<std::pair<UINT, LPARAM>> g_cliques;
static SHORT falsaTecla(int k) { return (k == VK_LBUTTON && g_falsoBotao) || (k == VK_ESCAPE && g_falsoEsc) ? (SHORT)0x8000 : 0; }
static BOOL falsoCursor(POINT* p) { *p = g_falsoMouse; return TRUE; }
static HWND falsaSob(POINT p) { RECT r; GetWindowRect(g_falsaTimeline, &r); return PtInRect(&r, p) ? g_falsaTimeline : nullptr; }
static SHORT falsoTeclado(int);  // o teclado de verdade pode ter um Ctrl apertado na hora
#define GetKeyState falsoTeclado
#define GetAsyncKeyState falsaTecla
#define GetCursorPos falsoCursor
#define WindowFromPoint falsaSob
#define GetFocus() g_falsoFoco
#define TH_CHAVE L"Software\\ThresholdMods\\teste-curvas"
#define TH_OPCOES TH_CHAVE
// A caixa de nome não pode aparecer na tela nem tirar o foco de quem está usando o PC.
static BOOL falsoMonitor(HMONITOR, MONITORINFO* m) { m->rcWork = {-4000, 0, -3000, 900}; return TRUE; }
#define GetMonitorInfoW falsoMonitor
#define SetForegroundWindow(h) TRUE
#define SetFocus(h) (HWND)nullptr
// Os menus não abrem na tela: o teste diz qual item foi escolhido e guarda o que havia nele.
static int g_escolhe = 0; static std::vector<std::wstring> g_noMenu;
static int falsoMenu(HMENU m) { g_noMenu.clear(); for (int i = 0; i < GetMenuItemCount(m); i++) { wchar_t t[200] = L""; GetMenuStringW(m, i, t, 200, MF_BYPOSITION); g_noMenu.push_back(t); } return g_escolhe; }
#define TrackPopupMenu(m, ...) falsoMenu(m)
// Fora da tela, copiar da janela traz qualquer coisa: a lista do Premiere, com keyframes marcados, é desenhada aqui.
static std::vector<POINT> g_losangos; static bool g_listaFalsa = false;
static BOOL falsaCopia(HDC m, int x, int y, int w, int h, HDC d, int dx, int dy, DWORD r) {
    if (!g_listaFalsa) return BitBlt(m, x, y, w, h, d, dx, dy, r);
    HBRUSH b = CreateSolidBrush(RGB(232, 110, 110));
    for (auto& c : g_losangos) { POINT q[] = {{c.x - dx - 6, c.y - dy}, {c.x - dx, c.y - dy - 6}, {c.x - dx + 6, c.y - dy}, {c.x - dx, c.y - dy + 6}}; HRGN g = CreatePolygonRgn(q, 4, WINDING); FillRgn(m, g, b); DeleteObject(g); }
    DeleteObject(b); return TRUE;
}
#define BitBlt falsaCopia
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include "versoes-teste.h"
#include <memory>
// Um painel de mentira: a função do lugar tem o código da do Premiere (27.0.1), porque é por ele que lugar.h a reconhece.
namespace lugar {
struct Falso {
    void** tabela; float x, y, w, h, e;  // o lugar, na medida de 100%
    static void* onde(void* n, float* r) { auto* f = (Falso*)n; r[0] = f->x * f->e; r[1] = f->y * f->e; r[2] = r[3] = f->e; return r; }
    static int* miolo(void* n, int* r, bool) { auto* f = (Falso*)n; r[0] = (int)f->x; r[1] = (int)f->y; r[2] = (int)f->w; r[3] = (int)f->h; return r; }
};
// Troca a função por esta, e o painel de painel + 0x40 por f.
inline Funcao falsa(Falso& f) {
    static void* tabela[10]; tabela[9] = (void*)Falso::onde; f.tabela = tabela;
    static const unsigned char codigo[] = {0x40, 0x53, 0x48, 0x83, 0xec, 0x30, 0x48, 0x8b, 0x49, 0x40, 0x33, 0xc0, 0x48, 0x89, 0x02, 0x48, 0x8b, 0xda, 0x48, 0x89, 0x42, 0x08, 0x48, 0x85, 0xc9, 0x74, 0x15, 0x41, 0xb0, 0x01,
        0x48, 0x8d, 0x54, 0x24, 0x20, 0xe8, 0x18, 0, 0, 0, 0x0f, 0x10, 0x00, 0x0f, 0x11, 0x03, 0x90, 0x90, 0x48, 0x8b, 0xc3, 0x48, 0x83, 0xc4, 0x30, 0x5b, 0xc3, 0xcc, 0xcc, 0xcc, 0xcc, 0xcc, 0xcc, 0xcc,
        0xff, 0x25, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0x50, 0x48};  // o miolo: salta para o de mentira; depois, a chamada que se procura
    static unsigned char* p = nullptr;
    if (!p) {
        p = (unsigned char*)VirtualAlloc(nullptr, 4096, MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
        memcpy(p, codigo, sizeof codigo);
        void* m = (void*)Falso::miolo; memcpy(p + 70, &m, 8);
    }
    return (Funcao)p;
}
}  // namespace lugar
static SHORT falsoTeclado(int) { return 0; }

static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)
static void bombear(int ms) {
    ULONGLONG f = GetTickCount64() + ms;
    MSG m;
    do { while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) { TranslateMessage(&m); DispatchMessageW(&m); } Sleep(1); } while (GetTickCount64() < f);
}
static COLORREF g_canto = 0;
static void foto(HWND h, const std::string& arq, bool pronta = false) {
    RECT r; GetClientRect(h, &r);
    HDC d = GetDC(nullptr), m = CreateCompatibleDC(d);
    BITMAPINFO b{}; b.bmiHeader = {sizeof(BITMAPINFOHEADER), r.right, -r.bottom, 1, 32, BI_RGB};
    void* px; HBITMAP bm = CreateDIBSection(d, &b, 0, &px, nullptr, 0);
    SelectObject(m, bm);
    // Fora da tela o Windows não desenha janela comum: ela mesma se desenha na imagem.
    if (pronta) { PrintWindow(h, m, 0); GdiFlush(); g_canto = GetPixel(m, 3, 3); }
    else PrintWindow(h, m, PW_CLIENTONLY | 2);
    FILE* f = fopen(arq.c_str(), "wb");
    BITMAPFILEHEADER fh{0x4D42, (DWORD)(54 + r.right * r.bottom * 4), 0, 0, 54};
    fwrite(&fh, 14, 1, f); fwrite(&b.bmiHeader, 40, 1, f); fwrite(px, r.right * r.bottom * 4, 1, f); fclose(f);
    DeleteDC(m); DeleteObject(bm); ReleaseDC(nullptr, d);
}
static std::string ouvir(HANDLE p, int ms = 1500) {
    std::string s; char b[4096]; DWORD n;
    for (ULONGLONG f = GetTickCount64() + ms; GetTickCount64() < f;) {
        bombear(5);
        if (PeekNamedPipe(p, nullptr, 0, nullptr, &n, nullptr) && n && ReadFile(p, b, sizeof b, &n, nullptr)) { s.append(b, n); if (s.back() == '\n') return s; }
    }
    return s;
}
// A próxima gravação, pulando leituras e mensagens ao vivo que saíram antes dela.
static std::string gravacao(HANDLE p) {
    std::string s;
    for (int i = 0; i < 8; i++) { s += ouvir(p, 400); size_t g = s[0] == 'G' ? 0 : s.find("\nG"); if (g != std::string::npos) { s = s.substr(g ? g + 1 : 0); return s.substr(0, s.find('\n') + 1); } }
    return "?\n";
}
static void falar(HANDLE p, const std::string& s) { DWORD n; std::string t = s + "\n.\n"; WriteFile(p, t.data(), (DWORD)t.size(), &n, nullptr); bombear(60); }
static void mouse(UINT m, int x, int y, WPARAM w = 0) { SendMessageW(g_graf.h, m, w, MAKELPARAM(x, y)); }

// Um efeito de mentira, com os campos onde o Premiere guarda os dele.
static int alturaFalsa(void* f) { return *(int*)((char*)f + 0x80) + 1; }
static void* g_tabela[8] = {nullptr, nullptr, nullptr, (void*)alturaFalsa};
struct EfeitoFalso { alignas(8) char b[0x100]{}; EfeitoFalso(const char* n, int topo, int alt, int rolou = 0) { *(void**)b = g_tabela; strcpy(b + 0x50, n); *(size_t*)(b + 0x60) = strlen(n); *(size_t*)(b + 0x68) = 15; *(int*)(b + 0x70) = topo; *(int*)(b + 0x80) = alt - 1; *(int*)(b + 0x9c) = rolou; } };
static size_t desenhoFalso(void*, void*, void*, void*) { return 7; }
// A linha que é uma caixinha: a tabela dela tem uma função que as outras não têm.
static void mostraFalsa(void*) {}
static void* g_tabelaCaixa[8] = {nullptr, nullptr, nullptr, (void*)alturaFalsa, nullptr, nullptr, (void*)mostraFalsa};

// Onde a caixinha está na linha, perguntado ao código do próprio Premiere. Ele tem duas funções parecidas, e a de nome mais óbvio (GetBounds) só
// dá o tamanho, com o canto em 0: a grade da âncora nunca apareceu do 2020 ao 2025. O controle e o nó são de mentira; o que roda no meio, não.
static void conferirLugarDaCaixinha(const Forma& f) {
    HMODULE j = GetModuleHandleW(L"UIFramework.dll"), era = g_modulos[1];
    auto* p = (const unsigned char*)GetProcAddress(j, "?GetControlViewImpl@CheckBoxControl@UIF@@MEBAPEAVControlViewImpl@2@XZ");
    const bool sei = p && p[9] == 0x48 && p[10] == 0x8d && p[11] == 0x82; CONFERE(sei);  // lea rax,[rdx+N]: onde começa a parte que sabe o lugar
    if (!sei) return;
    int onde; memcpy(&onde, p + 12, 4);
    static void *tNo[64], *tMiolo[64], *tControle[64], *no[2] = {tNo}, *miolo[2] = {tMiolo}, *controle[2] = {tControle};
    std::fill(tNo, tNo + 64, (void*)+[](void*, float* r, bool) -> void* { r[0] = 150; r[1] = 3; r[2] = r[3] = 14; return r; });
    std::fill(tMiolo, tMiolo + 64, (void*)+[](void*) -> void* { return no; });
    std::fill(tControle, tControle + 64, (void*)+[](void*) -> void* { return miolo; });
    g_modulos[1] = j; for (int i = 8; i < 16; i++) tMiolo[i] = acharNaDll("CheckBoxControlImpl@UIF@@", onde, i);
    g_modulos[1] = era; CONFERE(tMiolo[8] && tMiolo[15]);
    int r[4]{}; if (tMiolo[8]) f.lugarCaixa(controle, r);
    printf("  a caixinha em 150,3 com 14 de lado saiu em %d,%d %dx%d\n", r[0], r[1], r[2], r[3]); CONFERE(r[0] == 150 && r[1] == 3);
}
// As posições lidas em cada Premiere de DLLs instalado, do 2020 em diante. Versão nova na máquina entra sozinha.
static void conferirVersoes() {
    cadaPremiereDeDlls([](int ano) {
        g_largas = false;
        const bool ok = lerForma(acharNaDll);
        const Forma f = g_forma; g_forma = {};
        printf("Premiere %d: efeitos %x filhos %x topo %x vale %x rolou %x caixa %x altura %d desenha %d letra %d\n", ano, f.efeitos, f.filhos, f.topo, f.naoVale, f.rolou, f.caixa, f.altura, f.desenha, g_largas ? 2 : 1);
        CONFERE(ok && f.altura >= 0 && f.lugar && f.lugarCaixa);
        if (f.lugarCaixa) conferirLugarDaCaixinha(f);
        CONFERE(f.provaEm == f.altura && f.prova && f.prova != acharNaDll("EffectItem@HSL@@", 0, f.altura));  // a linha de caixinha se reconhece
        // Lidos à mão no 14.9.0 e no 24.0.0. No 2020 e no 2024 o nome é largo, e a DLL já diz isso antes do primeiro nome.
        if (ano == 2020) CONFERE(f.efeitos == 0x68 && f.filhos == 0x38 && f.topo == 0x70 && f.naoVale == 0x95 && f.rolou == 0xac && f.caixa == 0x3c8 && f.altura == 5 && f.desenha == 32 && g_largas);
        if (ano == 2024) CONFERE(f.efeitos == 0x90 && f.filhos == 0x40 && f.topo == 0x78 && f.naoVale == 0xa5 && f.rolou == 0xbc && f.caixa == 0x530 && f.altura == 4 && f.desenha == 28 && g_largas);
        // No 25.5.0 a DLL do Effect Controls não diz mais o nome das funções dela, e o mod recusava carregar. O nome do efeito já é estreito.
        if (ano == 2025) CONFERE(f.efeitos == 0x80 && f.filhos == 0x30 && f.topo == 0x68 && f.naoVale == 0x7d && f.rolou == 0x94 && f.caixa == 0x4c8 && f.altura == 2 && f.desenha == 29 && !g_largas);
    });
    g_largas = false;
    // No de um arquivo só, o lugar da caixinha vem do código dele. Reprovou numa versão nova? O mod não cai, mas perde a grade da âncora.
    cadaPremiereDeUmArquivoSo([](int ano) {
        g_forma = {}; const bool ok = lerForma(acharNaDll); const Forma f = g_forma; g_forma = {};
        printf("Premiere %d: caixa %x prova %d\n", ano, f.caixa, f.provaEm); CONFERE(ok && f.lugar && f.prova && f.caixa && !f.lugarCaixa);
        if (ano == 2026 || ano == 2027) CONFERE(f.caixa == 0x4f0 && f.provaEm == 6);  // lidos à mão no 26.5.0 e no 27.0.1
    });
    // O nome em letras largas, curto e comprido.
    alignas(8) char e[0x100]{}; g_forma.topo = 0x78; std::string n; wchar_t* s = (wchar_t*)(e + 0x58);
    wcscpy(s, L"Motion "); *(size_t*)(e + 0x68) = 7; *(size_t*)(e + 0x70) = 7; CONFERE(nomeDe(e, n) && n == "Motion");
    wchar_t c[] = L"Transformação "; *(wchar_t**)(e + 0x58) = c; *(size_t*)(e + 0x68) = wcslen(c); *(size_t*)(e + 0x70) = 15; CONFERE(nomeDe(e, n) && n == "Transformação");
    // A lista inteira nas formas do 14.9.0 e do 24.0.0: um Transform com o obturador, lido como no Premiere novo.
    static const auto lugarCaixa = [](const void*, int* r) -> void* { r[0] = 150; return r; };
    static int (*const alturaDaCaixa)(void*) = [](void* e) { return ((char*)e)[0x5f8] ? 40 : *(int*)((char*)e + 0x100); };
    for (const Forma fo : {Forma{0x68, 0x38, 0x70, 0x95, 0xac, 0x3c8, 5, 32, nullptr, lugarCaixa, 5, (void*)alturaDaCaixa}, Forma{0x90, 0x40, 0x78, 0xa5, 0xbc, 0x530, 4, 28, nullptr, lugarCaixa, 4, (void*)alturaDaCaixa}}) {
        g_forma = fo;
        struct Item {
            alignas(8) char b[0x600]{};
            Item(const Forma& f, const wchar_t* n, int topo, int alt, bool caixinha = false) {
                static void *tabs[2][8]; void** tab = tabs[caixinha]; std::fill(tab, tab + 8, nullptr); tab[f.altura] = (void*)+[](void* e) { return *(int*)((char*)e + 0x100); }; *(void**)b = tab;
                if (caixinha) tab[f.altura] = (void*)alturaDaCaixa;
                char* nome = b + f.topo - 0x20; wcscpy((wchar_t*)nome, n); *(size_t*)(nome + 0x10) = wcslen(n); *(size_t*)(nome + 0x18) = 7;
                *(int*)(b + f.topo) = topo; *(int*)(b + 0x100) = alt; *(int*)(b + f.rolou) = 30;
            }
        };
        Item ef(fo, L"Motion", 10, 90); char* q[24]{}; std::vector<std::unique_ptr<Item>> linhas; alignas(8) static void* caixa[16] = {caixa};
        for (int i = 0; i < 12; i++) { linhas.push_back(std::make_unique<Item>(fo, L"", 100 + i * 21, 21, i == 9)); q[i * 2] = linhas.back()->b; }
        *(void**)(q[18] + fo.caixa) = caixa; *(char***)(ef.b + fo.filhos) = q; *(char***)(ef.b + fo.filhos + 8) = q + 24; ef.b[fo.naoVale + 8] = 1; q[20][fo.naoVale] = 1;
        void* es[] = {ef.b, nullptr}; void* lista[64]{}; lista[fo.efeitos / 8] = es; lista[fo.efeitos / 8 + 1] = es + 2;
        Lista l; CONFERE(lerLista(lista, l) && l.es.size() == 1 && l.es[0].nome == "Motion" && l.es[0].topo == 10 && l.es[0].alt == 90 && l.rolou == 30);
        CONFERE(l.es[0].coluna == 150 && l.es[0].livres[0].topo == 289 && l.es[0].livres[0].alt == 21 && l.es[0].livres[1].alt == 0);
        // Interface fora de 100%: as linhas vêm na medida de 100%, e saem daqui em pontos da tela.
        g_e = 1.25f; { Lista m; CONFERE(lerLista(lista, m) && m.es[0].topo == 13 && m.es[0].alt == 113 && m.rolou == 38 && m.es[0].coluna == 188 && m.es[0].livres[0].topo == 361 && m.es[0].livres[0].alt == 26); } g_e = 1;
        g_forma.altura = -1; Lista v; CONFERE(!lerLista(lista, v));  // forma que não se conhece: não lê nada
    }
    g_forma = {}; g_largas = false;
    // A 80% o painel parecia não caber na janela, e o botão do gráfico sumia.
    { static lugar::Falso q; void* este[16]{}; este[8] = &q; g_forma.lugar = lugar::falsa(q); const RECT cli{0, 0, 730, 580};
      for (const float e : {.8f, 1.f, 1.25f}) { q.x = 350 / e; q.y = 40 / e; q.w = 370 / e; q.h = 520 / e; q.e = e; RECT r{}; CONFERE(lugarDe(este, cli, r) && g_e == e && std::abs(r.left - 350) <= 1 && std::abs(r.top - 40) <= 1 && std::abs(r.right - 720) <= 2 && std::abs(r.bottom - 560) <= 2 && naTela(100) == std::lround(100 * e)); }
      g_forma = {}; g_e = 1; }
}
// Dois relatos do 26.3.2 (01/01/2027) fechavam ao clicar no Effect Controls: um grupo de 12 linhas era tomado pelo Transform ("doze", aqui
// embaixo). O controle da caixinha era lido num lugar fixo, sem conferir se a linha era uma caixinha, e
// se ali não havia nada o mod caía. Um Premiere de mentira, de um arquivo só; o código que mostra a caixinha é o do 26.5, com o lugar trocado.
static void conferirCaixinha() {
    printf("caixinha fora do lugar (se o teste parar aqui, voltou a queda ao clicar no Effect Controls)\n"); fflush(stdout);
    static unsigned char mostra[] = {0x40, 0x53, 0x48, 0x83, 0xec, 0x20, 0x48, 0x8b, 0xd9, 0xe8, 2, 0x5d, 0xa6, 0xfd, 0x48, 0x8b, 0x8b, 0, 0, 0, 0, 0xb2, 1, 0x48, 0x8b, 1, 0x48, 0x83, 0xc4, 0x20, 0x5b, 0x48, 0xff, 0x60, 0x50};
    static unsigned posicao; static lugar::Falso q; q.x = 150; q.e = 1;
    static const Achar achar = [](const char* c, unsigned, unsigned i) -> void* { return strstr(c, "CheckboxParameter") ? i == posicao ? (void*)mostra : (void*)alturaFalsa : i == lugar::kNaTabela ? (void*)lugar::falsa(q) : nullptr; };
    static struct { alignas(8) char b[0x700]; } l[12]; static void *filhos[24], *cx[16], *caixa[12];
    // Coisas que não são o controle. Se alguma for usada como se fosse, a coluna sai 300, ou o teste cai. Fora do programa: tabela de classe mora nele.
    static float* dados = new float[64]; std::fill(dados, dados + 64, 300.f);
    static void *outro[16], *semTabela[16], *semPainel[16]; std::fill(outro, outro + 16, (void*)dados); std::copy(outro, outro + 16, semTabela); outro[0] = g_tabela;
    semPainel[0] = cx[0] = g_tabela; semPainel[9] = (void*)8; cx[9] = &q;
    static EfeitoFalso ef("Motion", 20, 21), doze("Tint", 20, 21); void *es[] = {&ef, nullptr}, *lista[64]{}; lista[0x90 / 8] = es; lista[0x98 / 8] = es + 2;
    for (int i = 0; i < 12; i++) { const EfeitoFalso e("", 41 + i * 21, 21); memcpy(l[i].b, e.b, sizeof e.b); filhos[i * 2] = l[i].b; }
    for (auto [e, n] : {std::pair{&ef, 8}, std::pair{&doze, 12}}) { *(void***)(e->b + 0x38) = filhos; *(void***)(e->b + 0x40) = filhos + n * 2; e->b[0x8d] = 1; }
    const std::string era = g_movimento; g_movimento = "Motion";
    // A coluna dos valores, ou -1 se a lista não foi lida. Sem a coluna o resto continua valendo.
    auto coluna = [&] { Lista x; return lerLista(lista, x) && x.es.size() == 1 && x.es[0].alt == 21 && (x.es[0].ancora.alt == 21 || !x.es[0].coluna || es[0] != &ef) ? x.es[0].coluna : -1; };
    for (const auto [p, onde] : {std::pair{6u, 0x4f0}, {6u, 0x4d0}, {5u, 0x508}}) for (const int i : {3, 9}) {
        es[0] = i == 3 ? &ef : &doze; posicao = p; memcpy(mostra + 17, &onde, 4); g_forma = {}; CONFERE(lerForma(achar));
        std::fill(caixa, caixa + 12, nullptr); caixa[3] = (void*)alturaFalsa; caixa[p] = mostra;
        auto em = [&](int o) -> void*& { return *(void**)(l[i].b + o); };
        em(0) = caixa; em(onde) = cx; CONFERE(coluna() == 150);
        if (onde != 0x4f0) for (void* v : {(void*)nullptr, (void*)1, (void*)dados, (void*)outro}) { em(0x4f0) = v; CONFERE(coluna() == 150); }  // no lugar antigo mora outra coisa
        for (void* v : {(void*)nullptr, (void*)1, (void*)0x3ff0000000000000, (void*)dados, (void*)semTabela, (void*)semPainel}) { em(onde) = v; CONFERE(coluna() == 0); }  // ainda sem controle
        em(0) = g_tabela; for (void* v : {(void*)nullptr, (void*)outro}) { em(onde) = em(0x4f0) = v; CONFERE(coluna() == 0); }                      // a linha não é uma caixinha
        // Premiere que não se conhece: sem a coluna, e mais nada muda.
        em(0) = caixa; em(onde) = em(0x4f0) = cx; posicao = 99; g_forma = {}; CONFERE(lerForma(achar) && coluna() == 0);
        em(onde) = em(0x4f0) = nullptr; em(0) = g_tabela;
    }
    g_forma = {}; g_movimento = era;
}

int main(int, char** v) {
    fala::g_lingua = fala::kPortugues;
    setvbuf(stdout, nullptr, _IONBF, 0);
    conferirVersoes(); conferirCaixinha();
    RegDeleteKeyW(HKEY_CURRENT_USER, TH_CHAVE);
    static const ThApi api = {
        [](size_t, void*, void*, void**) { return 1; }, [](size_t) { return 1; },
        [](size_t, const wchar_t* n) { return _wtoi(g_op[n].c_str()); },
        [](size_t, const wchar_t* n) { return _wcsdup(g_op[n].c_str()); }, [](wchar_t* p) { free(p); }, [](size_t, const wchar_t*) {}};
    g_thApi = &api;
    WNDCLASSW c{}; c.lpfnWndProc = DefWindowProcW; c.lpszClassName = L"pai"; c.hbrBackground = CreateSolidBrush(RGB(16, 32, 40)); RegisterClassW(&c);
    HWND pai = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"pai", L"", WS_POPUP | WS_CLIPCHILDREN, -4000, 0, 952, 904, nullptr, nullptr, nullptr, nullptr);
    ShowWindow(pai, SW_SHOWNOACTIVATE);
    bombear(50);
    g_temSaida = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    comecar();
    g_aberto = g_prontas = true; g_velocidade = false; g_salvas.clear();
    // Imita o sub-painel do Premiere: tabela, e o retângulo onde ele guarda.
    static void* objeto[16]; static char dentro[0x600]; objeto[0] = objeto; objeto[8] = dentro;
    auto lugar = [&](RECT r) { float f[] = {(float)r.left, (float)r.top, (float)(r.right - r.left), (float)(r.bottom - r.top)}; memcpy(dentro + 0x524, f, 16); PostMessageW(g_ctl, kDesenhou, 0, (LPARAM) new Lugar{pai, r, objeto, objeto[0]}); bombear(80); };
    lugar({323, 40, 928, 851});
    CONFERE(g_graf.h && IsWindowVisible(g_graf.h) && g_bot.h);
    g_fundo = RGB(16, 32, 40);
    wchar_t nome[80]; swprintf(nome, 80, L"\\\\.\\pipe\\ThresholdMods-curvas-%lu", GetCurrentProcessId());
    HANDLE p = CreateFileW(nome, GENERIC_READ | GENERIC_WRITE, 0, nullptr, OPEN_EXISTING, 0, nullptr);
    CONFERE(p != INVALID_HANDLE_VALUE);
    CONFERE(ouvir(p) == "L\n");
    foto(g_graf.h, std::string(v[1]) + "/vazio.bmp");
    auto K = [](double seg, const char* val, int m, double a, double b, double c, double d, const char* txt) { char x[260]; snprintf(x, 260, "K\t%lld\t%g\t%s\t%d\t%g\t%g\t%g\t%g\t%s", (long long)std::llround(seg * kTicks), seg, val, m, a, b, c, d, txt); return std::string("\n") + x; };
    std::string dados = "D\tn1\tClipe\t0.05\t0.7\t3600\t0\nP\tn1,1,0,M\tPosition\t1" + K(0, "0", 5, 0, .16, 0, .42, "0,0") + K(2, "0.5", 5, 0, .42, 0, .16, "0.3,0.4") +
        "\nP\tn1,1,1,M\tScale\t0" + K(0, "50", 5, 0, .1666667, 0, .8, "50") + K(1, "150", 5, 0, .8, 0, .1666667, "150") + K(2, "100", 0, -50, .1666667, 0, .1666667, "100") +
        "\nP\tn1,1,4,M\tRotation\t0" + K(0, "0", 4, 0, .1666667, 0, .1666667, "0") + K(2, "90", 0, 0, .1666667, 0, .1666667, "90") +
        "\nP\tn1,2,0,S\tShadow Color\t2" + K(0, "0", 0, 0, 0, 0, 0, "ffff0000ffff8001") + K(1, "1", 0, 0, 0, 0, 0, "ffffffff00001234");
    auto volta = [&] { ouvir(p, 250); falar(p, "R\n" + dados); selecionarNada(); g_livre = false; repintar(); bombear(30); };
    falar(p, dados);
    CONFERE(g_d.ps.size() == 4 && g_d.ps[1].ks.size() == 3 && g_ativas.size() == 1);
    foto(g_graf.h, std::string(v[1]) + "/posicao.bmp");
    auto alvo = [&](int id) { for (auto& a : g_alvos) if (a.id == id) return a.r; CONFERE(!"alvo"); return RECT{}; };
    auto clicar = [&](int id, WPARAM w = 0) { RECT r = alvo(id); mouse(WM_LBUTTONDOWN, r.left + 8, r.top + 8, w); mouse(WM_LBUTTONUP, r.left + 8, r.top + 8); bombear(30); };
    auto itens = [&](const std::string& s) { return partir(s.substr(0, s.size() - 1), '\t'); };
    auto arrasta = [&](float x, float y, float dx, float dy) { mouse(WM_LBUTTONDOWN, (int)x, (int)y, MK_LBUTTON); mouse(WM_MOUSEMOVE, (int)(x + dx / 2), (int)(y + dy / 2), MK_LBUTTON); mouse(WM_MOUSEMOVE, (int)(x + dx), (int)(y + dy), MK_LBUTTON); };
    auto solta = [&](float x, float y) { mouse(WM_LBUTTONUP, (int)x, (int)y); };
    comando(kFicha + 1); bombear(30);
    CONFERE(g_ativas.count("n1,1,1,M") && g_ativas.size() == 1);
    foto(g_graf.h, std::string(v[1]) + "/escala.bmp");
    // sem seleção, a curva pronta vale para todos os trechos: uma gravação só, com o que havia antes
    clicar(kPreset + 7);
    std::string s = gravacao(p);
    auto cs = itens(s);
    CONFERE(cs.size() == 4 && cs[0] == "G" && cs[1] == "n1,1,1,M" && partir(cs[2], '|').size() == 3 && partir(cs[3], '|').size() == 3 && cs[2] != cs[3]);
    auto k0 = partir(partir(cs[2], '|')[0], ':');
    CONFERE(k0.size() == 8 && k0[1] == "5" && std::fabs(numero(k0[4]) - 100 * 1.56 / .34) < .01 && std::fabs(numero(k0[5]) - .34) < 1e-6 && k0[7] == "50");
    CONFERE(g_gravando == 1);
    volta();
    CONFERE(g_gravando == 0);
    // Posição: o caminho não anda para trás, então a curva que passa do ponto ganha um keyframe em cada virada, e o movimento é o do desenho
    {
        const auto eram = g_ativas; const double q0 = g_d.quadro;
        g_ativas = {"n1,1,0,M"};
        // Cada leitura troca a lista inteira: uma referência guardada apontaria para a velha.
        #define KS (g_d.ps[0].ks)
        auto pos = [](const Chave& k) { auto x = partir(k.txt, ','); return std::pair{numero(x[0]), numero(x[1])}; };
        // O maior desvio, em fração do trecho de a até b, entre onde a imagem passa e onde o desenho da curva manda.
        auto desvio = [&](const Curva& c, int a, int b) {
            double pior = 0; auto [ax, ay] = pos(KS[a]); auto [bx, by] = pos(KS[b]); const double D2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay), t0 = KS[a].t, T = KS[b].t - t0;
            auto prog = [&](int k) { auto [x, y] = pos(KS[k]); return ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / D2; };
            const Bez e{{0, std::max(c.x1, .001), std::min(c.x2, .999), 1}, {0, c.y1, c.y2, 1}};
            for (int i = 0; i <= 400; i++) {
                const double t = T * i / 400; int k = a; while (k + 1 < b && t + t0 >= KS[k + 1].t) k++;
                const Bez z = bez(g_d.ps[0], k); const double f = (cub(z.v, achaU(z, t + t0)) - KS[k].v) / (KS[k + 1].v - KS[k].v);
                pior = std::max(pior, std::fabs(prog(k) + (prog(k + 1) - prog(k)) * f - cub(e.v, achaU(e, t / T))));
            }
            return pior;
        };
        auto usa = [&](int qual, double quadro = 0) { g_d.quadro = quadro; aplicar(kProntas[qual].c); std::string r = gravacao(p); g_gravando = 0; return itens(r); };
        for (auto [qual, n] : {std::pair{7, 3}, {8, 3}, {9, 4}}) {
             volta(); g_ativas = {"n1,1,0,M"};
            auto ci = usa(qual);
            CONFERE((int)KS.size() == n && desvio(kProntas[qual].c, 0, n - 1) < 1e-6 && g_erro.empty() && g_d.ps[1].ks.size() == 3);
            CONFERE(KS.front().reto == 0 && KS.back().reto == 0 && KS[1].reto == 2 && KS[1].a[0] == 0 && KS[1].a[2] == 0 && KS[0].txt == "0,0" && KS[n - 1].txt == "0.3,0.4");
            CONFERE(ci.size() == 4 && ci[1] == "n1,1,0,M"); if (ci.size() == 4) { auto l = partir(ci[2], '|'); CONFERE((int)l.size() == n && partir(l[1], ':').back() == "vira" && partir(l[0], ':').size() == 8 && partir(ci[3], '|').size() == 2); }
            // no quadro certo, o desvio é o de menos de um quadro
            volta(); g_ativas = {"n1,1,0,M"}; usa(qual, .05); CONFERE((int)KS.size() == n && std::fabs(KS[1].t / .05 - std::round(KS[1].t / .05)) < 1e-9 && desvio(kProntas[qual].c, 0, n - 1) < .05);
            // outra por cima: as viradas saem, e a curva é a de sempre. Com os dois da ponta selecionados também, como no rodapé
            for (bool sel : {false, true}) { volta(); g_ativas = {"n1,1,0,M"}; usa(qual); if (sel) { selecionarNada(); KS.front().sel = KS.back().sel = true; } usa(1); CONFERE(KS.size() == 2 && desvio(kProntas[1].c, 0, 1) < 1e-6 && std::fabs(KS[1].v - .5) < 1e-12); }
        }
        // "Ultrapassa" duas vezes não soma viradas; e um keyframe da pessoa nunca é tirado, mesmo passando do ponto
        volta(); g_ativas = {"n1,1,0,M"}; usa(7); usa(7); CONFERE(KS.size() == 3);
        KS[1].reto = 1; usa(1); CONFERE(KS.size() == 3 && g_erro.empty());
        // no meio do caminho, quem recebe a imagem de costas passa reto; parado no mesmo lugar, não precisa
        for (bool longe : {true, false}) { volta(); g_ativas = {"n1,1,0,M"}; Chave f = KS[1]; f.t = 3; f.tk = KS[0].tk + 3 * (long long)kTicks; f.txt = longe ? "0.9,0.1" : "0.3,0.4"; KS.push_back(f); caminho(g_d.ps[0], g_d.ps[0]); g_antes = g_d.ps; selecionarNada(); KS[0].sel = KS[1].sel = true; usa(7);
          CONFERE(KS.size() == 4 && KS[2].reto == (longe ? kDobra : 0) && KS[2].txt == "0.3,0.4" && KS[3].reto == 0 && desvio(kProntas[7].c, 0, 2) < 1e-6); }
        // a ponta volta a ser como era quando a curva sai; a que a pessoa puxou, ou deixou reta, nem muda
        for (int era : {0, 1, (int)kMao}) { volta(); g_ativas = {"n1,1,0,M"}; Chave f = KS[1]; f.t = 3; f.tk = KS[0].tk + 3 * (long long)kTicks; f.txt = "0.9,0.1"; KS[1].reto = era; KS.push_back(f); caminho(g_d.ps[0], g_d.ps[0]); g_antes = g_d.ps; auto dois = [&] { selecionarNada(); KS.front().sel = true; for (auto& k : KS) if (k.txt == "0.3,0.4") k.sel = true; };
          dois(); auto ci = usa(7); CONFERE(KS.size() == 4 && KS[2].reto == (era ? era : (int)kDobra)); if (ci.size() == 4) { auto l = partir(ci[2], '|'); CONFERE(partir(l[2], ':').size() == (era == kMao ? 8u : 9u) && partir(l[3], ':').size() == 8); } else CONFERE(!"gravou");
          dois(); usa(1); CONFERE(KS.size() == 3 && KS[1].reto == era); }
        // trecho de dois quadros: não há onde pôr a virada, e ele avisa
        volta(); g_ativas = {"n1,1,0,M"}; usa(7, 1.5); CONFERE(KS.size() == 2 && !g_erro.empty() && KS[0].a[2] > 0); g_erro.clear();
        // o que o script leu de um projeto salvo
        { std::string d2 = dados; d2.replace(d2.find("0.3,0.4") + 7, 0, "\tvira"); g_gravando = 0; falar(p, d2); CONFERE(KS[1].reto == 2 && KS[0].reto == 0); }
        #undef KS
        g_d.quadro = q0; g_gravando = 0; volta(); g_ativas = eram; bombear(30);
    }
    // o desenho do painel do Premiere não passa por cima das nossas janelas, nem se ele trocar a região dele no meio
    {
        RECT r, t; GetWindowRect(g_graf.h, &r); MapWindowPoints(nullptr, pai, (POINT*)&r, 2); GetClientRect(pai, &t);
        HDC d = GetDC(nullptr), m = CreateCompatibleDC(d); HBITMAP bm = CreateCompatibleBitmap(d, t.right, t.bottom); HGDIOBJ era = SelectObject(m, bm); HBRUSH b = CreateSolidBrush(RGB(200, 0, 0));
        PatBlt(m, 0, 0, t.right, t.bottom, BLACKNESS); SaveDC(m); poupar(pai, m); SelectClipRgn(m, nullptr); FillRect(m, &t, b); RestoreDC(m, -1);
        CONFERE(GetPixel(m, (r.left + r.right) / 2, (r.top + r.bottom) / 2) == 0 && GetPixel(m, r.left, r.top) == 0 && GetPixel(m, r.left - 1, r.top) == RGB(200, 0, 0) && GetPixel(m, 5, 5) == RGB(200, 0, 0));
        DeleteObject(b); SelectObject(m, era); DeleteObject(bm); DeleteDC(m); ReleaseDC(nullptr, d);
    }
    // alça: ao vivo no caminho, uma gravação no fim
    CONFERE(oQueTem({(LONG)px(.8), (LONG)py(g_d.ps[1], 150)}).t != kAlca);
    g_d.ps[1].ks[0].sel = true;
    Bez z = bez(g_d.ps[1], 0);
    float x = px(z.t[1]), y = py(g_d.ps[1], z.v[1]);
    arrasta(x, y, 40, -60);
    CONFERE(g_arr.g == kPuxaAlca && g_arr.k == 0);
    s = ouvir(p);
    CONFERE(s[0] == 'V');
    solta(x + 40, y - 60);
    s = gravacao(p);
    CONFERE(s[0] == 'G' && itens(s).size() == 4 && itens(s)[2] != itens(s)[3]);
    volta();
    // a alça do meio leva a do outro lado junto, porque as duas estão alinhadas
    g_d.ps[1].ks[1].sel = true; z = bez(g_d.ps[1], 0); x = px(z.t[2]); y = py(g_d.ps[1], z.v[2]);
    arrasta(x, y, 0, 50);
    CONFERE(g_arr.g == kPuxaAlca && g_arr.k == 1 && g_d.ps[1].ks[1].a[0] != 0 && g_d.ps[1].ks[1].a[0] == g_d.ps[1].ks[1].a[2]);
    // perto da horizontal gruda; perder o mouse desfaz
    mouse(WM_MOUSEMOVE, (int)x + 20, (int)py(g_d.ps[1], g_d.ps[1].ks[1].v) + 3, MK_LBUTTON);
    CONFERE(g_d.ps[1].ks[1].a[0] == 0);
    mouse(WM_MOUSEMOVE, (int)x, (int)y + 50, MK_LBUTTON);
    SendMessageW(g_graf.h, WM_CAPTURECHANGED, 0, 0);
    CONFERE(g_arr.g == kParado && g_d.ps[1].ks[1].a[0] == 0);
    ReleaseCapture();
    volta();
    // mover um keyframe: quadro certo, valor junto, origem guardada
    x = px(1); y = py(g_d.ps[1], 150);
    arrasta(x, y, px(1.52) - px(1), 40);
    foto(g_graf.h, std::string(v[1]) + "/mover.bmp");
    solta(px(1.52), y + 40);
    s = gravacao(p);
    auto m1 = partir(partir(itens(s)[2], '|')[1], ':');
    CONFERE(s[0] == 'G' && std::llabs(atoll(m1[0].c_str()) - std::llround(1.5 * kTicks)) < 2 && atoll(m1[6].c_str()) == std::llround(kTicks) && numero(m1[7]) < 150 && numero(m1[7]) > 80);
    volta();
    // arrastar o último para cima de outro junta os dois, e a lista encolhe com o mouse ainda no número antigo: a dica lia depois do fim
    // da memória, e com muitos keyframes o Premiere caía. Com o F9 por cima de uma virada, o mesmo
    {
        x = px(2); y = py(g_d.ps[1], 100);
        mouse(WM_MOUSEMOVE, (int)x, (int)y); CONFERE((g_sobre == Acerto{kKf, 1, 2, 0}) && !dica().empty());
        arrasta(x, y, px(1) - px(2), 0);
        CONFERE(g_d.ps[1].ks.size() == 2 && g_sobre.b == 2 && dica().empty());
        SendMessageW(g_graf.h, WM_CAPTURECHANGED, 0, 0); ReleaseCapture(); CONFERE(g_d.ps[1].ks.size() == 3);
        volta();
        const auto eram = g_ativas; g_ativas = {"n1,1,0,M"};
        aplicar(kProntas[7].c); CONFERE(g_d.ps[0].ks.size() == 3);
        g_sobre = {kKf, 0, 2, 0}; comando(kSuave); CONFERE(g_d.ps[0].ks.size() == 2 && g_sobre.b == 2 && dica().empty());
        gravacao(p); g_sobre = {}; g_gravando = 0; g_ativas = eram; volta();
    }
    // mover na lista do Premiere: ele guarda a velocidade, e a curva passaria do ponto
    {
        struct T { double seg, v, a[4]; int m = 5; };
        auto monta = [&](std::vector<T> ks, int tipo = 0) { std::string r = "D\tn1\tClipe\t0.05\t0.7\t3600\t0\nP\tn1,1,1,M\tScale\t" + std::to_string(tipo); for (auto& k : ks) { char b[40]; snprintf(b, 40, "%g", k.v); char x[260]; snprintf(x, 260, "\nK\t%lld\t%.12g\t%g\t%d\t%.12g\t%.12g\t%.12g\t%.12g\t%s", (long long)std::llround(k.seg * kTicks), k.seg, k.v, k.m, k.a[0], k.a[1], k.a[2], k.a[3], b); r += x; } return r; };
        auto novo = [&](const std::string& r) { ouvir(p, 60); g_pediu = false; falar(p, r); std::string z = ouvir(p, 120); size_t i = z[0] == 'V' ? 0 : z.find("\nV"); return i == std::string::npos ? std::string() : z.substr(i ? i + 1 : 0, z.find('\n', i + 1) - (i ? i + 1 : 0)); };
        auto formato = [&](int seg) { std::vector<double> r; auto& q = g_d.ps[0]; for (int i = 0; i <= 40; i++) r.push_back((valorEm(q, q.ks[seg].t + (q.ks[seg + 1].t - q.ks[seg].t) * i / 40.0001) - q.ks[seg].v) / (q.ks[seg + 1].v - q.ks[seg].v)); return r; };
        auto igualF = [](const std::vector<double>& a, const std::vector<double>& b) { for (size_t i = 0; i < a.size(); i++) if (std::fabs(a[i] - b[i]) > 1e-4) return false; return true; };
        // "Chega macio" de 0 a 100 em 1 s
        const T A{0, 0, {0, 1. / 6, 625, .16}}, B{1, 100, {0, .7, 0, 1. / 6}};
        for (bool aberto : {true, false}) for (double para : {3., .3}) {
            g_aberto = aberto;
            falar(p, "R\n" + monta({A, B})); auto f0 = formato(0);
            T C = B; C.seg = para; std::string m = novo(monta({A, C}));
            CONFERE(!m.empty()); if (m.empty()) continue;
            auto c = partir(m, '\t'); auto k = partir(partir(c[2], '|')[0], ':');
            CONFERE(c.size() == 4 && c[1] == "n1,1,1,M" && std::fabs(numero(k[2 + 2]) - 625 / para) < 1e-6 && numero(k[5]) == .16 && k[0] == k[6]);
            CONFERE(igualF(f0, formato(0)));
            CONFERE(partir(partir(c[2], '|')[1], ':') == partir(partir(c[3], '|')[1], ':'));  // quem não muda vai igual
            // Ctrl+Z que devolve só o tempo: refaz de volta. O que devolve tudo: nada a fazer
            T A2 = A; A2.a[2] = 625 / para; m = novo(monta({A2, B})); CONFERE(!m.empty() && igualF(f0, formato(0)) && std::fabs(g_d.ps[0].ks[0].a[2] - 625) < 1e-6);
            novo(monta({A, C})); CONFERE(novo(monta({A, B})).empty() && igualF(f0, formato(0)));
        }
        g_aberto = true;
        // entortou com o mod desligado e foi lido assim: o Ctrl+Z para o que já valeu não é "corrigido" de novo
        { T C = B; C.seg = 2.8; falar(p, "R\n" + monta({A, B})); falar(p, "R\n" + monta({A, C})); CONFERE(novo(monta({A, B})).empty() && g_d.ps[0].ks[0].a[2] == 625); }
        // mudou a velocidade, o valor, ou nada: é da pessoa, não se mexe. A nossa gravação também não
        falar(p, "R\n" + monta({A, B})); CONFERE(novo(monta({A, B})).empty());
        { T C = B; C.v = 60; CONFERE(novo(monta({A, C})).empty()); C = A; C.a[2] = 300; CONFERE(novo(monta({C, B})).empty()); }
        falar(p, "R\n" + monta({A, B})); { T C = B; C.seg = 2; CONFERE(novo("R\n" + monta({A, C})).empty()); }
        // andaram todos juntos, ou tudo é reto: nada entorta
        falar(p, "R\n" + monta({A, B})); { T C = A, D = B; C.seg = .5; D.seg = 1.5; CONFERE(novo(monta({C, D})).empty()); }
        { T C = A, D = B; C.m = D.m = 0; falar(p, "R\n" + monta({C, D})); D.seg = 2; CONFERE(novo(monta({C, D})).empty()); }
        // o primeiro também se move, e com dois juntos só os trechos das pontas mudam
        const T E{2, 20, {-300, .3, 0, 1. / 6}}, F{3, 80, {0, .5, 0, 1. / 6}}; const T M{1, 100, {0, .7, -400, .2}};
        falar(p, "R\n" + monta({A, M, E, F})); std::vector<double> fs[3] = {formato(0), formato(1), formato(2)};
        { T m2 = M, e2 = E; m2.seg = 1.6; e2.seg = 2.6; CONFERE(!novo(monta({A, m2, e2, F})).empty()); for (int i = 0; i < 3; i++) CONFERE(igualF(fs[i], formato(i))); }
        falar(p, "R\n" + monta({A, M, E, F})); { T a2 = A; a2.seg = .8; CONFERE(!novo(monta({a2, M, E, F})).empty() && igualF(fs[0], formato(0))); }
        // passou por cima do vizinho: nenhum trecho sai da faixa dos dois valores
        auto dentro = [&] { auto& q = g_d.ps[0]; for (size_t i = 0; i + 1 < q.ks.size(); i++) for (int j = 0; j < 40; j++) { double x = valorEm(q, q.ks[i].t + (q.ks[i + 1].t - q.ks[i].t) * j / 40.), a = std::min(q.ks[i].v, q.ks[i + 1].v), b = std::max(q.ks[i].v, q.ks[i + 1].v); if (x < a - .01 || x > b + .01) return false; } return true; };
        falar(p, "R\n" + monta({A, M, E, F})); { T m2 = M; m2.seg = 2.5; CONFERE(!novo(monta({A, E, m2, F})).empty() && dentro()); }
        // caiu em cima de outro, e ele sumiu
        falar(p, "R\n" + monta({A, M, E, F})); { T m2 = M; m2.seg = 2; novo(monta({A, m2, F})); CONFERE(dentro()); }
        // Alças sempre retas: a que foi puxada na lista do Premiere volta para a horizontal
        {
            const T N0{0, 0, {0, 1. / 6, 0, .4}}, N1{1, 100, {0, .4, 0, .4}}, N2{2, 50, {0, .4, 0, 1. / 6}};
            T sobe = N1; sobe.a[0] = sobe.a[2] = 300;
            falar(p, "R\n" + monta({N0, N1, N2})); CONFERE(novo(monta({N0, sobe, N2})).empty() && !dentro());  // desligada, é da pessoa
            g_op[L"retas"] = L"1"; SendMessageW(g_ctl, kAjustes, 0, 0);
            g_ult.clear(); falar(p, monta({N0, sobe, N2})); CONFERE(!dentro());  // já estava assim: fica
            falar(p, "R\n" + monta({N0, N1, N2})); std::string m = novo(monta({N0, sobe, N2})); CONFERE(m.empty());  // e o Ctrl+Z até ela também
            falar(p, "R\n" + monta({N0, N1, N2})); T s2 = sobe; s2.a[0] = s2.a[2] = 280; s2.a[3] = .7; m = novo(monta({N0, s2, N2}));
            CONFERE(!m.empty() && dentro()); { auto& a = g_d.ps[0].ks[1].a; CONFERE(!a[0] && !a[2] && a[3] == .7 && a[1] == .4); }
            // tipo trocado no Premiere: o lado reto continua reto, o outro deita
            T r0 = N0, r1 = N1; r0.m = r1.m = 0; falar(p, "R\n" + monta({r0, r1, N2})); T b1 = N1; b1.a[0] = 100; b1.a[2] = 90; novo(monta({r0, b1, N2}));
            CONFERE(g_d.ps[0].ks[1].a[0] == 100 && g_d.ps[0].ks[1].a[2] == 0);
            // feita no gráfico: fica
            falar(p, "R\n" + monta({N0, N1, N2})); s2.a[0] = 270; CONFERE(novo("R\n" + monta({N0, s2, N2})).empty() && g_d.ps[0].ks[1].a[0] == 270);
            // e fica também quando a resposta chega com a agulha já sendo arrastada, e só a leitura seguinte vê o que mudou
            for (char tipo : {'G', 'V'}) {
                falar(p, "R\n" + monta({N0, N1, N2})); comecar_mudanca(); g_valeram.clear(); g_inteiras.clear();
                g_d.ps[0].ks[0].a[2] = 160; g_d.ps[0].ks[1].a[0] = 35; gravar(tipo);
                T q0 = N0, q1 = N1; q0.a[2] = 160; q1.a[0] = 35;
                g_arr.g = kAgulha; falar(p, (tipo == 'G' ? "R\n" : "") + monta({q0, q1, N2})); g_arr = {}; g_gravando = 0;
                CONFERE(novo(monta({q0, q1, N2})).empty() && g_d.ps[0].ks[0].a[2] == 160 && g_d.ps[0].ks[1].a[0] == 35);
            }
            // valor trocado: o formato acompanha
            falar(p, "R\n" + monta({A, B})); auto f0 = formato(0); { T C = B; C.v = 40; CONFERE(!novo(monta({A, C})).empty() && igualF(f0, formato(0))); }
            g_op[L"retas"] = L"0"; SendMessageW(g_ctl, kAjustes, 0, 0); g_valeram.clear();
        }
        // no gráfico: passagem lisa pelo do meio, espremendo um lado, não passa do ponto
        const T L0{0, 0, {0, 1. / 6, 0, .33}}, L1{1, 50, {50, .33, 50, .33}}, L2{2, 100, {0, .33, 0, 1. / 6}};
        falar(p, "R\n" + monta({L0, L1, L2})); comecar_mudanca(); g_antes[0].ks[1].sel = true; g_ativas = {"n1,1,1,M"};
        refazer(false, [](const Prop&, double& t, double&) { t = .1; }); CONFERE(dentro() && g_d.ps[0].ks[1].a[0] == g_d.ps[0].ks[1].a[2] && g_d.ps[0].ks[1].a[0] > 50);
        // e passando por cima do vizinho com o mouse
        falar(p, "R\n" + monta({A, M, E, F})); comecar_mudanca(); g_antes[0].ks[1].sel = true;
        refazer(false, [](const Prop&, double& t, double&) { t = 2.5; }); CONFERE(g_d.ps[0].ks[2].v == 100 && dentro());
        g_ativas.clear(); g_ult.clear(); g_antes.clear();
        volta(); comando(kFicha + 1); bombear(30);
    }
    // laço pega os três; a caixa escala em volta do lado oposto
    arrasta((float)g_rArea.left + 2, (float)g_rArea.top + 2, (float)(g_rArea.right - 4), (float)(g_rArea.bottom - g_rArea.top - 4));
    CONFERE(g_arr.g == kLaco);
    foto(g_graf.h, std::string(v[1]) + "/laco.bmp");
    solta((float)g_rArea.right - 2, (float)g_rArea.bottom - 2);
    CONFERE(selecionados() == 3);
    D2D1_RECT_F cx;
    CONFERE(caixa(cx));
    foto(g_graf.h, std::string(v[1]) + "/caixa.bmp");
    auto q = canto(cx, 3);
    arrasta(q.x, q.y, px(0) - px(1), 0);
    CONFERE(g_arr.g == kEscala);
    solta(q.x + px(0) - px(1), q.y);
    CONFERE(std::fabs(g_d.ps[1].ks[1].t - .5) < .03 && std::fabs(g_d.ps[1].ks[2].t - 1) < .03 && g_d.ps[1].ks[2].v == 100 && g_d.ps[1].ks[0].t == 0);
    volta();
    for (auto& k : g_d.ps[1].ks) k.sel = true;
    CONFERE(caixa(cx)); q = canto(cx, 1);
    arrasta(q.x, q.y, 0, (py(g_d.ps[1], 50) - py(g_d.ps[1], 150)) / 2);
    solta(q.x, q.y + (py(g_d.ps[1], 50) - py(g_d.ps[1], 150)) / 2);
    CONFERE(std::fabs(g_d.ps[1].ks[1].v - 100) < 2 && std::fabs(g_d.ps[1].ks[2].v - 75) < 2 && g_d.ps[1].ks[0].v == 50 && g_d.ps[1].ks[1].t == 1);
    volta();
    // na velocidade a caixa envolve a curva e só mexe no tempo; o valor não muda
    g_velocidade = true; for (auto& k : g_d.ps[1].ks) k.sel = true; enquadrar(false); bombear(60);
    CONFERE(caixa(cx) && cx.bottom - cx.top > 100); foto(g_graf.h, std::string(v[1]) + "/caixa-velocidade.bmp");
    q = canto(cx, 1); CONFERE(oQueTem({(LONG)q.x, (LONG)q.y}).t != kAlcaCaixa);
    q = canto(cx, 3); arrasta(q.x, q.y, px(0) - px(1), 0); CONFERE(g_arr.g == kEscala); solta(q.x + px(0) - px(1), q.y);
    CONFERE(std::fabs(g_d.ps[1].ks[1].t - .5) < .03 && std::fabs(g_d.ps[1].ks[2].t - 1) < .03 && g_d.ps[1].ks[0].v == 50 && g_d.ps[1].ks[1].v == 150 && g_d.ps[1].ks[2].v == 100);
    gravacao(p); g_velocidade = false; volta(); bombear(60);
    // keyframe novo sem mudar o desenho
    double v3 = valorEm(g_d.ps[1], .3), v7 = valorEm(g_d.ps[1], .7);
    criar(1, .5);
    CONFERE(g_d.ps[1].ks.size() == 4 && std::fabs(valorEm(g_d.ps[1], .3) - v3) < 1e-6 && std::fabs(valorEm(g_d.ps[1], .7) - v7) < 1e-6 && g_d.ps[1].ks[1].sel);
    CONFERE(partir(itens(gravacao(p))[2], '|').size() == 4);
    volta();
    // tipos, copiar, colar, inverter, apagar
    g_d.ps[1].ks[1].sel = true; comando(kEntrada);
    CONFERE(g_d.ps[1].ks[1].a[0] == 0 && std::fabs(g_d.ps[1].ks[1].a[1] - 1. / 3) < 1e-9 && std::fabs(g_d.ps[1].ks[1].a[3] - .1666667) < 1e-6);
    volta();
    comando(kFerReta); CONFERE(g_d.ps[1].ks[0].modo == kReta && g_d.ps[1].ks[1].modo == kReta); volta();
    comando(kFerParada); CONFERE(g_d.ps[1].ks[0].modo == kParada); volta();
    for (auto& k : g_d.ps[1].ks) k.sel = true;
    comando(kEspelhar);
    CONFERE(g_d.ps[1].ks[0].v == 100 && g_d.ps[1].ks[2].v == 50 && g_d.ps[1].ks[1].t == 1 && std::fabs(g_d.ps[1].ks[2].a[1] - .8) < 1e-6);
    volta();
    g_d.ps[1].ks[0].sel = g_d.ps[1].ks[1].sel = true; comando(kCopiar); g_d.agulha = 3; comando(kColar);
    CONFERE(g_d.ps[1].ks.size() == 5 && std::fabs(g_d.ps[1].ks[3].t - 3) < 1e-6 && std::fabs(g_d.ps[1].ks[4].t - 4) < 1e-6 && g_d.ps[1].ks[4].v == 150);
    volta();
    g_d.ps[1].ks[2].sel = true; comando(kApagar); CONFERE(g_d.ps[1].ks.size() == 2); volta();
    g_d.ps[1].ks[0].sel = g_d.ps[1].ks[1].sel = true; comando(kApagar); CONFERE(g_d.ps.size() == 3 && g_erro.empty() && !g_ativas.empty()); volta();
    // todos: a lista nova vai vazia, com a antiga do lado; os outros continuam no gráfico
    comando(kFicha + 1); while (!ouvir(p, 150).empty()) {} { std::string id = g_d.ps[1].id, veio; for (auto& k : g_d.ps[1].ks) k.sel = true; comando(kApagar); veio = gravacao(p); CONFERE(g_d.ps.size() == 3); CONFERE(veio.find("G\t" + id + "\t\t") == 0); bombear(60); } volta(); comando(kFicha + 1);
    // cor não suaviza, mas se move; ponto não anda para trás, nem na virada que a curva criou; parada não tem alça
    comando(kFicha + 3); bombear(30); clicar(kPreset); CONFERE(!g_erro.empty() && ouvir(p, 200).find('G') == std::string::npos);
    x = px(1); y = py(g_d.ps[3], 1); arrasta(x, y, px(1.5) - x, 30); solta(px(1.5), y + 30);
    CONFERE(std::fabs(g_d.ps[3].ks[1].t - 1.5) < 1e-6 && g_d.ps[3].ks[1].txt == "ffffffff00001234"); volta();
    comando(kFicha); bombear(30); clicar(kPreset + 7);
    { auto& q = g_d.ps[0].ks; CONFERE(q.size() == 3); for (size_t i = 0; i + 1 < q.size(); i++) { const double T = q[i + 1].t - q[i].t, L = q[i + 1].v - q[i].v; CONFERE(q[i].a[2] >= 0 && q[i + 1].a[0] >= 0 && q[i].a[2] * q[i].a[3] * T <= L + 1e-9 && q[i + 1].a[0] * q[i + 1].a[1] * T <= L + 1e-9); } } volta();
    comando(kFicha + 2); D2D1_POINT_2F al; g_d.ps[2].ks[0].sel = true; CONFERE(!lugarAlca(g_d.ps[2], 0, 1, al));
    // várias juntas, cada uma na sua altura
    selecao(0, true); selecao(1, true); CONFERE(g_ativas.size() == 3); bombear(30); clicar(kNome + 1); CONFERE(principal() == 1); g_d.ps[1].ks[0].sel = g_d.ps[1].ks[1].sel = true; repintar(); bombear(20);
    foto(g_graf.h, std::string(v[1]) + "/varias.bmp");
    comando(kFicha + 1); bombear(30);
    // velocidade: a alça muda só a velocidade daquele lado; arrastar o keyframe não muda o valor
    volta(); clicar(kVelocidade); CONFERE(g_velocidade);
    g_d.ps[1].ks[1].sel = true; repintar(); bombear(30);
    CONFERE(lugarAlca(g_d.ps[1], 1, 1, al));
    CONFERE(std::fabs(al.y - py(g_d.ps[1], g_d.ps[1].ks[1].a[2])) < .01);
    foto(g_graf.h, std::string(v[1]) + "/velocidade.bmp");
    D2D1_POINT_2F ae; CONFERE(lugarAlca(g_d.ps[1], 1, 0, ae));
    { double quer = doN(g_d.ps[1], ny((int)ae.y - 60));
      arrasta(ae.x, ae.y, 0, -60); CONFERE(g_arr.g == kPuxaAlca && g_arr.lado == 0); mouse(WM_MOUSEMOVE, (int)ae.x, (int)ae.y - 60, MK_LBUTTON);
      CONFERE(std::fabs(g_d.ps[1].ks[1].a[0] - quer) < 1e-6 * (1 + std::fabs(quer)) && g_d.ps[1].ks[1].v == 150); solta(ae.x, ae.y - 60); }
    volta();
    x = px(1); y = py(g_d.ps[1], altura(g_d.ps[1], 1, 0)); arrasta(x, y, px(1.5) - px(1), 50); solta(px(1.5), y + 50);
    CONFERE(g_d.ps[1].ks[1].v == 150 && std::fabs(g_d.ps[1].ks[1].t - 1.5) < 1e-6);
    volta(); clicar(kValor); CONFERE(!g_velocidade);
    comando(kNome + 50); comando(kFicha + 50); comando(kSalva + 5); CONFERE(ouvir(p, 200).find('G') == std::string::npos);
    // barra, rolagem das curvas prontas e recolher
    clicar(kDesfazer); CONFERE(ouvir(p).find("Z\n") != std::string::npos);
    // largo: uma linha só, tudo à vista, com o nome ao passar o mouse
    CONFERE(g_rolaMax == 0 && g_rFaixa.bottom - g_rFaixa.top == kLinhaCurva + 2);
    g_sobre = {kBotao, kPreset + 3, 0, 0}; CONFERE(dica() == L"Forte"); bombear(30); repintar(); foto(g_graf.h, std::string(v[1]) + "/prontas.bmp"); g_sobre = {};
    // estreito e baixo: quebra em linhas, e o que sobra rola pela roda e pela barra
    lugar({323, 40, 503, 330}); CONFERE(g_rolaMax > 0 && g_rFaixa.bottom - g_rFaixa.top == kLinhaCurva + 2); foto(g_graf.h, std::string(v[1]) + "/prontas-estreito.bmp");
    { RECT c; GetClientRect(g_graf.h, &c); int vistas = 0; for (auto& a : g_alvos) if (a.id >= kPreset && a.id < kMais) { vistas++; CONFERE(a.r.left >= 24 && a.r.right <= c.right - 26 && a.r.bottom <= c.bottom && a.r.right - a.r.left >= 30); } CONFERE(vistas > 0); }
    { POINT fx = {60, g_rFaixa.top + 10}; ClientToScreen(g_graf.h, &fx); for (int d : {-60, -60}) SendMessageW(g_graf.h, WM_MOUSEWHEEL, MAKEWPARAM(0, (WORD)d), MAKELPARAM(fx.x, fx.y)); } CONFERE(g_rola == 1);
    { POINT fx = {60, g_rFaixa.top + 10}; ClientToScreen(g_graf.h, &fx); for (int i = 0; i < 30; i++) SendMessageW(g_graf.h, WM_MOUSEWHEEL, MAKEWPARAM(0, (WORD)-120), MAKELPARAM(fx.x, fx.y)); } bombear(30); CONFERE(g_rola == g_rolaMax && std::any_of(g_alvos.begin(), g_alvos.end(), [](const Alvo& a) { return a.id == kPreset + (int)std::size(kProntas) - 1; }));
    foto(g_graf.h, std::string(v[1]) + "/rolada.bmp"); g_rola = 0; lugar({323, 40, 928, 851});
    { int h = g_rArea.bottom; comando(kRecolher); bombear(30); CONFERE(g_rArea.bottom > h); foto(g_graf.h, std::string(v[1]) + "/recolhida.bmp"); comando(kRecolher); bombear(30); }
    CONFERE(timecodeEm(1.25) == L"01:00:01:05"); { double q0 = g_d.quadro; g_d.quadro = 1001. / 30000; g_d.drop = true; CONFERE(timecode(1800) == L"00;01;00;02" && timecode(17982) == L"00;10;00;00"); g_d.quadro = q0; g_d.drop = false; }
    // zoom e volta
    POINT meio = {(int)px(1), g_rGraf.top + 60}; double larg = g_t1 - g_t0;
    rodar(meio, 120, 0); CONFERE(g_t1 - g_t0 < larg && std::fabs(px(1) - meio.x) < 1.5); rodar(meio, 120, MK_CONTROL); rodar(meio, 120, MK_SHIFT);
    enquadrar(false); CONFERE(std::fabs(g_t1 - g_t0 - larg) < 1e-9);
    // dois cliques devolvem o zoom: no vazio, em cima da curva e dentro da caixa. Num keyframe, não, nem com Ctrl, que cria um.
    { auto dois = [&](Tipo t, WPARAM w = 0) { rodar(meio, 120, 0); rodar(meio, 120, MK_CONTROL); POINT q{-1, -1};
          for (int y = g_rArea.top + 22; y < g_rArea.bottom - 2 && q.x < 0; y += 3) for (int x = 4; x < g_rArea.right - 4; x += 3) if (oQueTem({x, y}).t == t) { q = {x, y}; break; }
          CONFERE(q.x >= 0 && g_livre && g_t1 - g_t0 < larg - 1e-6); mouse(WM_LBUTTONDBLCLK, q.x, q.y, w); mouse(WM_LBUTTONUP, q.x, q.y, w); const bool voltou = !g_livre && std::fabs(g_t1 - g_t0 - larg) < 1e-9; enquadrar(false); return voltou; };
      selecionarNada(); CONFERE(dois(kNada)); CONFERE(dois(kCurva)); CONFERE(!dois(kKf)); CONFERE(!dois(kNada, MK_SHIFT));
      for (auto& p : g_d.ps) if (ativa(p)) for (auto& k : p.ks) k.sel = true; CONFERE(dois(kDentro)); volta(); }
    // painel escondido some com tudo; tamanhos difíceis
    lugar({323, 40, 503, 200}); lugar({200, 40, 260, 100}); lugar({323, 40, 663, 540});
    falar(p, dados); foto(g_graf.h, std::string(v[1]) + "/pequeno.bmp"); foto(g_bot.h, std::string(v[1]) + "/botao.bmp");
    RECT rb, rg; GetWindowRect(g_bot.h, &rb); GetWindowRect(g_graf.h, &rg);
    RECT rp; GetWindowRect(pai, &rp);
    CONFERE(rb.top >= rg.bottom && rb.bottom <= rp.bottom && rb.right < rp.right && rb.left == rp.right - 138);
    objeto[0] = nullptr; PostMessageW(g_ctl, kSujou, 0, 0); bombear(260);
    CONFERE(!IsWindowVisible(g_graf.h) && !IsWindowVisible(g_bot.h));
    objeto[0] = objeto; lugar({323, 40, 928, 851});
    CONFERE(IsWindowVisible(g_graf.h) && IsWindowVisible(g_bot.h));
    // a linha Parent: aparece quando o agente fala, e a lista pede e escolhe
    falar(p, "F\t1\tn1\t\t\t"); CONFERE(g_lig.ha && g_lig.ok && g_rNota.bottom + 1 == g_rTempo.top && g_rTempo.top == kBarra + kLinhaPai);
    foto(g_graf.h, std::string(v[1]) + "/pai-nenhum.bmp");
    falar(p, "F\t1\tn1\tp1\tPersonagem & cia.png \xC2\xB7 V2\tO Transform foi mudado \xC3\xA0 m\xC3\xA3o"); CONFERE(g_lig.pai == "p1" && !g_lig.nota.empty());
    foto(g_graf.h, std::string(v[1]) + "/pai.bmp");
    ouvir(p, 200); clicar(kListaPai); CONFERE(ouvir(p) == "PL\tn1\n");
    g_escolhe = kOpcaoNull; falar(p, "M\tn1\nO\tp1\tA"); CONFERE(ouvir(p) == "PN\n" && g_noMenu.size() == 4 && g_noMenu[1] == L"Novo null de controle" && g_noMenu[3] == L"A");
    g_escolhe = kOpcaoPai + 1; clicar(kListaPai); CONFERE(ouvir(p) == "PL\tn1\n"); falar(p, "M\tn1\nO\tp2\tA"); CONFERE(ouvir(p) == "PS\tn1\tp2\n"); g_escolhe = 0;
    clicar(kListaPai); CONFERE(ouvir(p) == "PL\tn1\n");
    clicar(kAtualizaPai); CONFERE(ouvir(p) == "PR\n");
    lugar({323, 40, 640, 540}); CONFERE(g_rNota.left == 8 && g_rNota.top == kBarra + kLinhaPai); foto(g_graf.h, std::string(v[1]) + "/pai-estreito.bmp"); lugar({323, 40, 928, 851}); CONFERE(g_rNota.left > 8);
    g_lig.pediu = 0; falar(p, "M\tn1\nO\tp1\tA"); CONFERE(g_arr.g == kParado);  // resposta atrasada não abre menu
    {
        WNDCLASSW ct{}; ct.lpszClassName = L"tl"; ct.lpfnWndProc = [](HWND h, UINT m, WPARAM w, LPARAM l) -> LRESULT {
            if (m == WM_LBUTTONDOWN || m == WM_LBUTTONUP) g_cliques.push_back({m, l});
            // Como o Premiere: ao atualizar o menu Window, o submenu antigo morre e nasce outro. Aqui ele volta em português.
            if (m == WM_INITMENUPOPUP) { HMENU j = (HMENU)w, n = CreatePopupMenu(); bool marca = GetMenuState(GetSubMenu(j, 0), 1, MF_BYPOSITION) & MF_CHECKED; AppendMenuW(n, MF_STRING, 71, L"Outra"); AppendMenuW(n, MF_STRING | (marca ? MF_CHECKED : 0), 72, L"Aberta"); DeleteMenu(j, 0, MF_BYPOSITION); AppendMenuW(j, MF_POPUP, (UINT_PTR)n, L"Linhas de &tempo"); return 0; }
            if (m == WM_COMMAND) { g_falsoFoco = g_falsaTimeline; return 0; }
            if (m == WM_PAINT || m == WM_PRINTCLIENT) { PAINTSTRUCT ps; HDC d = m == WM_PAINT ? BeginPaint(h, &ps) : (HDC)w; RECT r; GetClientRect(h, &r); FillRect(d, &r, (HBRUSH)GetStockObject(BLACK_BRUSH)); RECT q = {150, 0, 151, r.bottom}; FillRect(d, &q, (HBRUSH)GetStockObject(WHITE_BRUSH)); if (m == WM_PAINT) EndPaint(h, &ps); return 0; }
            return DefWindowProcW(h, m, w, l); };
        RegisterClassW(&ct);
        HMENU barra = CreateMenu(), jan = CreatePopupMenu(), tls = CreatePopupMenu();
        AppendMenuW(tls, MF_STRING, 71, L"Outra"); AppendMenuW(tls, MF_STRING | MF_CHECKED, 72, L"Aberta");
        AppendMenuW(jan, MF_POPUP, (UINT_PTR)tls, L"&Timelines"); AppendMenuW(barra, MF_POPUP, (UINT_PTR)jan, L"&Window");
        HWND princ = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"tl", L"Adobe Premiere", WS_POPUP, -4000, 1000, 900, 60, nullptr, barra, nullptr, nullptr);
        ShowWindow(princ, SW_SHOWNOACTIVATE);
        g_falsaTimeline = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"tl", L"DroverLord - TabPanel Window", WS_POPUP, -4000, 1100, 900, 300, nullptr, nullptr, nullptr, nullptr);
        ShowWindow(g_falsaTimeline, SW_SHOWNOACTIVATE); bombear(60);
        auto puxa = [&] { ouvir(p, 200); g_cliques.clear(); g_falsoFoco = nullptr; RECT r = alvo(kAlcaPai); POINT c = {r.left + 8, r.top + 8}; g_falsoBotao = true; mouse(WM_LBUTTONDOWN, c.x, c.y, MK_LBUTTON); ClientToScreen(g_graf.h, &c); g_falsoMouse = c; CONFERE(g_arr.g == kPuxaPai); bombear(30); if (g_arr.g == kPuxaPai) falar(p, "W\t0\t0\t"); };
        auto leva = [&](int x, int y, int ms) { g_falsoMouse = {-4000 + x, 1100 + y}; bombear(ms); };
        // clique na alça sem puxar: não clica em nada nem leva o foco
        puxa(); g_falsoBotao = false; bombear(60); CONFERE(g_arr.g == kParado && g_cliques.empty() && !g_falsoFoco); s = ouvir(p, 200); CONFERE(s.find("PI\tn1\n") == 0 && s.find("PX\t3\n") != std::string::npos);
        // em cima dos botões das trilhas e da régua nunca clica
        puxa(); leva(100, 150, 400); CONFERE(g_laco.div == 150 && g_laco.linhas == g_falsaTimeline); leva(400, 30, 200); CONFERE(g_cliques.empty());
        // parou num clipe: um clique só; o agente responde o nome
        leva(400, 150, 250); CONFERE(g_cliques.size() == 2 && g_cliques[0] == std::make_pair((UINT)WM_LBUTTONDOWN, (LPARAM)MAKELPARAM(400, 150)));
        s = ouvir(p, 200); CONFERE(s.find("PC\t1\n") != std::string::npos);
        falar(p, "W\t1\t1\tPersonagem.png \xC2\xB7 V2"); CONFERE(g_laco.bom && !g_laco.nome.empty() && IsWindowVisible(g_laco.fio));
        falar(p, "W\t7\t0\tvelho"); CONFERE(g_laco.bom);
        falar(p, dados); CONFERE(g_arr.g == kPuxaPai);
        g_falsoBotao = false; bombear(60); CONFERE(g_arr.g == kParado && !g_laco.fio && !g_soMeus && g_cliques.size() == 2); CONFERE(ouvir(p, 200).find("PF\t1\n") != std::string::npos);
        // soltou rápido noutro ponto: clica ali antes de perguntar
        puxa(); leva(500, 200, 40); g_falsoBotao = false; bombear(300); s = ouvir(p, 200); CONFERE(g_cliques.size() >= 2 && (s.find("PF\t1\n") != std::string::npos));
        // sem a seleção guardada não clica; solto antes, espera por ela
        puxa(); g_laco.pronto = false; leva(400, 150, 200); CONFERE(g_cliques.empty()); g_falsoBotao = false; bombear(60); g_falsoMouse = {-4000, 0}; CONFERE(g_arr.g == kPuxaPai && g_cliques.empty());
        falar(p, "W\t0\t0\t"); CONFERE(g_arr.g == kParado && g_cliques.size() == 2 && g_cliques[0].second == MAKELPARAM(400, 150)); ouvir(p, 200);
        // fora da timeline, Esc e lâmina
        puxa(); leva(400, 900, 80); g_falsoBotao = false; bombear(60); CONFERE(g_cliques.empty() && ouvir(p, 200).find("PX\t1\n") != std::string::npos);
        puxa(); leva(400, 900, 40); g_falsoEsc = true; bombear(60); g_falsoEsc = false; CONFERE(g_arr.g == kParado && ouvir(p, 200).find("PX\t0\n") != std::string::npos);
        g_falsoBotao = false; puxa(); falar(p, "W\t0\t2\t"); CONFERE(g_arr.g == kParado); g_falsoBotao = false;
        // sem o item no menu, não clica às cegas
        CheckMenuItem(GetSubMenu(jan, 0), 72, MF_UNCHECKED); puxa(); leva(400, 150, 100); CONFERE(g_arr.g == kPuxaPai && IsWindowVisible(g_laco.fio)); g_falsoBotao = false; bombear(60); CONFERE(g_arr.g == kParado && g_cliques.empty() && ouvir(p, 200).find("PX\t2\n") != std::string::npos); g_falsoBotao = false;
        falar(p, "F\t0\t\t\t\tSem gravador"); { RECT r = alvo(kAlcaPai); mouse(WM_LBUTTONDOWN, r.left + 8, r.top + 8); CONFERE(g_arr.g == kParado); }
        foto(g_graf.h, std::string(v[1]) + "/pai-apagada.bmp");
        DestroyWindow(princ); DestroyWindow(g_falsaTimeline);
    }
    // ocupar o painel inteiro: cobre a lista, deixa o rodapé, e volta
    { RECT n, t; GetWindowRect(g_graf.h, &n); GetWindowRect(pai, &t); COLORREF fundo = g_fundo;
      g_op[L"inteiro"] = L"1"; Wh_ModSettingsChanged(); bombear(100); GetWindowRect(g_graf.h, &rg); GetWindowRect(g_bot.h, &rb);
      CONFERE(rg.left == t.left + 2 && rg.top == t.top && rg.right == t.right && rg.bottom <= rb.top && rg.bottom > t.bottom - 60);
      falar(p, dados); foto(g_graf.h, std::string(v[1]) + "/inteiro.bmp");
      lugar({300, 40, 928, 851}); CONFERE(g_fundo == fundo); GetWindowRect(g_graf.h, &rg); CONFERE(rg.left == t.left + 2);
      SendMessageW(g_bot.h, WM_LBUTTONDOWN, 0, 0); CONFERE(!IsWindowVisible(g_graf.h)); SendMessageW(g_bot.h, WM_LBUTTONDOWN, 0, 0); CONFERE(IsWindowVisible(g_graf.h));
      g_op[L"inteiro"] = L"0"; Wh_ModSettingsChanged(); lugar({323, 40, 928, 851}); GetWindowRect(g_graf.h, &rg); CONFERE(EqualRect(&n, &rg));
      // o botão da barra faz o mesmo, e grava na opção que o painel do PrimeMod mostra
      CONFERE(std::none_of(g_alvos.begin(), g_alvos.end(), [](const Alvo& a) { return a.id == kEnquadrar; })); g_sobre = {kBotao, kInteiro, 0, 0}; CONFERE(dica() == L"Ocupar o painel inteiro");
      clicar(kInteiro); GetWindowRect(g_graf.h, &rg); CONFERE(g_inteiro && lerReg(L"inteiro") == L"true" && rg.left == t.left + 2 && rg.top == t.top && rg.right == t.right && !g_sobre.t);
      g_op[L"inteiro"] = L"1"; Wh_ModSettingsChanged(); bombear(100); CONFERE(g_inteiro); repintar(); foto(g_graf.h, std::string(v[1]) + "/inteiro-botao.bmp"); g_sobre = {kBotao, kInteiro, 0, 0}; CONFERE(dica() == L"Voltar ao tamanho normal");
      clicar(kInteiro); GetWindowRect(g_graf.h, &rg); CONFERE(!g_inteiro && lerReg(L"inteiro") == L"false" && EqualRect(&n, &rg)); g_op[L"inteiro"] = L"0"; Wh_ModSettingsChanged(); bombear(100); CONFERE(!g_inteiro); }
    // Relato de 01/01/2027: Windows a 150%. O Premiere diz o lugar na medida de 100%, e o gráfico saía com 2/3 do tamanho, por cima dos valores.
    // O painel de mentira responde como o de verdade; o resto é o caminho inteiro, do desenho do Premiere ao clique da pessoa.
    { static lugar::Falso q; q.x = 323 / 1.5f; q.y = 40 / 1.5f; q.w = 605 / 1.5f; q.h = 811 / 1.5f; q.e = 1.5f; objeto[8] = &q; g_forma.lugar = lugar::falsa(q);
      falar(p, dados); comando(kFicha + 1); RECT cli, a{}, t; GetClientRect(pai, &cli); GetWindowRect(pai, &t); CONFERE(lugarDe(objeto, cli, a)); PostMessageW(g_ctl, kDesenhou, 0, (LPARAM) new Lugar{pai, a, objeto, objeto[0]}); bombear(120);
      GetWindowRect(g_graf.h, &rg); OffsetRect(&rg, -t.left, -t.top); printf("  a 150%%: %ld,%ld a %ld,%ld\n", rg.left, rg.top, rg.right, rg.bottom);
      CONFERE(std::abs(rg.left - 323) <= 2 && std::abs(rg.right - 928) <= 2 && std::abs(rg.bottom - 851) <= 2);
      GetWindowRect(g_bot.h, &rb); CONFERE(rb.right - rb.left == 33);
      foto(g_graf.h, std::string(v[1]) + "/150.bmp");
      // As letras crescem junto, tudo cabe na largura, e o clique cai onde se vê.
      float dx = 0, dy = 0; if (g_graf.rt) g_graf.rt->GetDpi(&dx, &dy); CONFERE(dx == 144);
      for (auto& x : g_alvos) CONFERE(x.r.right * 1.5 <= rg.right - rg.left + 2);
      auto em = [&](float x, float y) { mouse(WM_MOUSEMOVE, (int)std::lround(x * 1.5), (int)std::lround(y * 1.5)); };
      { const RECT r = alvo(kPreset + 2); em((r.left + r.right) / 2.f, (r.top + r.bottom) / 2.f); CONFERE((g_sobre == Acerto{kBotao, kPreset + 2, 0, 0})); }
      { const Prop& e = g_d.ps[1]; em(px(e.ks[1].t), py(e, e.ks[1].v)); CONFERE((g_sobre == Acerto{kKf, 1, 1, 0})); }
      // A roda aproxima em volta do ponto que está embaixo do mouse.
      { POINT fx = {450, 450}; const double era = tx(300), larg = g_t1 - g_t0; ClientToScreen(g_graf.h, &fx); SendMessageW(g_graf.h, WM_MOUSEWHEEL, MAKEWPARAM(0, 120), MAKELPARAM(fx.x, fx.y)); CONFERE(g_t1 - g_t0 < larg * .9 && std::fabs(tx(300) - era) < 1e-6);
        // Dois cliques num vazio devolvem o zoom, e o botão da moldura abre no painel inteiro: os dois chegam em pontos da tela.
        POINT vz{-1, -1}; for (int y = g_rArea.top + 22; y < g_rArea.bottom - 2 && vz.x < 0; y += 3) for (int x = g_rArea.right - 4; x > g_rArea.right / 2; x -= 3) if (oQueTem({x, y}).t == kNada) { vz = {x, y}; break; }
        CONFERE(vz.x > 0 && g_livre); mouse(WM_LBUTTONDBLCLK, (int)std::lround(vz.x * 1.5), (int)std::lround(vz.y * 1.5)); mouse(WM_LBUTTONUP, (int)std::lround(vz.x * 1.5), (int)std::lround(vz.y * 1.5)); CONFERE(!g_livre && std::fabs(g_t1 - g_t0 - larg) < 1e-9);
        const RECT bi = alvo(kInteiro); auto aperta = [&](const RECT& r) { const int x = (int)((r.left + r.right) * .75), y = (int)((r.top + r.bottom) * .75); mouse(WM_LBUTTONDOWN, x, y); mouse(WM_LBUTTONUP, x, y); };
        aperta(bi); RECT tudo; GetWindowRect(g_graf.h, &tudo); printf("  inteiro a 150%%: %d, %ld a %ld de %ld\n", g_inteiro, tudo.left - t.left, tudo.right - t.left, t.right - t.left); CONFERE(g_inteiro && std::abs(tudo.left - t.left) <= 3 && std::abs(tudo.right - t.right) <= 2); repintar();
        aperta(alvo(kInteiro)); GetWindowRect(g_graf.h, &tudo); CONFERE(!g_inteiro && std::abs(tudo.left - t.left - 323) <= 2); repintar(); g_livre = false; }
      objeto[8] = dentro; g_forma = {}; CONFERE(lugarDe(objeto, cli, a) || true); lugar({323, 40, 928, 851}); mouse(WM_MOUSELEAVE, 0, 0); repintar(); bombear(40); if (g_graf.rt) g_graf.rt->GetDpi(&dx, &dy); CONFERE(dx == 96); }
    // agulha ao vivo, sem reler; tocando, a curva não some; parou, vale a leitura
    volta(); { double a = g_d.agulha; falar(p, "J\t3600.9"); CONFERE(std::fabs(g_d.agulha - .9) < 1e-6 && g_d.agulha != a);
      falar(p, "D\t\t\t0.05\t0.9\t3600\t0\nA\tSelecione um clipe"); CONFERE(g_d.ps.size() == 4);
      g_moveu = 0; falar(p, "D\t\t\t0.05\t0.9\t3600\t0\nA\tSelecione um clipe"); CONFERE(g_d.ps.empty()); foto(g_graf.h, std::string(v[1]) + "/nada.bmp"); falar(p, dados); }
    // velocidade: a alça fica na altura do keyframe, dos dois lados
    comando(kFicha + 1); g_velocidade = true; for (int s : {0, 1}) { g_d.ps[1].ks[1].sel = true; g_d.ps[1].ks[1].a[s * 2] = 40; D2D1_POINT_2F q; CONFERE(lugarAlca(g_d.ps[1], 1, s, q) && std::fabs(q.y - py(g_d.ps[1], altura(g_d.ps[1], 1, s))) < .01); }
    g_velocidade = false; volta();
    // botão em cima: no canto da barra, sem cobrir ferramenta, aberto ou fechado no mesmo lugar
    { g_op[L"botao"] = L"cima"; Wh_ModSettingsChanged(); bombear(100); RECT f2; GetWindowRect(g_graf.h, &rg); GetWindowRect(g_bot.h, &rb); CONFERE(rb.top == rg.top + 4 && rb.right == rg.right - 8);
      foto(pai, std::string(v[1]) + "/cima.bmp"); for (auto& a : g_alvos) CONFERE(a.r.bottom < 28 ? rg.left + a.r.right <= rb.left : true);
      SendMessageW(g_bot.h, WM_LBUTTONDOWN, 0, 0); GetWindowRect(g_bot.h, &f2); CONFERE(EqualRect(&f2, &rb)); SendMessageW(g_bot.h, WM_LBUTTONDOWN, 0, 0);
      g_op[L"botao"] = L"baixo"; Wh_ModSettingsChanged(); bombear(100); }
    // o tema mudou com tudo aberto: o fundo acompanha
    { COLORREF era = g_fundo; HBRUSH b = CreateSolidBrush(RGB(10, 10, 10)); HDC d = GetDC(pai); RECT r; GetClientRect(pai, &r); FillRect(d, &r, b); ReleaseDC(pai, d); lerFundo(); CONFERE(g_fundo == RGB(10, 10, 10) || GetPixel(GetDC(pai), 800, 888) == CLR_INVALID);
      foto(g_graf.h, std::string(v[1]) + "/tema.bmp"); g_fundo = era; DeleteObject(b); }
    CONFERE(brilho(legivelEm(RGB(0x13, 0, 255), RGB(10, 10, 10))) > .18 && legivelEm(RGB(64, 150, 243), RGB(10, 10, 10)) == RGB(64, 150, 243));
    // preset pelo menu de keyframe do Premiere: foto, sonda, desfaz, aplica
    {
        volta(); g_nomes = {{L"Hold", L"Ease In", L"Linear"}}; g_falsaTimeline = pai; g_falsoMouse = {-3900, 100};
        static UINT escolhe; static int itensNoMenu; static std::string durante; static HANDLE cano2; cano2 = p;
        static std::string foto0; auto comH = [&](const std::string& s, int h) { return s + "\nH\t" + std::to_string(h); };
        // Escala com o último keyframe parado; os outros dois em curva
        auto so = [&](int m0, int m1, int m2) { return std::string("D\tn1\tClipe\t0.05\t0.7\t3600\t0\nP\tn1,1,1,M\tScale\t0") + K(0, "50", m0, 0, .16, 0, .16, "50") + K(1, "150", m1, 0, .16, 0, .16, "150") + K(2, "100", m2, 0, .16, 0, .16, "100"); };
        foto0 = comH(so(5, 5, 5), 9);
        MenuEx_Original = [](HMENU m, UINT, int, int, HWND, LPTPMPARAMS) -> BOOL { itensNoMenu = GetMenuItemCount(m); HMENU s = GetSubMenu(m, itensNoMenu - 1); if (s && escolhe && GetMenuState(s, escolhe, MF_BYCOMMAND) == (UINT)-1) printf("sem o item\n"); durante = ouvir(cano2, 300); if (durante.find("N\n") != std::string::npos) falar(cano2, foto0); return escolhe; };
        HMENU m = CreatePopupMenu(), t = CreatePopupMenu(); AppendMenuW(m, MF_STRING, 5, L"Cut"); AppendMenuW(m, MF_STRING, 6, L"Copy"); AppendMenuW(t, MF_STRING, 71, L"&Linear"); AppendMenuW(t, MF_STRING, 72, L"Hold"); AppendMenuW(t, MF_STRING, 73, L"Ease In"); AppendMenuW(m, MF_POPUP, (UINT_PTR)t, L"Temporal Interpolation");
        auto proc0 = GetWindowLongPtrW(pai, GWLP_WNDPROC); ouvir(p, 200);
        // outro item, ou outro menu: nada muda
        escolhe = 0; CONFERE(MenuEx_Hook(m, TPM_RETURNCMD, 0, 0, pai, nullptr) == 0 && itensNoMenu == 5 && GetMenuItemCount(m) == 3 && g_nat.fase == 0 && GetWindowLongPtrW(pai, GWLP_WNDPROC) == proc0);
        CONFERE(MenuEx_Hook(t, TPM_RETURNCMD, 0, 0, pai, nullptr) == 0 && itensNoMenu == 5);
        g_falsoMouse = {0, 0}; MenuEx_Hook(m, TPM_RETURNCMD, 0, 0, pai, nullptr); CONFERE(itensNoMenu == 3); g_falsoMouse = {-3900, 100};
        // escolheu: o Premiere recebe "Hold"; os dois que mudaram são os selecionados
        while (!ouvir(p, 100).empty()) {}
        escolhe = kBase + kPreset + 2; CONFERE(MenuEx_Hook(m, TPM_RETURNCMD, 0, 0, pai, nullptr) == 72 && g_nat.fase == kSondando);
        CONFERE(ouvir(p, 600) == "N\n"); falar(p, foto0);  // ainda não mudou: pergunta de novo, sem desfazer nada
        CONFERE(ouvir(p, 600) == "N\n"); falar(p, comH(so(4, 4, 5), 10));
        std::string z = ouvir(p, 600); CONFERE(z == "Z\n"); z = ouvir(p, 600); CONFERE(z == "N\n"); falar(p, foto0);
        std::string g = gravacao(p); auto ci = itens(g); CONFERE(ci.size() == 4 && ci[1] == "n1,1,1,M"); if (ci.size() == 4) { auto ks = partir(ci[2], '|'); CONFERE(numero(partir(ks[0], ':')[5]) == .65 && std::fabs(numero(partir(ks[1], ':')[3]) - .65) < 1e-9 && partir(ks[2], ':')[2] == partir(partir(ci[3], '|')[2], ':')[2]); }
        CONFERE(g_nat.fase == 0 && selecionados() == 2);
        falar(p, "R\n" + so(5, 5, 5)); while (!ouvir(p, 500).empty()) {}
        // nada entrou no histórico: nunca manda desfazer
        MenuEx_Hook(m, TPM_RETURNCMD, 0, 0, pai, nullptr); z.clear(); for (int i = 0; i < 12 && g_nat.fase; i++) { z += ouvir(p, 400); falar(p, foto0); } CONFERE(g_nat.fase == 0 && z.find('Z') == std::string::npos && !g_erro.empty());
        while (!ouvir(p, 300).empty()) {}
        // tipos misturados na mesma propriedade: desfaz e avisa, em vez de aplicar no lugar errado
        foto0 = comH(so(4, 0, 5), 9); CONFERE(MenuEx_Hook(m, TPM_RETURNCMD, 0, 0, pai, nullptr) == 72); ouvir(p, 600); falar(p, comH(so(4, 4, 5), 10)); CONFERE(ouvir(p, 600) == "Z\n"); ouvir(p, 600); falar(p, foto0); CONFERE(g_nat.fase == 0 && !g_erro.empty()); CONFERE(ouvir(p, 300).find('G') == std::string::npos);
        // curvas prontas no rodapé: acha os selecionados pela cor, e o menu do Premiere é respondido sem aparecer
        {
            falar(p, "R\n" + so(5, 5, 5)); while (!ouvir(p, 500).empty()) {}
            const int W = 300, H = 200; std::vector<DWORD> px(W * H, 0x0f0f0f);
            auto losango = [&](int cx, int cy, DWORD c) { for (int y = -5; y <= 5; y++) for (int x = -5; x <= 5; x++) if (std::abs(x) + std::abs(y) <= 5) px[(cy + y) * W + cx + x] = c; };
            losango(40, 100, 0xb0b0b0); CONFERE(acharMarcados(px.data(), W, H).empty());
            losango(80, 100, 0xe86e6e); losango(150, 100, 0x4096f3); { auto r = acharMarcados(px.data(), W, H); CONFERE(r.size() == 2 && r[0].x == 80 && r[0].y == 100 && r[1].x == 150); }
            // destaque cinza no Tema: o tom é o do azul do Premiere, e o cinza dos soltos (com a borda suavizada) não conta
            { COLORREF v = tomDoTema(0x2626DC, RGB(0x40, 0x96, 0xF3)); CONFERE(std::abs(GetRValue(v) - 0xe8) <= 2 && std::abs(GetGValue(v) - 0x6e) <= 2 && std::abs(GetBValue(v) - 0x6e) <= 2);  // medido no 27.0.1 com a paleta do Threshold
              for (COLORREF d : {RGB(128, 128, 128), RGB(228, 228, 228), RGB(176, 176, 176), RGB(20, 20, 20)}) {
                const COLORREF t = tomDoTema(d, RGB(0x40, 0x96, 0xF3)); const std::vector<COLORREF> tons = {t, tomDoTema(d, RGB(0x2D, 0x8C, 0xEB))};
                auto velho = px; std::fill(px.begin(), px.end(), 0x0f0f0f);
                for (int i = 0; i < 2; i++) { const int cx = 40 + i * 60; losango(cx, 60, i ? RGB(GetBValue(t), GetGValue(t), GetRValue(t)) : 0xb0b0b0); }
                losango(160, 60, 0xb0b0b0); for (int y = 55; y <= 65; y++) for (int x = 155; x < 160; x++) if (px[y * W + x] == 0xb0b0b0) px[y * W + x] = 0x6a6a6a;
                for (int cx : {40, 160}) for (int k = 0; k <= 5; k++) { px[(55 + k) * W + cx + k] = 0x969696; px[(65 - k) * W + cx - k] = 0x8b8b8b; }
                auto r = acharMarcados(px.data(), W, H, 1, tons); CONFERE(r.size() == 1 && r[0].x == 100 && r[0].y == 60); CONFERE(acharMarcados(px.data(), W, H).empty()); px = velho;
              } }
            for (int y = 0; y < H; y++) px[y * W + 80] = 0xe86e6e;  // a agulha por cima de um deles
            for (int y = 0; y < 20; y++) for (int x = 200; x < 214; x++) px[y * W + x] = 0x7a0f8a;  // o pedaço de um clipe curto
            for (int y = 60; y < 65; y++) for (int x = 230; x < 235; x++) px[y * W + x] = 0xe86e6e;  // ponto do gráfico do Premiere
            { auto r = acharMarcados(px.data(), W, H); int perto = 0, longe = 0; for (auto& q : r) { perto += std::abs(q.x - 80) < 6 && std::abs(q.y - 100) < 3; longe += q.x == 150; } CONFERE(r.size() == 3 && perto == 2 && longe == 1); }
            g_op[L"rodape"] = L"1"; g_op[L"quantas"] = L"4"; g_usos.clear(); ajustes(); g_erro.clear(); g_aberto = false; posicionar(); bombear(60); g_marcados.clear(); porRodape(); CONFERE(!g_rod.h || !IsWindowVisible(g_rod.h));
            g_listaFalsa = true; g_losangos = {{400, 300}, {460, 300}};
            olharMarcados(); porRodape(); CONFERE(g_marcados.size() == 2 && g_rod.h && IsWindowVisible(g_rod.h)); bombear(60);
            RECT rr, rb; GetWindowRect(g_rod.h, &rr); GetWindowRect(g_bot.h, &rb); CONFERE(rr.right <= rb.left && g_rodAlvos.back().id == kMais && g_rodAlvos.size() == 5 && rr.right - rr.left == 4 * kRodCel + kRodSeta);
            // no rodapé baixo, do 2020 ao 24, não cobre a linha de cima nem a borda do painel
            { const bool era = g_baixinho; RECT t; GetWindowRect(pai, &t); g_baixinho = true; posicionar(); g_marcados = {{400, 300}, {460, 300}}; porRodape(); bombear(60); for (HWND f : {g_rod.h, g_bot.h}) { RECT r; GetWindowRect(f, &r); CONFERE(t.bottom - r.bottom == 1 && t.bottom - r.top == 19); } foto(g_rod.h, std::string(v[1]) + "/rodape-baixo.bmp"); g_baixinho = era; posicionar(); g_marcados = {{400, 300}, {460, 300}}; porRodape(); bombear(60); }
            CONFERE(g_rodAlvos[0].id == kPreset + 1 && g_rodAlvos[1].id == kPreset + 3 && g_rodAlvos[2].id == kPreset + 4 && g_rodAlvos[3].id == kPreset + 5);
            // o uso muda quem entra, mas só quando a barra aparece de novo; e fica guardado
            { for (int i = 0; i < 3; i++) usou(kProntas[2].c); usou(kProntas[8].c); porRodape(); CONFERE(g_rodAlvos[1].id == kPreset + 3); auto m0 = g_marcados; g_marcados.clear(); porRodape(); g_marcados = m0; g_usos.clear(); lerUsos(); porRodape();
              CONFERE(g_rodAlvos[0].id == kPreset + 1 && g_rodAlvos[1].id == kPreset + 2 && g_rodAlvos[2].id == kPreset + 3 && g_rodAlvos[3].id == kPreset + 8);
              for (int i = 0; i < 300; i++) usou(kProntas[2].c); CONFERE(g_usos[chaveDe(kProntas[2].c)] <= 100 && g_usos.size() == 1); }
            while (!ouvir(p, 200).empty()) {}
            static HMENU menuK; menuK = m; static LRESULT disse; disse = -1; static int abriu; abriu = 0; static POINT onde;
            MenuEx_Original = [](HMENU, UINT, int, int, HWND, LPTPMPARAMS) -> BOOL { abriu++; return 0; };
            auto velho = SetWindowLongPtrW(pai, GWLP_WNDPROC, (LONG_PTR)+[](HWND h, UINT q, WPARAM w, LPARAM l) -> LRESULT { if (q == WM_RBUTTONUP) { onde = {GET_X_LPARAM(l), GET_Y_LPARAM(l)}; disse = MenuEx_Hook(menuK, TPM_RETURNCMD, 0, 0, h, nullptr); } return DefWindowProcW(h, q, w, l); });
            foto0 = comH(so(5, 5, 5), 9);
            const RECT a = g_rodAlvos[1].r; SendMessageW(g_rod.h, WM_MOUSEMOVE, 0, MAKELPARAM(a.left + 5, 8)); CONFERE(g_rodSobre == kPreset + 2 && nomeDaCurva(g_rodSobre) == L"Bem suave");
            SendMessageW(g_rod.h, WM_LBUTTONDOWN, 0, MAKELPARAM(a.left + 5, 8)); CONFERE(ouvir(p, 600) == "N\n"); falar(p, foto0); bombear(50);
            CONFERE(disse == 72 && !abriu && g_nat.fase == kSondando && std::abs(onde.x - 400) < 2 && std::abs(onde.y - 300) < 2);
            CONFERE(ouvir(p, 600) == "N\n"); falar(p, comH(so(4, 4, 5), 10)); CONFERE(ouvir(p, 600) == "Z\n"); CONFERE(ouvir(p, 600) == "N\n"); falar(p, foto0);
            { auto ci = itens(gravacao(p)); CONFERE(ci.size() == 4 && numero(partir(partir(ci[2], '|')[0], ':')[5]) == .65); }
            falar(p, "R\n" + so(5, 5, 5)); while (!ouvir(p, 500).empty()) {}
            // o Premiere não abriu o menu: avisa ali mesmo, sem mexer em nada
            SetWindowLongPtrW(pai, GWLP_WNDPROC, velho); usarNoRodape(kPreset + 1); ouvir(p, 600); falar(p, foto0); bombear(1700); CONFERE(g_nat.fase == 0 && !g_erro.empty()); foto(g_rod.h, std::string(v[1]) + "/rodape-erro.bmp"); g_erro.clear(); g_marcados.assign(1, {400, 300}); g_rodSobre = kPreset + 2; repintar(); bombear(60); foto(g_rod.h, std::string(v[1]) + "/rodape.bmp"); g_rodSobre = 0;
            // estreito: menos curvas, e a roda traz as outras
            { RECT t; GetWindowRect(pai, &t); SetWindowPos(pai, nullptr, 0, 0, 440, 904, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE); g_area.right = 430; g_op[L"quantas"] = L"10"; ajustes(); g_marcados.assign(1, {400, 300}); porRodape(); CONFERE(g_rodMax > 0 &&  (int)g_rodAlvos.size() == (int)std::size(kProntas) - g_rodMax + 1);
              for (int i = 0; i < 20; i++) SendMessageW(g_rod.h, WM_MOUSEWHEEL, MAKEWPARAM(0, (WORD)-120), 0); CONFERE(g_rodRola == g_rodMax && g_rodAlvos[g_rodAlvos.size() - 2].id == g_rodOrdem.back());
              g_rodRola = 0; SetWindowPos(pai, nullptr, 0, 0, t.right - t.left, t.bottom - t.top, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE); g_area.right = 928; porRodape(); }
            // desligada na opção: some
            g_erro.clear(); g_op[L"rodape"] = L"0"; ajustes(); porRodape(); CONFERE(!IsWindowVisible(g_rod.h)); g_usos.clear();
            g_listaFalsa = false; g_aberto = true; posicionar(); bombear(60); while (!ouvir(p, 300).empty()) {}
        }
        DestroyMenu(m); g_salvas = {{{.1, 0, .2, 1}, L""}, {{.3, 0, .4, 1}, L""}}; tirarSalva(0); CONFERE(g_salvas.size() == 1 && g_salvas[0].x1 == .3); g_salvas.clear();
        // salvar pede o nome; Enter guarda, Esc desiste, e o nome volta do registro
        auto tecla = [&](UINT t, WPARAM k) { MSG q{g_nome.edit, t, k, 1, 0, {}}; return teclaNoNome(q); };
        volta(); g_d.ps[1].ks[0].sel = g_d.ps[1].ks[1].sel = true; g_ativas = {g_d.ps[1].id}; g_falsoMouse = {-3500, 400};
        comando(kMais); CONFERE(g_salvas.empty() && !g_nome.h); bombear(60); CONFERE(g_nome.h && g_nome.edit);
        { RECT r; GetWindowRect(g_nome.h, &r); CONFERE(r.right <= -3000 && r.left >= -4000); }
        SetWindowTextW(g_nome.edit, L"  Saída, rápida; & é 65  "); bombear(80); foto(g_nome.h, std::string(v[1]) + "/nome.bmp", true); CONFERE(g_canto == clareia(g_fundo, 8));
        CONFERE(tecla(WM_KEYDOWN, VK_RETURN) && !g_nome.h && g_salvas.size() == 1 && nomeDe(0) == L"Saída  rápida  & é 65");
        comando(kMais); bombear(60); CONFERE(g_nome.h); CONFERE(tecla(WM_CHAR, 'x')); { wchar_t t[64]; GetWindowTextW(g_nome.edit, t, 64); CONFERE(std::wstring(t) == L"x"); } CONFERE(tecla(WM_KEYDOWN, VK_ESCAPE) && !g_nome.h && g_salvas.size() == 1);
        comando(kMais); bombear(60); SendMessageW(g_nome.h, WM_LBUTTONUP, 0, MAKELPARAM(g_nome.ok.left + 4, g_nome.ok.top + 4)); CONFERE(!g_nome.h && g_salvas.size() == 2 && nomeDe(0) == L"Minha 2");
        { DWORD g0 = GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS); for (int i = 0; i < 20; i++) { abrirNome(); bombear(20); fecharNome(false); } DWORD g1 = GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS); if (g1 > g0 + 2) printf("caixa de nome: GDI %lu -> %lu\n", g0, g1); CONFERE(g1 <= g0 + 2); }
        for (int i = 0; i < 38; i++) { g_porNomear = {.123456789012345, .123456789012345, .987654321098765, .987654321098765}; salvarCom(L"Um nome bem comprido de curva para encher"); }
        { auto l = lerSalvas(); CONFERE(l.size() == 40 && l[39].nome == L"Saída  rápida  & é 65" && std::fabs(l[39].x1 - g_salvas[39].x1) < 1e-12 && l[0].x1 == .123456789012345); }
        g_prontas = true; repintar(); bombear(60); foto(g_graf.h, std::string(v[1]) + "/salvas.bmp");
        gravarReg(L"Salvas", L"0.1,0,0.2,1;.3,0,.4,1"); { auto l = lerSalvas(); CONFERE(l.size() == 2 && l[1].nome.empty()); }  // o formato de antes
        g_salvas.clear();
        // F1: com o painel à vista abre e fecha; escondido, chama pelo menu Window
        { MSG q{pai, WM_KEYDOWN, VK_F1, 1, 0, {}}; bool era = g_aberto; auto bate = [&] { q.message = WM_KEYDOWN; teclado(HC_ACTION, PM_REMOVE, (LPARAM)&q); bombear(40); return q.message == WM_NULL; };
          CONFERE(bate() && g_aberto == !era && !!IsWindowVisible(g_graf.h) == g_aberto); q.lParam = 0x40000001; CONFERE(bate() && g_aberto == !era); q.lParam = 1; CONFERE(bate() && g_aberto == era);
          static int pediu; pediu = 0; WNDCLASSW cj{}; cj.lpszClassName = L"jp"; cj.lpfnWndProc = [](HWND h, UINT m, WPARAM w, LPARAM l) -> LRESULT { if (m == WM_COMMAND) { pediu = (int)w; return 0; } return DefWindowProcW(h, m, w, l); }; RegisterClassW(&cj);
          HMENU b = CreateMenu(), jn = CreatePopupMenu(); AppendMenuW(jn, MF_STRING, 32579, L"Effects\tShift+7"); AppendMenuW(jn, MF_STRING, 32581, L"Effect Controls\tShift+5"); AppendMenuW(b, MF_POPUP, (UINT_PTR)jn, L"&Window");
          HWND jp = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"jp", L"", WS_POPUP, -4000, 1000, 300, 60, nullptr, b, nullptr, nullptr); ShowWindow(jp, SW_SHOWNOACTIVATE);
          ShowWindow(pai, SW_HIDE); g_aberto = false; CONFERE(!bate() && !g_aberto);  // sem o item, a tecla segue para o Premiere
          g_nomesPainel = {L"Effect Controls"}; CONFERE(bate() && g_aberto && pediu == 32581);
          ShowWindow(pai, SW_SHOWNOACTIVATE); lugar({323, 40, 928, 851}); CONFERE(IsWindowVisible(g_graf.h)); DestroyWindow(jp); }
        g_falsoMouse = {-3900, 100};
        // os ícones, ampliados
        { HDC d = GetDC(nullptr), a = CreateCompatibleDC(d); BITMAPINFO bi{}; bi.bmiHeader = {sizeof(BITMAPINFOHEADER), 640, -64, 1, 32, BI_RGB}; void* px; HBITMAP b = CreateDIBSection(a, &bi, 0, &px, nullptr, 0); SelectObject(a, b);
          for (int i = 0; i < 10; i++) { HDC o = CreateCompatibleDC(d); HBITMAP ic = iconeDe(kProntas[i].c, 16); SelectObject(o, ic); StretchBlt(a, i * 64, 0, 64, 64, o, 0, 0, 16, 16, SRCCOPY); DeleteDC(o); DeleteObject(ic); }
          GdiFlush(); FILE* f = fopen((std::string(v[1]) + "/icones.bmp").c_str(), "wb"); BITMAPFILEHEADER fh{0x4D42, 54 + 640 * 64 * 4, 0, 0, 54}; fwrite(&fh, 14, 1, f); fwrite(&bi.bmiHeader, 40, 1, f); fwrite(px, 640 * 64 * 4, 1, f); fclose(f); DeleteDC(a); DeleteObject(b); ReleaseDC(nullptr, d); }
        g_falsaTimeline = nullptr; volta(); comando(kFicha + 1);
    }
    // A trava: o Transform do Parent é o segundo de dois.
    {
        static void* lista[64]; static char onde[0x600]; lista[0] = lista; lista[8] = onde;
        static EfeitoFalso mov("Motion  ", 42, 100), a1("Transform  ", 160, 60), a2("Transform  ", 230, 200);
        static void* es[] = {&mov, nullptr, &a1, nullptr, &a2, nullptr};
        float f[] = {17, 40, 306, 811}; memcpy(onde + 0x524, f, 16);
        lista[0x90 / 8] = es; lista[0x98 / 8] = es + 6;
        Lista_Original = desenhoFalso;
        auto desenha = [&] { t_pintando = pai; CONFERE(Lista_Hook(lista, nullptr, nullptr, nullptr) == 7); bombear(60); };
        auto pega = [&](UINT m, int x, int y, WPARAM w = 0) { MSG k{pai, m, w, MAKELPARAM(x, y), 0, {}}; return barraMouse(k); };
        auto visivel = [&] { return g_faixa.h && IsWindowVisible(g_faixa.h); };
        desenha(); CONFERE(g_lista.es.size() == 3 && g_lista.es[2].nome == "Transform" && g_lista.es[2].alt == 200);
        falar(p, "F\t1\tn1\t\t\t\t"); CONFERE(!visivel() && !pega(WM_LBUTTONDOWN, 100, 300));
        falar(p, "F\t1\tn1\tn9\tCamada de ajuste 1080x1920 60 · V5\t\t1,2,Transform");
        CONFERE(visivel() && g_rPreso.top == 270 && g_rPreso.bottom == 470 && g_rPreso.right == 928);
        foto(g_faixa.h, std::string(v[1]) + "/presa.bmp");
        CONFERE(pega(WM_LBUTTONDOWN, 200, 300) && pega(WM_LBUTTONUP, 600, 700) && !pega(WM_LBUTTONUP, 600, 700));  // a subida também some, uma vez
        CONFERE(pega(WM_LBUTTONDOWN, 200, 300) && !pega(WM_LBUTTONDOWN, 200, 100) && !pega(WM_LBUTTONUP, 200, 100));  // a subida barrada nunca veio: o clique seguinte vai inteiro
        CONFERE(GetTickCount64() - g_barrou < 1000); bombear(30); foto(g_faixa.h, std::string(v[1]) + "/presa-aviso.bmp");
        CONFERE(pega(WM_RBUTTONDOWN, 60, 280) && pega(WM_RBUTTONUP, 60, 280) && pega(WM_LBUTTONDOWN, 500, 400) && pega(WM_LBUTTONUP, 500, 400));
        CONFERE(!pega(WM_LBUTTONDOWN, 25, 280) && pega(WM_LBUTTONDOWN, 25, 300) && pega(WM_LBUTTONUP, 0, 0));  // a setinha vale; abaixo dela, não
        CONFERE(!pega(WM_LBUTTONDOWN, 200, 210) && !pega(WM_LBUTTONDOWN, 200, 100) && !pega(WM_LBUTTONDOWN, 200, 470));  // os outros efeitos ficam livres
        CONFERE(pega(WM_MOUSEMOVE, 200, 300) && !pega(WM_MOUSEMOVE, 200, 300, MK_LBUTTON) && !pega(WM_MOUSEWHEEL, 200, 300));
        // o obturador (parâmetros 9 e 10) fica livre, aberto ou não
        { static EfeitoFalso q[12] = {{"", 0, 21}, {"", 0, 21}, {"", 0, 21}, {"", 0, 21}, {"", 0, 21}, {"", 0, 21}, {"", 0, 21}, {"", 0, 21}, {"", 0, 21}, {"", 340, 21}, {"", 361, 42}, {"", 403, 21}}; static void* qs[24]; for (int i = 0; i < 12; i++) qs[i * 2] = &q[i];
          static char cx[0x80], onde2[0x600]; *(void**)(cx + 0x48) = onde2; *(float*)(onde2 + 0x524) = 150; static struct { alignas(8) char b[0x600]; } q9; memcpy(q9.b, q[9].b, 0x100); *(void**)(q9.b + 0x4f0) = cx; qs[18] = q9.b; *(void**)q9.b = *(void**)cx = g_tabelaCaixa; g_forma.provaEm = 6; g_forma.prova = (void*)mostraFalsa;
          *(void***)(a2.b + 0x38) = qs; *(void***)(a2.b + 0x40) = qs + 24; a2.b[0x8d] = 1; desenha();
          auto livre = [&](int y) { bool b = pega(WM_LBUTTONDOWN, 200, y); if (b) pega(WM_LBUTTONUP, 200, y); return !b; };
          CONFERE(!livre(379) && livre(380) && livre(400) && livre(401) && livre(442) && !livre(443) && !livre(300)); CONFERE(!pega(WM_MOUSEMOVE, 200, 410));
          CONFERE(pega(WM_LBUTTONDOWN, 100, 410) && pega(WM_LBUTTONUP, 0, 0) && !pega(WM_LBUTTONDOWN, 55, 410) && !pega(WM_LBUTTONDOWN, 300, 410) && !pega(WM_LBUTTONDOWN, 600, 410));  // o nome fica preso
          q[10].b[0x85] = 1; desenha(); CONFERE(!livre(410) && livre(390)); q[10].b[0x85] = 0;
          *(void***)(a2.b + 0x40) = qs + 22; desenha(); CONFERE(!livre(390) && !livre(410));  // outra versão do efeito: na dúvida, tudo preso
          a2.b[0x8d] = 0; *(void***)(a2.b + 0x38) = *(void***)(a2.b + 0x40) = nullptr; desenha(); CONFERE(!livre(390)); }
        // Delete logo depois do clique barrado, com o mouse ainda ali: não chega à timeline
        { auto tecla = [&](WPARAM k) { return barraTecla(MSG{pai, WM_KEYDOWN, k, 1, 0, {}}); }; POINT era = g_falsoMouse, q = {200, 300}; ClientToScreen(pai, &q);
          g_falsoMouse = q; CONFERE(tecla(VK_DELETE) && tecla(VK_BACK) && !tecla('A')); g_falsoMouse = {q.x, q.y - 200}; CONFERE(!tecla(VK_DELETE));
          g_falsoMouse = q; g_barrou = 0; CONFERE(!tecla(VK_DELETE)); g_falsoMouse = era; }
        // soltar pela faixa
        while (ouvir(p, 150) != "") {}
        SendMessageW(g_faixa.h, WM_LBUTTONDOWN, 0, MAKELPARAM(g_rSoltar.left + 5, 8)); CONFERE(ouvir(p).find("PS\tn1\t\n") != std::string::npos);
        // rolou: o cabeçalho saiu de vista e a faixa fica no alto
        *(int*)(a2.b + 0x70) = -90; *(int*)(a1.b + 0x70) = -160; desenha(); RECT r; GetWindowRect(g_faixa.h, &r); CONFERE(visivel() && r.top == 40 && g_rPreso.top == 40 && g_rPreso.bottom == 150 && pega(WM_LBUTTONDOWN, 25, 60) && pega(WM_LBUTTONUP, 0, 0));
        *(int*)(a2.b + 0x70) = -300; desenha(); CONFERE(!visivel() && !pega(WM_LBUTTONDOWN, 200, 60));
        *(int*)(a2.b + 0x70) = 230; *(int*)(a1.b + 0x70) = 160; desenha(); CONFERE(visivel());
        // na dúvida, não trava: outro número de Transforms, opção desligada, lista estranha, vários clipes
        lista[0x98 / 8] = es + 4; desenha(); CONFERE(!visivel() && !pega(WM_LBUTTONDOWN, 200, 300)); lista[0x98 / 8] = es + 6; desenha(); CONFERE(visivel());
        g_op[L"travar"] = L"0"; SendMessageW(g_ctl, kAjustes, 0, 0); CONFERE(!visivel()); g_op[L"travar"] = L"1"; SendMessageW(g_ctl, kAjustes, 0, 0); CONFERE(visivel());
        *(size_t*)(a1.b + 0x60) = 99999; { Lista x; CONFERE(!lerLista(lista, x)); } *(size_t*)(a1.b + 0x60) = 11;
        void* fora = es[2]; es[2] = (void*)8; { Lista x; CONFERE(!lerLista(lista, x)); } es[2] = fora;
        falar(p, "F\t1\t+1\t-\tVários\t\t1,2,Transform"); CONFERE(!visivel());
        falar(p, "F\t1\tn1\tn9\tPai\t\tlixo"); CONFERE(!visivel()); falar(p, "F\t1\tn1\tn9\tPai\t\t1,2,Transform"); CONFERE(visivel());
        // gráfico fechado: a seleção continua sendo perguntada, sem reler o gráfico
        while (ouvir(p, 150) != "") {}
        g_aberto = false; g_vale = false; pedir(); CONFERE(ouvir(p) == "S\n"); g_vale = true;
        g_pediu = false; pedir(); CONFERE(ouvir(p) == "L\n"); g_aberto = true;  // fechado também lê: é para ver quem moveu
        // o agente caiu ou soltou: destrava
        falar(p, "F\t1\tn1\t\t\t\t"); CONFERE(!visivel() && !pega(WM_LBUTTONDOWN, 200, 300));
        falar(p, "F\t1\tn1\tn9\tPai\t\t1,2,Transform"); CONFERE(visivel());
        // Grade de âncora: a âncora é o parâmetro 5 do Motion, e a coluna sai da caixinha, o 3
        {
            static EfeitoFalso q[8] = {{"", 63, 21}, {"", 84, 21}, {"", 105, 21}, {"", 126, 21}, {"", 147, 21}, {"", 168, 21}, {"", 189, 21}, {"", 210, 21}}; static void* qs[16]; for (int i = 0; i < 8; i++) qs[i * 2] = &q[i];
            static char cx[0x80], onde2[0x600]; *(void**)(cx + 0x48) = onde2; *(float*)(onde2 + 0x524) = 150; static struct { alignas(8) char b[0x600]; } q3; memcpy(q3.b, q[3].b, 0x100); *(void**)(q3.b + 0x4f0) = cx; qs[6] = q3.b; *(void**)q3.b = *(void**)cx = g_tabelaCaixa;
            *(void***)(mov.b + 0x38) = qs; *(void***)(mov.b + 0x40) = qs + 16; mov.b[0x8d] = 1;
            auto tem = [&] { return g_anc.h && IsWindowVisible(g_anc.h); };
            desenha(); CONFERE(!tem());  // ninguém disse ainda como o Motion se chama
            falar(p, "G\tMotion"); desenha(); CONFERE(tem());
            RECT a; GetWindowRect(g_anc.h, &a); MapWindowPoints(nullptr, pai, (POINT*)&a, 2); CONFERE(a.top == 40 + 168 + 1 && a.left == 17 + 150 - 24 && a.right - a.left == 20);
            foto(g_anc.h, std::string(v[1]) + "/ancora.bmp"); while (ouvir(p, 100) != "") {}
            auto abre = [&] { g_fechouGrade = 0; SendMessageW(g_anc.h, WM_LBUTTONDOWN, 0, MAKELPARAM(8, 8)); bombear(20); };
            HWND foco = GetFocus(); abre(); CONFERE(g_grade.h && IsWindowVisible(g_grade.h) && GetFocus() == foco);
            SendMessageW(g_grade.h, WM_MOUSEMOVE, 0, MAKELPARAM(kBeira + 5, kBeira + 2 * kCasa + 5)); CONFERE(g_ponto == 6); bombear(30); foto(g_grade.h, std::string(v[1]) + "/grade.bmp");
            SendMessageW(g_grade.h, WM_LBUTTONDOWN, 0, MAKELPARAM(kBeira + 5, kBeira + 2 * kCasa + 5)); CONFERE(!g_grade.h && ouvir(p) == "PA\t0\t2\n");
            SendMessageW(g_anc.h, WM_LBUTTONDOWN, 0, MAKELPARAM(8, 8)); CONFERE(!g_grade.h);  // o clique que fechou não reabre
            abre(); SendMessageW(g_grade.h, WM_LBUTTONDOWN, 0, MAKELPARAM(-30, 5)); CONFERE(!g_grade.h && ouvir(p, 100) == "");
            abre(); ReleaseCapture(); bombear(30); CONFERE(!g_grade.h);
            q[5].b[0x85] = 1; desenha(); CONFERE(!tem()); q[5].b[0x85] = 0; desenha(); CONFERE(tem());
            g_op[L"ancora"] = L"0"; SendMessageW(g_ctl, kAjustes, 0, 0); CONFERE(!tem()); g_op[L"ancora"] = L"1"; SendMessageW(g_ctl, kAjustes, 0, 0); CONFERE(tem());
            abre(); mov.b[0x8d] = 0; desenha(); CONFERE(!tem() && !g_grade.h);  // Motion fechado na lista
            mov.b[0x8d] = 1; *(int*)(q[5].b + 0x70) = -10; desenha(); CONFERE(!tem()); *(int*)(q[5].b + 0x70) = 168; desenha(); CONFERE(tem());
        }
    }
    // Clipe vinculado saiu da timeline: aviso com Desfazer, sem roubar o foco.
    {
        while (ouvir(p, 150) != "") {}
        HWND foco = GetFocus();
        falar(p, "X\t7\t1\t\"Personagem · V3\" saiu da timeline e era pai de 4 clipes\t\"Braço\", \"Perna\" e mais 2 ficam com o movimento que tinham, sem pai"); bombear(60);
        CONFERE(g_aviso.h && IsWindowVisible(g_aviso.h) && GetFocus() == foco); foto(g_aviso.h, std::string(v[1]) + "/aviso.bmp");
        auto clica = [&](RECT r) { SendMessageW(g_aviso.h, WM_LBUTTONUP, 0, MAKELPARAM((r.left + r.right) / 2, (r.top + r.bottom) / 2)); };
        clica({0, 0, 40, 40}); CONFERE(g_aviso.h && ouvir(p, 100) == "");
        clica(g_diz.botao); CONFERE(!g_aviso.h && ouvir(p) == "PU\t7\n");
        falar(p, "X\t8\t0\tSem botão\t"); bombear(30); CONFERE(g_aviso.h); clica(g_diz.fecha); CONFERE(!g_aviso.h && ouvir(p, 100) == "");
        // Os tipos, e o texto comprido: duas linhas de detalhe, e nada passa do botão nem da largura.
        falar(p, "X\t8\t0\tNest undone\tAnything past the nest's edge now shows"); bombear(250); CONFERE(g_diz.tipo == kInfo); foto(g_aviso.h, std::string(v[1]) + "/aviso-info.bmp"); const int baixo = g_diz.fecha.bottom;
        falar(p, "X\t8\t0\tO Premiere não respondeu\t\terro"); bombear(250); CONFERE(g_diz.tipo == kErro); foto(g_aviso.h, std::string(v[1]) + "/aviso-erro.bmp");
        falar(p, "X\t8\t0\t2 camadas de ajuste religadas\t\tbom"); bombear(250); CONFERE(g_diz.tipo == kBom); foto(g_aviso.h, std::string(v[1]) + "/aviso-bom.bmp");
        falar(p, "X\t8\t1\t\"Personagem · V3\" saiu da timeline e era pai de 4 clipes\t\"Braço\", \"Perna\" e mais 2 ficam com o movimento que tinham, sem pai, e o resto deste texto existe só para passar de uma linha e ainda de duas linhas, até acabar em reticências"); bombear(250);
        { RECT r; GetClientRect(g_aviso.h, &r); CONFERE(r.right <= 520 && g_diz.fecha.bottom > baixo && g_diz.tipo == kAtencao); } foto(g_aviso.h, std::string(v[1]) + "/aviso-longo.bmp");
        falar(p, "X\t9\t1\ta\tb"); CONFERE(g_aviso.h); falar(p, "X\t0"); CONFERE(!g_aviso.h);
        // camada de ajuste pausada: o botão é Religar, e a exportação avisa uma vez cada vez que abre
        falar(p, "X\t9\t2\t1 camada de ajuste pausada\tReligue antes de exportar"); foto(g_aviso.h, std::string(v[1]) + "/aviso-religar.bmp"); clica(g_diz.botao); CONFERE(!g_aviso.h && ouvir(p) == "PY\n");
        falar(p, "Y\t2"); CONFERE(g_pausadas == 2 && !telaDeExportar()); olharExportar(); olharExportar(); CONFERE(!g_aviso.h);
        falar(p, "Y\t0"); CONFERE(!g_pausadas);
        falar(p, "X\t10\t1\ta\tb"); CONFERE(g_aviso.h);  // e a queda do agente, mais abaixo, fecha
    }
    // lixo no cano não derruba
    falar(p, "F\t1"); CONFERE(!IsWindowVisible(g_faixa.h)); falar(p, "W\t9"); falar(p, "M"); falar(p, "M\tn1\nO");
    falar(p, "K\t1"); falar(p, "P"); falar(p, "D\t1\t2"); falar(p, std::string(200000, 'x')); falar(p, "D\ta\tb\tnan\t1e999\nP\tx\ty\t0\nK\t0\tnan\tinf\t9\t1\t2\t3\t4\nK\t5\t0\t0\t0\t0\t0\t0\t0");
    bombear(100);
    CloseHandle(p); bombear(200);
    CONFERE(!g_ligado && !g_aviso.h);
    p = CreateFileW(nome, GENERIC_READ | GENERIC_WRITE, 0, nullptr, OPEN_EXISTING, 0, nullptr);
    CONFERE(p != INVALID_HANDLE_VALUE);
    falar(p, dados);
    // 300 desenhos seguidos, para tempo e vazamento
    DWORD gdi = GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS);
    LARGE_INTEGER a, b, f; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&a);
    for (int i = 0; i < 300; i++) { InvalidateRect(g_graf.h, nullptr, FALSE); UpdateWindow(g_graf.h); }
    QueryPerformanceCounter(&b);
    printf("desenho %.2f ms, GDI %lu -> %lu\n", (b.QuadPart - a.QuadPart) * 1000. / f.QuadPart / 300, gdi, GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS));
    HWND gr = g_graf.h;
    Wh_ModBeforeUninit();
    bombear(100);
    CONFERE(!IsWindow(gr) && !g_ctl && !g_d2d);
    printf(g_erros ? "%d erros\n" : "tudo certo\n", g_erros);
    return g_erros;
}
