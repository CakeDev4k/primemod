// Minimapa: a sequência inteira numa faixa fina, no vão que o Premiere deixa vazio acima da régua.
//
// Os clipes e a agulha vêm do script (agente.js). O trecho que está na tela sai da imagem: o tempo, dos números da régua
// (tempo.h); as faixas, dos nomes delas (letras.h). O clique não mexe no Premiere daqui: vira um pedido, o script move a agulha
// e a timeline vai atrás dela sozinha. Arrastar a área à vista rola a timeline, com a mesma mensagem da roda do mouse.
#include <windhawk_utils.h>
#include <windowsx.h>
#include <stdio.h>
#include <stdlib.h>
#include <atomic>
#include <string>
#include "tempo.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

std::atomic<bool> g_fim{false}, g_comVista{true};
std::atomic<int> g_emVoo{0};
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

// Tudo daqui para baixo vive na thread da tela.
constexpr UINT kAcabou = WM_APP + 1;
constexpr int kPasso = 100;   // ms entre uma olhada e outra
constexpr int kQuadro = 15;   // ms entre dois desenhos, só enquanto algo anda
struct Clipe { int faixa; double ini, fim; int cor; };
struct Mapa {
    int versao = 0, fps = 0, video = 0, som = 0;  // video, som: quantas faixas têm clipe
    double fim = 0, agulha = 0, zero = 0;
    bool pula = false;
    std::vector<Clipe> clipes;
    std::vector<double> bordas;
} g_mapa;
HWND g_ctl = nullptr, g_faixa = nullptr, g_painel = nullptr;
tempo::Tempo g_vista;
// O último trecho que se soube ao certo e a régua daquela hora. Com a agulha e os clipes fora da tela, é a régua que diz
// quanto a timeline andou desde então.
tempo::Tempo g_certo;
achar::Foto g_tira, g_tiraVista, g_coluna;
letras::Faixas g_faixas;
achar::Linha g_lugar;
COLORREF g_fundo = RGB(24, 24, 24);
ULONGLONG g_procurou = 0, g_mexeu = 0, g_editou = 0, g_gesto = 0, g_espiou = 0;  // g_gesto: a última vez que a pessoa mexeu na timeline; g_mexeu: a timeline pode ter rolado; g_editou: um clipe pode ter mudado
bool g_puxando = false;
double g_querIr = -1;
// A área à vista, pega com o mouse: onde a mão apertou, e a que distância do começo dela, em quadros. Até a mão andar, ainda
// pode ser só um clique. g_area é onde a mão quer que ela comece.
struct { bool sim = false, andou = false; int x = 0; double pegou = 0; } g_mao;
double g_area = -1;
double g_giro = 0;      // quantos pontos a timeline anda a cada giro da roda; se aprende na primeira vez
double g_parada = 0;    // onde a vista começava da última vez que a tela assentou
int g_giros = 0;        // quantos giros se mandou desde então: o Premiere só redesenha depois, e a conta não pode esperar
bool g_rolando = false;
int g_acerta = 0;       // já soltou: quantas vezes ainda se confere se a timeline chegou aonde a mão deixou
// A agulha, como o script a viu pela última vez: em que quadro, a que horas, e a quantas vezes a velocidade normal ela anda
// (0 parada). Entre uma leitura e outra, a conta diz onde ela está.
struct { double q = 0, hora = 0; int ritmo = 0; } g_lida;
// O que está desenhado, em quadros: vai deslizando até onde as coisas estão de verdade. -1: nada ainda.
double g_agulhaVista = -1, g_areaDe = -1, g_areaLargo = 0, g_quando = 0;
double g_soltou = -1;  // para onde a mão levou a agulha: leitura mais velha que isso não vale
bool g_andando = false;
int g_desenho = 0;     // muda quando os clipes mudam

// As cores de fábrica das etiquetas do Premiere.
constexpr COLORREF kCores[16] = {RGB(166, 144, 224), RGB(114, 154, 204), RGB(41, 214, 152), RGB(227, 132, 227), RGB(47, 191, 222), RGB(81, 184, 88), RGB(247, 111, 164), RGB(237, 166, 59),
                                 RGB(151, 0, 151), RGB(60, 60, 255), RGB(0, 128, 128), RGB(231, 50, 231), RGB(206, 193, 149), RGB(29, 112, 33), RGB(139, 69, 19), RGB(226, 226, 100)};

HINSTANCE eu() {
    HMODULE m = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)&g_fim, &m);
    return m;
}
// Duas cópias da DLL podem conviver um instante, na troca: cada uma com as classes dela.
std::wstring classe(const wchar_t* n) { wchar_t b[64]; swprintf(b, 64, L"%ls-%p", n, (void*)&g_fim); return b; }

