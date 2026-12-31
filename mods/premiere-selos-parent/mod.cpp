// Selos do Parent: na ponta direita de cada clipe ligado, um selo diz quem é o pai, ou quantos filhos ele tem.
//
// Os vínculos e o lugar deles na sequência vêm do script (agente.js). Onde isso cai na tela sai da imagem da timeline: o tempo,
// dos números da régua (tempo.h); a altura, do nome de cada faixa (letras.h). Sem certeza, nenhum selo aparece.
//
// Os selos ficam numa janela transparente por cima da timeline, que o mouse atravessa e que não entra na foto que os outros
// mods tiram dela. É uma janela solta, e não uma filha: o Windows só aceita filha transparente em programa que se declara do
// Windows 8 em diante, e o Premiere não declara. Enquanto a timeline anda eles somem, e voltam quando ela para: um selo no clipe errado seria pior.
#include "../../nativo/compat/fala.h"
#include <windhawk_utils.h>
#include <windowsx.h>
#include <gdiplus.h>
#include <stdio.h>
#include <stdlib.h>
#include <atomic>
#include <memory>
#include <string>
#include "tempo.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

std::atomic<bool> g_fim{false}, g_comNome{true}, g_comPai{true}, g_familia{true}, g_mudouOpcao{false};
std::atomic<int> g_emVoo{0};
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

// ------------------------------------------------------------------ o que mostrar

struct Selo { int faixa = 0; double ini = 0, fim = 0; char tipo = 'f'; int cor = 0, filhos = 0; std::wstring nome; };
struct Mapa { int versao = 0, fps = 0; double zero = 0; bool pula = false; std::vector<Selo> selos; };
std::wstring deUtf8(const std::string& s) {
    std::wstring r(MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), r.data(), (int)r.size());
    return r;
}
bool lerMapa(const std::string& t, Mapa& m) {
    Mapa n;
    int pula = 0;
    size_t i = t.find('\n');
    if (i == std::string::npos || sscanf(t.c_str(), "%d %d %lf %d", &n.versao, &n.fps, &n.zero, &pula) != 4) return false;
    n.pula = pula;
    for (i++; i < t.size();) {
        const size_t f = std::min(t.find('\n', i), t.size());
        const std::string l = t.substr(i, f - i);
        Selo s;
        int onde = 0;
        if (sscanf(l.c_str(), "%d %lf %lf %c %d %d%n", &s.faixa, &s.ini, &s.fim, &s.tipo, &s.cor, &s.filhos, &onde) == 6 && s.fim > s.ini && s.faixa >= 0) {
            if ((size_t)onde + 1 < l.size()) s.nome = deUtf8(l.substr(onde + 1));
            n.selos.push_back(std::move(s));
        }
        i = f + 1;
    }
    m = std::move(n);
    return true;
}

// ------------------------------------------------------------------ onde mostrar

