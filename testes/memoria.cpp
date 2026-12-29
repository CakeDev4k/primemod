// O mod de memória fora do Premiere: as regras com tempo de mentira, e uma limpeza de verdade
// feita por outro processo neste programinha (nunca no Premiere). Rode com memoria.ps1.
#include <windows.h>
#include <stdio.h>
#include <string>
#include <vector>
std::wstring g_log;
void Wh_Log(PCWSTR f, ...) { wchar_t b[1024]; va_list a; va_start(a, f); _vsnwprintf(b, 1023, f, a); va_end(a); g_log += b; g_log += L"\n"; }
PCWSTR Wh_GetStringSetting(PCWSTR) { return nullptr; }
void Wh_FreeStringSetting(PCWSTR) {}
#include "../nativo/mods/premiere-memoria-leve.cpp"

int g_ruins = 0;
void confere(bool ok, const char* nome) { printf("%s %s\n", ok ? "ok   " : "RUIM ", nome); g_ruins += !ok; }

int main(int c, char** v) {
    if (c > 1) {  // o limpador
        HANDLE h = OpenProcess(PROCESS_SET_QUOTA | PROCESS_QUERY_INFORMATION, FALSE, atoi(v[1]));
        return EmptyWorkingSet(h) ? 0 : 1;
    }
    setvbuf(stdout, nullptr, _IONBF, 0);
    // Registro de verdade fora do caminho.
    HKEY k; RegCreateKeyW(HKEY_CURRENT_USER, L"Software\\ThresholdModsTesteMemoria", &k); RegOverridePredefKey(HKEY_CURRENT_USER, k);

    const Bytes G = 1024 * MB;
    confere(foiLimpeza({4 * G, 8 * G}, {200 * MB, 8 * G}, 1 * G), "limpeza de fora");
    confere(!foiLimpeza({4 * G, 8 * G}, {3 * G, 8 * G}, 1 * G), "queda pequena nao e limpeza");
    confere(!foiLimpeza({4 * G, 8 * G}, {1 * G, 5 * G}, 4 * G), "Premiere fechou um projeto: nao e limpeza");
    confere(!foiLimpeza({4 * G, 8 * G}, {1 * G, 8 * G}, 200 * MB), "Windows sem memoria nao e limpeza");
    confere(!foiLimpeza({500 * MB, 1 * G}, {0, 1 * G}, 1 * G), "Premiere ainda abrindo");
    Freio f; confere(f.pode(1000) && f.pode(20000) && f.pode(40000) && !f.pode(60000) && !f.pode(600000) && f.pode(661000), "disputa: desiste por 10 min");
    Freio h; int foi = 0; for (int i = 1; i < 9; i++) foi += h.pode(i * 3600000ull); confere(foi == 8, "uma limpeza por hora sempre vale");

    Ajudante a; ULONGLONG t = 1000; Bytes cpu = 0; auto passo = [&](double uso, int carga = 80) { t += 3000; cpu += (Bytes)(uso * 3000 * 1e4); return decidir(a, cpu, 100 * MB, t, carga); };
    int dormiu = 0; for (int i = 0; i < 9; i++) dormiu += passo(0) == Acao::dormir;
    confere(!dormiu, "espera 30 s parado");
    for (int i = 0; i < 4; i++) dormiu += passo(0) == Acao::dormir;
    confere(dormiu == 1, "dorme uma vez so");
    confere(passo(.5) == Acao::acordar, "usou, acordou");
    for (int i = 0; i < 20; i++) dormiu += passo(0) == Acao::dormir;
    confere(dormiu == 1, "nao fica pondo e tirando");
    for (int i = 0; i < 25; i++) dormiu += passo(0) == Acao::dormir;
    confere(dormiu == 2, "volta a dormir depois de 2 min");
    a = {}; dormiu = 0; for (int i = 0; i < 40; i++) dormiu += passo(0, 40) == Acao::dormir;
    confere(!dormiu, "com RAM sobrando ninguem dorme");
    a = {}; for (int i = 0; i < 40; i++) dormiu += passo(.1) == Acao::dormir;
    confere(!dormiu, "trabalhando ninguem dorme");

    const size_t n = 1200 * MB; char* p = (char*)VirtualAlloc(nullptr, n, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    unsigned x = 1; for (size_t i = 0; i < n; i += 8) { x = x * 1664525 + 1013904223; *(unsigned*)(p + i) = x; }
    char* livre = (char*)VirtualAlloc(nullptr, 100 * MB, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE); memset(livre, 7, 100 * MB);
    char* nunca = (char*)VirtualAlloc(nullptr, 200 * MB, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE); (void)nunca;
    char* guarda = (char*)VirtualAlloc(nullptr, 4096, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE | PAGE_GUARD);
    Wh_ModInit();
    Sleep(3000);
    const Bytes antes = naRam();
    VirtualFree(livre, 0, MEM_RELEASE);  // sumiu depois do mapa
    char eu[300], cmd[400]; GetModuleFileNameA(nullptr, eu, 300); sprintf(cmd, "\"%s\" %lu", eu, GetCurrentProcessId());
    STARTUPINFOA si{sizeof si}; PROCESS_INFORMATION pi; CreateProcessA(nullptr, cmd, nullptr, nullptr, FALSE, CREATE_NO_WINDOW, nullptr, nullptr, &si, &pi);
    WaitForSingleObject(pi.hProcess, 5000);
    const Bytes limpo = naRam(); ULONGLONG ini = GetTickCount64(), ate = 0;
    for (int i = 0; i < 200 && !ate; i++) { Sleep(20); if (naRam() > 1100 * MB) ate = GetTickCount64() - ini; }
    printf("      %llu -> %llu -> %llu MB em %llu ms\n", antes / MB, limpo / MB, naRam() / MB, ate);
    confere(limpo < 300 * MB && ate && ate < 1500, "limpeza desfeita em menos de 1,5 s");
    confere(naRam() < antes, "nao trouxe o que nunca foi usado nem o que foi devolvido");
    MEMORY_BASIC_INFORMATION m; VirtualQuery(guarda, &m, sizeof m); confere(m.Protect & PAGE_GUARD, "guarda de pilha intacta");
    x = 1; bool igual = true; for (size_t i = 0; i < n; i += 8) { x = x * 1664525 + 1013904223; igual &= *(unsigned*)(p + i) == x; } confere(igual, "conteudo igual");
    ini = GetTickCount64(); Wh_ModBeforeUninit(); confere(GetTickCount64() - ini < 1500, "sai rapido");
    printf("%ls", g_log.c_str());
    RegOverridePredefKey(HKEY_CURRENT_USER, nullptr); RegDeleteTreeW(HKEY_CURRENT_USER, L"Software\\ThresholdModsTesteMemoria");
    printf("%d ruins\n", g_ruins);
    return g_ruins;
}
