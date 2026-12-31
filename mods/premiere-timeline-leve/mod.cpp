// ==WindhawkMod==
// @id              premiere-timeline-leve
// @name            Premiere: timeline leve
// @description     Pula os pedidos de redesenho repetidos da timeline e junta os giros da roda que estão em fila.
// @version         0.3.1
// @author          Threshold Editor
// @include         Adobe Premiere Pro.exe
// @architecture    x86-64
// @compilerOptions -lgdi32 -lversion -ladvapi32
// ==/WindhawkMod==

// ==WindhawkModReadme==
/*
# Timeline leve (experimental)

Ao rolar ou dar zoom, o Premiere pede milhares de vezes por passo que o Windows
redesenhe a timeline, e quase sempre pede uma área que já está na fila. Este mod
pula o pedido cuja área já está inteira na fila. Todo o resto passa igual.

Quando a roda gira mais rápido do que o Premiere desenha, os giros fazem fila e a
timeline continua andando depois que a mão para. Os giros iguais que já estão na
fila viram um só, com a mesma distância total.

Se algum pedaço da timeline ficar desatualizado, desligue o mod e avise.
*/
// ==/WindhawkModReadme==

// ==WindhawkModSettings==
/*
- modo: pular
  $name: Modo
  $options:
  - pular: Ligado
  - desligado: Desligado
  - conferir: Conferir (não pula; compara com o Windows)
- juntar: true
  $name: Juntar giros da roda
  $description: Vários giros em fila viram um passo só
*/
// ==/WindhawkModSettings==

#include <windhawk_api.h>
#include <windhawk_utils.h>

#include <atomic>
#include <cstdint>
#include <cstdlib>

#define GET_X(l) ((int)(short)LOWORD(l))
#define GET_Y(l) ((int)(short)HIWORD(l))

enum Modo : LONG { kDesligado = 0, kPular = 1, kConferir = 2 };

// Dividido com a bateria de testes, que troca o modo entre uma rodada e outra.
struct Painel {
    volatile LONG modo;
    volatile LONG versao;
    volatile LONG64 recebidos, pulados, conferidos, errados;
    // giros que chegaram ao Premiere, e os que foram somados a outro
    volatile LONG juntar, sobra;
    volatile LONG64 giros, juntados;
};
static Painel g_local{};
static Painel* g_painel = &g_local;
static HANDLE g_mapa = nullptr;

static std::atomic<int> g_emVoo{0};
// Muda sempre que algo pode ter tirado área da fila, venha do fio que vier.
static std::atomic<uint32_t> g_epoca{1};

struct EmVoo {
    EmVoo() { g_emVoo++; }
    ~EmVoo() { g_emVoo--; }
};

/*
    O que se sabe que já está na fila de uma janela.

    A memória é curta de propósito: vale dentro de uma única mensagem e cai em
    qualquer BeginPaint, Validate, Scroll ou RedrawWindow. A enxurrada acontece
    toda dentro de uma mensagem, então guardar por mais tempo renderia quase
    nada e abriria a porta para um pedaço da timeline ficar velho.
*/
constexpr int kMaxAreas = 48;
// Janela que pede pouco não é tocada: só a enxurrada interessa.
constexpr uint32_t kEnxurrada = 32;

struct Fila {
    HWND janela;
    uint32_t epoca;
    uint32_t mensagem;
    uint32_t pedidos;
    SIZE tamanho;
    int n;
    RECT area[kMaxAreas];
};
static thread_local Fila t_fila{};
static thread_local uint32_t t_mensagem = 0;
static thread_local int t_nivel = 0;
// Quem mais pediu redesenho na mensagem de agora, e a janela que já provou ser pesada na roda.
static thread_local uint32_t t_pico = 0;
static thread_local HWND t_picoJanela = nullptr, t_pesada = nullptr;

static bool Contem(const RECT& a, const RECT& b) {
    return a.left <= b.left && a.top <= b.top && a.right >= b.right && a.bottom >= b.bottom;
}

static bool JaNaFila(Fila& f, const RECT& r) {
    for (int i = 0; i < f.n; i++) {
        if (Contem(f.area[i], r)) {
            // A mesma área costuma ser pedida em seguida: deixa na frente.
            if (i) {
                const RECT x = f.area[i];
                f.area[i] = f.area[i / 2];
                f.area[i / 2] = x;
            }
            return true;
        }
    }
    return false;
}

