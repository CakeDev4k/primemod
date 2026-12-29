// Liga e desliga os botões das faixas arrastando: aperta em um, puxa pela coluna, e as
// outras faixas ficam iguais à primeira. Vale para cadeado, faixa alvo, sync, olho, M e S.
//
// O primeiro clique é sempre do Premiere. Só quando o mouse passa para outra faixa o mod
// solta aquele botão e manda um clique em cada faixa que ainda está diferente. O estado
// vem da imagem dos botões: a API de script não conta de todos eles.
// Fora: V1/A1 da esquerda (é uma escolha, não liga e desliga) e o microfone (começa a gravar).
#include <windows.h>
#include <windowsx.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdarg>
#include <cstdio>
#include <cstdlib>
#include <vector>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

enum Coluna { kCadeado, kAlvo, kSync, kOlho, kSolo, kColunas };
constexpr int kX[kColunas] = {48, 72, 96, 120, 144};  // centro de cada coluna a 100%
constexpr int kLargura = 156, kMeio = 9;              // até onde ler; meia altura de um botão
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
bool fotografar(HWND h, Foto& f) {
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
        if (ok) reduzir((DWORD*)p, w, a, e, f);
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
std::vector<Faixa> faixas(const Foto& f) {
    std::vector<Faixa> r;
    for (int y = 7; y < f.h - 7; y++) {
        float s = parecido(f, y);
        if (s < .7f) continue;
        // O melhor encaixe por perto é o centro.
        for (int k = y + 1; k < std::min(f.h - 7, y + 5); k++) if (float t = parecido(f, k); t > s) { s = t; y = k; }
        r.push_back({(float)y});
        y += 9;
    }
    return r;
}
// O fundo da faixa: a coluna vazia entre o botão alvo e o sync.
DWORD fundoDe(const Foto& f, float y) { return f.em(86.5f, y); }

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
        int s = estado(f, x.y, g.c);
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
    int c = 0;
    while (c < kColunas && std::abs(x - kX[c]) > 10.5f) c++;
    Foto f;
    if (c == kColunas || !fotografar(h, f)) return;
    auto fs = faixas(f);
    if (fs.size() < 2) return;
    for (auto& k : fs) if (std::abs(k.y - y) <= kMeio) {
        int s = estado(f, k.y, c);
        if (s < 0) return;
        g.fase = kApertado; g.h = h; g.e = e; g.c = c; g.antes = s; g.y0 = g.cima = g.baixo = k.y; g.lugar = l;
        g.relogio = SetTimer(nullptr, 0, 15, relogio);
        diario("apertou coluna %d, y %.0f, estado %d, relogio %d", c, k.y, s, g.relogio != 0);
        return;
    }
}

LRESULT CALLBACK mensagens(int n, WPARAM w, LPARAM l) {
    MSG* m = (MSG*)l;
    const bool tirou = w & PM_REMOVE;  // pode vir junto com outras marcas do PeekMessage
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

BOOL Wh_ModInit() {
    g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    g_espera = g_parar ? CreateThread(nullptr, 0, esperar, nullptr, 0, nullptr) : nullptr;
    return g_espera != nullptr;
}
void Wh_ModBeforeUninit() {
    g_fim = true;
    SetEvent(g_parar);
    WaitForSingleObject(g_espera, 3000);
}
void Wh_ModUninit() {}
void Wh_ModSettingsChanged() {}