struct Altura { int faixa; float y; };  // faixa: 0 é V1; y: o meio dos botões dela, em pontos da janela
// As faixas de vídeo à vista. A foto é a coluna de letras::coluna, e x0 é onde ela começa na janela.
std::vector<Altura> alturas(const achar::Foto& f, const achar::Linha& l, int x0) {
    std::vector<Altura> r;
    const int sync = (int)(achar::kMedidas[achar::g_medida].sync * l.e) - x0, larg = (int)(32 * l.e) + 1;
    if (sync < 0 || f.w < sync + larg) return r;
    achar::Foto s;
    s.w = larg; s.h = std::min(f.h, l.fundo);
    for (int y = 0; y < s.h; y++) s.px.insert(s.px.end(), f.px.begin() + (size_t)y * f.w + sync, f.px.begin() + (size_t)y * f.w + sync + larg);
    std::vector<std::pair<int, float>> ys;
    for (int y = (int)(l.regua / l.e) + 4; y < s.h / l.e - 4; y++) {
        const int linha = (int)((y + .5f) * l.e);
        bool lisa = true;
        for (int x = (int)(9 * l.e); x < (int)(23 * l.e) && lisa; x++) lisa = achar::dif(s.em(x, linha), s.em((int)(8 * l.e), linha)) < 16;
        if (lisa) continue;
        const float n = std::max(achar::parecido(s, l.e, y, 0), achar::parecido(s, l.e, y, 1));
        if (n < .7f) continue;
        if (!ys.empty() && y - ys.back().first < 10) { if (n > ys.back().second) ys.back() = {y, n}; } else ys.push_back({y, n});
    }
    std::vector<int> nome;
    for (auto& y : ys) nome.push_back(letras::faixa(f, sync, (int)(y.first * l.e), l.e));
    const int n = (int)nome.size();
    // De cima para baixo os nomes andam de um em um: V3 V2 V1 A1 A2. Um fora da ordem é leitura errada, e aí nada vale.
    for (int i = 0, a = -1; i < n; i++) if (nome[i]) {
        if (a >= 0 && ((nome[a] < 0 && nome[i] > 0) || ((nome[a] > 0) == (nome[i] > 0) && nome[a] - nome[i] != i - a))) return {};
        a = i;
    }
    // Uma que não se leu vale pelas vizinhas. Para baixo, só com um vídeo ou a A1 depois dela: podia ser um áudio.
    for (int i = n - 2; i >= 0; i--) if (!nome[i] && nome[i + 1] > 0) nome[i] = nome[i + 1] + 1;
    for (int i = 1; i + 1 < n; i++) if (!nome[i] && nome[i - 1] > 1 && nome[i + 1] == -1) nome[i] = nome[i - 1] - 1;
    for (int i = 0; i < n; i++) if (nome[i] > 0) r.push_back({nome[i] - 1, (ys[i].first + .5f) * l.e});
    return r;
}

// Um selo na tela, em pontos da janela. texto vazio: só o ícone.
struct Placa { float x, y, w, h; char tipo; int cor; std::wstring texto; };
constexpr float kAlto = 15, kIcone = 19, kVao = 3, kBeira = 4;
// mede: a largura de um texto a 100%.
template <class M>
std::vector<Placa> arrumar(const std::vector<Selo>& selos, const std::vector<Altura>& as, const tempo::Tempo& t, const achar::Linha& l, bool comNome, bool comPai, M mede) {
    std::vector<Placa> r;
    if (!t.ok) return r;
    struct Uso { int faixa; double ini; float x; };
    std::vector<Uso> usos;  // num clipe que é filho e pai, o segundo selo fica à esquerda do primeiro
    for (const Selo& s : selos) {
        if (s.tipo == 'p' && !comPai) continue;
        auto a = std::find_if(as.begin(), as.end(), [&](const Altura& k) { return k.faixa == s.faixa; });
        if (a == as.end()) continue;
        const float h = kAlto * l.e, y = a->y - h / 2;
        if (y < l.regua + 5 * l.e || y + h > l.fundo) continue;
        const float x0 = (float)std::max<double>(l.esq, t.onde(s.ini)) + kBeira * l.e;
        auto u = std::find_if(usos.begin(), usos.end(), [&](const Uso& k) { return k.faixa == s.faixa && k.ini == s.ini; });
        const float x1 = u != usos.end() ? u->x : (float)std::min<double>(l.dir, t.onde(s.fim)) - kBeira * l.e, cabe = (x1 - x0) / l.e;
        if (cabe < kIcone) continue;
        std::wstring texto = s.tipo == 'p' ? std::to_wstring(s.filhos) : s.tipo == 'x' ? fala::em(L"no parent", L"sem pai", L"sin padre") : s.nome;
        float w = kIcone;
        if (s.tipo != 'p' && !comNome) texto.clear();
        if (!texto.empty()) {
            // O nome do clipe também quer lugar: o selo fica com metade, e o nome comprido termina em reticências.
            const float max = s.tipo == 'p' ? cabe : std::min(cabe * .5f, 150.f), quer = kIcone + mede(texto) + 6;
            if (quer <= max) w = quer;
            else if (s.tipo != 'p' && max >= 54) w = max;
            else texto.clear();
        }
        w *= l.e;
        r.push_back({x1 - w, y, w, h, s.tipo, s.cor, texto});
        if (u != usos.end()) u->x = x1 - w - kVao * l.e; else usos.push_back({s.faixa, s.ini, x1 - w - kVao * l.e});
    }
    return r;
}