static void Guardar(Fila& f, const RECT& r) {
    int k = 0;
    for (int i = 0; i < f.n; i++) {
        if (!Contem(r, f.area[i])) {
            f.area[k++] = f.area[i];
        }
    }
    f.n = k;
    if (f.n < kMaxAreas) {
        f.area[f.n++] = r;
    }
}

static decltype(&InvalidateRect) InvalidateRect_Original;

// Pergunta ao Windows se a área está mesmo na fila.
static void Conferir(HWND h, const RECT& r) {
    HRGN fila = CreateRectRgn(0, 0, 0, 0), falta = CreateRectRgnIndirect(&r);
    if (fila && falta) {
        GetUpdateRgn(h, fila, FALSE);
        InterlockedIncrement64(&g_painel->conferidos);
        if (CombineRgn(falta, falta, fila, RGN_DIFF) != NULLREGION) {
            InterlockedIncrement64(&g_painel->errados);
        }
    }
    if (fila) DeleteObject(fila);
    if (falta) DeleteObject(falta);
}

static BOOL WINAPI InvalidateRect_Hook(HWND h, const RECT* r, BOOL apagar) {
    EmVoo v;
    const LONG modo = g_painel->modo;
    // Apagar o fundo e janela inteira são raros aqui e têm regra própria.
    if (modo == kDesligado || !h || !r || apagar || t_nivel == 0) {
        return InvalidateRect_Original(h, r, apagar);
    }
    Fila& f = t_fila;
    const uint32_t epoca = g_epoca.load(std::memory_order_acquire);
    RECT cliente;
    if (!GetClientRect(h, &cliente)) {
        return InvalidateRect_Original(h, r, apagar);
    }
    if (f.janela != h || f.epoca != epoca || f.mensagem != t_mensagem ||
        f.tamanho.cx != cliente.right || f.tamanho.cy != cliente.bottom) {
        const bool mesma = f.janela == h && f.mensagem == t_mensagem;
        f.janela = h;
        f.epoca = epoca;
        f.mensagem = t_mensagem;
        f.tamanho = {cliente.right, cliente.bottom};
        f.n = 0;
        if (!mesma) f.pedidos = 0;
    }
    RECT util;
    // Fora da janela o Windows descarta; guardar isso faria crer que está na fila.
    // Anota desde o primeiro pedido, mas só pula depois da enxurrada: as áreas
    // grandes, que cobrem quase todas as outras, vêm logo no começo.
    const bool enxurrada = ++f.pedidos > kEnxurrada;
    if (f.pedidos > t_pico) {
        t_pico = f.pedidos;
        t_picoJanela = h;
    }
    if (!IntersectRect(&util, r, &cliente)) {
        return InvalidateRect_Original(h, r, apagar);
    }
    if (enxurrada) {
        InterlockedIncrement64(&g_painel->recebidos);
    }
    if (enxurrada && JaNaFila(f, util)) {
        InterlockedIncrement64(&g_painel->pulados);
        if (modo == kPular) {
            return TRUE;
        }
        // Uma em 16: conferir todas deixaria o Premiere parado.
        if ((f.pedidos & 15) == 0) {
            Conferir(h, util);
        }
        return InvalidateRect_Original(h, r, apagar);
    }
    const BOOL ok = InvalidateRect_Original(h, r, apagar);
    // Janela escondida ou de outro fio: a fila dela muda sem passar por aqui.
    if (ok && IsWindowVisible(h) &&
        GetWindowThreadProcessId(h, nullptr) == GetCurrentThreadId() &&
        epoca == g_epoca.load(std::memory_order_acquire)) {
        Guardar(f, util);
    }
    return ok;
}

// Esquece antes e depois: a chamada pode redesenhar por dentro.
struct Esquecer {
    Esquecer() { g_epoca++; }
    ~Esquecer() { g_epoca++; }
};

#define GANCHO(ret, nome, params, args)              \
    static decltype(&nome) nome##_Original;          \
    static ret WINAPI nome##_Hook params {           \
        EmVoo v;                                     \
        Esquecer e;                                  \
        return nome##_Original args;                 \
    }
