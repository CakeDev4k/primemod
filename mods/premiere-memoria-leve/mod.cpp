// Deixa a RAM com quem está sendo usado. Duas coisas:
//
// 1. Desfaz limpezas. "Limpadores" (o boost do PC Manager, por exemplo) esvaziam todos os
//    programas de uma vez. Nada é economizado: o Premiere busca tudo de volta aos poucos,
//    engasgando. Logo após a limpeza as páginas ainda estão na RAM; religadas em menos de um
//    segundo, custam ~0,13 s por GB. Reservar um mínimo (HARDWS_MIN) não segura: foi testado.
// 2. Adormece os ajudantes parados: painéis e o After que o Dynamic Link abre escondido.
//    Eles acordam sozinhos no primeiro uso; só a RAM parada vai embora.
//
// O Premiere nunca é esvaziado por aqui, e nenhum programa que não nasceu dele é tocado.
#include <windows.h>
#include <psapi.h>
#include <tlhelp32.h>
#include <algorithm>
#include <atomic>
#include <map>
#include <memory>
#include <set>
#include <string>
#include <vector>

extern "C" __declspec(dllexport) void Th_SemTrava() {}

#ifndef TH_MEMORIA_SO_REGRAS
namespace {
#endif

using Bytes = unsigned long long;
constexpr Bytes MB = 1ull << 20;

// ------------------------------------------------------------------ as regras (testadas em teste.cpp)

// Limpeza = queda enorme de uma vez sem o Premiere ter devolvido memória (o reservado não caiu).
// A RAM livre não serve de sinal: as páginas passam antes pela lista de modificadas.
// Com menos de 400 MB livres quem tirou pode ter sido o Windows, por falta de verdade: fica assim.
struct Leitura { Bytes ram, reservado; };
bool foiLimpeza(Leitura antes, Leitura agora, Bytes livre) {
    if (antes.ram < 600 * MB || agora.ram > antes.ram / 2) return false;
    const Bytes caiu = antes.ram - agora.ram, devolveu = antes.reservado > agora.reservado ? antes.reservado - agora.reservado : 0;
    return caiu > 400 * MB && devolveu < caiu / 2 && livre > 400 * MB;
}
// Três seguidas em 5 min não são um limpador, são uma disputa: desiste por 10 min.
struct Freio {
    ULONGLONG vezes[3] = {}, ate = 0;
    bool pode(ULONGLONG agora) {
        if (agora < ate) return false;
        if (vezes[0] && agora - vezes[0] < 300000) { *this = {}; ate = agora + 600000; return false; }
        vezes[0] = vezes[1]; vezes[1] = vezes[2]; vezes[2] = agora;
        return true;
    }
};

// O mapa percorre a memória inteira do Premiere, e a cada 8 s isso levava 2,7% de um núcleo o tempo todo. Só vale refazer quando
// ela mudou de tamanho; de resto, uma vez por minuto, porque páginas também trocam sem o total mudar.
bool horaDoMapa(Bytes noMapa, Bytes ram, ULONGLONG passou) {
    if (!noMapa || passou >= 60000) return true;
    return passou >= 8000 && (ram > noMapa ? ram - noMapa : noMapa - ram) > noMapa / 10;
}

// Quanto de um núcleo foi usado desde a última leitura.
struct Uso {
    Bytes cpu = 0;           // em 100 ns
    ULONGLONG visto = 0;
    double desde(Bytes agoraCpu, ULONGLONG agora) {
        const double r = visto && agora > visto && agoraCpu > cpu ? (double)(agoraCpu - cpu) / 1e4 / (double)(agora - visto) : 0;
        cpu = agoraCpu;
        visto = agora;
        return r;
    }
};

struct Ajudante {
    Bytes cpu = 0;           // última leitura, em 100 ns
    ULONGLONG visto = 0, quietoDesde = 0, dormiu = 0;
    bool dormindo = false;
    Bytes tinha = 0;         // a RAM dele ao dormir
    bool voltou = false;     // e ela já voltou, em menos de um minuto
    int voltas = 0;          // quantas vezes seguidas isso aconteceu
};
enum class Acao { nada, dormir, acordar };
// Parado: menos de 3% de um núcleo durante 30 s. emUso: o Premiere está trabalhando, e pode pedir algo a ele a qualquer instante.
Acao decidir(Ajudante& a, Bytes cpu, Bytes ram, ULONGLONG agora, int cargaDaRam, bool emUso = false) {
    if (!a.visto) { a.cpu = cpu; a.visto = a.quietoDesde = agora; return Acao::nada; }
    const double uso = agora > a.visto ? (double)(cpu - a.cpu) / 1e4 / (double)(agora - a.visto) : 0;
    a.cpu = cpu;
    a.visto = agora;
    if (a.dormiu && !a.voltou && agora - a.dormiu < 60000 && ram > a.tinha / 2) { a.voltou = true; a.voltas = std::min(a.voltas + 1, 6); }
    if (uso > .03 || emUso) {
        a.quietoDesde = agora;
        if (!a.dormindo) return Acao::nada;
        a.dormindo = false;
        return Acao::acordar;
    }
    if (agora - a.quietoDesde < 30000 || cargaDaRam < 60 || ram < 60 * MB) return Acao::nada;
    // Sem ficar pondo e tirando: se a memória volta logo, esvaziar só faz o ajudante buscá-la de novo. A espera dobra, de 2 min até 1 h.
    if (a.dormiu && agora - a.dormiu < 120000ull << std::max(0, a.voltas - 1)) return Acao::nada;
    if (!a.voltou) a.voltas = 0;
    a.voltou = false;
    a.tinha = ram;
    a.dormiu = agora;
    a.dormindo = true;
    return Acao::dormir;
}

#ifndef TH_MEMORIA_SO_REGRAS

// ------------------------------------------------------------------ o mapa do que está na RAM

std::atomic<bool> g_religar{true}, g_dormir{true};
HANDLE g_parar = nullptr, g_vigia = nullptr, g_ronda = nullptr;
bool parando(DWORD ms = 0) { return WaitForSingleObject(g_parar, ms) != WAIT_TIMEOUT; }

struct Trecho { char* ini; size_t paginas; };
constexpr size_t kPagina = 4096, kLote = 16384;

bool serve(const MEMORY_BASIC_INFORMATION& m) {
    // Fora: memória da placa (WRITECOMBINE é lentíssima de ler), guardas de pilha e arquivos mapeados.
    return m.State == MEM_COMMIT && (m.Type == MEM_PRIVATE || m.Type == MEM_IMAGE) &&
           !(m.Protect & (PAGE_GUARD | PAGE_NOACCESS | PAGE_NOCACHE | PAGE_WRITECOMBINE)) && m.Protect != PAGE_EXECUTE;
}

// ~10 ms por GB, em lotes de 64 MB para nunca segurar o Premiere.
bool mapear(std::vector<Trecho>& r) {
    r.clear();
    std::vector<PSAPI_WORKING_SET_EX_INFORMATION> q(kLote);
    MEMORY_BASIC_INFORMATION m;
    for (char* p = nullptr; VirtualQuery(p, &m, sizeof m) && !parando(); p = (char*)m.BaseAddress + m.RegionSize) {
        if (!serve(m)) continue;
        const size_t total = m.RegionSize / kPagina;
        for (size_t i = 0; i < total; i += kLote) {
            const size_t n = std::min(kLote, total - i);
            char* base = (char*)m.BaseAddress + i * kPagina;
            for (size_t k = 0; k < n; k++) q[k].VirtualAddress = base + k * kPagina;
            if (!QueryWorkingSetEx(GetCurrentProcess(), q.data(), (DWORD)(n * sizeof q[0]))) continue;
            for (size_t k = 0; k < n; k++) {
                if (!q[k].VirtualAttributes.Valid) continue;
                char* e = base + k * kPagina;
                if (!r.empty() && r.back().ini + r.back().paginas * kPagina == e) r.back().paginas++;
                else r.push_back({e, 1});
            }
            if (n == kLote) Sleep(1);
        }
    }
    return !parando();
}

// ReadProcessMemory em nós mesmos: memória que o Premiere já devolveu vira erro, não queda.
Bytes religar(const std::vector<Trecho>& mapa) {
    static char lixo[1 << 20];
    Bytes lido = 0;
    // A região pode ter mudado desde o mapa, e uma guarda não pode ser lida. Uma consulta por
    // região: cada uma percorre a região inteira, e a cada 1 MB isso levava segundos.
    MEMORY_BASIC_INFORMATION m{};
    char* fim = nullptr;
    bool boa = false;
    for (const Trecho& t : mapa) {
        char* const ultimo = t.ini + t.paginas * kPagina;
        for (char* p = t.ini; p < ultimo && !parando();) {
            if (p < (char*)m.BaseAddress || p >= fim) {
                if (!VirtualQuery(p, &m, sizeof m)) break;
                fim = (char*)m.BaseAddress + m.RegionSize;
                boa = serve(m);
            }
            char* const ate = std::min(ultimo, fim);
            if (!boa) { p = ate; continue; }
            const size_t n = std::min<size_t>(ate - p, sizeof lixo);
            SIZE_T ok = 0;
            ReadProcessMemory(GetCurrentProcess(), p, lixo, n, &ok);
            lido += ok;
            p += n;
        }
    }
    return lido;
}

Leitura ler() {
    PROCESS_MEMORY_COUNTERS c{sizeof c};
    GetProcessMemoryInfo(GetCurrentProcess(), &c, sizeof c);
    return {c.WorkingSetSize, c.PagefileUsage};
}
Bytes naRam() { return ler().ram; }
MEMORYSTATUSEX sistema() {
    MEMORYSTATUSEX s{sizeof s};
    GlobalMemoryStatusEx(&s);
    return s;
}

void anotar(PCWSTR nome, unsigned long v) {
    HKEY k;
    if (RegCreateKeyExW(HKEY_CURRENT_USER, L"Software\\ThresholdMods\\premiere-memoria-leve", 0, nullptr, 0, KEY_SET_VALUE, nullptr, &k, nullptr)) return;
    const std::wstring s = std::to_wstring(v);
    RegSetValueExW(k, nome, 0, REG_SZ, (const BYTE*)s.c_str(), (DWORD)(s.size() + 1) * 2);
    RegCloseKey(k);
}

DWORD WINAPI vigiar(void*) {
    std::vector<Trecho> mapa, novo;
    unsigned long vezes = 0;
    Leitura antes = ler();
    Freio freio;
    ULONGLONG proximo = 0, feito = 0;
    Bytes noMapa = 0;
    bool repetiu = false;
    anotar(L"Desfeitas", 0);
    while (!parando(400)) {
        const Leitura agora = ler();
        if (g_religar && !mapa.empty() && foiLimpeza(antes, agora, sistema().ullAvailPhys) && freio.pode(GetTickCount64())) {
            const ULONGLONG t = GetTickCount64();
            const Bytes v = religar(mapa);
            const Bytes depois = naRam();
            Wh_Log(L"limpeza desfeita: %llu -> %llu -> %llu MB, %llu MB lidos em %llu ms", antes.ram / MB, agora.ram / MB, depois / MB, v / MB, GetTickCount64() - t);
            anotar(L"Desfeitas", ++vezes);
            proximo = GetTickCount64() + 5000;
        } else if (g_religar && GetTickCount64() >= proximo && horaDoMapa(noMapa, agora.ram, GetTickCount64() - feito)) {
            // Um mapa feito durante a limpeza sairia vazio: só vale se a RAM não caiu no meio.
            const Bytes a = naRam();
            if (mapear(novo) && naRam() > a / 2 && a > antes.ram / 2) { mapa.swap(novo); noMapa = a; }
            else if (!repetiu) { repetiu = true; continue; }  // compara de novo com o "antes" de verdade
            proximo = GetTickCount64() + 8000;
            feito = GetTickCount64();
        }
        repetiu = false;
        antes = ler();
    }
    return 0;
}

// ------------------------------------------------------------------ os ajudantes

struct Vivo { HANDLE h; Ajudante a; bool after; bool achado; };

bool temJanela(DWORD pid) {
    struct A { DWORD pid; bool sim; } a{pid, false};
    EnumWindows([](HWND h, LPARAM l) -> BOOL {
        A& a = *(A*)l;
        DWORD p;
        GetWindowThreadProcessId(h, &p);
        if (p == a.pid && IsWindowVisible(h)) a.sim = true;
        return !a.sim;
    }, (LPARAM)&a);
    return a.sim;
}

void prioridade(HANDLE h, ULONG p) {
    MEMORY_PRIORITY_INFORMATION m{p};
    SetProcessInformation(h, ProcessMemoryPriority, &m, sizeof m);
}

void procurar(std::map<DWORD, Vivo>& v) {
    HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (s == INVALID_HANDLE_VALUE) return;
    std::multimap<DWORD, std::pair<DWORD, std::wstring>> filhos;
    PROCESSENTRY32W e{sizeof e};
    for (BOOL ok = Process32FirstW(s, &e); ok; ok = Process32NextW(s, &e)) filhos.insert({e.th32ParentProcessID, {e.th32ProcessID, e.szExeFile}});
    CloseHandle(s);
    for (auto& x : v) x.second.achado = false;
    std::vector<DWORD> fila{GetCurrentProcessId()};
    std::set<DWORD> ja{fila[0]};
    for (size_t i = 0; i < fila.size(); i++) {
        auto [a, b] = filhos.equal_range(fila[i]);
        for (; a != b; ++a) {
            const DWORD pid = a->second.first;
            if (!ja.insert(pid).second) continue;
            fila.push_back(pid);
            const bool cep = !_wcsicmp(a->second.second.c_str(), L"CEPHtmlEngine.exe"), after = !_wcsicmp(a->second.second.c_str(), L"AfterFX.exe");
            if (!cep && !after) continue;
            auto it = v.find(pid);
            if (it != v.end()) { it->second.achado = true; continue; }
            if (HANDLE h = OpenProcess(PROCESS_SET_QUOTA | PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid)) v[pid] = {h, {}, after, true};
        }
    }
    for (auto it = v.begin(); it != v.end();) {
        if (it->second.achado) { ++it; continue; }
        CloseHandle(it->second.h);
        it = v.erase(it);
    }
}

Bytes cpuDe(HANDLE h) {
    FILETIME c, f, k, u;
    if (!GetProcessTimes(h, &c, &f, &k, &u)) return 0;
    return ((Bytes)k.dwHighDateTime << 32 | k.dwLowDateTime) + ((Bytes)u.dwHighDateTime << 32 | u.dwLowDateTime);
}

DWORD WINAPI rondar(void*) {
    std::map<DWORD, Vivo> v;
    ULONGLONG listar = 0;
    Uso premiere;
    while (!parando(3000)) {
        if (!g_dormir) {
            for (auto& x : v) if (x.second.a.dormindo) { prioridade(x.second.h, MEMORY_PRIORITY_NORMAL); x.second.a = {}; }
            continue;
        }
        if (GetTickCount64() >= listar) { procurar(v); listar = GetTickCount64() + 9000; }
        const int carga = (int)sistema().dwMemoryLoad;
        // Tocando ou exportando, o After escondido pode estar entre um pedido e outro do Dynamic Link: esvaziado, ele seguraria o render.
        const bool trabalhando = premiere.desde(cpuDe(GetCurrentProcess()), GetTickCount64()) > .5;
        for (auto& [pid, x] : v) {
            PROCESS_MEMORY_COUNTERS m{sizeof m};
            const Bytes cpu = cpuDe(x.h);
            if (!cpu || !GetProcessMemoryInfo(x.h, &m, sizeof m)) continue;
            // Um After com janela é de quem está editando nele.
            if (x.after && temJanela(pid)) { if (x.a.dormindo) prioridade(x.h, MEMORY_PRIORITY_NORMAL); x.a = {}; continue; }
            switch (decidir(x.a, cpu, m.WorkingSetSize, GetTickCount64(), carga, x.after && trabalhando)) {
                case Acao::dormir:
                    prioridade(x.h, MEMORY_PRIORITY_LOW);
                    EmptyWorkingSet(x.h);
                    if (x.after) Wh_Log(L"After escondido adormecido: %llu MB", (Bytes)m.WorkingSetSize / MB);
                    break;
                case Acao::acordar: prioridade(x.h, MEMORY_PRIORITY_NORMAL); break;
                case Acao::nada: break;
            }
        }
    }
    for (auto& x : v) { if (x.second.a.dormindo) prioridade(x.second.h, MEMORY_PRIORITY_NORMAL); CloseHandle(x.second.h); }
    return 0;
}

bool opcao(PCWSTR n) {
    PCWSTR s = Wh_GetStringSetting(n);
    const bool r = !s || (_wcsicmp(s, L"false") && wcscmp(s, L"0"));
    if (s) Wh_FreeStringSetting(s);
    return r;
}

}  // namespace

void Wh_ModSettingsChanged() { g_religar = opcao(L"religar"); g_dormir = opcao(L"dormir"); }

BOOL Wh_ModInit() {
    Wh_ModSettingsChanged();
    g_parar = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    if (!g_parar) return FALSE;
    g_vigia = CreateThread(nullptr, 0, vigiar, nullptr, 0, nullptr);
    g_ronda = CreateThread(nullptr, 0, rondar, nullptr, 0, nullptr);
    if (g_ronda) SetThreadPriority(g_ronda, THREAD_PRIORITY_BELOW_NORMAL);
    return g_vigia && g_ronda;
}
void Wh_ModBeforeUninit() {
    SetEvent(g_parar);
    HANDLE h[] = {g_vigia, g_ronda};
    WaitForMultipleObjects(2, h, TRUE, 5000);
}
void Wh_ModUninit() {}
#endif
