// Liga e desliga os botões das faixas arrastando: aperta em um, puxa pela coluna, e as
// outras faixas ficam iguais à primeira. Vale para cadeado, faixa alvo, sync, olho, M e S.
//
// O primeiro clique é sempre do Premiere. Só quando o mouse passa para outra faixa o mod
// solta aquele botão e manda um clique em cada faixa que ainda está diferente. O estado
// vem da imagem dos botões: a API de script não conta de todos eles.
// Fora: V1/A1 da esquerda (é uma escolha, não liga e desliga) e o microfone (começa a gravar).
//
// Solo de vídeo: um S em cada faixa de vídeo, no lugar em que o áudio tem o dele. O clique mexe na hora nos olhos das
// faixas à vista; o agente.js vem depois, com as que estão fora da tela e com a lembrança de como tudo estava.
#include <windows.h>
#include <windowsx.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdarg>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

enum Coluna { kCadeado, kAlvo, kSync, kOlho, kSolo, kColunas };
// Centro de cada coluna a 100%: no visual novo e no antigo (até o 24), medidos no 27.0.1 e no 24.0. Vale o que tiver faixas na imagem.
constexpr int kLugares[2][kColunas] = {{48, 72, 96, 120, 144}, {54, 80, 110, 137, 164}};
const int* kX = kLugares[0];
constexpr int kLargura = 178, kMeio = 9;              // até onde ler; meia altura de um botão
constexpr int kRelogio = 40;                          // daqui para cima só há o relógio da timeline (y 9 a 18) e os botões dela; a régua acaba em 43 ou 56, e as faixas vêm depois
constexpr WPARAM kNosso = 0x54480000;                 // marca os nossos cliques; sai antes de o Premiere ver

std::atomic<bool> g_fim{false};
HHOOK g_gancho = nullptr;

// ------------------------------------------------------------------ a imagem dos botões

struct Foto {  // sempre a 100%
    int w = 0, h = 0;
    std::vector<DWORD> px;
    DWORD em(float x, float y) const {
        int i = (int)(x + .5f), j = (int)(y + .5f);
        return i < 0 || j < 0 || i >= w || j >= h ? 0 : px[(size_t)j * w + i];
    }
};
int dif(DWORD a, DWORD b) {
    int m = 0;
    for (int s = 0; s < 24; s += 8) m = std::max(m, std::abs((int)(a >> s & 255) - (int)(b >> s & 255)));
    return m;
}
// Com o Windows ampliado, cada ponto vira a média do quadrado que ele ocupa.
void reduzir(const DWORD* p, int w, int a, float e, Foto& f) {
    f.w = kLargura;
    f.h = (int)(a / e);
    f.px.resize((size_t)f.w * f.h);
    if (e == 1) { std::copy(p, p + f.px.size(), f.px.begin()); return; }
    for (int y = 0; y < f.h; y++) for (int x = 0; x < f.w; x++) {
        float s[3] = {}, tot = 0;
        for (int j = (int)(y * e); j < std::min<float>(a, (y + 1) * e); j++) for (int i = (int)(x * e); i < std::min<float>(w, (x + 1) * e); i++) {
            float k = (std::min(j + 1.f, (y + 1) * e) - std::max<float>(j, y * e)) * (std::min(i + 1.f, (x + 1) * e) - std::max<float>(i, x * e));
            DWORD c = p[(size_t)j * w + i];
            for (int q = 0; q < 3; q++) s[q] += k * (c >> q * 8 & 255);
            tot += k;
        }
        f.px[(size_t)y * f.w + x] = (DWORD)(s[0] / tot) | (DWORD)(s[1] / tot) << 8 | (DWORD)(s[2] / tot) << 16;
    }
}
// cru: a última imagem, ponto a ponto. Se for a mesma, *igual diz isso e f fica como está. O relógio não conta: tocando, ele muda a cada quadro.
bool fotografar(HWND h, Foto& f, std::vector<DWORD>* cru = nullptr, bool* igual = nullptr) {
    RECT r;
    if (!GetClientRect(h, &r) || r.bottom < 40) return false;
    const float e = GetDpiForWindow(h) / 96.f;
    const int w = (int)(kLargura * e + .5f), a = r.bottom;
    if (r.right < w) return false;
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -a, 1, 32, BI_RGB};
    void* p = nullptr;
    HDC o = GetDC(h), d = CreateCompatibleDC(o);
    HBITMAP b = CreateDIBSection(d, &bi, DIB_RGB_COLORS, &p, nullptr, 0);
    bool ok = false;
    if (b) {
        HGDIOBJ v = SelectObject(d, b);
        ok = BitBlt(d, 0, 0, w, a, o, 0, 0, SRCCOPY);
        GdiFlush();
        const size_t n = (size_t)w * a, de = std::min(n, (size_t)w * (int)(kRelogio * e));
        if (ok && cru && cru->size() == n && !memcmp(cru->data() + de, (DWORD*)p + de, (n - de) * 4)) *igual = true;
        else if (ok) { if (cru) cru->assign((DWORD*)p, (DWORD*)p + n); reduzir((DWORD*)p, w, a, e, f); }
        SelectObject(d, v);
        DeleteObject(b);
    }
    DeleteDC(d);
    ReleaseDC(h, o);
    return ok;
}

struct Faixa { float y; };  // centro dos botões, a 100%

