// Ícones nas faixas: no cabeçalho de cada faixa da timeline, um desenho do que há nela.
//
// O que há em cada faixa vem do script (agente.js), pelo número dela. Onde cada uma está na tela sai da imagem: o ícone de sync
// diz a altura, e o nome (V3, A1), o número (letras.h). Faixa que não se sabe qual é fica sem ícone. Nada muda no projeto: a
// troca de um ícone pelo menu é só daqui.
#include "../../nativo/compat/fala.h"
#include <windhawk_utils.h>
#include <windowsx.h>
#include <stdio.h>
#include <atomic>
#include <string>
#include "letras.h"
#include "desenhos.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

std::atomic<bool> g_fim{false}, g_comVideo{true}, g_comAudio{true}, g_comLegenda{true}, g_comCor{true};
std::atomic<int> g_emVoo{0};
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

// Tudo daqui para baixo vive na thread da tela.
constexpr UINT kAcabou = WM_APP + 1, kOpcoes = WM_APP + 2;
constexpr int kMeio = 10, kCentro = 15;  // meia largura do botão, e quanto antes das faixas fica o meio dele, a 100%
struct Tipos { int versao = 0; char lingua[3] = "en"; std::string v, a; } g_tipos;
struct Fileira { float y = 0; int n = 0; };  // y: o meio, em pontos da janela; n: 3 é V3, -1 é A1, kLegenda, e 0 é "não sei"
constexpr int kLegenda = 1000;
struct Botao { HWND h; int n; char tipo; int topo; DWORD fundo; };  // topo: onde o desenho começa, dentro da janela dele
HWND g_ctl = nullptr, g_painel = nullptr, g_sobre = nullptr;
achar::Linha g_lugar;
achar::Foto g_foto;
std::vector<Fileira> g_fileiras;
std::vector<Botao> g_bs;
bool g_denovo = false, g_noMenu = false;
ULONGLONG g_procurou = 0, g_gesto = 0, g_arrumou = 0;

HINSTANCE eu() {
    HMODULE m = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)&g_fim, &m);
    return m;
}
// Duas cópias da DLL podem conviver um instante, na troca: cada uma com as classes dela.
std::wstring classe(const wchar_t* n) { wchar_t b[64]; swprintf(b, 64, L"%ls-%p", n, (void*)&g_fim); return b; }

// ------------------------------------------------------------------ a conversa com o script