std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
std::wstring pedir(const wchar_t* qual, const std::string& texto = "") {
    static int vez = 0;
    std::wstring d = dados();
    if (d.empty()) return L"";
    CreateDirectoryW(d.c_str(), nullptr);
    d += L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    d += std::wstring(L"\\") + qual + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return L"";
    DWORD n;
    WriteFile(f, texto.data(), (DWORD)texto.size(), &n, nullptr);
    CloseHandle(f);
    return d;
}
// O texto do arquivo, só se ele mudou desde a última vez.
bool lerNovo(const wchar_t* nome, FILETIME& visto, std::string& r) {
    const std::wstring c = dados() + L"\\" + nome + std::to_wstring(GetCurrentProcessId()) + L".txt";
    WIN32_FILE_ATTRIBUTE_DATA a;
    if (!GetFileAttributesExW(c.c_str(), GetFileExInfoStandard, &a) || !CompareFileTime(&a.ftLastWriteTime, &visto)) return false;
    HANDLE f = CreateFileW(c.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    const DWORD t = GetFileSize(f, nullptr);
    DWORD n = 0;
    r.assign(t < 32u << 20 ? t : 0, 0);
    ReadFile(f, r.data(), (DWORD)r.size(), &n, nullptr);
    CloseHandle(f);
    r.resize(n);
    visto = a.ftLastWriteTime;
    return true;
}
bool lerMapa(const std::string& t, Mapa& m) {
    const char* p = t.c_str();
    char* q;
    Mapa n;
    n.versao = strtol(p, &q, 10); if (q == p) return false; p = q;
    n.fps = strtol(p, &q, 10); p = q;
    n.fim = strtod(p, &q); p = q;
    n.zero = strtod(p, &q); p = q;
    n.pula = strtol(p, &q, 10); p = q;
    for (;;) {
        Clipe c;
        c.faixa = strtol(p, &q, 10); if (q == p) break; p = q;
        c.ini = strtod(p, &q); if (q == p) break; p = q;
        c.fim = strtod(p, &q); if (q == p) break; p = q;
        c.cor = strtol(p, &q, 10); if (q == p) break; p = q;
        if (c.fim <= c.ini || c.faixa > 999 || c.faixa < -999) continue;
        n.clipes.push_back(c);
        n.bordas.push_back(c.ini); n.bordas.push_back(c.fim);
        if (c.faixa >= 0) n.video = std::max(n.video, c.faixa + 1); else n.som = std::max(n.som, -c.faixa);
        n.fim = std::max(n.fim, c.fim);
    }
    std::sort(n.bordas.begin(), n.bordas.end());
    n.agulha = m.agulha;
    m = std::move(n);
    return true;
}

double hora() {  // ms, no mesmo relógio do Date.now() do script
    FILETIME f;
    GetSystemTimePreciseAsFileTime(&f);
    return ((unsigned long long)f.dwHighDateTime << 32 | f.dwLowDateTime) / 1e4 - 11644473600000.;
}
COLORREF mistura(COLORREF a, COLORREF b, double k) {
    auto c = [&](int s) { return (int)((a >> s & 255) * (1 - k) + (b >> s & 255) * k + .5); };
    return RGB(c(0), c(8), c(16));
}
double pontoDe(double quadro, int l) { return g_mapa.fim > 0 ? quadro / g_mapa.fim * l : 0; }
tempo::Cena cena() { return {g_mapa.bordas, g_mapa.agulha, g_mapa.fim, g_mapa.fps, g_mapa.zero, g_certo, g_mapa.pula}; }
// O pedaço do mapa que está na tela, em pontos. Depois do fim da sequência ele encosta na beirada, sem sumir.
bool areaDe(int l, int& x0, int& x1, bool desenhada = false) {
    // No meio de um arrasto uma foto pode pegar a régua pela metade: o zoom é o mesmo, e o lugar é o da mão.
    const tempo::Tempo& v = g_area >= 0 ? g_certo : g_vista;
    if (!v.ok || !g_comVista || g_mapa.fim <= 0 || l < 8) return false;
    const bool desliza = desenhada && g_area < 0 && g_areaDe >= 0;
    const double largo = desliza ? g_areaLargo : v.em(g_lugar.dir) - v.em(g_lugar.esq), de = desliza ? g_areaDe : g_area >= 0 ? g_area : v.em(g_lugar.esq);
    x0 = std::clamp((int)pontoDe(de, l), 0, l - 4);
    x1 = std::clamp((int)std::ceil(pontoDe(de + largo, l)), x0 + 4, l);
    return true;
}
struct Pedaco { int y0, y1; };
// As faixas que estão na tela. O mapa só tem as que têm clipe: as outras, acima ou abaixo, viram um fio na beirada.
std::vector<Pedaco> alturas(int a) {
    const letras::Faixas& f = g_faixas;
    if (!f.ok) return {{0, a}};
    const int faixas = std::max(1, g_mapa.video + g_mapa.som);
    const double alto = (a - 2) / (double)faixas;
    auto linha = [&](int n) { return n <= 0 ? 0 : n >= faixas ? a : 1 + (int)(n * alto); };
    const int fio = std::max(2, a / 8);
    std::vector<Pedaco> r;
    if (f.vAte && g_mapa.video) {
        if (f.vDe > g_mapa.video) r.push_back({0, fio});
        else r.push_back({linha(g_mapa.video - f.vAte), linha(g_mapa.video - f.vDe + 1)});
    }
    if (f.aAte && g_mapa.som) {
        if (f.aDe > g_mapa.som) r.push_back({a - fio, a});
        else r.push_back({linha(g_mapa.video + f.aDe - 1), linha(g_mapa.video + f.aAte)});
    }
    if (r.size() == 2 && r[1].y0 <= r[0].y1) return {{r[0].y0, r[1].y1}};
    for (Pedaco& p : r) p.y1 = std::max(p.y1, std::min(a, p.y0 + 3));
    return r;
}
// Os clipes são desenhados uma vez e ficam guardados. A cada quadro só se copia isso e se põe por cima a área e a agulha.
struct Tela {
    int l = 0, a = 0;
    HBITMAP b = nullptr;
    DWORD* px = nullptr;
    bool caber(int nl, int na) {
        if (b && nl == l && na == a) return true;
        largar();
        BITMAPINFO bi{};
        bi.bmiHeader = {sizeof(BITMAPINFOHEADER), nl, -na, 1, 32, BI_RGB};
        b = CreateDIBSection(nullptr, &bi, DIB_RGB_COLORS, (void**)&px, nullptr, 0);
        if (b) { l = nl; a = na; }
        return b;
    }
    void largar() { if (b) DeleteObject(b); b = nullptr; px = nullptr; l = a = 0; }
    void ret(int x0, int y0, int x1, int y1, COLORREF k) {
        const DWORD c = GetRValue(k) << 16 | GetGValue(k) << 8 | GetBValue(k);
        x0 = std::max(0, x0); x1 = std::min(l, x1); y1 = std::min(a, y1);
        for (int y = std::max(0, y0); y < y1; y++) for (int x = x0; x < x1; x++) px[(size_t)y * l + x] = c;
    }
    // Põe a cor por cima, com a força de 0 a 256.
    void cobrir(int x0, int y0, int x1, int y1, COLORREF k, int forca) {
        const int r = GetRValue(k) * forca, g = GetGValue(k) * forca, b2 = GetBValue(k) * forca, f = 256 - forca;
        x0 = std::max(0, x0); x1 = std::min(l, x1); y1 = std::min(a, y1);
        for (int y = std::max(0, y0); y < y1; y++) for (int x = x0; x < x1; x++) {
            DWORD& p = px[(size_t)y * l + x];
            p = (DWORD)(((p >> 16 & 255) * f + r) >> 8) << 16 | (DWORD)(((p >> 8 & 255) * f + g) >> 8) << 8 | (DWORD)(((p & 255) * f + b2) >> 8);
        }
    }
} g_clipes, g_tela;
void desenharClipes(COLORREF tinta) {
    const int l = g_clipes.l, a = g_clipes.a;
    g_clipes.ret(0, 0, l, a, mistura(g_fundo, tinta, .07));
    // V1 junto da A1, no meio, como na timeline. Faixas demais dividem os mesmos pontos.
    const int faixas = std::max(1, g_mapa.video + g_mapa.som);
    const double alto = (a - 2) / (double)faixas;
    COLORREF cores[2][17];
    for (int k = 0; k < 17; k++) for (int som = 0; som < 2; som++) cores[som][k] = mistura(g_fundo, k < 16 ? kCores[k] : RGB(150, 150, 150), som ? .6 : .85);
    for (const Clipe& k : g_mapa.clipes) {
        const int linha = g_mapa.video - 1 - k.faixa;  // A1 é -1
        const int y0 = 1 + (int)(linha * alto), y1 = std::max(y0 + 1, (int)(1 + (linha + 1) * alto) - (alto >= 3 ? 1 : 0));
        const int x0 = (int)pontoDe(k.ini, l), x1 = std::max(x0 + 1, (int)pontoDe(k.fim, l) - (pontoDe(k.fim - k.ini, l) > 4 ? 1 : 0));
        g_clipes.ret(x0, y0, x1, y1, cores[k.faixa < 0][k.cor >= 0 && k.cor < 16 ? k.cor : 16]);
    }
}
double agulhaDe() { return g_querIr >= 0 ? g_querIr : g_agulhaVista >= 0 ? g_agulhaVista : g_mapa.agulha; }
void pintar(HDC o, RECT c) {
    const int l = c.right, a = c.bottom;
    if (l < 8 || a < 4) return;
    const bool claro = (g_fundo & 255) + (g_fundo >> 8 & 255) + (g_fundo >> 16 & 255) > 384;
    const COLORREF tinta = claro ? RGB(0, 0, 0) : RGB(255, 255, 255);
    static int feito = -1;
    static COLORREF fundo = 0;
    const bool mesma = g_clipes.b && g_clipes.l == l && g_clipes.a == a && feito == g_desenho && fundo == g_fundo;
    if (!g_clipes.caber(l, a) || !g_tela.caber(l, a)) return;
    GdiFlush();
    if (!mesma) { desenharClipes(tinta); feito = g_desenho; fundo = g_fundo; }
    memcpy(g_tela.px, g_clipes.px, (size_t)l * a * 4);
    if (int x0, x1; areaDe(l, x0, x1, true)) {
        const COLORREF k = mistura(g_fundo, tinta, .8);
        for (const Pedaco& p : alturas(a)) {
            g_tela.cobrir(x0, p.y0, x1, p.y1, tinta, g_mao.andou ? 92 : 56);
            g_tela.ret(x0, p.y0, x1, p.y0 + 1, k); g_tela.ret(x0, p.y1 - 1, x1, p.y1, k); g_tela.ret(x0, p.y0, x0 + 1, p.y1, k); g_tela.ret(x1 - 1, p.y0, x1, p.y1, k);
        }
    }
    if (g_mapa.fim > 0) {
        // A agulha anda em pedaços de ponto: cada coluna leva a parte dela que cabe ali.
        const double x = std::clamp(pontoDe(agulhaDe(), l), 0., l - 2.);
        auto parte = [](int i, double de, double ate) { return std::max(0., std::min(i + 1., ate) - std::max((double)i, de)); };
        for (int i = (int)x - 1; i <= (int)x + 3; i++) {
            const double dentro = parte(i, x, x + 2), fora = parte(i, x - 1, x + 3);
            if (fora > 0) g_tela.cobrir(i, 0, i + 1, a, g_fundo, (int)(fora * 256));
            if (dentro > 0) g_tela.cobrir(i, 0, i + 1, a, tinta, (int)(dentro * 256));
        }
    }
    HDC d = CreateCompatibleDC(o);
    HGDIOBJ v = SelectObject(d, g_tela.b);
    BitBlt(o, 0, 0, l, a, d, 0, 0, SRCCOPY);
    SelectObject(d, v);
    DeleteDC(d);
}
void repintar() { if (g_faixa) InvalidateRect(g_faixa, nullptr, FALSE); }

// Quantas vezes a velocidade normal a agulha andou entre duas leituras. 0: parada, ou levada pela mão da pessoa, que não anda
// num compasso certo.
int ritmoDe(double q0, double h0, double q1, double h1) {
    const double dt = h1 - h0;
    if (dt < 50 || dt > 900 || g_mapa.fps < 1) return 0;
    const double v = (q1 - q0) / dt * 1000 / g_mapa.fps;
    const int n = (int)std::lround(v);
    return n && std::abs(n) <= 8 && std::abs(v - n) < .2 * std::abs(n) ? n : 0;
}
// Onde a agulha está agora. A conta só vale até a próxima leitura; se ela atrasa, a agulha espera em vez de sair correndo.
double agulhaAgora(double h) {
    if (g_querIr >= 0) return g_querIr;
    return g_lida.ritmo ? std::clamp(g_lida.q + g_lida.ritmo * g_mapa.fps / 1000. * std::clamp(h - g_lida.hora, 0., 700.), 0., std::max(g_mapa.fim, 0.)) : g_mapa.agulha;
}
// Um quadro da animação. Devolve se ainda há o que andar.
bool animar(double h) {
    RECT c{};
    if (g_faixa) GetClientRect(g_faixa, &c);
    if (c.right < 8 || g_mapa.fim <= 0) return false;
    const double umPonto = g_mapa.fim / c.right, k = 1 - std::exp(-std::clamp(h - g_quando, 1., 100.) / 45);
    const double alvo = agulhaAgora(h), eraAg = agulhaDe(), eraDe = g_areaDe, eraLargo = g_areaLargo;
    g_quando = h;
    bool anda = false;
    auto desliza = [&](double& v, double para) { if (std::abs(para - v) < .2 * umPonto) v = para; else { v += (para - v) * k; anda = true; } };
    if (g_agulhaVista < 0 || g_querIr >= 0) g_agulhaVista = alvo; else desliza(g_agulhaVista, alvo);
    if (g_vista.ok && g_area < 0) {
        const double de = std::max(0., g_vista.em(g_lugar.esq)), largo = g_vista.em(g_lugar.dir) - g_vista.em(g_lugar.esq);
        if (g_areaDe < 0) { g_areaDe = de; g_areaLargo = largo; } else { desliza(g_areaDe, de); desliza(g_areaLargo, largo); }
    } else if (g_area >= 0 && g_certo.ok) { g_areaDe = g_area; g_areaLargo = g_certo.em(g_lugar.dir) - g_certo.em(g_lugar.esq); }  // solta de onde a mão deixou
    else g_areaDe = -1;
    // Sequência longa: a agulha leva muitos quadros para andar um pedaço de ponto, e até lá não há o que desenhar.
    static double pintada = -1;
    if (std::abs(g_agulhaVista - pintada) > .12 * umPonto || (eraAg != g_agulhaVista && !g_lida.ritmo) || eraDe != g_areaDe || eraLargo != g_areaLargo) { pintada = g_agulhaVista; repintar(); if (g_faixa) UpdateWindow(g_faixa); }
    return anda || (g_lida.ritmo && h - g_lida.hora < 700);
}
void andar() {
    if (g_andando || !g_ctl) return;
    g_andando = true;
    g_quando = hora();
    SetTimer(g_ctl, 2, kQuadro, nullptr);
}

// O lugar que a mão quer fica num arquivo só, sempre o último; o script vai atrás dele até a mão soltar.
void irPara(bool solta) {
    static unsigned vez = GetTickCount();  // o script não pode confundir com a do mod que saiu
    const std::wstring c = dados() + L"\\minimapa-alvo-" + std::to_wstring(GetCurrentProcessId()) + L".txt";
    HANDLE f = CreateFileW(c.c_str(), GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_DELETE, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    const std::string s = std::to_string(++vez) + " " + std::to_string((long long)g_querIr) + (solta ? " fim\n" : " .\n");
    DWORD n;
    WriteFile(f, s.data(), (DWORD)s.size(), &n, nullptr);
    CloseHandle(f);
}
void puxar(int x, bool comeca, bool solta) {
    RECT c;
    GetClientRect(g_faixa, &c);
    if (c.right < 1 || g_mapa.fim <= 0) return;
    const double q = std::floor(std::clamp(x / (double)c.right, 0., 1.) * g_mapa.fim);
    if (q == g_querIr && !comeca && !solta) return;
    g_querIr = g_agulhaVista = q;
    g_lida.ritmo = 0;
    irPara(solta);
    if (comeca) pedir(L"minimapa-seguir");
    if (solta) { g_mapa.agulha = g_soltou = q; g_querIr = -1; g_espiou = 0; g_mexeu = GetTickCount64(); }
    repintar();
}
// Leva o começo da vista a g_area com a roda, a mensagem que o Premiere já entende: ela pula de giro em giro, e a mão manda
// no resto. Mandada direto à janela, não passa pelos outros mods, que dão outro sentido à roda.
void rolarAte() {
    if (g_area < 0 || !g_certo.ok || GetKeyState(VK_MENU) < 0 || GetKeyState(VK_CONTROL) < 0 || GetKeyState(VK_SHIFT) < 0) return;
    if (g_giro <= 0) g_giro = g_lugar.tam.cx * .043;  // medido no 27.0.1; o primeiro giro mostra o certo
    const double falta = (g_area - g_parada) / g_certo.porPx - g_giros * g_giro;
    int n = std::clamp((int)std::lround(falta / g_giro), -250, 250);
    // Meio giro é o mais perto que a roda chega, menos no começo: ali o Premiere para sozinho no zero, e a pessoa puxou até ele.
    if (!n && g_area < 1 && falta < -3) n = -1;
    if (!n) return;
    POINT p{(g_lugar.esq + g_lugar.dir) / 2, g_lugar.regua + (int)(12 * g_lugar.e)};
    ClientToScreen(g_painel, &p);
    g_giros += n;
    // Ao atender a roda o Premiere solta o mouse, e o arrasto acabaria no primeiro passo: pega de volta.
    g_rolando = true;
    SendMessageW(g_painel, WM_MOUSEWHEEL, MAKEWPARAM(0, (WORD)(short)(-n * WHEEL_DELTA)), MAKELPARAM(p.x, p.y));
    if (g_mao.sim && g_faixa && GetCapture() != g_faixa) SetCapture(g_faixa);
    g_rolando = false;
}
// A tela parou de mudar: dá para ver quanto os giros andaram de verdade, e acertar o que faltou.
void assentou() {
    if (g_area < 0) { g_acerta = 0; return; }
    if (!g_vista.ok) {
        if (g_acerta && !--g_acerta) { g_area = -1; g_mexeu = GetTickCount64(); repintar(); andar(); }
        return;
    }
    const double onde = g_vista.em(g_lugar.esq);
    if (g_giros) {
        const double cada = (onde - g_parada) / g_vista.porPx / g_giros;
        if (cada > g_giro * .5 && cada < g_giro * 2) g_giro = cada;  // menos que isso, bateu no começo ou no fim da timeline
    }
    g_parada = onde;
    g_giros = 0;
    rolarAte();
    if (g_acerta && (!g_giros || !--g_acerta)) { g_acerta = 0; g_areaDe = g_area; g_areaLargo = g_vista.em(g_lugar.dir) - onde; g_area = -1; g_mexeu = GetTickCount64(); andar(); }
}
double quadroEm(int x) {
    RECT c;
    GetClientRect(g_faixa, &c);
    return c.right < 1 ? 0 : x / (double)c.right * g_mapa.fim;
}
// Apertou dentro da área? Com a sequência toda na tela não há para onde rolar, e o arrasto continua levando a agulha.
bool pegarArea(int x) {
    RECT c;
    int x0, x1;
    GetClientRect(g_faixa, &c);
    if (!areaDe(c.right, x0, x1) || x < x0 || x >= x1 || x1 - x0 > c.right * .97) return false;
    g_mao = {true, false, x, quadroEm(x) - (g_area >= 0 ? g_area : g_vista.em(g_lugar.esq))};
    if (g_area < 0) { g_parada = g_vista.em(g_lugar.esq); g_giros = 0; }
    g_acerta = 0;
    return true;
}
void levarArea(int x) {
    if (!g_mao.andou && std::abs(x - g_mao.x) < 3) return;
    g_mao.andou = true;
    g_area = std::clamp(quadroEm(x) - g_mao.pegou, 0., g_mapa.fim);
    rolarAte();
    repintar();
}
void soltarArea() {
    g_acerta = g_area >= 0 ? 6 : 0;
    g_mao = {};
    repintar();
}
LRESULT CALLBACK procFaixa(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_PAINT: {
        PAINTSTRUCT p;
        RECT c;
        HDC d = BeginPaint(h, &p);
        GetClientRect(h, &c);
        pintar(d, c);
        EndPaint(h, &p);
        return 0;
    }
    case WM_ERASEBKGND: return 1;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_SETCURSOR: SetCursor(LoadCursorW(nullptr, (LPCWSTR)IDC_HAND)); return TRUE;
    case WM_LBUTTONDOWN: case WM_LBUTTONDBLCLK:
        SetCapture(h);
        if (!pegarArea(GET_X_LPARAM(l))) { g_puxando = true; puxar(GET_X_LPARAM(l), true, false); }
        return 0;
    case WM_MOUSEMOVE:
        if (g_mao.sim) levarArea(GET_X_LPARAM(l));
        else if (g_puxando) puxar(GET_X_LPARAM(l), false, false);
        return 0;
    case WM_LBUTTONUP:
        if (g_mao.sim) {
            // Apertou e soltou no mesmo lugar: é um clique, e leva a agulha.
            const bool clique = !g_mao.andou;
            soltarArea();
            if (clique) puxar(GET_X_LPARAM(l), true, true);
            ReleaseCapture();
            return 0;
        }
        if (g_puxando) { g_puxando = false; puxar(GET_X_LPARAM(l), false, true); ReleaseCapture(); } return 0;
    case WM_CAPTURECHANGED: if (g_rolando) return 0;
        // Perdeu o mouse no meio: vale o último lugar, senão o script esperaria para sempre.
        if (g_puxando) { g_puxando = false; RECT c; GetClientRect(h, &c); puxar((int)(pontoDe(g_querIr, c.right) + 1), false, true); }
        if (g_mao.sim) soltarArea();
        return 0;
    case WM_RBUTTONDOWN: case WM_RBUTTONUP: return 0;
    }
    return DefWindowProcW(h, m, w, l);  // a roda sobe para a timeline
}

BOOL CALLBACK olharFilha(HWND h, LPARAM p) {
    if (!achar::ehPainel(h) || !IsWindowVisible(h) || !achar::ehTimeline(h, true)) return TRUE;
    *(HWND*)p = h;
    return FALSE;
}
BOOL CALLBACK olharJanela(HWND h, LPARAM p) {
    DWORD pid;
    GetWindowThreadProcessId(h, &pid);
    if (pid != GetCurrentProcessId() || !IsWindowVisible(h) || IsIconic(h)) return TRUE;
    EnumChildWindows(h, olharFilha, p);
    return !*(HWND*)p;
}
void esconder() { if (g_faixa) DestroyWindow(g_faixa); g_faixa = nullptr; g_painel = nullptr; g_vista = g_certo = {}; g_tira = g_tiraVista = g_coluna = {}; g_faixas = {}; g_agulhaVista = g_areaDe = g_querIr = -1; g_puxando = false; g_clipes.largar(); g_tela.largar(); g_mao = {}; g_area = -1; g_giros = g_acerta = 0; }
// O vão entre o alto do painel e os números da régua. Mais abaixo, a procura da régua veria a faixa como riscos.
RECT vao(const achar::Linha& l) {
    const int y = (int)(3 * l.e), b = std::min((int)(23 * l.e), l.regua - (int)(28 * l.e));
    return {l.esq, y, l.dir, b};
}
void procurar() {
    HWND h = nullptr;
    // A mesma janela pode ter trocado de aba: precisa continuar sendo uma timeline.
    if (g_painel && IsWindow(g_painel) && IsWindowVisible(g_painel) && achar::ehTimeline(g_painel, true)) h = g_painel;
    else EnumWindows(olharJanela, (LPARAM)&h);
    if (!h) { esconder(); return; }
    const RECT r = vao(achar::g_tl);
    if (r.bottom - r.top < 8 || r.right - r.left < 100) { esconder(); return; }
    if (h != g_painel) { esconder(); g_painel = h; g_mexeu = GetTickCount64(); }
    if (g_lugar.tam.cx != achar::g_tl.tam.cx || g_lugar.tam.cy != achar::g_tl.tam.cy) g_mexeu = GetTickCount64();
    // O começo das faixas varia uns pontos com a rolagem; a faixa só anda se a diferença é de verdade.
    const int esq = g_faixa && std::abs(g_lugar.esq - achar::g_tl.esq) <= 8 * achar::g_tl.e ? g_lugar.esq : achar::g_tl.esq;
    g_lugar = achar::g_tl;
    g_lugar.esq = esq;
    if (HDC d = GetDC(h)) { const COLORREF c = GetPixel(d, std::max(0, esq - (int)(6 * g_lugar.e)), 1); ReleaseDC(h, d); if (c != CLR_INVALID && c != g_fundo) { g_fundo = c; repintar(); } }
    const int l = r.right - esq, a = r.bottom - r.top;
    if (!g_faixa) {
        g_faixa = CreateWindowExW(WS_EX_NOACTIVATE, classe(L"ThMinimapa").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS | WS_VISIBLE, esq, r.top, l, a, h, nullptr, eu(), nullptr);
        return;
    }
    RECT c;
    GetWindowRect(g_faixa, &c);
    MapWindowPoints(nullptr, h, (POINT*)&c, 2);
    if (c.left != esq || c.top != r.top || c.right - c.left != l || c.bottom - c.top != a) SetWindowPos(g_faixa, HWND_TOP, esq, r.top, l, a, SWP_NOACTIVATE | SWP_NOOWNERZORDER);
}
achar::Foto cortar(const achar::Foto& f, const RECT& r) {
    achar::Foto t;
    t.w = r.right - r.left; t.h = r.bottom - r.top;
    for (int y = r.top; y < r.bottom; y++) t.px.insert(t.px.end(), f.px.begin() + (size_t)y * f.w + r.left, f.px.begin() + (size_t)y * f.w + r.right);
    return t;
}
void souber(const tempo::Tempo& t, const achar::Foto& tira) {
    g_vista = t;
    if (t.ok) { g_certo = t; g_tira = tira; }
}
// A régua e os nomes das faixas são dois pedaços pequenos da tela, e quase sempre bastam. A foto inteira custa caro à tela do
// Premiere: só quando os números não dizem nada.
void olharVista() {
    achar::Foto f, tira, col;
    if (g_comVista && g_mapa.fps > 0 && achar::fotografar(g_painel, tempo::tira(g_lugar), tira)) {
        tempo::Tempo t = tempo::pelosNumeros(tira, tira.h - 1, g_lugar, cena());
        if (!t.ok && achar::fotografar(g_painel, {0, 0, g_lugar.tam.cx, g_lugar.tam.cy}, f)) t = tempo::ajustar(f, g_lugar, cena());
        if (!t.ok) t = tempo::seguir(g_tira, tira, g_lugar, g_certo);
        souber(t, tira);
        g_tiraVista = std::move(tira);
        const RECT c = letras::coluna(g_lugar);
        if (!achar::fotografar(g_painel, c, col)) g_faixas = {};
        else if (col.w != g_coluna.w || col.px != g_coluna.px) { g_faixas = letras::faixas(col, g_lugar, c.left); g_coluna = std::move(col); repintar(); }
    } else g_vista = {};
    andar();
}
// Diz se a régua mudou. A cada passo, também no meio de um arrasto: esperar o fim deixaria a régua ir longe demais para comparar.
bool acompanhar() {
    RECT c;
    achar::Foto f;
    if (!g_painel || !g_comVista || g_mapa.fps < 1 || !IsWindowVisible(g_painel) || !GetClientRect(g_painel, &c) || c.right != g_lugar.tam.cx || c.bottom != g_lugar.tam.cy) return false;
    if (!achar::fotografar(g_painel, tempo::tira(g_lugar), f)) return false;
    // Só os números: embaixo deles a agulha passa o tempo todo quando o vídeo toca.
    const size_t n = (size_t)f.w * std::min(f.h, (int)(14 * g_lugar.e));
    if (g_tiraVista.px.size() == f.px.size() && std::equal(f.px.begin(), f.px.begin() + n, g_tiraVista.px.begin())) return false;
    tempo::Tempo t = tempo::pelosNumeros(f, f.h - 1, g_lugar, cena());
    if (!t.ok) t = tempo::seguir(g_tira, f, g_lugar, g_certo);
    souber(t, f);
    g_tiraVista = std::move(f);
    g_mexeu = GetTickCount64();  // parou: confere também as faixas
    andar();
    return true;
}
void passo() {
    static FILETIME vMapa{}, vAgulha{};
    const ULONGLONG t = GetTickCount64();
    std::string s;
    if (const int fps = g_mapa.fps; lerNovo(L"minimapa-", vMapa, s) && lerMapa(s, g_mapa)) { if (fps != g_mapa.fps) g_certo = {}; g_tiraVista = {}; g_desenho++; g_procurou = 0; g_mexeu = t; repintar(); }
    if (lerNovo(L"minimapa-agulha-", vAgulha, s)) {
        int versao = 0;
        double onde = 0, h = 0;
        if (sscanf(s.c_str(), "%d %lf %lf", &versao, &onde, &h) == 3 && g_querIr < 0) {
            // Logo depois de soltar, o script ainda pode contar o lugar de antes.
            if (g_soltou >= 0 && onde != g_soltou && t - g_mexeu < 500) return;
            g_soltou = -1;
            g_lida = {onde, h, ritmoDe(g_lida.q, g_lida.hora, onde, h)};
            g_mapa.agulha = onde;
            andar();
        }
    }
    // Tocando, a timeline só vira a página quando a agulha sai dela.
    const double ag = agulhaAgora(hora());
    const bool saiu = g_lida.ritmo && g_vista.ok && (ag < g_vista.em(g_lugar.esq) || ag > g_vista.em(g_lugar.dir));
    const bool apertado = GetAsyncKeyState(VK_LBUTTON) < 0 || GetAsyncKeyState(VK_MBUTTON) < 0;
    if (apertado) g_gesto = t;
    // Um passo sem a régua mudar: a timeline já está onde os giros a deixaram.
    // Se ela nem se mexeu, pode ser só o Premiere ocupado: espera mais, senão os giros iriam duas vezes.
    static int parada = 0;
    // Sem gesto nenhum a timeline não rola: uma espiada por segundo basta, para o que um script fizer.
    bool mudou = false;
    if (saiu || g_mao.sim || g_acerta || t - g_gesto < 1000 || t - g_espiou > 1000) { g_espiou = t; mudou = acompanhar(); }
    if (mudou) parada = 0;
    else if (g_mao.andou || g_acerta) { if (++parada >= (g_giros && g_vista.ok && g_vista.em(g_lugar.esq) == g_parada ? 6 : 1)) { parada = 0; assentou(); } }
    else parada = 0;
    if (g_editou && t - g_editou > 200 && !apertado) { g_editou = 0; pedir(L"minimapa-mudou"); }
    if (apertado) return;
    if (t - g_procurou > (t - g_gesto < 3000 ? 1000u : 4000u)) { g_procurou = t; procurar(); }
    if (g_painel && g_mexeu && t - g_mexeu > 250) { g_mexeu = 0; olharVista(); }
}
LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_TIMER) {
        if (g_fim) return 0;
        if (w != 2) passo();
        else if (!animar(hora())) { KillTimer(h, 2); g_andando = false; }
        return 0;
    }
    if (m == kAcabou) {
        esconder();
        g_ctl = nullptr;
        DestroyWindow(h);
        UnregisterClassW(classe(L"ThMinimapa").c_str(), eu());
        UnregisterClassW(classe(L"ThMinimapaCtl").c_str(), eu());
        return 1;
    }
    return DefWindowProcW(h, m, w, l);
}
void comecar() {
    WNDCLASSW k{};
    k.hInstance = eu();
    std::wstring a = classe(L"ThMinimapaCtl"), b = classe(L"ThMinimapa");
    k.lpfnWndProc = procCtl; k.lpszClassName = a.c_str(); RegisterClassW(&k);
    k.lpfnWndProc = procFaixa; k.lpszClassName = b.c_str(); RegisterClassW(&k);
    g_ctl = CreateWindowExW(0, a.c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, k.hInstance, nullptr);
    if (!g_ctl) return;
    SetTimer(g_ctl, 1, kPasso, nullptr);
    pedir(L"minimapa-tudo");
}

