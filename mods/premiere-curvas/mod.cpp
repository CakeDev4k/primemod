// Gráfico de curvas dentro do Effect Controls, no lugar da área dos keyframes.
//
// Este lado só desenha e recebe o mouse. Quem lê e grava é o script da extensão
// (jsx/host.jsx), por um cano com o nome deste processo: assim a gravação passa
// pelo Premiere, com as alças dele e um Ctrl+Z por mudança.

#include "../../nativo/compat/fala.h"
#include "../../nativo/compat/lugar.h"
#include "escala-do-painel.h"
#include <windows.h>
#include <windowsx.h>
#include <d2d1.h>
#include <dwrite.h>
#include <commctrl.h>

#include <algorithm>
#include <atomic>
#include <cmath>
#include <map>
#include <mutex>
#include <set>
#include <string>
#include <vector>

#define LARGO(x) LARGO2(x)
#define LARGO2(x) L##x

namespace {

constexpr UINT kDesenhou = WM_APP + 1;   // a área dos keyframes foi desenhada
constexpr UINT kChegou = WM_APP + 2;     // texto do script
constexpr UINT kLigou = WM_APP + 3;      // o script entrou ou saiu do cano
constexpr UINT kAcabou = WM_APP + 4;     // o mod foi desligado
constexpr UINT kAjustes = WM_APP + 5;
constexpr UINT kNomear = WM_APP + 7;     // pedir o nome do preset novo
constexpr UINT kSujou = WM_APP + 6;      // algo do painel mudou: reler
constexpr UINT_PTR kRelogioAgulha = 8; // onde está a agulha, sem reler o gráfico
constexpr UINT_PTR kRelogioSolto = 9;  // relê sozinho quando a lista está coberta
constexpr UINT_PTR kRelogioNativo = 10; // próximo passo do preset pedido no menu do Premiere
constexpr UINT_PTR kRelogioFaixa = 11; // a explicação da trava some
constexpr UINT_PTR kRelogioAviso = 12; // o aviso embaixo da janela some
constexpr UINT_PTR kRelogioExporta = 13; // há camada de ajuste pausada: a tela de exportação abriu?
constexpr UINT kListou = WM_APP + 8;   // a lista de efeitos foi desenhada
constexpr UINT_PTR kRelogioLer = 1, kRelogioVivo = 2, kRelogioLaco = 3;
constexpr double kTicks = 254016000000.0;
constexpr int kReta = 0, kParada = 4, kBezier = 5;
constexpr int kBarra = 31, kLinhaPai = 26, kReguaAlta = 26, kPe = 21, kBotaoCurva = 34, kLinhaCurva = 28;  // medidas da tela, de cima para baixo
constexpr int kRegua = 26;               // a régua do Premiere, que o gráfico também cobre
#ifndef TH_CHAVE  // o teste usa outra, para não mexer no que a pessoa salvou
#define TH_CHAVE L"Software\\ThresholdMods\\premiere-curvas"
#endif
constexpr wchar_t kChave[] = TH_CHAVE;
#ifndef TH_OPCOES  // o que o painel do PrimeMod mostra e grava
#define TH_OPCOES L"Software\\ThresholdMods\\Config\\premiere-curvas\\Opcoes"
#endif

// As mesmas palavras do script. vira: a virada que uma curva pronta criou; dobra: a ponta dela, reta só enquanto ela existir; mao: a
// pessoa puxou o caminho, e ninguém mexe nele.
enum { kVira = 2, kDobra, kMao };
constexpr const char* kReto[] = {"", "reto", "vira", "dobra", "mao"};
struct Chave {
    long long tk = 0, origem = 0;    // tempo do Premiere; origem: qual keyframe copiar
    double t = 0, v = 0;             // segundos desde o começo do clipe; número que o gráfico mostra
    int modo = kReta, bruto = -1;    // bruto: o tipo como o Premiere escreveu
    double a[4] = {0, 1.0 / 6, 0, 1.0 / 6};  // entrada (velocidade, influência), saída
    std::string txt;                 // o valor como o script escreveu
    int reto = 0;                    // o caminho de uma Posição ali, pelo número em kReto
    bool sel = false;
};
struct Prop {
    std::string id, nome, grupo;
    int tipo = 0;                    // 0 número, 1 caminho, 2 cor, 3 liga/desliga
    double lo = 0, hi = 1;
    std::vector<Chave> ks;
};
struct Dados {
    std::string clipe, nome, aviso;
    double quadro = 0, agulha = -1, inicio = 0;  // inicio: do clipe na sequência, para o timecode
    bool drop = false;
    std::vector<Prop> ps;
};
struct Curva { double x1, y1, x2, y2; };
struct Salva : Curva { std::wstring nome; };  // sem nome: "Minha 1", das primeiras versões
struct Pronta { const wchar_t *pt, *en, *es; Curva c; const wchar_t* nome() const { return fala::em(en, pt, es); } };
const Pronta kProntas[] = {
    {L"Reta", L"Linear", L"Recta", {1. / 3, 1. / 3, 2. / 3, 2. / 3}},
    {L"Suave", L"Smooth", L"Suave", {.42, 0, .58, 1}},      {L"Bem suave", L"Very smooth", L"Muy suave", {.65, 0, .35, 1}},   {L"Forte", L"Strong", L"Fuerte", {.85, 0, .15, 1}},
    {L"Chega macio", L"Soft arrival", L"Llega suave", {.16, 1, .3, 1}}, {L"Sai macio", L"Soft start", L"Sale suave", {.7, 0, .84, 0}},    {L"Rápida", L"Fast", L"Rápida", {0, .7, .1, 1}},
    {L"Ultrapassa", L"Overshoot", L"Se pasa", {.34, 1.56, .64, 1}}, {L"Pega impulso", L"Anticipate", L"Toma impulso", {.36, 0, .66, -.56}}, {L"Vai e volta", L"Back and forth", L"Va y vuelve", {.68, -.6, .32, 1.6}},
};

std::atomic<HWND> g_ctl{nullptr};
std::atomic<bool> g_fim{false};
thread_local HWND t_pintando = nullptr;

// ------------------------------------------------------------------ utilidades

std::wstring largo(const std::string& s) {
    int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0);
    std::wstring w(n, 0);
    MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), w.data(), n);
    return w;
}
std::string estreito(const std::wstring& w) {
    std::string s(WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), nullptr, 0, nullptr, nullptr), 0);
    WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), s.data(), (int)s.size(), nullptr, nullptr);
    return s;
}
std::vector<std::string> partir(const std::string& s, char c) {
    std::vector<std::string> r;
    size_t i = 0;
    for (;;) {
        size_t j = s.find(c, i);
        r.push_back(s.substr(i, j == std::string::npos ? j : j - i));
        if (j == std::string::npos) return r;
        i = j + 1;
    }
}
double numero(const std::string& s) { double v = strtod(s.c_str(), nullptr); return std::isfinite(v) ? v : 0; }
std::string escrito(double v) { char b[64]; snprintf(b, sizeof b, "%.15g", v); return b; }

std::wstring lerReg(const wchar_t* nome) {
    DWORD n = 0;
    if (RegGetValueW(HKEY_CURRENT_USER, kChave, nome, RRF_RT_REG_SZ, nullptr, nullptr, &n) != ERROR_SUCCESS || n > (1u << 20)) return L"";
    std::wstring b(n / 2 + 1, 0);
    n = (DWORD)(b.size() * 2);
    return RegGetValueW(HKEY_CURRENT_USER, kChave, nome, RRF_RT_REG_SZ, nullptr, b.data(), &n) == ERROR_SUCCESS ? std::wstring(b.c_str()) : L"";
}
void gravarReg(const wchar_t* nome, const std::wstring& v) {
    RegSetKeyValueW(HKEY_CURRENT_USER, kChave, nome, REG_SZ, v.c_str(), (DWORD)((v.size() + 1) * 2));
}

// ------------------------------------------------------------------ cano

std::mutex g_trava;
std::string g_sai;
HANDLE g_temSaida = nullptr, g_parar = nullptr;
std::atomic<bool> g_ligado{false};

void mandar(const std::string& l) {
    if (!g_ligado) return;
    { std::lock_guard<std::mutex> t(g_trava); if (g_sai.size() < (4u << 20)) g_sai += l + "\n"; }
    SetEvent(g_temSaida);
}

DWORD WINAPI cano(void*) {
    wchar_t nome[80];
    swprintf(nome, 80, L"\\\\.\\pipe\\ThresholdMods-curvas-%lu", GetCurrentProcessId());
    HANDLE eLe = CreateEventW(nullptr, TRUE, FALSE, nullptr), eEsc = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    while (!g_fim) {
        HANDLE p = CreateNamedPipeW(nome, PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED, PIPE_TYPE_BYTE | PIPE_REJECT_REMOTE_CLIENTS, 1, 65536, 65536, 0, nullptr);
        if (p == INVALID_HANDLE_VALUE) { if (WaitForSingleObject(g_parar, 2000) == WAIT_OBJECT_0) break; continue; }
        OVERLAPPED ol{};
        ol.hEvent = eLe;
        ResetEvent(eLe);
        bool dentro = ConnectNamedPipe(p, &ol) || GetLastError() == ERROR_PIPE_CONNECTED;
        if (!dentro && GetLastError() == ERROR_IO_PENDING) {
            HANDLE h[] = {eLe, g_parar};
            dentro = WaitForMultipleObjects(2, h, FALSE, INFINITE) == WAIT_OBJECT_0;
            if (!dentro) { CancelIo(p); DWORD n; GetOverlappedResult(p, &ol, &n, TRUE); }
        }
        if (dentro) {
            { std::lock_guard<std::mutex> t(g_trava); g_sai.clear(); }
            g_ligado = true;
            PostMessageW(g_ctl, kLigou, 1, 0);
            std::string chega, indo;
            char b[16384];
            bool lendo = false, escrevendo = false;
            OVERLAPPED le{}, es{};
            le.hEvent = eLe;
            es.hEvent = eEsc;
            for (;;) {
                if (!lendo) {
                    ResetEvent(eLe);
                    if (!ReadFile(p, b, sizeof b, nullptr, &le) && GetLastError() != ERROR_IO_PENDING) break;
                    lendo = true;
                }
                if (!escrevendo) {
                    { std::lock_guard<std::mutex> t(g_trava); indo.swap(g_sai); g_sai.clear(); }
                    if (!indo.empty()) {
                        ResetEvent(eEsc);
                        if (!WriteFile(p, indo.data(), (DWORD)indo.size(), nullptr, &es) && GetLastError() != ERROR_IO_PENDING) break;
                        escrevendo = true;
                    }
                }
                HANDLE h[] = {g_parar, eLe, escrevendo ? eEsc : g_temSaida};
                DWORD q = WaitForMultipleObjects(3, h, FALSE, INFINITE), n = 0;
                if (q == WAIT_OBJECT_0) break;
                if (q == WAIT_OBJECT_0 + 1) {
                    if (!GetOverlappedResult(p, &le, &n, FALSE) || !n) { lendo = false; break; }
                    lendo = false;
                    chega.append(b, n);
                    // Uma resposta inteira termina numa linha só com um ponto.
                    size_t f;
                    while ((f = chega.find("\n.\n")) != std::string::npos) {
                        auto* s = new std::string(chega.substr(0, f));
                        chega.erase(0, f + 3);
                        if (!PostMessageW(g_ctl, kChegou, 0, (LPARAM)s)) delete s;
                    }
                    if (chega.size() > (8u << 20)) break;
                } else if (escrevendo) {
                    if (!GetOverlappedResult(p, &es, &n, FALSE)) { escrevendo = false; break; }
                    escrevendo = false;
                    indo.clear();
                }
            }
            g_ligado = false;
            CancelIo(p);
            DWORD n;
            if (lendo) GetOverlappedResult(p, &le, &n, TRUE);
            if (escrevendo) GetOverlappedResult(p, &es, &n, TRUE);
            PostMessageW(g_ctl, kLigou, 0, 0);
        }
        DisconnectNamedPipe(p);
        CloseHandle(p);
    }
    CloseHandle(eLe);
    CloseHandle(eEsc);
    return 0;
}

// ------------------------------------------------------------------ desenho

ID2D1Factory* g_d2d = nullptr;
IDWriteFactory* g_dw = nullptr;
IDWriteTextFormat *g_txt = nullptr, *g_txtC = nullptr, *g_txtD = nullptr;

template <class T> void solta(T*& p) { if (p) { p->Release(); p = nullptr; } }

D2D1_COLOR_F cor(COLORREF c, float a = 1) { return D2D1::ColorF(GetRValue(c) / 255.f, GetGValue(c) / 255.f, GetBValue(c) / 255.f, a); }
COLORREF clareia(COLORREF c, int d) {
    auto f = [d](int v) { return std::clamp(v + d, 0, 255); };
    return RGB(f(GetRValue(c)), f(GetGValue(c)), f(GetBValue(c)));
}

// Quanto o painel do Premiere está aumentado: a escala do Windows vezes o Tamanho da interface. O lugar dele, as linhas e as medidas daqui são
// as de 100% (escala-do-painel.h); na tela, vezes isto.
float g_e = 1;
int naTela(int v) { return (int)std::lround(v * g_e); }
// O desenho e as letras de dentro crescem junto: num monitor a 150%, a letra de 12 pontos ficava do tamanho de uma de 8. Abaixo de 100% não
// encolhem, que não daria para ler. As contas e o mouse de dentro são todos na medida de 100%, e só a entrada e a saída convertem.
float lupa() { return std::max(1.f, g_e); }
POINT praDentro(POINT p) { return {(LONG)std::floor(p.x / lupa()), (LONG)std::floor(p.y / lupa())}; }
POINT praFora(POINT p) { return {std::lround(p.x * lupa()), std::lround(p.y * lupa())}; }

struct Tela {
    HWND h = nullptr;
    ID2D1HwndRenderTarget* rt = nullptr;
    ID2D1SolidColorBrush* br = nullptr;
    bool abrir() {
        if (rt) return true;
        RECT r;
        GetClientRect(h, &r);
        auto p = D2D1::RenderTargetProperties(D2D1_RENDER_TARGET_TYPE_DEFAULT, D2D1::PixelFormat(DXGI_FORMAT_UNKNOWN, D2D1_ALPHA_MODE_UNKNOWN), 96, 96);
        if (FAILED(g_d2d->CreateHwndRenderTarget(p, D2D1::HwndRenderTargetProperties(h, D2D1::SizeU(std::max(1L, r.right), std::max(1L, r.bottom)), D2D1_PRESENT_OPTIONS_IMMEDIATELY), &rt))) return false;
        if (FAILED(rt->CreateSolidColorBrush(cor(0xffffff), &br))) { solta(rt); return false; }
        rt->SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
        return true;
    }
    void fechar() { solta(br); solta(rt); }
    // A área de dentro, na medida de 100%, com o desenho aumentado e vezes.
    RECT dentro(float e) {
        RECT r;
        GetClientRect(h, &r);
        rt->SetDpi(96 * e, 96 * e);
        return {0, 0, (LONG)std::ceil(r.right / e), (LONG)std::ceil(r.bottom / e)};
    }
    void tamanho(int w, int a) { if (rt && FAILED(rt->Resize(D2D1::SizeU(std::max(1, w), std::max(1, a))))) fechar(); }
    ID2D1SolidColorBrush* tinta(D2D1_COLOR_F c) { br->SetColor(c); return br; }
    void linha(float x1, float y1, float x2, float y2, D2D1_COLOR_F c, float e = 1) { rt->DrawLine({x1, y1}, {x2, y2}, tinta(c), e); }
    void caixa(RECT r, D2D1_COLOR_F c, float raio = 4) { rt->FillRoundedRectangle({{(float)r.left, (float)r.top, (float)r.right, (float)r.bottom}, raio, raio}, tinta(c)); }
    void borda(RECT r, D2D1_COLOR_F c, float raio = 4) { rt->DrawRoundedRectangle({{r.left + .5f, r.top + .5f, r.right - .5f, r.bottom - .5f}, raio, raio}, tinta(c)); }
    void texto(const std::wstring& s, RECT r, D2D1_COLOR_F c, IDWriteTextFormat* f) {
        rt->DrawTextW(s.c_str(), (UINT32)s.size(), f, {(float)r.left, (float)r.top, (float)r.right, (float)r.bottom}, tinta(c), D2D1_DRAW_TEXT_OPTIONS_CLIP);
    }
    void trilha(const std::vector<D2D1_POINT_2F>& p, D2D1_COLOR_F c, float e) {
        if (p.size() < 2) return;
        ID2D1PathGeometry* g = nullptr;
        ID2D1GeometrySink* s = nullptr;
        if (SUCCEEDED(g_d2d->CreatePathGeometry(&g)) && SUCCEEDED(g->Open(&s))) {
            s->BeginFigure(p[0], D2D1_FIGURE_BEGIN_HOLLOW);
            s->AddLines(p.data() + 1, (UINT32)p.size() - 1);
            s->EndFigure(D2D1_FIGURE_END_OPEN);
            if (SUCCEEDED(s->Close())) rt->DrawGeometry(g, tinta(c), e);
        }
        solta(s);
        solta(g);
    }
};

int medir(const std::wstring& s) {
    IDWriteTextLayout* l = nullptr;
    if (!g_dw || FAILED(g_dw->CreateTextLayout(s.c_str(), (UINT32)s.size(), g_txt, 4000, 40, &l))) return 60;
    DWRITE_TEXT_METRICS m{};
    l->GetMetrics(&m);
    solta(l);
    return (int)std::ceil(m.widthIncludingTrailingWhitespace);
}

bool recursos() {
    if (g_d2d && g_dw && g_txtD) return true;
    if (!g_d2d && FAILED(D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, __uuidof(ID2D1Factory), nullptr, (void**)&g_d2d))) return false;
    if (!g_dw && FAILED(DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED, __uuidof(IDWriteFactory), (IUnknown**)&g_dw))) return false;
    IDWriteTextFormat** fs[] = {&g_txt, &g_txtC, &g_txtD};
    const DWRITE_TEXT_ALIGNMENT al[] = {DWRITE_TEXT_ALIGNMENT_LEADING, DWRITE_TEXT_ALIGNMENT_CENTER, DWRITE_TEXT_ALIGNMENT_TRAILING};
    for (int i = 0; i < 3; i++) {
        if (*fs[i]) continue;
        if (FAILED(g_dw->CreateTextFormat(L"Segoe UI", nullptr, DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL, 12, L"pt-BR", fs[i]))) return false;
        (*fs[i])->SetTextAlignment(al[i]);
        (*fs[i])->SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER);
        (*fs[i])->SetWordWrapping(DWRITE_WORD_WRAPPING_NO_WRAP);
    }
    return true;
}

// ------------------------------------------------------------------ estado (só na thread da tela)

// A propriedade principal é cinza, como no Premiere; estas são das outras.
const COLORREF kCores[] = {RGB(201, 138, 94), RGB(116, 171, 109), RGB(169, 138, 201), RGB(196, 171, 84), RGB(95, 169, 173)};

struct Lugar { HWND pai; RECT r; void *este, *vt; };

Tela g_graf, g_bot;
HWND g_pai = nullptr;
void *g_este = nullptr, *g_esteVt = nullptr;
RECT g_area{};
bool g_aberto = true, g_velocidade = false, g_prontas = true, g_caixa = true, g_pediu = false, g_deNovo = false, g_vale = false;
ULONGLONG g_pediuEm = 0;
int g_gravando = 0;
COLORREF g_fundo = RGB(29, 29, 29), g_destaque = RGB(64, 150, 243);
Dados g_d;
std::vector<Prop> g_antes;        // como estava ao começar a mudança
std::set<std::string> g_ativas;   // propriedades na tela
std::string g_principal;          // a dona da escala, entre as que estão na tela
int g_rola = 0, g_rolaMax = 0;    // curvas prontas: quantas passaram para a esquerda
std::string g_erro;
std::vector<Salva> g_salvas;
std::wstring nomeDe(int i) { return g_salvas[i].nome.empty() ? fala::em(L"My curve ", L"Minha ", L"Mi curva ") + std::to_wstring(g_salvas.size() - i) : g_salvas[i].nome; }
std::vector<Prop> g_copia;
std::set<std::string> g_mandadas; // já mudaram no projeto durante este arraste

enum Tipo { kNada, kBotao, kAlca, kKf, kAlcaCaixa, kDentro, kCurva };
struct Acerto {
    Tipo t = kNada;
    int a = 0, b = 0, c = 0;
    bool operator==(const Acerto& o) const { return t == o.t && a == o.a && b == o.b && c == o.c; }
};
Acerto g_sobre;
enum { kFicha = 1000, kPreset = 2000, kSalva = 3000, kMais = 4000, kTransformar, kEnquadrar, kSuave, kEntrada, kSaida, kFerReta, kFerParada, kCopiar = 4100, kColar, kTudo, kEspelhar, kApagar,
    kPropriedade = 4200, kValor, kVelocidade, kDesfazer, kRecolher, kAlcaPai, kListaPai, kAtualizaPai, kInteiro, kOpcaoPai = 5000, kOpcaoNull = 5999, kNome = 6000, kTira = 7000 };
struct Alvo { int id; RECT r; };
std::vector<Alvo> g_alvos;
// A linha Parent. Quem sabe dos vínculos é o agente (js/seguidor.js), que avisa a cada mudança.
struct { bool ha = false, ok = false; std::string filho, pai; std::wstring nome, nota; ULONGLONG pediu = 0; int qual = -1, iguais = 0; std::string efeito; } g_lig;
RECT g_rGraf{}, g_rTempo{}, g_rNota{}, g_rArea{}, g_rFaixa{};  // curva, régua, área clicável e curvas prontas
// Janela da vista: tempo em segundos, valor em fração da faixa de cada propriedade.
double g_t0 = 0, g_t1 = 1, g_n0 = 0, g_n1 = 1;
bool g_baixinho = false;          // o rodapé do Effect Controls até o 24: mais baixo, com os botões rentes à borda
constexpr int kBaixo = 18;        // o que cabe nele: são 19 pixels entre a linha de cima, que é do Premiere, e a borda do painel
bool g_cima = false;              // botão de abrir e fechar no alto, em vez do rodapé
ULONGLONG g_moveu = 0, g_perguntou = 0;  // a agulha andou; pergunta sem resposta ainda
bool g_perguntando = false;
bool g_comRodape = true;          // a opção "Curvas prontas no rodapé"
int g_quantas = 4;                // quantas curvas a barra do rodapé mostra
bool g_inteiro = false;           // cobre também a lista de efeitos
bool g_livre = false;             // a pessoa mexeu no zoom: não reenquadrar sozinho

enum Gesto { kParado, kPuxaAlca, kMoveKf, kEscala, kLaco, kAgulha, kPasseio, kPuxaPai };
struct { Gesto g = kParado; bool mexeu = false; int p = 0, k = 0, lado = 0; POINT em{}, ate{}; double t0 = 0, t1 = 0, n0 = 0, n1 = 0; std::string clique; Acerto alvo; } g_arr;

bool ativa(const Prop& p) { return g_ativas.empty() || g_ativas.count(p.id); }
int quantasAtivas() { int n = 0; for (auto& p : g_d.ps) n += ativa(p); return n; }
bool suaviza(const Prop& p) { return p.tipo < 2; }
int principal() {
    int um = -1;
    for (int i = 0; i < (int)g_d.ps.size(); i++) if (ativa(g_d.ps[i])) { if (g_d.ps[i].id == g_principal) return i; if (um < 0) um = i; }
    return um;
}
template <class F> void cadaSel(F f) { for (auto& p : g_d.ps) if (ativa(p)) for (size_t i = 0; i < p.ks.size(); i++) if (p.ks[i].sel) f(p, (int)i); }
int selecionados() { int n = 0; cadaSel([&](Prop&, int) { n++; }); return n; }
void selecionarNada() { for (auto& p : g_d.ps) for (auto& k : p.ks) k.sel = false; }

// Num keyframe reto o que está guardado não vale: a alça dele é a própria reta.
double inclina(const Prop& p, int i) { return (p.ks[i + 1].v - p.ks[i].v) / (p.ks[i + 1].t - p.ks[i].t); }
void lado(const Prop& p, int i, bool saida, double& vel, double& inf) {
    const Chave& k = p.ks[i];
    vel = k.a[saida ? 2 : 0];
    inf = std::clamp(k.a[saida ? 3 : 1], .001, 1.);
    if (k.modo == kReta || !suaviza(p)) {
        inf = 1. / 6;
        vel = saida ? (i + 1 < (int)p.ks.size() ? inclina(p, i) : 0) : (i ? inclina(p, i - 1) : 0);
    }
}
void firmar(Prop& p, int i) {
    Chave& k = p.ks[i];
    if (k.modo == kBezier) return;
    double e[4];
    lado(p, i, false, e[0], e[1]);
    lado(p, i, true, e[2], e[3]);
    memcpy(k.a, e, sizeof e);
    k.modo = kBezier;
}

bool lugarAlca(const Prop& p, int i, int s, D2D1_POINT_2F& q);
void caminho(Prop& p, const Prop& v);

struct Bez { double t[4], v[4]; };
Bez bez(const Prop& p, int i) {
    const Chave &a = p.ks[i], &b = p.ks[i + 1];
    double T = b.t - a.t, va, ia, vb, ib;
    lado(p, i, true, va, ia);
    lado(p, i + 1, false, vb, ib);
    return {{a.t, a.t + ia * T, b.t - ib * T, b.t}, {a.v, a.v + va * ia * T, b.v - vb * ib * T, b.v}};
}
double cub(const double* p, double u) { double m = 1 - u; return m * m * m * p[0] + 3 * m * m * u * p[1] + 3 * m * u * u * p[2] + u * u * u * p[3]; }
double dcub(const double* p, double u) { double m = 1 - u; return 3 * (m * m * (p[1] - p[0]) + 2 * m * u * (p[2] - p[1]) + u * u * (p[3] - p[2])); }
double achaU(const Bez& z, double t) {
    double a = 0, b = 1;
    for (int i = 0; i < 40; i++) { double m = (a + b) / 2; (cub(z.t, m) < t ? a : b) = m; }
    return (a + b) / 2;
}
double valorEm(const Prop& p, double t) {
    if (t <= p.ks.front().t) return p.ks.front().v;
    for (size_t i = 0; i + 1 < p.ks.size(); i++) if (t < p.ks[i + 1].t) {
        if (p.ks[i].modo == kParada) return p.ks[i].v;
        Bez z = bez(p, (int)i);
        return cub(z.v, achaU(z, t));
    }
    return p.ks.back().v;
}

// Velocidade no ponto u do trecho. O piso evita o infinito de uma alça em pé.
double velPonto(const Bez& z, double u) { return dcub(z.v, u) / std::max((z.t[3] - z.t[0]) * .02, dcub(z.t, u)); }
// Cor e liga/desliga não têm velocidade: continuam mostrando o valor.
bool emVel(const Prop& p) { return g_velocidade && suaviza(p); }
// A altura de um keyframe na tela. Na velocidade há uma para cada lado dele.
double altura(const Prop& p, int i, int s) {
    if (!emVel(p)) return p.ks[i].v;
    if (!s && !i) s = 1;
    if (s && i + 1 == (int)p.ks.size()) s = 0;
    if (p.ks[s ? i : i - 1].modo == kParada) return 0;
    double vel, inf;
    lado(p, i, s, vel, inf);
    return vel;
}
double alturaEm(const Prop& p, double t) {
    if (!emVel(p)) return valorEm(p, t);
    for (size_t i = 0; i + 1 < p.ks.size(); i++) if (t >= p.ks[i].t && t < p.ks[i + 1].t) {
        if (p.ks[i].modo == kParada) return 0;
        Bez z = bez(p, (int)i);
        return velPonto(z, achaU(z, t));
    }
    return 0;
}

double noQuadro(double t) { return g_d.quadro > 0 ? std::round(t / g_d.quadro) * g_d.quadro : t; }
double noN(const Prop& p, double v) { return (v - p.lo) / (p.hi - p.lo); }
double doN(const Prop& p, double n) { return p.lo + n * (p.hi - p.lo); }
float px(double t) { return (float)(g_rGraf.left + (t - g_t0) / (g_t1 - g_t0) * (g_rGraf.right - g_rGraf.left)); }
float pn(double n) { return (float)(g_rGraf.bottom - (n - g_n0) / (g_n1 - g_n0) * (g_rGraf.bottom - g_rGraf.top)); }
float py(const Prop& p, double v) { return pn(noN(p, v)); }
double tx(double x) { return g_t0 + (x - g_rGraf.left) / (g_rGraf.right - g_rGraf.left) * (g_t1 - g_t0); }
double ny(double y) { return g_n0 + (g_rGraf.bottom - y) / (g_rGraf.bottom - g_rGraf.top) * (g_n1 - g_n0); }

// Alça só de keyframe selecionado. Trecho parado não tem.
bool lugarAlca(const Prop& p, int i, int s, D2D1_POINT_2F& q) {
    const Chave& k = p.ks[i];
    int o = i + (s ? 1 : -1);
    if (o < 0 || o >= (int)p.ks.size() || !suaviza(p) || k.modo == kParada || p.ks[s ? i : o].modo == kParada) return false;
    if (!k.sel) return false;
    double vel, inf, T = p.ks[o].t - k.t;
    lado(p, i, s, vel, inf);
    q = {px(k.t + inf * T), py(p, emVel(p) ? vel : k.v + vel * inf * T)};
    return true;
}
// Ponto: a altura é a distância andada, então depende da ordem dos keyframes.
void caminho(Prop& p, const Prop&) {
    std::vector<double> ant;
    double soma = 0;
    for (auto& k : p.ks) {
        std::vector<double> v;
        for (auto& x : partir(k.txt, ',')) v.push_back(numero(x));
        if (!ant.empty() && v.size() == ant.size()) { double q = 0; for (size_t i = 0; i < v.size(); i++) q += (v[i] - ant[i]) * (v[i] - ant[i]); soma += std::sqrt(q); }
        k.v = soma;
        ant = v;
    }
}

void faixas() {
    for (auto& p : g_d.ps) {
        double a = p.ks[0].v, b = a;
        if (emVel(p)) {
            a = b = 0;
            for (int i = 0; i < (int)p.ks.size(); i++) {
                for (int s = 0; s < 2; s++) { double v = altura(p, i, s); a = std::min(a, v); b = std::max(b, v); }
                if (i + 1 == (int)p.ks.size() || p.ks[i].modo == kParada) continue;
                Bez z = bez(p, i);
                for (int u = 1; u < 40; u++) { double v = velPonto(z, u / 40.); a = std::min(a, v); b = std::max(b, v); }
            }
        } else for (size_t i = 0; i < p.ks.size(); i++) {
            a = std::min(a, p.ks[i].v); b = std::max(b, p.ks[i].v);
            if (i + 1 < p.ks.size() && p.ks[i].modo != kParada) for (double v : bez(p, (int)i).v) { a = std::min(a, v); b = std::max(b, v); }
        }
        if (b - a <= 1e-9) { double f = std::max(1.0, std::fabs(a) * .1); a -= f; b += f; }
        p.lo = a;
        p.hi = b;
    }
}
// Tudo o que está na tela, ou só o que está selecionado.
void enquadrar(bool soSel) {
    faixas();
    double a = 1e300, b = -1e300, c = 0, d = 1;
    if (soSel && selecionados() > 1) {
        c = 1e300; d = -1e300;
        cadaSel([&](Prop& p, int i) { a = std::min(a, p.ks[i].t); b = std::max(b, p.ks[i].t); for (int s = 0; s < 2; s++) { double n = noN(p, altura(p, i, s)); c = std::min(c, n); d = std::max(d, n); } });
        g_livre = true;
    } else {
        for (auto& p : g_d.ps) if (ativa(p)) { a = std::min(a, p.ks.front().t); b = std::max(b, p.ks.back().t); }
        g_livre = false;
    }
    if (a > b) { a = 0; b = 1; }
    if (b - a < 1e-6) { a -= .5; b += .5; }
    if (d - c < 1e-6) { c -= .5; d += .5; }
    g_t0 = a; g_t1 = b;
    g_n0 = c - (d - c) * .12; g_n1 = d + (d - c) * .12;
}

