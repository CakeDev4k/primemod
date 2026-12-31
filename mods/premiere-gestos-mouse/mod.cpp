// Gestos do mouse: zoom com a roda, arrastar a timeline com o botão do meio, clique que leva a
// agulha e quadro a quadro com Shift + roda.
//
// Nada aqui mexe no projeto: cada gesto vira um gesto que o Premiere já entende (Alt + roda dá zoom,
// a roda na régua do monitor anda um quadro, clicar na régua move a agulha). Para isso o mod entrega
// a mensagem trocada e, só enquanto ela é atendida, responde ao Premiere quais teclas e que lugar do
// mouse ele deve ver.
//
// A ideia dos gestos, e quais mensagens o Premiere entende, vêm do Timeline Tweaks (mechugo, MIT; ver
// AVISOS.md). O código é nosso.
#include <windhawk_utils.h>
#include <windowsx.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdlib>
#include <cwchar>
#include <vector>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

std::atomic<bool> g_zoom{true}, g_meio{true}, g_clique{true}, g_ima{true}, g_quadro{true}, g_fim{false};
std::atomic<int> g_emVoo{0};
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

// ------------------------------------------------------------------ o que o Premiere vê

enum Tecla { kAlt = 1, kShift = 2, kCtrl = 4, kEsq = 8 };
struct Fingido { bool sim = false; int teclas = 0; POINT mouse{}; };
thread_local Fingido t_f;

decltype(&GetKeyState) GetKeyState_Original;
decltype(&GetAsyncKeyState) GetAsyncKeyState_Original;
decltype(&GetCursorPos) GetCursorPos_Original;

int bit(int vk) {
    switch (vk) {
    case VK_MENU: case VK_LMENU: return kAlt;
    case VK_SHIFT: case VK_LSHIFT: return kShift;
    case VK_CONTROL: case VK_LCONTROL: return kCtrl;
    case VK_LBUTTON: return kEsq;
    case VK_RMENU: case VK_RSHIFT: case VK_RCONTROL: case VK_MBUTTON: case VK_RBUTTON: return 16;  // nunca apertadas
    }
    return 0;
}
SHORT WINAPI GetKeyState_Hook(int vk) {
    const int b = t_f.sim ? bit(vk) : 0;
    return b ? (t_f.teclas & b ? (SHORT)0xFF80 : 0) : GetKeyState_Original(vk);
}
SHORT WINAPI GetAsyncKeyState_Hook(int vk) {
    const int b = t_f.sim ? bit(vk) : 0;
    return b ? (t_f.teclas & b ? (SHORT)0x8000 : 0) : GetAsyncKeyState_Original(vk);
}
BOOL WINAPI GetCursorPos_Hook(LPPOINT p) {
    if (!t_f.sim || !p) return GetCursorPos_Original(p);
    *p = t_f.mouse;
    return TRUE;
}

using Entrega = LRESULT(WINAPI*)(const MSG*);

// Entrega ao Premiere uma mensagem do mouse como se a pessoa tivesse feito aquele gesto ali.
LRESULT dar(const MSG& de, Entrega f, HWND h, UINT id, int teclas, POINT tela, int giro = 0) {
    MSG m = de;
    m.hwnd = h; m.message = id; m.pt = tela;
    const WORD w = (WORD)((teclas & kShift ? MK_SHIFT : 0) | (teclas & kCtrl ? MK_CONTROL : 0) | (teclas & kEsq ? MK_LBUTTON : 0));
    m.wParam = MAKEWPARAM(w, id == WM_MOUSEWHEEL ? giro : 0);
    POINT p = tela;
    if (id != WM_MOUSEWHEEL) ScreenToClient(h, &p);
    m.lParam = MAKELPARAM(p.x, p.y);
    const Fingido antes = t_f;
    t_f = {true, teclas, tela};
    const LRESULT r = f(&m);
    t_f = antes;
    return r;
}
int teclasAgora() {
    auto k = [](int vk) { return GetKeyState_Original(vk) < 0; };
    return (k(VK_MENU) ? kAlt : 0) | (k(VK_SHIFT) ? kShift : 0) | (k(VK_CONTROL) ? kCtrl : 0);
}

// ------------------------------------------------------------------ achar as partes de um painel