// Os desenhos, de -8 a 7 na largura e de -7 a 6 na altura (0 a 9 de brilho). O do sync é
// igual em toda faixa: é ele que prova que isto é a timeline e onde está cada uma.
enum Desenho { kRiscadoD, kLigadoD, kAbertoD, kFechadoD, kOlhoAbertoD, kOlhoRiscadoD, kEmeD, kEsseD };
constexpr const char* kDesenhos[8][14] = {
    {"0000000000000000",
     "0062000000000000",
     "0028200000000000",
     "0032824998000000",
     "0090282009999800",
     "0090028209999900",
     "0089942824009900",
     "0000000282009900",
     "0089999428209900",
     "0090000002824900",
     "0090000003282400",
     "0089999998028200",
     "0000000000002700",
     "0000000000000000"},
    {"0000000000000000",
     "0000000000000000",
     "0000000000000000",
     "0099999999000000",
     "0090000009999800",
     "0090000009999900",
     "0099999999009900",
     "0000000000009900",
     "0099999999009900",
     "0090000009999900",
     "0090000009999800",
     "0099999999000000",
     "0000000000000000",
     "0000000000000000"},
    {"0000000000000000",
     "0000000000000000",
     "0000000242000000",
     "0000005854000000",
     "0000028000000000",
     "0000045000000000",
     "0000177444441000",
     "0000499979994000",
     "0000499404994000",
     "0000499404994000",
     "0000499707994000",
     "0000499959994000",
     "0000144444441000",
     "0000000000000000"},
    {"0000000000000000",
     "0000000000000000",
     "0000000242000000",
     "0000005858500000",
     "0000028000720000",
     "0000045000540000",
     "0000177444771000",
     "0000499979994000",
     "0000499404994000",
     "0000499404994000",
     "0000499707994000",
     "0000499959994000",
     "0000144444441000",
     "0000000000000000"},
    {"0000000000000000",
     "0000000000000000",
     "0000000000000000",
     "0000000000000000",
     "0000013431000000",
     "0000599799500000",
     "0017960006981000",
     "0189900020898100",
     "0799700030699700",
     "0499800000899400",
     "0049950004994000",
     "0001697679720000",
     "0000013431000000",
     "0000000000000000"},
    {"0000000000000000",
     "0000000000000000",
     "0120000000000000",
     "0282000000000000",
     "0028213431000000",
     "0002836689830000",
     "0016382005996000",
     "0079628220799600",
     "0699702830699900",
     "0899800282699300",
     "0189950028373000",
     "0014897663820000",
     "0000023431282000",
     "0000000000028200"},
    {"0000000000000000",
     "0000000000000000",
     "0000000000000000",
     "0000000000000000",
     "0000220000220000",
     "0000592002950000",
     "0000589229850000",
     "0000554994550000",
     "0000550440550000",
     "0000550000550000",
     "0000550000550000",
     "0000220000220000",
     "0000000000000000",
     "0000000000000000"},
    {"0000000000000000",
     "0000000000000000",
     "0000000000000000",
     "0000000000000000",
     "0000004999400000",
     "0000049999400000",
     "0000099000000000",
     "0000049994000000",
     "0000004999400000",
     "0000000009900000",
     "0000049999400000",
     "0000049994000000",
     "0000000000000000",
     "0000000000000000"}};
int luz(DWORD c) { return ((c & 255) + (c >> 8 & 255) + (c >> 16 & 255)) / 3; }
// Semelhança com o desenho, de -1 a 1, sem depender de brilho nem contraste. Num tema claro ela sai negativa.
float parecido(const Foto& f, int c, int y, int qual) {
    float a[224], ma = 0, mb = 0, ab = 0, aa = 0, bb = 0;
    for (int i = 0; i < 224; i++) { a[i] = (float)luz(f.em(kX[c] - 8 + i % 16, y - 7 + i / 16)); ma += a[i] / 224; mb += (kDesenhos[qual][i / 16][i % 16] - '0') / 224.f; }
    for (int i = 0; i < 224; i++) { float p = a[i] - ma, q = kDesenhos[qual][i / 16][i % 16] - '0' - mb; ab += p * q; aa += p * p; bb += q * q; }
    return aa < 224 * 9 ? 0 : std::abs(ab) / std::sqrt(aa * bb);
}
float parecido(const Foto& f, int y) { return std::max(parecido(f, kSync, y, kRiscadoD), parecido(f, kSync, y, kLigadoD)); }
std::vector<Faixa> faixasEm(const Foto& f) {
    std::vector<Faixa> r;
    for (int y = 7; y < f.h - 7; y++) {
        // Linha lisa é o vão entre uma faixa e outra, a maior parte da coluna: não é o meio de nenhum ícone.
        bool lisa = true;
        for (int x = -7; x < 8 && lisa; x++) lisa = dif(f.em(kX[kSync] + x, y), f.em(kX[kSync] - 8, y)) < 5;
        if (lisa) continue;
        float s = parecido(f, y);
        if (s < .7f) continue;
        // O melhor encaixe por perto é o centro.
        for (int k = y + 1; k < std::min(f.h - 7, y + 5); k++) if (float t = parecido(f, k); t > s) { s = t; y = k; }
        r.push_back({(float)y});
        y += 9;
    }
    return r;
}
std::vector<Faixa> faixas(const Foto& f) {
    auto r = faixasEm(f);
    if (!r.empty()) return r;
    const int* era = kX;
    kX = era == kLugares[0] ? kLugares[1] : kLugares[0];
    r = faixasEm(f);
    if (r.empty()) kX = era;
    return r;
}
// O fundo da faixa: a coluna vazia entre o botão alvo e o sync.
DWORD fundoDe(const Foto& f, float y) { return f.em(kX == kLugares[0] ? 86.5f : 100, y); }

// 1 aceso, 0 apagado, -1 não há esse botão ali; mais 2 nos do áudio. O realce do botão que
// está sob o mouse não conta: vale o desenho, ou uma cor forte onde o desenho não muda.
int estado(const Foto& f, float y, int c) {
    auto tem = [&](int qual) { return parecido(f, c, (int)y, qual); };
    if (c == kSync) return tem(kLigadoD) >= tem(kRiscadoD);
    if (c == kCadeado) return tem(kFechadoD) > tem(kAbertoD);
    if (c == kOlho) {
        float a = tem(kOlhoAbertoD), r = tem(kOlhoRiscadoD);
        if (std::max(a, r) > .65f && std::max(a, r) > tem(kEmeD)) return r > a;
    }
    if (c != kAlvo && tem(c == kOlho ? kEmeD : kEsseD) < .6f) return -1;
    DWORD fundo = fundoDe(f, y);
    int n = 0, tot = 0;
    for (int dy = -4; dy <= 4; dy++) for (int dx : {-10, 9}) { tot++; n += dif(f.em(kX[c] + dx, y + dy), fundo) > 70; }
    return (n * 3 > tot * 2) | (c == kAlvo ? 0 : 2);
}
bool deVideo(const Foto& f, float y) { int s = estado(f, y, kOlho); return s >= 0 && !(s & 2); }
int familia(int s) { return s < 0 ? -1 : s >> 1; }