// Em volta dos keyframes selecionados, em pixels. Vale com dois ou mais.
// Na velocidade a caixa só muda o tempo: a altura de lá é das alças dos keyframes.
bool temCanto(int i) { return !g_velocidade || i == 3 || i == 7; }
bool caixa(D2D1_RECT_F& r) {
    if (!g_caixa || selecionados() < 2) return false;
    r = {1e9f, 1e9f, -1e9f, -1e9f};
    auto poe = [&](float x, float y) { r = {std::min(r.left, x), std::min(r.top, y), std::max(r.right, x), std::max(r.bottom, y)}; };
    cadaSel([&](Prop& p, int i) {
        for (int s = 0; s < 2; s++) poe(px(p.ks[i].t), py(p, altura(p, i, s)));
        // Na velocidade os keyframes costumam estar todos no zero: envolve a curva entre eles.
        if (!emVel(p) || i + 1 >= (int)p.ks.size() || !p.ks[i + 1].sel || p.ks[i].modo == kParada) return;
        Bez z = bez(p, i);
        for (int u = 1; u < 40; u++) poe(px(p.ks[i].t), py(p, velPonto(z, u / 40.)));
    });
    r = {r.left - 12, r.top - 12, r.right + 12, r.bottom + 12};
    return true;
}
D2D1_POINT_2F canto(const D2D1_RECT_F& r, int i) {  // 0 a 7, em volta a partir de cima à esquerda
    static const int cx[] = {0, 1, 2, 2, 2, 1, 0, 0}, cy[] = {0, 0, 0, 1, 2, 2, 2, 1};
    return {r.left + (r.right - r.left) * cx[i] / 2, r.top + (r.bottom - r.top) * cy[i] / 2};
}

void miniatura(Tela& t, float x, float y, const Curva& c, D2D1_COLOR_F k, float e = 1) {  // cabe em 40 x 22, vezes e; a que passa muito encolhe
    double lo = std::min({0., c.y1, c.y2}), hi = std::max({1., c.y1, c.y2}), bx[] = {0, c.x1, c.x2, 1}, by[] = {0, c.y1, c.y2, 1};
    bool cabe = lo >= -.43 && hi <= 1.43;
    std::vector<D2D1_POINT_2F> p;
    for (int i = 0; i <= 28; i++) { double v = cub(by, i / 28.); p.push_back({(float)(x + e * (8 + 24 * cub(bx, i / 28.))), (float)(y + e * (cabe ? 17 - 12 * v : 21 - (v - lo) * 20 / (hi - lo)))}); }
    t.trilha(p, k, 1.25f);
}
// Os mesmos desenhos que o Premiere e o After usam para cada tipo de keyframe.
void icone(Tela& t, RECT r, int id, D2D1_COLOR_F k) {
    float x = (r.left + r.right) / 2.f, y = (r.top + r.bottom) / 2.f;
    auto forma = [&](std::vector<D2D1_POINT_2F> p) { for (auto& q : p) { q.x += x; q.y += y; } p.push_back(p[0]); t.trilha(p, k, 1.4f); };
    switch (id) {
    case kSuave: forma({{-5, -6}, {5, -6}, {1, 0}, {5, 6}, {-5, 6}, {-1, 0}}); break;
    case kEntrada: forma({{-5, -6}, {0, -6}, {6, 0}, {0, 6}, {-5, 6}, {-1, 0}}); break;
    case kSaida: forma({{5, -6}, {0, -6}, {-6, 0}, {0, 6}, {5, 6}, {1, 0}}); break;
    case kFerReta: forma({{0, -6}, {6, 0}, {0, 6}, {-6, 0}}); break;
    case kFerParada: forma({{-5, -5}, {5, -5}, {5, 5}, {-5, 5}}); break;
    case kTransformar:
        forma({{-5, -5}, {5, -5}, {5, 5}, {-5, 5}});
        for (float a : {-5.f, 5.f}) for (float b : {-5.f, 5.f}) t.rt->FillRectangle({x + a - 2, y + b - 2, x + a + 2, y + b + 2}, t.tinta(k));
        break;
    case kAlcaPai:
        t.rt->DrawEllipse({{x - 3.5f, y + 3.5f}, 2.3f, 2.3f}, t.tinta(k), 1.4f);
        t.linha(x - 1.7f, y + 1.7f, x + 4.5f, y - 4.5f, k, 1.4f);
        t.trilha({{x + .7f, y - 4.9f}, {x + 4.9f, y - 4.9f}, {x + 4.9f, y - .7f}}, k, 1.4f);
        break;
    case kAtualizaPai: {  // volta aberta à direita, terminando no canto da seta: juntas, viravam um círculo borrado
        std::vector<D2D1_POINT_2F> p;
        for (int i = 0; i <= 28; i++) { double a = 5.53 * i / 28; p.push_back({(float)(x + 5.4 * std::cos(a)), (float)(y + 5.4 * std::sin(a))}); }
        p.push_back({x + 5.4f, y - 2.3f});
        t.trilha(p, k, 1.4f);
        t.trilha({{x + 5.4f, y - 5.8f}, {x + 5.4f, y - 2.3f}, {x + 1.9f, y - 2.3f}}, k, 1.4f);
        break;
    }
    case kDesfazer: {
        t.trilha({{x - 2.5f, y - 5.5f}, {x - 5.5f, y - 2.5f}, {x - 2.5f, y + .5f}}, k, 1.4f);
        std::vector<D2D1_POINT_2F> p{{x - 5.5f, y - 2.5f}};
        for (int i = 0; i <= 14; i++) { double a = 3.14159265 * (i / 14. - .5); p.push_back({(float)(x + 1.5 + 4 * std::cos(a)), (float)(y + 1.5 + 4 * std::sin(a))}); }
        p.push_back({x - 2, y + 5.5f});
        t.trilha(p, k, 1.4f);
        break;
    }
    case kInteiro: {  // quatro cantos: para fora, crescer; para dentro, voltar
        const float cx = g_inteiro ? 3.f : 7.f, cy = g_inteiro ? 2.f : 6.f;
        for (float a : {-1.f, 1.f}) for (float b : {-1.f, 1.f}) { t.linha(x + a * 7, y + b * cy, x + a * 3, y + b * cy, k, 1.4f); t.linha(x + a * cx, y + b * 6, x + a * cx, y + b * 2, k, 1.4f); }
        break;
    }
    }
}

void arrumar(int w, int h) {
    g_alvos.clear();
    // Barra: propriedade e modo à esquerda, ferramentas à direita. Sem espaço, o que
    // sobra continua no botão direito.
    int x = 8, lp = std::clamp(w - 210, 64, 142);
    g_alvos.push_back({kPropriedade, {x, 3, std::min(x + lp, w - 8), 27}});
    x += lp + 8;
    if (w >= 280) for (auto [id, nome] : {std::pair{(int)kValor, fala::em(L"Value", L"Valor", L"Valor")}, {(int)kVelocidade, fala::em(L"Speed", L"Velocidade", L"Velocidad")}}) {
        int l = medir(nome) + (w < 340 ? 12 : 22);
        g_alvos.push_back({id, {x, 3, x + l, 27}});
        x += l + 4;
    }
    int dir = w - (g_cima ? 38 : 8);  // o botão no alto fica por cima deste canto
    if (w >= 150) for (int id : {kInteiro, kDesfazer}) { g_alvos.push_back({id, {dir - 24, 3, dir, 27}}); dir -= 24; }
    dir -= 10;
    int cabem = std::clamp((dir - x - 6) / 25, 0, 6);
    static const int ferramentas[] = {kSuave, kEntrada, kSaida, kFerReta, kFerParada, kTransformar};
    for (int i = 0; i < cabem; i++) g_alvos.push_back({ferramentas[i], {dir - (cabem - i) * 25, 3, dir - (cabem - i) * 25 + 24, 27}});

    // Parent: a alça que se arrasta até o clipe, a lista e o recado.
    int topo = kBarra;
    g_rNota = {};
    if (g_lig.ha && h > 180) {
        int lt = medir(L"Parent") + 16, ll = std::clamp(w - lt - 66, 40, 210);
        g_alvos.push_back({kAlcaPai, {lt, topo + 3, lt + 22, topo + 22}});
        g_alvos.push_back({kListaPai, {lt + 30, topo + 3, lt + 30 + ll, topo + 22}});
        g_alvos.push_back({kAtualizaPai, {lt + 34 + ll, topo + 3, lt + 56 + ll, topo + 22}});
        g_rNota = {lt + 64 + ll, topo, w - 8, topo + kLinhaPai - 1};
        topo += kLinhaPai;
        // Painel estreito: o recado ganha uma linha só dele, enquanto existir.
        if (!g_lig.nota.empty() && g_rNota.right - g_rNota.left < std::min(medir(g_lig.nota), 160)) { g_rNota = {8, topo, w - 8, topo + 19}; topo += 20; }
    }

    // Pé: as curvas prontas dividem a largura, com o recolher e o salvar. É sempre uma linha: painel mais largo mostra
    // mais delas, e a roda do mouse traz as outras. O nome aparece ao passar o mouse.
    int n = (int)g_salvas.size() + (int)std::size(kProntas), util = w - 24 - 28;
    bool aberta = g_prontas && h > 210 && util >= kBotaoCurva;
    int colunas = std::clamp(util / kBotaoCurva, 1, n);
    int alto = aberta ? kLinhaCurva + 2 : kPe, pe = std::max(topo + kReguaAlta + 20, h - alto);
    g_rolaMax = aberta ? n - colunas : 0;
    g_rola = std::clamp(g_rola, 0, g_rolaMax);
    g_rFaixa = {0, pe, w, aberta ? pe + alto : pe};
    if (aberta) {
        g_alvos.push_back({kRecolher, {0, pe + 1, 24, pe + 1 + kLinhaCurva}});
        g_alvos.push_back({kMais, {w - 26, pe + 1, w, pe + 1 + kLinhaCurva}});
        int cel = std::min((util - 6) / colunas, 60);
        for (int i = g_rola; i < g_rola + colunas; i++) {
            int k = i - (int)g_salvas.size(), bx = 24 + (i - g_rola) * cel, by = pe + 1;
            g_alvos.push_back({k < 0 ? kSalva + i : kPreset + k, {bx, by, bx + cel, by + kLinhaCurva}});
        }
    } else {
        int ls = medir(fala::em(L"Save curve", L"Salvar curva", L"Guardar curva")) + 34;
        g_alvos.push_back({kMais, {w - ls, pe, w, pe + kPe}});
        g_alvos.push_back({kRecolher, {0, pe, w - ls, pe + kPe}});
    }

    g_rTempo = {0, topo, w, topo + kReguaAlta};
    g_rArea = {0, g_rTempo.bottom, w, pe};
    int lados = w > 260 ? 48 : 20;
    g_rGraf = {lados, g_rTempo.bottom + 16, std::max(w - lados, lados + 20), std::max<int>(pe - 14, g_rTempo.bottom + 36)};
    // Nome das outras curvas, na cor delas. Clicar faz dela a principal.
    int pr = principal();
    x = lados;
    if (quantasAtivas() > 1) for (int i = 0; i < (int)g_d.ps.size(); i++) if (i != pr && ativa(g_d.ps[i])) {
        int l = medir(largo(g_d.ps[i].nome)) + 8;
        if (x + l > w) break;
        g_alvos.push_back({kNome + i, {x - 4, g_rArea.top + 2, x - 4 + l, g_rArea.top + 18}});
        x += l + 6;
    }
}

// Como o do Premiere. Com drop frame, a contagem pula 2 quadros por minuto (4 em
// 59,94), menos nos minutos múltiplos de 10.
std::wstring timecode(long long f) {
    long long b = std::max(1LL, std::llround(1 / g_d.quadro)), n = b / 15;
    if (g_d.drop) {
        long long dez = b * 600 - 9 * n, um = b * 60 - n, d = f / dez, m = f % dez;
        f += 9 * n * d + (m >= b * 60 ? n * (1 + (m - b * 60) / um) : 0);
    }
    long long s = f / b;
    wchar_t t[40];
    swprintf(t, 40, g_d.drop ? L"%02lld;%02lld;%02lld;%02lld" : L"%02lld:%02lld:%02lld:%02lld", s / 3600, s / 60 % 60, s % 60, f % b);
    return t;
}
std::wstring timecodeEm(double t) { return g_d.quadro > 0 ? timecode(std::max(0LL, std::llround((g_d.inicio + t) / g_d.quadro))) : L""; }

std::wstring rotulo(double v, double passo) {
    wchar_t b[40];
    int c = passo >= 5 ? 0 : passo >= .5 ? 1 : passo >= .05 ? 2 : 3;
    swprintf(b, 40, L"%.*f", c, v);
    for (wchar_t* p = b; *p; p++) if (*p == L'.') *p = L',';
    return wcscmp(b, L"-0") ? b : L"0";
}
double passoDe(double faixa, double partes) {
    double bruto = faixa / partes, dez = std::pow(10, std::floor(std::log10(bruto))), r = bruto / dez;
    return dez * (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10);
}
std::wstring escritoValor(const Prop& p, double v) {
    if (p.tipo == 1) return rotulo(v * 100, .1) + L"%";
    if (p.tipo == 2) return fala::em(L"color", L"cor", L"color");
    if (p.tipo == 3) return v > .5 ? fala::em(L"on", L"ligado", L"activado") : fala::em(L"off", L"desligado", L"desactivado");
    return rotulo(v, std::fabs(v) < 2 ? .01 : .1);
}

std::wstring dica() {
    if (!g_erro.empty()) return largo(g_erro);
    if (g_arr.mexeu && (g_arr.g == kMoveKf || g_arr.g == kEscala || g_arr.g == kPuxaAlca) && g_arr.p < (int)g_d.ps.size()) {
        Prop& p = g_d.ps[g_arr.p];
        if (g_arr.k < (int)p.ks.size()) {
            double vel, inf;
            lado(p, g_arr.k, g_arr.lado, vel, inf);
            return g_arr.g == kPuxaAlca ? fala::em(L"Influence ", L"Influência ", L"Influencia ") + std::to_wstring(std::lround(inf * 100)) + L"%" : timecodeEm(p.ks[g_arr.k].t) + L"   " + escritoValor(p, p.ks[g_arr.k].v);
        }
    }
    // O número é de quando o mouse passou. Juntar dois keyframes, ou tirar uma virada, encolhe a lista antes do próximo movimento dele.
    if (g_sobre.t == kKf && g_sobre.a < (int)g_d.ps.size() && g_sobre.b < (int)g_d.ps[g_sobre.a].ks.size()) return timecodeEm(g_d.ps[g_sobre.a].ks[g_sobre.b].t) + L"   " + escritoValor(g_d.ps[g_sobre.a], g_d.ps[g_sobre.a].ks[g_sobre.b].v);
    if (g_sobre.t != kBotao) return L"";
    int id = g_sobre.a;
    if (id >= kSalva && id < kMais) return id - kSalva < (int)g_salvas.size() ? nomeDe(id - kSalva) + fala::em(L"   Right-click deletes", L"   Botão direito apaga", L"   Clic derecho borra") : L"";
    if (id >= kPreset && id < kSalva) return kProntas[id - kPreset].nome();
    switch (id) {
    case kRecolher: return g_rFaixa.bottom > g_rFaixa.top ? fala::em(L"Curve presets", L"Curvas prontas", L"Curvas listas") : L"";
    case kPropriedade: return g_d.ps.size() > 1 ? fala::em(L"Ctrl+click in the menu combines properties", L"Ctrl+clique no menu junta propriedades", L"Ctrl+clic en el menú junta propiedades") : L"";
    case kMais: return fala::em(L"Saves the selected segment", L"Guarda o trecho selecionado", L"Guarda el tramo seleccionado");
    case kDesfazer: return fala::em(L"Undo", L"Desfazer", L"Deshacer");
    case kAtualizaPai: return g_lig.ok ? fala::em(L"Update the Parent links in the sequence after cuts", L"Atualizar o Parent da sequência, depois de cortes", L"Actualizar el Parent de la secuencia tras los cortes") : L"";
    case kAlcaPai: return g_lig.ok ? fala::em(L"Drag to the parent clip in the timeline", L"Arraste até o clipe pai na timeline", L"Arrastra hasta el clip padre en la línea de tiempo") : L"";
    case kSuave: return fala::em(L"Easy ease  F9", L"Suavizar  F9", L"Suavizar  F9");
    case kEntrada: return fala::em(L"Ease in", L"Suavizar a chegada", L"Suavizar la llegada");
    case kSaida: return fala::em(L"Ease out", L"Suavizar a saída", L"Suavizar la salida");
    case kFerReta: return fala::em(L"Linear", L"Reta", L"Recta");
    case kFerParada: return fala::em(L"Hold", L"Parada", L"Mantener");
    case kTransformar: return fala::em(L"Transform box", L"Caixa de transformar", L"Caja de transformación");
    case kInteiro: return g_inteiro ? fala::em(L"Back to normal size", L"Voltar ao tamanho normal", L"Volver al tamaño normal") : fala::em(L"Fill the whole panel", L"Ocupar o painel inteiro", L"Ocupar todo el panel");
    }
    return L"";
}

void quadrado(Tela& t, float x, float y, float r, D2D1_COLOR_F k) { t.rt->FillRectangle({x - r, y - r, x + r, y + r}, t.tinta(k)); }

// fio: a cor da curva quando nada nela está selecionado ou sob o mouse.
void pintarProp(Tela& t, Prop& p, bool uma, D2D1_COLOR_F fio, D2D1_COLOR_F apag, D2D1_COLOR_F txt, D2D1_COLOR_F vivo, D2D1_COLOR_F dest) {
    int ip = (int)(&p - g_d.ps.data()), n = (int)p.ks.size();
    bool vel = emVel(p);
    if (!vel) {
        // Antes do primeiro e depois do último o valor não muda.
        float a = px(p.ks[0].t), b = px(p.ks[n - 1].t), ya = std::round(py(p, p.ks[0].v)) + .5f, yb = std::round(py(p, p.ks[n - 1].v)) + .5f;
        if (a > 0) t.linha(0, ya, a, ya, apag);
        if (b < g_rArea.right) t.linha(b, yb, (float)g_rArea.right, yb, apag);
    }
    for (int i = 0; i + 1 < n; i++) {
        Bez z = bez(p, i);
        std::vector<D2D1_POINT_2F> l;
        if (p.ks[i].modo == kParada) {
            double y = vel ? 0 : z.v[0];
            l = {{px(z.t[0]), py(p, y)}, {px(z.t[3]), py(p, y)}};
            if (!vel) l.push_back({px(z.t[3]), py(p, z.v[3])});
        } else for (int u = 0; u <= 72; u++) { double q = vel ? std::clamp(u / 72., .0005, .9995) : u / 72.; l.push_back({px(cub(z.t, q)), py(p, vel ? velPonto(z, q) : cub(z.v, q))}); }
        bool sob = g_sobre == Acerto{kCurva, ip, i, 0};
        t.trilha(l, p.ks[i].sel && p.ks[i + 1].sel ? dest : sob ? vivo : fio, uma ? 1.5f : 1.25f);
    }
    // Alças por baixo, keyframes por cima.
    for (int i = 0; i < n; i++) for (int s = 0; s < 2; s++) {
        D2D1_POINT_2F q;
        if (!lugarAlca(p, i, s, q)) continue;
        t.linha(px(p.ks[i].t), py(p, altura(p, i, s)), q.x, q.y, dest, 1);
        float r = g_sobre == Acerto{kAlca, ip, i, s} || (g_arr.g == kPuxaAlca && g_arr.p == ip && g_arr.k == i && g_arr.lado == s) ? 4.5f : 3.5f;
        t.rt->FillEllipse({q, r, r}, t.tinta(dest));
    }
    for (int i = 0; i < n; i++) for (int s = 0; s < (vel ? 2 : 1); s++) {
        float x = px(p.ks[i].t), y = py(p, altura(p, i, s));
        bool sob = g_sobre == Acerto{kKf, ip, i, 0};
        quadrado(t, x, y, sob ? 4.5f : 3.5f, p.ks[i].sel ? dest : sob ? vivo : uma ? txt : fio);
        if (!uma && !p.ks[i].sel) quadrado(t, x, y, sob ? 3.f : 2.f, cor(g_fundo));
    }
}

// Linhas de tempo e régua, em quadros inteiros da sequência.
template <class F> void cadaQuadro(F f) {
    double pf = (g_rGraf.right - g_rGraf.left) / (g_t1 - g_t0) * g_d.quadro;
    if (!(pf > 0)) return;
    long long b = std::max(1LL, std::llround(1 / g_d.quadro)), passo = b * 600, mini = 0;
    const long long ns[] = {1, 2, 5, 10, 15, b, b * 2, b * 5, b * 10, b * 30, b * 60, b * 300};
    for (long long n : ns) if (n * pf >= 84) { passo = n; break; }
    for (long long n : ns) if (n * pf >= 6 && passo % n == 0) { mini = n; break; }
    if (!mini) mini = passo;
    long long i = std::max(0LL, (long long)std::ceil((g_d.inicio + tx(0)) / g_d.quadro / mini)), fim = (long long)std::floor((g_d.inicio + tx(g_rArea.right)) / g_d.quadro);
    i = std::max(i * mini, (long long)std::ceil(std::llround(g_d.inicio / g_d.quadro) / (double)mini) * mini);
    for (int k = 0; i <= fim && k < 4000; i += mini, k++) f(i, px(i * g_d.quadro - g_d.inicio), i % passo == 0);
}

void pintarGrafico() {
    Tela& t = g_graf;
    if (!recursos() || !t.abrir()) return;
    const RECT c = t.dentro(lupa());
    arrumar(c.right, c.bottom);
    if (g_arr.g == kParado) { if (g_livre) faixas(); else enquadrar(false); }
    // Tons da coluna de keyframes do Premiere, contados a partir do fundo em uso.
    int luz = GetRValue(g_fundo) + GetGValue(g_fundo) + GetBValue(g_fundo);
    bool claro = luz > 380;
    int s = claro ? -1 : 1, f = luz < 66 ? 1 : -1;  // fundo quase preto: as linhas clareiam em vez de escurecer
    auto tom = [&](int d) { return cor(clareia(g_fundo, d)); };
    auto risco = tom(15 * f), fraco = tom(claro ? -8 : 7 * f), campo = tom(claro ? -10 : 15 * f), borda = tom(claro ? -30 : 24), cheio = tom(46 * s), sobre = tom(14 * s), apag = tom(38 * s), desl = tom(78 * s);
    auto txt = cor(claro ? RGB(60, 60, 60) : RGB(176, 176, 176)), vivo = cor(claro ? RGB(20, 20, 20) : RGB(224, 224, 224)), fio = cor(claro ? RGB(105, 105, 105) : RGB(141, 141, 141)), dest = cor(g_destaque);
    t.rt->BeginDraw();
    t.rt->Clear(cor(g_fundo));
    bool tem = !g_d.ps.empty();
    int na = quantasAtivas(), ip = principal();
    float larg = (float)c.right;

    if (tem) {
        const RECT& g = g_rGraf;
        t.rt->PushAxisAlignedClip({0, (float)g_rArea.top, larg, (float)g_rArea.bottom}, D2D1_ANTIALIAS_MODE_ALIASED);
        cadaQuadro([&](long long, float x, bool grande) { if (grande) t.linha(std::round(x) + .5f, (float)g_rArea.top, std::round(x) + .5f, (float)g_rArea.bottom, fraco); });
        Prop& p = g_d.ps[ip];
        if (p.tipo < 2) {
            double m = p.tipo ? 100 : 1, a = doN(p, ny(g_rArea.bottom)) * m, b = doN(p, ny(g_rArea.top + 8)) * m, passo = passoDe(b - a, 5);
            for (double v = std::ceil(a / passo) * passo; v <= b; v += passo) {
                float y = std::round(py(p, v / m)) + .5f;
                t.linha(0, y, larg, y, std::fabs(v) < passo * 1e-6 && emVel(p) ? apag : risco);
                t.texto(rotulo(v, passo) + (p.tipo ? L"%" : L""), {0, (int)y - 17, g.left - 12, (int)y - 1}, txt, g_txtD);
            }
        } else for (double n : {0., 1.}) t.linha(0, std::round(pn(n)) + .5f, larg, std::round(pn(n)) + .5f, risco);
        for (int i = 0; i < (int)g_d.ps.size(); i++) if (i != ip && ativa(g_d.ps[i])) pintarProp(t, g_d.ps[i], false, cor(kCores[i % std::size(kCores)]), apag, txt, vivo, dest);
        pintarProp(t, p, true, fio, apag, txt, vivo, dest);
        D2D1_RECT_F r;
        if (caixa(r)) {
            t.rt->DrawRectangle(r, t.tinta(cor(g_destaque, .7f)), 1);
            for (int i = 0; i < 8; i++) if (temCanto(i)) { auto q = canto(r, i); quadrado(t, q.x, q.y, g_sobre == Acerto{kAlcaCaixa, i, 0, 0} ? 4.5f : 3.5f, dest); }
        }
        if (g_arr.g == kLaco && g_arr.mexeu) {
            D2D1_RECT_F q = {std::min(g_arr.em.x, g_arr.ate.x) + .5f, std::min(g_arr.em.y, g_arr.ate.y) + .5f, std::max(g_arr.em.x, g_arr.ate.x) + .5f, std::max(g_arr.em.y, g_arr.ate.y) + .5f};
            t.rt->DrawRectangle(q, t.tinta(vivo), 1);
        }
        t.rt->PopAxisAlignedClip();

        cadaQuadro([&](long long q, float x, bool grande) {
            x = std::round(x) + .5f;
            t.linha(x, (float)g_rTempo.bottom - (grande ? 6 : 4), x, (float)g_rTempo.bottom - 1, fio);
            // Cortado na beirada, o número engana: melhor sem ele.
            if (grande && x >= 30 && x <= larg - 30) t.texto(timecode(q), {(int)x - 45, g_rTempo.top, (int)x + 45, g_rTempo.top + 15}, txt, g_txtC);
        });
        t.linha(0, g_rTempo.bottom - .5f, larg, g_rTempo.bottom - .5f, risco);
        float x = std::round(px(g_d.agulha)) + .5f;
        if (g_d.agulha >= 0 && x >= 0 && x <= larg) {
            float y = (float)g_rTempo.bottom - 11;  // abaixo do timecode, para não cobrir o número
            t.linha(x, y + 11, x, (float)g_rArea.bottom, dest);
            ID2D1PathGeometry* m = nullptr;
            ID2D1GeometrySink* k = nullptr;
            if (SUCCEEDED(g_d2d->CreatePathGeometry(&m)) && SUCCEEDED(m->Open(&k))) {
                D2D1_POINT_2F l[] = {{x + 5.5f, y}, {x + 5.5f, y + 8}, {x + 2.5f, y + 11}, {x - 2.5f, y + 11}, {x - 5.5f, y + 8}};
                k->BeginFigure({x - 5.5f, y}, D2D1_FIGURE_BEGIN_FILLED);
                k->AddLines(l, 5);
                k->EndFigure(D2D1_FIGURE_END_CLOSED);
                if (SUCCEEDED(k->Close())) t.rt->FillGeometry(m, t.tinta(dest));
            }
            solta(k); solta(m);
            if (g_arr.g == kAgulha && p.tipo < 2) {
                bool esq = x > larg - 90;
                int yt = std::clamp((int)py(p, alturaEm(p, g_d.agulha)) - 18, (int)g_rArea.top + 2, (int)g_rArea.bottom - 18), xi = (int)x;
                t.texto(rotulo(alturaEm(p, g_d.agulha) * (p.tipo ? 100 : 1), .1) + (p.tipo ? L"%" : L""), esq ? RECT{xi - 90, yt, xi - 8, yt + 16} : RECT{xi + 9, yt, xi + 90, yt + 16}, dest, esq ? g_txtD : g_txt);
            }
        }
    } else {
        std::string m = !g_ligado ? "Conectando com o Premiere…" : !g_d.aviso.empty() ? g_d.aviso : "Selecione um clipe com dois keyframes ou mais";
        t.texto(largo(m), {10, g_rTempo.top, c.right - 10, g_rArea.bottom}, txt, g_txtC);
    }

    t.linha(0, kBarra - .5f, larg, kBarra - .5f, risco);
    if (g_rNota.bottom) {
        t.linha(0, g_rTempo.top - .5f, larg, g_rTempo.top - .5f, risco);
        t.texto(L"Parent", {8, kBarra, 90, kBarra + kLinhaPai - 1}, txt, g_txt);
        if (g_rNota.right - g_rNota.left > 30) t.texto(g_lig.nota, g_rNota, txt, g_txt);
    }
    float yp = g_rArea.bottom + .5f;
    t.linha(0, yp, larg, yp, risco);
    for (auto& a : g_alvos) {
        bool sob = g_sobre == Acerto{kBotao, a.id, 0, 0}, curva = a.id >= kPreset && a.id < kMais;
        bool doPai = a.id == kAlcaPai || a.id == kListaPai || a.id == kAtualizaPai;
        auto k = (doPai ? !g_lig.ok : !tem && a.id != kRecolher) ? desl : sob ? vivo : txt;
        float x = (float)a.r.left, y = (a.r.top + a.r.bottom) / 2.f, dir = (float)a.r.right;
        if (curva) {
            if (sob && tem) t.caixa(a.r, sobre);
            int i = a.id >= kSalva ? a.id - kSalva : a.id - kPreset;
            miniatura(t, (x + dir) / 2 - 20, a.r.top + 3.f, a.id >= kSalva ? g_salvas[i] : kProntas[i].c, k);
            if (!g_salvas.empty() && a.id == kPreset && x > 30) t.linha(x + .5f, a.r.top + 6.f, x + .5f, a.r.bottom - 6.f, borda);  // antes daqui, as da pessoa
        } else if (a.id >= kNome) {
            t.caixa(a.r, cor(g_fundo), 0);
            t.texto(largo(g_d.ps[a.id - kNome].nome), {a.r.left + 4, a.r.top, a.r.right, a.r.bottom}, sob ? vivo : cor(kCores[(a.id - kNome) % std::size(kCores)]), g_txt);
        } else switch (a.id) {
            case kPropriedade:
                t.caixa(a.r, campo);
                t.borda(a.r, sob && tem ? cheio : borda);
                t.texto(!tem ? fala::em(L"Property", L"Propriedade", L"Propiedad") : largo(g_d.ps[ip].nome) + (na > 1 ? L" +" + std::to_wstring(na - 1) : L""), {a.r.left + 8, a.r.top, a.r.right - 20, a.r.bottom}, tem ? vivo : desl, g_txt);
                t.trilha({{dir - 15, y - 2}, {dir - 11, y + 2}, {dir - 7, y - 2}}, k, 1.4f);
                break;
            case kAlcaPai: case kAtualizaPai:
                if (sob && g_lig.ok) t.borda(a.r, cheio);
                icone(t, a.r, a.id, g_arr.g == kPuxaPai ? dest : k);
                break;
            case kListaPai:
                t.caixa(a.r, campo);
                t.borda(a.r, sob && g_lig.ok ? cheio : borda);
                t.texto(g_lig.pai.empty() ? fala::em(L"None", L"Nenhum", L"Ninguno") : g_lig.nome, {a.r.left + 8, a.r.top, a.r.right - 20, a.r.bottom}, g_lig.ok ? vivo : desl, g_txt);
                t.trilha({{dir - 15, y - 2}, {dir - 11, y + 2}, {dir - 7, y - 2}}, k, 1.4f);
                break;
            case kValor: case kVelocidade: {
                bool lig = (a.id == kVelocidade) == g_velocidade;
                t.caixa(a.r, lig ? cheio : campo);
                if (!lig) t.borda(a.r, sob ? cheio : borda);
                t.texto(a.id == kValor ? fala::em(L"Value", L"Valor", L"Valor") : fala::em(L"Speed", L"Velocidade", L"Velocidad"), a.r, lig ? vivo : k, g_txtC);
                break;
            }
            case kRecolher: {
                bool ab = g_rFaixa.bottom > g_rFaixa.top;
                t.trilha(ab ? std::vector<D2D1_POINT_2F>{{11, y - 2}, {15, y + 2}, {19, y - 2}} : std::vector<D2D1_POINT_2F>{{13, y - 4}, {17, y}, {13, y + 4}}, k, 1.4f);
                if (!ab) t.texto(fala::em(L"Curve presets", L"Curvas prontas", L"Curvas listas"), {26, a.r.top, a.r.right, a.r.bottom}, k, g_txt);
                break;
            }
            case kMais:
                t.linha(x + 6, y, x + 15, y, k, 1.4f);
                t.linha(x + 10.5f, y - 4.5f, x + 10.5f, y + 4.5f, k, 1.4f);
                if (dir - x > 40) t.texto(fala::em(L"Save curve", L"Salvar curva", L"Guardar curva"), {a.r.left + 21, a.r.top, a.r.right, a.r.bottom}, k, g_txt);
                break;
            default: icone(t, a.r, a.id, a.id == kTransformar && g_caixa && tem ? dest : k);
        }
    }
    // Aviso no pé do gráfico, só quando há o que dizer.
    if (auto d = dica(); !d.empty() && g_rArea.bottom - g_rArea.top > 40) {
        int l = std::min(medir(d) + 16, (int)c.right), x = (c.right - l) / 2;
        RECT q = {x, g_rArea.bottom - 25, x + l, g_rArea.bottom - 5};
        t.caixa(q, cor(g_fundo), 3);
        t.texto(d, q, g_erro.empty() ? txt : cor(RGB(255, 120, 110)), g_txtC);
    }
    if (t.rt->EndDraw() == D2DERR_RECREATE_TARGET) { t.fechar(); InvalidateRect(t.h, nullptr, FALSE); }
}