struct Foto {
    int w = 0, h = 0;
    std::vector<DWORD> px;
    DWORD em(int x, int y) const { return px[(size_t)y * w + x]; }
};
bool fotografar(HWND j, RECT r, Foto& f) {
    f.w = r.right - r.left; f.h = r.bottom - r.top;
    if (f.w < 8 || f.h < 1 || f.w > 16000 || f.h > 8000) return false;
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), f.w, -f.h, 1, 32, BI_RGB};
    void* p = nullptr;
    HDC o = GetDC(j), d = CreateCompatibleDC(o);
    HBITMAP b = CreateDIBSection(d, &bi, DIB_RGB_COLORS, &p, nullptr, 0);
    bool ok = false;
    if (b) {
        HGDIOBJ v = SelectObject(d, b);
        ok = BitBlt(d, 0, 0, f.w, f.h, o, r.left, r.top, SRCCOPY);
        GdiFlush();
        if (ok) f.px.assign((DWORD*)p, (DWORD*)p + (size_t)f.w * f.h);
        SelectObject(d, v);
        DeleteObject(b);
    }
    DeleteDC(d);
    ReleaseDC(j, o);
    return ok;
}
int dif(DWORD a, DWORD b) {
    int m = 0;
    for (int s = 0; s < 24; s += 8) m = std::max(m, std::abs((int)(a >> s & 255) - (int)(b >> s & 255)));
    return m;
}

// Os risquinhos de uma régua de tempo: finos e à mesma distância, muito ou pouco afastados conforme
// o zoom. Vale em qualquer tema, porque só compara cada ponto com os vizinhos.
struct Regua { int y = -1, esq = 0, dir = 0, vao = 0, bons = 0; };
bool linhaDeRegua(const Foto& f, int y, Regua& r) {
    static thread_local std::vector<int> xs;
    xs.clear();
    for (int x = 4; x < f.w - 4;) {
        int n = 0;
        while (n < 4 && x + n < f.w - 4 && dif(f.em(x + n, y), f.em(x - 1, y)) > 40) n++;
        if (n >= 1 && n <= 3 && dif(f.em(x + n, y), f.em(x - 1, y)) < 12) { xs.push_back(x); x += n + 1; }
        else x += std::max(1, n);
    }
    // A maior sequência de vãos iguais. A agulha esconde alguns riscos, e a pontinha dela parece um a mais.
    r = {};
    // Por isso o vão se tenta com o vizinho e com o seguinte.
    for (size_t i = 0; i + 1 < xs.size(); i++) for (size_t prox = i + 1; prox < std::min(i + 3, xs.size()); prox++) {
        const int vao = xs[prox] - xs[i];
        if (vao < 4 || (int)xs.size() - (int)i <= r.bons) continue;
        int fim = xs[prox], bons = 1, fora = 0;
        for (size_t k = prox + 1; k < xs.size() && fora < 3; k++) {
            const int d = xs[k] - fim, vezes = std::max(1, (int)std::lround(d / (double)vao));
            if (vezes > 2 + 60 / vao) break;
            // A conta quebrada do zoom faz um vão variar de um ponto.
            if (std::abs(d - vezes * vao) > vezes) { fora++; continue; }
            bons += vezes == 1;
            fora = 0;
            fim = xs[k];
        }
        if (bons >= 3 && (bons > r.bons || (bons == r.bons && fim - xs[i] > r.dir - r.esq))) r = {y, xs[i], fim, vao, bons};
    }
    // Com um risco tapado logo no começo, a conta parte do seguinte: volta aos que caem no mesmo compasso.
    for (size_t i = xs.size(); i-- > 0 && r.vao;) {
        const int d = r.esq - xs[i], vezes = (int)std::lround(d / (double)r.vao);
        if (d <= 0) continue;
        if (vezes > 2 + 60 / r.vao) break;
        if (vezes >= 1 && std::abs(d - vezes * r.vao) <= vezes) r.esq = xs[i];
    }
    return (r.dir - r.esq) * 3 > f.w;  // letras também têm traços finos, mas não ocupam o painel
}
// Os riscos são de pé: três linhas seguidas precisam dizer o mesmo. Vale a linha com mais riscos certos;
// as de baixo, onde a agulha afina e atrapalha a conta, só dizem até onde a régua desce.
bool acharRegua(const Foto& f, Regua& r) {
    Regua a, b;
    int iguais = 0;
    r = {};
    for (int y = 0; y < f.h; y++, b = a) {
        if (!linhaDeRegua(f, y, a)) { a = {}; iguais = 0; continue; }
        iguais = a.vao == b.vao && a.dir == b.dir ? iguais + 1 : 1;
        if (iguais >= 3 && a.bons > r.bons) r = a;
        else if (r.y == y - 1 && a.dir == r.dir) r.y = y;
    }
    return r.y >= 0;
}