GANCHO(HDC, BeginPaint, (HWND h, PAINTSTRUCT* p), (h, p))
GANCHO(BOOL, ValidateRect, (HWND h, const RECT* r), (h, r))
GANCHO(BOOL, ValidateRgn, (HWND h, HRGN g), (h, g))
GANCHO(BOOL, RedrawWindow, (HWND h, const RECT* r, HRGN g, UINT f), (h, r, g, f))
GANCHO(BOOL, UpdateWindow, (HWND h), (h))
GANCHO(BOOL, ScrollWindow, (HWND h, int x, int y, const RECT* a, const RECT* b), (h, x, y, a, b))
GANCHO(int, ScrollWindowEx,
       (HWND h, int x, int y, const RECT* a, const RECT* b, HRGN g, RECT* u, UINT f),
       (h, x, y, a, b, g, u, f))
GANCHO(BOOL, ShowWindow, (HWND h, int c), (h, c))
GANCHO(BOOL, SetWindowPos, (HWND h, HWND d, int x, int y, int w, int a, UINT f),
       (h, d, x, y, w, a, f))

struct Mensagem {
    Mensagem() {
        t_mensagem++;
        t_nivel++;
    }
    ~Mensagem() {
        t_nivel--;
        t_mensagem++;
    }
};

/*
    Giros em fila viram um.

    O Premiere anda ou dá zoom na proporção do giro, então 3 giros de 120 e um de
    360 terminam no mesmo lugar; só que cada mensagem custa um redesenho inteiro.
    Só vale na janela que já provou ser pesada, e só para giro de roda comum: num
    giro menor que 120 o Premiere anda um passo inteiro, e somar mudaria a conta.
*/
constexpr uint32_t kPesada = 200;
constexpr int kMaxGiro = 6 * WHEEL_DELTA;  // além disso o zoom pularia demais de uma vez

static bool GiroServe(const MSG& m) {
    const int d = GET_WHEEL_DELTA_WPARAM(m.wParam);
    return m.message == WM_MOUSEWHEEL && d && d % WHEEL_DELTA == 0 &&
           !(LOWORD(m.wParam) & (MK_LBUTTON | MK_RBUTTON | MK_MBUTTON | MK_XBUTTON1 | MK_XBUTTON2));
}
static bool SobreAPesada(const MSG& m) {
    const POINT p{GET_X(m.lParam), GET_Y(m.lParam)};
    RECT r;
    return t_pesada && GetWindowRect(t_pesada, &r) && PtInRect(&r, p) &&
           (m.hwnd == t_pesada || WindowFromPoint(p) == t_pesada);
}
static bool MesmoGiro(const MSG& a, const MSG& b) {
    const int x = GET_WHEEL_DELTA_WPARAM(a.wParam), y = GET_WHEEL_DELTA_WPARAM(b.wParam);
    return GiroServe(b) && a.hwnd == b.hwnd && LOWORD(a.wParam) == LOWORD(b.wParam) && (x > 0) == (y > 0) &&
           abs(x + y) <= kMaxGiro && abs(GET_X(a.lParam) - GET_X(b.lParam)) <= 4 &&
           abs(GET_Y(a.lParam) - GET_Y(b.lParam)) <= 4;
}
// Soma em m os giros iguais que já esperam. Devolve true se tirou da fila um que não serve.
static bool Juntar(MSG& m, MSG& sobra) {
    for (;;) {
        // Tecla ou botão esperando: o que vem depois dele pode ter outro sentido (Alt = zoom).
        if (HIWORD(GetQueueStatus(QS_KEY | QS_MOUSEBUTTON)) & (QS_KEY | QS_MOUSEBUTTON)) return false;
        MSG p;
        if (!PeekMessageW(&p, m.hwnd, WM_MOUSEWHEEL, WM_MOUSEWHEEL, PM_NOREMOVE | PM_NOYIELD) || !MesmoGiro(m, p)) return false;
        if (!PeekMessageW(&p, m.hwnd, WM_MOUSEWHEEL, WM_MOUSEWHEEL, PM_REMOVE | PM_NOYIELD)) return false;
        if (!MesmoGiro(m, p)) {
            sobra = p;
            return true;
        }
        m.wParam = MAKEWPARAM(LOWORD(m.wParam), GET_WHEEL_DELTA_WPARAM(m.wParam) + GET_WHEEL_DELTA_WPARAM(p.wParam));
        m.time = p.time;
        InterlockedIncrement64(&g_painel->juntados);
    }
}