void pintarBotao() {
    Tela& t = g_bot;
    if (!recursos() || !t.abrir()) return;
    RECT c;
    GetClientRect(t.h, &c);
    t.rt->BeginDraw();
    t.rt->Clear(cor(g_fundo));
    std::vector<D2D1_POINT_2F> p;
    double bx[] = {0, .7, .3, 1}, by[] = {0, 0, 1, 1};
    float a = (float)c.right;
    for (int i = 0; i <= 20; i++) p.push_back({(float)(5 * g_e + (a - 10 * g_e) * cub(bx, i / 20.)), (float)(c.bottom - (c.bottom < a ? 4 : 6) * g_e - (a - 12 * g_e) * cub(by, i / 20.))});
    t.trilha(p, cor(g_aberto ? g_destaque : RGB(125, 125, 125)), 1.6f * std::max(1.f, g_e));
    if (t.rt->EndDraw() == D2DERR_RECREATE_TARGET) { t.fechar(); InvalidateRect(t.h, nullptr, FALSE); }
}

// ------------------------------------------------------------------ trava do Transform do Parent

// O Transform que o Parent grava não é para mexer na mão: uma mudança ali solta o clipe do
// pai sem aviso. Enquanto o vínculo existe, uma faixa marca o efeito e os cliques nele não
// chegam ao Premiere. Quem diz qual é o Transform é o agente ("o 2º de 3 com este nome").
// livres: as linhas do obturador, que o Parent nem lê nem grava. Essas a pessoa muda à vontade.
struct Faixinha { int topo = 0, alt = 0; };
struct Efeito { std::string nome; int topo, alt; Faixinha livres[2]; int coluna = 0; Faixinha ancora; };
struct Lista { HWND pai = nullptr; void *este = nullptr, *vt = nullptr; RECT r{}; int rolou = 0; std::vector<Efeito> es; };
Lista g_lista;
Tela g_faixa;
std::string g_movimento;          // como o efeito Motion se chama neste idioma. Quem diz é o agente
bool g_comAncora = true;          // a opção "Grade de âncora"
bool g_travar = true, g_faixaSobre = false;
ULONGLONG g_barrou = 0;           // um clique foi barrado: a faixa explica por uns segundos
UINT g_segura = 0;                // o botão que desceu barrado: a subida dele também não passa
Faixinha g_livres[2];
int g_coluna = 0;                 // onde começam os valores, na lista
RECT g_rPreso{}, g_rSoltar{};     // o efeito inteiro, na janela do painel; o botão, na faixa
int g_yCabeca = 0;
constexpr int kLinhaEfeito = 20, kSeta = 18;

bool legivel(const void* p, size_t n);
double brilho(COLORREF c);
std::wstring classeDe(const wchar_t* base);
HINSTANCE eu();
void mandar(const std::string& l);
// O programa ou uma DLL da pasta dele: até o 26.2 o Premiere é feito de centenas de DLLs.
bool doPremiere(const void* p) {
    static std::mutex m;
    static std::vector<std::pair<uintptr_t, size_t>> sim;
    std::lock_guard g(m);
    for (auto& [b, n] : sim) if ((uintptr_t)p - b < n) return true;
    HMODULE h = nullptr;
    wchar_t a[1024], e[1024];
    if (!GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)p, &h)) return false;
    DWORD na = GetModuleFileNameW(h, a, 1024), ne = GetModuleFileNameW(nullptr, e, 1024);
    if (!na || !ne || na >= 1024 || ne >= 1024) return false;
    size_t pasta = std::wstring(e).rfind(L'\\') + 1;
    if (_wcsnicmp(a, e, pasta) || std::wstring(a).rfind(L'\\') + 1 != pasta) return false;
    sim.push_back({(uintptr_t)h, ((IMAGE_NT_HEADERS*)((char*)h + ((IMAGE_DOS_HEADER*)h)->e_lfanew))->OptionalHeader.SizeOfImage});
    return true;
}
// Onde cada coisa fica nos objetos da lista. Os números daqui são os do Premiere de um arquivo só (26.3 em diante).
struct Forma {
    int efeitos = 0x90, filhos = 0x38, topo = 0x70, naoVale = 0x85, rolou = 0x9c, caixa = 0x4f0, altura = 3, desenha = 29;
    void* (*lugar)(const void*, int*) = nullptr;         // o tamanho de um sub-painel, quando o Premiere tem função para isso
    void* (*lugarCaixa)(const void*, int*) = nullptr;    // o mesmo, para a caixinha
    int provaEm = -1; void* prova = nullptr;             // a função que só a linha de caixinha tem, e a posição dela na tabela
} g_forma;
using Achar = void* (*)(const char*, unsigned, unsigned);
// No Premiere de um arquivo só, a função que mostra a linha da caixinha (Show@CheckboxParameter) traz escrito onde o controle está
// guardado. Esse campo anda sozinho de uma versão para outra (0x4c8 no 25.5, 0x4f0 no 26.5), e o código é o mesmo do 25.5 ao 27.0.1.
// Código que não for esse: não se sabe onde está, e o efeito fica sem a coluna dos valores.
void acharCaixa(Achar achar, Forma& f) {
    static const short codigo[] = {0x40, 0x53, 0x48, 0x83, 0xec, 0x20, 0x48, 0x8b, 0xd9, 0xe8, -1, -1, -1, -1, 0x48, 0x8b, 0x8b, -1, -1, -1, -1,
                                   0xb2, 0x01, 0x48, 0x8b, 0x01, 0x48, 0x83, 0xc4, 0x20, 0x5b, 0x48, 0xff, 0x60, 0x50};
    f.caixa = 0;
    for (const int i : {6, 5, 7, 4, 8}) {  // a 6 primeiro: na primeira vez o motor lê o programa inteiro para cada uma
        auto* p = (const unsigned char*)achar("CheckboxParameter@HSL@@", 0, i);
        if (!p || !std::equal(std::begin(codigo), std::end(codigo), p, [](short a, unsigned char b) { return a < 0 || a == b; })) continue;
        int v;
        memcpy(&v, p + 17, 4);
        if (v <= 0 || v >= 0x2000) continue;
        f.caixa = v; f.provaEm = i; f.prova = (void*)p;
        return;
    }
}
std::atomic<bool> g_largas{false};
// No Premiere feito de DLLs as funções que tocam cada campo têm nome: o lugar do campo é lido
// na instrução delas, e assim vale também para a versão que não se tem aqui para medir.
bool lerForma(Achar achar) {
    HMODULE efeitos = GetModuleHandleW(L"HandlerEffectControls.dll"), lista = GetModuleHandleW(L"HSL.dll"), janelas = GetModuleHandleW(L"UIFramework.dll");
    if (!efeitos && !lista) { g_forma.lugar = lugar::achar(achar); acharCaixa(achar, g_forma); return true; }
    if (!efeitos || !lista || !janelas) return false;
    auto campo = [](HMODULE m, const char* nome, std::initializer_list<int> abre, int bytes) {
        auto* p = (const unsigned char*)GetProcAddress(m, nome);
        // A instrução pode vir depois de outras: procura só no começo da função. Dois 0xcc seguidos: ela acabou, e o resto é de outra.
        for (int i = 0; p && i < 64 && (p[i] != 0xcc || p[i + 1] != 0xcc); i++) {
            if (!std::equal(abre.begin(), abre.end(), p + i, [](int a, unsigned char b) { return a == b; })) continue;
            int v = 0;
            memcpy(&v, p + i + abre.size(), bytes);
            return v > 0 && v < 0x2000 ? v : 0;
        }
        return 0;
    };
    // No 25.5.0 a HandlerEffectControls.dll só exporta uma função (198 no 24.0), e a lista não se acha mais pelo nome. A base dela, na
    // UIFramework.dll, segue com nome e com a tabela à mostra: a posição de uma função lá é a mesma em quem herda. Duas iguais: não se sabe qual.
    auto naBase = [&](const char* nome) {
        void **t = (void**)GetProcAddress(janelas, "??_7SubView@UIF@@6BCommander@1@@"), *q = (void*)GetProcAddress(janelas, nome);
        int r = -1;
        for (int i = 0; t && q && i < 36; i++) if (t[i] == q) { if (r >= 0) return -1; r = i; }
        return r;
    };
    // Quem não tem a função própria traz ali um salto (jmp [..]) para a da base, e esse serve a todos os painéis: não se pode interceptar.
    auto propria = [&](const char* classe, int i) -> void* {
        auto* p = i < 0 ? nullptr : (unsigned char*)achar(classe, 8, i);
        return p && !(p[0] == 0xff && p[1] == 0x25) ? p : nullptr;
    };
    constexpr const char *kLista = "EffectControlsListView@HandlerEffectControls@@", *kArea = "EffectControlsKeyframeView@HandlerEffectControls@@";
    Forma f;
    f.efeitos = campo(efeitos, "?GetEffectItems@EffectControlsListView@HandlerEffectControls@@QEBAAEBVEffectItemList@HSL@@XZ", {0x48, 0x8d, 0x81}, 4) - 8;
    // O 2020 não tem essa função. Lá quem percorre a lista, ao mudar o tamanho do painel, pega o começo e compara com o fim, que é o vizinho.
    if (const char* n = "?SetBoundsSelf@EffectControlsListView@HandlerEffectControls@@UEAAXAEBV?$RectT@H@geom@dvacore@@@Z"; f.efeitos <= 0) {
        const int ini = campo(efeitos, n, {0x48, 0x8b, 0x59}, 1), fim = campo(efeitos, n, {0x48, 0x3b, 0x59}, 1);
        f.efeitos = fim == ini + 8 ? ini : 0;
    }
    // O 2025 pergunta à lista onde ela começa e onde acaba, uma chamada logo depois da outra. Só vale se for o mesmo campo nas duas.
    if (f.efeitos <= 0) if (auto* p = (const unsigned char*)propria(kLista, naBase("?SetBoundsSelf@SubView@UIF@@MEAAXAEBV?$RectT@H@geom@dvacore@@@Z"))) {
        int ini = 0, fim = 0;
        for (int i = 0; i < 96 && !fim; i++) {
            if (p[i] == 0x48 && p[i + 1] == 0x83 && p[i + 2] == 0xe9 && p[i + 4] == 0xff && p[i + 5] == 0x15) ini = -(signed char)p[i + 3];  // sub rcx,-N ; call
            if (p[i] == 0x48 && p[i + 1] == 0x81 && p[i + 2] == 0xc1 && p[i + 7] == 0xff && p[i + 8] == 0x15) memcpy(&ini, p + i + 3, 4);     // add rcx,N ; call
            if ((p[i] & 0xfe) == 0x48 && p[i + 1] == 0x8d && (p[i + 2] & 0xf8) == 0x88 && p[i + 7] == 0xff && p[i + 8] == 0x15) memcpy(&fim, p + i + 3, 4);  // lea rcx,[lista+N] ; call
        }
        f.efeitos = ini == fim && fim > 0 && fim < 0x2000 ? fim : 0;
    }
    f.filhos = campo(lista, "?AddItem@EffectItem@HSL@@QEAAXV?$shared_ptr@VEffectItem@HSL@@@std@@@Z", {0x48, 0x83, 0xc1}, 1);
    if (!f.filhos) f.filhos = campo(lista, "?AddItem@EffectItem@HSL@@QEAAXV?$shared_ptr@VEffectItem@HSL@@@boost@@@Z", {0x48, 0x83, 0xc1}, 1);  // 2020
    if (const char* n = "?AddItem@EffectItem@HSL@@QEAAXV?$shared_ptr@VEffectItem@HSL@@@std@@@Z"; !f.filhos) {  // 2025: compara o fim com a sobra, os dois vizinhos do começo
        const int fim = campo(lista, n, {0x48, 0x8b, 0x51}, 1), cabe = campo(lista, n, {0x48, 0x3b, 0x51}, 1);
        f.filhos = fim > 8 && cabe == fim + 8 ? fim - 8 : 0;
    }
    f.topo = campo(lista, "?Top@EffectItem@HSL@@UEBAHXZ", {0x8b, 0x41}, 1);
    f.naoVale = campo(lista, "?IsSetAside@EffectItem@HSL@@QEBA_NXZ", {0x0f, 0xb6, 0x81}, 4);
    if (!f.naoVale) f.naoVale = campo(lista, "?IsSetAside@EffectItem@HSL@@QEBA_NXZ", {0x0f, 0xb6, 0x41}, 1);  // 2025: o campo está mais perto do começo
    f.rolou = campo(lista, "?SetViewTopAndBottom@EffectItem@HSL@@UEAAXHH@Z", {0x89, 0x91}, 4);
    f.caixa = campo(lista, "?GetControlValue@CheckboxParameter@HSL@@QEBA_NXZ", {0x48, 0x8b, 0x89}, 4);
    f.lugar = (decltype(f.lugar))(void*)GetProcAddress(janelas, "?GetBounds@SubView@UIF@@UEBA?AV?$RectT@H@geom@dvacore@@XZ");
    // A GetBounds de um controle só dá o tamanho, com o canto em 0. Quem diz onde ele está na linha é esta, apesar do nome.
    f.lugarCaixa = (decltype(f.lugar))(void*)GetProcAddress(janelas, "?ClientRect@ControlView@UIF@@UEBA?AV?$RectT@H@geom@dvacore@@XZ");
    auto indice = [&](const char* classe, int base, std::initializer_list<int> onde, HMODULE m, const char* nome) {
        void* f = (void*)GetProcAddress(m, nome);
        for (int i : onde) if (f && achar(classe, base, i) == f) return i;
        return -1;
    };
    f.altura = indice("EffectItem@HSL@@", 0, {4, 3, 5, 2}, lista, "?Height@EffectItem@HSL@@UEBAIXZ");
    f.desenha = indice(kLista, 8, {28, 29, 27, 30, 32, 31, 33}, efeitos, "?PaintSelf@EffectControlsListView@HandlerEffectControls@@UEAAXAEAVDC@UIF@@@Z");
    if (f.desenha < 0) if (const int i = naBase("?PaintSelf@SubView@UIF@@MEAAXAEAVDC@2@@Z"); propria(kLista, i) && propria(kArea, i)) f.desenha = i;
    if (f.desenha < 0 || !f.lugar) return false;
    // Sem um dos outros, a lista não é lida: o gráfico vale, e só a trava do Parent fica de fora.
    if (f.efeitos <= 0 || !f.filhos || f.topo < 0x40 || !f.naoVale || !f.rolou || !f.caixa || f.altura < 0) f.altura = -1;
    else if (!f.lugarCaixa) f.caixa = 0;  // só a coluna dos valores se perde: a trava continua
    else { f.provaEm = f.altura; f.prova = achar("CheckboxParameter@HSL@@", 0, f.altura); }  // a altura da caixinha é só dela, do 14.9 ao 25.5
    g_forma = f;
    // A letra do nome: quem desfaz o item deixa o nome vazio, e nele cabem 7 só se for larga. Sem isto, num Premiere em português, em que
    // nenhum efeito tem nome tão curto, a letra larga não se mostrava e os nomes saíam errados.
    if (auto* p = (const unsigned char*)GetProcAddress(lista, "??1EffectItem@HSL@@UEAA@XZ"))
        for (int i = 0; i < 0x200; i++) if (p[i] == 0xc7 && (p[i + 1] & 0xf8) == 0x40 && p[i + 2] == f.topo - 8 && !memcmp(p + i + 3, "\7\0\0", 4)) { g_largas = true; break; }
    return true;
}
// O nome do efeito, que fica logo antes do topo. É largo no Premiere feito de DLLs, e UTF-8 depois.
bool nomeDe(char* f, std::string& nome) {
    char* s = f + g_forma.topo - 0x20;
    size_t n = *(size_t*)(s + 0x10), cabe = *(size_t*)(s + 0x18);
    if (cabe == 7) g_largas = true;  // 7 letras dentro do próprio objeto só cabem assim se cada uma tem dois bytes
    const int letra = g_largas ? 2 : 1;
    const char* t = cabe * letra < 16 ? s : *(char**)s;
    if (n > cabe || n > 400 || !legivel(t, (n + 1) * letra)) return false;
    nome = g_largas ? estreito(std::wstring((const wchar_t*)t, n)) : std::string(t, n);
    while (!nome.empty() && nome.back() == ' ') nome.pop_back();
    return true;
}
// Onde começa a coluna dos valores: é o lugar da caixinha desta linha. 0: a linha não é uma caixinha, ou não se sabe.
// A conferência vem sempre antes da conta, cada uma na sua linha. Somar a um ponteiro que pode ser nulo, mesmo só para perguntar se dá para
// ler, deixa o compilador concluir que ele nunca é nulo e APAGAR a conferência de cima. O mod caía aqui
// dentro a cada desenho da lista. Visto no 26.3.2 (01/01/2027): todo clipe ganha ali o grupo "Máscaras não atribuídas", com 12 linhas como o
// Transform, e a 10ª não é uma caixinha. Bastava clicar num clipe.
float colunaDe(const Forma& fo, char* linha) {
    if (!fo.caixa || !fo.prova || !legivel(linha, 8)) return 0;
    void** vt = *(void***)linha;
    if (!doPremiere(vt) || vt[fo.provaEm] != fo.prova || !legivel(linha, fo.caixa + 8)) return 0;
    char* cx = *(char**)(linha + fo.caixa);
    if (!legivel(cx, 0x50) || !doPremiere(*(void**)cx)) return 0;
    int x[4] = {};
    if (fo.lugarCaixa) { fo.lugarCaixa(cx, x); return (float)x[0]; }
    char* no = *(char**)(cx + 0x48);
    if (!legivel(no, 0x40)) return 0;
    if (fo.lugar) { fo.lugar(cx + 8, x); return (float)x[0]; }
    return legivel(no + lugar::kAntes, 4) ? *(float*)(no + lugar::kAntes) : 0;
}
// Os efeitos na lista do Premiere, durante o desenho dela. Se algo não tiver a cara
// esperada (outra versão), fica sem trava, e nada mais muda.
bool lerLista(void* este, Lista& l) {
    const Forma& fo = g_forma;
    if (fo.altura < 0) return false;
    char* v = (char*)este + fo.efeitos;
    if (!legivel(v, 16)) return false;
    char *a = *(char**)v, *b = *(char**)(v + 8);
    if (a == b) return true;
    if (b < a || (b - a) % 16 || b - a > 16 * 500 || !legivel(a, b - a)) return false;
    for (; a < b; a += 16) {
        char* f = *(char**)a;
        if (!legivel(f, fo.rolou + 12)) return false;
        void** vt = *(void***)f;
        std::string nome;
        if (!doPremiere(vt) || !doPremiere(vt[fo.altura]) || !nomeDe(f, nome)) return false;
        l.rolou = naTela(*(int*)(f + fo.rolou));
        l.es.push_back({nome, naTela(*(int*)(f + fo.topo)), naTela(((int (*)(void*))vt[fo.altura])(f)), {}, 0});
        // Os parâmetros, na ordem do efeito. No Transform são 12: o 9 é a caixinha "Use
        // Composition's Shutter Angle" e o 10 é o Shutter Angle.
        char *pa = *(char**)(f + fo.filhos), *pb = *(char**)(f + fo.filhos + 8);
        // No Motion, o 3 é a caixinha "Uniform Scale" e o 5 é a âncora.
        const bool motion = !g_movimento.empty() && nome == g_movimento && pb - pa >= 16 * 6 && pb - pa <= 16 * 24;
        if (!f[fo.naoVale + 8] || (!motion && pb - pa != 16 * 12) || !legivel(pa, pb - pa)) continue;
        // A coluna dos valores é onde está a caixinha.
        const float col = colunaDe(fo, *(char**)(pa + 16 * (motion ? 3 : 9)));
        if (!(col >= 80 && col <= 2000)) continue;
        l.es.back().coluna = naTela((int)col);
        auto linha = [&](int i) -> Faixinha {
            char* q = *(char**)(pa + 16 * i);
            if (!legivel(q, fo.rolou + 12) || q[fo.naoVale]) return {};
            void** qt = *(void***)q;
            return doPremiere(qt) && doPremiere(qt[fo.altura]) ? Faixinha{naTela(*(int*)(q + fo.topo)), naTela(((int (*)(void*))qt[fo.altura])(q))} : Faixinha{};
        };
        if (motion) l.es.back().ancora = linha(5);
        else for (int i = 0; i < 2; i++) l.es.back().livres[i] = linha(9 + i);
    }
    return true;
}

// Onde está o Transform preso agora. Vazio se não há nada a travar.
void acharPreso() {
    RECT& r = g_lista.r;
    g_rPreso = {};
    if (!g_travar || !g_lig.ok || g_lig.pai.empty() || g_lig.pai == "-" || g_lig.qual < 0 || !g_lista.pai || (g_inteiro && g_aberto && g_vale)) return;
    int n = 0;
    const Efeito* e = nullptr;
    for (auto& x : g_lista.es) if (x.nome == g_lig.efeito && n++ == g_lig.qual) e = &x;
    // Contas diferentes: a lista na tela ainda é de outro clipe. Melhor não travar do que errar.
    if (!e || n != g_lig.iguais) return;
    g_yCabeca = r.top + e->topo - g_lista.rolou;
    RECT p = {r.left, std::max(r.top, (LONG)g_yCabeca), std::max(r.right, g_vale ? g_area.right : 0L), std::min(r.bottom, (LONG)(g_yCabeca + e->alt))};
    if (p.bottom > p.top) g_rPreso = p;
    g_coluna = e->coluna;
    for (int i = 0; i < 2; i++) g_livres[i] = {(int)r.top + e->livres[i].topo - g_lista.rolou, e->livres[i].alt};
}
bool presoEm(POINT p) {
    if (!PtInRect(&g_rPreso, p)) return false;
    // Nas linhas do obturador passam só os controles. O nome e os vãos pegam o efeito
    // inteiro: um arraste ali muda ele de lugar na pilha, e Delete o apaga.
    int x = p.x - g_lista.r.left, larg = g_lista.r.right - g_lista.r.left;
    for (int i = 0; i < 2; i++) {
        auto& l = g_livres[i];
        if (p.y < l.topo || p.y >= l.topo + l.alt) continue;
        if (x < naTela(52) || x >= larg - naTela(112)) return false;  // setinha e cronômetro; botões e keyframes
        return !(x >= g_coluna - naTela(4) && (p.y >= l.topo + naTela(kLinhaEfeito) + 1 || x < g_coluna + naTela(i ? 62 : 166)));
    }
    return true;
}

std::wstring caber(std::wstring s, int w) {
    if (medir(s) <= w) return s;
    while (!s.empty() && medir(s + L"…") > w) s.pop_back();
    return s + L"…";
}
void pintarFaixa() {
    Tela& t = g_faixa;
    if (!recursos() || !t.abrir()) return;
    const RECT c = t.dentro(lupa());
    bool diz = GetTickCount64() - g_barrou < 4000;
    int d = brilho(g_fundo) < .2 ? 1 : -1;
    COLORREF tinta = d > 0 ? RGB(205, 205, 205) : RGB(50, 50, 50);
    t.rt->BeginDraw();
    t.rt->Clear(cor(clareia(g_fundo, 14 * d)));
    t.rt->FillRectangle({0, 0, 2, (float)c.bottom}, t.tinta(cor(g_destaque)));
    // O cadeado.
    float y = c.bottom / 2.f, x = 9;
    t.rt->FillRectangle({x, y - 1, x + 9, y + 5}, t.tinta(cor(diz ? g_destaque : tinta)));
    t.rt->DrawRoundedRectangle({{x + 2, y - 5, x + 7, y + 3}, 2.5f, 2.5f}, t.tinta(cor(diz ? g_destaque : tinta)), 1.4f);
    int w = medir(fala::em(L"Release", L"Soltar", L"Soltar")) + 14;
    g_rSoltar = {std::max(24L, c.right - w - 2), 1, c.right - 2, c.bottom - 1};
    if (g_faixaSobre) t.caixa(g_rSoltar, cor(clareia(g_fundo, 34 * d)), 3);
    t.texto(fala::em(L"Release", L"Soltar", L"Soltar"), g_rSoltar, cor(g_faixaSobre ? (d > 0 ? RGB(255, 255, 255) : RGB(0, 0, 0)) : g_destaque), g_txtC);
    RECT rt = {25, 0, g_rSoltar.left - 6, c.bottom};
    std::wstring s = diz ? fala::em(L"Locked to its Parent. Release it to edit", L"Preso ao Parent. Solte para mexer", L"Unido a su Parent. Suéltalo para editar") : largo(g_lig.efeito) + fala::em(L" locked to ", L" preso a ", L" unido a ") + g_lig.nome;
    t.texto(caber(s, rt.right - rt.left), rt, cor(diz ? g_destaque : tinta), g_txt);
    if (t.rt->EndDraw() == D2DERR_RECREATE_TARGET) { t.fechar(); InvalidateRect(t.h, nullptr, FALSE); }
}
void porAncora();
void porFaixa() {
    porAncora();
    acharPreso();
    bool ha = g_rPreso.bottom > g_rPreso.top;
    if (!ha) { if (g_faixa.h && IsWindowVisible(g_faixa.h)) ShowWindow(g_faixa.h, SW_HIDE); return; }
    if (g_faixa.h && GetParent(g_faixa.h) != g_lista.pai) DestroyWindow(g_faixa.h);
    if (!g_faixa.h) g_faixa.h = CreateWindowExW(WS_EX_NOACTIVATE, classeDe(L"ThCurvasPreso").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 10, 10, g_lista.pai, nullptr, eu(), nullptr);
    if (!g_faixa.h) return;
    // Rolou e o cabeçalho saiu de vista: a faixa fica no alto do que ainda aparece do efeito.
    int y = std::max((LONG)g_yCabeca, g_lista.r.top), x = g_rPreso.left + naTela(kSeta), a = std::min<int>(naTela(kLinhaEfeito), g_rPreso.bottom - y);
    int w = g_lista.r.right - x - 2;
    if (w < 60 || a < 8) { ShowWindow(g_faixa.h, SW_HIDE); return; }
    SetWindowPos(g_faixa.h, HWND_TOP, x, y, w, a, SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW);
    InvalidateRect(g_faixa.h, nullptr, FALSE);
}
void barrar() {
    g_barrou = GetTickCount64();
    if (g_ctl) SetTimer(g_ctl, kRelogioFaixa, 4100, nullptr);
    if (g_faixa.h) InvalidateRect(g_faixa.h, nullptr, FALSE);
}
// Clicou no efeito preso e apertou Delete: o clique não selecionou nada, então a tecla
// apagaria o clipe da timeline.
bool barraTecla(const MSG& m) {
    if (m.message != WM_KEYDOWN || (m.wParam != VK_DELETE && m.wParam != VK_BACK) || !g_barrou || GetTickCount64() - g_barrou > 4000 || !g_lista.pai) return false;
    POINT p;
    if (!GetCursorPos(&p) || !ScreenToClient(g_lista.pai, &p) || !presoEm(p)) return false;
    barrar();
    return true;
}
// Um evento do mouse a caminho do Premiere. Verdadeiro se é para sumir com ele.
bool barraMouse(const MSG& m) {
    if (m.message < WM_MOUSEFIRST || m.message > WM_MOUSELAST || !g_lista.pai || m.hwnd != g_lista.pai) return false;
    UINT desce = m.message == WM_LBUTTONDOWN || m.message == WM_LBUTTONDBLCLK ? WM_LBUTTONUP : m.message == WM_RBUTTONDOWN || m.message == WM_RBUTTONDBLCLK ? WM_RBUTTONUP : m.message == WM_MBUTTONDOWN || m.message == WM_MBUTTONDBLCLK ? WM_MBUTTONUP : 0;
    if (g_segura && m.message == g_segura) { g_segura = 0; return true; }
    // A subida pode ter caído em outra janela. Guardada, ela sumiria com a do próximo clique, e o Premiere ficaria arrastando sem fim.
    if (desce == g_segura) g_segura = 0;
    POINT p = {GET_X_LPARAM(m.lParam), GET_Y_LPARAM(m.lParam)};
    if (!presoEm(p)) return false;
    // A setinha que recolhe o efeito continua valendo.
    if (p.x < g_rPreso.left + naTela(kSeta) && p.y >= g_yCabeca && p.y < g_yCabeca + naTela(kLinhaEfeito)) return false;
    if (desce) { g_segura = desce; barrar(); return true; }
    // Parado por cima: sem a mãozinha de arrastar valor. Arraste que veio de fora segue normal.
    if (m.message == WM_MOUSEMOVE && !(m.wParam & (MK_LBUTTON | MK_RBUTTON | MK_MBUTTON))) { SetCursor(LoadCursorW(nullptr, IDC_NO)); return true; }
    return false;
}

// ------------------------------------------------------------------ aviso de clipe vinculado que saiu da timeline