// O ícone de sync, igual em toda faixa e que só a timeline tem (o mesmo que "Arrastar nas faixas" procura).
constexpr const char* kSync[2][14] = {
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
     "0000000000000000"}};
float parecido(const Foto& f, float e, int cy, int qual) {
    float a[224], ma = 0, mb = 0, ab = 0, aa = 0, bb = 0;
    for (int i = 0; i < 224; i++) {
        const int x = (int)((8 + i % 16 + .5f) * e), y = (int)((cy - 7 + i / 16 + .5f) * e);
        const DWORD c = x < f.w && y >= 0 && y < f.h ? f.em(x, y) : 0;
        a[i] = ((c & 255) + (c >> 8 & 255) + (c >> 16 & 255)) / 3.f;
        ma += a[i] / 224; mb += (kSync[qual][i / 16][i % 16] - '0') / 224.f;
    }
    for (int i = 0; i < 224; i++) { const float p = a[i] - ma, q = kSync[qual][i / 16][i % 16] - '0' - mb; ab += p * q; aa += p * p; bb += q * q; }
    return aa < 224 * 9 ? 0 : std::abs(ab) / std::sqrt(aa * bb);
}

float escala(HWND h) { return GetDpiForWindow(h) / 96.f; }
bool ehPainel(HWND h) {
    wchar_t t[48] = L"";
    InternalGetWindowText(h, t, 48);
    return !wcscmp(t, L"DroverLord - TabPanel Window");
}
// Onde a coluna do sync e as faixas começam, a 100%: no visual novo e no antigo (até o 24), medidos no 27.0.1 e no 24.0.
struct Medida { int sync, faixas; };
constexpr Medida kMedidas[2] = {{80, 205}, {94, 236}};
int g_medida = 0;
bool temFaixas(HWND h, float e, int alto) {
    for (int m : {g_medida, 1 - g_medida}) {
        Foto f;
        if (!fotografar(h, {(LONG)(kMedidas[m].sync * e), 0, (LONG)((kMedidas[m].sync + 32) * e) + 1, alto}, f)) return false;
        for (int y = 60; y < alto / e - 8; y++) if (parecido(f, e, y, 0) > .7f || parecido(f, e, y, 1) > .7f) { g_medida = m; return true; }
    }
    return false;
}

struct Linha {  // a timeline, em pontos da janela
    HWND h = nullptr;
    SIZE tam{};
    int esq = 0, dir = 0, regua = 0, fundo = 0;  // regua: a linha de baixo dela; as faixas vão daí até o fundo
    float e = 1;
    ULONGLONG visto = 0;
    bool dentro(POINT p) const { return p.x >= esq && p.x < dir && p.y > regua + 3 * e && p.y < fundo; }
};
Linha g_tl;
bool ehTimeline(HWND h, bool denovo) {
    RECT c;
    if (!GetClientRect(h, &c)) return false;
    const bool mesma = g_tl.h == h && g_tl.tam.cx == c.right && g_tl.tam.cy == c.bottom;
    if (mesma && !denovo && GetTickCount64() - g_tl.visto < 1000) return true;
    const float e = escala(h);
    if (c.right < 260 * e || c.bottom < 120 * e || !temFaixas(h, e, c.bottom)) return false;
    Foto f;
    Regua r;
    const int topo = (int)(24 * e);
    if (!fotografar(h, {0, topo, c.right, (LONG)(76 * e)}, f)) return false;
    if (acharRegua(f, r) && r.dir > c.right / 2) {
        // O começo das faixas fica no máximo um vão antes do primeiro risco, ou dois se a agulha tapa um; de fábrica é em kMedidas.
        g_tl = {h, {c.right, c.bottom}, std::clamp((int)(kMedidas[g_medida].faixas * e), r.esq - 2 * r.vao + 1, r.esq), 0, r.y + topo, 0, e, 0};
    } else if (!mesma) {
        // Com o zoom no máximo quase não há riscos: valem as medidas de fábrica até aparecerem.
        g_tl = {h, {c.right, c.bottom}, (int)(kMedidas[g_medida].faixas * e), 0, (int)((g_medida ? 43 : 56) * e), 0, e, 0};
    }
    g_tl.dir = (int)(c.right - 31 * e);
    g_tl.fundo = (int)(c.bottom - 28 * e);
    g_tl.visto = GetTickCount64();
    return true;
}

