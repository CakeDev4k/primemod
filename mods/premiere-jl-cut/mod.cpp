// J-Cut e L-Cut: arrastar o corte entre dois clipes selecionados move o corte, e não um clipe só.
//
// Quem edita é o Premiere. Com a ferramenta Seleção, Ctrl em cima de um corte já é a edição que rola os dois lados: o mod só
// responde "Ctrl apertado" enquanto o mouse está num corte cujos dois lados estão selecionados. Como a pessoa selecionou só o
// vídeo, ou só o áudio, só esse lado anda, e aí está o J-Cut ou o L-Cut.
//
// Os cortes vêm do script (agente.js), em quadros; a imagem da timeline diz em que ponto da tela cada quadro está (tempo.h).
// Ao soltar qualquer beirada, o script leva os keyframes que eram do começo do clipe para o começo novo.
#include <windhawk_utils.h>
#include <windowsx.h>
#include <atomic>
#include <cstdio>
#include <string>
#include "tempo.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

std::atomic<bool> g_fim{false}, g_rolar{true}, g_chaves{true};
std::atomic<int> g_emVoo{0};
struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

// ------------------------------------------------------------------ falar com o script

std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
void pedir(const wchar_t* qual, const std::string& texto) {
    static int vez = 0;
    std::wstring d = dados();
    if (d.empty()) return;
    CreateDirectoryW(d.c_str(), nullptr);
    d += L"\\pedidos";
    CreateDirectoryW(d.c_str(), nullptr);
    d += std::wstring(L"\\") + qual + L"-" + std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
    HANDLE f = CreateFileW(d.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    DWORD n;
    WriteFile(f, texto.data(), (DWORD)texto.size(), &n, nullptr);
    CloseHandle(f);
}
struct Corte { int faixa; double quadro; };
struct Resposta { int numero = 0; tempo::Cena cena; std::vector<Corte> cortes; };
bool lerResposta(const std::string& t, Resposta& r) {
    int pula = 0, n = 0;
    double zero = 0;
    if (sscanf(t.c_str(), "%d %d %lf %d%n", &r.numero, &r.cena.fps, &zero, &pula, &n) != 4 || r.cena.fps < 1) return false;
    r.cena.zero = zero; r.cena.pula = pula != 0;
    const char* p = t.c_str() + n;
    for (int f, k; ; p += k) { double q; if (sscanf(p, "%d %lf%n", &f, &q, &k) != 2) break; r.cortes.push_back({f, q}); }
    return true;
}
bool lerArquivo(std::string& r, FILETIME& visto) {
    const std::wstring c = dados() + L"\\jl-cut-" + std::to_wstring(GetCurrentProcessId()) + L".txt";
    WIN32_FILE_ATTRIBUTE_DATA a;
    if (!GetFileAttributesExW(c.c_str(), GetFileExInfoStandard, &a) || !CompareFileTime(&a.ftLastWriteTime, &visto)) return false;
    HANDLE f = CreateFileW(c.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    DWORD n = 0;
    r.assign(std::min<DWORD>(GetFileSize(f, nullptr), 1 << 16), 0);
    ReadFile(f, r.data(), (DWORD)r.size(), &n, nullptr);
    CloseHandle(f);
    r.resize(n);
    visto = a.ftLastWriteTime;
    return true;
}

// ------------------------------------------------------------------ onde está cada corte na tela

// Cada faixa da tela: o meio do botão de sync dela, em pontos, e o nome (0 é V1, -1 é A1), como o script conta.
struct Faixa { int y; int qual; };
std::vector<Faixa> lerFaixas(const achar::Foto& f, const achar::Linha& l) {
    const int sync = (int)(achar::kMedidas[achar::g_medida].sync * l.e), larg = (int)(32 * l.e) + 1;
    std::vector<Faixa> r;
    if (f.w < sync + larg) return r;
    achar::Foto s;
    s.w = larg; s.h = std::min(f.h, l.fundo);
    for (int j = 0; j < s.h; j++) s.px.insert(s.px.end(), f.px.begin() + (size_t)j * f.w + sync, f.px.begin() + (size_t)j * f.w + sync + larg);
    std::vector<std::pair<int, float>> ys;
    for (int j = (int)(l.regua / l.e) + 4; j < s.h / l.e - 4; j++) {
        const float n = std::max(achar::parecido(s, l.e, j, 0), achar::parecido(s, l.e, j, 1));
        if (n < .7f) continue;
        if (!ys.empty() && j - ys.back().first < 10) { if (n > ys.back().second) ys.back() = {j, n}; } else ys.push_back({j, n});
    }
    std::vector<int> nome;
    for (auto& y : ys) nome.push_back(letras::faixa(f, sync, (int)(y.first * l.e), l.e));  // V1 é 1, A1 é -1, 0 é "não li"
    for (size_t i = 0; i < ys.size(); i++) {
        int n = nome[i];
        // Cortada pela divisa: vale a vizinha. Para baixo o nome diminui: V3, V2, V1; e A1, A2.
        for (int d : {-1, 1}) if (const int o = (int)i + d; !n && o >= 0 && o < (int)ys.size() && nome[o]) { const int este = nome[o] + d; if (este && (este > 0) == (nome[o] > 0)) n = este; }
        if (n) r.push_back({(int)(ys[i].first * l.e), n > 0 ? n - 1 : n});
    }
    return r;
}
// A faixa embaixo de y. Sem certeza, falso: rolar o corte da faixa errada seria pior do que não rolar.
bool faixaEm(const std::vector<Faixa>& fs, int y, float e, int& qual) {
    int perto = 1 << 20;
    for (const Faixa& f : fs) if (std::abs(f.y - y) < perto) { perto = std::abs(f.y - y); qual = f.qual; }
    return perto <= 40 * e;
}
struct Alvo { int faixa; int x; };
constexpr int kPontaria = 6;  // a 100%, para cada lado do corte
bool noAlvo(const std::vector<Alvo>& as, const std::vector<Faixa>& fs, POINT p, float e, Alvo* qual = nullptr) {
    int f;
    if (as.empty() || !faixaEm(fs, p.y, e, f)) return false;
    for (const Alvo& a : as) if (a.faixa == f && std::abs(a.x - p.x) <= kPontaria * e) { if (qual) *qual = a; return true; }
    return false;
}

// Tudo daqui para baixo vive na thread da tela.
HWND g_painel = nullptr;
Resposta g_r;
bool g_temResposta = false, g_sujo = true;     // sujo: algo pode ter mudado desde a última resposta
int g_numero = 0;
ULONGLONG g_pediu = 0, g_mexeu = 0, g_mediu = 0;
FILETIME g_visto{};
std::vector<Alvo> g_alvos;
std::vector<Faixa> g_faixas;
tempo::Tempo g_t;
bool g_selecao = false;                        // a ferramenta é a Seleção: a seta comum apareceu sobre as faixas
bool g_dentro = false, g_arrasto = false, g_aperto = false;
bool g_antigo = false;                         // o Premiere é anterior ao 26

void medirTela() {
    g_alvos.clear(); g_faixas.clear(); g_t = {};
    g_mediu = GetTickCount64();
    const achar::Linha& l = achar::g_tl;
    achar::Foto f;
    if (!g_temResposta || l.h != g_painel || !achar::fotografar(g_painel, {0, 0, l.tam.cx, l.tam.cy}, f)) return;
    g_t = tempo::pelosNumeros(f, l.regua, l, g_r.cena);
    if (!g_t.ok || g_r.cortes.empty()) return;
    g_faixas = lerFaixas(f, l);
    for (const Corte& c : g_r.cortes) if (const double x = g_t.onde(c.quadro); x > l.esq + 2 && x < l.dir - 2) g_alvos.push_back({c.faixa, (int)std::lround(x)});
}
void (*medir)() = medirTela;  // o teste põe a dele
bool receber() {  // diz se mediu
    if (g_temResposta && g_r.numero == g_numero) return false;  // já veio: não se olha o disco a cada movimento do mouse
    std::string s;
    Resposta r;
    if (!lerArquivo(s, g_visto) || !lerResposta(s, r) || r.numero != g_numero) return false;
    g_r = std::move(r);
    g_temResposta = true;
    medir();
    return true;
}
void sujar() { g_sujo = true; g_mexeu = GetTickCount64(); }

// ------------------------------------------------------------------ o que o Premiere vê

thread_local bool t_ctrl = false;
bool g_soltar = false;                         // este corte também precisa do Alt: ver comCtrl
decltype(&GetKeyState) GetKeyState_Original;
decltype(&GetAsyncKeyState) GetAsyncKeyState_Original;
bool finge(int vk) { return t_ctrl && (vk == VK_CONTROL || vk == VK_LCONTROL || (g_soltar && (vk == VK_MENU || vk == VK_LMENU))); }
SHORT WINAPI GetKeyState_Hook(int vk) { return finge(vk) ? (SHORT)0xFF80 : GetKeyState_Original(vk); }
SHORT WINAPI GetAsyncKeyState_Hook(int vk) { return finge(vk) ? (SHORT)0x8000 : GetAsyncKeyState_Original(vk); }
bool semTeclas() { for (int k : {VK_MENU, VK_SHIFT, VK_CONTROL}) if (GetKeyState_Original(k) < 0) return false; return true; }
bool ehSeta() { return GetCursor() == LoadCursorW(nullptr, (LPCWSTR)IDC_ARROW); }

// O Premiere 2020 e o 24.0 levam junto o clipe vinculado mesmo quando só um dos dois está selecionado, e o corte não vira J nem L. Quem
// solta o vínculo na mão segura também o Alt. Com o par selecionado, os dois andam juntos: é o que a pessoa pediu.
bool vinculo(const Alvo& a) {
    if (!g_antigo) return false;
    for (const Alvo& o : g_alvos) if (o.faixa != a.faixa && o.x == a.x) return false;
    return true;
}
using Entrega = LRESULT(WINAPI*)(const MSG*);
LRESULT comCtrl(const MSG& de, Entrega f) {
    MSG m = de;
    m.wParam |= MK_CONTROL;
    const bool antes = t_ctrl;
    t_ctrl = true;
    const LRESULT r = f(&m);
    t_ctrl = antes;
    return r;
}

// ------------------------------------------------------------------ o mouse

LRESULT mouse(const MSG& m, Entrega f) {
    const POINT p{GET_X_LPARAM(m.lParam), GET_Y_LPARAM(m.lParam)};
    if (m.message == WM_MOUSEMOVE && (g_arrasto || g_aperto)) {
        if (!(m.wParam & MK_LBUTTON)) { g_arrasto = g_aperto = false; sujar(); }  // solto onde o Premiere não viu
        else return g_arrasto ? comCtrl(m, f) : f(&m);
    }
    if (m.message == WM_LBUTTONUP && (g_arrasto || g_aperto)) {
        const LRESULT r = g_arrasto ? comCtrl(m, f) : f(&m);
        const bool leva = g_aperto;
        g_arrasto = g_aperto = false;
        sujar();
        if (leva && g_chaves) pedir(L"jl-depois", "");
        return r;
    }
    if (!achar::ehPainel(m.hwnd)) { if (m.message != WM_MOUSEMOVE) { g_selecao = false; sujar(); } return f(&m); }
    if (m.message == WM_MOUSEMOVE) {
        if (m.wParam & (MK_LBUTTON | MK_RBUTTON | MK_MBUTTON)) return f(&m);
        const ULONGLONG t = GetTickCount64();
        if (g_painel != m.hwnd || achar::g_tl.h != m.hwnd) {
            // Reconhecer a timeline custa uma foto: os outros painéis não se olham de novo a cada passo.
            static HWND naoE = nullptr;
            static ULONGLONG quando = 0;
            if (naoE == m.hwnd && t - quando < 1000) return f(&m);
            if (!achar::ehTimeline(m.hwnd, false)) { naoE = m.hwnd; quando = t; return f(&m); }
            naoE = nullptr; g_painel = m.hwnd; g_sujo = true; g_alvos.clear();
        }
        const achar::Linha& l = achar::g_tl;
        if (!l.dentro(p)) { g_dentro = false; return f(&m); }
        // Espera um instante depois da última mexida: a seleção muda quando o clique termina.
        if (g_sujo && t - g_mexeu > 60 && t - g_pediu > 120) { g_sujo = false; g_pediu = t; g_alvos.clear(); pedir(L"jl-ver", std::to_string(++g_numero)); }
        receber();
        Alvo alvo{};
        bool em = g_rolar && g_selecao && semTeclas() && noAlvo(g_alvos, g_faixas, p, l.e, &alvo);
        // Tocando, a timeline anda sozinha: ao chegar num corte a conta é refeita.
        if (em && !g_dentro && t - g_mediu > 200 && achar::ehTimeline(m.hwnd, true)) { medir(); em = noAlvo(g_alvos, g_faixas, p, l.e, &alvo); }
        g_dentro = em;
        if (em) { g_soltar = vinculo(alvo); return comCtrl(m, f); }
        const LRESULT r = f(&m);
        if (ehSeta()) g_selecao = true;
        return r;
    }
    if (m.message == WM_LBUTTONDOWN && achar::ehTimeline(m.hwnd, true) && achar::g_tl.dentro(p)) {
        const achar::Linha& l = achar::g_tl;
        g_painel = m.hwnd;
        const bool mediu = receber(), beira = !ehSeta(), pode = g_rolar && g_selecao && semTeclas();
        // Medir é uma foto da timeline inteira, com o Premiere esperando: uma por clique, e só se algo depende dela.
        if (!mediu && (beira || (pode && !g_r.cortes.empty()))) medir();
        Alvo alvo{};
        g_arrasto = pode && noAlvo(g_alvos, g_faixas, p, l.e, &alvo);
        g_soltar = g_arrasto && vinculo(alvo);
        // Numa beirada o cursor não é a seta: pode começar um corte, e o script guarda como tudo está.
        g_aperto = g_arrasto || beira;
        if (g_aperto && g_chaves && g_t.ok) { char b[64]; snprintf(b, 64, "%.0f %.0f", std::round(g_t.em(p.x)), std::round(30 * l.e * g_t.porPx)); pedir(L"jl-antes", b); }
        sujar();
        return g_arrasto ? comCtrl(m, f) : f(&m);
    }
    sujar();
    return f(&m);
}

LRESULT despachar(const MSG* m, Entrega f) {
    if (!m || g_fim) return f(m);
    if (m->message >= WM_MOUSEFIRST && m->message <= WM_MOUSELAST) {
        static std::atomic<DWORD> dona{0};
        DWORD eu = GetCurrentThreadId(), zero = 0;
        if (!dona && achar::ehPainel(m->hwnd)) dona.compare_exchange_strong(zero, eu);
        if (dona != eu) return f(m);
        if (m->message == WM_MOUSEWHEEL || m->message == WM_MOUSEHWHEEL) { sujar(); return f(m); }
        return mouse(*m, f);
    }
    if (m->message == WM_KEYDOWN || m->message == WM_SYSKEYDOWN || m->message == WM_COMMAND) {
        if (m->message == WM_KEYDOWN && m->wParam != VK_CONTROL && m->wParam != VK_SHIFT) g_selecao = false;  // pode ter trocado de ferramenta
        // Esc desiste do arrasto. Uma edição no meio dele mudaria os clipes por baixo da comparação do script, que levaria keyframes a
        // lugares errados: não há "depois". O Ctrl fica até soltar, senão o corte viraria outro no meio do caminho.
        if (m->message == WM_KEYDOWN && m->wParam == VK_ESCAPE) g_arrasto = g_aperto = false;
        else if (m->message == WM_KEYDOWN && (m->wParam == VK_DELETE || m->wParam == VK_BACK || (GetKeyState_Original(VK_CONTROL) < 0 && wcschr(L"ZXVKY", (wchar_t)m->wParam)))) g_aperto = false;
        sujar();
        // Um atalho no meio do arrasto é da pessoa, e não leva o nosso Ctrl.
        const bool antes = t_ctrl;
        t_ctrl = false;
        const LRESULT r = f(m);
        t_ctrl = antes;
        return r;
    }
    return f(m);
}
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return despachar(m, DispatchMessageW_Original); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return despachar(m, DispatchMessageA_Original); }

// O executável do Premiere diz a versão na primeira linha dos dados dele.
bool ehAntigo() {
    wchar_t exe[1024];
    const DWORD n = GetModuleFileNameW(nullptr, exe, 1024), tam = n && n < 1024 ? GetFileVersionInfoSizeW(exe, nullptr) : 0;
    std::vector<BYTE> d(tam);
    VS_FIXEDFILEINFO* v = nullptr;
    UINT t = 0;
    return tam && GetFileVersionInfoW(exe, 0, tam, d.data()) && VerQueryValueW(d.data(), L"\\", (void**)&v, &t) && v && HIWORD(v->dwFileVersionMS) < 26;
}

void ler() {
    g_rolar = Wh_GetIntSetting(L"rolar") != 0;
    g_chaves = Wh_GetIntSetting(L"inicio") != 0 || Wh_GetIntSetting(L"fim") != 0;
}

}  // namespace

BOOL Wh_ModInit() {
    g_antigo = ehAntigo();
    ler();
#define LIGAR(f) WindhawkUtils::SetFunctionHook(f, f##_Hook, &f##_Original)
    return LIGAR(GetKeyState) && LIGAR(GetAsyncKeyState) && LIGAR(DispatchMessageW) && LIGAR(DispatchMessageA);
}
void Wh_ModSettingsChanged() { ler(); }
void Wh_ModBeforeUninit() { g_fim = true; }
void Wh_ModUninit() {
    for (int i = 0; i < 100 && g_emVoo; i++) Sleep(10);
    if (g_emVoo) {
        HMODULE eu;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&DispatchMessageW_Hook, &eu);
        return;
    }
    Sleep(50);
}