// Embaixo, sobre a janela do Premiere, sem tirar o foco dela: a tecla seguinte continua indo para a timeline.
Tela g_aviso;
enum { kSemBotao, kBotaoDesfazer, kBotaoReligar };
enum { kInfo, kBom, kAtencao, kErro };
struct { int n = 0, sobre = 0, volta = 0; std::wstring titulo, detalhe; RECT botao{}, fecha{}; int tipo = kInfo, x = 0, y = 0; ULONGLONG nasceu = 0; bool redondo = false; float e = 1; } g_diz;  // e: a janela pode estar em outro monitor
constexpr UINT_PTR kEntrar = 1;
constexpr int kTextoAviso = 44;  // onde o texto começa, depois do ícone
std::wstring botaoAviso() { return g_diz.volta == kBotaoReligar ? fala::em(L"Resume", L"Religar", L"Reactivar") : fala::em(L"Undo", L"Desfazer", L"Deshacer"); }
// O texto do aviso: título mais forte, detalhe em até duas linhas. larg 0: numa linha só, para medir.
IDWriteTextLayout* textoAviso(const std::wstring& t, bool titulo, float larg) {
    IDWriteTextFormat* f = nullptr; IDWriteTextLayout* l = nullptr;
    if (!g_dw || FAILED(g_dw->CreateTextFormat(L"Segoe UI", nullptr, titulo ? DWRITE_FONT_WEIGHT_SEMI_BOLD : DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL, titulo ? 13.f : 12.f, L"", &f))) return nullptr;
    f->SetWordWrapping(larg > 0 ? DWRITE_WORD_WRAPPING_WRAP : DWRITE_WORD_WRAPPING_NO_WRAP);
    f->SetLineSpacing(DWRITE_LINE_SPACING_METHOD_UNIFORM, titulo ? 18.f : 17.f, titulo ? 14.f : 13.f);
    if (SUCCEEDED(g_dw->CreateTextLayout(t.c_str(), (UINT32)t.size(), f, larg > 0 ? larg : 4000, 36, &l))) {
        DWRITE_TRIMMING c = {DWRITE_TRIMMING_GRANULARITY_CHARACTER, 0, 0}; IDWriteInlineObject* p = nullptr;
        if (SUCCEEDED(g_dw->CreateEllipsisTrimmingSign(f, &p))) l->SetTrimming(&c, p);
        solta(p);
    }
    solta(f);
    return l;
}
SIZE medirAviso(const std::wstring& t, bool titulo, float larg) {
    SIZE r = {}; DWRITE_TEXT_METRICS m{};
    if (t.empty()) return r;
    if (auto* l = textoAviso(t, titulo, larg)) { l->GetMetrics(&m); r = {(LONG)std::ceil(m.width) + 1, (LONG)std::min<UINT32>(2, m.lineCount) * (titulo ? 18 : 17)}; solta(l); }
    return r;
}
void fecharAviso() { if (g_ctl) KillTimer(g_ctl, kRelogioAviso); if (g_aviso.h) DestroyWindow(g_aviso.h); }
// A maior janela solta desta thread: a principal, mesmo com o Effect Controls escondido ou o Premiere em segundo plano.
HWND janelaMaior() {
    struct Achado { HWND h = nullptr; long long a = 0; } m;
    EnumThreadWindows(GetCurrentThreadId(), [](HWND h, LPARAM l) -> BOOL {
        auto& m = *(Achado*)l;
        RECT r;
        if (!IsWindowVisible(h) || IsIconic(h) || GetWindow(h, GW_OWNER) || !GetWindowRect(h, &r)) return TRUE;
        long long a = (long long)(r.right - r.left) * (r.bottom - r.top);
        if (a > m.a) m = {h, a};
        return TRUE;
    }, (LPARAM)&m);
    return m.h;
}
// Cantos redondos e sombra do Windows 11. Falso no 10: aí o aviso fica reto, com a borda desenhada.
bool arredondar(HWND h, COLORREF borda) {
    static auto f = (HRESULT(WINAPI*)(HWND, DWORD, LPCVOID, DWORD))GetProcAddress(LoadLibraryExW(L"dwmapi.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32), "DwmSetWindowAttribute");
    int redondo = 2;
    if (!f || FAILED(f(h, 33, &redondo, sizeof redondo))) return false;
    f(h, 34, &borda, sizeof borda);
    return true;
}
// Sobe e aparece em 160 ms, se o Windows estiver com as animações ligadas.
void entrarAviso() {
    float k = std::min(1.f, (GetTickCount64() - g_diz.nasceu) / 160.f), q = 1 - (1 - k) * (1 - k) * (1 - k);
    SetLayeredWindowAttributes(g_aviso.h, 0, (BYTE)std::lround(255 * q), LWA_ALPHA);
    SetWindowPos(g_aviso.h, nullptr, g_diz.x, g_diz.y + (int)std::lround(10 * (1 - q)), 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
    if (k >= 1) KillTimer(g_aviso.h, kEntrar);
}
void abrirAviso(int n, int volta, const std::wstring& titulo, const std::wstring& detalhe, int tipo = -1) {
    fecharAviso();
    // Clicar num painel solto traz ele para a frente: vale a janela que a pessoa está usando.
    HWND dono = GetForegroundWindow();
    if (!dono || GetWindowThreadProcessId(dono, nullptr) != GetCurrentThreadId()) dono = janelaMaior();
    RECT r;
    if (!n || !dono || !recursos() || !GetWindowRect(dono, &r)) return;
    g_diz = {n, 0, volta, titulo, detalhe, {}, {}, tipo < 0 ? (volta ? kAtencao : kInfo) : tipo};
    const float e = g_diz.e = std::max(1.f, (float)(GetDpiForWindow(dono) / 96.));
    const int b = volta ? medir(botaoAviso()) + 28 : 0, lado = kTextoAviso + (b ? b + 14 : 6) + 44, teto = std::max(300, std::min(520, (int)((r.right - r.left) / e) - 40));
    const int w = std::clamp((int)std::max(medirAviso(titulo, true, 0).cx, medirAviso(detalhe, false, 0).cx) + lado, 260, teto), cabe = w - lado;
    const int at = medirAviso(titulo, true, cabe).cy, ad = medirAviso(detalhe, false, cabe).cy, a = std::max(52, 28 + at + (ad ? ad + 2 : 0));
    g_diz.fecha = {w - 38, a / 2 - 14, w - 10, a / 2 + 14};
    g_diz.botao = {w - 44 - b, a / 2 - 14, w - 44, a / 2 + 14};
    const int naTelaL = (int)std::lround(w * e), naTelaA = (int)std::lround(a * e);  // na tela
    g_diz.x = (r.left + r.right - naTelaL) / 2; g_diz.y = r.bottom - naTelaA - (int)std::lround(46 * e);
    BOOL anima = TRUE;
    SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &anima, 0);
    g_diz.nasceu = anima ? GetTickCount64() : 0;
    g_aviso.h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_LAYERED, classeDe(L"ThCurvasAviso").c_str(), L"", WS_POPUP, g_diz.x, g_diz.y, naTelaL, naTelaA, dono, nullptr, eu(), nullptr);
    if (!g_aviso.h) return;
    g_diz.redondo = arredondar(g_aviso.h, clareia(g_fundo, brilho(g_fundo) < .2 ? 44 : -44));
    entrarAviso();
    ShowWindow(g_aviso.h, SW_SHOWNOACTIVATE);
    if (anima) SetTimer(g_aviso.h, kEntrar, 15, nullptr);
    if (g_ctl) SetTimer(g_ctl, kRelogioAviso, 12000, nullptr);
}
void pintarAviso() {
    Tela& t = g_aviso;
    if (!recursos() || !t.abrir()) return;
    const RECT c = t.dentro(g_diz.e);
    int d = brilho(g_fundo) < .2 ? 1 : -1;
    auto vivo = cor(d > 0 ? RGB(240, 240, 240) : RGB(20, 20, 20)), txt = cor(d > 0 ? RGB(175, 175, 175) : RGB(80, 80, 80));
    t.rt->BeginDraw();
    t.rt->Clear(cor(clareia(g_fundo, 14 * d)));
    if (!g_diz.redondo) t.borda(c, cor(clareia(g_fundo, 44 * d)), 0);
    // O ícone diz o tipo antes de ler: feito, atenção, erro ou só um recado.
    const D2D1_COLOR_F tom = cor(g_diz.tipo == kBom ? (d > 0 ? RGB(98, 196, 128) : RGB(28, 128, 62)) : g_diz.tipo == kAtencao ? (d > 0 ? RGB(240, 184, 76) : RGB(158, 98, 0)) : g_diz.tipo == kErro ? (d > 0 ? RGB(240, 112, 108) : RGB(190, 40, 40)) : (d > 0 ? RGB(175, 175, 175) : RGB(80, 80, 80)));  // o destaque pode ser vermelho, e pareceria erro
    const int dir = (g_diz.volta ? g_diz.botao.left - 14 : g_diz.fecha.left - 6);
    const float cabe = float(dir - kTextoAviso), alt = (float)medirAviso(g_diz.titulo, true, cabe).cy, ad = (float)medirAviso(g_diz.detalhe, false, cabe).cy, y0 = std::floor((c.bottom - alt - (ad ? ad + 2 : 0)) / 2.f);
    const float ix = 24, iy = y0 + 9;
    if (g_diz.tipo == kAtencao) { t.trilha({{ix, iy - 7}, {ix + 8, iy + 6.5f}, {ix - 8, iy + 6.5f}, {ix, iy - 7}, {ix + 8, iy + 6.5f}}, tom, 1.5f); t.linha(ix, iy - 2, ix, iy + 2, tom, 1.5f); t.linha(ix, iy + 3.6f, ix, iy + 5, tom, 1.5f); }
    else {
        t.rt->DrawEllipse({{ix, iy}, 7.5f, 7.5f}, t.tinta(tom), 1.5f);
        if (g_diz.tipo == kBom) t.trilha({{ix - 3.4f, iy + .2f}, {ix - 1, iy + 2.7f}, {ix + 3.5f, iy - 2.4f}}, tom, 1.6f);
        else { const float s = g_diz.tipo == kErro ? -1.f : 1.f; t.linha(ix, iy - s * .8f, ix, iy + s * 3.8f, tom, 1.6f); t.linha(ix, iy - s * 4.f, ix, iy - s * 2.5f, tom, 1.6f); }
    }
    for (bool tit : {true, false}) if (auto* l = textoAviso(tit ? g_diz.titulo : g_diz.detalhe, tit, cabe)) {
        t.rt->DrawTextLayout({(float)kTextoAviso, tit ? y0 : y0 + alt + 2}, l, t.tinta(tit ? vivo : txt), D2D1_DRAW_TEXT_OPTIONS_CLIP);
        solta(l);
    }
    if (g_diz.volta) {
        t.caixa(g_diz.botao, cor(clareia(g_fundo, (g_diz.sobre == 1 ? 62 : 38) * d)), 6);
        t.texto(botaoAviso(), g_diz.botao, vivo, g_txtC);
    }
    if (g_diz.sobre == 2) t.caixa(g_diz.fecha, cor(clareia(g_fundo, 38 * d)), 6);
    float x = (g_diz.fecha.left + g_diz.fecha.right) / 2.f, y = (g_diz.fecha.top + g_diz.fecha.bottom) / 2.f;
    t.linha(x - 3.5f, y - 3.5f, x + 3.5f, y + 3.5f, txt, 1.4f); t.linha(x + 3.5f, y - 3.5f, x - 3.5f, y + 3.5f, txt, 1.4f);
    if (t.rt->EndDraw() == D2DERR_RECREATE_TARGET) { t.fechar(); InvalidateRect(t.h, nullptr, FALSE); }
}
LRESULT CALLBACK procAviso(HWND h, UINT m, WPARAM w, LPARAM l) {
    const POINT p = {(LONG)(GET_X_LPARAM(l) / g_diz.e), (LONG)(GET_Y_LPARAM(l) / g_diz.e)};
    auto onde = [&] { return g_diz.volta && PtInRect(&g_diz.botao, p) ? 1 : PtInRect(&g_diz.fecha, p) ? 2 : 0; };
    auto pinta = [&](int s) { if (s != g_diz.sobre) { g_diz.sobre = s; InvalidateRect(h, nullptr, FALSE); } };
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT ps; BeginPaint(h, &ps); pintarAviso(); EndPaint(h, &ps); return 0; }
    case WM_TIMER: if (w == kEntrar) entrarAviso(); return 0;
    case WM_ERASEBKGND: return 1;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_MOUSEMOVE: {  // lendo: o tempo só volta a contar quando o mouse sai
        pinta(onde());
        if (g_ctl) KillTimer(g_ctl, kRelogioAviso);
        TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0};
        TrackMouseEvent(&t);
        return 0;
    }
    case WM_MOUSELEAVE: pinta(0); if (g_ctl) SetTimer(g_ctl, kRelogioAviso, 4000, nullptr); return 0;
    case WM_LBUTTONUP:
        if (int o = onde()) { if (o == 1) mandar(g_diz.volta == kBotaoReligar ? "PY" : "PU\t" + std::to_string(g_diz.n)); fecharAviso(); }
        return 0;
    case WM_NCDESTROY: g_aviso.fechar(); g_aviso.h = nullptr; break;
    }
    return DefWindowProcW(h, m, w, l);
}

// ------------------------------------------------------------------ exportar com camada de ajuste pausada

int g_pausadas = 0, g_exportando = 0;
// A tela de exportação não tem nome que valha em todo idioma. O que a distingue: a timeline e os monitores, que são
// janelas com um GUID no lugar do nome da classe, somem todos, e fica à vista a caixa do nome do arquivo.
bool telaDeExportar() {
    struct Viu { bool guid = false, caixa = false; } v;
    HWND h = janelaMaior();
    if (!h) return false;
    EnumChildWindows(h, [](HWND f, LPARAM l) -> BOOL {
        Viu& v = *(Viu*)l;
        wchar_t n[64], p[64];
        if (!IsWindowVisible(f) || !GetClassNameW(f, n, 64)) return TRUE;
        if (wcslen(n) >= 36 && n[8] == L'-' && n[13] == L'-' && n[18] == L'-') { v.guid = true; return FALSE; }
        if (!wcscmp(n, L"Edit") && GetClassNameW(GetParent(f), p, 64) && wcsstr(p, L"DroverLord")) v.caixa = true;
        return TRUE;
    }, (LPARAM)&v);
    return v.caixa && !v.guid;
}
void olharExportar() {
    // Duas vezes seguidas: no meio da troca de tela as janelas somem por um instante.
    if (!telaDeExportar()) { g_exportando = 0; return; }
    if (++g_exportando != 2) return;
    abrirAviso(1, kBotaoReligar, (g_pausadas == 1 ? fala::em(L"1 adjustment layer is paused", L"1 camada de ajuste está pausada", L"1 capa de ajuste está en pausa") : std::to_wstring(g_pausadas) + fala::em(L" adjustment layers are paused", L" camadas de ajuste estão pausadas", L" capas de ajuste están en pausa")), fala::em(L"The video will export without those effects", L"O vídeo vai sair sem esses efeitos", L"El vídeo saldrá sin esos efectos"));
}

// ------------------------------------------------------------------ grade de âncora

// Um botão na linha Anchor Point do Motion abre nove pontos. Quem muda a âncora e compensa a Posição é o agente.
Tela g_anc, g_grade;
bool g_ancSobre = false;
int g_ponto = -1;
ULONGLONG g_fechouGrade = 0;
constexpr int kCasa = 24, kBeira = 6;
void pontinhos(Tela& t, float x, float y, float passo, float raio, D2D1_COLOR_F k, int vivo, D2D1_COLOR_F forte) {
    for (int i = 0; i < 9; i++) t.rt->FillEllipse({{x + (i % 3 - 1) * passo, y + (i / 3 - 1) * passo}, i == vivo ? raio * 1.6f : raio, i == vivo ? raio * 1.6f : raio}, t.tinta(i == vivo ? forte : k));
}
void fecharGrade() { if (g_grade.h) { g_fechouGrade = GetTickCount64(); DestroyWindow(g_grade.h); } }
void porAncora() {
    const Efeito* e = nullptr;
    if (g_comAncora && g_ligado && g_lista.pai && !g_movimento.empty() && !(g_inteiro && g_aberto && g_vale)) for (auto& x : g_lista.es) if (x.nome == g_movimento && x.ancora.alt > 0) { e = &x; break; }
    RECT& r = g_lista.r;
    int y = e ? r.top + e->ancora.topo - g_lista.rolou : 0, x = e ? r.left + e->coluna - naTela(24) : 0, l = naTela(20);
    // Só inteiro na tela: pela metade, na beira da rolagem, o clique pegaria a linha de baixo.
    if (!e || y < r.top || y + l > r.bottom || x + l > r.right) { fecharGrade(); if (g_anc.h && IsWindowVisible(g_anc.h)) ShowWindow(g_anc.h, SW_HIDE); return; }
    if (g_anc.h && GetParent(g_anc.h) != g_lista.pai) DestroyWindow(g_anc.h);
    if (!g_anc.h) g_anc.h = CreateWindowExW(WS_EX_NOACTIVATE, classeDe(L"ThCurvasAncora").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 10, 10, g_lista.pai, nullptr, eu(), nullptr);
    if (!g_anc.h) return;
    SetWindowPos(g_anc.h, HWND_TOP, x, y + 1, l, l - 2, SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW);
    InvalidateRect(g_anc.h, nullptr, FALSE);
}
void abrirGrade() {
    // O clique que fechou a grade foi neste mesmo botão: fica fechada.
    if (GetTickCount64() - g_fechouGrade < 250) return;
    RECT r;
    GetWindowRect(g_anc.h, &r);
    MONITORINFO mi{sizeof mi};
    GetMonitorInfoW(MonitorFromWindow(g_anc.h, MONITOR_DEFAULTTONEAREST), &mi);
    int l = (int)std::lround((3 * kCasa + 2 * kBeira) * lupa()), x = std::clamp((int)(r.left + r.right - l) / 2, (int)mi.rcWork.left, std::max((int)mi.rcWork.left, (int)mi.rcWork.right - l)), y = r.bottom + 3 + l > mi.rcWork.bottom ? r.top - 3 - l : r.bottom + 3;
    g_ponto = -1;
    g_grade.h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, classeDe(L"ThCurvasAncora").c_str(), L"", WS_POPUP, x, y, l, l, GetAncestor(g_anc.h, GA_ROOT), nullptr, eu(), nullptr);
    if (!g_grade.h) return;
    ShowWindow(g_grade.h, SW_SHOWNOACTIVATE);
    SetCapture(g_grade.h);  // clicar fora fecha, como num menu
}
void pintarAncora(Tela& t) {
    if (!recursos() || !t.abrir()) return;
    const RECT c = t.dentro(lupa());
    int d = brilho(g_fundo) < .2 ? 1 : -1;
    auto txt = cor(d > 0 ? RGB(150, 150, 150) : RGB(100, 100, 100)), vivo = cor(d > 0 ? RGB(235, 235, 235) : RGB(20, 20, 20));
    bool grade = &t == &g_grade;
    t.rt->BeginDraw();
    t.rt->Clear(cor(grade ? clareia(g_fundo, 16 * d) : g_fundo));
    if (grade) {
        t.borda(c, cor(clareia(g_fundo, 60 * d)), 0);
        if (g_ponto >= 0) { int x = kBeira + g_ponto % 3 * kCasa, y = kBeira + g_ponto / 3 * kCasa; t.caixa({x + 1, y + 1, x + kCasa - 1, y + kCasa - 1}, cor(clareia(g_fundo, 40 * d))); }
        t.rt->DrawRectangle({kBeira + kCasa / 2.f, kBeira + kCasa / 2.f, c.right - kBeira - kCasa / 2.f, c.bottom - kBeira - kCasa / 2.f}, t.tinta(cor(clareia(g_fundo, 50 * d))));
        pontinhos(t, c.right / 2.f, c.bottom / 2.f, kCasa, 2.6f, txt, g_ponto, cor(g_destaque));
    } else {
        if (g_ancSobre || g_grade.h) t.caixa({1, 0, c.right - 1, c.bottom}, cor(clareia(g_fundo, 34 * d)), 3);
        pontinhos(t, c.right / 2.f, c.bottom / 2.f, 4.5f, 1.1f, g_ancSobre || g_grade.h ? vivo : txt, -1, vivo);
    }
    if (t.rt->EndDraw() == D2DERR_RECREATE_TARGET) { t.fechar(); InvalidateRect(t.h, nullptr, FALSE); }
}
LRESULT CALLBACK procAncora(HWND h, UINT m, WPARAM w, LPARAM l) {
    // A primeira mensagem chega antes de g_grade.h: só a grade é solta.
    bool grade = GetWindowLongPtrW(h, GWL_STYLE) & WS_POPUP;
    Tela& t = grade ? g_grade : g_anc;
    const POINT p = praDentro({GET_X_LPARAM(l), GET_Y_LPARAM(l)});
    auto qual = [&] { int x = p.x - kBeira, y = p.y - kBeira; return x < 0 || y < 0 || x >= 3 * kCasa || y >= 3 * kCasa ? -1 : y / kCasa * 3 + x / kCasa; };
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT ps; BeginPaint(h, &ps); if (t.h == h) pintarAncora(t); EndPaint(h, &ps); return 0; }
    case WM_ERASEBKGND: return 1;
    case WM_SIZE: if (t.h == h) t.tamanho(LOWORD(l), HIWORD(l)); return 0;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_MOUSEMOVE:
        if (grade) { if (int q = qual(); q != g_ponto) { g_ponto = q; InvalidateRect(h, nullptr, FALSE); } }
        else {
            if (!g_ancSobre) { g_ancSobre = true; InvalidateRect(h, nullptr, FALSE); }
            TRACKMOUSEEVENT e = {sizeof e, TME_LEAVE, h, 0};
            TrackMouseEvent(&e);
        }
        return 0;
    case WM_MOUSELEAVE: g_ancSobre = false; InvalidateRect(h, nullptr, FALSE); return 0;
    case WM_LBUTTONDOWN: case WM_RBUTTONDOWN: case WM_MBUTTONDOWN:
        if (!grade) { if (m == WM_LBUTTONDOWN) { abrirGrade(); InvalidateRect(h, nullptr, FALSE); } }
        else { int q = qual(); fecharGrade(); if (q >= 0 && m == WM_LBUTTONDOWN) mandar("PA\t" + std::to_string(q % 3) + "\t" + std::to_string(q / 3)); }
        return 0;
    case WM_CAPTURECHANGED: if (grade && t.h == h) PostMessageW(h, WM_CLOSE, 0, 0); return 0;
    case WM_CLOSE: if (grade) fecharGrade(); return 0;
    case WM_NCDESTROY:
        t.fechar(); t.h = nullptr;
        if (grade) { if (g_anc.h) InvalidateRect(g_anc.h, nullptr, FALSE); } else g_ancSobre = false;
        break;
    }
    return DefWindowProcW(h, m, w, l);
}

void porRodape();
void olharMarcados();
void chamarMenuDoKeyframe();
void repintar() { porRodape(); if (g_graf.h) InvalidateRect(g_graf.h, nullptr, FALSE); if (g_bot.h) InvalidateRect(g_bot.h, nullptr, FALSE); }

// ------------------------------------------------------------------ dados

// Preset escolhido no menu de keyframe do próprio Premiere. O script não sabe quais
// keyframes estão selecionados ali; o Premiere sabe. Então: foto dos keyframes, o próprio
// Premiere troca o tipo dos selecionados, vemos quais mudaram, desfazemos e aplicamos.
enum FaseNativa { kNada2, kFotografando, kFotografado, kSondando, kDesfazendo };
struct Nativo {
    int fase = kNada2, tent = 0, tipo = 0;
    bool escolheu = false, salvar = false, incerto = false;
    bool rodape = false;             // pedido na barra do rodapé, e não no menu
    Curva c{};
    HWND dono = nullptr;
    UINT parada = 0, reta = 0;       // comandos do Premiere
    double hist = 0;
    ULONGLONG t0 = 0;
    std::vector<Prop> antes;
    std::map<std::string, std::set<long long>> achou;
} g_nat;
bool nativoAndando() {
    if (g_nat.fase < kSondando && !g_nat.escolheu) return false;
    if (GetTickCount64() - g_nat.t0 < 8000) return true;
    g_nat = {};
    return false;
}
bool nativo(const Dados& d, double hist);
void aplicarNativo();
void seguirMovidos(Dados& d, bool nossa);
void nossas(const std::vector<Prop>& ps);

void pedir() {
    if (nativoAndando()) return;  // no fim ele mesmo relê
    // Sem a área dos keyframes à vista, basta saber de quem é a seleção, para a trava do Parent.
    if (!g_aberto && !g_vale && g_travar && g_lista.pai && g_arr.g == kParado) { mandar("S"); return; }
    // Com o gráfico fechado também se lê: é ali que o Premiere entorta a curva de quem move um keyframe.
    if (!g_vale || !g_graf.h || g_arr.g != kParado) return;
    // Uma leitura por vez; o que mudar no meio dela pede outra no fim.
    if (g_pediu && GetTickCount64() - g_pediuEm < 8000) { g_deNovo = true; return; }
    if (g_pediu) g_gravando = 0;  // a resposta se perdeu
    g_pediu = g_ligado;
    g_deNovo = false;
    g_pediuEm = GetTickCount64();
    mandar("L");
}

void menuPais(const std::vector<std::vector<std::string>>& l);
void doLaco(int n, int estado, const std::wstring& nome);

// O que o agente manda sobre a linha Parent. Vem sozinho, fora das leituras do gráfico.
bool receberPai(const std::string& s) {
    if (s.size() < 2 || s[1] != '\t') return false;
    auto c = partir(s.substr(0, s.find('\n')), '\t');
    if (c[0] == "J") {
        g_perguntando = false;
        double a = numero(c[1]) - g_d.inicio;
        if (g_arr.g != kAgulha && !g_d.ps.empty() && std::fabs(a - g_d.agulha) > 1e-6) { g_d.agulha = a; g_moveu = GetTickCount64(); repintar(); }
        return true;
    }
    if (c[0] == "F" && c.size() >= 2) {
        c.resize(std::max<size_t>(c.size(), 7));  // campos vazios no fim somem na divisão
        bool tinha = g_lig.ha;
        g_lig.ha = true;
        g_lig.ok = c[1] == "1";
        g_lig.filho = c[2]; g_lig.pai = c[3];
        g_lig.nome = largo(c[4]); g_lig.nota = largo(c[5]);
        // "1,2,Transform": o do Parent é o segundo de dois com este nome.
        auto e = partir(c[6], ',');
        g_lig.qual = -1;
        if (e.size() >= 3 && !c[6].empty()) { g_lig.qual = atoi(e[0].c_str()); g_lig.iguais = atoi(e[1].c_str()); g_lig.efeito = c[6].substr(e[0].size() + e[1].size() + 2); }
        porFaixa();
        if (!tinha) g_sobre = {};
        repintar();
    } else if (c[0] == "M" && c.size() >= 2) {
        // A resposta de um clique antigo não abre menu na cara de ninguém.
        bool vale = c[1] == g_lig.filho && g_lig.pediu && GetTickCount64() - g_lig.pediu < 3000 && g_arr.g == kParado;
        g_lig.pediu = 0;
        std::vector<std::vector<std::string>> l;
        for (auto& x : partir(s, '\n')) { auto o = partir(x, '\t'); if (o[0] == "O" && o.size() >= 3 && l.size() < 200) l.push_back(o); }
        if (vale) menuPais(l);
    } else if (c[0] == "X" && c.size() >= 2) {
        c.resize(std::max<size_t>(c.size(), 5));
        abrirAviso(atoi(c[1].c_str()), atoi(c[2].c_str()), largo(c[3]), largo(c[4]), c.size() < 6 ? -1 : c[5] == "bom" ? kBom : c[5] == "erro" ? kErro : c[5] == "atencao" ? kAtencao : -1);
    } else if (c[0] == "G" && c.size() >= 2) {
        // A lista já desenhada foi lida sem saber qual é o Motion: pede outro desenho.
        if (g_movimento != c[1]) { g_movimento = c[1]; if (IsWindow(g_lista.pai)) InvalidateRect(g_lista.pai, nullptr, FALSE); }
    } else if (c[0] == "Y" && c.size() >= 2) {
        g_pausadas = atoi(c[1].c_str());
        if (g_pausadas > 0) SetTimer(g_ctl, kRelogioExporta, 700, nullptr); else { KillTimer(g_ctl, kRelogioExporta); g_exportando = 0; }
    } else if (c[0] == "W" && c.size() >= 3) doLaco(atoi(c[1].c_str()), atoi(c[2].c_str()), c.size() > 3 ? largo(c[3]) : L"");
    else return false;
    return true;
}

void receber(const std::string& s) {
    if (receberPai(s)) return;
    Dados d;
    std::string erro;
    bool leitura = false, gravou = false, daSonda = false;
    double hist = 0;
    for (auto& l : partir(s, '\n')) {
        auto c = partir(l, '\t');
        if (c[0] == "D" && c.size() >= 5) { leitura = true; d.clipe = c[1]; d.nome = c[2]; d.quadro = std::clamp(numero(c[3]), 0., 1.); d.agulha = numero(c[4]); if (c.size() >= 7) { d.inicio = std::max(0., numero(c[5])); d.drop = c[6] == "1"; } }
        else if (c[0] == "A" && c.size() >= 2) { leitura = true; d.aviso = c[1]; }
        else if (c[0] == "R") gravou = true;
        else if (c[0] == "H" && c.size() >= 2) { daSonda = true; hist = numero(c[1]); }
        else if (c[0] == "E" && c.size() >= 2) { erro = c[1]; gravou = true; }
        else if (c[0] == "P" && c.size() >= 4 && d.ps.size() < 60) { Prop p; p.id = c[1]; p.nome = c[2]; p.tipo = std::clamp(atoi(c[3].c_str()), 0, 3); if (c.size() >= 5) p.grupo = c[4]; d.ps.push_back(p); }
        else if (c[0] == "K" && c.size() >= 10 && !d.ps.empty()) {
            Chave k;
            k.tk = strtoll(c[1].c_str(), nullptr, 10);
            k.t = numero(c[2]);
            k.v = numero(c[3]);
            k.modo = k.bruto = atoi(c[4].c_str());
            if (k.modo != kReta && k.modo != kParada) k.modo = kBezier;
            for (int i = 0; i < 4; i++) k.a[i] = numero(c[5 + i]);
            k.txt = c[9];
            if (c.size() >= 11) for (int i = 1; i < (int)std::size(kReto); i++) if (c[10] == kReto[i]) k.reto = i;
            k.origem = k.tk;
            auto& ks = d.ps.back().ks;
            if (ks.empty() || k.t > ks.back().t) ks.push_back(k);
        }
    }
    if (gravou && g_gravando) g_gravando--;
    if (!erro.empty()) { g_erro = erro; if (nativoAndando()) g_nat = {}; repintar(); }
    if (!leitura) { if (gravou) pedir(); return; }
    g_pediu = false;
    // Leitura pedida antes da última gravação: já nasceu velha.
    if (g_arr.g != kParado || g_gravando) return;
    if (erro.empty() && !gravou) g_erro.clear();
    std::erase_if(d.ps, [](const Prop& p) { return p.ks.size() < 2; });
    if (daSonda ? !nativo(d, hist) : nativoAndando()) return;
    // Tocando, o Premiere às vezes diz que não há clipe selecionado: a curva fica até parar.
    if (!daSonda && d.ps.empty() && !g_d.ps.empty() && GetTickCount64() - g_moveu < 500) { SetTimer(g_ctl, kRelogioLer, 600, nullptr); return; }
    if (!daSonda) seguirMovidos(d, gravou);
    if (d.clipe != g_d.clipe) { g_livre = false; g_ativas.clear(); }
    for (auto& p : d.ps) for (auto& v : g_d.ps) if (p.id == v.id) for (auto& k : p.ks) for (auto& w : v.ks) if (k.tk == w.tk) k.sel = w.sel;
    g_d = std::move(d);
    std::erase_if(g_ativas, [](const std::string& id) { return std::none_of(g_d.ps.begin(), g_d.ps.end(), [&](const Prop& p) { return p.id == id; }); });
    // De começo só a primeira: várias curvas de uma vez confundem mais que ajudam.
    if (g_ativas.empty() && !g_d.ps.empty()) g_ativas.insert(g_d.ps[0].id);
    g_sobre = {};
    if (daSonda) aplicarNativo();
    repintar();
    if (g_deNovo) SetTimer(g_ctl, kRelogioLer, 120, nullptr);
}

bool igual(const Chave& a, const Chave& b) { return a.tk == b.tk && a.modo == b.modo && a.v == b.v && a.txt == b.txt && a.reto == b.reto && !memcmp(a.a, b.a, sizeof a.a); }
bool igual(const Prop& a, const Prop& b) { return a.ks.size() == b.ks.size() && std::equal(a.ks.begin(), a.ks.end(), b.ks.begin(), [](const Chave& x, const Chave& y) { return igual(x, y); }); }
std::string lista(const Prop& p) {
    std::string s;
    for (auto& k : p.ks) {
        s += (s.empty() ? "" : "|") + std::to_string(k.tk) + ":" + std::to_string(k.modo);
        for (double a : k.a) s += ":" + escrito(a);
        s += ":" + std::to_string(k.origem) + ":" + k.txt + (k.reto && k.reto != kMao ? std::string(":") + kReto[k.reto] : "");
    }
    return s;
}
// Cada propriedade vai inteira, como deve ficar; o script só mexe no que difere.
// V: enquanto arrasta, sem histórico. G: volta ao que era e grava de uma vez, com Ctrl+Z.
void gravar(char tipo) {
    std::string s;
    for (auto& p : g_d.ps) for (auto& v : g_antes) if (p.id == v.id && (g_mandadas.count(p.id) || !igual(p, v))) { s += "\t" + p.id + "\t" + lista(p) + "\t" + lista(v); if (tipo == 'V') g_mandadas.insert(p.id); }
    if (tipo == 'G') g_mandadas.clear();
    if (s.empty()) return;
    nossas(g_d.ps);
    if (tipo == 'G' && g_ligado) g_gravando++;
    mandar(tipo + s);
}
void comecar_mudanca() { g_antes = g_d.ps; g_mandadas.clear(); g_erro.clear(); }
void terminar() {
    gravar('G');
    // O keyframe gravado passa a ser o de origem até a releitura chegar.
    for (auto& p : g_d.ps) for (auto& k : p.ks) k.origem = k.tk;
    repintar();
}

// ------------------------------------------------------------------ mudanças

// Trechos que uma curva pronta ou "Reta" atinge: entre keyframes selecionados;
// com um só, os dois lados dele; sem nenhum, tudo o que está na tela.
template <class F> void cadaTrecho(F f) {
    int n = selecionados();
    for (auto& p : g_d.ps) {
        if (!ativa(p)) continue;
        for (int i = 0; i + 1 < (int)p.ks.size(); i++) {
            bool a = p.ks[i].sel, b = p.ks[i + 1].sel;
            if (!n || (n == 1 ? a || b : a && b)) f(p, i);
        }
    }
}