// Diário curto do último uso, em %LOCALAPPDATA%\ThresholdMods\faixas.txt: só o Premiere de
// verdade mostra que mensagens ele recebe durante um arrasto.
void diario(const char* f, ...) {
#ifndef TH_SEM_DIARIO
    static int linhas = 0;
    if (linhas++ > 600) return;
    wchar_t c[MAX_PATH];
    if (!GetEnvironmentVariableW(L"LOCALAPPDATA", c, MAX_PATH - 40)) return;
    wcscat(c, L"\\ThresholdMods\\faixas.txt");
    HANDLE a = CreateFileW(c, linhas == 1 ? GENERIC_WRITE : FILE_APPEND_DATA, FILE_SHARE_READ, nullptr, linhas == 1 ? CREATE_ALWAYS : OPEN_ALWAYS, 0, nullptr);
    if (a == INVALID_HANDLE_VALUE) return;
    char b[300];
    int n = snprintf(b, 20, "%llu ", GetTickCount64() % 1000000);
    va_list v;
    va_start(v, f);
    n += std::max(0, vsnprintf(b + n, 270, f, v));
    va_end(v);
    n = std::min(n, 290);
    b[n++] = '\n';
    DWORD w;
    WriteFile(a, b, n, &w, nullptr);
    CloseHandle(a);
#endif
}

// ------------------------------------------------------------------ o arrasto

enum Fase { kNada, kApertado, kPuxando };
struct {
    Fase fase = kNada;
    HWND h = nullptr;
    float e = 1;
    int c = 0, antes = 0, alvo = -1, ultimo = -1, iguais = 0;
    float y0 = 0, cima = 0, baixo = 0;  // a primeira faixa e até onde o mouse já foi
    LPARAM lugar = 0;
    ULONGLONG t0 = 0;
    UINT_PTR relogio = 0;
    bool solto = false;
    std::vector<float> feitas;
} g;

bool baixo(int vk) {
    if (GetSystemMetrics(SM_SWAPBUTTON)) vk = vk == VK_LBUTTON ? VK_RBUTTON : vk == VK_RBUTTON ? VK_LBUTTON : vk;
    return GetAsyncKeyState(vk) & 0x8000;
}
bool lugarDoMouse(POINT& p) { return GetCursorPos(&p) && ScreenToClient(g.h, &p); }

void passou(int y) { g.cima = std::min(g.cima, y / g.e); g.baixo = std::max(g.baixo, y / g.e); }

LPARAM ponto(float x, float y) { return MAKELPARAM((int)(x * g.e + .5f), (int)(y * g.e + .5f)); }
void mandar(UINT m, WPARAM w, LPARAM l) { PostMessageW(g.h, m, w | kNosso, l); }
// O botão de verdade segue abaixado: sem isto o Premiere acharia que é um arrasto.
void soltarTecla() {
    BYTE k[256];
    if (GetKeyboardState(k)) { k[VK_LBUTTON] &= 0x7f; SetKeyboardState(k); }
}
void clicar(float y) {
    soltarTecla();
    LPARAM l = ponto(kX[g.c], y);
    mandar(WM_MOUSEMOVE, 0, l);
    mandar(WM_LBUTTONDOWN, MK_LBUTTON, l);
    mandar(WM_LBUTTONUP, 0, l);
}
// Tira o realce de "mouse em cima", que se parece com um botão aceso.
void sairDeCima() { mandar(WM_MOUSEMOVE, 0, ponto(187, g.y0)); }

void acabar() {
    if (g.relogio) KillTimer(nullptr, g.relogio);
    g = {};
}

void passo() {
    ULONGLONG ms = GetTickCount64() - g.t0;
    if (g_fim || !IsWindow(g.h) || ms > 60000 || (GetAsyncKeyState(VK_ESCAPE) & 0x8000) || baixo(VK_RBUTTON)) { acabar(); return; }
    POINT p;
    if (!g.solto) {
        if (!lugarDoMouse(p)) { acabar(); return; }
        passou(p.y);
        g.solto = !baixo(VK_LBUTTON);
    }
    Foto f;
    if (!fotografar(g.h, f)) { acabar(); return; }
    auto fs = faixas(f);
    if (g.alvo < 0) {
        // Espera a primeira faixa aparecer com o estado novo: ele é o que vale para as outras.
        auto it = std::find_if(fs.begin(), fs.end(), [](const Faixa& x) { return std::abs(x.y - g.y0) < 3; });
        int s = it == fs.end() ? -1 : estado(f, it->y, g.c);
        g.iguais = s >= 0 && s == g.ultimo ? g.iguais + 1 : 0;
        g.ultimo = s;
        if (g.iguais < 2 || ms < 40 || (s == g.antes && ms < 500)) { if (ms > 1500) { diario("desisti: primeira faixa leu %d, antes %d", s, g.antes); acabar(); } return; }
        diario("primeira faixa ficou %d (era %d) em %llu ms", s, g.antes, ms);
        g.alvo = s;
        g.feitas.push_back(g.y0);
    }
    // Todas por onde o mouse passou: puxando rápido, nenhuma fica para trás.
    bool clicou = false;
    for (auto& x : fs) {
        if (x.y + kMeio - 1 < g.cima || x.y - kMeio + 1 > g.baixo) continue;
        if (std::any_of(g.feitas.begin(), g.feitas.end(), [&](float y) { return std::abs(y - x.y) < 4; })) continue;
        // O S das faixas de vídeo é nosso: puxar o do áudio não passa para elas.
        int s = g.c == kSolo && deVideo(f, x.y) ? -1 : estado(f, x.y, g.c);
        g.feitas.push_back(x.y);
        if (familia(s) != familia(g.alvo) || s == g.alvo) continue;
        diario("clique em y %.0f (%d -> %d)", x.y, s, g.alvo);
        clicar(x.y);
        clicou = true;
    }
    if (clicou) sairDeCima();
    if (g.solto) acabar();
}
// O mouse saiu da primeira faixa com o botão apertado: daqui em diante é com o mod.
void comecar(int y) {
    g.fase = kPuxando;
    passou(y);
    g.t0 = GetTickCount64();
    soltarTecla();
}
void CALLBACK relogio(HWND, UINT, UINT_PTR id, DWORD) {
    if (id != g.relogio || g.fase == kNada) { KillTimer(nullptr, id); return; }
    if (g.fase == kPuxando) { passo(); return; }
    // Durante o aperto o Premiere pode guardar os movimentos para ele: o mod olha o mouse direto.
    POINT p;
    if (!baixo(VK_LBUTTON) || !lugarDoMouse(p)) { diario("soltou sem arrastar"); acabar(); return; }
    if (std::abs(p.y / g.e - g.y0) <= kMeio) return;
    diario("arrasto visto pelo relogio, y %ld", p.y);
    comecar(p.y);
    mandar(WM_LBUTTONUP, 0, g.lugar);
    sairDeCima();
}