HWND imagemDe(HWND painel) {  // os monitores guardam a imagem numa janela de dentro
    HWND r = nullptr;
    EnumChildWindows(painel, [](HWND h, LPARAM l) -> BOOL {
        wchar_t t[24] = L"";
        RECT q;
        if (InternalGetWindowText(h, t, 24), wcscmp(t, L"SubWindow") || !IsWindowVisible(h) || !GetWindowRect(h, &q) || q.right - q.left < 100 || q.bottom - q.top < 80) return TRUE;
        *(HWND*)l = h;
        return FALSE;
    }, (LPARAM)&r);
    return r;
}

// Quem está sob o mouse. Se outro programa cobre o ponto, vale a janela que recebeu a mensagem.
struct Sob { HWND janela = nullptr, painel = nullptr; };
Sob sob(const MSG& m, POINT tela) {
    for (HWND h : {WindowFromPoint(tela), m.hwnd}) {
        if (!h || GetWindowThreadProcessId(h, nullptr) != GetCurrentThreadId()) continue;
        for (HWND w = h; w; w = GetAncestor(w, GA_PARENT)) {
            RECT r;
            if (ehPainel(w) && GetWindowRect(w, &r) && PtInRect(&r, tela)) return {h, w};
            if (w == GetAncestor(w, GA_ROOT)) break;
        }
    }
    return {};
}
POINT naTela(HWND h, int x, int y) { POINT p{x, y}; ClientToScreen(h, &p); return p; }
POINT naJanela(HWND h, POINT p) { ScreenToClient(h, &p); return p; }
POINT doPar(LPARAM l) { return {GET_X_LPARAM(l), GET_Y_LPARAM(l)}; }

// ------------------------------------------------------------------ quadro a quadro

bool andarQuadro(const MSG& m, Entrega f, HWND painel, int giro) {
    HWND im = painel ? imagemDe(painel) : nullptr;
    RECT q, c;
    if (!im || !GetWindowRect(im, &q) || !GetClientRect(painel, &c)) return false;
    // A régua do monitor fica embaixo da imagem. A roda ali é um quadro por passo.
    const int topo = naJanela(painel, {q.left, q.bottom}).y;
    Foto fo;
    Regua r;
    if (!fotografar(painel, {0, topo, c.right, c.bottom}, fo) || !acharRegua(fo, r)) return false;
    const POINT p = naTela(painel, (r.esq + r.dir) / 2, topo + r.y);
    dar(m, f, painel, WM_MOUSEMOVE, 0, p);
    dar(m, f, painel, WM_MOUSEWHEEL, 0, p, giro);
    return true;
}
// O monitor mais à direita é o do programa.
HWND monitorDoPrograma(HWND perto) {
    struct Busca { HWND h; LONG x; } b{nullptr, LONG_MIN};
    EnumChildWindows(GetAncestor(perto, GA_ROOT), [](HWND h, LPARAM l) -> BOOL {
        RECT r;
        Busca& b = *(Busca*)l;
        if (IsWindowVisible(h) && ehPainel(h) && GetWindowRect(h, &r) && r.left > b.x && imagemDe(h)) b = {h, r.left};
        return TRUE;
    }, (LPARAM)&b);
    return b.h;
}
// A parte dos keyframes nos Controles de efeito: à direita, embaixo da régua. Com o gráfico do mod
// Curvas por cima, Shift + roda continua sendo dele: anda pelo gráfico.
bool nosKeyframes(const Sob& s, POINT tela) {
    wchar_t k[24] = L"";
    GetClassNameW(s.janela, k, 24);
    if (!wcsncmp(k, L"ThCurvas", 8)) return false;
    RECT c;
    Foto f;
    Regua r;
    const float e = escala(s.painel);
    if (!GetClientRect(s.painel, &c) || !fotografar(s.painel, {0, 0, c.right, std::min<LONG>(c.bottom, (LONG)(110 * e))}, f) || !acharRegua(f, r)) return false;
    const POINT p = naJanela(s.painel, tela);
    return p.x >= r.esq && p.x <= r.dir && p.y > r.y && p.y < c.bottom - 40 * e;
}