// As viradas que uma curva pronta criou saem antes de outra entrar: só as que ficam entre os dois keyframes que vão recebê-la.
void tirarViradas() {
    const int n = selecionados();
    for (auto& p : g_d.ps) {
        if (!ativa(p) || p.tipo != 1) continue;
        std::vector<Chave> fica;
        for (size_t i = 0; i < p.ks.size();) {
            size_t j = i + 1;
            while (j < p.ks.size() && p.ks[j].reto == kVira) j++;
            const bool a = p.ks[i].sel, b = j < p.ks.size() && p.ks[j].sel, sai = j < p.ks.size() && (!n || (n == 1 ? a || b : a && b));
            fica.insert(fica.end(), p.ks.begin() + i, sai ? p.ks.begin() + i + 1 : p.ks.begin() + j);
            i = j;
        }
        if (fica.size() == p.ks.size()) continue;
        p.ks = std::move(fica);
        // A ponta que não tem mais virada do lado volta ao caminho de antes.
        for (size_t i = 0; i < p.ks.size(); i++) if (p.ks[i].reto == kDobra && !(i && p.ks[i - 1].reto == kVira) && !(i + 1 < p.ks.size() && p.ks[i + 1].reto == kVira)) p.ks[i].reto = 0;
        caminho(p, p);
    }
}
// O caminho de uma Posição não anda para trás, então a curva que passa do ponto é partida em cada virada, com um keyframe ali. A bézier
// continua a mesma: cada pedaço só anda para a frente, e na virada a velocidade é zero. O caminho passa reto pelo keyframe da virada,
// porque o automático do Premiere daria uma volta a mais depois dele.
// 1: partiu; 0: a curva não volta; -1: volta, mas o trecho é curto demais para um quadro só da virada.
int passar(Prop& p, int i, const Curva& c) {
    const Chave a = p.ks[i], b = p.ks[i + 1];
    auto lugar = [](const Chave& k) { auto v = partir(k.txt, ','); return v.size() == 2 ? std::pair{numero(v[0]), numero(v[1])} : std::pair{0., 0.}; };
    auto dist = [&](const Chave& x, const Chave& y) { auto [q, r] = lugar(x); auto [s, t] = lugar(y); return std::hypot(s - q, t - r); };
    const double X[] = {0, std::max(c.x1, .001), std::min(c.x2, .999), 1}, Y[] = {0, c.y1, c.y2, 1}, T = b.t - a.t, D = dist(a, b);
    // Onde o valor para de subir: as raízes da derivada.
    const double q0 = Y[1], q1 = Y[2] - Y[1], q2 = 1 - Y[2], A = q0 - 2 * q1 + q2, B = 2 * (q1 - q0), d = B * B - 4 * A * q0;
    if (D <= 0 || d <= 1e-9) return 0;
    std::vector<double> us;
    if (std::fabs(A) < 1e-9) us = {-q0 / B}; else us = {(-B - std::sqrt(d)) / (2 * A), (-B + std::sqrt(d)) / (2 * A)};
    std::sort(us.begin(), us.end());
    std::erase_if(us, [&](double u) { return !(u > 1e-3 && u < 1 - 1e-3) || std::min(std::fabs(cub(Y, u)), std::fabs(cub(Y, u) - 1)) < .003; });
    if (us.empty()) return 0;
    us.insert(us.begin(), 0.);
    us.push_back(1);
    const size_t n = us.size() - 1;
    std::vector<double> ts(n + 1), vs(n + 1);
    for (size_t k = 0; k <= n; k++) { vs[k] = cub(Y, us[k]); ts[k] = k == 0 ? a.t : k == n ? b.t : noQuadro(a.t + cub(X, us[k]) * T); }
    for (size_t k = 0; k < n; k++) if (ts[k + 1] - ts[k] < std::max(g_d.quadro, .001) * .5) return -1;
    std::vector<Chave> novos(n + 1, a);
    novos[0] = a; novos[n] = b;
    auto [ax, ay] = lugar(a);
    auto [bx, by] = lugar(b);
    for (size_t k = 1; k < n; k++) {
        Chave& v = novos[k];
        v.t = ts[k];
        v.tk = a.tk + std::llround((ts[k] - a.t) * kTicks);
        v.origem = a.origem;
        v.modo = kBezier;
        v.bruto = -1;
        v.txt = escrito(ax + (bx - ax) * vs[k]) + "," + escrito(ay + (by - ay) * vs[k]);
        v.reto = kVira;
        v.sel = a.sel && b.sel;
    }
    for (size_t k = 0; k < n; k++) {
        const double u0 = us[k], u1 = us[k + 1], h = (u1 - u0) / 3, W = cub(X, u1) - cub(X, u0), H = vs[k + 1] - vs[k], t = ts[k + 1] - ts[k];
        auto poe = [&](double* o, double u, bool vira) { double i = std::clamp(h * dcub(X, u) / W, .001, 1.); o[0] = vira ? 0 : std::max(0., h * dcub(Y, u) / H) * std::fabs(H) * D / (i * t); o[1] = i; };
        poe(novos[k].a + 2, u0, k > 0);
        poe(novos[k + 1].a, u1, k + 1 < n);
    }
    // Saindo ou chegando de costas, um vizinho em outro lugar entortaria o caminho: aí ele também passa reto, a não ser que a pessoa o
    // tenha puxado: o caminho dela vale mais.
    if (vs[1] < 0 && i > 0 && dist(p.ks[i - 1], a) > 1e-9) if (!a.reto) novos[0].reto = kDobra;
    if (vs[n - 1] > 1 && i + 2 < (int)p.ks.size() && dist(p.ks[i + 2], b) > 1e-9) if (!b.reto) novos[n].reto = kDobra;
    p.ks.erase(p.ks.begin() + i, p.ks.begin() + i + 2);
    p.ks.insert(p.ks.begin() + i, novos.begin(), novos.end());
    return 1;
}
void aplicar(const Curva& c) {
    if (g_d.ps.empty()) return;
    comecar_mudanca();
    tirarViradas();
    int feitos = 0, sem = 0, curtos = 0;
    std::vector<std::pair<Prop*, int>> trechos;
    cadaTrecho([&](Prop& p, int i) { trechos.push_back({&p, i}); });
    std::set<Prop*> partidas;
    // De trás para a frente: uma virada nova não muda o número dos trechos que faltam.
    for (size_t q = trechos.size(); q-- > 0;) {
        Prop& p = *trechos[q].first;
        const int i = trechos[q].second;
        if (!suaviza(p)) { sem++; continue; }
        firmar(p, i);
        firmar(p, i + 1);
        Chave &a = p.ks[i], &b = p.ks[i + 1];
        double T = b.t - a.t, D = b.v - a.v, y1 = c.y1, y2 = c.y2;
        if (p.tipo == 1) {
            const int r = passar(p, i, c);
            if (r > 0) { partidas.insert(&p); feitos++; continue; }
            curtos += r < 0;
            y1 = std::clamp(y1, 0., 1.); y2 = std::clamp(y2, 0., 1.);
        }
        double x1 = std::max(c.x1, .001), x2 = std::max(1 - c.x2, .001);
        a.a[2] = D * y1 / x1 / T;
        a.a[3] = x1;
        b.a[0] = D * (1 - y2) / x2 / T;
        b.a[1] = x2;
        feitos++;
    }
    for (Prop* p : partidas) caminho(*p, *p);
    if (!feitos) g_erro = sem ? "O Premiere não suaviza este tipo" : "Selecione keyframes vizinhos";
    else if (curtos) g_erro = "Trecho curto demais para passar do ponto";
    terminar();
}

void tipoDe(int id) {
    if (g_d.ps.empty()) return;
    comecar_mudanca();
    tirarViradas();
    bool todos = !selecionados();
    int sem = 0, feitos = 0;
    for (auto& p : g_d.ps) {
        if (!ativa(p)) continue;
        Prop v = p;
        for (int i = 0; i < (int)p.ks.size(); i++) {
            Chave& k = p.ks[i];
            if (!todos && !k.sel) continue;
            if (id == kFerParada) { k.modo = kParada; feitos++; continue; }
            if (p.tipo == 3 || (!suaviza(p) && id != kFerReta)) { sem++; continue; }
            feitos++;
            if (id == kFerReta) { k.modo = kReta; lado(v, i, false, k.a[0], k.a[1]); k.a[1] = k.a[3] = 1. / 6; continue; }
            firmar(p, i);
            if (id != kSaida) { k.a[0] = 0; k.a[1] = 1. / 3; }
            if (id != kEntrada) { k.a[2] = 0; k.a[3] = 1. / 3; }
        }
    }
    if (sem && !feitos) g_erro = "O Premiere não suaviza este tipo";
    terminar();
}

// Depois de mover: a curva de cada trecho acompanha o novo tamanho dele em vez de entortar. O Premiere guarda na alça
// uma velocidade, e não um formato: num trecho mais longo, a mesma velocidade passa do ponto e volta.
void acompanhar(Prop& p, const Prop& v) {
    if (!suaviza(p)) return;
    const int nv = (int)v.ks.size(), np = (int)p.ks.size();
    auto de = [&](long long tk) { for (int i = 0; i < nv; i++) if (v.ks[i].tk == tk) return i; return -1; };
    // i: o trecho novo; o: o trecho de onde a alça veio. Passando por cima do vizinho, cada lado tem o seu.
    auto leva = [&](double vel, int i, int o) {
        if (o < 0 || o + 1 >= nv) return 0.;
        double s0 = inclina(v, o), s1 = inclina(p, i);
        // Trecho que sai e volta ao mesmo valor: só o tempo dá a medida.
        if (std::fabs(s0) < 1e-12) return vel * (v.ks[o + 1].t - v.ks[o].t) / (p.ks[i + 1].t - p.ks[i].t);
        return vel * s1 / s0;
    };
    for (int i = 0; i + 1 < np; i++) {
        int a = de(p.ks[i].origem), b = de(p.ks[i + 1].origem);
        if (a >= 0) p.ks[i].a[2] = leva(v.ks[a].a[2], i, a);
        if (b >= 0) p.ks[i + 1].a[0] = leva(v.ks[b].a[0], i, b - 1);
    }
    // Passagem lisa por um keyframe continua lisa, mas sem passar do ponto se antes não passava.
    for (int i = 1; i + 1 < np; i++) {
        int a = de(p.ks[i].origem);
        if (a <= 0 || a + 1 >= nv || v.ks[a].modo != kBezier || std::fabs(v.ks[a].a[0] - v.ks[a].a[2]) > 1e-6 * (1 + std::fabs(v.ks[a].a[0]))) continue;
        double &e = p.ks[i].a[0], &s = p.ks[i].a[2];
        auto teto = [&](int seg, int o, double inf) {
            double s0 = std::fabs(inclina(v, o)), f = std::max(inf, .001);
            return std::fabs(inclina(p, seg)) / f * std::max(1., s0 < 1e-12 ? 1. : std::fabs(v.ks[a].a[0]) * f / s0);
        };
        double m = e * s < 0 ? 0 : (e + s) / 2, c = std::min(teto(i - 1, a - 1, p.ks[i].a[1]), teto(i, a, p.ks[i].a[3]));
        e = s = std::clamp(m, -c, c);
    }
}

// Mover um keyframe na lista do Premiere, com o gráfico fechado, não passa por aqui: vemos na leitura seguinte. Mudou
// de lugar com o mesmo valor e a mesma velocidade, então a curva entortou, e só ela é refeita. Vai sem histórico, para o
// Ctrl+Z continuar sendo o de mover; se ele devolver só o tempo, a leitura vê outra mudança de lugar e refaz de volta.
std::vector<Prop> g_ult;

// Opção "Alças sempre retas": a alça mexida na lista do Premiere volta para a horizontal, na altura do keyframe dela, e o
// valor não passa do ponto. Só o que mudou agora: o que já estava no projeto e o que se faz no gráfico ficam como estão.
// Um estado que já valeu continua valendo, senão o Ctrl+Z que devolve uma alça inclinada seria desfeito aqui.
bool g_retas = false;
std::set<std::string> g_valeram;
std::set<size_t> g_inteiras;  // a propriedade toda, como já esteve: voltar a ela não é mover
std::string estado(const Prop& p, const Chave& k) {
    char b[160];
    snprintf(b, sizeof b, "|%lld|%d|%.6g|%.6g|%.6g|%.6g", k.tk, k.modo, k.a[0], k.a[1], k.a[2], k.a[3]);
    return p.id + b;
}
size_t retrato(const Prop& p) {
    std::string s;
    for (auto& k : p.ks) s += estado(p, k) + "|" + k.txt;
    return std::hash<std::string>{}(s);
}
bool mesmaChave(const Chave& a, const Chave& b) {
    if (a.modo != b.modo || a.txt != b.txt) return false;
    if (a.modo == kBezier) for (int i = 0; i < 4; i++) if (std::fabs(a.a[i] - b.a[i]) > 1e-6 * (1 + std::fabs(a.a[i]))) return false;
    return true;
}
// Diz de onde veio cada keyframe (origem). Os que a pessoa pegou andam todos o mesmo tanto.
bool deOnde(Prop& p, const Prop& v) {
    if (p.ks.size() > v.ks.size()) return false;
    std::map<long long, int> era;
    for (int i = 0; i < (int)v.ks.size(); i++) era[v.ks[i].tk] = i;
    const Chave* foi = nullptr;
    for (auto& k : p.ks) if (auto o = era.find(k.tk); o == era.end() || !mesmaChave(k, v.ks[o->second])) { foi = &k; break; }  // caiu num lugar vazio ou em cima de outro
    std::vector<long long> ds;
    if (foi) for (auto& o : v.ks) if (mesmaChave(*foi, o)) ds.push_back(foi->tk - o.tk);
    std::sort(ds.begin(), ds.end(), [](long long a, long long b) { return std::llabs(a) < std::llabs(b); });
    for (long long d : ds) {
        std::set<int> usados;
        std::vector<int> qual;
        for (auto& k : p.ks) {
            int q = -1;
            for (long long x : {k.tk, k.tk - d}) if (auto o = era.find(x); q < 0 && o != era.end() && !usados.count(o->second) && mesmaChave(k, v.ks[o->second])) q = o->second;
            if (q < 0) break;
            usados.insert(q); qual.push_back(q);
        }
        if (qual.size() < p.ks.size()) continue;
        for (size_t i = 0; i < qual.size(); i++) p.ks[i].origem = v.ks[qual[i]].tk;
        return true;
    }
    // Só o lugar mudou, na mesma ordem.
    bool mudou = false;
    if (p.ks.size() != v.ks.size()) return false;
    for (size_t i = 0; i < p.ks.size(); i++) { if (!mesmaChave(p.ks[i], v.ks[i])) return false; mudou |= p.ks[i].tk != v.ks[i].tk; }
    if (mudou) for (size_t i = 0; i < p.ks.size(); i++) p.ks[i].origem = v.ks[i].tk;
    return mudou;
}
void endireitar(Prop& p, const Prop& v) {
    const Prop era = p;
    const int n = (int)p.ks.size();
    for (int i = 0; i < n; i++) {
        Chave& k = p.ks[i];
        if (k.modo != kBezier || g_valeram.count(estado(p, k))) continue;
        const Chave* o = nullptr;
        for (auto& x : v.ks) if (x.tk == k.tk) o = &x;
        if (!o) continue;
        for (int s = 0; s < 2; s++) {
            if (s ? i + 1 >= n : !i) continue;
            double vel = k.a[s * 2], reta = inclina(era, s ? i : i - 1);
            // De reta para bezier, o lado que ainda é a própria reta não curva nada.
            bool mexeu = o->modo == kBezier ? std::fabs(vel - o->a[s * 2]) > 1e-6 * (1 + std::fabs(vel)) : std::fabs(vel - reta) > 1e-4 * (1 + std::fabs(reta));
            if (mexeu) k.a[s * 2] = 0;
        }
    }
}
// O valor mudou e as velocidades não: a curva entorta do mesmo jeito que ao mover.
bool soValor(const Prop& p, const Prop& v) {
    if (p.ks.size() != v.ks.size()) return false;
    for (size_t i = 0; i < p.ks.size(); i++) { Chave k = p.ks[i]; if (k.tk != v.ks[i].tk) return false; k.txt = v.ks[i].txt; if (!mesmaChave(k, v.ks[i])) return false; }
    return true;
}
void seguirMovidos(Dados& d, bool nossa) {
    if (d.ps.empty()) return;
    // No meio do arrasto o lugar ainda vai mudar: espera soltar.
    if (GetKeyState(VK_LBUTTON) < 0) { SetTimer(g_ctl, kRelogioLer, 250, nullptr); return; }
    std::string s;
    if (!nossa) for (auto& p : d.ps) for (auto& v : g_ult) if (p.id == v.id && suaviza(p) && !g_inteiras.count(retrato(p))) {
        const Prop era = p;
        bool mexe = false;
        if (deOnde(p, v) || (g_retas && soValor(p, v))) acompanhar(p, v);
        else if (g_retas) endireitar(p, v);
        for (size_t i = 0; i < p.ks.size(); i++) {
            Chave& k = p.ks[i];
            k.origem = k.tk;
            // Quem não muda vai do jeito que veio, e o script não toca nele.
            if (k.modo != kBezier || mesmaChave(k, era.ks[i])) memcpy(k.a, era.ks[i].a, sizeof k.a); else { mexe = true; k.bruto = kBezier; }
        }
        if (!mexe) continue;
        auto escreve = [](Prop q) { for (auto& k : q.ks) k.modo = k.bruto; return lista(q); };
        s += "\t" + p.id + "\t" + escreve(p) + "\t" + escreve(era);
    }
    if (!s.empty()) mandar("V" + s);
    g_ult = d.ps;
    if (g_valeram.size() > 20000) g_valeram.clear();
    if (g_inteiras.size() > 20000) g_inteiras.clear();
    nossas(d.ps);
}
// O que sai daqui já fica anotado como nosso, sem esperar a resposta: se a pessoa aplica uma curva e em seguida arrasta a agulha para
// ver, a resposta chega no meio do arrasto e é deixada de lado. A leitura seguinte não saberia de quem é a mudança, e a curva que ela
// acabou de escolher voltava para a suave.
void nossas(const std::vector<Prop>& ps) {
    for (auto& p : ps) if (suaviza(p)) { g_inteiras.insert(retrato(p)); if (g_retas) for (auto& k : p.ks) g_valeram.insert(estado(p, k)); }
}
// Refaz as propriedades a partir de g_antes, passando cada keyframe selecionado por f(prop, tempo, valor).
template <class F> void refazer(bool vira, F f) {
    for (auto& p : g_d.ps) {
        const Prop* v = nullptr;
        for (auto& q : g_antes) if (q.id == p.id) v = &q;
        if (!v || !ativa(p)) continue;
        std::vector<Chave> fora, dentro;
        for (auto& k : v->ks) (k.sel ? dentro : fora).push_back(k);
        if (dentro.empty()) continue;
        for (auto& k : dentro) {
            double t = k.t, val = k.v;
            f(*v, t, val);
            t = std::max(0., noQuadro(t) + (k.t - noQuadro(k.t)));
            if (p.tipo == 0 && val != k.v) { k.v = val; k.txt = escrito(val); }
            k.tk += std::llround((t - k.t) * kTicks);
            k.t = t;
            if (vira) { std::swap(k.a[0], k.a[2]); std::swap(k.a[1], k.a[3]); k.a[0] = -k.a[0]; k.a[2] = -k.a[2]; }
        }
        // Em cima de outro keyframe, vale o que foi movido.
        std::erase_if(fora, [&](const Chave& k) { return std::any_of(dentro.begin(), dentro.end(), [&](const Chave& d) { return d.tk == k.tk; }); });
        fora.insert(fora.end(), dentro.begin(), dentro.end());
        std::stable_sort(fora.begin(), fora.end(), [](const Chave& a, const Chave& b) { return a.tk < b.tk; });
        fora.erase(std::unique(fora.begin(), fora.end(), [](const Chave& a, const Chave& b) { return a.tk == b.tk; }), fora.end());
        if (fora.size() < 2) continue;
        p.ks = std::move(fora);
        if (p.tipo == 1) caminho(p, *v);
        if (!vira) acompanhar(p, *v);
    }
}

void espelhar() {
    if (selecionados() < 2) { g_erro = "Selecione dois keyframes ou mais"; repintar(); return; }
    comecar_mudanca();
    double a = 1e300, b = -1e300;
    cadaSel([&](Prop& p, int i) { a = std::min(a, p.ks[i].t); b = std::max(b, p.ks[i].t); });
    for (auto& p : g_antes) for (int i = 0; i < (int)p.ks.size(); i++) if (p.ks[i].sel && p.ks[i].modo == kReta && suaviza(p)) { lado(p, i, false, p.ks[i].a[0], p.ks[i].a[1]); lado(p, i, true, p.ks[i].a[2], p.ks[i].a[3]); }
    auto certo = g_d.ps;
    refazer(true, [&](const Prop&, double& t, double&) { t = a + b - t; });
    g_antes = certo;
    terminar();
}
void apagar() {
    if (!selecionados()) return;
    comecar_mudanca();
    for (auto& p : g_d.ps) {
        if (!ativa(p)) continue;
        std::erase_if(p.ks, [](const Chave& k) { return k.sel; });
    }
    gravar('G');
    // Com menos de dois não há curva: sai do gráfico, igual a quando vem de uma leitura.
    std::erase_if(g_d.ps, [](const Prop& p) { return p.ks.size() < 2; });
    std::erase_if(g_ativas, [](const std::string& id) { return std::none_of(g_d.ps.begin(), g_d.ps.end(), [&](const Prop& p) { return p.id == id; }); });
    if (g_ativas.empty() && !g_d.ps.empty()) g_ativas.insert(g_d.ps[0].id);
    if (g_d.ps.empty()) g_d.aviso = "Crie dois keyframes numa propriedade deste clipe";
    g_sobre = {};
    repintar();
}
void copiar() {
    g_copia.clear();
    for (auto& p : g_d.ps) if (ativa(p)) { Prop q = p; std::erase_if(q.ks, [](const Chave& k) { return !k.sel; }); if (!q.ks.empty()) g_copia.push_back(q); }
}
// Na agulha. Uma propriedade copiada cola em qualquer uma do mesmo tipo.
void colar() {
    if (g_copia.empty() || g_d.agulha < 0) return;
    comecar_mudanca();
    double ini = 1e300;
    for (auto& q : g_copia) ini = std::min(ini, q.ks[0].t);
    int feitos = 0;
    selecionarNada();
    for (auto& p : g_d.ps) {
        if (!ativa(p)) continue;
        const Prop* q = nullptr;
        for (auto& c : g_copia) if (c.id == p.id) q = &c;
        if (!q && g_copia.size() == 1 && g_copia[0].tipo == p.tipo) q = &g_copia[0];
        if (!q) continue;
        long long base = p.ks[0].tk;
        double b0 = p.ks[0].t;
        for (Chave k : q->ks) {
            k.t = noQuadro(g_d.agulha + k.t - ini);
            k.tk = base + std::llround((k.t - b0) * kTicks);
            k.origem = base;
            k.sel = true;
            std::erase_if(p.ks, [&](const Chave& x) { return x.tk == k.tk; });
            p.ks.insert(std::upper_bound(p.ks.begin(), p.ks.end(), k, [](const Chave& x, const Chave& y) { return x.tk < y.tk; }), k);
        }
        feitos++;
    }
    if (!feitos) g_erro = "O que foi copiado é de outro tipo";
    terminar();
}
// Keyframe novo no meio da curva, sem mudar o desenho dela.
void criar(int ip, double t) {
    Prop& p = g_d.ps[ip];
    t = noQuadro(t);
    for (int i = 0; i + 1 < (int)p.ks.size(); i++) {
        if (t <= p.ks[i].t || t >= p.ks[i + 1].t) continue;
        comecar_mudanca();
        Chave n = p.ks[i];
        n.reto = 0;
        n.tk = p.ks[i].tk + std::llround((t - p.ks[i].t) * kTicks);
        n.t = t;
        if (p.ks[i].modo != kParada && suaviza(p)) {
            Bez z = bez(p, i);
            double u = achaU(z, t), T0 = t - z.t[0], T1 = z.t[3] - t;
            auto corta = [&](const double* q, double* e, double* d) {
                double a = q[0] + (q[1] - q[0]) * u, b = q[1] + (q[2] - q[1]) * u, c = q[2] + (q[3] - q[2]) * u, m = a + (b - a) * u, o = b + (c - b) * u;
                e[0] = a; e[1] = m; d[0] = o; d[1] = c;
            };
            double et[2], dt[2], ev[2], dv[2];
            corta(z.t, et, dt);
            corta(z.v, ev, dv);
            firmar(p, i);
            firmar(p, i + 1);
            n.v = cub(z.v, u);
            n.modo = kBezier;
            auto poe = [](double* a, double dt, double dv, double T) { double i = std::clamp(dt / T, .001, 1.); a[0] = dv / (i * T); a[1] = i; };
            poe(p.ks[i].a + 2, et[0] - z.t[0], ev[0] - z.v[0], T0);
            poe(n.a, t - et[1], n.v - ev[1], T0);
            poe(n.a + 2, dt[0] - t, dv[0] - n.v, T1);
            poe(p.ks[i + 1].a, z.t[3] - dt[1], z.v[3] - dv[1], T1);
        }
        // Ponto e cor: o valor do meio quem sabe é o Premiere.
        n.txt = p.tipo == 0 ? escrito(n.v) : p.tipo == 3 || n.modo == kParada ? n.txt : "?";
        if (p.tipo == 2 && n.txt == "?") { g_erro = "Crie o keyframe de cor pelo Premiere"; repintar(); return; }
        selecionarNada();
        n.sel = true;
        p.ks.insert(p.ks.begin() + i + 1, n);
        terminar();
        return;
    }
}

std::vector<Salva> lerSalvas() {
    std::vector<Salva> r;
    for (auto& s : partir(estreito(lerReg(L"Salvas")), ';')) {
        auto v = partir(s, ',');
        if (v.size() >= 4 && r.size() < 40) r.push_back({{std::clamp(numero(v[0]), 0., 1.), std::clamp(numero(v[1]), -5., 5.), std::clamp(numero(v[2]), 0., 1.), std::clamp(numero(v[3]), -5., 5.)}, v.size() > 4 ? largo(v[4]) : L""});
    }
    return r;
}
void gravarSalvas() {
    std::string s;
    for (auto& c : g_salvas) s += (s.empty() ? "" : ";") + escrito(c.x1) + "," + escrito(c.y1) + "," + escrito(c.x2) + "," + escrito(c.y2) + (c.nome.empty() ? "" : "," + estreito(c.nome));
    gravarReg(L"Salvas", largo(s));
}
Curva g_porNomear{};
// O texto vai para o registro separado por vírgula e ponto e vírgula.
void salvarCom(std::wstring nome) {
    for (wchar_t& c : nome) if (c == L',' || c == L';' || c < 32) c = L' ';
    size_t a = nome.find_first_not_of(L' ');
    nome = a == std::wstring::npos ? L"" : nome.substr(a, nome.find_last_not_of(L' ') - a + 1);
    if (g_salvas.size() >= 40) return;
    g_salvas.insert(g_salvas.begin(), Salva{g_porNomear, nome});
    g_rola = 0;
    g_prontas = true;
    gravarSalvas();
    repintar();
}
void salvarAtual() {
    if (g_salvas.size() >= 40) return;
    bool feito = false;
    cadaTrecho([&](Prop& p, int i) {
        Bez z = bez(p, i);
        double T = z.t[3] - z.t[0], D = z.v[3] - z.v[0];
        if (feito || !suaviza(p) || p.ks[i].modo == kParada || std::fabs(D) < 1e-9) return;
        g_porNomear = Curva{(z.t[1] - z.t[0]) / T, (z.v[1] - z.v[0]) / D, (z.t[2] - z.t[0]) / T, (z.v[2] - z.v[0]) / D};
        feito = true;
    });
    if (feito) PostMessageW(g_ctl, kNomear, 0, 0); else g_erro = "Selecione um trecho em que o valor muda";
    repintar();
}

void selecao(int i, bool junta) {
    const std::string p = g_d.ps[i].id;
    if (junta) { if (g_ativas.count(p) && g_ativas.size() > 1) g_ativas.erase(p); else g_ativas.insert(p); }
    else { g_ativas = {p}; g_principal = p; }
    for (auto& q : g_d.ps) if (!ativa(q)) for (auto& k : q.ks) k.sel = false;
    g_livre = false;
}
// As propriedades agrupadas por efeito, como na lista ao lado.
void menuPropriedades() {
    if (g_d.ps.empty()) return;
    HMENU m = CreatePopupMenu();
    std::vector<std::string> ids;
    std::string antes;
    for (auto& p : g_d.ps) {
        auto v = partir(p.id, ',');
        std::string g = v[0] + "," + (v.size() > 1 ? v[1] : "");
        if (g != antes && !p.grupo.empty()) { if (!ids.empty()) AppendMenuW(m, MF_SEPARATOR, 0, nullptr); AppendMenuW(m, MF_STRING | MF_GRAYED, 0, largo(p.grupo).c_str()); }
        antes = g;
        ids.push_back(p.id);
        AppendMenuW(m, MF_STRING | (ativa(p) ? MF_CHECKED : 0), kFicha + ids.size() - 1, largo(p.nome).c_str());
    }
    POINT q = {8, 28};
    q = praFora(q);
    ClientToScreen(g_graf.h, &q);
    int id = TrackPopupMenu(m, TPM_RETURNCMD | TPM_NONOTIFY, q.x, q.y, 0, g_graf.h, nullptr);
    DestroyMenu(m);
    // Com o menu aberto os dados podem ter sido relidos: vale a identidade, e não a posição.
    if (id) for (size_t i = 0; i < g_d.ps.size(); i++) if (g_d.ps[i].id == ids[id - kFicha]) { selecao((int)i, GetKeyState(VK_CONTROL) < 0 || GetKeyState(VK_SHIFT) < 0); break; }
}

void menuPais(const std::vector<std::vector<std::string>>& l) {
    HMENU m = CreatePopupMenu();
    const std::string filho = g_lig.filho, pai = g_lig.pai;
    AppendMenuW(m, MF_STRING | (pai.empty() ? MF_CHECKED : 0), kOpcaoPai, fala::em(L"None", L"Nenhum", L"Ninguno"));
    AppendMenuW(m, MF_STRING, kOpcaoNull, fala::em(L"New control null", L"Novo null de controle", L"Nuevo nulo de control"));
    AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
    for (size_t i = 0; i < l.size(); i++) {
        std::wstring n;
        for (wchar_t c : largo(l[i][2])) { n += c; if (c == L'&') n += c; }
        AppendMenuW(m, MF_STRING | (l[i][1] == pai ? MF_CHECKED : 0), kOpcaoPai + 1 + i, n.c_str());
    }
    POINT q = {8, kBarra + 24};
    for (auto& a : g_alvos) if (a.id == kListaPai) q = {a.r.left, a.r.bottom + 1};
    q = praFora(q);
    ClientToScreen(g_graf.h, &q);
    int id = TrackPopupMenu(m, TPM_RETURNCMD | TPM_NONOTIFY, q.x, q.y, 0, g_graf.h, nullptr);
    DestroyMenu(m);
    if (!id) return;
    if (id == kOpcaoNull) { mandar("PN"); return; }
    std::string novo = id == kOpcaoPai ? "" : l[id - kOpcaoPai - 1][1];
    if (novo != pai) mandar("PS\t" + filho + "\t" + novo);
}

