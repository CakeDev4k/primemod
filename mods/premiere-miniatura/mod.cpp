// Miniatura: o mouse parado num clipe da timeline mostra o quadro daquele ponto.
//
// O que aparece é o quadro da sequência inteira, com efeitos, como no monitor do programa. O mouse diz o ponto, a imagem
// da timeline diz o tempo (tempo.h), e o script (agente.js) grava o quadro sem mexer na agulha.
#include <windhawk_utils.h>
#include <windowsx.h>
#include <gdiplus.h>
#include <stdio.h>
#include <stdlib.h>
#include <atomic>
#include <memory>
#include <mutex>
#include <string>
#include "tempo.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

std::atomic<bool> g_fim{false};
std::atomic<int> g_emVoo{0}, g_espera{500}, g_tamanho{320};
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

// Tudo daqui para baixo vive na thread da tela.
constexpr UINT kAcabou = WM_APP + 1, kSombra = WM_APP + 2, kDescobrir = WM_APP + 3;
enum Etapa { kNada, kParando, kDados, kQuadro, kMostrando };
Etapa g_etapa = kNada;
HWND g_ctl = nullptr, g_janela = nullptr, g_painel = nullptr;
POINT g_ponto{};                 // onde o mouse parou, em pontos da tela
ULONGLONG g_desde = 0;
int g_numero = 0;                // de cada pedido: a resposta de um que já não interessa é jogada fora
double g_quadro = 0;
int g_fps = 24;
int g_faixa = 0;                 // a faixa embaixo do mouse, quando se sabe
bool g_sabeFaixa = false;
HWND g_sobre = nullptr;          // o painel embaixo do mouse, enquanto se vigia o aviso do Premiere
bool g_editou = true;
HBITMAP g_imagem = nullptr;
SIZE g_tam{};
POINT g_onde{};                  // o canto da janela, com a sombra
float g_escala = 1;
int g_opaco = 100;
ULONGLONG g_abriu = 0;
ULONG_PTR g_gdi = 0;
FILETIME g_vDados{}, g_vPronta{};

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
void pedir(const wchar_t* qual, const std::string& texto = "") {
    static int vez = 0;
    std::wstring d = dados();
    if (d.empty()) return;
    CreateDirectoryW(d.c_str(), nullptr);
    d += L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    // O pid vai no nome: com dois Premieres abertos, só o certo atende.
    d += std::wstring(L"\\") + qual + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    DWORD n;
    WriteFile(f, texto.data(), (DWORD)texto.size(), &n, nullptr);
    CloseHandle(f);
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
struct Mapa { double fim = 0, agulha = 0, zero = 0; int numero = 0, fps = 0; bool pula = false; std::vector<double> bordas; std::vector<std::pair<double, double>> video; };
bool lerMapa(const std::string& t, Mapa& m) {
    const char* p = t.c_str();
    char* q;
    m.numero = strtol(p, &q, 10); if (q == p) return false; p = q;
    m.fps = strtol(p, &q, 10); p = q;
    m.fim = strtod(p, &q); p = q;
    m.agulha = strtod(p, &q); if (q == p) return false; p = q;
    m.zero = strtod(p, &q); p = q;
    m.pula = strtol(p, &q, 10); p = q;
    for (;;) {
        const long faixa = strtol(p, &q, 10); if (q == p) break; p = q;
        const double a = strtod(p, &q); if (q == p) break; p = q;
        const double b = strtod(p, &q); if (q == p) break; p = q;
        strtol(p, &q, 10); if (q == p) break; p = q;
        if (b <= a) continue;
        m.bordas.push_back(a); m.bordas.push_back(b);
        if (faixa >= 0) m.video.push_back({a, b});
    }
    std::sort(m.bordas.begin(), m.bordas.end());
    return m.fps > 0;
}
std::wstring relogio(double quadro, int fps) {
    const long long q = (long long)quadro, s = q / fps;
    wchar_t b[40];
    swprintf(b, 40, L"%02lld:%02lld:%02lld:%02lld", s / 3600, s / 60 % 60, s % 60, q % fps);
    return b;
}
// A imagem no tamanho pedido: o lado maior com "maior" pontos.
SIZE caber(int l, int a, int maior) { return l >= a ? SIZE{maior, std::max(1, maior * a / std::max(1, l))} : SIZE{std::max(1, maior * l / a), maior}; }
// Como a miniatura se apresenta, em pontos a 100%.
enum Relogio { kDentro, kEmbaixo, kSemRelogio };
struct Estilo { int cantos = 12, moldura = 4, sombra = 60, opacidade = 100; COLORREF cor = RGB(24, 24, 27); Relogio relogio = kDentro; bool abaixo = false, suave = true, info = true, semAviso = true, nada = false; };
// O clipe embaixo do mouse, com os tempos já escritos como a sequência escreve.
struct Info { std::wstring nome, ini, fim, dura; };
std::mutex g_trancaEstilo;
Estilo g_estilo;  // as opções mudam em outra thread
Estilo estilo() { std::lock_guard t(g_trancaEstilo); return g_estilo; }

constexpr int kPe = 22, kInfo = 36;
// "00:00:03:07" é 3:07: sobra só o que diz algo.
std::wstring curto(const std::wstring& t) {
    size_t i = 0;
    while (i + 4 < t.size() && (t[i] == L'0' || t[i] == L':' || t[i] == L';')) i++;
    return t.substr(i);
}
void redondo(Gdiplus::GraphicsPath& p, float x, float y, float w, float h, float r) {
    r = std::min({r, w / 2, h / 2});
    if (r < .5f) { p.AddRectangle(Gdiplus::RectF(x, y, w, h)); return; }
    const float d = r * 2;
    p.AddArc(x, y, d, d, 180, 90);
    p.AddArc(x + w - d, y, d, d, 270, 90);
    p.AddArc(x + w - d, y + h - d, d, d, 0, 90);
    p.AddArc(x, y + h - d, d, d, 90, 90);
    p.CloseFigure();
}
// O cartão pronto, com a transparência em cada ponto. tam é a imagem toda; folga é o que sobra em volta do cartão para a sombra.
HBITMAP montar(const std::wstring& arquivo, int maior, float e, const std::wstring& texto, const Estilo& k, SIZE& tam, int& folga, const Info& info = {}) {
    using namespace Gdiplus;
    if (!g_gdi) { GdiplusStartupInput s; if (GdiplusStartup(&g_gdi, &s, nullptr) != Ok) { g_gdi = 0; return nullptr; } }
    auto im = std::make_unique<Bitmap>(arquivo.c_str());
    if (im->GetLastStatus() != Ok || !im->GetWidth()) return nullptr;
    const SIZE s = caber((int)im->GetWidth(), (int)im->GetHeight(), maior);
    const int borda = (int)std::lround(k.moldura * e), relogioEm = k.relogio == kEmbaixo ? (int)(kPe * e) : 0, dizer = info.nome.empty() ? 0 : (int)(kInfo * e), pe = relogioEm + dizer;
    folga = k.sombra ? (int)(22 * e) : 0;
    const SIZE cartao{s.cx + 2 * borda, s.cy + 2 * borda + pe};
    tam = {cartao.cx + 2 * folga, cartao.cy + 2 * folga};
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), tam.cx, -tam.cy, 1, 32, BI_RGB};
    void* px = nullptr;
    HBITMAP r = CreateDIBSection(nullptr, &bi, DIB_RGB_COLORS, &px, nullptr, 0);
    if (!r) return nullptr;
    const Color fundo(255, GetRValue(k.cor), GetGValue(k.cor), GetBValue(k.cor));
    const bool claro = GetRValue(k.cor) * 3 + GetGValue(k.cor) * 6 + GetBValue(k.cor) > 1400;
    const float raio = k.cantos * e;
    {
        Bitmap b(tam.cx, tam.cy, tam.cx * 4, PixelFormat32bppPARGB, (BYTE*)px);
        Graphics g(&b);
        g.Clear(Color(0, 0, 0, 0));
        g.SetSmoothingMode(SmoothingModeAntiAlias);
        g.SetPixelOffsetMode(PixelOffsetModeHalf);
        // A sombra: camadas quase transparentes, da maior para a menor, que se somam perto do cartão.
        for (int i = folga; i > 0; i -= std::max(1, (int)e)) {
            const float n = i * .72f, c = 1 - i / (float)folga;
            GraphicsPath p;
            redondo(p, folga - n, folga - n + 5 * e, cartao.cx + 2 * n, cartao.cy + 2 * n, raio + borda + n);
            SolidBrush t(Color((BYTE)std::lround(k.sombra * .17f * (.25f + c)), 0, 0, 0));
            g.FillPath(&t, &p);
        }
        if (borda || pe) {
            GraphicsPath p;
            redondo(p, (float)folga, (float)folga, (float)cartao.cx, (float)cartao.cy, raio ? raio + borda : 0);
            SolidBrush t(fundo);
            g.FillPath(&t, &p);
        }
        // Primeiro no tamanho certo, depois como tinta: só assim o recorte dos cantos sai liso.
        Bitmap menor(s.cx, s.cy, PixelFormat32bppPARGB);
        {
            Graphics m(&menor);
            ImageAttributes a;
            a.SetWrapMode(WrapModeTileFlipXY);  // sem isto a beirada escurece
            m.SetInterpolationMode(InterpolationModeHighQualityBicubic);
            m.SetPixelOffsetMode(PixelOffsetModeHalf);
            m.Clear(Color(255, 0, 0, 0));
            m.DrawImage(im.get(), Rect(0, 0, s.cx, s.cy), 0, 0, im->GetWidth(), im->GetHeight(), UnitPixel, &a);
        }
        const float x = (float)(folga + borda), y = (float)(folga + borda);
        {
            TextureBrush t(&menor);
            t.TranslateTransform(x, y);
            GraphicsPath p;
            redondo(p, x, y, (float)s.cx, (float)s.cy, raio);
            g.FillPath(&t, &p);
        }
        {
            // Um fio claro por dentro: separa um quadro escuro de um fundo escuro.
            GraphicsPath p;
            redondo(p, x + .5f * e, y + .5f * e, s.cx - e, s.cy - e, std::max(0.f, raio - .5f * e));
            Pen fio(Color(34, 255, 255, 255), e);
            g.DrawPath(&fio, &p);
        }
        if (k.relogio != kSemRelogio) {
            Font f(L"Segoe UI", 11 * e, FontStyleBold, UnitPixel);
            StringFormat meio;
            meio.SetAlignment(StringAlignmentCenter);
            meio.SetLineAlignment(StringAlignmentCenter);
            meio.SetFormatFlags(StringFormatFlagsNoWrap);
            g.SetTextRenderingHint(TextRenderingHintAntiAlias);  // o ClearType precisa de um fundo opaco
            RectF onde((float)folga, y + s.cy, (float)cartao.cx, (float)(relogioEm + (dizer ? 0 : borda)));
            if (k.relogio == kDentro) {
                const float w = 78 * e, h = 19 * e;
                onde = RectF(x + (s.cx - w) / 2, y + s.cy - h - std::max(7 * e, raio * .3f), w, h);
                GraphicsPath p;
                redondo(p, onde.X, onde.Y, w, h, h / 2);
                SolidBrush t(Color(165, 0, 0, 0));
                g.FillPath(&t, &p);
            }
            SolidBrush t(k.relogio == kEmbaixo && claro ? Color(255, 30, 30, 32) : Color(255, 240, 240, 242));
            g.DrawString(texto.c_str(), -1, &f, onde, &meio, &t);
        }
        if (dizer) {
            const Color forte = claro ? Color(255, 30, 30, 32) : Color(255, 240, 240, 242), fraco = claro ? Color(255, 95, 95, 100) : Color(255, 165, 165, 172);
            const float lado = std::max(7 * e, std::min(raio, 14 * e) * .6f), x0 = folga + borda + lado, l = s.cx - 2 * lado, y0 = y + s.cy + relogioEm + 3 * e, linha = 15 * e;
            Font nome(L"Segoe UI", 11 * e, FontStyleBold, UnitPixel), tempo(L"Segoe UI", 10.5f * e, FontStyleRegular, UnitPixel);
            SolidBrush a(forte), b2(fraco);
            StringFormat esq, dir;
            esq.SetFormatFlags(StringFormatFlagsNoWrap); esq.SetTrimming(StringTrimmingEllipsisCharacter); esq.SetLineAlignment(StringAlignmentCenter);
            dir.SetFormatFlags(StringFormatFlagsNoWrap); dir.SetAlignment(StringAlignmentFar); dir.SetLineAlignment(StringAlignmentCenter);
            g.SetTextRenderingHint(TextRenderingHintAntiAlias);
            const std::wstring dura = curto(info.dura), vai = info.ini + L" – " + info.fim;
            RectF cabe;
            g.MeasureString(dura.c_str(), -1, &tempo, PointF(0, 0), &cabe);
            g.DrawString(info.nome.c_str(), -1, &nome, RectF(x0, y0, std::max(1.f, l - cabe.Width - 2 * e), linha), &esq, &a);
            g.DrawString(dura.c_str(), -1, &tempo, RectF(x0, y0, l, linha), &dir, &a);
            g.DrawString(vai.c_str(), -1, &tempo, RectF(x0, y0 + linha, l, linha), &esq, &b2);
        }
    }
    GdiFlush();
    return r;
}
void fechar() {
    if (g_janela) DestroyWindow(g_janela);
    if (g_imagem) DeleteObject(g_imagem);
    g_janela = nullptr; g_imagem = nullptr;
}
void largar() { fechar(); g_etapa = kNada; if (g_ctl) { KillTimer(g_ctl, 1); KillTimer(g_ctl, 2); } }
LRESULT CALLBACK procJanela(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_ERASEBKGND) return 1;
    return DefWindowProcW(h, m, w, l);
}
// Do lado pedido; sem espaço, do outro. Nunca fora da tela em que o mouse está.
POINT lugar(POINT p, SIZE t, const RECT& r, int vao, bool abaixo = false) {
    const int x = std::clamp((int)(p.x - t.cx / 2), (int)r.left, std::max((int)r.left, (int)(r.right - t.cx)));
    const int cima = p.y - vao - t.cy, baixo = p.y + vao + 6;
    const int y = abaixo ? (baixo + t.cy <= r.bottom || cima < r.top ? baixo : cima) : cima >= r.top ? cima : baixo;
    return {x, std::clamp(y, (int)r.top, std::max((int)r.top, (int)(r.bottom - t.cy)))};
}
// Põe o cartão na tela com k (0 a 1) da entrada já feita: ele sobe um pouco enquanto aparece.
bool por(float k) {
    HDC o = CreateCompatibleDC(nullptr);
    HGDIOBJ v = SelectObject(o, g_imagem);
    POINT p{g_onde.x, g_onde.y + (int)std::lround((1 - k) * 8 * g_escala)}, zero{};
    BLENDFUNCTION b{AC_SRC_OVER, 0, (BYTE)std::lround(255 * k * g_opaco / 100), AC_SRC_ALPHA};
    const bool ok = UpdateLayeredWindow(g_janela, nullptr, &p, &g_tam, o, &zero, 0, &b, ULW_ALPHA);
    SelectObject(o, v);
    DeleteDC(o);
    return ok;
}
constexpr int kEntrada = 140;  // ms
void animar() {
    const float t = g_janela ? std::min(1.f, (GetTickCount64() - g_abriu) / (float)kEntrada) : 1;
    if (g_janela) por(1 - (1 - t) * (1 - t) * (1 - t));
    if (t >= 1) KillTimer(g_ctl, 2);
}
void mostrar(const std::wstring& arquivo, const std::wstring& tempo, const Info& info) {
    const Estilo k = estilo();
    int folga = 0;
    fechar();
    g_escala = achar::escala(g_painel);
    g_opaco = k.opacidade;
    g_imagem = montar(arquivo, (int)(g_tamanho * g_escala), g_escala, tempo.empty() ? relogio(g_quadro, g_fps) : tempo, k, g_tam, folga, k.info ? info : Info{});
    if (!g_imagem) { largar(); return; }
    MONITORINFO mi{sizeof mi};
    GetMonitorInfoW(MonitorFromPoint(g_ponto, MONITOR_DEFAULTTONEAREST), &mi);
    // O lugar é o do cartão; a sombra pode passar da beirada da tela.
    const POINT p = lugar(g_ponto, {g_tam.cx - 2 * folga, g_tam.cy - 2 * folga}, mi.rcWork, (int)(14 * g_escala), k.abaixo);
    g_onde = {p.x - folga, p.y - folga};
    // Transparente ao mouse: o clique e o movimento continuam da timeline.
    g_janela = CreateWindowExW(WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, classe(L"ThMiniatura").c_str(), L"", WS_POPUP, g_onde.x, g_onde.y, g_tam.cx, g_tam.cy, GetAncestor(g_painel, GA_ROOT), nullptr, eu(), nullptr);
    BOOL anima = TRUE;
    SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &anima, 0);  // quem desligou as animações do Windows não quer esta
    const bool suave = k.suave && anima;
    if (!g_janela || !por(suave ? 0.f : 1.f)) { largar(); return; }
    ShowWindow(g_janela, SW_SHOWNOACTIVATE);
    g_abriu = GetTickCount64();
    if (suave) SetTimer(g_ctl, 2, 10, nullptr);
    g_etapa = kMostrando;
}
// O aviso do Premiere com o nome e os tempos do clipe, que abre junto do mouse e taparia a miniatura.
// No 27 é uma dica comum do Windows, sem título nenhum; os outros dois nomes são de janelas que o próprio Premiere desenha.
bool ehAviso(HWND h, POINT p) {
    wchar_t t[64] = L"", c[24] = L"";
    RECT r;
    if (!IsWindowVisible(h) || !GetWindowRect(h, &r) || !GetClassNameW(h, c, 24)) return false;
    InternalGetWindowText(h, t, 64);
    if (_wcsicmp(c, L"tooltips_class32") && wcscmp(t, L"DroverLord - Overlay Window") && wcscmp(t, L"OS_PopupWindow")) return false;
    const float e = achar::escala(h);
    const int perto = (int)(96 * e);
    if (r.right - r.left >= 700 * e || r.bottom - r.top >= 260 * e) return false;
    InflateRect(&r, perto, perto);
    return PtInRect(&r, p);
}
HWND acharAviso(POINT p) {
    struct Busca { POINT p; HWND h; } b{p, nullptr};
    EnumThreadWindows(GetCurrentThreadId(), [](HWND h, LPARAM l) -> BOOL { auto& b = *(Busca*)l; if (!ehAviso(h, b.p)) return TRUE; b.h = h; return FALSE; }, (LPARAM)&b);
    return b.h;
}
// A sombra é outra janela, que o Windows cria depois de a dona aparecer, e fica na tela mesmo com a dona já escondida.
void esconderSombra(POINT canto) {
    EnumThreadWindows(GetCurrentThreadId(), [](HWND h, LPARAM l) -> BOOL {
        wchar_t c[16] = L"";
        RECT r;
        const POINT& p = *(POINT*)l;
        if (IsWindowVisible(h) && GetClassNameW(h, c, 16) && !wcscmp(c, L"SysShadow") && GetWindowRect(h, &r) && r.left == p.x && r.top == p.y) ShowWindow(h, SW_HIDE);
        return TRUE;
    }, (LPARAM)&canto);
}
void esconder(HWND h) {
    RECT r{};
    GetWindowRect(h, &r);
    ShowWindow(h, SW_HIDE);
    PostMessageW(g_ctl, kSombra, (WPARAM)r.left, (LPARAM)r.top);
}
// Quem pega o aviso na hora é apareceu() e o fim de cada tempo do Premiere. Isto só confere o que escapou deles.
constexpr UINT kVigia = 60;  // ms
// Não depende da miniatura: o aviso também abre com outro programa na frente, depois de uma tecla, ou num ponto em que
// não há quadro para mostrar. Quem pediu para esconder não quer ver em nenhum desses casos.
void vigiarAviso() {
    static HWND naoE = nullptr;
    static ULONGLONG quando = 0, fora = 0;
    POINT p;
    const HWND em = GetCursorPos(&p) ? WindowFromPoint(p) : nullptr;
    const auto parar = [] { g_sobre = nullptr; fora = 0; KillTimer(g_ctl, 3); };
    if (!estilo().semAviso) { parar(); return; }
    if (!g_sobre && em && achar::ehPainel(em)) { g_sobre = em; SetTimer(g_ctl, 3, kVigia, nullptr); }
    if (!g_sobre) return;
    if (!IsWindow(g_sobre)) { parar(); return; }
    // Enquanto grava um quadro o Premiere bloqueia a janela, e o Windows diz que o mouse não está nela. Parar de olhar aí
    // deixava o aviso abrir logo depois, com o mouse quieto e nada que voltasse a vigiar.
    if (em != g_sobre && !(em && ehAviso(em, p))) { const ULONGLONG t = GetTickCount64(); if (!fora) fora = t; if (t - fora > 3000) parar(); return; }
    fora = 0;
    // Com o botão apertado, o que aparece é o quanto o clipe andou: esse fica.
    for (int k : {VK_LBUTTON, VK_RBUTTON, VK_MBUTTON}) if (GetAsyncKeyState(k) < 0) return;
    if (!acharAviso(p)) return;
    // Só na timeline. Reconhecer o painel custa uma foto: o que não é ela não se olha de novo a cada passo.
    if (naoE == g_sobre && GetTickCount64() - quando < 1000) return;
    if (!achar::ehTimeline(g_sobre, false)) { naoE = g_sobre; quando = GetTickCount64(); return; }
    naoE = nullptr;
    POINT c = p;
    ScreenToClient(g_sobre, &c);
    if (!achar::g_tl.dentro(c)) return;
    while (HWND h = acharAviso(p)) { esconder(h); if (IsWindowVisible(h)) break; }
}
// "Exported frame C:\\...": o Premiere avisa num cartão, no canto de baixo à direita, toda vez que um quadro é gravado.
// Quem parou o mouse num clipe não exportou nada. O do quadro que a própria pessoa exporta continua aparecendo.
bool noCanto(const RECT& r, const RECT& janela, float e) {
    const int w = r.right - r.left, h = r.bottom - r.top;
    return w >= 200 * e && w <= 520 * e && h >= 60 * e && h <= 300 * e && std::abs(r.right - janela.right) <= 40 * e && janela.bottom - r.bottom >= -20 * e && janela.bottom - r.bottom <= 90 * e;
}
// Um quadro acabou de cair na pasta dos mods: foi um deles que pediu (este, o Alinhar ou o Raio-X).
bool quadroNosso() {
    FILETIME a;
    GetSystemTimeAsFileTime(&a);
    const auto n = [](const FILETIME& f) { return (ULONGLONG)f.dwHighDateTime << 32 | f.dwLowDateTime; };
    const std::wstring d = dados();
    for (const wchar_t* x : {L"\\*.jpg", L"\\*.tif*"}) {
        WIN32_FIND_DATAW w;
        HANDLE h = FindFirstFileW((d + x).c_str(), &w);
        if (h == INVALID_HANDLE_VALUE) continue;
        bool novo = false;
        do novo = n(a) - std::min(n(a), n(w.ftLastWriteTime)) < 30000000ull; while (!novo && FindNextFileW(h, &w));  // 3 s
        FindClose(h);
        if (novo) return true;
    }
    return false;
}
bool ehExportado(HWND h, const RECT& r) {
    wchar_t t[64] = L"";
    RECT j;
    if (!InternalGetWindowText(h, t, 64) || wcscmp(t, L"DroverLord - Overlay Window")) return false;
    const HWND dono = GetWindow(h, GW_OWNER);
    return dono && GetWindowRect(GetAncestor(dono, GA_ROOT), &j) && noCanto(r, j, achar::escala(h)) && quadroNosso();
}
// O Premiere desenha o cartão antes de o Windows contar que ele apareceu: escondê-lo só aí deixava uma piscada de uns 30 ms.
// Encoberta, a janela não chega à tela; já escondida, é descoberta de novo, porque o Premiere usa a mesma da próxima vez.
void encobrir(HWND h, BOOL sim) {
    static const auto f = (HRESULT(WINAPI*)(HWND, DWORD, LPCVOID, DWORD))GetProcAddress(LoadLibraryW(L"dwmapi.dll"), "DwmSetWindowAttribute");
    if (f) f(h, 13 /* DWMWA_CLOAK */, &sim, sizeof sim);
}
HHOOK g_antes = nullptr;
LRESULT CALLBACK vaiAparecer(int n, WPARAM w, LPARAM l) {
    const auto& m = *(const CWPSTRUCT*)l;
    if (n == HC_ACTION && m.message == WM_WINDOWPOSCHANGING && !g_fim && g_ctl && !(GetWindowLongW(m.hwnd, GWL_STYLE) & WS_CHILD)) {
        const auto& p = *(const WINDOWPOS*)m.lParam;
        RECT r;
        if ((p.flags & SWP_SHOWWINDOW) && GetWindowRect(m.hwnd, &r)) {
            EmVoo v;
            if (!(p.flags & SWP_NOSIZE)) { r.right = r.left + p.cx; r.bottom = r.top + p.cy; }
            if (!(p.flags & SWP_NOMOVE)) OffsetRect(&r, p.x - r.left, p.y - r.top);
            if (ehExportado(m.hwnd, r)) { encobrir(m.hwnd, TRUE); PostMessageW(g_ctl, kDescobrir, (WPARAM)m.hwnd, 0); }
        }
    }
    return CallNextHookEx(nullptr, n, w, l);
}
// Logo depois de uma janela do Premiere aparecer ou se ajeitar. Era um SetWinEventHook, que exige o nome da DLL e com isso ocupa a tabela
// de ganchos da sessão, curta e de todos os programas: cheia, o Windows recusa, e o cartão ficava na tela (LEIA.md, "Por onde o motor entra").
HHOOK g_depois = nullptr;
LRESULT CALLBACK apareceu(int n, WPARAM w, LPARAM l) {
    const auto& m = *(const CWPRETSTRUCT*)l;
    if (n == HC_ACTION && m.message == WM_WINDOWPOSCHANGED && !g_fim && g_ctl && m.hwnd != g_janela && !(GetWindowLongW(m.hwnd, GWL_STYLE) & WS_CHILD)) {
        const UINT f = ((const WINDOWPOS*)m.lParam)->flags;
        RECT r;
        if ((f & SWP_SHOWWINDOW) || !(f & SWP_NOMOVE) || !(f & SWP_NOSIZE)) {
            EmVoo v;
            if (IsWindowVisible(m.hwnd) && GetWindowRect(m.hwnd, &r) && ehExportado(m.hwnd, r)) esconder(m.hwnd);
            else vigiarAviso();
        }
    }
    return CallNextHookEx(nullptr, n, w, l);
}
// A faixa em que está a altura y: 0 é V1, -1 é A1, como o script conta. Falso se não dá para ter certeza.
bool faixaEm(const achar::Foto& f, const achar::Linha& l, int y, int& qual) {
    const int sync = (int)(achar::kMedidas[achar::g_medida].sync * l.e), larg = (int)(32 * l.e) + 1;
    if (f.w < sync + larg) return false;
    const achar::Foto s = [&] { achar::Foto r; r.w = larg; r.h = std::min(f.h, l.fundo); for (int j = 0; j < r.h; j++) r.px.insert(r.px.end(), f.px.begin() + (size_t)j * f.w + sync, f.px.begin() + (size_t)j * f.w + sync + larg); return r; }();
    std::vector<std::pair<int, float>> ys;
    for (int j = (int)(l.regua / l.e) + 4; j < s.h / l.e - 4; j++) {
        const float n = std::max(achar::parecido(s, l.e, j, 0), achar::parecido(s, l.e, j, 1));
        if (n < .7f) continue;
        if (!ys.empty() && j - ys.back().first < 10) { if (n > ys.back().second) ys.back() = {j, n}; } else ys.push_back({j, n});
    }
    int melhor = -1;
    for (int i = 0; i < (int)ys.size(); i++) if (melhor < 0 || std::abs(ys[i].first * l.e - y) < std::abs(ys[melhor].first * l.e - y)) melhor = i;
    // Longe de todos os ícones: faixa muito alta ou lugar vazio.
    if (melhor < 0 || std::abs(ys[melhor].first * l.e - y) > 40 * l.e) return false;
    const int n = letras::faixa(f, sync, (int)(ys[melhor].first * l.e), l.e);
    if (n) { qual = n > 0 ? n - 1 : n; return true; }
    // Cortada pela divisa ou pela beirada: vale a vizinha, se ela diz sem dúvida.
    for (int d : {-1, 1}) if (melhor + d >= 0 && melhor + d < (int)ys.size()) if (const int v = letras::faixa(f, sync, (int)(ys[melhor + d].first * l.e), l.e); v) {
        const int este = v + d;  // para baixo o nome diminui: V3, V2, V1; A1 é -1, A2 é -2
        if (este && (este > 0) == (v > 0)) { qual = este > 0 ? este - 1 : este; return true; }
    }
    return false;
}
std::wstring deUtf8(const std::string& s) {
    std::wstring r(MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), r.data(), (int)r.size());
    return r;
}
// "número arquivo", o tempo, e um clipe por linha: "faixa|começo|fim|duração|nome". O nome pode ter barras.
bool lerPronta(const std::string& s, int numero, bool sabe, int faixa, std::string& arquivo, std::wstring& tempo, Info& info) {
    std::vector<std::string> ls;
    for (size_t i = 0; i < s.size();) { size_t f = std::min(s.find('\n', i), s.size()); ls.push_back(s.substr(i, f - i)); if (ls.back().ends_with('\r')) ls.back().pop_back(); i = f + 1; }
    int n = 0, k = 0;
    if (ls.empty() || sscanf(ls[0].c_str(), "%d %n", &n, &k) != 1 || n != numero || !k) return false;
    arquivo = ls[0].substr(k);
    // Só o nome que o script escolhe: nada de sair da pasta.
    if (!arquivo.starts_with("miniatura-quadro-") || arquivo.find_first_of("/\\:") != std::string::npos) return false;
    if (ls.size() > 1) tempo = deUtf8(ls[1]);
    for (size_t i = 2; i < ls.size() && sabe; i++) {
        std::string c[5];
        size_t de = 0;
        int q = 0;
        for (; q < 4; q++) { const size_t b = ls[i].find('|', de); if (b == std::string::npos) break; c[q] = ls[i].substr(de, b - de); de = b + 1; }
        if (q == 4 && atoi(c[0].c_str()) == faixa) { info = {deUtf8(ls[i].substr(de)), deUtf8(c[1]), deUtf8(c[2]), deUtf8(c[3])}; if (info.nome.empty()) info.nome = L" "; }
    }
    return true;
}
bool livre() {
    for (int k : {VK_LBUTTON, VK_RBUTTON, VK_MBUTTON}) if (GetAsyncKeyState(k) < 0) return false;
    DWORD pid = 0;
    GetWindowThreadProcessId(GetForegroundWindow(), &pid);
    POINT p;
    return pid == GetCurrentProcessId() && GetCursorPos(&p) && std::abs(p.x - g_ponto.x) < 5 && std::abs(p.y - g_ponto.y) < 5 && WindowFromPoint(p) == g_painel;
}
void parou() {
    POINT p = g_ponto;
    ScreenToClient(g_painel, &p);
    if (!achar::ehTimeline(g_painel, true) || !achar::g_tl.dentro(p)) { largar(); return; }
    g_etapa = kDados;
    g_desde = GetTickCount64();
    pedir(L"miniatura-dados", std::to_string(++g_numero) + (g_editou ? " 1" : " 0"));
    g_editou = false;
}
void chegou(const std::string& s) {
    Mapa m;
    if (!lerMapa(s, m) || m.numero != g_numero) return;
    const achar::Linha& l = achar::g_tl;
    achar::Foto f;
    POINT p = g_ponto;
    ScreenToClient(g_painel, &p);
    if (!achar::fotografar(g_painel, {0, 0, l.tam.cx, l.tam.cy}, f)) { largar(); return; }
    const tempo::Tempo t = tempo::ajustar(f, l, {m.bordas, m.agulha, m.fim, m.fps, m.zero, {}, m.pula});
    const double q = t.ok ? std::floor(t.em(p.x)) : -1;
    const bool ha = std::any_of(m.video.begin(), m.video.end(), [&](auto& v) { return q >= v.first && q < v.second; });
    if (q < 0 || !ha) { largar(); return; }
    g_sabeFaixa = faixaEm(f, l, p.y, g_faixa);
    g_quadro = q; g_fps = m.fps;
    g_etapa = kQuadro;
    g_desde = GetTickCount64();
    pedir(L"miniatura-quadro", std::to_string(g_numero) + " " + std::to_string((long long)q));
}
void passo() {
    const ULONGLONG t = GetTickCount64();
    std::string s;
    if (!g_etapa || !IsWindow(g_painel) || !livre()) { largar(); return; }
    if (g_etapa == kParando) { if (t - g_desde >= (ULONGLONG)g_espera) parou(); return; }
    if (g_etapa == kMostrando) return;
    if (t - g_desde > 8000) { largar(); return; }
    if (g_etapa == kDados) { if (lerNovo(L"miniatura-", g_vDados, s)) chegou(s); return; }
    if (lerNovo(L"miniatura-pronta-", g_vPronta, s)) {
        std::string a;
        std::wstring tempo;
        Info info;
        if (lerPronta(s, g_numero, g_sabeFaixa, g_faixa, a, tempo, info)) mostrar(dados() + L"\\" + std::wstring(a.begin(), a.end()), tempo, info);
    }
}
LRESULT CALLBACK procCtl(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_TIMER) { if (!g_fim) { if (w == 3) vigiarAviso(); else if (w == 2) animar(); else passo(); } return 0; }
    if (m == kSombra) { esconderSombra({(LONG)w, (LONG)l}); return 0; }
    if (m == kDescobrir) { if (IsWindow((HWND)w)) encobrir((HWND)w, FALSE); return 0; }
    if (m == kAcabou) {
        largar();
        if (g_antes) UnhookWindowsHookEx(g_antes);
        if (g_depois) UnhookWindowsHookEx(g_depois);
        g_antes = g_depois = nullptr;
        for (MSG x; PeekMessageW(&x, h, kDescobrir, kDescobrir, PM_REMOVE);) encobrir((HWND)x.wParam, FALSE);
        g_ctl = nullptr;
        if (g_gdi) Gdiplus::GdiplusShutdown(g_gdi);
        g_gdi = 0;
        DestroyWindow(h);
        UnregisterClassW(classe(L"ThMiniatura").c_str(), eu());
        UnregisterClassW(classe(L"ThMiniaturaCtl").c_str(), eu());
        return 1;
    }
    return DefWindowProcW(h, m, w, l);
}
void comecar() {
    WNDCLASSW k{};
    k.hInstance = eu();
    std::wstring a = classe(L"ThMiniaturaCtl"), b = classe(L"ThMiniatura");
    k.lpfnWndProc = procCtl; k.lpszClassName = a.c_str(); RegisterClassW(&k);
    k.lpfnWndProc = procJanela; k.lpszClassName = b.c_str(); RegisterClassW(&k);
    g_ctl = CreateWindowExW(0, a.c_str(), L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, k.hInstance, nullptr);
    g_antes = SetWindowsHookExW(WH_CALLWNDPROC, vaiAparecer, nullptr, GetCurrentThreadId());
    g_depois = SetWindowsHookExW(WH_CALLWNDPROCRET, apareceu, nullptr, GetCurrentThreadId());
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
    const UINT i = m->message;
    const bool move = i == WM_MOUSEMOVE;
    if (move && !g_linha && achar::ehPainel(m->hwnd)) { DWORD zero = 0; if (g_linha.compare_exchange_strong(zero, GetCurrentThreadId())) comecar(); }
    if (g_linha != GetCurrentThreadId() || !g_ctl) return original(m);
    if (move) {
        POINT p{GET_X_LPARAM(m->lParam), GET_Y_LPARAM(m->lParam)};
        ClientToScreen(m->hwnd, &p);
        if (g_sobre != m->hwnd && achar::ehPainel(m->hwnd)) { g_sobre = m->hwnd; SetTimer(g_ctl, 3, kVigia, nullptr); }
        // O Windows repete "moveu" sem o mouse sair do lugar.
        if (!g_etapa || m->hwnd != g_painel || std::abs(p.x - g_ponto.x) >= 5 || std::abs(p.y - g_ponto.y) >= 5) {
            largar();
            if (!(m->wParam & (MK_LBUTTON | MK_RBUTTON | MK_MBUTTON)) && !estilo().nada && achar::ehPainel(m->hwnd)) {
                g_painel = m->hwnd; g_ponto = p; g_desde = GetTickCount64(); g_etapa = kParando;
                SetTimer(g_ctl, 1, 15, nullptr);
            }
        }
    } else if ((i > WM_MOUSEMOVE && i <= WM_MOUSELAST) || i == WM_KEYDOWN || i == WM_SYSKEYDOWN || i == WM_COMMAND) {
        largar();
        if (i != WM_MOUSEWHEEL && i != WM_MOUSEHWHEEL && !((i == WM_KEYDOWN || i == WM_SYSKEYDOWN) && soAnda(m->wParam))) g_editou = true;
    }
    // O aviso abre dentro de um tempo do Premiere: olhar logo depois o esconde antes de ele chegar a ser desenhado.
    if (i == WM_TIMER && g_sobre && m->hwnd != g_ctl) { const LRESULT r = original(m); if (!g_fim && g_ctl) vigiarAviso(); return r; }
    return original(m);
}
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageW_Original); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return entregar(m, DispatchMessageA_Original); }