template <class F>
static LRESULT Entregar(const MSG* m, F original) {
    if (!m || m->message != WM_MOUSEWHEEL || t_nivel) {
        Mensagem g;
        return original(m);
    }
    MSG giro = *m, sobra;
    const bool tem = g_painel->modo == kPular && g_painel->juntar && GiroServe(giro) && SobreAPesada(giro) && Juntar(giro, sobra);
    InterlockedIncrement64(&g_painel->giros);
    t_pico = 0;
    LRESULT r;
    {
        Mensagem g;
        r = original(&giro);
    }
    if (t_pico >= kPesada) t_pesada = t_picoJanela;
    if (tem) {
        Mensagem g;
        original(&sobra);
    }
    return r;
}

static decltype(&DispatchMessageW) DispatchMessageW_Original;
static LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) {
    EmVoo v;
    return Entregar(m, DispatchMessageW_Original);
}
static decltype(&DispatchMessageA) DispatchMessageA_Original;
static LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) {
    EmVoo v;
    return Entregar(m, DispatchMessageA_Original);
}

static void LerModo() {
    PCWSTR s = Wh_GetStringSetting(L"modo");
    g_painel->modo = !wcscmp(s, L"desligado") ? kDesligado : !wcscmp(s, L"conferir") ? kConferir : kPular;
    Wh_FreeStringSetting(s);
    g_painel->juntar = Wh_GetIntSetting(L"juntar") != 0;
}

/*
    Trava de versão e modo seguro. Moram no mod, e não no painel: quando o painel
    abre, os mods já carregaram.

    O estado fica em HKCU, onde o painel lê. "carregando" que sobrou da vez
    anterior quer dizer que o Premiere fechou logo depois de o mod entrar: o mod
    fica fora até alguém religar no painel.
*/
static const wchar_t* g_chave = L"Software\\ThresholdMods\\premiere-timeline-leve";
static DWORD g_prazo = 20000;
static const wchar_t* g_nomeUnico = L"Local\\ThresholdMods-premiere-timeline-leve";
static HANDLE g_fim = nullptr, g_vigia = nullptr, g_unico = nullptr;

static void Anotar(const wchar_t* nome, const wchar_t* valor) {
    RegSetKeyValueW(HKEY_CURRENT_USER, g_chave, nome, REG_SZ, valor, (DWORD)((wcslen(valor) + 1) * sizeof(wchar_t)));
}

// Só usa funções do Windows, iguais em toda versão. O que ele supõe do Premiere foi conferido nas DLLs
// do 14.9 (2020) e do 24.0, e é a mesma coisa: a dvaui pede o redesenho com InvalidateRect sem apagar o
// fundo, só o BeginPaint atende a fila, e a roda anda em passos inteiros de 120 (30 px por passo de lado,
// 15 na vertical, 10% de zoom). Antes do 14.9 ninguém conferiu.
static bool VersaoAceita(DWORD maior) { return maior >= 14; }

static bool VersaoDoPrograma(DWORD (&v)[3]) {
    wchar_t exe[1024];
    const DWORD n = GetModuleFileNameW(nullptr, exe, 1024);
    static BYTE dados[16384];
    VS_FIXEDFILEINFO* f = nullptr;
    UINT t = 0;
    const DWORD tam = n && n < 1024 ? GetFileVersionInfoSizeW(exe, nullptr) : 0;
    if (!tam || tam > sizeof(dados) || !GetFileVersionInfoW(exe, 0, tam, dados) ||
        !VerQueryValueW(dados, L"\\", (void**)&f, &t) || !f) {
        return false;
    }
    v[0] = HIWORD(f->dwFileVersionMS);
    v[1] = LOWORD(f->dwFileVersionMS);
    v[2] = HIWORD(f->dwFileVersionLS);
    return true;
}

static DWORD WINAPI Vigia(void*) {
    if (WaitForSingleObject(g_fim, g_prazo) == WAIT_TIMEOUT) {
        Anotar(L"Estado", L"ligado");
    }
    return 0;
}

