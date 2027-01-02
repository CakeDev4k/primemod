// Só para os testes: as DLLs de cada Premiere instalado, mapeadas sem rodar nada delas. Serve ao Curvas e ao Expressões.
#pragma once
#include <windows.h>
#include <algorithm>
#include <cstdio>
#include <cstring>
#include <string>

// A função `indice` da tabela da classe, como o motor acha, só que na DLL já carregada.
static HMODULE g_modulos[2];
static void* acharNaDll(const char* classe, unsigned desvio, unsigned indice) {
    HMODULE m = strstr(classe, "@HSL@@") ? g_modulos[0] : g_modulos[1];
    char* b = (char*)m; auto* nt = (IMAGE_NT_HEADERS*)(b + ((IMAGE_DOS_HEADER*)b)->e_lfanew); auto* s = IMAGE_FIRST_SECTION(nt);
    std::string nome = std::string(".?AV") + classe; nome.push_back(0);
    auto varre = [&](auto f) -> char* { for (int i = 0; i < nt->FileHeader.NumberOfSections; i++) if (!(s[i].Characteristics & IMAGE_SCN_MEM_EXECUTE)) { char *p = b + s[i].VirtualAddress, *q = p + std::min(s[i].Misc.VirtualSize, s[i].SizeOfRawData) - 24; for (; p < q; p += 8) if (f(p)) return p; } return nullptr; };
    char* tipo = varre([&](char* p) { return !memcmp(p, nome.data(), std::min<size_t>(nome.size(), 24)) && !strcmp(p, nome.c_str()); });
    if (!tipo) return nullptr;
    const DWORD rva = (DWORD)(tipo - 16 - b); char* col = nullptr;
    for (int par : {0, 4}) if (!col) if (char* p = varre([&](char* p) { auto* d = (DWORD*)(p + par); return d[0] == 1 && d[1] == desvio && d[3] == rva && d[5] == (DWORD)((char*)d - b); })) col = p + par;
    char* tab = col ? varre([&](char* p) { return *(char**)p == col; }) : nullptr;
    return tab ? ((void**)tab)[1 + indice] : nullptr;
}
// Chama f(ano) com o programa de cada Premiere de um arquivo só instalado (26.3 em diante), também sem rodar nada dele.
template <class F> static void cadaPremiereDeUmArquivoSo(F f) {
    WIN32_FIND_DATAW a;
    const std::wstring raiz = L"C:\\Program Files\\Adobe\\";
    HANDLE h = FindFirstFileW((raiz + L"Adobe Premiere Pro 20*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        const std::wstring d = raiz + a.cFileName + L"\\", exe = d + L"Adobe Premiere Pro.exe";
        if (GetFileAttributesW((d + L"HSL.dll").c_str()) != INVALID_FILE_ATTRIBUTES || GetFileAttributesW(exe.c_str()) == INVALID_FILE_ATTRIBUTES) continue;
        HMODULE m = LoadLibraryExW(exe.c_str(), nullptr, DONT_RESOLVE_DLL_REFERENCES);
        if (!m) { printf("não abriu %ls\n", a.cFileName); continue; }
        g_modulos[0] = g_modulos[1] = m;
        f(_wtoi(std::wstring(a.cFileName).substr(19).c_str()));
        FreeLibrary(m);
    } while (FindNextFileW(h, &a));
    FindClose(h);
}
// Chama f(ano) com as DLLs de cada Premiere de DLLs instalado, do 2020 em diante. Versão nova na máquina entra sozinha.
template <class F> static void cadaPremiereDeDlls(F f) {
    WIN32_FIND_DATAW a;
    const std::wstring raiz = L"C:\\Program Files\\Adobe\\";
    HANDLE h = FindFirstFileW((raiz + L"Adobe Premiere Pro 20*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        const std::wstring d = raiz + a.cFileName + L"\\";
        const int ano = _wtoi(std::wstring(a.cFileName).substr(19).c_str());
        if (ano < 2020 || GetFileAttributesW((d + L"HSL.dll").c_str()) == INVALID_FILE_ATTRIBUTES) continue;
        HMODULE m[3]; int i = 0;
        for (const wchar_t* n : {L"HSL.dll", L"HandlerEffectControls.dll", L"UIFramework.dll"}) { m[i] = LoadLibraryExW((d + n).c_str(), nullptr, DONT_RESOLVE_DLL_REFERENCES); if (!m[i]) printf("não abriu %ls no %d\n", n, ano); i++; }
        g_modulos[0] = m[0]; g_modulos[1] = m[1];
        if (m[0] && m[1] && m[2]) f(ano);
        for (auto x : m) if (x) FreeLibrary(x);
    } while (FindNextFileW(h, &a));
    FindClose(h);
}