// ------------------------------------------------------------------ a roda

bool roda(const MSG& m, Entrega f) {
    if (m.wParam & (MK_LBUTTON | MK_RBUTTON | MK_MBUTTON)) return false;  // no meio de um arrasto da pessoa
    // Shift e Ctrl vêm na própria mensagem, como estavam quando a roda girou; o Alt não vem.
    const int k = (teclasAgora() & kAlt) | (m.wParam & MK_SHIFT ? kShift : 0) | (m.wParam & MK_CONTROL ? kCtrl : 0), giro = GET_WHEEL_DELTA_WPARAM(m.wParam);
    if (!(k == 0 || k == kAlt ? g_zoom : k == kShift ? g_quadro : g_fim) || !giro) return false;
    const POINT tela = doPar(m.lParam);
    const Sob s = sob(m, tela);
    if (!s.painel || !IsWindowEnabled(GetAncestor(s.painel, GA_ROOT))) return false;
    if (k == kShift) {
        if (HWND im = imagemDe(s.painel)) {
            RECT r;
            if (!GetWindowRect(im, &r) || !PtInRect(&r, tela) || !andarQuadro(m, f, s.painel, giro)) return false;
        } else if (ehTimeline(s.painel, false) || !nosKeyframes(s, tela) || !andarQuadro(m, f, monitorDoPrograma(s.painel), giro)) return false;
        dar(m, f, s.painel, WM_MOUSEMOVE, k, tela);  // o realce volta para onde o mouse está
        return true;
    }
    if (!ehTimeline(s.painel, false)) return false;
    const POINT p = naJanela(s.painel, tela);
    if (p.x < g_tl.esq || p.x >= g_tl.dir || p.y >= g_tl.fundo) return false;
    // Com e sem Alt trocam de lugar: nada do que a roda fazia se perde.
    dar(m, f, s.painel, WM_MOUSEWHEEL, k ^ kAlt, tela, giro);
    return true;
}

// ------------------------------------------------------------------ arrastar com o botão do meio

struct Puxao {
    bool sim = false, andou = false;
    POINT em{}, ultimo{};    // onde apertou e onde a mão estava, na tela
    double rx = 0, ry = 0;   // quanto a mão andou e a timeline ainda não
    double passoX = 0, passoY = 0;  // tamanho de um giro, que muda com a janela e com as faixas: se aprende no caminho
} g_p;