// ------------------------------------------------------------------ o desenho

ULONG_PTR g_gdi = 0;
bool gdi() {
    if (g_gdi) return true;
    Gdiplus::GdiplusStartupInput s;
    if (Gdiplus::GdiplusStartup(&g_gdi, &s, nullptr) != Gdiplus::Ok) g_gdi = 0;
    return g_gdi;
}
float medir(const std::wstring& s) {
    using namespace Gdiplus;
    if (!gdi()) return 1e6f;
    Bitmap b(1, 1, PixelFormat32bppPARGB);
    Graphics g(&b);
    g.SetTextRenderingHint(TextRenderingHintAntiAlias);
    Font f(L"Segoe UI", 10.5f, FontStyleBold, UnitPixel);
    RectF r;
    g.MeasureString(s.c_str(), -1, &f, PointF(0, 0), StringFormat::GenericTypographic(), &r);
    return r.Width + 1;
}
// Claras: o texto por cima é sempre escuro, e elas aparecem em qualquer cor de etiqueta.
constexpr COLORREF kCores[8] = {RGB(255, 214, 92), RGB(125, 224, 255), RGB(255, 158, 196), RGB(158, 240, 150), RGB(210, 180, 255), RGB(255, 178, 112), RGB(130, 240, 212), RGB(235, 235, 240)};
constexpr COLORREF kPerdeu = RGB(255, 96, 88), kUnica = RGB(240, 240, 244);
void redondo(Gdiplus::GraphicsPath& p, float x, float y, float w, float h, float r) {
    const float d = std::min({r, w / 2, h / 2}) * 2;
    p.AddArc(x, y, d, d, 180, 90);
    p.AddArc(x + w - d, y, d, d, 270, 90);
    p.AddArc(x + w - d, y + h - d, d, d, 0, 90);
    p.AddArc(x, y + h - d, d, d, 90, 90);
    p.CloseFigure();
}
// px: w x h, com a transparência já multiplicada, e zerado. dx, dy: o canto da imagem, em pontos da janela.
void desenhar(DWORD* px, int w, int h, const std::vector<Placa>& ps, float e, int dx, int dy, bool familia) {
    using namespace Gdiplus;
    if (!gdi()) return;
    Bitmap b(w, h, w * 4, PixelFormat32bppPARGB, (BYTE*)px);
    Graphics g(&b);
    g.SetSmoothingMode(SmoothingModeAntiAlias);
    g.SetPixelOffsetMode(PixelOffsetModeHalf);
    g.SetTextRenderingHint(TextRenderingHintAntiAlias);  // o ClearType precisa de um fundo opaco
    Font f(L"Segoe UI", 10.5f * e, FontStyleBold, UnitPixel);
    StringFormat sf(StringFormat::GenericTypographic());
    sf.SetFormatFlags(StringFormatFlagsNoWrap);
    sf.SetTrimming(StringTrimmingEllipsisCharacter);
    sf.SetLineAlignment(StringAlignmentCenter);
    const Color tinta(255, 22, 22, 26);
    SolidBrush escuro(tinta);
    for (const Placa& p : ps) {
        const float x = std::round(p.x) - dx, y = std::round(p.y) - dy;
        const COLORREF c = p.tipo == 'x' ? kPerdeu : familia ? kCores[std::abs(p.cor) % 8] : kUnica;
        {
            // Um fio escuro em volta separa o selo de um clipe da mesma cor.
            GraphicsPath a, k;
            redondo(a, x - e, y - e, p.w + 2 * e, p.h + 2 * e, 5 * e);
            redondo(k, x, y, p.w, p.h, 4 * e);
            SolidBrush sombra(Color(120, 0, 0, 0)), cor(Color(255, GetRValue(c), GetGValue(c), GetBValue(c)));
            g.FillPath(&sombra, &a);
            g.FillPath(&cor, &k);
        }
        const float cx = x + kIcone / 2 * e, cy = y + p.h / 2;
        Pen traco(tinta, 1.5f * e);
        traco.SetStartCap(LineCapRound); traco.SetEndCap(LineCapRound);
        if (p.tipo == 'p') {
            // Um em cima, dois embaixo.
            g.DrawLine(&traco, cx, cy - 2 * e, cx - 4 * e, cy + 3 * e);
            g.DrawLine(&traco, cx, cy - 2 * e, cx + 4 * e, cy + 3 * e);
            g.FillEllipse(&escuro, cx - 2.5f * e, cy - 5.5f * e, 5 * e, 5 * e);
            for (int k : {-1, 1}) g.FillEllipse(&escuro, cx + k * 4 * e - 2 * e, cy + 1.2f * e, 4 * e, 4 * e);
        } else {
            // Dois elos de corrente; soltos quando o pai sumiu.
            const float abre = p.tipo == 'x' ? 1.6f : 0;
            const GraphicsState era = g.Save();
            g.TranslateTransform(cx, cy);
            g.RotateTransform(-40);
            for (int k : {-1, 1}) { GraphicsPath elo; redondo(elo, (k < 0 ? -6.4f - abre : -.6f + abre) * e, -2.4f * e, 7 * e, 4.8f * e, 2.4f * e); g.DrawPath(&traco, &elo); }
            g.Restore(era);
        }
        if (!p.texto.empty()) g.DrawString(p.texto.c_str(), -1, &f, RectF(x + (kIcone - 1) * e, y, p.w - (kIcone + 2) * e, p.h), &sf, &escuro);
    }
    g.Flush(FlushIntentionSync);
}