// Quantas vezes cada curva foi aplicada. A chave é o desenho dela: o lugar na lista muda quando a pessoa salva outra.
std::map<std::string, int> g_usos;
std::string chaveDe(const Curva& c) { char b[80]; snprintf(b, sizeof b, "%.3f,%.3f,%.3f,%.3f", c.x1, c.y1, c.x2, c.y2); return b; }
void lerUsos() {
    g_usos.clear();
    for (auto& s : partir(estreito(lerReg(L"Usos")), ';')) if (size_t i = s.find('='); i != std::string::npos && g_usos.size() < 60) g_usos[s.substr(0, i)] = std::clamp(atoi(s.c_str() + i + 1), 0, 1000);
}
void usou(const Curva& c) {
    // Perto do limite tudo cai pela metade: o que se usa hoje pesa mais que o de meses atrás.
    if (++g_usos[chaveDe(c)] > 100) for (auto& u : g_usos) u.second /= 2;
    std::erase_if(g_usos, [](auto& u) { return u.second <= 0; });
    std::string s;
    for (auto& [k, n] : g_usos) s += (s.empty() ? "" : ";") + k + "=" + std::to_string(n);
    gravarReg(L"Usos", largo(s));
}
void ocuparTudo(bool tudo);
void comando(int id) {
    // O clique pode chegar antes do redesenho, com o botão de algo que já não existe.
    if (id >= kNome ? id - kNome >= (int)g_d.ps.size() : id >= kFicha && id < kPreset ? id - kFicha >= (int)g_d.ps.size() : id >= kSalva && id < kMais && id - kSalva >= (int)g_salvas.size()) return;
    if (id >= kFicha && id < kPreset) selecao(id - kFicha, false);
    else if (id >= kNome) g_principal = g_d.ps[id - kNome].id;
    else if (id >= kPreset && id < kSalva) { usou(kProntas[id - kPreset].c); aplicar(kProntas[id - kPreset].c); }
    else if (id >= kSalva && id < kMais) { usou(g_salvas[id - kSalva]); aplicar(g_salvas[id - kSalva]); }
    else switch (id) {
        case kMais: salvarAtual(); break;
        case kPropriedade: menuPropriedades(); break;
        case kValor: case kVelocidade: g_velocidade = id == kVelocidade; g_livre = false; gravarReg(L"Velocidade", g_velocidade ? L"1" : L"0"); break;
        case kRecolher: g_prontas = !g_prontas; gravarReg(L"Prontas", g_prontas ? L"1" : L"0"); break;
        case kDesfazer: mandar("Z"); break;
        case kListaPai: if (g_lig.ok) { g_lig.pediu = GetTickCount64(); mandar("PL\t" + g_lig.filho); } break;
        case kAtualizaPai: if (g_lig.ok) mandar("PR"); break;
        case kTransformar: g_caixa = !g_caixa; gravarReg(L"Caixa", g_caixa ? L"1" : L"0"); break;
        case kEnquadrar: enquadrar(true); break;
        case kInteiro: ocuparTudo(!g_inteiro); return;
        case kCopiar: copiar(); break;
        case kColar: colar(); break;
        case kEspelhar: espelhar(); break;
        case kApagar: apagar(); break;
        case kTudo:
            for (auto& p : g_d.ps) if (ativa(p)) for (auto& k : p.ks) k.sel = true;
            break;
        case kSuave: case kEntrada: case kSaida: case kFerReta: case kFerParada: tipoDe(id); break;
    }
    repintar();
}

// ------------------------------------------------------------------ mouse e teclado

Acerto oQueTem(POINT m) {
    for (auto& a : g_alvos) if (PtInRect(&a.r, m)) return {kBotao, a.id, 0, 0};
    if (g_d.ps.empty() || !PtInRect(&g_rArea, m)) return {};
    Acerto r;
    float perto = 9 * 9;
    auto ve = [&](float x, float y, Acerto a) { float d = (x - m.x) * (x - m.x) + (y - m.y) * (y - m.y); if (d < perto) { perto = d; r = a; } };
    for (int p = 0; p < (int)g_d.ps.size(); p++) if (ativa(g_d.ps[p])) for (int i = 0; i < (int)g_d.ps[p].ks.size(); i++) for (int s = 0; s < 2; s++) ve(px(g_d.ps[p].ks[i].t), py(g_d.ps[p], altura(g_d.ps[p], i, s)), {kKf, p, i, 0});
    if (r.t) return r;
    perto = 11 * 11;
    for (int p = 0; p < (int)g_d.ps.size(); p++) if (ativa(g_d.ps[p])) for (int i = 0; i < (int)g_d.ps[p].ks.size(); i++) for (int s = 0; s < 2; s++) {
        D2D1_POINT_2F q;
        if (lugarAlca(g_d.ps[p], i, s, q)) ve(q.x, q.y, {kAlca, p, i, s});
    }
    if (r.t) return r;
    D2D1_RECT_F c;
    bool tem = caixa(c);
    if (tem) for (int i = 0; i < 8; i++) if (temCanto(i)) { auto q = canto(c, i); ve(q.x, q.y, {kAlcaCaixa, i, 0, 0}); }
    if (r.t) return r;
    double t = tx(m.x);
    for (int p = 0; p < (int)g_d.ps.size(); p++) {
        Prop& q = g_d.ps[p];
        if (!ativa(q)) continue;
        for (int i = 0; i + 1 < (int)q.ks.size(); i++) {
            if (t < q.ks[i].t || t > q.ks[i + 1].t) continue;
            // Trecho quase em pé: a distância até a linha, e não só na vertical.
            float a = py(q, alturaEm(q, tx(m.x - 4))), b = py(q, alturaEm(q, tx(m.x + 4)));
            if (m.y >= std::min(a, b) - 6 && m.y <= std::max(a, b) + 6) return {kCurva, p, i, 0};
        }
    }
    if (tem && m.x > c.left && m.x < c.right && m.y > c.top && m.y < c.bottom) return {kDentro, 0, 0, 0};
    return {};
}

void moverAlca(POINT m, bool livre) {
    Prop& p = g_d.ps[g_arr.p];
    const Prop& v = g_antes[g_arr.p];
    p.ks[g_arr.k] = v.ks[g_arr.k];
    firmar(p, g_arr.k);
    Chave& k = p.ks[g_arr.k];
    const Chave& o = p.ks[g_arr.k + (g_arr.lado ? 1 : -1)];
    bool juntas = !livre && g_arr.k > 0 && g_arr.k + 1 < (int)p.ks.size() && std::fabs(k.a[0] - k.a[2]) < 1e-6 * (1 + std::fabs(k.a[0]));
    bool emv = emVel(p);
    double T = std::fabs(o.t - k.t), dt = g_arr.lado ? tx(m.x) - k.t : k.t - tx(m.x), dv = doN(p, ny(m.y)) - (emv ? 0 : k.v);
    // Perto da horizontal gruda: é a suavização comum. Alt solta, e separa os dois lados.
    if (!livre && std::fabs(py(p, emv ? 0 : k.v) - m.y) < 6) dv = 0;
    double inf = std::clamp(dt / T, .001, 1.);
    if (emv) dv *= (g_arr.lado ? 1 : -1) * inf * T;
    if (p.tipo == 1) dv = o.v > k.v ? std::clamp(dv, 0., o.v - k.v) : std::clamp(dv, o.v - k.v, 0.);
    double vel = (g_arr.lado ? dv : -dv) / (inf * T);
    k.a[g_arr.lado ? 3 : 1] = inf;
    k.a[g_arr.lado ? 2 : 0] = vel;
    if (juntas && p.tipo == 0) k.a[g_arr.lado ? 0 : 2] = vel;
}

void moverChaves(POINT m) {
    double dt = tx(m.x) - tx(g_arr.em.x), dn = ny(m.y) - ny(g_arr.em.y);
    if (GetKeyState(VK_SHIFT) < 0) { if (std::abs(m.x - g_arr.em.x) > std::abs(m.y - g_arr.em.y)) dn = 0; else dt = 0; }
    if (g_velocidade) dn = 0;  // ali a altura é a velocidade, e quem muda isso é a alça
    // Gruda na agulha com o keyframe que foi pego.
    const Chave* pego = nullptr;
    for (auto& p : g_antes) if (p.id == g_arr.clique && g_arr.k < (int)p.ks.size()) pego = &p.ks[g_arr.lado];
    if (pego && dt && std::fabs(px(pego->t + dt) - px(g_d.agulha)) < 5) dt = g_d.agulha - pego->t;
    double menor = 1e300;
    for (auto& p : g_antes) if (ativa(p)) for (auto& k : p.ks) if (k.sel) menor = std::min(menor, k.t);
    dt = noQuadro(std::max(dt, -menor));
    refazer(false, [&](const Prop& p, double& t, double& v) { t += dt; v += dn * (p.hi - p.lo); });
}

void escalar(POINT m) {
    int a = g_arr.alvo.a;
    bool mt = a != 1 && a != 5, mv = a != 3 && a != 7, esq = a == 0 || a >= 6, cima = a <= 2, meio = GetKeyState(VK_CONTROL) < 0;
    double ct = meio ? (g_arr.t0 + g_arr.t1) / 2 : esq ? g_arr.t1 : g_arr.t0, cn = meio ? (g_arr.n0 + g_arr.n1) / 2 : cima ? g_arr.n0 : g_arr.n1;
    double bt = esq ? g_arr.t0 : g_arr.t1, bn = cima ? g_arr.n1 : g_arr.n0;
    double st = mt && std::fabs(bt - ct) > 1e-9 ? (bt + tx(m.x) - tx(g_arr.em.x) - ct) / (bt - ct) : 1;
    double sn = mv && std::fabs(bn - cn) > 1e-9 ? (bn + ny(m.y) - ny(g_arr.em.y) - cn) / (bn - cn) : 1;
    // Virar no tempo tem o comando próprio: aqui os keyframes não podem se cruzar.
    st = std::max(st, .02);
    refazer(false, [&](const Prop& p, double& t, double& v) { t = ct + (t - ct) * st; if (mv) v = doN(p, cn + (noN(p, v) - cn) * sn); });
}

bool aoVivo() {  // só valor e curva; tempo novo espera soltar
    int n = 0;
    for (size_t i = 0; i < g_d.ps.size() && i < g_antes.size(); i++) {
        if (g_d.ps[i].ks.size() != g_antes[i].ks.size()) return false;
        for (size_t j = 0; j < g_d.ps[i].ks.size(); j++) { if (g_d.ps[i].ks[j].tk != g_antes[i].ks[j].tk) return false; n += !igual(g_d.ps[i].ks[j], g_antes[i].ks[j]); }
    }
    return n > 0 && n <= 40;  // 40 de uma vez levam uns 60 ms no script
}

void soltarArrasto(bool vale) {
    if (g_arr.g == kParado || g_arr.g == kPuxaPai) return;
    Gesto g = g_arr.g;
    KillTimer(g_ctl, kRelogioVivo);
    if (g == kPuxaAlca || g == kMoveKf || g == kEscala) {
        bool mexeu = g_arr.mexeu;
        if (!vale) g_d.ps = g_antes;
        g_arr.g = kParado;
        if (!vale) { if (!g_mandadas.empty()) gravar('V'); g_mandadas.clear(); }
        else if (mexeu) { gravar('G'); for (auto& p : g_d.ps) for (auto& k : p.ks) k.origem = k.tk; }
    } else if (g == kLaco && vale && g_arr.mexeu) {
        D2D1_RECT_F q = {(float)std::min(g_arr.em.x, g_arr.ate.x), (float)std::min(g_arr.em.y, g_arr.ate.y), (float)std::max(g_arr.em.x, g_arr.ate.x), (float)std::max(g_arr.em.y, g_arr.ate.y)};
        for (auto& p : g_d.ps) if (ativa(p)) for (int i = 0; i < (int)p.ks.size(); i++) for (int s = 0; s < 2; s++) { float x = px(p.ks[i].t), y = py(p, altura(p, i, s)); if (x >= q.left && x <= q.right && y >= q.top && y <= q.bottom) p.ks[i].sel = true; }
    }
    g_arr = {};
    SetTimer(g_ctl, kRelogioLer, 250, nullptr);
    repintar();
}

// ------------------------------------------------------------------ menu "Presets de curva"

// O desenho da curva como ícone de menu. Cinza médio: serve ao menu claro e ao escuro.
HBITMAP iconeDe(const Curva& c, int lado) {
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), lado, -lado, 1, 32, BI_RGB};
    DWORD* px = nullptr;
    HBITMAP b = CreateDIBSection(nullptr, &bi, DIB_RGB_COLORS, (void**)&px, nullptr, 0);
    if (!b) return nullptr;
    double lo = std::min({0., c.y1, c.y2}), hi = std::max({1., c.y1, c.y2}), bx[] = {0, c.x1, c.x2, 1}, by[] = {0, c.y1, c.y2, 1}, m = lado * .14, l = lado - 2 * m, meia = lado / 28.;
    double X[33], Y[33];
    for (int i = 0; i <= 32; i++) { X[i] = m + l * cub(bx, i / 32.); Y[i] = m + l * (1 - (cub(by, i / 32.) - lo) / (hi - lo)); }
    for (int y = 0; y < lado; y++) for (int x = 0; x < lado; x++) {
        double d = 1e9;
        for (int i = 0; i < 32; i++) {
            double ax = X[i], ay = Y[i], dx = X[i + 1] - ax, dy = Y[i + 1] - ay, t = std::clamp(((x + .5 - ax) * dx + (y + .5 - ay) * dy) / std::max(1e-9, dx * dx + dy * dy), 0., 1.);
            d = std::min(d, std::hypot(x + .5 - ax - t * dx, y + .5 - ay - t * dy));
        }
        DWORD a = (DWORD)std::lround(255 * std::clamp(meia + .5 - d, 0., 1.)), k = a * 150 / 255;
        px[y * lado + x] = a << 24 | k << 16 | k << 8 | k;
    }
    return b;
}
// base: somada aos números, para não bater com os comandos do Premiere.
struct MenuCurvas {
    HMENU m = nullptr, tira = nullptr;
    std::vector<HBITMAP> bs;
    MenuCurvas(UINT base, HWND dono, bool podeSalvar) {
        m = CreatePopupMenu(); tira = CreatePopupMenu();
        int lado = MulDiv(16, std::max(96u, (GetDpiForWindow)(dono)), 96), n = (int)g_salvas.size();
        auto poe = [&](HMENU q, UINT id, const std::wstring& t, const Curva& c) {
            HBITMAP b = iconeDe(c, lado);
            if (b) bs.push_back(b);
            MENUITEMINFOW i{};
            i.cbSize = sizeof i;
            i.fMask = MIIM_ID | MIIM_STRING | (b ? MIIM_BITMAP : 0);
            i.wID = base + id; i.dwTypeData = (LPWSTR)t.c_str(); i.hbmpItem = b;
            InsertMenuItemW(q, GetMenuItemCount(q), TRUE, &i);
        };
        for (int i = 0; i < (int)std::size(kProntas); i++) poe(m, kPreset + i, kProntas[i].nome(), kProntas[i].c);
        if (n) AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
        for (int i = 0; i < n; i++) { std::wstring t; for (wchar_t c : nomeDe(i)) { t += c; if (c == L'&') t += c; } poe(m, kSalva + i, t, g_salvas[i]); poe(tira, kTira + i, t, g_salvas[i]); }
        AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
        AppendMenuW(m, MF_STRING | (podeSalvar && n < 40 ? 0 : MF_GRAYED), base + kMais, fala::em(L"Add preset…", L"Adicionar preset…", L"Añadir preajuste…"));
        AppendMenuW(m, MF_POPUP | (n ? 0 : MF_GRAYED), (UINT_PTR)tira, fala::em(L"Delete preset", L"Excluir preset", L"Eliminar preajuste"));
    }
    ~MenuCurvas() { for (HBITMAP b : bs) DeleteObject(b); }  // os menus vão embora com o de cima
};
void tirarSalva(int i) {
    if (i < 0 || i >= (int)g_salvas.size()) return;
    g_salvas.erase(g_salvas.begin() + i);
    g_sobre = {};
    gravarSalvas();
    repintar();
}

void menu(HWND h) {
    HMENU m = CreatePopupMenu();
    MenuCurvas curvas(0, h, true);
    AppendMenuW(m, MF_POPUP, (UINT_PTR)curvas.m, fala::em(L"Curve presets", L"Presets de curva", L"Preajustes de curva"));
    AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
    bool sel = selecionados() > 0;
    auto poe = [&](int id, const wchar_t* t, bool pode = true) { AppendMenuW(m, MF_STRING | (pode ? 0 : MF_GRAYED), id, t); };
    poe(kSuave, fala::em(L"Easy ease\tF9", L"Suavizar\tF9", L"Suavizar\tF9")); poe(kEntrada, fala::em(L"Ease in", L"Suavizar a chegada", L"Suavizar la llegada")); poe(kSaida, fala::em(L"Ease out", L"Suavizar a saída", L"Suavizar la salida")); poe(kFerReta, fala::em(L"Linear", L"Reta", L"Recta")); poe(kFerParada, fala::em(L"Hold", L"Parada", L"Mantener"));
    AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
    poe(kCopiar, fala::em(L"Copy\tCtrl+C", L"Copiar\tCtrl+C", L"Copiar\tCtrl+C"), sel); poe(kColar, fala::em(L"Paste at playhead\tCtrl+V", L"Colar na agulha\tCtrl+V", L"Pegar en el cabezal\tCtrl+V"), !g_copia.empty()); poe(kEspelhar, fala::em(L"Reverse in time", L"Inverter no tempo", L"Invertir en el tiempo"), selecionados() > 1); poe(kApagar, fala::em(L"Delete\tDelete", L"Apagar\tDelete", L"Eliminar\tSupr"), sel);
    AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
    poe(kTudo, fala::em(L"Select all\tCtrl+A", L"Selecionar tudo\tCtrl+A", L"Seleccionar todo\tCtrl+A")); poe(kEnquadrar, fala::em(L"Fit\tF", L"Enquadrar\tF", L"Encuadrar\tF"));
    AppendMenuW(m, MF_STRING | (g_caixa ? MF_CHECKED : 0), kTransformar, fala::em(L"Transform box", L"Caixa de transformar", L"Caja de transformación"));
    POINT p;
    GetCursorPos(&p);
    int id = TrackPopupMenu(m, TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON, p.x, p.y, 0, h, nullptr);
    DestroyMenu(m);
    if (id >= kTira) tirarSalva(id - kTira);
    else if (id) comando(id);
}

HINSTANCE eu() {
    HMODULE m = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)&eu, &m);
    return m;
}
std::wstring classeDe(const wchar_t* n) { wchar_t b[96]; swprintf(b, 96, L"%ls-%p", n, (void*)eu()); return b; }

// ------------------------------------------------------------------ laço até o clipe pai
// Segue o da Sinuosa, de Felix (FelyxArk), Apache 2.0. A API não diz que clipe está
// sob o mouse: cada parada vira um clique só na janela da timeline, o Premiere marca o
// clipe e o agente responde se ele serve. No fim a seleção de antes volta.

struct {
    HWND fio = nullptr, linhas = nullptr, foco = nullptr;  // o desenho, a timeline, quem tinha o foco
    ID2D1DCRenderTarget* rt = nullptr;
    int div = 0, n = 0, fotos = 0;
    bool pronto = false, solto = false;  // o agente já guardou a seleção; a pessoa já soltou
    bool semTimeline = false;
    bool procurou = false, andou = false, bom = false;
    POINT de{}, ante{}, uc{-9999, -9999};
    ULONGLONG t0 = 0, parou = 0, clicou = 0;
    std::wstring nome;
} g_laco;
HWND g_soMeus = nullptr;  // com o laço aberto, só os nossos cliques entram na timeline
LPARAM g_meuLugar = 0;

int longe(POINT a, POINT b) { return std::max(std::abs(a.x - b.x), std::abs(a.y - b.y)); }
bool abaixada(int vk) {
    if (GetSystemMetrics(SM_SWAPBUTTON)) vk = vk == VK_LBUTTON ? VK_RBUTTON : vk == VK_RBUTTON ? VK_LBUTTON : vk;
    return GetAsyncKeyState(vk) & 0x8000;
}

double brilho(COLORREF c);
std::wstring classeDe(const wchar_t* base);
HINSTANCE eu();
// ------------------------------------------------------------------ nome do preset

// Janela solta, sem laço próprio: se o mod for desligado com ela aberta, basta destruí-la.
// As teclas chegam direto (ver teclado), sem virar atalho do Premiere.
struct { HWND h = nullptr, edit = nullptr, antes = nullptr; HFONT f = nullptr; HBRUSH fundo = nullptr; RECT ok{}, nao{}; int sobre = 0; COLORREF cf = 0, ct = 0; } g_nome;
void fecharNome(bool salva) {
    if (!g_nome.h) return;
    if (salva) {
        wchar_t t[64] = L"";
        GetWindowTextW(g_nome.edit, t, 64);
        salvarCom(t);
    }
    HWND volta = g_nome.antes;
    DestroyWindow(g_nome.h);
    if (volta && IsWindow(volta)) SetFocus(volta);
}
LRESULT CALLBACK procNome(HWND h, UINT m, WPARAM w, LPARAM l) {
    POINT pt = {GET_X_LPARAM(l), GET_Y_LPARAM(l)};
    switch (m) {
    case WM_ERASEBKGND: return 1;
    case WM_SETFOCUS: if (g_nome.edit) SetFocus(g_nome.edit); return 0;
    case WM_CTLCOLOREDIT: SetTextColor((HDC)w, g_nome.ct); SetBkColor((HDC)w, g_nome.cf); return (LRESULT)g_nome.fundo;
    case WM_PAINT: {
        PAINTSTRUCT ps;
        HDC d = BeginPaint(h, &ps);
        RECT c, e;
        GetClientRect(h, &c);
        GetWindowRect(g_nome.edit, &e);
        MapWindowPoints(nullptr, h, (POINT*)&e, 2);
        int esc = GetDpiForWindow(h), s = brilho(g_fundo) < .2 ? 1 : -1;
        auto enche = [&](RECT r, COLORREF k) { HBRUSH b = CreateSolidBrush(k); FillRect(d, &r, b); DeleteObject(b); };
        enche(c, clareia(g_fundo, 50 * s));
        InflateRect(&c, -1, -1);
        enche(c, clareia(g_fundo, 8 * s));
        InflateRect(&e, MulDiv(7, esc, 96), MulDiv(5, esc, 96));
        enche(e, g_destaque);
        InflateRect(&e, -1, -1);
        enche(e, g_nome.cf);
        HGDIOBJ velha = SelectObject(d, g_nome.f);
        SetBkMode(d, TRANSPARENT);
        SetTextColor(d, g_nome.ct);
        RECT t = {MulDiv(14, esc, 96), MulDiv(8, esc, 96), c.right, MulDiv(30, esc, 96)};
        DrawTextW(d, fala::em(L"Preset name", L"Nome do preset", L"Nombre del preajuste"), -1, &t, DT_SINGLELINE | DT_VCENTER);
        for (int i = 1; i <= 2; i++) {
            RECT b = i == 1 ? g_nome.ok : g_nome.nao;
            enche(b, clareia(g_fundo, (i == 1 ? 46 : 22) * s + (g_nome.sobre == i ? 14 * s : 0)));
            DrawTextW(d, i == 1 ? fala::em(L"Save", L"Salvar", L"Guardar") : fala::em(L"Cancel", L"Cancelar", L"Cancelar"), -1, &b, DT_SINGLELINE | DT_VCENTER | DT_CENTER);
        }
        SelectObject(d, velha);  // presa no DC, ela não seria apagada
        EndPaint(h, &ps);
        return 0;
    }
    case WM_MOUSEMOVE: {
        int s = PtInRect(&g_nome.ok, pt) ? 1 : PtInRect(&g_nome.nao, pt) ? 2 : 0;
        if (s != g_nome.sobre) { g_nome.sobre = s; InvalidateRect(h, nullptr, FALSE); }
        TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0};
        TrackMouseEvent(&t);
        return 0;
    }
    case WM_MOUSELEAVE: g_nome.sobre = 0; InvalidateRect(h, nullptr, FALSE); return 0;
    case WM_LBUTTONUP: if (PtInRect(&g_nome.ok, pt)) fecharNome(true); else if (PtInRect(&g_nome.nao, pt)) fecharNome(false); return 0;
    case WM_CLOSE: fecharNome(false); return 0;
    case WM_NCDESTROY:
        DeleteObject(g_nome.f); DeleteObject(g_nome.fundo);
        g_nome = {};
        break;
    }
    return DefWindowProcW(h, m, w, l);
}
void abrirNome() {
    if (g_nome.h) fecharNome(false);
    POINT p;
    GetCursorPos(&p);
    HWND dono = GetAncestor(g_pai, GA_ROOT);
    MONITORINFO mi{};
    mi.cbSize = sizeof mi;
    if (!dono || !GetMonitorInfoW(MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST), &mi)) return;
    int esc = GetDpiForWindow(dono);
    auto e = [&](int v) { return MulDiv(v, esc, 96); };
    int l = e(290), a = e(108);
    int x = std::clamp<int>(p.x - l / 2, mi.rcWork.left, std::max<int>(mi.rcWork.left, mi.rcWork.right - l)), y = std::clamp<int>(p.y - a - e(12), mi.rcWork.top, std::max<int>(mi.rcWork.top, mi.rcWork.bottom - a));
    int s = brilho(g_fundo) < .2 ? 1 : -1;
    g_nome.antes = GetFocus();
    g_nome.cf = clareia(g_fundo, s > 0 ? -8 : 12);
    g_nome.ct = s > 0 ? RGB(224, 224, 224) : RGB(20, 20, 20);
    g_nome.fundo = CreateSolidBrush(g_nome.cf);
    g_nome.f = CreateFontW(-e(12), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
    g_nome.ok = {l - e(14) - e(76), a - e(36), l - e(14), a - e(12)};
    g_nome.nao = {g_nome.ok.left - e(8) - e(76), g_nome.ok.top, g_nome.ok.left - e(8), g_nome.ok.bottom};
    g_nome.h = CreateWindowExW(WS_EX_TOOLWINDOW, classeDe(L"ThCurvasNome").c_str(), fala::em(L"Preset name", L"Nome do preset", L"Nombre del preajuste"), WS_POPUP | WS_CLIPCHILDREN, x, y, l, a, dono, nullptr, eu(), nullptr);
    if (!g_nome.h) { DeleteObject(g_nome.f); DeleteObject(g_nome.fundo); g_nome = {}; return; }
    std::wstring sugestao = fala::em(L"My curve ", L"Minha ", L"Mi curva ") + std::to_wstring(g_salvas.size() + 1);
    g_nome.edit = CreateWindowExW(0, L"EDIT", sugestao.c_str(), WS_CHILD | WS_VISIBLE | ES_AUTOHSCROLL, e(21), e(39), l - e(42), e(17), g_nome.h, nullptr, eu(), nullptr);
    SendMessageW(g_nome.edit, WM_SETFONT, (WPARAM)g_nome.f, FALSE);
    SendMessageW(g_nome.edit, EM_LIMITTEXT, 40, 0);
    SendMessageW(g_nome.edit, EM_SETSEL, 0, -1);
    ShowWindow(g_nome.h, SW_SHOWNOACTIVATE);
    SetForegroundWindow(g_nome.h);
    SetFocus(g_nome.edit);
}
// Verdadeiro se a tecla era da caixa de nome.
bool teclaNoNome(const MSG& m) {
    if (!g_nome.h || (m.hwnd != g_nome.edit && m.hwnd != g_nome.h) || m.message < WM_KEYFIRST || m.message > WM_KEYLAST) return false;
    if (m.message == WM_KEYDOWN && (m.wParam == VK_RETURN || m.wParam == VK_ESCAPE)) { fecharNome(m.wParam == VK_RETURN); return true; }
    if (m.message == WM_KEYDOWN && m.wParam == 'A' && GetKeyState(VK_CONTROL) < 0) { SendMessageW(g_nome.edit, EM_SETSEL, 0, -1); return true; }
    TranslateMessage(&m);
    DispatchMessageW(&m);
    return true;
}

// O submenu Window > Timelines: ele, o menu onde está e a posição deste na barra.
// O nome é o que o Premiere usa em cada idioma dele ($$$/Premiere/Libraries/UIF/Timelines nos dicionários, igual do 2020 ao 2027).
// Só com o nome em inglês, em qualquer outro idioma a timeline nunca recebia o foco.
constexpr const wchar_t* kTimelines[] = {L"Timelines", L"Linhas de tempo", L"L\u00edneas de tiempo", L"S\u00e9quences", L"Schnittfenster", L"Timeline",
                                         L"\u30bf\u30a4\u30e0\u30e9\u30a4\u30f3(T)", L"\ud0c0\uc784\ub77c\uc778(T)", L"\u0422\u0430\u0439\u043c\u043b\u0430\u0439\u043d\u044b", L"\u65f6\u95f4\u8f74(T)"};
struct Timelines { HWND h = nullptr; HMENU lista = nullptr, dono = nullptr; int onde = -1; };
bool acharTimelines(HMENU m, Timelines& a, int fundo = 0) {
    for (int i = 0; m && fundo < 4 && i < GetMenuItemCount(m); i++) {
        HMENU u = GetSubMenu(m, i);
        if (!u) continue;
        wchar_t t[128] = L"";
        std::wstring s;
        GetMenuStringW(m, i, t, 128, MF_BYPOSITION);
        for (wchar_t* p = t; *p && *p != L'\t'; p++) if (*p != L'&') s += *p;
        if (fundo && std::find(std::begin(kTimelines), std::end(kTimelines), s) != std::end(kTimelines)) a.lista = u, a.dono = m;
        else if (!acharTimelines(u, a, fundo + 1)) continue;
        if (!fundo) a.onde = i;
        return true;
    }
    return false;
}
UINT marcado(HMENU m) {
    for (int i = 0; i < GetMenuItemCount(m); i++) {
        if (HMENU u = GetSubMenu(m, i)) { if (UINT r = marcado(u)) return r; }
        else if (GetMenuState(m, i, MF_BYPOSITION) & MF_CHECKED) return GetMenuItemID(m, i);
    }
    return 0;
}
// O comando da sequência aberta só leva o foco para a timeline dela: o foco diz qual janela é.
bool chamarTimeline() {
    Timelines a;
    EnumThreadWindows(GetCurrentThreadId(), [](HWND h, LPARAM l) -> BOOL {
        auto& a = *(Timelines*)l;
        if (IsWindowVisible(h) && acharTimelines(GetMenu(h), a)) { a.h = h; return FALSE; }
        return TRUE;
    }, (LPARAM)&a);
    if (!a.h) return false;
    // O Premiere só atualiza as marcas quando o menu abre; este aviso pede isso sem abrir nada.
    // Ele joga fora o submenu antigo e cria outro: o que foi achado antes já não existe.
    SendMessageW(a.h, WM_INITMENUPOPUP, (WPARAM)a.dono, a.onde);
    a.lista = nullptr;
    if (!acharTimelines(GetMenu(a.h), a)) return false;
    UINT id = marcado(a.lista);
    if (id) SendMessageW(a.h, WM_COMMAND, id, 0);
    return id != 0;
}
// Onde acabam os botões das trilhas e começam os clipes: a coluna de 1 px diferente
// dos dois lados em quase toda a altura do painel. Clicar antes dela desligaria uma trilha.
int divisoria(HWND h, int w, int a) {
    if (w < 200 || a < 80) return 0;
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -a, 1, 32, BI_RGB};
    BYTE* px = nullptr;
    HDC tela = GetDC(nullptr), d = CreateCompatibleDC(tela);
    HBITMAP b = CreateDIBSection(d, &bi, DIB_RGB_COLORS, (void**)&px, nullptr, 0);
    int achou = 0;
    if (b) {
        HGDIOBJ v = SelectObject(d, b);
        PrintWindow(h, d, 2);
        GdiFlush();
        auto dif = [&](int x, int y, int z) { BYTE *p = px + (y * w + x) * 4, *q = px + (y * w + z) * 4; return std::abs(p[0] - q[0]) + std::abs(p[1] - q[1]) + std::abs(p[2] - q[2]); };
        for (int corte : {8, 3}) {  // 3: com o Tema escuro a divisória quase some
            int melhor = 0;
            for (int x = 60; x < w - 60; x++) {
                int n = 0, tot = 0;
                for (int y = a / 8; y < a * 7 / 8; y += 2) { tot++; n += dif(x, y, x - 1) > corte && dif(x, y, x + 1) > corte; }
                if (!achou && n * 5 > tot * 3) { achou = x; melhor = n; }
                else if (achou && x == achou + 1 && n > melhor) { achou = x; melhor = n; }
            }
            if (achou) break;
        }
        SelectObject(d, v);
        DeleteObject(b);
    }
    DeleteDC(d);
    ReleaseDC(nullptr, tela);
    return achou;
}