void largar() {
    g_p = {};
    if (GetCapture() == g_tl.h) ReleaseCapture();
}
// O cabeçalho das faixas, na metade (vídeo ou áudio) em que a mão pegou.
bool cabecalho(Foto& f) {
    return fotografar(g_tl.h, {(LONG)(36 * g_tl.e), (LONG)(g_tl.regua + 4), (LONG)(140 * g_tl.e), g_tl.fundo}, f);
}
// Quantos pontos o desenho desceu de a para b. Só contam as linhas que mudaram; 0 = não deu para saber.
// As faixas se parecem entre si: na dúvida vale o menor deslocamento.
int desceu(const Foto& a, const Foto& b, int sinal, int limite) {
    std::vector<char> mudou(b.h);
    int n = 0;
    for (int y = 0; y < b.h; y++) n += mudou[y] = memcmp(&a.px[(size_t)y * a.w], &b.px[(size_t)y * b.w], b.w * 4) != 0;
    if (n < 6) return 0;
    double melhor = 1e18;
    int achou = 0;
    for (int i = 0; i < std::min(limite, b.h * 2 / 3); i++) {
        long long soma = 0;
        int c = 0;
        for (int y = 0; y < b.h; y++) {
            const int o = y - i * sinal;
            if (!mudou[y] || o < 0 || o >= b.h) continue;
            for (int x = 0; x < b.w; x += 3) soma += dif(a.em(x, o), b.em(x, y));
            c++;
        }
        if (c < n / 3) continue;
        const double q = (double)soma / c + i * .1;
        if (q < melhor) { melhor = q; achou = i; }
    }
    return achou * sinal;
}
// A régua inteira, com os números: é por eles que se vê quanto ela correu.
bool faixaDaRegua(Foto& f) {
    return fotografar(g_tl.h, {(LONG)(g_tl.esq + 6 * g_tl.e), (LONG)(g_tl.regua - 26 * g_tl.e), g_tl.dir, g_tl.regua}, f);
}
// Quantos pontos o desenho correu para o lado; 0 = parado ou não deu para saber.
int correu(const Foto& a, const Foto& b, int sinal, int limite) {
    if (a.px == b.px) return 0;
    double melhor = 1e18;
    int achou = 0;
    for (int i = 0; i < std::min(limite, b.w * 2 / 3); i++) {
        long long soma = 0;
        int c = 0;
        for (int y = 0; y < b.h; y += 2) for (int x = 0; x < b.w; x++) {
            const int o = x - i * sinal;
            if (o < 0 || o >= b.w) continue;
            soma += dif(a.em(o, y), b.em(x, y));
            c++;
        }
        const double q = (double)soma / c + i * .002;
        if (q < melhor) { melhor = q; achou = i; }
    }
    return achou * sinal;
}
void puxar(const MSG& m, Entrega f, POINT tela) {
    if (!g_p.andou && std::abs(tela.x - g_p.em.x) < 4 && std::abs(tela.y - g_p.em.y) < 4) return;
    g_p.andou = true;
    g_p.rx += tela.x - g_p.ultimo.x;
    g_p.ry += tela.y - g_p.ultimo.y;
    g_p.ultimo = tela;
    // Medido no 27.0.1: uns 5% da largura do painel. Vale até o primeiro giro mostrar o certo.
    const double passo = g_p.passoX > 0 ? g_p.passoX : g_tl.tam.cx * .052;
    if (const int n = std::clamp((int)std::lround(g_p.rx / passo), -12, 12)) {
        Foto a, b;
        const bool tem = faixaDaRegua(a);
        dar(m, f, g_tl.h, WM_MOUSEWHEEL, 0, g_p.em, n * WHEEL_DELTA);
        UpdateWindow(g_tl.h);
        const int d = tem && faixaDaRegua(b) && a.px.size() == b.px.size() ? correu(a, b, n > 0 ? 1 : -1, (int)(std::abs(n) * passo * 2.2)) : 0;
        // Um giro cortado pelo começo da timeline é menor e não ensina nada.
        if (std::abs(d) >= std::abs(n) * passo * .6) g_p.passoX = std::abs((double)d / n);
        g_p.rx -= d ? d : n * passo;
        if (g_p.rx * n < 0) g_p.rx = std::max(-.4, std::min(.4, g_p.rx / passo)) * passo;  // passou da mão: espera, nunca volta
    }
    const double alto = g_p.passoY > 0 ? g_p.passoY : 17 * g_tl.e;
    if (const int n = std::clamp((int)std::lround(g_p.ry / alto), -4, 4)) {
        Foto a, b;
        const bool tem = cabecalho(a);
        dar(m, f, g_tl.h, WM_MOUSEWHEEL, kCtrl, g_p.em, n * WHEEL_DELTA);
        UpdateWindow(g_tl.h);
        const int d = tem && cabecalho(b) && a.px.size() == b.px.size() ? desceu(a, b, n > 0 ? 1 : -1, (int)(std::abs(n) * (g_p.passoY > 0 ? g_p.passoY * 1.5 : 200 * g_tl.e))) : 0;
        if (d && std::abs(d) >= 6 * std::abs(n)) g_p.passoY = std::abs((double)d / n);
        g_p.ry -= d ? d : n * alto;
        if (g_p.ry * n < 0) g_p.ry = std::max(-.4, std::min(.4, g_p.ry / alto)) * alto;  // passou da mão: espera, nunca volta
    }
}
bool botaoDoMeio(const MSG& m, Entrega f) {
    if (m.message == WM_MBUTTONDOWN || m.message == WM_MBUTTONDBLCLK) {
        if (g_p.sim) largar();
        if (!g_meio || (m.wParam & (MK_LBUTTON | MK_RBUTTON)) || !ehPainel(m.hwnd) || !ehTimeline(m.hwnd, true) || !g_tl.dentro(doPar(m.lParam))) return false;
        g_p = {};
        g_p.sim = true;
        g_p.em = g_p.ultimo = naTela(m.hwnd, GET_X_LPARAM(m.lParam), GET_Y_LPARAM(m.lParam));
        SetCapture(m.hwnd);
        SetCursor(LoadCursorW(nullptr, (LPCWSTR)IDC_SIZEALL));
        return true;
    }
    if (!g_p.sim) return false;
    // O botão pode ter sido solto onde o Premiere não fica sabendo.
    if (!g_meio || !IsWindow(g_tl.h) || m.message == WM_LBUTTONDOWN || m.message == WM_RBUTTONDOWN || m.message == WM_KEYDOWN ||
        (m.message == WM_MOUSEMOVE && !(m.wParam & MK_MBUTTON))) { largar(); return false; }
    if (m.message == WM_MOUSEWHEEL) return true;
    if (m.message != WM_MOUSEMOVE && m.message != WM_MBUTTONUP) return false;
    const POINT tela = naTela(m.hwnd, GET_X_LPARAM(m.lParam), GET_Y_LPARAM(m.lParam));
    puxar(m, f, tela);
    if (m.message == WM_MBUTTONUP) {
        const HWND h = g_tl.h;
        largar();
        if (IsWindow(h)) dar(m, f, h, WM_MOUSEMOVE, teclasAgora(), tela);
    }
    return true;
}