// ------------------------------------------------------------------ a janela, na thread da tela

constexpr UINT kAcabou = WM_APP + 1;
constexpr int kPasso = 60;        // ms entre uma olhada e outra
constexpr int kDescanso = 220;    // ms de timeline parada até os selos voltarem: a Timeline suave ainda desliza um pouco depois da roda
Mapa g_mapa;
HWND g_ctl = nullptr, g_vidro = nullptr, g_painel = nullptr;
achar::Linha g_lugar;
tempo::Tempo g_certo;
achar::Foto g_tira, g_coluna;     // a régua e a coluna dos nomes da última olhada
achar::Foto g_tiraCerta;          // a régua da hora de g_certo
ULONGLONG g_procurou = 0, g_gesto = 0, g_olhou = 0, g_andou = 0, g_largou = 0;
bool g_refazer = true, g_puxa = false, g_aMostra = false;
POINT g_apertou{}, g_canto{};       // g_canto: onde a timeline está na tela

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
void pedir(const wchar_t* qual) {
    static int vez = 0;
    std::wstring d = dados();
    if (d.empty()) return;
    CreateDirectoryW(d.c_str(), nullptr);
    d += L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    d += std::wstring(L"\\") + qual + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f != INVALID_HANDLE_VALUE) CloseHandle(f);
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
    r.assign(t < 8u << 20 ? t : 0, 0);
    ReadFile(f, r.data(), (DWORD)r.size(), &n, nullptr);
    CloseHandle(f);
    r.resize(n);
    visto = a.ftLastWriteTime;
    return true;
}