// A linha é uma janela por cima do Premiere, que os cliques atravessam.
void desenharFio(POINT a, POINT b, float e) {
    if (!g_laco.fio) {
        std::wstring n = classeDe(L"ThCurvasFio");
        WNDCLASSW c{};
        c.hInstance = eu();
        c.lpfnWndProc = DefWindowProcW;
        c.lpszClassName = n.c_str();
        RegisterClassW(&c);
        g_laco.fio = CreateWindowExW(WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_TOPMOST, n.c_str(), L"", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, c.hInstance, nullptr);
    }
    if (!g_laco.fio || !recursos()) return;
    if (!g_laco.rt) {
        auto p = D2D1::RenderTargetProperties(D2D1_RENDER_TARGET_TYPE_DEFAULT, D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_PREMULTIPLIED), 96, 96);
        if (FAILED(g_d2d->CreateDCRenderTarget(&p, &g_laco.rt))) return;
        g_laco.rt->SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
    }
    // Com o nome do clipe que está embaixo, ao lado do mouse; do outro lado se faltar tela.
    MONITORINFO mi{};
    mi.cbSize = sizeof mi;
    GetMonitorInfoW(MonitorFromPoint(b, MONITOR_DEFAULTTONEAREST), &mi);
    int m = (int)(12 * e), ln = g_laco.nome.empty() ? 0 : std::min(medir(g_laco.nome), 320) + 14;
    RECT nome = {b.x + 16, b.y + 14, b.x + 16 + ln, b.y + 36};
    if (ln && nome.right > mi.rcWork.right) nome = {b.x - 16 - ln, nome.top, b.x - 16, nome.bottom};
    RECT q = {std::min(a.x, b.x) - m, std::min(a.y, b.y) - m, std::max(a.x, b.x) + m, std::max(a.y, b.y) + m};
    if (ln) q = {std::min(q.left, nome.left - 2), q.top, std::max(q.right, nome.right + 2), std::max(q.bottom, nome.bottom + 2)};
    int w = q.right - q.left, h = q.bottom - q.top;
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB};
    void* px = nullptr;
    HDC tela = GetDC(nullptr), d = CreateCompatibleDC(tela);
    HBITMAP bm = CreateDIBSection(d, &bi, DIB_RGB_COLORS, &px, nullptr, 0);
    if (bm) {
        HGDIOBJ v = SelectObject(d, bm);
        RECT r = {0, 0, w, h};
        ID2D1SolidColorBrush* br = nullptr;
        if (SUCCEEDED(g_laco.rt->BindDC(d, &r)) && SUCCEEDED(g_laco.rt->CreateSolidColorBrush(cor(0xffffff), &br))) {
            auto t = g_laco.rt;
            auto tinta = [&](D2D1_COLOR_F c) { br->SetColor(c); return br; };
            D2D1_POINT_2F p1 = {(float)(a.x - q.left), (float)(a.y - q.top)}, p2 = {(float)(b.x - q.left), (float)(b.y - q.top)};
            auto k = g_laco.bom ? cor(g_destaque) : cor(RGB(150, 150, 150));
            D2D1_ELLIPSE bola = {p2, 5 * e, 5 * e};
            t->BeginDraw();
            t->Clear(D2D1::ColorF(0, 0, 0, 0));
            t->DrawLine(p1, p2, tinta(cor(RGB(0, 0, 0), .6f)), 4 * e);
            t->DrawEllipse(bola, tinta(cor(RGB(0, 0, 0), .6f)), 4 * e);
            t->DrawLine(p1, p2, tinta(k), 1.8f * e);
            t->FillEllipse(bola, tinta(g_laco.bom ? k : cor(RGB(29, 29, 29), .8f)));
            t->DrawEllipse(bola, tinta(k), 1.8f * e);
            if (ln) {
                D2D1_RECT_F c = {nome.left - q.left + .5f, nome.top - q.top + .5f, nome.right - q.left - .5f, nome.bottom - q.top - .5f};
                t->FillRectangle(c, tinta(cor(RGB(29, 29, 29))));
                t->DrawRectangle(c, tinta(k), 1);
                c.left += 7;
                t->DrawTextW(g_laco.nome.c_str(), (UINT32)g_laco.nome.size(), g_txt, c, tinta(cor(g_laco.bom ? RGB(235, 235, 235) : RGB(170, 170, 170))), D2D1_DRAW_TEXT_OPTIONS_CLIP);
            }
            bool perdeu = t->EndDraw() == D2DERR_RECREATE_TARGET;
            solta(br);
            POINT canto = {q.left, q.top}, zero{};
            SIZE tam = {w, h};
            BLENDFUNCTION f = {AC_SRC_OVER, 0, 255, AC_SRC_ALPHA};
            UpdateLayeredWindow(g_laco.fio, tela, &canto, &tam, d, &zero, 0, &f, ULW_ALPHA);
            ShowWindow(g_laco.fio, SW_SHOWNOACTIVATE);
            if (perdeu) solta(g_laco.rt);
        }
        SelectObject(d, v);
        DeleteObject(bm);
    }
    DeleteDC(d);
    ReleaseDC(nullptr, tela);
}
void fecharLaco() {
    KillTimer(g_ctl, kRelogioLaco);
    g_soMeus = nullptr;
    if (g_laco.fio) { DestroyWindow(g_laco.fio); UnregisterClassW(classeDe(L"ThCurvasFio").c_str(), eu()); }
    solta(g_laco.rt);
    g_laco = {};
    if (g_arr.g == kPuxaPai) {
        g_arr = {};
        if (GetCapture() == g_graf.h) ReleaseCapture();
        SetTimer(g_ctl, kRelogioLer, 250, nullptr);
        repintar();
    }
}
void abrirLaco(POINT pt) {
    g_arr = {};
    g_arr.g = kPuxaPai;
    g_laco = {};
    g_laco.de = praFora(pt);
    ClientToScreen(g_graf.h, &g_laco.de);
    g_laco.ante = g_laco.de;
    g_laco.t0 = GetTickCount64();
    g_laco.foco = GetFocus();
    SetCapture(g_graf.h);
    mandar("PI\t" + g_lig.filho);
    SetTimer(g_ctl, kRelogioLaco, 12, nullptr);
}
void clicarNela(POINT p) {
    // O botão de verdade continua abaixado: sem isto o Premiere acharia que é um arrasto.
    BYTE k[256];
    if (GetKeyboardState(k)) { k[VK_LBUTTON] &= 0x7f; SetKeyboardState(k); }
    ScreenToClient(g_laco.linhas, &p);
    g_meuLugar = MAKELPARAM(p.x, p.y);
    PostMessageW(g_laco.linhas, WM_MOUSEMOVE, 0, g_meuLugar);
    PostMessageW(g_laco.linhas, WM_LBUTTONDOWN, MK_LBUTTON, g_meuLugar);
    PostMessageW(g_laco.linhas, WM_LBUTTONUP, 0, g_meuLugar);
    g_laco.n++;
}
void passoDoLaco() {
    if (g_arr.g != kPuxaPai || !g_graf.h) { mandar("PX\t0"); fecharLaco(); return; }
    ULONGLONG ms = GetTickCount64() - g_laco.t0;
    bool baixo = !g_laco.solto && abaixada(VK_LBUTTON);
    POINT p;
    GetCursorPos(&p);
    if (g_laco.solto) p = g_laco.ante;  // vale onde soltou
    float e = GetDpiForWindow(g_graf.h) / 96.f;
    if (!g_laco.andou) g_laco.andou = longe(p, g_laco.de) > 6 * e;
    if (longe(p, g_laco.ante) > 2) { g_laco.ante = p; g_laco.parou = ms; }
    if (GetAsyncKeyState(VK_ESCAPE) & 0x8000 || abaixada(VK_RBUTTON) || ms > 60000 || !g_ligado) { mandar("PX\t0"); fecharLaco(); return; }
    // Só depois que a pessoa puxou mesmo: um clique na alça não rouba o foco.
    if (g_laco.andou && !g_laco.procurou) {
        g_laco.procurou = true;
        g_soMeus = g_graf.h;
        // Sem a timeline a corda continua na mão da pessoa; o motivo aparece quando ela solta.
        g_laco.semTimeline = !chamarTimeline();
        if (g_arr.g != kPuxaPai) return;
    }
    if (g_laco.procurou && !g_laco.linhas && !g_laco.semTimeline) {
        HWND h = GetFocus();
        wchar_t t[64] = L"";
        if (h) InternalGetWindowText(h, t, 64);
        if (h && h != g_pai && (h != g_laco.foco || ms > 200) && !wcscmp(t, L"DroverLord - TabPanel Window")) {
            RECT r;
            GetClientRect(h, &r);
            g_laco.linhas = h;
            g_laco.div = divisoria(h, r.right, r.bottom);
            // A foto da janela às vezes sai vazia logo depois de ela ganhar o foco.
            if (g_laco.div <= 0 && ++g_laco.fotos < 12) g_laco.linhas = nullptr;
        }
    }
    bool vale = false;
    if (g_laco.linhas && g_laco.div > 0 && IsWindow(g_laco.linhas)) {
        // Só na parte dos clipes: nunca nos botões das trilhas, na régua ou em outro painel.
        RECT r;
        POINT q = p;
        GetClientRect(g_laco.linhas, &r);
        ScreenToClient(g_laco.linhas, &q);
        vale = q.x > g_laco.div + 2 && q.x < r.right - 26 * e && q.y > 68 * e && q.y < r.bottom - 26 * e && WindowFromPoint(p) == g_laco.linhas;
    }
    bool livre = !((GetAsyncKeyState(VK_SHIFT) | GetAsyncKeyState(VK_CONTROL) | GetAsyncKeyState(VK_MENU)) & 0x8000);
    if (!baixo) {
        // Solto antes de a seleção estar guardada, ou antes de achar a timeline: espera um pouco.
        if (g_laco.andou && ms < 3000 && (!g_laco.pronto || (!g_laco.linhas && !g_laco.semTimeline && ms < 600))) { g_laco.solto = true; g_laco.ante = p; return; }
        if (!g_laco.andou) mandar("PX\t3");
        else if (g_laco.div <= 0) mandar("PX\t2");
        else if (!vale || !livre || !g_laco.pronto) mandar("PX\t1");
        else {
            if (longe(p, g_laco.uc) > 6) clicarNela(p);
            mandar("PF\t" + std::to_string(g_laco.n));
        }
        fecharLaco();
        return;
    }
    if (!vale) { g_laco.bom = false; g_laco.nome.clear(); g_laco.uc = {-9999, -9999}; }
    else if (livre && g_laco.pronto && longe(p, g_laco.uc) > 6 && ms - g_laco.clicou > 90 && (ms - g_laco.parou > 60 || ms - g_laco.clicou > 220)) {
        clicarNela(p);
        g_laco.uc = p;
        g_laco.clicou = ms;
        mandar("PC\t" + std::to_string(g_laco.n));
    }
    // O nosso clique leva a captura do mouse embora; ela volta aqui.
    if (!GetCapture()) SetCapture(g_graf.h);
    SetCursor(LoadCursorW(nullptr, IDC_CROSS));
    if (g_laco.andou) desenharFio(g_laco.de, p, e);
}
void doLaco(int n, int estado, const std::wstring& nome) {
    if (g_arr.g != kPuxaPai || (estado != 2 && n && n != g_laco.n)) return;
    if (estado == 2) { fecharLaco(); return; }  // cortou em vez de selecionar: o agente já desfez
    if (!n) { g_laco.pronto = true; return; }
    g_laco.bom = estado == 1;
    g_laco.nome = nome;
}

// O gráfico nunca pega o foco. Com o mouse em cima dele, estas teclas são dele,
// e não chegam ao Premiere: Delete apagaria o clipe.
HHOOK g_teclado = nullptr;
int teclaDe(WPARAM vk) {
    bool c = GetKeyState(VK_CONTROL) < 0, s = GetKeyState(VK_SHIFT) < 0;
    if (GetKeyState(VK_MENU) < 0) return 0;
    if (c && !s) return vk == 'C' ? kCopiar : vk == 'V' ? kColar : vk == 'A' ? kTudo : 0;
    if (vk == VK_F9) return c && s ? kSaida : s ? kEntrada : kSuave;
    if (c || s) return 0;
    return vk == VK_DELETE || vk == VK_BACK ? kApagar : vk == 'F' ? kEnquadrar : 0;
}
bool alternarPorTecla();
LRESULT CALLBACK teclado(int n, WPARAM w, LPARAM l) {
    MSG* m = (MSG*)l;
    if (n == HC_ACTION && (w & PM_REMOVE) && barraTecla(*m)) { m->message = WM_NULL; return CallNextHookEx(g_teclado, n, w, l); }
    if (n == HC_ACTION && w == PM_REMOVE && teclaNoNome(MSG(*m))) { m->message = WM_NULL; return CallNextHookEx(g_teclado, n, w, l); }
    if (n == HC_ACTION && w == PM_REMOVE && m->message == WM_KEYDOWN && m->wParam == VK_F1 && GetKeyState(VK_CONTROL) >= 0 && GetKeyState(VK_SHIFT) >= 0 && g_arr.g == kParado) {
        // Segurar a tecla não fica abrindo e fechando.
        if (m->lParam & 0x40000000 || alternarPorTecla()) m->message = WM_NULL;
        return CallNextHookEx(g_teclado, n, w, l);
    }
    if (n == HC_ACTION && g_soMeus && ((m->message >= WM_MOUSEFIRST && m->message <= WM_MOUSELAST && m->hwnd != g_soMeus && !(m->hwnd == g_laco.linhas && m->lParam == g_meuLugar)) || ((m->message == WM_KEYDOWN || m->message == WM_KEYUP) && m->wParam == VK_ESCAPE))) {
        m->message = WM_NULL;
        return CallNextHookEx(g_teclado, n, w, l);
    }
    if (n == HC_ACTION && w == PM_REMOVE && (m->message == WM_KEYDOWN || m->message == WM_SYSKEYDOWN) && g_graf.h && IsWindowVisible(g_graf.h)) {
        POINT p;
        GetCursorPos(&p);
        if (WindowFromPoint(p) != g_graf.h) {}
        // Gráfico vazio: outro Delete logo depois de apagar tudo levaria o clipe junto.
        else if (g_d.ps.empty()) { if (teclaDe(m->wParam) == kApagar) m->message = WM_NULL; }
        else {
            if (m->wParam == VK_ESCAPE && g_arr.g != kParado) { soltarArrasto(false); ReleaseCapture(); m->message = WM_NULL; }
            else if (int id = g_arr.g == kParado ? teclaDe(m->wParam) : 0) { comando(id); m->message = WM_NULL; }
        }
    }
    return CallNextHookEx(g_teclado, n, w, l);
}

void posicionar();

void apertar(HWND h, POINT pt, WPARAM w) {
    g_erro.clear();
    Acerto a = oQueTem(pt);
    bool soma = w & (MK_SHIFT | MK_CONTROL);
    if (a.t == kBotao && a.a == kAlcaPai) { if (g_lig.ok) abrirLaco(pt); return; }
    if (a.t == kBotao) { comando(a.a); return; }
    if (g_d.ps.empty()) return;
    g_arr = {};
    g_arr.em = g_arr.ate = pt;
    if (a.t == kAlca || a.t == kKf || a.t == kCurva) g_principal = g_d.ps[a.a].id;
    g_arr.alvo = a;
    if (a.t == kAlca) { g_arr.g = kPuxaAlca; g_arr.p = a.a; g_arr.k = a.b; g_arr.lado = a.c; }
    else if (a.t == kCurva && (w & MK_CONTROL)) { criar(a.a, tx(pt.x)); return; }
    else if (a.t == kKf) {
        Chave& k = g_d.ps[a.a].ks[a.b];
        if (soma) { k.sel = !k.sel; if (!k.sel) { repintar(); return; } }
        else if (!k.sel) { selecionarNada(); k.sel = true; }
        g_arr.g = kMoveKf;
    } else if (a.t == kCurva) {
        // Pega o trecho: os dois keyframes das pontas.
        Prop& p = g_d.ps[a.a];
        if (!soma && !(p.ks[a.b].sel && p.ks[a.b + 1].sel)) selecionarNada();
        p.ks[a.b].sel = p.ks[a.b + 1].sel = true;
        g_arr.g = kMoveKf;
    } else if (a.t == kDentro) g_arr.g = kMoveKf;
    else if (a.t == kAlcaCaixa) {
        g_arr.g = kEscala;
        g_arr.t0 = g_arr.n0 = 1e300; g_arr.t1 = g_arr.n1 = -1e300;
        cadaSel([&](Prop& p, int i) { double n = noN(p, p.ks[i].v); g_arr.t0 = std::min(g_arr.t0, p.ks[i].t); g_arr.t1 = std::max(g_arr.t1, p.ks[i].t); g_arr.n0 = std::min(g_arr.n0, n); g_arr.n1 = std::max(g_arr.n1, n); });
    } else if (PtInRect(&g_rTempo, pt)) g_arr.g = kAgulha;
    else if (PtInRect(&g_rArea, pt)) { g_arr.g = kLaco; if (!soma) selecionarNada(); }
    else return;
    if (g_arr.g == kMoveKf && (a.t == kKf || a.t == kCurva)) { g_arr.p = a.a; g_arr.k = g_arr.lado = a.b; g_arr.clique = g_d.ps[a.a].id; }
    g_antes = g_d.ps;
    g_mandadas.clear();
    SetCapture(h);
    if (g_arr.g == kAgulha) PostMessageW(h, WM_MOUSEMOVE, w, MAKELPARAM(praFora(pt).x, praFora(pt).y));
}

void arrastar(POINT pt) {
    if (g_arr.g == kPuxaPai) return;  // esse anda pelo relógio dele
    g_arr.ate = pt;
    if (!g_arr.mexeu && g_arr.g != kAgulha && std::abs(pt.x - g_arr.em.x) + std::abs(pt.y - g_arr.em.y) <= 2) return;
    if (!g_arr.mexeu && g_arr.g != kLaco && g_arr.g != kPasseio) SetTimer(g_ctl, kRelogioVivo, g_arr.g == kAgulha ? 50 : 40, nullptr);
    g_arr.mexeu = true;
    switch (g_arr.g) {
    case kAgulha: g_d.agulha = std::max(0., noQuadro(tx(pt.x))); break;
    case kPuxaAlca: moverAlca(pt, GetKeyState(VK_MENU) < 0); break;
    case kMoveKf: moverChaves(pt); break;
    case kEscala: escalar(pt); break;
    case kPasseio: {
        double dt = tx(g_arr.em.x) - tx(pt.x), dn = ny(g_arr.em.y) - ny(pt.y);
        g_t0 += dt; g_t1 += dt; g_n0 += dn; g_n1 += dn;
        g_arr.em = pt;
        g_livre = true;
        break;
    }
    default: break;
    }
    repintar();
}

void rodar(POINT pt, int d, WPARAM w) {
    if (g_d.ps.empty() || g_arr.g != kParado) return;
    double f = std::pow(.85, d / 120.);
    if (w & MK_SHIFT) { double q = (g_t1 - g_t0) * .12 * d / -120.; g_t0 += q; g_t1 += q; }
    else if (w & MK_CONTROL) { double c = ny(pt.y), a = c - (c - g_n0) * f, b = c + (g_n1 - c) * f; if (b - a > .005 && b - a < 50) { g_n0 = a; g_n1 = b; } }
    else { double c = tx(pt.x), a = c - (c - g_t0) * f, b = c + (g_t1 - c) * f; if (b - a > .08 && b - a < 36000) { g_t0 = a; g_t1 = b; } }
    g_livre = true;
    repintar();
}

LRESULT CALLBACK procGrafico(HWND h, UINT m, WPARAM w, LPARAM l) {
    POINT pt = {GET_X_LPARAM(l), GET_Y_LPARAM(l)};
    if (m == WM_MOUSEWHEEL) ScreenToClient(h, &pt);  // a roda vem em pontos da tela
    pt = praDentro(pt);
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT ps; BeginPaint(h, &ps); pintarGrafico(); EndPaint(h, &ps); return 0; }
    case WM_ERASEBKGND: return 1;
    case WM_SIZE: g_graf.tamanho(LOWORD(l), HIWORD(l)); return 0;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_SETCURSOR: {
        static const LPCWSTR lados[] = {IDC_SIZENWSE, IDC_SIZENS, IDC_SIZENESW, IDC_SIZEWE};
        SetCursor(LoadCursorW(nullptr, g_sobre.t == kAlcaCaixa ? lados[g_sobre.a % 4] : g_sobre.t == kDentro ? IDC_SIZEALL : g_sobre.t == kAlca || g_sobre.t == kKf ? IDC_HAND : g_sobre == Acerto{kBotao, kAlcaPai, 0, 0} && g_lig.ok ? IDC_CROSS : IDC_ARROW));
        return TRUE;
    }
    case WM_LBUTTONDBLCLK:
        // O zoom volta ao normal, como no After. Em cima da curva e dentro da caixa também; num keyframe ou numa alça continua sendo clique.
        if (const Tipo q = oQueTem(pt).t; (q == kNada || q == kCurva || q == kDentro) && PtInRect(&g_rArea, pt) && !(w & (MK_SHIFT | MK_CONTROL))) { enquadrar(false); repintar(); return 0; }
        [[fallthrough]];
    case WM_LBUTTONDOWN: if (g_arr.g == kParado) { apertar(h, pt, w); repintar(); } return 0;
    case WM_MBUTTONDOWN:
        if (g_arr.g == kParado && !g_d.ps.empty()) { g_arr = {}; g_arr.g = kPasseio; g_arr.em = pt; SetCapture(h); }
        return 0;
    case WM_MOUSEWHEEL:
        if (pt.y >= g_rFaixa.top) { if (g_arr.g == kParado) { static int resto = 0; resto += GET_WHEEL_DELTA_WPARAM(w); g_rola = std::clamp(g_rola - resto / 120, 0, g_rolaMax); resto %= 120; g_sobre = {}; repintar(); } }
        else rodar(pt, GET_WHEEL_DELTA_WPARAM(w), w);
        return 0;
    case WM_RBUTTONUP: {
        if (g_arr.g != kParado) return 0;
        Acerto a = oQueTem(pt);
        if (a.t == kBotao && a.a >= kSalva && a.a < kMais) tirarSalva(a.a - kSalva);
        else if (a.t != kBotao && !g_d.ps.empty()) {
            if (a.t == kKf && !g_d.ps[a.a].ks[a.b].sel) { selecionarNada(); g_d.ps[a.a].ks[a.b].sel = true; repintar(); }
            menu(h);
        }
        return 0;
    }
    case WM_MOUSEMOVE: {
        if (g_arr.g != kParado) { arrastar(pt); return 0; }
        Acerto a = oQueTem(pt);
        if (!(a == g_sobre)) { g_sobre = a; repintar(); }
        TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0};
        TrackMouseEvent(&t);
        return 0;
    }
    case WM_MOUSELEAVE: if (g_sobre.t) { g_sobre = {}; repintar(); } return 0;
    case WM_LBUTTONUP:
    case WM_MBUTTONUP: if (g_arr.g != kParado && g_arr.g != kPuxaPai && (g_arr.g == kPasseio) == (m == WM_MBUTTONUP)) { soltarArrasto(true); ReleaseCapture(); } return 0;
    case WM_CAPTURECHANGED: soltarArrasto(false); return 0;
    case WM_NCDESTROY: g_graf.fechar(); g_graf.h = nullptr; g_arr = {}; break;
    }
    return DefWindowProcW(h, m, w, l);
}

void abrirOuFechar(bool abre) {
    g_aberto = abre;
    gravarReg(L"Grafico", g_aberto ? L"1" : L"0");
    posicionar();
    // O que estava embaixo precisa ser redesenhado pelo Premiere.
    if (!g_aberto && g_pai) RedrawWindow(g_pai, nullptr, nullptr, RDW_INVALIDATE);
}
LRESULT CALLBACK procBotao(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT ps; BeginPaint(h, &ps); pintarBotao(); EndPaint(h, &ps); return 0; }
    case WM_ERASEBKGND: return 1;
    case WM_SIZE: g_bot.tamanho(LOWORD(l), HIWORD(l)); return 0;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_LBUTTONDOWN: abrirOuFechar(!g_aberto); return 0;
    case WM_NCDESTROY: g_bot.fechar(); g_bot.h = nullptr; break;
    }
    return DefWindowProcW(h, m, w, l);
}

LRESULT CALLBACK procFaixa(HWND h, UINT m, WPARAM w, LPARAM l) {
    const POINT p = praDentro({GET_X_LPARAM(l), GET_Y_LPARAM(l)});
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT ps; BeginPaint(h, &ps); pintarFaixa(); EndPaint(h, &ps); return 0; }
    case WM_ERASEBKGND: return 1;
    case WM_SIZE: g_faixa.tamanho(LOWORD(l), HIWORD(l)); return 0;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_MOUSEMOVE: {
        bool s = PtInRect(&g_rSoltar, p);
        if (s != g_faixaSobre) { g_faixaSobre = s; InvalidateRect(h, nullptr, FALSE); }
        TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0};
        TrackMouseEvent(&t);
        return 0;
    }
    case WM_MOUSELEAVE: if (g_faixaSobre) { g_faixaSobre = false; InvalidateRect(h, nullptr, FALSE); } return 0;
    case WM_LBUTTONDOWN:
        if (!PtInRect(&g_rSoltar, p)) barrar();
        else if (g_lig.ok && !g_lig.pai.empty()) mandar("PS\t" + g_lig.filho + "\t");
        return 0;
    case WM_RBUTTONDOWN: barrar(); return 0;
    case WM_MOUSEWHEEL: if (g_lista.pai) PostMessageW(g_lista.pai, m, w, l); return 0;
    case WM_NCDESTROY: g_faixa.fechar(); g_faixa.h = nullptr; g_faixaSobre = false; break;
    }
    return DefWindowProcW(h, m, w, l);
}

// ------------------------------------------------------------------ lugar

// Cada vez que o mod liga, a DLL é outra: a classe precisa ser desta.

void ajustes();
void lerFundo() {
    if (!g_pai) return;
    RECT cli;
    GetClientRect(g_pai, &cli);
    if (cli.right < naTela(230)) return;
    HDC d = GetDC(g_pai);
    // Um vão vazio do rodapé, que o gráfico nunca cobre: o tema em uso, seja qual for.
    // Lido sempre, porque o Tema entra depois deste mod e pode mudar com tudo aberto.
    COLORREF c = GetPixel(d, cli.right - naTela(152), cli.bottom - naTela(16));
    ReleaseDC(g_pai, d);
    if (c == CLR_INVALID || c == g_fundo) return;
    g_fundo = c;
    ajustes();
    repintar();
}

void posicionar() {
    if (!g_pai) return;
    HINSTANCE i = eu();
    if (!g_graf.h) g_graf.h = CreateWindowExW(WS_EX_NOACTIVATE, classeDe(L"ThCurvas").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 10, 10, g_pai, nullptr, i, nullptr);
    if (!g_bot.h) g_bot.h = CreateWindowExW(WS_EX_NOACTIVATE, classeDe(L"ThCurvasBotao").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 24, 24, g_pai, nullptr, i, nullptr);
    if (!g_graf.h || !g_bot.h) return;
    int topo = std::max(0L, g_area.top - naTela(kRegua)), lado = naTela(22);
    RECT cli;
    GetClientRect(g_pai, &cli);
    UINT f = SWP_NOACTIVATE | SWP_NOOWNERZORDER;
    RECT g = {g_area.left, topo, g_area.right, g_area.bottom};
    // Inteiro: tudo menos o rodapé, onde fica o botão que fecha. A beirada livre faz o
    // Premiere continuar se desenhando, e é o desenho dele que avisa quando algo mudou.
    if (g_inteiro) g = {2, 0, cli.right, std::max(g_area.bottom, cli.bottom - naTela(g_baixinho ? 20 : 36))};
    if (g_inteiro && g_aberto && g_vale) SetTimer(g_ctl, kRelogioSolto, 1500, nullptr); else KillTimer(g_ctl, kRelogioSolto);
    SetWindowPos(g_graf.h, HWND_TOP, g.left, g.top, g.right - g.left, g.bottom - g.top, f | (g_aberto && g_vale ? SWP_SHOWWINDOW : SWP_HIDEWINDOW));
    // No rodapé do Premiere, à esquerda dos botões dele, ou no canto de cima da barra. O
    // lugar é o mesmo com o gráfico aberto ou fechado.
    POINT b = g_cima ? POINT{std::max(0L, g.right - naTela(30)), g.top + 4} : POINT{std::max(cli.right - naTela(g_baixinho ? 120 : 138), std::min((long)naTela(110), cli.right - lado)), std::max(0L, cli.bottom - naTela(g_baixinho ? kBaixo + 1 : 31))};
    if (g_aberto && g_vale) SetTimer(g_ctl, kRelogioAgulha, 33, nullptr); else KillTimer(g_ctl, kRelogioAgulha);
    SetWindowPos(g_bot.h, HWND_TOP, b.x, b.y, lado, g_baixinho && !g_cima ? naTela(kBaixo) : lado, f | (g_vale ? SWP_SHOWWINDOW : SWP_HIDEWINDOW));
    porFaixa();
    olharMarcados();
    repintar();
    if (g_aberto) pedir();
}

// A mesma opção que o painel do PrimeMod mostra: gravada lá, os dois dizem igual, e o motor avisa os outros Premieres abertos.
void ocuparTudo(bool tudo) {
    const std::wstring v = tudo ? L"true" : L"false";
    RegSetKeyValueW(HKEY_CURRENT_USER, TH_OPCOES, L"inteiro", REG_SZ, v.c_str(), (DWORD)((v.size() + 1) * 2));
    g_inteiro = tudo;
    g_sobre = {};  // o botão saiu de baixo do mouse
    posicionar();
    if (!tudo && g_pai) RedrawWindow(g_pai, nullptr, nullptr, RDW_INVALIDATE);  // a lista de efeitos, que estava coberta
}

bool legivel(const void* p, size_t n) {
    MEMORY_BASIC_INFORMATION m;
    if (!p || (uintptr_t)p % 4 || !VirtualQuery(p, &m, sizeof m) || m.State != MEM_COMMIT || m.Protect & (PAGE_NOACCESS | PAGE_GUARD)) return false;
    return (uintptr_t)p + n <= (uintptr_t)m.BaseAddress + m.RegionSize;
}

// Posição e tamanho do sub-painel, na janela dele. Sem função para isso, o desvio é o do Premiere de um arquivo só.
bool lugarDe(void* sub, const RECT& cli, RECT& r) {
    float f[4];
    const float e = escalaDoPainel(sub, g_forma.lugar);
    if (g_forma.lugar) {
        int x[4] = {};
        g_forma.lugar(sub, x);
        for (int i = 0; i < 4; i++) f[i] = std::round(x[i] * e);
    } else {
        void** q = (void**)((char*)sub + 0x40);
        if (!legivel(q, 8) || !legivel((char*)*q + lugar::kAntes, 16)) return false;
        memcpy(f, (char*)*q + lugar::kAntes, 16);
    }
    for (float v : f) if (!std::isfinite(v) || v < 0 || v > 20000 || std::fabs(v - std::round(v)) > .51f) return false;
    if (f[2] < 60 || f[3] < 60 || f[0] + f[2] > cli.right + 2 || f[1] + f[3] > cli.bottom + 2) return false;
    r = {(LONG)f[0], (LONG)f[1], (LONG)(f[0] + f[2]), (LONG)(f[1] + f[3])};
    g_e = e;
    return true;
}