void apertou(HWND h, LPARAM l, WPARAM w) {
    acabar();
    wchar_t t[64] = L"";
    if (w & (MK_SHIFT | MK_CONTROL | MK_RBUTTON) || GetKeyState(VK_MENU) < 0) return;  // Shift já é "todas"
    InternalGetWindowText(h, t, 64);
    if (wcscmp(t, L"DroverLord - TabPanel Window")) return;
    float e = GetDpiForWindow(h) / 96.f, x = GET_X_LPARAM(l) / e, y = GET_Y_LPARAM(l) / e;
    Foto f;
    if (x > kLargura || !fotografar(h, f)) return;
    auto fs = faixas(f);  // antes da coluna: é a imagem que diz onde elas ficam
    int c = 0;
    while (c < kColunas && std::abs(x - kX[c]) > 10.5f) c++;
    if (c == kColunas || fs.size() < 2) return;
    for (auto& k : fs) if (std::abs(k.y - y) <= kMeio) {
        int s = estado(f, k.y, c);
        if (s < 0) return;
        g.fase = kApertado; g.h = h; g.e = e; g.c = c; g.antes = s; g.y0 = g.cima = g.baixo = k.y; g.lugar = l;
        g.relogio = SetTimer(nullptr, 0, 15, relogio);
        diario("apertou coluna %d, y %.0f, estado %d, relogio %d", c, k.y, s, g.relogio != 0);
        return;
    }
}

// ------------------------------------------------------------------ o solo de vídeo

struct Botao { HWND h; float y; bool aceso; };
struct Painel { HWND h; Foto f; std::vector<DWORD> cru; std::vector<Botao> bs; bool sujo = true, linhas = false, ativo = false, avisa = false; float alto = 8; };  // alto: meia altura do botão; avisa: o fim de cada pintura dele passa por aqui
std::vector<Painel> g_ps;
std::atomic<bool> g_comSolo{true};
HWND g_ctl = nullptr;
bool g_soloAtivo = false;
HWND g_sobreS = nullptr;
int g_batida = 0, g_procura = 0;
int g_vivas = 0;                       // quantas faixas o solo deixa à vista, contando as fora da tela
int g_num = 0, g_seq = 0;              // o último pedido ao agente, e a sequência de que ele falou
ULONGLONG g_pediu = 0;
std::string g_guardado;                // os olhos de antes do solo, de cima para baixo ('1' é escondida)
// Cliques já mandados aos olhos, até a tela mostrar o resultado. Só então o agente é chamado: antes ele leria pela metade.
struct { HWND h = nullptr; std::vector<float> ys; std::string antes, quer; bool liga = false; ULONGLONG t0 = 0; } g_lote;
bool g_rapido = false, g_marcado = false;
int g_quieto = 0;
ULONGLONG g_marca = 0;
constexpr UINT kArrumar = WM_APP + 1;
constexpr int kMetadeX = 12;  // do tamanho do botão do olho

