// O comando de Janela > Effect Controls, em qualquer idioma: o nome do painel sai dos dicionários do próprio Premiere.
#pragma once
#include <windows.h>
#include <algorithm>
#include <cstring>
#include <string>
#include <vector>
namespace idioma {
inline std::wstring limpo(const std::wstring& s) {  // "&Effect Controls\tShift+5" e "Effect Controls" são o mesmo item
    std::wstring r;
    for (wchar_t c : s) { if (c == L'\t') break; if (c != L'&') r += c; }
    return r;
}
inline std::wstring noDicionario(const std::string& b) {
    static const char kChave[] = "/Premiere/Handlers/EffectControls/EffectControls=";
    const size_t i = b.find(kChave), a = i + sizeof kChave - 1, f = i == std::string::npos ? i : b.find('"', a);
    if (f == std::string::npos || f == a || f - a > 200) return L"";
    std::wstring s(MultiByteToWideChar(CP_UTF8, 0, &b[a], (int)(f - a), nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, &b[a], (int)(f - a), s.data(), (int)s.size());
    return limpo(s);
}
// Uns poucos MB por idioma: só se lê na primeira vez que o painel precisa ser aberto.
inline const std::vector<std::wstring>& nomes() {
    static const std::vector<std::wstring> todos = [] {
        std::vector<std::wstring> r{L"Effect Controls"};
        wchar_t exe[1024];
        const DWORD n = GetModuleFileNameW(nullptr, exe, 1024);
        if (!n || n >= 1024) return r;
        std::wstring d(exe, n);
        d.resize(d.rfind(L'\\') + 1);
        d += L"Dictionaries\\";
        WIN32_FIND_DATAW a;
        HANDLE h = FindFirstFileW((d + L"*").c_str(), &a);
        if (h == INVALID_HANDLE_VALUE) return r;
        do {
            const std::wstring i = a.cFileName;
            if (!(a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || i[0] == L'.') continue;
            HANDLE f = CreateFileW((d + i + L"\\zdictionary_PPRO_" + i + L".dat").c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
            if (f == INVALID_HANDLE_VALUE) continue;
            const DWORD t = GetFileSize(f, nullptr);
            std::string b(t < 64u << 20 ? t : 0, 0);
            DWORD lidos = 0;
            ReadFile(f, b.data(), (DWORD)b.size(), &lidos, nullptr);
            CloseHandle(f);
            b.resize(lidos);
            if (auto s = noDicionario(b); !s.empty()) r.push_back(s);
        } while (FindNextFileW(h, &a));
        FindClose(h);
        return r;
    }();
    return todos;
}
// O item com um desses nomes, direto num dos menus da barra; 0 se não há.
inline UINT comando(HMENU barra, const std::vector<std::wstring>& nomes) {
    for (int i = GetMenuItemCount(barra) - 1; i >= 0; i--) {
        HMENU m = GetSubMenu(barra, i);
        for (int k = 0, n = m ? GetMenuItemCount(m) : 0; k < n; k++) {
            wchar_t t[256];
            const UINT id = GetMenuItemID(m, k);
            if (id && id != (UINT)-1 && GetMenuStringW(m, k, t, 256, MF_BYPOSITION) > 0 && std::find(nomes.begin(), nomes.end(), limpo(t)) != nomes.end()) return id;
        }
    }
    return 0;
}
}  // namespace idioma