std::wstring lerDe(const wchar_t* chave, const wchar_t* nome) {
    wchar_t b[1024];
    DWORD n = sizeof b;
    return RegGetValueW(HKEY_CURRENT_USER, (std::wstring(L"Software\\ThresholdMods\\") + chave).c_str(), nome, RRF_RT_REG_SZ, nullptr, b, &n) == ERROR_SUCCESS ? b : L"";
}
// O destaque que o mod Tema está usando, ou nada. O das paletas prontas vem do
// mesmo arquivo que o painel usa.
std::wstring destaqueDoTema() {
    static const wchar_t* op = L"Config\\premiere-pro-theme\\Opcoes";
    if (lerDe(L"Config\\premiere-pro-theme", L"Ligado") != L"1" || lerDe(op, L"highlight") == L"false") return L"";
    std::wstring p = lerDe(op, L"palette");
    if (p == L"custom") return lerDe(op, L"customTheme.highlight");
    if (p.empty()) p = L"onyx";
    std::string t, id = "\"id\":\"" + std::string(p.begin(), p.end()) + "\"", h = "\"highlight\":\"";
    HANDLE f = CreateFileW(lerDe(L"Motor", L"Paletas").c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return L"";
    t.resize(65536);
    DWORD n = 0;
    ReadFile(f, t.data(), (DWORD)t.size(), &n, nullptr);
    CloseHandle(f);
    t.resize(n);
    size_t i = t.find(id), j = i == std::string::npos ? i : t.find(h, i);
    return j == std::string::npos || j > t.find('}', i) ? L"" : largo(t.substr(j + h.size(), 7));
}
// Linha fina de cor escura some no fundo escuro: clareia (ou escurece) o destaque até dar para ler.
double brilho(COLORREF c) {
    auto l = [](int v) { double x = v / 255.; return x <= .04045 ? x / 12.92 : std::pow((x + .055) / 1.055, 2.4); };
    return .2126 * l(GetRValue(c)) + .7152 * l(GetGValue(c)) + .0722 * l(GetBValue(c));
}
COLORREF legivelEm(COLORREF c, COLORREF fundo) {
    double f = brilho(fundo);
    int alvo = f < .2 ? 255 : 0;
    for (int i = 0; i < 20; i++) {
        double b = brilho(c);
        if ((std::max(b, f) + .05) / (std::min(b, f) + .05) >= 4.5) break;
        auto m = [&](int v) { return v + (int)std::lround((alvo - v) * .1); };
        c = RGB(m(GetRValue(c)), m(GetGValue(c)), m(GetBValue(c)));
    }
    return c;
}
void ajustes() {
    PCWSTR s = Wh_GetStringSetting(L"destaque");
    unsigned v;
    // Escolhido aqui, vale como está. Sem escolha, o do Tema; sem Tema, o azul do Premiere.
    std::wstring doTema = s && *s ? L"" : destaqueDoTema();
    if (s && swscanf(s, L"#%6x", &v) == 1) g_destaque = RGB(v >> 16 & 255, v >> 8 & 255, v & 255);
    else g_destaque = legivelEm(swscanf(doTema.c_str(), L"#%6x", &v) == 1 ? RGB(v >> 16 & 255, v >> 8 & 255, v & 255) : RGB(64, 150, 243), g_fundo);
    Wh_FreeStringSetting(s);
    g_inteiro = Wh_GetIntSetting(L"inteiro") != 0;
    g_travar = Wh_GetIntSetting(L"travar") != 0;
    g_retas = Wh_GetIntSetting(L"retas") != 0;
    g_quantas = std::clamp(Wh_GetIntSetting(L"quantas"), 1, 20);
    g_comRodape = Wh_GetIntSetting(L"rodape") != 0;
    g_comAncora = Wh_GetIntSetting(L"ancora") != 0;
    s = Wh_GetStringSetting(L"botao");
    g_cima = s && !wcscmp(s, L"cima");
    Wh_FreeStringSetting(s);
}

// ------------------------------------------------------------------ menu de keyframe do Premiere

// "Hold", "Ease In" e "Linear", em cada idioma instalado.
struct Nomes { std::wstring parada, chegada, reta; };
std::vector<Nomes> g_nomes;
std::set<std::wstring> g_nomesPainel;  // "Effect Controls", em cada idioma
std::wstring semAtalho(const std::wstring& s) { std::wstring r; for (wchar_t c : s) { if (c == L'\t') break; if (c != L'&') r += c; } return r; }
void lerIdiomas() {
    wchar_t exe[1024];
    DWORD n = GetModuleFileNameW(nullptr, exe, 1024);
    if (!n || n >= 1024) return;
    std::wstring d(exe, n);
    d = d.substr(0, d.rfind(L'\\') + 1) + L"Dictionaries\\";
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        std::wstring i = a.cFileName;
        if (!(a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || i[0] == L'.') continue;
        HANDLE f = CreateFileW((d + i + L"\\zdictionary_PPRO_" + i + L".dat").c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
        if (f == INVALID_HANDLE_VALUE) continue;
        DWORD tam = GetFileSize(f, nullptr), leu = 0;
        std::string b(tam < (64u << 20) ? tam : 0, 0);
        ReadFile(f, b.data(), (DWORD)b.size(), &leu, nullptr);
        CloseHandle(f);
        b.resize(leu);
        auto acha = [&](const char* k, const char* onde = "/Menu/18482/TemporalInterpolation/") {
            std::string c = std::string(onde) + k + "=";
            size_t x = b.find(c), y = x == std::string::npos ? x : b.find('"', x);
            return y == std::string::npos || y - x > 300 ? std::wstring() : semAtalho(largo(b.substr(x + c.size(), y - x - c.size())));
        };
        Nomes m{acha("Hold"), acha("EaseIn"), acha("Linear")};
        if (auto s = acha("EffectControls", "/Libraries/UIF/"); !s.empty()) g_nomesPainel.insert(s);
        if (!m.parada.empty() && !m.chegada.empty() && !m.reta.empty()) g_nomes.push_back(m);
    } while (FindNextFileW(h, &a));
    FindClose(h);
}
// F1: abre ou fecha o gráfico. Com o Effect Controls atrás de outra aba, ou fechado, quem
// o traz é o item dele no menu Window.
UINT itemDoPainel(HMENU m, int fundo = 0) {
    for (int i = 0, n = m ? GetMenuItemCount(m) : 0; i < n; i++) {
        wchar_t t[256];
        UINT id = GetMenuItemID(m, i);
        if (id && id != (UINT)-1 && GetMenuStringW(m, i, t, 256, MF_BYPOSITION) > 0 && g_nomesPainel.count(semAtalho(t))) return id;
        if (HMENU s = GetSubMenu(m, i); s && !fundo) if (UINT r = itemDoPainel(s, 1)) return r;
    }
    return 0;
}
bool alternarPorTecla() {
    RECT cli, a;
    bool vendo = g_vale && g_pai && IsWindowVisible(g_pai) && GetClientRect(g_pai, &cli) && legivel(g_este, 8) && *(void**)g_este == g_esteVt && lugarDe(g_este, cli, a);
    if (vendo) { abrirOuFechar(!g_aberto); return true; }
    struct Janela { HWND h; UINT id; } j{};
    EnumThreadWindows(GetCurrentThreadId(), [](HWND h, LPARAM l) -> BOOL { auto& j = *(Janela*)l; if (IsWindowVisible(h) && (j.id = itemDoPainel(GetMenu(h)))) { j.h = h; return FALSE; } return TRUE; }, (LPARAM)&j);
    if (!j.id) return false;
    // Posiciona de novo quando o painel se desenhar.
    g_vale = false;
    abrirOuFechar(true);
    PostMessageW(j.h, WM_COMMAND, j.id, 0);
    return true;
}
// O menu de keyframe é o que tem esses três itens, soltos ou dentro de "Interpolação temporal".
bool deKeyframe(HMENU m, UINT& parada, UINT& reta, bool dentro = false) {
    int n = GetMenuItemCount(m);
    if (n < 3 || n > 80) return false;
    std::vector<std::pair<std::wstring, UINT>> it;
    for (int i = 0; i < n; i++) {
        wchar_t t[256];
        UINT id = GetMenuItemID(m, i);
        if (id && id != (UINT)-1 && GetMenuStringW(m, i, t, 256, MF_BYPOSITION) > 0 && !(GetMenuState(m, i, MF_BYPOSITION) & (MF_GRAYED | MF_DISABLED))) it.push_back({semAtalho(t), id});
    }
    auto acha = [&](const std::wstring& s) { for (auto& x : it) if (x.first == s) return x.second; return 0u; };
    for (auto& k : g_nomes) if (UINT p = acha(k.parada), r = acha(k.reta); p && r && acha(k.chegada)) { parada = p; reta = r; return true; }
    if (!dentro) for (int i = 0; i < n; i++) if (HMENU s = GetSubMenu(m, i)) if (deKeyframe(s, parada, reta, true)) return true;
    return false;
}

void falhouNativo(const char* t) {
    g_nat = {};
    g_erro = t;
    if (!g_aberto || !g_vale) MessageBeep(MB_ICONWARNING);
    repintar();
    SetTimer(g_ctl, kRelogioLer, 2500, nullptr);  // a próxima leitura apaga o recado
}
// Qual comando do Premiere usar: o de um tipo que nenhum keyframe tem, para todo selecionado mudar.
UINT comecarSonda() {
    int paradas = 0, retas = 0;
    for (auto& p : g_nat.antes) for (auto& k : p.ks) { paradas += k.modo == kParada; retas += k.modo == kReta; }
    g_nat.tipo = paradas && !retas ? kReta : kParada;
    g_nat.fase = kSondando;
    g_nat.tent = 0;
    g_nat.t0 = GetTickCount64();
    SetTimer(g_ctl, kRelogioNativo, 120, nullptr);
    return g_nat.tipo == kReta ? g_nat.reta : g_nat.parada;
}
// Verdadeiro quando já se sabe quais são e tudo voltou ao que era.
bool nativo(const Dados& d, double hist) {
    auto depois = [](int ms) { SetTimer(g_ctl, kRelogioNativo, ms, nullptr); };
    if (g_nat.fase == kFotografando) {
        g_nat.antes = d.ps;
        g_nat.hist = hist;
        g_nat.fase = kFotografado;
        // Escolheu antes de a foto chegar.
        if (g_nat.rodape) chamarMenuDoKeyframe();
        else if (g_nat.escolheu) { UINT id = comecarSonda(); PostMessageW(g_nat.dono, WM_COMMAND, id, 0); }
        return false;
    }
    if (g_nat.fase == kSondando) {
        g_nat.achou.clear();
        for (auto& p : d.ps) for (auto& v : g_nat.antes) if (p.id == v.id && p.ks.size() == v.ks.size())
            for (size_t i = 0; i < p.ks.size(); i++) if (p.ks[i].tk == v.ks[i].tk && p.ks[i].modo != v.ks[i].modo) g_nat.achou[p.id].insert(p.ks[i].tk);
        // Só se desfaz o que entrou no histórico: sem isso, o Ctrl+Z levaria outra coisa da pessoa.
        if (hist <= g_nat.hist) {
            if (++g_nat.tent < 10) depois(120);
            else falhouNativo(g_nat.achou.empty() ? "Selecione dois keyframes da mesma propriedade" : "Não deu certo. Desfaça com Ctrl+Z");
            return false;
        }
        // Um vizinho que já era desse tipo pode estar selecionado sem ter mudado.
        for (auto& v : g_nat.antes) if (g_nat.achou.empty() || g_nat.achou.count(v.id)) for (auto& k : v.ks) g_nat.incerto |= k.modo == g_nat.tipo;
        g_nat.fase = kDesfazendo;
        g_nat.tent = 0;
        mandar("Z");
        depois(80);
        return false;
    }
    if (g_nat.fase != kDesfazendo) return false;
    bool volta = hist <= g_nat.hist && d.ps.size() == g_nat.antes.size();
    for (size_t i = 0; volta && i < d.ps.size(); i++) volta = d.ps[i].id == g_nat.antes[i].id && igual(d.ps[i], g_nat.antes[i]);
    if (!volta) {
        if (++g_nat.tent < 12) depois(100); else falhouNativo("Não deu certo. Desfaça com Ctrl+Z");
        return false;
    }
    if (g_nat.incerto) { falhouNativo("Keyframes de tipos misturados: use os presets dentro do gráfico"); return false; }
    if (g_nat.achou.empty()) { falhouNativo("Selecione dois keyframes da mesma propriedade"); return false; }
    return true;
}
void aplicarNativo() {
    Nativo n = std::move(g_nat);
    g_nat = {};
    g_ativas.clear();
    for (auto& [id, tks] : n.achou) g_ativas.insert(id);
    for (auto& p : g_d.ps) for (auto& k : p.ks) k.sel = n.achou.count(p.id) && n.achou[p.id].count(k.tk);
    g_livre = false;
    if (n.salvar) salvarAtual(); else aplicar(n.c);
    if (!g_erro.empty() && (!g_aberto || !g_vale)) MessageBeep(MB_ICONWARNING);
    SetTimer(g_ctl, kRelogioLer, 400, nullptr);
}

#include "rodape.h"

// Enquanto o menu está aberto, o Premiere não fica sabendo dos submenus que não são dele.
WNDPROC g_donoProc = nullptr;
HMENU g_meus[2];
LRESULT CALLBACK procDono(HWND h, UINT m, WPARAM w, LPARAM l) {
    if ((m == WM_INITMENUPOPUP || m == WM_UNINITMENUPOPUP) && ((HMENU)w == g_meus[0] || (HMENU)w == g_meus[1])) return 0;
    if (m == WM_MENUSELECT && l && ((HMENU)l == g_meus[0] || (HMENU)l == g_meus[1])) return 0;
    return CallWindowProcW(g_donoProc, h, m, w, l);
}
constexpr UINT kBase = 0xD000;
template <class F> BOOL mostrar(HMENU menu, UINT flags, HWND dono, F original) {
    HWND ctl = g_ctl;
    POINT p;
    UINT parada = 0, reta = 0;
    MENUINFO info{};
    info.cbSize = sizeof info;
    info.fMask = MIM_STYLE;
    bool devolve = flags & TPM_RETURNCMD;
    // Pedido na barra do rodapé: responde sem o menu aparecer.
    if (!g_fim && ctl && g_nat.rodape && g_nat.fase == kFotografado && GetWindowThreadProcessId(ctl, nullptr) == GetCurrentThreadId()) {
        UINT r = responderMenu(menu, dono);
        if (!devolve) { if (r) PostMessageW(dono, WM_COMMAND, r, 0); return TRUE; }
        SetLastError(0);
        return (BOOL)r;
    }
    if (g_fim || !ctl || !g_ligado || !g_vale || g_donoProc || nativoAndando() || GetWindowThreadProcessId(ctl, nullptr) != GetCurrentThreadId() || GetWindowThreadProcessId(dono, nullptr) != GetCurrentThreadId() ||
        !GetCursorPos(&p) || WindowFromPoint(p) != g_pai || !deKeyframe(menu, parada, reta) || !GetMenuInfo(menu, &info) || (!devolve && ((info.dwStyle & MNS_NOTIFYBYPOS) || (flags & TPM_NONOTIFY)))) return original(flags);
    g_nat = {};
    g_nat.fase = kFotografando;
    g_nat.dono = dono; g_nat.parada = parada; g_nat.reta = reta;
    mandar("N");
    int n = GetMenuItemCount(menu);
    UINT id;
    DWORD erro;
    {
        MenuCurvas curvas(kBase, dono, true);
        AppendMenuW(menu, MF_SEPARATOR, 0, nullptr);
        AppendMenuW(menu, MF_POPUP, (UINT_PTR)curvas.m, fala::em(L"Curve presets", L"Presets de curva", L"Preajustes de curva"));
        g_meus[0] = curvas.m; g_meus[1] = curvas.tira;
        g_donoProc = (WNDPROC)SetWindowLongPtrW(dono, GWLP_WNDPROC, (LONG_PTR)procDono);
        SetLastError(0);
        id = (UINT)original(flags | TPM_RETURNCMD);
        erro = GetLastError();
        // Outro pode ter entrado na frente enquanto o menu estava aberto: aí o nosso fica, só repassando.
        if ((WNDPROC)GetWindowLongPtrW(dono, GWLP_WNDPROC) == procDono) { SetWindowLongPtrW(dono, GWLP_WNDPROC, (LONG_PTR)g_donoProc); g_donoProc = nullptr; }
        g_meus[0] = g_meus[1] = nullptr;
        while (GetMenuItemCount(menu) > n) if (!DeleteMenu(menu, n, MF_BYPOSITION)) break;
    }
    int meu = id >= kBase + kPreset && id < kBase + kTira + 40 ? (int)(id - kBase) : 0;
    if (meu) {
        id = 0;
        if (meu >= kTira) { g_nat = {}; tirarSalva(meu - kTira); }
        else {
            g_nat.escolheu = true;
            g_nat.t0 = GetTickCount64();
            g_nat.salvar = meu == kMais;
            if (meu < kSalva) g_nat.c = kProntas[meu - kPreset].c; else if (meu < kMais) g_nat.c = g_salvas[meu - kSalva];
            if (meu < kMais) usou(g_nat.c);
            // Com a foto pronta, a resposta do menu já é o comando do próprio Premiere.
            if (g_nat.fase == kFotografado) id = comecarSonda();
        }
        erro = 0;
    } else g_nat = {};
    if (!devolve) {
        if (id) PostMessageW(dono, WM_COMMAND, id, 0);
        return id || !erro ? TRUE : FALSE;
    }
    SetLastError(erro);
    return (BOOL)id;
}
using Menu_t = decltype(&TrackPopupMenu);
using MenuEx_t = decltype(&TrackPopupMenuEx);
Menu_t Menu_Original;
MenuEx_t MenuEx_Original;
BOOL WINAPI Menu_Hook(HMENU m, UINT f, int x, int y, int r, HWND h, const RECT* p) { return mostrar(m, f, h, [&](UINT g) { return Menu_Original(m, g, x, y, r, h, p); }); }
BOOL WINAPI MenuEx_Hook(HMENU m, UINT f, int x, int y, HWND h, LPTPMPARAMS p) { return mostrar(m, f, h, [&](UINT g) { return MenuEx_Original(m, g, x, y, h, p); }); }

LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case kDesenhou: {
        Lugar* n = (Lugar*)l;
        if (IsWindow(n->pai)) {
            bool mudouPai = n->pai != g_pai, mudou = mudouPai || !EqualRect(&n->r, &g_area) || !g_graf.h;
            if (mudouPai) { if (g_graf.h) DestroyWindow(g_graf.h); if (g_bot.h) DestroyWindow(g_bot.h); if (g_rod.h) DestroyWindow(g_rod.h); }
            g_pai = n->pai;
            g_area = n->r;
            g_este = n->este;
            // Lida no desenho: até o aviso chegar, o Premiere pode já ter apagado o objeto.
            g_esteVt = n->vt;
            mudou |= !g_vale;
            g_vale = true;
            if (mudou) { lerFundo(); posicionar(); }
        }
        delete n;
        return 0;
    }
    case kListou: {
        Lista* n = (Lista*)l;
        if (IsWindow(n->pai)) { g_lista = std::move(*n); porFaixa(); SetTimer(h, kRelogioLer, 160, nullptr); }
        delete n;
        return 0;
    }
    case kSujou: SetTimer(h, kRelogioLer, 160, nullptr); return 0;
    case kNomear: abrirNome(); return 0;
    case kChegou: { auto* s = (std::string*)l; receber(*s); delete s; return 0; }
    case kLigou: g_pediu = false; g_gravando = 0; g_lig = {}; porFaixa(); if (!w) { fecharLaco(); fecharAviso(); KillTimer(h, kRelogioExporta); g_pausadas = g_exportando = 0; } repintar(); if (w) pedir(); return 0;
    case kAjustes: {
        bool era = g_inteiro, eraCima = g_cima;
        ajustes();
        porFaixa();
        olharMarcados();
        if ((era != g_inteiro || eraCima != g_cima) && g_pai) { posicionar(); RedrawWindow(g_pai, nullptr, nullptr, RDW_INVALIDATE); }
        repintar();
        return 0;
    }
    case WM_TIMER:
        if (w == kRelogioLaco) passoDoLaco();
        else if (w == kRelogioFaixa) { KillTimer(h, w); if (g_faixa.h) InvalidateRect(g_faixa.h, nullptr, FALSE); }
        else if (w == kRelogioAviso) fecharAviso();
        else if (w == kRelogioExporta) olharExportar();
        else if (w == kRelogioNativo) { KillTimer(h, w); if (g_nat.rodape && g_nat.fase == kFotografando) falhouNativo("O Premiere não respondeu. Tente de novo"); else if (nativoAndando()) { if (g_nat.rodape && g_nat.fase == kFotografado) falhouNativo("Não deu certo. Use o botão direito no keyframe"); else mandar("N"); } }
        else if (w == kRelogioLer) {
            // Os cliques do laço trocam a seleção a toda hora: o gráfico espera ele acabar.
            if (g_arr.g == kPuxaPai) return 0;
            KillTimer(h, w);
            lerFundo();
            // A área dos keyframes pode ter sido escondida ou mudado de lugar sem se desenhar.
            RECT cli, a;
            bool vale = g_vale && GetClientRect(g_pai, &cli) && legivel(g_este, 8) && *(void**)g_este == g_esteVt && lugarDe(g_este, cli, a);
            if (g_vale && !vale) { g_vale = false; posicionar(); }
            else if (vale && !EqualRect(&a, &g_area)) { g_area = a; posicionar(); }
            // A lista também: outra aba por cima dela não avisa.
            if (g_lista.pai && !(GetClientRect(g_lista.pai, &cli) && legivel(g_lista.este, 8) && *(void**)g_lista.este == g_lista.vt && lugarDe(g_lista.este, cli, a))) { g_lista = {}; porFaixa(); }
            olharMarcados();
            porRodape();
            pedir();
        }
        else if (w == kRelogioAgulha) {
            // Uma pergunta custa 0,1 ms ao Premiere. Parada, três vezes mais espaçada.
            // Com a pessoa em outro programa, nem o registro é lido: isto roda 30 vezes por segundo.
            DWORD dono = 0;
            GetWindowThreadProcessId(GetForegroundWindow(), &dono);
            if (dono != GetCurrentProcessId()) return 0;
            ULONGLONG t = GetTickCount64();
            static ULONGLONG tema = 0;
            if (t - tema > 2000) { tema = t; COLORREF era = g_destaque; ajustes(); if (era != g_destaque) repintar(); }
            if (!g_ligado || g_arr.g == kAgulha || g_arr.g == kPuxaPai || g_d.ps.empty()) return 0;
            if (g_perguntando && t - g_perguntou < 1000) return 0;
            if (t - g_moveu > 500 && t - g_perguntou < 95) return 0;
            g_perguntando = true;
            g_perguntou = t;
            mandar("J");
        }
        else if (w == kRelogioSolto) {
            // Com o mouse no gráfico, ou em outro programa, nada muda por fora dele.
            POINT p;
            DWORD dono = 0;
            GetWindowThreadProcessId(GetForegroundWindow(), &dono);
            if (dono == GetCurrentProcessId() && GetCursorPos(&p) && WindowFromPoint(p) != g_graf.h) SetTimer(h, kRelogioLer, 10, nullptr);
        }
        else if (w == kRelogioVivo) {
            if (g_arr.g == kAgulha) mandar("T\t" + escrito(g_d.agulha));
            else if (g_arr.g != kParado && aoVivo()) gravar('V');
        }
        return 0;
    case kAcabou:
        fecharLaco();
        fecharAviso();
        fecharGrade();
        if (g_nome.h) DestroyWindow(g_nome.h);
        if (g_teclado) { UnhookWindowsHookEx(g_teclado); g_teclado = nullptr; }
        if (g_graf.h) DestroyWindow(g_graf.h);
        if (g_bot.h) DestroyWindow(g_bot.h);
        if (g_faixa.h) DestroyWindow(g_faixa.h);
        if (g_rod.h) DestroyWindow(g_rod.h);
        if (g_anc.h) DestroyWindow(g_anc.h);
        if (IsWindow(g_pai)) RedrawWindow(g_pai, nullptr, nullptr, RDW_INVALIDATE | RDW_ALLCHILDREN);
        g_ctl = nullptr;
        DestroyWindow(h);
        for (auto* n : {L"ThCurvas", L"ThCurvasBotao", L"ThCurvasNome", L"ThCurvasPreso", L"ThCurvasAviso", L"ThCurvasAncora", L"ThCurvasRodape"}) UnregisterClassW(classeDe(n).c_str(), eu());
        solta(g_txt); solta(g_txtC); solta(g_txtD); solta(g_dw); solta(g_d2d);
        return 0;
    }
    return DefWindowProcW(h, m, w, l);
}

// Primeira vez que a área é desenhada: estamos na thread da tela.
void comecar() {
    if (g_ctl || g_fim) return;
    WNDCLASSW c{};
    c.hInstance = eu();
    c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    std::wstring a = classeDe(L"ThCurvas"), b = classeDe(L"ThCurvasBotao"), d = classeDe(L"ThCurvasCtl");
    c.style = CS_DBLCLKS;
    c.lpfnWndProc = procGrafico; c.lpszClassName = a.c_str(); RegisterClassW(&c);
    c.style = 0;
    c.lpfnWndProc = procBotao; c.lpszClassName = b.c_str(); RegisterClassW(&c);
    c.lpfnWndProc = procCtl; c.lpszClassName = d.c_str(); RegisterClassW(&c);
    std::wstring nm = classeDe(L"ThCurvasNome");
    c.lpfnWndProc = procNome; c.lpszClassName = nm.c_str(); RegisterClassW(&c);
    std::wstring f = classeDe(L"ThCurvasPreso");
    c.lpfnWndProc = procFaixa; c.lpszClassName = f.c_str(); RegisterClassW(&c);
    std::wstring av = classeDe(L"ThCurvasAviso");
    c.lpfnWndProc = procAviso; c.lpszClassName = av.c_str(); RegisterClassW(&c);
    std::wstring an = classeDe(L"ThCurvasAncora");
    c.lpfnWndProc = procAncora; c.lpszClassName = an.c_str(); RegisterClassW(&c);
    std::wstring ro = classeDe(L"ThCurvasRodape");
    c.lpfnWndProc = procRodape; c.lpszClassName = ro.c_str(); RegisterClassW(&c);
    g_aberto = lerReg(L"Grafico") != L"0";
    g_caixa = lerReg(L"Caixa") != L"0";
    g_velocidade = lerReg(L"Velocidade") == L"1";
    g_prontas = lerReg(L"Prontas") != L"0";
    g_salvas = lerSalvas();
    lerUsos();
    ajustes();
    HWND h = CreateWindowExW(0, d.c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, c.hInstance, nullptr);
    if (!h) return;
    g_ctl = h;
    g_teclado = SetWindowsHookExW(WH_GETMESSAGE, teclado, nullptr, GetCurrentThreadId());
    HANDLE t = CreateThread(nullptr, 0, cano, nullptr, 0, nullptr);
    if (t) CloseHandle(t);
}

// ------------------------------------------------------------------ Premiere

using Desenha = size_t (*)(void*, void*, void*, void*);
Desenha Area_Original;
size_t Area_Hook(void* este, void* dc, void* c, void* d) {
    size_t r = Area_Original(este, dc, c, d);
    HWND h = t_pintando;
    RECT cli, a;
    if (h && !g_fim && GetClientRect(h, &cli) && lugarDe(este, cli, a)) {
        comecar();
        if (HWND ctl = g_ctl) { auto* n = new Lugar{h, a, este, *(void**)este}; if (!PostMessageW(ctl, kDesenhou, 0, (LPARAM)n)) delete n; }
    }
    return r;
}

Desenha Lista_Original;
size_t Lista_Hook(void* este, void* dc, void* c, void* d) {
    size_t r = Lista_Original(este, dc, c, d);
    HWND h = t_pintando;
    RECT cli;
    auto* n = new Lista{h, este};
    if (h && !g_fim && GetClientRect(h, &cli) && lugarDe(este, cli, n->r) && lerLista(este, *n)) {
        n->vt = *(void**)este;
        comecar();
        if (HWND ctl = g_ctl) if (PostMessageW(ctl, kListou, 0, (LPARAM)n)) n = nullptr;
    }
    delete n;
    return r;
}

// Todo clique passa por aqui a caminho da janela. O gancho WH_GETMESSAGE não serve de
// tranca: quem instala outro depois e não repassa deixa o nosso mudo, e o clique entra.
using Entrega = LRESULT (WINAPI*)(const MSG*);
Entrega EntregaW_Original, EntregaA_Original;
LRESULT WINAPI EntregaW_Hook(const MSG* m) { return m && !g_fim && !g_soMeus && (barraMouse(*m) || barraTecla(*m)) ? 0 : EntregaW_Original(m); }
LRESULT WINAPI EntregaA_Hook(const MSG* m) { return m && !g_fim && !g_soMeus && (barraMouse(*m) || barraTecla(*m)) ? 0 : EntregaA_Original(m); }

using BeginPaint_t = decltype(&BeginPaint);
BeginPaint_t BeginPaint_Original;
// A janela do painel pinta por cima das que estão dentro dela: a cada mudança, a lista do Premiere aparecia no lugar do gráfico por um ou
// dois quadros. Aqui o lugar das nossas sai do desenho dela. Não pelo estilo da janela: com ele, uma mudança que só mexesse embaixo do
// gráfico não geraria desenho nenhum, e é o desenho que avisa que é hora de reler.
void poupar(HWND pai, HDC d) {
    bool algum = false;
    for (HWND f : {g_graf.h, g_bot.h, g_rod.h, g_faixa.h, g_anc.h}) {
        RECT r;
        if (!f || GetParent(f) != pai || !IsWindowVisible(f) || !GetWindowRect(f, &r)) continue;
        MapWindowPoints(nullptr, pai, (POINT*)&r, 2);
        algum |= ExcludeClipRect(d, r.left, r.top, r.right, r.bottom) != ERROR;
    }
    // Na região de fora: a de dentro é do Premiere, que pode trocá-la no meio do desenho.
    if (algum) SetMetaRgn(d);
}
HDC WINAPI BeginPaint_Hook(HWND h, PAINTSTRUCT* p) {
    HDC d = BeginPaint_Original(h, p);
    t_pintando = h;
    if (d && h && h == g_pai && g_ctl && !g_fim) poupar(h, d);
    // O F1 vale antes de o Effect Controls aparecer: começa com a janela principal.
    if (!g_ctl && !g_fim) if (HWND r = GetAncestor(h, GA_ROOT); r && GetWindowThreadProcessId(r, nullptr) == GetCurrentThreadId() && itemDoPainel(GetMenu(r))) comecar();
    // O painel mudou (outro clipe, outro keyframe, agulha): relê quando sossegar.
    if (h == g_pai && h) if (HWND ctl = g_ctl) PostMessageW(ctl, kSujou, 0, 0);
    return d;
}

}  // namespace

// O 2025 trocou o visual do Premiere.
int versaoMaior() {
    wchar_t exe[1024];
    DWORD n = GetModuleFileNameW(nullptr, exe, 1024), t = n && n < 1024 ? GetFileVersionInfoSizeW(exe, nullptr) : 0;
    std::vector<char> b(t);
    VS_FIXEDFILEINFO* v = nullptr;
    UINT u = 0;
    return t && GetFileVersionInfoW(exe, 0, t, b.data()) && VerQueryValueW(b.data(), L"\\", (void**)&v, &u) && v ? HIWORD(v->dwFileVersionMS) : 99;
}

BOOL Wh_ModInit() {
    HMODULE motor = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)g_thApi->ganchar, &motor);
    auto achar = (Achar)(void*)GetProcAddress(motor, "thVirtual");
    void* f = achar && lerForma(achar) ? achar("EffectControlsKeyframeView@HandlerEffectControls@@", 8, g_forma.desenha) : nullptr;
    if (!f) return FALSE;
    g_baixinho = versaoMaior() < 25;
    // Sem a lista, só a trava do Parent fica de fora.
    // A tranca primeiro: sem ela não pode haver faixa dizendo que está preso.
    void* lst = achar("EffectControlsListView@HandlerEffectControls@@", 8, g_forma.desenha);
    if (!lst || !Wh_SetFunctionHook((void*)DispatchMessageW, (void*)EntregaW_Hook, (void**)&EntregaW_Original) || !Wh_SetFunctionHook((void*)DispatchMessageA, (void*)EntregaA_Hook, (void**)&EntregaA_Original) || !Wh_SetFunctionHook(lst, (void*)Lista_Hook, (void**)&Lista_Original)) Wh_Log(L"sem a trava do Transform do Parent");
    g_temSaida = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    lerIdiomas();
    // Sem o menu, o gráfico funciona igual.
    if (!g_nomes.empty() && !(Wh_SetFunctionHook((void*)TrackPopupMenu, (void*)Menu_Hook, (void**)&Menu_Original) && Wh_SetFunctionHook((void*)TrackPopupMenuEx, (void*)MenuEx_Hook, (void**)&MenuEx_Original))) Wh_Log(L"menu de keyframe sem os presets");
    return Wh_SetFunctionHook(f, (void*)Area_Hook, (void**)&Area_Original) && Wh_SetFunctionHook((void*)BeginPaint, (void*)BeginPaint_Hook, (void**)&BeginPaint_Original);
}

// Já aberto quando o mod liga: pede um desenho para saber onde fica.
void Wh_ModAfterInit() {
    EnumWindows([](HWND h, LPARAM) -> BOOL {
        DWORD p;
        GetWindowThreadProcessId(h, &p);
        if (p == GetCurrentProcessId() && IsWindowVisible(h)) RedrawWindow(h, nullptr, nullptr, RDW_INVALIDATE | RDW_ALLCHILDREN);
        return TRUE;
    }, 0);
}

void Wh_ModSettingsChanged() { if (HWND h = g_ctl) PostMessageW(h, kAjustes, 0, 0); }

void Wh_ModBeforeUninit() {
    g_fim = true;
    SetEvent(g_parar);
    DWORD_PTR r;
    if (HWND h = g_ctl) SendMessageTimeoutW(h, kAcabou, 0, 0, SMTO_ABORTIFHUNG, 3000, &r);
}

void Wh_ModUninit() {}