std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
// O último pedido, até o agente pegar. O aviso do Windows pode chegar com ele ocupado, e aí se perde: um nome novo avisa de novo.
struct { std::wstring onde, qual; ULONGLONG t = 0; int vezes = 0; } g_pedido;
std::wstring nomeDe(const std::wstring& qual) {
    static int vez = 0;
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    return qual + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
}
void insistir() {
    if (g_pedido.onde.empty() || GetTickCount64() - g_pedido.t < 700) return;
    const std::wstring novo = dados() + L"\\pedidos\\" + nomeDe(g_pedido.qual);
    if (++g_pedido.vezes > 15 || !MoveFileExW(g_pedido.onde.c_str(), novo.c_str(), 0)) { g_pedido.onde.clear(); return; }  // já foi atendido
    g_pedido.onde = novo; g_pedido.t = GetTickCount64();
}
void pedir(const wchar_t* qual, const std::string& texto = "") {
    const std::wstring d = dados();
    if (d.empty()) return;
    CreateDirectoryW(d.c_str(), nullptr);
    CreateDirectoryW((d + L"\\pedidos").c_str(), nullptr);
    const std::wstring nome = nomeDe(qual), novo = d + L"\\" + nome + L".novo";
    HANDLE f = CreateFileW(novo.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    DWORD n;
    WriteFile(f, texto.data(), (DWORD)texto.size(), &n, nullptr);
    CloseHandle(f);
    // Pronto antes de ter o nome certo: o agente nunca lê pela metade.
    g_pedido = {d + L"\\pedidos\\" + nome, qual, GetTickCount64(), 0};
    MoveFileExW(novo.c_str(), g_pedido.onde.c_str(), MOVEFILE_REPLACE_EXISTING);
}
bool lerTipos(const std::string& t, Tipos& r) {
    Tipos n;
    const size_t a = t.find("\nV"), b = a == std::string::npos ? a : t.find("\nA", a + 1), c = b == std::string::npos ? b : t.find('\n', b + 1);
    if (c == std::string::npos || sscanf(t.c_str(), "%d %2s", &n.versao, n.lingua) != 2) return false;
    n.v = t.substr(a + 2, b - a - 2);
    n.a = t.substr(b + 2, c - b - 2);
    r = std::move(n);
    return true;
}
bool ouvir() {
    static FILETIME visto{};
    const std::wstring c = dados() + L"\\icones-faixas-" + std::to_wstring(GetCurrentProcessId()) + L".txt";
    WIN32_FILE_ATTRIBUTE_DATA a;
    if (!GetFileAttributesExW(c.c_str(), GetFileExInfoStandard, &a) || !CompareFileTime(&a.ftLastWriteTime, &visto)) return false;
    HANDLE f = CreateFileW(c.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    char b[4096];
    DWORD n = 0;
    ReadFile(f, b, sizeof b, &n, nullptr);
    CloseHandle(f);
    visto = a.ftLastWriteTime;
    return lerTipos(std::string(b, n), g_tipos);
}

// ------------------------------------------------------------------ os desenhos

struct Tipo { char c; DWORD cor; const wchar_t *pt, *en, *es; };
constexpr Tipo kTipos[] = {
    {'v', 0x5AA9FF, L"Vídeo", L"Video", L"Vídeo"},
    {'i', 0xC79BF2, L"Imagem", L"Image", L"Imagen"},
    {'t', 0xFF85B3, L"Texto e gráfico", L"Text and graphics", L"Texto y gráficos"},
    {'a', 0xEBCB57, L"Camada de ajuste", L"Adjustment layer", L"Capa de ajuste"},
    {'n', 0x62C97C, L"Nest", L"Nested sequence", L"Secuencia anidada"},
    {'c', 0xF2A65A, L"Legenda", L"Captions", L"Subtítulos"},
    {'z', 0x4CC9DC, L"Voz", L"Voice", L"Voz"},
    {'u', 0xAE93F7, L"Música", L"Music", L"Música"},
    {'e', 0xFF9A55, L"Efeito sonoro", L"Sound effects", L"Efectos de sonido"},
    {'o', 0x9FB4C0, L"Som em geral", L"Other audio", L"Otro audio"}};
constexpr char kDeVideo[] = "vitan", kDeAudio[] = "zueon";
const Tipo* tipoDe(char c) { for (auto& t : kTipos) if (t.c == c) return &t; return nullptr; }
const wchar_t* naLingua(const wchar_t* pt, const wchar_t* en, const wchar_t* es) { return fala::em(en, pt, es); }

DWORD misturar(DWORD a, DWORD b, float k) {
    DWORD r = 0;
    for (int s = 0; s < 24; s += 8) r |= (DWORD)((a >> s & 255) * (1 - k) + (b >> s & 255) * k + .5f) << s;
    return r;
}
int luz(DWORD c) { return ((c & 255) + (c >> 8 & 255) + (c >> 16 & 255)) / 3; }
char minuscula(char c) { return c >= 'A' && c <= 'Z' ? (char)(c + 32) : c; }
std::vector<DWORD> desenhar(const Botao& b, int w, int h, float e, bool sobre) {
    const bool claro = luz(b.fundo) > 128;
    const Tipo* t = tipoDe(minuscula(b.tipo));
    DWORD cor = claro ? 0x505050 : 0x9A9A9A;
    if (g_comCor && t) cor = claro ? misturar(t->cor, 0, .45f) : t->cor;
    const DWORD chao = misturar(b.fundo, claro ? 0 : 0xFFFFFF, sobre ? .14f : 0);
    const float lado = 2 * kMeio * e, raio = 3 * e;
    std::vector<DWORD> px((size_t)w * h);
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
        const float u = x + .5f, v = y + .5f - b.topo;
        const float dentro = std::clamp(.5f - desenhos::caixa({u, v}, 0, 0, lado, lado, raio), 0.f, 1.f);
        px[(size_t)y * w + x] = misturar(misturar(b.fundo, chao, dentro), cor, desenhos::tinta(minuscula(b.tipo), u - (kMeio - 8) * e, v - (kMeio - 8) * e, e));
    }
    return px;
}
void pintar(HWND j, HDC d) {
    RECT r;
    GetClientRect(j, &r);
    for (auto& b : g_bs) if (b.h == j) {
        const auto px = desenhar(b, r.right, r.bottom, g_lugar.e, g_sobre == j);
        BITMAPINFO bi{};
        bi.bmiHeader = {sizeof(BITMAPINFOHEADER), r.right, -r.bottom, 1, 32, BI_RGB};
        SetDIBitsToDevice(d, 0, 0, r.right, r.bottom, 0, 0, 0, r.bottom, px.data(), &bi, DIB_RGB_COLORS);
    }
}

// ------------------------------------------------------------------ que faixa é cada uma

int sync(float e) { return (int)(achar::kMedidas[achar::g_medida].sync * e); }
int centro(float e) { return (int)((achar::kMedidas[achar::g_medida].faixas - kCentro) * e); }
// O pedaço do cabeçalho que se fotografa: do nome da faixa até antes do nosso botão, que assim nunca sai na foto.
RECT cabecalho(const achar::Linha& l) { return {std::max(0L, (LONG)(sync(l.e) - (achar::g_medida ? 27 : 20) * l.e)), 0, (LONG)(centro(l.e) - (kMeio + 1) * l.e), l.fundo}; }

// O "C1" das faixas de legenda: letras.h só conhece o V e o A. Sem ler o C, uma delas passaria pela faixa de vídeo escondida atrás.
constexpr const char* kLetraC[letras::kAlto] = {"016999", "068200", "293000", "491000", "491000", "293000", "069200", "016999"};
// No visual antigo o nome fica mais à esquerda e é mais fino. Tirado do 24.0; o 2020 não tem faixa de legenda.
constexpr const char* kLetraCAntiga[letras::kAlto] = {"04999", "49500", "78000", "87000", "88000", "49500", "05999", "00000"};
bool ehLegenda(const achar::Foto& f, int s, int y, double e) {
    const bool antigo = achar::g_medida == 1;
    const letras::Corte c = letras::cortar(f, s + (int)std::lround((antigo ? -26 : -19) * e), y - (int)std::lround(7 * e), s + (int)std::lround((antigo ? -2 : 3) * e), y + (int)std::lround(8 * e));
    int a = -1, cima = -1;
    for (int j = 0; j < c.h; j++) for (int x = 0; x < c.w; x++) if (c.em(x, j) > 55) { if (a < 0 || x < a) a = x; if (cima < 0) cima = j; }
    if (a < 0) return false;
    float v = 0, o = 0;
    for (double k : {-1., -.5, 0., .5, 1.}) { v = std::max(v, letras::parecido(c, a + k * e, cima, e, antigo ? kLetraCAntiga : kLetraC)); o = std::max({o, letras::parecido(c, a + k * e, cima, e, antigo ? letras::kLetraVAntiga : letras::kLetraV), letras::parecido(c, a + k * e, cima, e, antigo ? letras::kLetraAAntiga : letras::kLetraA)}); }
    return v > .8f && v - o > .15f;
}
// As faixas à vista, de cima para baixo. nv: quantas de vídeo a sequência tem; as que passam disso, em cima, são de legenda.
std::vector<Fileira> fileiras(const achar::Foto& f, const achar::Linha& l, int nv) {
    const int s = sync(l.e) - cabecalho(l).left, larg = (int)(32 * l.e) + 1;
    std::vector<Fileira> r;
    if (f.w < s + larg) return r;
    achar::Foto c;
    c.w = larg; c.h = f.h;
    for (int y = 0; y < f.h; y++) c.px.insert(c.px.end(), f.px.begin() + (size_t)y * f.w + s, f.px.begin() + (size_t)y * f.w + s + larg);
    std::vector<std::pair<int, float>> ys;
    for (int y = (int)(l.regua / l.e) + 2; y < c.h / l.e - 4; y++) {
        // Linha lisa é o vão entre uma faixa e outra, a maior parte da coluna.
        const int linha = std::min(c.h - 1, (int)((y + .5f) * l.e));
        bool lisa = true;
        for (int x = (int)(9 * l.e); x < (int)(23 * l.e) && lisa; x++) lisa = achar::dif(c.em(x, linha), c.em((int)(8 * l.e), linha)) < 16;
        if (lisa) continue;
        const float n = std::max(achar::parecido(c, l.e, y, 0), achar::parecido(c, l.e, y, 1));
        if (n < .7f) continue;
        if (!ys.empty() && y - ys.back().first < 10) { if (n > ys.back().second) ys.back() = {y, n}; }
        else ys.push_back({y, n});
    }
    for (auto [y, nota] : ys) r.push_back({(y + .5f) * l.e, letras::faixa(f, s, (int)(y * l.e), l.e)});
    // De cima para baixo os nomes andam de um em um: V3 V2 V1 A1 A2. Um fora da ordem é leitura errada, e aí nenhum vale.
    int antes = -1;
    for (int i = 0; i < (int)r.size(); i++) if (r[i].n) {
        if (antes >= 0) {
            const int a = r[antes].n, b = r[i].n;
            if ((a < 0 && b > 0) || ((a > 0) == (b > 0) && a - b != i - antes)) return {};
        }
        antes = i;
    }
    for (size_t i = 0; i < r.size(); i++) if (!r[i].n && ehLegenda(f, s, (int)(ys[i].first * l.e), l.e)) r[i].n = kLegenda;
    // As que não deu para ler (cortadas pela borda) saem da vizinha de cima e da de baixo. O microfone, que só o
    // áudio tem, diz de que lado da divisa cada uma está; se as contas não batem com ele, não se sabe.
    const std::vector<Fileira> lidas = r;
    const int mic = (int)((achar::g_medida ? 191 : 168) * l.e) - cabecalho(l).left, perto = (int)(5 * l.e);
    for (int i = 0; i < (int)r.size(); i++) if (!r[i].n) {
        bool som = false;
        for (int y = std::max(0, (int)r[i].y - perto); y <= std::min(f.h - 1, (int)r[i].y + perto); y++) for (int x = mic - perto; x <= std::min(f.w - 1, mic + perto); x++) som |= achar::dif(f.em(x, y), f.em(f.w - 2, (int)r[i].y)) > 30;
        int achou = 0;
        bool briga = false;
        auto serve = [&](int k) {
            const int m = lidas[k].n + k - i;
            if ((lidas[k].n > 0) != (m > 0) || !m || (m < 0) != som) return;
            briga |= achou && achou != m;
            achou = m;
        };
        for (int k = i - 1; k >= 0; k--) if (lidas[k].n && lidas[k].n != kLegenda) { serve(k); break; }
        for (int k = i + 1; k < (int)lidas.size(); k++) if (lidas[k].n && lidas[k].n != kLegenda) { serve(k); break; }
        if (!briga) r[i].n = achou;
    }
    for (auto& x : r) if (x.n > nv) x.n = nv > 0 ? kLegenda : 0;
    return r;
}
char tipoDaFaixa(int n) {
    if (n == kLegenda) return g_comLegenda ? 'c' : '.';
    if (n > 0) return g_comVideo && n <= (int)g_tipos.v.size() ? g_tipos.v[n - 1] : '.';
    return n < 0 && g_comAudio && -n <= (int)g_tipos.a.size() ? g_tipos.a[-n - 1] : '.';
}

// ------------------------------------------------------------------ os botões na timeline

void largar() {
    auto bs = std::move(g_bs);
    g_bs.clear();
    g_sobre = nullptr;
    for (auto& b : bs) DestroyWindow(b.h);
}
// De onde até onde o botão cabe, com o meio na linha meio. O fundo da faixa muda nas linhas que a separam das vizinhas, e o botão não
// passa delas. O nome de uma faixa de legenda vem até junto do botão: por isso o fundo é a cor que mais aparece, e só separa a linha
// pintada quase de ponta a ponta (o S do Ouvir só esta faixa tapa um pedaço dela). Com uma coluna só, no 26.5 a última letra do nome
// tirava o ícone.
struct Vaga { int topo, fim; DWORD fundo; };
Vaga vaga(const achar::Foto& f, int meio, int lado, int regua) {
    const int x1 = f.w - 1, x0 = std::max(0, x1 - lado), perto = lado / 3;
    std::vector<std::pair<DWORD, int>> cores;
    for (int y = std::max(0, meio - perto); y <= std::min(f.h - 1, meio + perto); y++) for (int x = x0; x < x1; x++) {
        const DWORD c = f.em(x, y) & 0xFFFFFF;
        auto it = std::find_if(cores.begin(), cores.end(), [&](auto& k) { return k.first == c; });
        if (it == cores.end()) cores.push_back({c, 1}); else it->second++;
    }
    const DWORD fundo = cores.empty() ? 0 : std::max_element(cores.begin(), cores.end(), [](auto& a, auto& b) { return a.second < b.second; })->first;
    auto separa = [&](int y) { int n = 0; for (int x = 0; x < x1; x++) n += achar::dif(f.em(x, y), fundo) > 4; return n * 3 > x1 * 2; };
    Vaga v{meio - lado / 2, meio - lado / 2 + lado, fundo};
    for (int y = meio; y >= v.topo; y--) if (y < regua + 2 || separa(y)) { v.topo = y + 1; break; }
    for (int y = meio; y < v.fim; y++) if (y >= f.h || separa(y)) { v.fim = y; break; }
    return v;
}
void esconder() { largar(); g_painel = nullptr; g_foto = {}; g_fileiras.clear(); }
// Põe cada ícone no lugar. Roda no fim de cada pintura do Premiere: com a imagem igual à de antes, sai logo.
void arrumar() {
    g_arrumou = GetTickCount64();
    RECT c;
    if (!g_painel || g_noMenu || !IsWindowVisible(g_painel) || !GetClientRect(g_painel, &c)) return;
    if (c.right != g_lugar.tam.cx || c.bottom != g_lugar.tam.cy) { g_procurou = 0; if (c.bottom < g_lugar.fundo) return; }
    achar::Foto f;
    if (!achar::fotografar(g_painel, cabecalho(g_lugar), f)) return;
    // Só da régua para baixo: em cima dela está o relógio da timeline, que tocando muda a cada quadro.
    const size_t de = (size_t)f.w * std::clamp(g_lugar.regua + 1, 0, f.h);
    const bool igual = f.w == g_foto.w && f.px.size() == g_foto.px.size() && std::equal(f.px.begin() + de, f.px.end(), g_foto.px.begin() + de);
    if (igual && !g_denovo) {
        // Sem esta marca, a pintura da janela passa por cima dos botões dela.
        if (!(GetWindowLongW(g_painel, GWL_STYLE) & WS_CLIPCHILDREN)) for (auto& b : g_bs) InvalidateRect(b.h, nullptr, FALSE);
        return;
    }
    g_foto = std::move(f);
    g_fileiras = fileiras(g_foto, g_lugar, (int)g_tipos.v.size());
    g_denovo = false;
    const float e = g_lugar.e;
    const int x = centro(e) - (int)(kMeio * e), lado = (int)(2 * kMeio * e + .5f);
    size_t k = 0;
    // A pessoa pode estreitar o cabeçalho: sem lugar, o ícone ficaria em cima dos clipes.
    const bool cabe = g_lugar.esq >= x + lado;
    for (auto& r : g_fileiras) {
        if (!cabe) break;
        const char t = tipoDaFaixa(r.n);
        const int meio = (int)(r.y + e);  // os desenhos do Premiere ficam um ponto abaixo do meio do de sync
        if (!tipoDe(minuscula(t)) || meio >= g_foto.h) continue;
        const auto [topo, fim, fundo] = vaga(g_foto, meio, lado, g_lugar.regua);
        if (fim - topo < lado * .55f) continue;  // cortada pela borda: um pedaço de ícone não diz nada
        if (k == g_bs.size()) {
            HWND h = CreateWindowExW(WS_EX_NOACTIVATE, classe(L"ThIcone").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 1, 1, g_painel, nullptr, eu(), nullptr);
            if (!h) break;
            g_bs.push_back({h, 0, '.', 0, 0});
        }
        Botao& b = g_bs[k++];
        b.n = r.n; b.tipo = t; b.fundo = fundo; b.topo = meio - lado / 2 - topo;
        SetWindowPos(b.h, HWND_TOP, x, topo, lado, fim - topo, SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW);
        // Já, no mesmo quadro em que a faixa andou; e o Premiere pode ter pintado por cima.
        RedrawWindow(b.h, nullptr, nullptr, RDW_INVALIDATE | RDW_UPDATENOW);
    }
    while (g_bs.size() > k) { HWND h = g_bs.back().h; g_bs.pop_back(); if (g_sobre == h) g_sobre = nullptr; DestroyWindow(h); }
}
void mudou() { g_denovo = true; arrumar(); }

BOOL CALLBACK olharFilha(HWND h, LPARAM p) {
    if (achar::ehPainel(h) && IsWindowVisible(h) && achar::ehTimeline(h, true)) ((std::vector<HWND>*)p)->push_back(h);
    return TRUE;
}
void procurar() {
    std::vector<HWND> hs;
    // A mesma janela pode ter trocado de aba: precisa continuar sendo uma timeline.
    EnumWindows([](HWND h, LPARAM p) -> BOOL {
        DWORD pid;
        GetWindowThreadProcessId(h, &pid);
        if (pid == GetCurrentProcessId() && IsWindowVisible(h) && !IsIconic(h)) EnumChildWindows(h, olharFilha, p);
        return TRUE;
    }, (LPARAM)&hs);
    // Com duas timelines lado a lado o script só sabe da ativa, e não há como dizer qual é ela: melhor nenhum ícone que o da outra.
    if (hs.size() != 1) { esconder(); return; }
    if (hs[0] != g_painel) { esconder(); g_painel = hs[0]; }
    if (g_lugar.tam.cx != achar::g_tl.tam.cx || g_lugar.tam.cy != achar::g_tl.tam.cy || g_lugar.regua != achar::g_tl.regua || g_lugar.esq != achar::g_tl.esq || g_lugar.e != achar::g_tl.e) g_denovo = true;
    g_lugar = achar::g_tl;
    arrumar();
}

// ------------------------------------------------------------------ o menu

// Os itens, na ordem: 1 é o automático, e do 2 em diante os tipos.
HMENU montarMenu(int n, char agora) {
    HMENU m = CreatePopupMenu();
    if (!m) return m;
    const bool escolhido = agora != minuscula(agora);
    AppendMenuW(m, MF_STRING | (escolhido ? 0 : MF_CHECKED), 1, naLingua(L"Automático", L"Automatic", L"Automático"));
    AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
    int id = 2;
    for (const char* c = n > 0 ? kDeVideo : kDeAudio; *c; c++, id++) {
        const Tipo* t = tipoDe(*c);
        AppendMenuW(m, MF_STRING | (escolhido && minuscula(agora) == *c ? MF_CHECKED : 0), id, naLingua(t->pt, t->en, t->es));
    }
    return m;
}
std::string escolha(int versao, int n, int id) {
    const char* l = n > 0 ? kDeVideo : kDeAudio;
    if (id < 1 || id > 1 + (int)strlen(l)) return "";
    return std::to_string(versao) + (n > 0 ? " V" : " A") + std::to_string(std::abs(n)) + " " + (id == 1 ? '-' : l[id - 2]);
}
void abrirMenu(HWND h) {
    auto it = std::find_if(g_bs.begin(), g_bs.end(), [&](const Botao& b) { return b.h == h; });
    if (it == g_bs.end() || it->n == kLegenda || g_noMenu) return;
    const int n = it->n, versao = g_tipos.versao;
    HMENU m = montarMenu(n, it->tipo);
    if (!m) return;
    RECT r;
    GetWindowRect(h, &r);
    // Com o menu aberto os botões ficam como estão: o dono do menu não pode sumir embaixo dele.
    g_noMenu = true;
    const int id = TrackPopupMenu(m, TPM_RETURNCMD | TPM_NONOTIFY, r.left, r.bottom, 0, h, nullptr);
    g_noMenu = false;
    DestroyMenu(m);
    if (g_fim) return;
    if (const std::string s = escolha(versao, n, id); !s.empty()) pedir(L"icones-faixas-tipo", s);
    mudou();
}
LRESULT CALLBACK procIcone(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT p; HDC d = BeginPaint(h, &p); pintar(h, d); EndPaint(h, &p); return 0; }
    case WM_ERASEBKGND: return 1;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_SETCURSOR: SetCursor(LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW)); return TRUE;
    case WM_MOUSEMOVE:
        if (g_sobre != h) { g_sobre = h; InvalidateRect(h, nullptr, FALSE); TRACKMOUSEEVENT e{sizeof e, TME_LEAVE, h, 0}; TrackMouseEvent(&e); }
        return 0;
    case WM_MOUSELEAVE: if (g_sobre == h) g_sobre = nullptr; InvalidateRect(h, nullptr, FALSE); return 0;
    case WM_LBUTTONDOWN: case WM_LBUTTONDBLCLK: return 0;
    case WM_LBUTTONUP: { EmVoo v; abrirMenu(h); return 0; }
    }
    return DefWindowProcW(h, m, w, l);  // a roda e o botão direito sobem para a timeline
}