HINSTANCE eu() { HMODULE m = nullptr; GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)&eu, &m); return m; }
std::wstring classe(const wchar_t* n) { wchar_t b[80]; swprintf(b, 80, L"%ls-%p", n, (void*)eu()); return b; }  // o mod trocado convive com o velho por um instante
std::wstring dados() {
    wchar_t c[MAX_PATH];
    DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", c, MAX_PATH);
    return !n || n >= MAX_PATH ? L"" : std::wstring(c) + L"\\ThresholdMods";
}
void ouvirAgente() {
    HANDLE a = CreateFileW((dados() + L"\\solo-video-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (a == INVALID_HANDLE_VALUE) return;
    char b[64]{};
    DWORD n = 0;
    int ativo = 0, num = 0, vivas = 0, seq = 0;
    ReadFile(a, b, 63, &n, nullptr);
    CloseHandle(a);
    if (sscanf(b, "%d %d %d %d", &ativo, &num, &vivas, &seq) != 4) return;
    // Enquanto o último pedido não volta, o que ele diz é de antes do clique.
    if (g_lote.h || (num != g_num && GetTickCount64() - g_pediu < 3000)) return;
    if (!ativo || (g_seq && seq != g_seq)) g_guardado.clear();
    g_num = num; g_seq = seq; g_soloAtivo = ativo != 0; g_vivas = vivas;
}
void avisarAgente() {
    const std::string s = std::to_string(g_num) + (g_lote.liga ? g_soloAtivo ? " liga " : " nada " : g_soloAtivo ? " muda " : " sai ") + g_lote.antes + " " + g_lote.quer;
    g_lote = {};
    g_pediu = GetTickCount64();
    std::wstring d = dados() + L"\\pedidos";
    CreateDirectoryW(dados().c_str(), nullptr);
    CreateDirectoryW(d.c_str(), nullptr);
    std::wstring nome = L"solo-video-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(g_pediu);
    // Pronto antes de ter o nome certo: o agente nunca lê pela metade.
    std::wstring velho = dados() + L"\\" + nome + L".novo";
    HANDLE a = CreateFileW(velho.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (a == INVALID_HANDLE_VALUE) return;
    DWORD n;
    WriteFile(a, s.data(), (DWORD)s.size(), &n, nullptr);
    CloseHandle(a);
    MoveFileExW(velho.c_str(), (d + L"\\" + nome).c_str(), MOVEFILE_REPLACE_EXISTING);
}

Botao* botaoDe(HWND h, Painel** p = nullptr) {
    for (auto& x : g_ps) for (auto& b : x.bs) if (b.h == h) { if (p) *p = &x; return &b; }
    return nullptr;
}
DWORD misturar(DWORD a, DWORD b, float k) {
    DWORD r = 0;
    for (int s = 0; s < 24; s += 8) r |= (DWORD)((a >> s & 255) * (1 - k) + (b >> s & 255) * k + .5f) << s;
    return r;
}
// O que o Premiere pinta logo ao lado do S, nesta altura: o fundo dali e a linha entre as faixas, que o botão cobre. A coluna de fundoDe
// tem outro tom com o Tema ligado, e o botão parecia um remendo.
DWORD aoLado(const Foto& f, float centro, float y, DWORD fundo) {
    const int x = kX[kSolo] + kMetadeX + 1;
    if (y < 0 || y > f.h - 1 || x >= f.w) return fundo;
    // Na altura da letra só pode ser fundo: um nome comprido que chegue até ali não vira risco.
    const DWORD c = f.em((float)x, y), meio = f.em((float)x, centro);
    return std::abs(y - centro) > 7 ? c : dif(meio, fundo) > 14 ? fundo : meio;
}
// O mesmo desenho do S do áudio, na mesma medida.
void pintarS(HWND h, HDC d) {
    Painel* p = nullptr;
    Botao* b = botaoDe(h, &p);
    if (!b) return;
    RECT r;
    GetClientRect(h, &r);
    const float e = GetDpiForWindow(p->h) / 96.f;
    const DWORD fundo = fundoDe(p->f, b->y), forte = luz(fundo) > 128 ? 0x505050 : 0x9A9A9A;
    const bool sobre = g_sobreS == h;
    const DWORD chao = b->aceso ? (sobre ? 0xF2D85A : 0xE6C83C) : misturar(fundo, forte, sobre ? .16f : 0), letra = b->aceso ? 0x141414 : forte;
    std::vector<DWORD> px((size_t)r.right * r.bottom);
    const int topo = (int)((b->y - p->alto) * e + .5f);
    for (int y = 0; y < r.bottom; y++) for (int x = 0; x < r.right; x++) {
        const DWORD atras = aoLado(p->f, b->y, (topo + y + .5f) / e - .5f, fundo);
        // Cantos arredondados, com a beira suave.
        const float raio = 3 * e, cx = std::clamp(x + .5f, raio, r.right - raio), cy = std::clamp(y + .5f, raio, r.bottom - raio);
        const float dentro = std::clamp(raio + .5f - std::hypot(x + .5f - cx, y + .5f - cy), 0.f, 1.f);
        const float u = (x + .5f) / e - .5f - kMetadeX + 8, v = (y + .5f) / e - .5f - p->alto + 7;
        auto em = [](int i, int j) { return i < 0 || j < 0 || i > 15 || j > 13 ? 0.f : (kDesenhos[kEsseD][j][i] - '0') / 9.f; };
        const int i = (int)std::floor(u), j = (int)std::floor(v);
        const float a = u - i, c = v - j, tinta = (em(i, j) * (1 - a) + em(i + 1, j) * a) * (1 - c) + (em(i, j + 1) * (1 - a) + em(i + 1, j + 1) * a) * c;
        px[(size_t)y * r.right + x] = misturar(b->aceso || sobre ? misturar(atras, chao, dentro) : atras, letra, tinta);
    }
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), r.right, -r.bottom, 1, 32, BI_RGB};
    SetDIBitsToDevice(d, 0, 0, r.right, r.bottom, 0, 0, 0, r.bottom, px.data(), &bi, DIB_RGB_COLORS);
}
// Aceso: o que o clique pediu, mesmo antes de o Premiere redesenhar o olho.
bool acesoEm(const Painel& p, const Foto& f, float y) {
    if (!g_soloAtivo) return false;
    if (g_lote.h == p.h) for (size_t i = 0; i < g_lote.ys.size(); i++) if (std::abs(g_lote.ys[i] - y) < 3) return g_lote.quer[i] == '0';
    return estado(f, y, kOlho) == 0;
}
// Os olhos das faixas que têm S, e das que ficam entre elas, de cima para baixo.
std::string olhosDe(const Painel& p, const Foto& f, std::vector<float>& ys) {
    std::string s;
    ys.clear();
    for (auto& x : faixas(f)) if (x.y > p.bs.front().y - 3 && x.y < p.bs.back().y + 3 && deVideo(f, x.y)) { ys.push_back(x.y); s += estado(f, x.y, kOlho) == 1 ? '1' : '0'; }
    return s;
}
void clicarOlho(HWND h, float y) {
    const float e = GetDpiForWindow(h) / 96.f;
    const LPARAM l = MAKELPARAM((int)(kX[kOlho] * e + .5f), (int)(y * e + .5f));
    PostMessageW(h, WM_MOUSEMOVE, kNosso, l);
    PostMessageW(h, WM_LBUTTONDOWN, MK_LBUTTON | kNosso, l);
    PostMessageW(h, WM_LBUTTONUP, kNosso, l);
}
void avivar() {
    g_quieto = 0;
    if (!g_rapido && g_ctl) g_rapido = SetTimer(g_ctl, 2, 15, nullptr) != 0;
}
void apertouS(HWND h) {
    Painel* p = nullptr;
    Botao* b = botaoDe(h, &p);
    Foto f;
    if (!b || g.fase != kNada || !fotografar(p->h, f)) return;
    std::vector<float> ys;
    std::string agora = olhosDe(*p, f, ys);
    size_t i = 0;
    while (i < ys.size() && std::abs(ys[i] - b->y) >= 3) i++;
    if (i == ys.size()) return;
    const bool emVoo = g_lote.h == p->h && g_lote.ys.size() == ys.size();
    if (g_lote.h && !emVoo) avisarAgente();
    if (emVoo) agora = g_lote.quer;  // a tela ainda pode mostrar o de antes do clique anterior
    else ouvirAgente();
    // Mais faixas à vista do que o solo deixou: é outra sequência, e o agente ainda não avisou.
    const bool ativo = g_soloAtivo && std::count(agora.begin(), agora.end(), '0') <= g_vivas;
    std::string quer = agora;
    g_soloAtivo = true;
    if (!ativo) {
        quer.assign(quer.size(), '1');
        quer[i] = '0';
        g_vivas = 1;
        if (!emVoo) { g_lote.liga = true; g_guardado = agora; }
    } else if (agora[i] == '1') { quer[i] = '0'; g_vivas++; }
    else if (g_vivas > 1) { quer[i] = '1'; g_vivas--; }
    else {
        // Tirar o solo da última devolve tudo. Sem lembrança daqui, quem devolve é o agente.
        g_soloAtivo = false;
        if (g_guardado.size() == quer.size()) quer = g_guardado;
    }
    if (!emVoo) g_lote.antes = agora;
    g_lote.h = p->h; g_lote.ys = ys; g_lote.quer = quer; g_lote.t0 = GetTickCount64();
    g_num++;
    g_pediu = g_lote.t0;
    for (auto& x : p->bs) { x.aceso = acesoEm(*p, f, x.y); RedrawWindow(x.h, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW); }
    // O botão de verdade ainda está abaixado. Primeiro as que aparecem, depois as que somem: a imagem não passa pelo preto.
    soltarTecla();
    for (char v : {'0', '1'}) for (size_t k = 0; k < ys.size(); k++) if (quer[k] == v && agora[k] != v) clicarOlho(p->h, ys[k]);
    const float e = GetDpiForWindow(p->h) / 96.f;
    PostMessageW(p->h, WM_MOUSEMOVE, kNosso, MAKELPARAM((int)(187 * e), (int)(b->y * e)));
    avivar();
}
LRESULT CALLBACK procS(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT ps; HDC d = BeginPaint(h, &ps); pintarS(h, d); EndPaint(h, &ps); return 0; }
    case WM_ERASEBKGND: return 1;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_MOUSEMOVE:
        if (g_sobreS != h) { g_sobreS = h; InvalidateRect(h, nullptr, FALSE); }
        { TRACKMOUSEEVENT e = {sizeof e, TME_LEAVE, h, 0}; TrackMouseEvent(&e); }
        return 0;
    case WM_MOUSELEAVE: if (g_sobreS == h) g_sobreS = nullptr; InvalidateRect(h, nullptr, FALSE); return 0;
    case WM_LBUTTONDOWN: case WM_LBUTTONDBLCLK: apertouS(h); return 0;  // já ao apertar
    case WM_LBUTTONUP: return 0;
    }
    return DefWindowProcW(h, m, w, l);
}