// ------------------------------------------------------------------ clique que leva a agulha

struct { bool sim = false; HWND h = nullptr; POINT em{}; } g_c;

// Só a ferramenta Seleção mostra a seta comum; borda de clipe e as outras ferramentas têm cursor próprio.
bool ehSeta() { return GetCursor() == LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW); }

// O ímã da timeline (S) está aceso? O botão ligado tem um fundo próprio; desligado, é a cor do painel. No visual antigo não há
// fundo: o desenho é que muda de cor (azul, ou a do Tema), e apagado ele é igual ao do marcador, dois botões adiante, que nunca acende.
bool imaLigado() {
    const float e = g_tl.e;
    Foto f;
    if (g_medida) {
        if (!fotografar(g_tl.h, {(LONG)(54 * e), (LONG)(28 * e), (LONG)(136 * e), (LONG)(42 * e)}, f)) return false;
        auto em = [&](int x) { return f.em(std::min(f.w - 1, (int)((x - 54 + .5f) * e)), std::min(f.h - 1, (int)((34 - 28 + .5f) * e))); };
        return dif(em(58), em(130)) > 40 && dif(em(65), em(130)) > 40 && dif(em(130), em(120)) > 40;
    }
    if (!fotografar(g_tl.h, {(LONG)(38 * e), (LONG)(28 * e), (LONG)(74 * e), (LONG)(53 * e)}, f)) return false;
    auto em = [&](int x, int y) { return f.em(std::clamp((int)((x - 38 + .5f) * e), 0, f.w - 1), std::clamp((int)((y - 28 + .5f) * e), 0, f.h - 1)); };
    const DWORD painel = em(40, 40), fundo = em(48, 32);
    for (POINT p : {POINT{48, 48}, POINT{64, 32}, POINT{64, 48}}) if (dif(em(p.x, p.y), fundo) > 6) return false;
    return dif(em(71, 40), painel) <= 6 && dif(fundo, painel) >= 12;
}