// Teclas que só andam pela timeline, tocam ou seguram outra: nenhum clipe muda por elas, e ler tudo de novo prenderia o Premiere à
// toa. Com Ctrl ou Alt a mesma tecla corta ou empurra o clipe.
bool soAnda(WPARAM k) {
    switch (k) {
    case VK_SHIFT: case VK_CONTROL: case VK_MENU: case VK_LWIN: case VK_RWIN: case VK_CAPITAL: case VK_NUMLOCK: case VK_SCROLL: return true;
    case VK_SPACE: case VK_LEFT: case VK_RIGHT: case VK_UP: case VK_DOWN: case VK_HOME: case VK_END: case VK_PRIOR: case VK_NEXT: case VK_ESCAPE: case 'J': case 'K': case 'L':
        return GetKeyState(VK_CONTROL) >= 0 && GetKeyState(VK_MENU) >= 0;
    }
    return k >= VK_BROWSER_BACK && k <= VK_LAUNCH_APP2;  // volume e música do teclado
}
std::atomic<DWORD> g_linha{0};
template <class F>
LRESULT entregar(const MSG* m, F original) {
    if (!m || g_fim) return original(m);
    // A thread das janelas do Premiere: a primeira que atende um painel.
    if (!g_linha && m->hwnd && achar::ehPainel(m->hwnd)) { DWORD zero = 0; if (g_linha.compare_exchange_strong(zero, GetCurrentThreadId())) comecar(); }
    const UINT i = m->message;
    const LRESULT r = original(m);
    if (g_linha != GetCurrentThreadId() || g_fim) return r;
    if (i == WM_MOUSEWHEEL || i == WM_MOUSEHWHEEL || i == WM_LBUTTONUP || i == WM_MBUTTONUP || i == WM_KEYUP || i == WM_COMMAND) {
        g_mexeu = g_gesto = GetTickCount64();
        if (i == WM_LBUTTONUP || i == WM_COMMAND) g_editou = g_mexeu;
        if (i == WM_LBUTTONUP) g_procurou = 0;  // pode ter trocado de aba
    }
    // Ao descer também: quem solta o Ctrl antes do K deixa um K sozinho para a subida.
    if ((i == WM_KEYDOWN || i == WM_SYSKEYDOWN || i == WM_KEYUP) && !soAnda(m->wParam)) g_editou = GetTickCount64();
    return r;
}
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageW_Original); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageA_Original); }

}  // namespace

BOOL Wh_ModInit() {
    g_comVista = Wh_GetIntSetting(L"vista");
    return WindhawkUtils::SetFunctionHook(DispatchMessageW, DispatchMessageW_Hook, &DispatchMessageW_Original) &&
           WindhawkUtils::SetFunctionHook(DispatchMessageA, DispatchMessageA_Hook, &DispatchMessageA_Original);
}
void Wh_ModSettingsChanged() { g_comVista = Wh_GetIntSetting(L"vista"); }
void Wh_ModBeforeUninit() {
    g_fim = true;
    // Quem criou as janelas é que tem de desfazer: a thread da tela.
    DWORD_PTR r = 0;
    if (HWND h = g_ctl) SendMessageTimeoutW(h, kAcabou, 0, 0, SMTO_NORMAL, 5000, &r);
}
void Wh_ModUninit() {
    for (int i = 0; i < 100 && (g_emVoo.load() || g_ctl); i++) Sleep(10);
    if (g_emVoo.load() || g_ctl) {
        // Mensagem ou janela nossa ainda de pé: a DLL fica até o Premiere fechar.
        HMODULE m;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&DispatchMessageW_Hook, &m);
        return;
    }
    Sleep(50);
}
