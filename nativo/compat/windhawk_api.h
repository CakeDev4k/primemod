// O que os mods usam, atendido pelo nosso motor. Código próprio: só os nomes
// são os mesmos, para o mesmo mod compilar aqui e no Windhawk.
#pragma once
#include <windows.h>
#include <stdarg.h>
#include <stdio.h>

struct ThApi {
    int (*ganchar)(size_t, void*, void*, void**);
    int (*aplicar)(size_t);
    int (*inteiro)(size_t, const wchar_t*);
    wchar_t* (*texto)(size_t, const wchar_t*);
    void (*soltar)(wchar_t*);
    void (*log)(size_t, const wchar_t*);
};
inline const ThApi* g_thApi = nullptr;
inline size_t g_thMod = 0;

extern "C" {
BOOL Wh_ModInit();
void Wh_ModAfterInit();
void Wh_ModBeforeUninit();
void Wh_ModUninit();
void Wh_ModSettingsChanged();
__declspec(dllexport) inline void __attribute__((used)) Th_Conectar(const ThApi* api, size_t mod) {
    g_thApi = api;
    g_thMod = mod;
}
}

inline BOOL Wh_SetFunctionHook(void* alvo, void* novo, void** original) { return g_thApi->ganchar(g_thMod, alvo, novo, original); }
inline BOOL Wh_ApplyHookOperations() { return g_thApi->aplicar(g_thMod); }

// Função virtual do Premiere, pelo nome da classe. Nulo se ela não existe ou não tem uma das marcas: a posição dela na
// tabela pode ter mudado, e o mod interceptaria outra. A marca vem de nativo/examples/marca.rs; várias, com espaço entre elas.
inline void* Th_Virtual(const char* classe, unsigned desvio, unsigned indice, const char* marcas) {
    HMODULE motor = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)(void*)g_thApi->ganchar, &motor);
    auto f = (void* (*)(const char*, unsigned, unsigned, const char*))(void*)GetProcAddress(motor, "thVirtualConferida");
    return f ? f(classe, desvio, indice, marcas) : nullptr;
}

inline void ThNome(wchar_t (&b)[256], PCWSTR nome, va_list a) {
    _vsnwprintf(b, 255, nome, a);
    b[255] = 0;
}
inline int Wh_GetIntSetting(PCWSTR nome, ...) {
    wchar_t b[256];
    va_list a;
    va_start(a, nome);
    ThNome(b, nome, a);
    va_end(a);
    return g_thApi->inteiro(g_thMod, b);
}
inline PCWSTR Wh_GetStringSetting(PCWSTR nome, ...) {
    wchar_t b[256];
    va_list a;
    va_start(a, nome);
    ThNome(b, nome, a);
    va_end(a);
    return g_thApi->texto(g_thMod, b);
}
inline void Wh_FreeStringSetting(PCWSTR s) { g_thApi->soltar(const_cast<wchar_t*>(s)); }
inline void ThLog(PCWSTR f, ...) {
    wchar_t b[1024];
    va_list a;
    va_start(a, f);
    _vsnwprintf(b, 1023, f, a);
    va_end(a);
    b[1023] = 0;
    g_thApi->log(g_thMod, b);
}
#define Wh_Log(...) ThLog(__VA_ARGS__)