void apagar() { if (g_vidro && g_aMostra) ShowWindow(g_vidro, SW_HIDE); g_aMostra = false; g_refazer = true; }
void largar() {
    if (g_vidro) DestroyWindow(g_vidro);
    g_vidro = nullptr; g_painel = nullptr; g_aMostra = false; g_refazer = true;
    g_certo = {}; g_tira = g_coluna = g_tiraCerta = {};
}
LRESULT CALLBACK procVidro(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_NCHITTEST) return HTTRANSPARENT;
    if (m == WM_ERASEBKGND) return 1;
    return DefWindowProcW(h, m, w, l);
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
void procurar() {
    HWND h = nullptr;
    // A mesma janela pode ter trocado de aba: precisa continuar sendo uma timeline.
    if (g_painel && IsWindow(g_painel) && IsWindowVisible(g_painel) && achar::ehTimeline(g_painel, true)) h = g_painel;
    else EnumWindows(olharJanela, (LPARAM)&h);
    if (!h) { largar(); return; }
    if (h != g_painel) { largar(); g_painel = h; }
    const achar::Linha& n = achar::g_tl;
    // O começo das faixas varia uns pontos com a rolagem; só vale a diferença de verdade.
    const int esq = g_lugar.h == h && std::abs(g_lugar.esq - n.esq) <= 8 * n.e ? g_lugar.esq : n.esq;
    if (g_lugar.h != h || g_lugar.tam.cx != n.tam.cx || g_lugar.tam.cy != n.tam.cy || g_lugar.regua != n.regua || g_lugar.esq != esq) g_refazer = true;
    g_lugar = n;
    g_lugar.esq = esq;
}
// Põe os selos na tela. A imagem é só do pedaço que eles ocupam.
void mostrar(const std::vector<Placa>& ps) {
    if (ps.empty()) { if (g_vidro && g_aMostra) ShowWindow(g_vidro, SW_HIDE); g_aMostra = false; return; }
    const int m = (int)std::ceil(2 * g_lugar.e);
    RECT r{LONG_MAX, LONG_MAX, 0, 0};
    for (const Placa& p : ps) {
        r.left = std::min(r.left, (LONG)p.x - m); r.top = std::min(r.top, (LONG)p.y - m);
        r.right = std::max(r.right, (LONG)std::ceil(p.x + p.w) + m); r.bottom = std::max(r.bottom, (LONG)std::ceil(p.y + p.h) + m);
    }
    const int w = r.right - r.left, h = r.bottom - r.top;
    if (w < 1 || h < 1 || w > 16000 || h > 8000) return;
    // A timeline pode ter saído para outra janela, ou voltado: o vidro é sempre da janela em que ela está.
    const HWND janela = GetAncestor(g_painel, GA_ROOT);
    if (g_vidro && GetWindow(g_vidro, GW_OWNER) != janela) { DestroyWindow(g_vidro); g_vidro = nullptr; }
    if (!g_vidro) g_vidro = CreateWindowExW(WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, classe(L"ThSelos").c_str(), L"", WS_POPUP, 0, 0, 1, 1, janela, nullptr, eu(), nullptr);
    if (!g_vidro) return;
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB};
    void* px = nullptr;
    HBITMAP b = CreateDIBSection(nullptr, &bi, DIB_RGB_COLORS, &px, nullptr, 0);
    if (!b) return;
    desenhar((DWORD*)px, w, h, ps, g_lugar.e, r.left, r.top, g_familia);
    HDC d = CreateCompatibleDC(nullptr);
    HGDIOBJ v = SelectObject(d, b);
    g_canto = {};
    ClientToScreen(g_painel, &g_canto);
    POINT p{g_canto.x + r.left, g_canto.y + r.top}, zero{};
    SIZE tam{w, h};
    BLENDFUNCTION k{AC_SRC_OVER, 0, 255, AC_SRC_ALPHA};
    const bool ok = UpdateLayeredWindow(g_vidro, nullptr, &p, &tam, d, &zero, 0, &k, ULW_ALPHA);
    SelectObject(d, v);
    DeleteDC(d);
    DeleteObject(b);
    // Logo acima da janela da timeline, e abaixo do que já estiver por cima dela: um painel solto ou uma caixa de diálogo.
    HWND acima = GetWindow(janela, GW_HWNDPREV);
    if (acima == g_vidro) acima = GetWindow(g_vidro, GW_HWNDPREV);
    if (ok) SetWindowPos(g_vidro, acima ? acima : HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW);
    g_aMostra = ok;
}
// A régua e os nomes das faixas, que dizem se a timeline andou. Dos riscos para baixo não conta: a agulha passa ali.
bool andou() {
    achar::Foto t, c;
    const RECT rc = letras::coluna(g_lugar);
    if (!achar::fotografar(g_painel, tempo::tira(g_lugar), t) || !achar::fotografar(g_painel, rc, c)) return true;
    const size_t n = (size_t)t.w * std::min(t.h, (int)(14 * g_lugar.e)), de = (size_t)c.w * std::min(c.h, g_lugar.regua + 1);
    const bool igual = g_tira.px.size() == t.px.size() && g_coluna.px.size() == c.px.size() && std::equal(t.px.begin(), t.px.begin() + n, g_tira.px.begin()) && std::equal(c.px.begin() + de, c.px.end(), g_coluna.px.begin() + de);
    g_tira = std::move(t); g_coluna = std::move(c);
    return !igual;
}
void refazer() {
    g_refazer = false;
    const tempo::Cena c{{}, -1, 0, g_mapa.fps, g_mapa.zero, g_certo, g_mapa.pula};
    tempo::Tempo t = tempo::pelosNumeros(g_tira, g_tira.h - 1, g_lugar, c);
    if (!t.ok) t = tempo::seguir(g_tiraCerta, g_tira, g_lugar, g_certo);
    if (t.ok) { g_certo = t; g_tiraCerta = g_tira; }
    mostrar(arrumar(g_mapa.selos, alturas(g_coluna, g_lugar, letras::coluna(g_lugar).left), t, g_lugar, g_comNome, g_comPai, medir));
}
void passo() {
    static FILETIME visto{};
    const ULONGLONG t = GetTickCount64();
    std::string s;
    if (Mapa m; lerNovo(L"selos-", visto, s) && lerMapa(s, m)) {
        if (m.fps != g_mapa.fps || m.zero != g_mapa.zero || m.pula != g_mapa.pula) g_certo = {};
        g_mapa = std::move(m);
        g_refazer = true;
        g_largou = 0;
    }
    if (g_mudouOpcao.exchange(false)) g_refazer = true;
    // Sem nenhum vínculo na sequência, nem se olha para a tela.
    if (g_mapa.selos.empty()) { if (g_painel) largar(); return; }
    if (g_puxa && GetAsyncKeyState(VK_LBUTTON) >= 0 && GetAsyncKeyState(VK_MBUTTON) >= 0) g_puxa = false;
    if (g_puxa) return;
    const bool perto = t - g_gesto < 1500;
    if (t - g_procurou > (g_painel ? perto ? 1000u : 4000u : 1500u)) { g_procurou = t; procurar(); }
    if (!g_painel) return;
    RECT c;
    if (!IsWindow(g_painel) || !IsWindowVisible(g_painel) || !GetClientRect(g_painel, &c) || c.right != g_lugar.tam.cx || c.bottom != g_lugar.tam.cy) { apagar(); g_procurou = 0; return; }
    // A janela do Premiere andou: solto, o vidro ficaria para trás.
    if (POINT k{}; g_aMostra && ClientToScreen(g_painel, &k) && (k.x != g_canto.x || k.y != g_canto.y)) { apagar(); g_andou = t; return; }
    if (!perto && !g_refazer && t - g_olhou < 300) return;  // tocando, a timeline vira a página sozinha
    g_olhou = t;
    if (andou()) { apagar(); g_andou = t; return; }
    if (!g_refazer || t - g_andou < kDescanso) return;
    if (g_largou && t - g_largou < 900) return;  // o clipe pode ter mudado de lugar, e o script ainda não contou
    g_largou = 0;
    refazer();
}
LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_TIMER) { if (!g_fim) passo(); return 0; }
    if (m == kAcabou) {
        KillTimer(h, 1);
        largar();
        g_ctl = nullptr;
        if (g_gdi) Gdiplus::GdiplusShutdown(g_gdi);
        g_gdi = 0;
        DestroyWindow(h);
        UnregisterClassW(classe(L"ThSelos").c_str(), eu());
        UnregisterClassW(classe(L"ThSelosCtl").c_str(), eu());
        return 1;
    }
    return DefWindowProcW(h, m, w, l);
}
void comecar() {
    WNDCLASSW k{};
    k.hInstance = eu();
    std::wstring a = classe(L"ThSelosCtl"), b = classe(L"ThSelos");
    k.lpfnWndProc = procCtl; k.lpszClassName = a.c_str(); RegisterClassW(&k);
    k.lpfnWndProc = procVidro; k.lpszClassName = b.c_str(); RegisterClassW(&k);
    g_ctl = CreateWindowExW(0, a.c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, k.hInstance, nullptr);
    if (!g_ctl) return;
    SetTimer(g_ctl, 1, kPasso, nullptr);
    pedir(L"selos-tudo");
}