static bool PodeLigar(bool versaoOk) {
    if (!versaoOk) {
        Anotar(L"Estado", L"versao");
        return false;
    }
    // Abrir um projeto pelo Explorer inicia um segundo Premiere, que o entrega
    // ao primeiro e fecha logo: não é queda, e só o primeiro cuida do estado.
    g_unico = CreateMutexW(nullptr, FALSE, g_nomeUnico);
    if (!g_unico || GetLastError() == ERROR_ALREADY_EXISTS) {
        if (g_unico) CloseHandle(g_unico);
        g_unico = nullptr;
        return true;
    }
    wchar_t antes[32] = L"";
    DWORD t = sizeof(antes);
    RegGetValueW(HKEY_CURRENT_USER, g_chave, L"Estado", RRF_RT_REG_SZ, nullptr, antes, &t);
    if (!wcscmp(antes, L"carregando") || !wcscmp(antes, L"seguro")) {
        Anotar(L"Estado", L"seguro");
        CloseHandle(g_unico);
        g_unico = nullptr;
        return false;
    }
    Anotar(L"Estado", L"carregando");
    g_fim = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    g_vigia = g_fim ? CreateThread(nullptr, 0, Vigia, nullptr, 0, nullptr) : nullptr;
    // Sem o vigia, "carregando" ficaria para sempre e a próxima vez cairia no modo seguro.
    if (!g_vigia) Anotar(L"Estado", L"ligado");
    return true;
}

static void Encerrar() {
    if (g_fim) SetEvent(g_fim);
    if (g_vigia) {
        WaitForSingleObject(g_vigia, INFINITE);
        CloseHandle(g_vigia);
    }
    if (g_fim) CloseHandle(g_fim);
    g_fim = g_vigia = nullptr;
    if (g_unico) {
        Anotar(L"Estado", L"desligado");
        CloseHandle(g_unico);
        g_unico = nullptr;
    }
}

BOOL Wh_ModInit() {
    DWORD v[3] = {};
    const bool leu = VersaoDoPrograma(v);
    wchar_t texto[48];
    swprintf(texto, 48, L"%lu.%lu.%lu", v[0], v[1], v[2]);
    Anotar(L"Premiere", texto);
    if (!PodeLigar(leu && VersaoAceita(v[0]))) {
        return FALSE;
    }
    g_mapa = CreateFileMappingW(INVALID_HANDLE_VALUE, nullptr, PAGE_READWRITE, 0, sizeof(Painel),
                                L"Local\\ThresholdTimelineLeve");
    if (void* p = g_mapa ? MapViewOfFile(g_mapa, FILE_MAP_ALL_ACCESS, 0, 0, sizeof(Painel)) : nullptr) {
        g_painel = (Painel*)p;
    }
    g_painel->versao = 1;
    LerModo();
#define LIGAR(f) ok &= WindhawkUtils::SetFunctionHook(f, f##_Hook, &f##_Original)
    // Todos ou nenhum: sem saber que a fila foi atendida, pular seria chute.
    bool ok = true;
    LIGAR(BeginPaint);
    LIGAR(ValidateRect);
    LIGAR(ValidateRgn);
    LIGAR(RedrawWindow);
    LIGAR(UpdateWindow);
    LIGAR(ScrollWindow);
    LIGAR(ScrollWindowEx);
    LIGAR(ShowWindow);
    LIGAR(SetWindowPos);
    LIGAR(DispatchMessageW);
    LIGAR(DispatchMessageA);
    LIGAR(InvalidateRect);
    if (!ok) Encerrar();
    return ok;
}

void Wh_ModSettingsChanged() {
    LerModo();
}

void Wh_ModUninit() {
    Encerrar();
    g_painel->versao = 0;
    for (int i = 0; i < 100 && g_emVoo.load(); i++) {
        Sleep(10);
    }
    if (g_emVoo.load()) {
        // Mensagem nossa ainda na pilha: a DLL fica até o Premiere fechar.
        HMODULE eu;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN,
                           (LPCWSTR)(void*)&InvalidateRect_Hook, &eu);
        return;
    }
    Sleep(50);
    if (g_painel != &g_local) {
        Painel* p = g_painel;
        g_painel = &g_local;
        UnmapViewOfFile(p);
    }
    if (g_mapa) CloseHandle(g_mapa);
}