// ------------------------------------------------------------------ entrar e sair

void passo() {
    if (g_noMenu) return;
    const ULONGLONG t = GetTickCount64();
    const bool apertado = GetAsyncKeyState(VK_LBUTTON) < 0 || GetAsyncKeyState(VK_MBUTTON) < 0;
    if (apertado) g_gesto = t;
    insistir();
    if (ouvir()) mudou();
    // Procurar olha todos os painéis: só de vez em quando, e nunca no meio de um arrasto.
    if (!apertado && t - g_procurou > (!g_procurou ? 0u : t - g_gesto < 3000 ? 1000u : 4000u)) { g_procurou = t; procurar(); }
    else if (t - g_arrumou > 500) arrumar();
}
LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_TIMER) { if (!g_fim) passo(); return 0; }
    if (m == kOpcoes) { if (!g_fim) { for (auto& b : g_bs) InvalidateRect(b.h, nullptr, FALSE); mudou(); } return 0; }
    if (m == kAcabou) {
        // O menu tem um laço próprio, que ainda volta para o código daqui.
        if (g_noMenu) EndMenu();
        esconder();
        g_ctl = nullptr;
        DestroyWindow(h);
        UnregisterClassW(classe(L"ThIcone").c_str(), eu());
        UnregisterClassW(classe(L"ThIconeCtl").c_str(), eu());
        return 1;
    }
    return DefWindowProcW(h, m, w, l);
}
void comecar() {
    WNDCLASSW k{};
    k.hInstance = eu();
    const std::wstring a = classe(L"ThIconeCtl"), b = classe(L"ThIcone");
    k.lpfnWndProc = procCtl; k.lpszClassName = a.c_str(); RegisterClassW(&k);
    k.lpfnWndProc = procIcone; k.lpszClassName = b.c_str(); RegisterClassW(&k);
    g_ctl = CreateWindowExW(0, a.c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, k.hInstance, nullptr);
    if (!g_ctl) return;
    SetTimer(g_ctl, 1, 100, nullptr);
    pedir(L"icones-faixas-tudo");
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
    if (i == WM_LBUTTONUP || i == WM_KEYUP || i == WM_COMMAND) { g_gesto = GetTickCount64(); if (i == WM_LBUTTONUP) g_procurou = 0; }  // pode ter trocado de aba
    return r;
}
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
decltype(&EndPaint) EndPaint_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageW_Original); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageA_Original); }
// O fim da pintura é o instante exato em que as faixas mudaram de lugar: os ícones vão junto, sem atraso.
BOOL WINAPI EndPaint_Hook(HWND h, const PAINTSTRUCT* p) {
    EmVoo v;
    const BOOL r = EndPaint_Original(h, p);
    if (!g_fim && g_linha == GetCurrentThreadId() && h == g_painel && g_painel) {
        static bool dentro = false;
        // Desenho só nos clipes, ou só no relógio: as faixas continuam onde estavam. Na dúvida, passo() ainda olha.
        const bool longe = p && !IsRectEmpty(&p->rcPaint) && (p->rcPaint.left >= cabecalho(g_lugar).right || p->rcPaint.bottom <= g_lugar.regua);
        if (!dentro && !longe) { dentro = true; arrumar(); dentro = false; }
    }
    return r;
}
void lerOpcoes() {
    g_comVideo = Wh_GetIntSetting(L"video") != 0;
    g_comAudio = Wh_GetIntSetting(L"audio") != 0;
    g_comLegenda = Wh_GetIntSetting(L"legenda") != 0;
    g_comCor = Wh_GetIntSetting(L"cor") != 0;
}

}  // namespace

BOOL Wh_ModInit() {
    lerOpcoes();
    if (!WindhawkUtils::SetFunctionHook(DispatchMessageW, DispatchMessageW_Hook, &DispatchMessageW_Original) ||
        !WindhawkUtils::SetFunctionHook(DispatchMessageA, DispatchMessageA_Hook, &DispatchMessageA_Original)) return FALSE;
    WindhawkUtils::SetFunctionHook(EndPaint, EndPaint_Hook, &EndPaint_Original);  // sem ele os ícones só atrasam um pouco
    return TRUE;
}
void Wh_ModSettingsChanged() {
    lerOpcoes();
    if (HWND h = g_ctl) PostMessageW(h, kOpcoes, 0, 0);
}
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