std::atomic<DWORD> g_linha{0};
void espiar(const MSG* m) {
    const UINT i = m->message;
    if (g_mapa.selos.empty()) return;
    const ULONGLONG t = GetTickCount64();
    if (m->hwnd == g_painel && g_painel) {
        if (i == WM_MOUSEWHEEL || i == WM_MOUSEHWHEEL) { apagar(); g_andou = t; }
        else if (i == WM_LBUTTONDOWN || i == WM_MBUTTONDOWN) g_apertou = {GET_X_LPARAM(m->lParam), GET_Y_LPARAM(m->lParam)};
        // Puxando um clipe, uma barra ou a divisa, tudo anda; levar a agulha pela régua não mexe em nada.
        else if (i == WM_MOUSEMOVE && !g_puxa && (m->wParam & (MK_LBUTTON | MK_MBUTTON)) && g_apertou.y > g_lugar.regua &&
                 (std::abs(GET_X_LPARAM(m->lParam) - g_apertou.x) > 4 || std::abs(GET_Y_LPARAM(m->lParam) - g_apertou.y) > 4)) { g_puxa = true; apagar(); }
    }
    if (i == WM_LBUTTONUP || i == WM_MBUTTONUP || i == WM_KEYUP || i == WM_COMMAND || i == WM_MOUSEWHEEL || i == WM_MOUSEHWHEEL) {
        static ULONGLONG avisou = 0;
        g_gesto = t;
        if (g_puxa && (i == WM_LBUTTONUP || i == WM_MBUTTONUP)) { g_puxa = false; g_andou = t; if (i == WM_LBUTTONUP) g_largou = t; }
        if (i == WM_LBUTTONUP) g_procurou = 0;  // pode ter trocado de aba
        if (i != WM_MOUSEWHEEL && i != WM_MOUSEHWHEEL && t - avisou > 500) { avisou = t; pedir(L"selos-mexeu"); }
    }
}
template <class F>
LRESULT entregar(const MSG* m, F original) {
    if (!m || g_fim) return original(m);
    // A thread das janelas do Premiere: a primeira que atende um painel.
    if (!g_linha && m->hwnd && achar::ehPainel(m->hwnd)) { DWORD zero = 0; if (g_linha.compare_exchange_strong(zero, GetCurrentThreadId())) comecar(); }
    // Antes de o Premiere atender: os selos já sumiram quando a timeline se mexe.
    if (g_linha == GetCurrentThreadId() && g_ctl) espiar(m);
    return original(m);
}
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageW_Original); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageA_Original); }

void lerOpcoes() {
    g_comNome = Wh_GetIntSetting(L"nome") != 0;
    g_comPai = Wh_GetIntSetting(L"pai") != 0;
    g_familia = Wh_GetIntSetting(L"familia") != 0;
    g_mudouOpcao = true;
}

}  // namespace

BOOL Wh_ModInit() {
    lerOpcoes();
    return WindhawkUtils::SetFunctionHook(DispatchMessageW, DispatchMessageW_Hook, &DispatchMessageW_Original) &&
           WindhawkUtils::SetFunctionHook(DispatchMessageA, DispatchMessageA_Hook, &DispatchMessageA_Original);
}
void Wh_ModSettingsChanged() { lerOpcoes(); }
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