// Livre: nada desenhado ali. Legenda e faixa com nome à mostra usam esse lugar, e ficam sem o S.
bool livre(const Painel& p, float y) {
    const DWORD fundo = fundoDe(p.f, y);
    for (int j = (int)y - 7; j <= (int)y + 7; j++) for (int i = kX[kSolo] - 9; i <= kX[kSolo] + 9; i++) {
        // O nosso botão pode sair na foto.
        if (std::any_of(p.bs.begin(), p.bs.end(), [&](const Botao& b) { return std::abs(j - b.y) <= p.alto + 1; })) continue;
        if (dif(p.f.em((float)i, (float)j), fundo) > 14) return false;
    }
    return true;
}
// Diz se mudou alguma coisa.
bool arrumar(Painel& p) {
    p.sujo = false;
    bool igual = false;
    if (!IsWindowVisible(p.h) || !fotografar(p.h, p.f, &p.cru, &igual)) return false;
    if (igual && p.ativo == g_soloAtivo) return false;
    p.ativo = g_soloAtivo;
    auto fs = faixas(p.f);
    p.linhas = fs.size() >= 2;
    std::vector<float> ys;
    int video = 0;
    if (p.linhas && g_comSolo) for (auto& x : fs) if (deVideo(p.f, x.y)) { video++; if (livre(p, x.y)) ys.push_back(x.y); }
    // Em faixa baixa o botão encolhe, para não cobrir o da vizinha.
    p.alto = 12;
    for (size_t i = 1; i < fs.size(); i++) p.alto = std::clamp((fs[i].y - fs[i - 1].y) / 2, 8.f, p.alto);
    // Uma faixa só não tem o que isolar.
    if (video < 2) ys.clear();
    const float e = GetDpiForWindow(p.h) / 96.f;
    while (p.bs.size() > ys.size()) { HWND h = p.bs.back().h; p.bs.pop_back(); if (g_sobreS == h) g_sobreS = nullptr; DestroyWindow(h); }
    for (size_t i = 0; i < ys.size(); i++) {
        if (i == p.bs.size()) {
            HWND h = CreateWindowExW(WS_EX_NOACTIVATE, classe(L"ThSolo").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 10, 10, p.h, nullptr, eu(), nullptr);
            if (!h) break;
            p.bs.push_back({h, 0, false});
        }
        p.bs[i].y = ys[i];
        p.bs[i].aceso = acesoEm(p, p.f, ys[i]);
        SetWindowPos(p.bs[i].h, HWND_TOP, (int)((kX[kSolo] - kMetadeX) * e + .5f), (int)((ys[i] - p.alto) * e + .5f), (int)(2 * kMetadeX * e + .5f), (int)(2 * p.alto * e + .5f), SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW);
        // Pinta já, no mesmo quadro em que a faixa andou; e o Premiere pode ter pintado por cima.
        RedrawWindow(p.bs[i].h, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW);
    }
    return true;
}
void procurarPaineis() {
    g_ps.erase(std::remove_if(g_ps.begin(), g_ps.end(), [](const Painel& p) { return !IsWindow(p.h); }), g_ps.end());
    auto ver = [](HWND h, LPARAM) -> BOOL {
        wchar_t t[64] = L"";
        InternalGetWindowText(h, t, 64);
        if (!wcscmp(t, L"DroverLord - TabPanel Window") && IsWindowVisible(h) && std::none_of(g_ps.begin(), g_ps.end(), [&](const Painel& p) { return p.h == h; })) { g_ps.emplace_back(); g_ps.back().h = h; }
        return TRUE;
    };
    EnumThreadWindows(GetCurrentThreadId(), [](HWND h, LPARAM f) -> BOOL { auto v = (WNDENUMPROC)f; v(h, 0); EnumChildWindows(h, v, 0); return TRUE; }, (LPARAM)(WNDENUMPROC)ver);
}
// Espera a tela mostrar o que os cliques pediram e passa ao agente, que confere e acerta o que faltar.
void acompanhar() {
    if (!g_lote.h) return;
    Foto f;
    std::vector<float> ys;
    auto p = std::find_if(g_ps.begin(), g_ps.end(), [](const Painel& x) { return x.h == g_lote.h; });
    const bool sumiu = !IsWindow(g_lote.h) || p == g_ps.end() || p->bs.empty();
    if (sumiu || GetTickCount64() - g_lote.t0 > 700 || (fotografar(g_lote.h, f) && olhosDe(*p, f, ys) == g_lote.quer)) avisarAgente();
}
// Logo depois de o Premiere mexer na timeline: os S andam junto com as faixas.
void seguir() {
    g_marcado = false;
    for (auto& p : g_ps) if (p.linhas && arrumar(p)) g_quieto = 0;
}
void marcar() {
    avivar();
    const ULONGLONG t = GetTickCount64();
    if (!g_marcado) { g_marcado = g_ctl && PostMessageW(g_ctl, kArrumar, 0, 0); g_marca = t; }
    else if (t - g_marca >= 16) { g_marca = t; seguir(); }  // num arrasto o Premiere pode só buscar mensagens do mouse
}
// O Premiere muitas vezes pinta sem passar pela fila (UpdateWindow no meio da roda), e a thread segue ocupada por centenas
// de ms: nem o gancho nem o relógio veem a tempo. O fim da pintura é o instante exato em que as faixas mudaram de lugar.
std::atomic<int> g_emVoo{0};
decltype(&EndPaint) EndPaint_Original;
BOOL WINAPI EndPaint_Hook(HWND h, const PAINTSTRUCT* ps) {
    g_emVoo++;
    const BOOL r = EndPaint_Original(h, ps);
    static bool dentro = false;  // só a thread da tela chega até ele
    if (!g_fim && g_ctl && GetWindowThreadProcessId(g_ctl, nullptr) == GetCurrentThreadId() && !dentro) {
        dentro = true;
        for (auto& p : g_ps) if (p.h == h && p.linhas) {
            p.avisa = true;
            // Desenho só nos clipes, ou só no relógio: as faixas continuam onde estavam.
            const float e = GetDpiForWindow(h) / 96.f;
            const bool longe = ps && !IsRectEmpty(&ps->rcPaint) && (ps->rcPaint.left >= kLargura * e || ps->rcPaint.bottom <= kRelogio * e);
            if (!longe && arrumar(p)) avivar();
            else if (!g_rapido) SetTimer(g_ctl, 3, 60, nullptr);  // mais um olhar quando as pinturas sossegarem; tocando, ele é sempre adiado
            break;
        }
        dentro = false;
    }
    g_emVoo--;
    return r;
}
void rapida() {
    acompanhar();
    seguir();
    if (g_lote.h) g_quieto = 0;
    if (++g_quieto > 12) { KillTimer(g_ctl, 2); g_rapido = false; }
}
void batida() {
    g_batida++;
    if (g_batida % 3 == 0) ouvirAgente();
    acompanhar();
    // Cada aba da timeline é uma janela, e as escondidas ficam na lista: com dezenas de sequências abertas, contar com elas atrasava
    // os S da sequência nova em um segundo por aba. Só vale o que está à vista, e sem timeline à vista a procura não espera.
    bool tem = std::any_of(g_ps.begin(), g_ps.end(), [](const Painel& p) { return p.linhas && IsWindowVisible(p.h); });
    if (g_batida % (tem ? 30 : 5) == 1) procurarPaineis();
    for (auto& p : g_ps) if (p.linhas && (p.sujo || g_batida % 5 == 0)) arrumar(p);
    // Os outros painéis, um por vez: ler todos juntos daria um tranco.
    if (g_ps.empty() || (tem && g_batida % 10)) return;
    for (size_t i = 0; i < g_ps.size(); i++) {
        auto& p = g_ps[++g_procura % g_ps.size()];
        if (p.linhas || !IsWindowVisible(p.h)) continue;
        arrumar(p);
        break;
    }
}
void largar() {
    for (auto& p : g_ps) for (auto& b : p.bs) DestroyWindow(b.h);
    g_ps.clear();
    g_sobreS = nullptr;
    g_lote = {};
}
LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_TIMER) { if (!g_fim) { if (w == 2) rapida(); else if (w == 3) { KillTimer(h, 3); seguir(); } else batida(); } return 0; }
    if (m == kArrumar) { if (!g_fim) seguir(); return 0; }
    if (m == WM_APP) { for (auto& p : g_ps) p.cru.clear(); return 0; }  // a opção mudou: olhar tudo de novo
    if (m == WM_CLOSE) { KillTimer(h, 1); KillTimer(h, 2); KillTimer(h, 3); largar(); DestroyWindow(h); g_ctl = nullptr; UnregisterClassW(classe(L"ThSolo").c_str(), eu()); return 0; }
    return DefWindowProcW(h, m, w, l);
}
void comecarSolo() {
    WNDCLASSW c{};
    c.hInstance = eu();
    c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    std::wstring a = classe(L"ThSolo"), b = classe(L"ThSoloCtl");
    c.lpfnWndProc = procS; c.lpszClassName = a.c_str(); RegisterClassW(&c);
    c.lpfnWndProc = procCtl; c.lpszClassName = b.c_str(); RegisterClassW(&c);
    g_ctl = CreateWindowExW(0, b.c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, eu(), nullptr);
    if (g_ctl) SetTimer(g_ctl, 1, 100, nullptr);
}