void lerOpcoes() {
    const int e = Wh_GetIntSetting(L"espera"), t = Wh_GetIntSetting(L"tamanho");
    g_espera = e >= 100 ? e : 500;
    g_tamanho = t >= 100 ? t : 320;
    auto texto = [](PCWSTR n) { PCWSTR s = Wh_GetStringSetting(n); std::wstring r = s ? s : L""; Wh_FreeStringSetting(s); return r; };
    Estilo k;
    k.cantos = std::clamp((int)Wh_GetIntSetting(L"cantos"), 0, 40);
    k.moldura = std::clamp((int)Wh_GetIntSetting(L"moldura"), 0, 20);
    k.sombra = std::clamp((int)Wh_GetIntSetting(L"sombra"), 0, 100);
    k.opacidade = std::clamp((int)Wh_GetIntSetting(L"opacidade"), 30, 100);
    unsigned c;
    if (swscanf(texto(L"cor").c_str(), L"#%6x", &c) == 1) k.cor = RGB(c >> 16 & 255, c >> 8 & 255, c & 255);
    const std::wstring r = texto(L"relogio");
    k.relogio = r == L"embaixo" ? kEmbaixo : r == L"nao" ? kSemRelogio : kDentro;
    k.abaixo = texto(L"lado") == L"baixo";
    k.suave = Wh_GetIntSetting(L"suave") != 0;
    k.info = Wh_GetIntSetting(L"info") != 0;
    k.nada = Wh_GetIntSetting(L"nada") != 0;
    k.semAviso = k.nada || Wh_GetIntSetting(L"aviso") != 0;  // sem miniatura e com o aviso não seria "nada"
    std::lock_guard tranca(g_trancaEstilo);
    g_estilo = k;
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