bool clique(const MSG& m, Entrega f, LRESULT& r) {
    const POINT p = doPar(m.lParam);
    switch (m.message) {
    case WM_LBUTTONDOWN:
        g_c = {};
        if (g_clique && !teclasAgora() && !(m.wParam & (MK_RBUTTON | MK_MBUTTON)) && ehPainel(m.hwnd) && ehSeta() && ehTimeline(m.hwnd, true) && g_tl.dentro(p)) {
            g_c.sim = true; g_c.h = m.hwnd; g_c.em = p;
        }
        return false;
    case WM_MOUSEMOVE:
        if (g_c.sim && (std::abs(p.x - g_c.em.x) >= GetSystemMetrics(SM_CXDRAG) || std::abs(p.y - g_c.em.y) >= GetSystemMetrics(SM_CYDRAG))) g_c.sim = false;
        return false;
    case WM_LBUTTONUP: {
        if (!g_c.sim || m.hwnd != g_c.h) { g_c.sim = false; return false; }
        g_c.sim = false;
        r = f(&m);  // primeiro o clique normal, que seleciona o clipe
        if (!g_clique || !IsWindow(m.hwnd) || teclasAgora() || !IsWindowEnabled(GetAncestor(m.hwnd, GA_ROOT))) return true;
        const POINT regua = naTela(m.hwnd, g_c.em.x, g_tl.regua - (int)(4 * g_tl.e));
        dar(m, f, m.hwnd, WM_MOUSEMOVE, 0, regua);
        const bool gruda = g_ima && imaLigado();
        dar(m, f, m.hwnd, WM_LBUTTONDOWN, kEsq, regua);
        // Puxada com Shift, a agulha já encaixa nos cortes, e no quadro exato: quem acha o corte é o Premiere.
        if (gruda) for (int x : {4, 2, 0}) dar(m, f, m.hwnd, WM_MOUSEMOVE, kEsq | kShift, {regua.x + (int)(x * g_tl.e), regua.y});
        dar(m, f, m.hwnd, WM_LBUTTONUP, gruda ? kShift : 0, regua);
        dar(m, f, m.hwnd, WM_MOUSEMOVE, 0, naTela(m.hwnd, p.x, p.y));
        return true;
    }
    case WM_LBUTTONDBLCLK: case WM_RBUTTONDOWN: case WM_MBUTTONDOWN: case WM_KEYDOWN: g_c.sim = false;
    }
    return false;
}

// ------------------------------------------------------------------ entrar e sair

thread_local int t_nivel = 0;
LRESULT despachar(const MSG* m, Entrega f) {
    const bool nossa = m && (m->message == WM_KEYDOWN || (m->message >= WM_MOUSEFIRST && m->message <= WM_MOUSELAST));
    if (t_nivel) {
        // Um laço de mensagens aberto dentro de um gesto (menu, janela): ali valem as teclas de verdade.
        const Fingido antes = t_f;
        t_f = {};
        const LRESULT r = f(m);
        t_f = antes;
        return r;
    }
    if (g_fim && g_p.sim && m && m->hwnd == g_tl.h) largar();
    if (!nossa || g_fim) return f(m);
    struct Nivel { Nivel() { t_nivel++; } ~Nivel() { t_nivel--; } };
    LRESULT r = 0;
    {
        Nivel n;
        if (botaoDoMeio(*m, f) || (m->message == WM_MOUSEWHEEL && roda(*m, f)) || clique(*m, f, r)) return r;
    }
    return f(m);
}
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return despachar(m, DispatchMessageW_Original); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return despachar(m, DispatchMessageA_Original); }

void ler() {
    g_zoom = Wh_GetIntSetting(L"zoom") != 0;
    g_meio = Wh_GetIntSetting(L"meio") != 0;
    g_clique = Wh_GetIntSetting(L"clique") != 0;
    g_ima = Wh_GetIntSetting(L"ima") != 0;
    g_quadro = Wh_GetIntSetting(L"quadro") != 0;
}

}  // namespace

BOOL Wh_ModInit() {
    ler();
    // Todos ou nenhum: sem fingir as teclas, a mensagem trocada faria outra coisa.
#define LIGAR(f) WindhawkUtils::SetFunctionHook(f, f##_Hook, &f##_Original)
    return LIGAR(GetKeyState) && LIGAR(GetAsyncKeyState) && LIGAR(GetCursorPos) && LIGAR(DispatchMessageW) && LIGAR(DispatchMessageA);
}
void Wh_ModSettingsChanged() { ler(); }
void Wh_ModBeforeUninit() {
    g_fim = true;
    // No meio de um puxão o mouse está preso à timeline, e só a thread dela pode soltá-lo: vai na próxima mensagem.
    for (int i = 0; i < 50 && g_p.sim; i++) { PostMessageW(g_tl.h, WM_NULL, 0, 0); Sleep(10); }
}
void Wh_ModUninit() {
    for (int i = 0; i < 100 && g_emVoo; i++) Sleep(10);
    if (g_emVoo) {
        // Um gesto ainda na pilha: a DLL fica até o Premiere fechar.
        HMODULE eu;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&DispatchMessageW_Hook, &eu);
        return;
    }
    Sleep(50);
}