LRESULT CALLBACK mensagens(int n, WPARAM w, LPARAM l) {
    MSG* m = (MSG*)l;
    const bool tirou = w & PM_REMOVE;  // pode vir junto com outras marcas do PeekMessage
    if (n == HC_ACTION && !g_fim) {
        static bool tentou = false;  // uma vez só: sem a janela, o arrasto continua valendo
        if (!tentou) { tentou = true; comecarSolo(); }
        // Tudo o que pode mover as faixas: arrasto da divisória, roda, e o próprio redesenho.
        const UINT i = m->message;
        if (tirou && !g_ps.empty() && ((i == WM_MOUSEMOVE && (m->wParam & MK_LBUTTON)) || i == WM_LBUTTONUP || i == WM_MOUSEWHEEL)) marcar();
        // O Premiere espia o WM_PAINT antes de atender. Um recado posto na fila a cada espiada passaria sempre na frente, e a
        // timeline pararia de se redesenhar: só vale o redesenho já entregue, e com um respiro entre um e outro.
        if (i == WM_PAINT) for (auto& p : g_ps) if (p.h == m->hwnd) {
            p.sujo = true;
            if (p.avisa) break;  // já se olha no fim da pintura: olhar também antes e depois triplicava o custo de tocar
            if (p.linhas && tirou && GetTickCount64() - g_marca >= 10) marcar(); else if (p.linhas) avivar();
        }
    }
    if (n != HC_ACTION || g_fim || m->message < WM_MOUSEFIRST || m->message > WM_MOUSELAST) return CallNextHookEx(nullptr, n, w, l);
    if ((m->wParam & 0xFFFF0000) == kNosso && m->message <= WM_LBUTTONUP) m->wParam &= 0xFFFF;
    else if (g.fase == kPuxando) {
        if (m->hwnd && (m->message == WM_LBUTTONUP || m->message == WM_MOUSEMOVE) && tirou && !g.solto) {
            POINT p = {GET_X_LPARAM(m->lParam), GET_Y_LPARAM(m->lParam)};
            if (m->hwnd == g.h || MapWindowPoints(m->hwnd, g.h, &p, 1)) passou(p.y);
            g.solto = m->message == WM_LBUTTONUP;
        }
        m->message = WM_NULL;
    } else if (tirou) {
        if (m->message == WM_LBUTTONDOWN || m->message == WM_LBUTTONDBLCLK) apertou(m->hwnd, m->lParam, m->wParam);
        else if (g.fase == kApertado) {
            POINT p = {GET_X_LPARAM(m->lParam), GET_Y_LPARAM(m->lParam)};
            if (m->hwnd != g.h && m->hwnd) MapWindowPoints(m->hwnd, g.h, &p, 1);
            if (m->message != WM_MOUSEMOVE) { diario("mensagem %x antes de arrastar", m->message); acabar(); }
            else if ((m->wParam & MK_LBUTTON) && std::abs(p.y / g.e - g.y0) > kMeio) {
                // O Premiere recebe o fim do clique onde ele começou.
                diario("arrasto visto pela mensagem, y %ld, janela %s", p.y, m->hwnd == g.h ? "igual" : "outra");
                comecar(p.y);
                m->hwnd = g.h;
                m->message = WM_LBUTTONUP;
                m->wParam = 0;
                m->lParam = g.lugar;
                sairDeCima();
            }
        }
    }
    return CallNextHookEx(nullptr, n, w, l);
}

// ------------------------------------------------------------------ entrar e sair

DWORD threadDaTela() {
    DWORD t = 0;
    EnumWindows([](HWND h, LPARAM l) -> BOOL {
        DWORD p, t = GetWindowThreadProcessId(h, &p);
        if (p != GetCurrentProcessId() || !IsWindowVisible(h) || GetMenuItemCount(GetMenu(h)) < 5) return TRUE;
        *(DWORD*)l = t;
        return FALSE;
    }, (LPARAM)&t);
    return t;
}
HANDLE g_parar = nullptr;
DWORD WINAPI esperar(void*) {
    // A janela principal pode demorar a aparecer.
    while (!g_fim) {
        if (DWORD t = threadDaTela()) g_gancho = SetWindowsHookExW(WH_GETMESSAGE, mensagens, nullptr, t);
        // O Windows tira o gancho quando esta thread acaba: ela fica parada aqui até o mod sair.
        WaitForSingleObject(g_parar, g_gancho ? INFINITE : 1000);
    }
    if (g_gancho) { UnhookWindowsHookEx(g_gancho); g_gancho = nullptr; }
    return 0;
}
HANDLE g_espera = nullptr;

}  // namespace

void Wh_ModSettingsChanged() {
    g_comSolo = Wh_GetIntSetting(L"solo") != 0;
    if (HWND h = g_ctl) PostMessageW(h, WM_APP, 0, 0);
}
BOOL Wh_ModInit() {
    Wh_ModSettingsChanged();
    g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    g_espera = g_parar ? CreateThread(nullptr, 0, esperar, nullptr, 0, nullptr) : nullptr;
    if (!g_espera) return FALSE;
    Wh_SetFunctionHook((void*)EndPaint, (void*)EndPaint_Hook, (void**)&EndPaint_Original);  // sem ele o S só atrasa: o resto vale
    return TRUE;
}
void Wh_ModBeforeUninit() {
    g_fim = true;
    // As janelas são da thread da tela, e o código delas vai embora com o mod.
    if (HWND h = g_ctl) SendMessageW(h, WM_CLOSE, 0, 0);
    UnregisterClassW(classe(L"ThSoloCtl").c_str(), eu());
    SetEvent(g_parar);
    WaitForSingleObject(g_espera, 3000);
}
void Wh_ModUninit() {
    for (int i = 0; i < 100 && g_emVoo.load(); i++) Sleep(10);
}
