// O que um mod escreve dentro do Premiere sai no idioma do Premiere, e não no do Windows nem no do painel.
// Quem sabe o idioma é o agente da extensão (js/agente.js): ele anota em HKCU\Software\ThresholdMods\Motor, "Idioma", como "pt_BR".
// Português, inglês e espanhol estão no próprio mod. Os outros o agente deixa em %LOCALAPPDATA%\ThresholdMods\fala.txt, tirados dos idiomas.json.
#pragma once
#include <windows.h>
#include <atomic>
#include <mutex>
#include <string>
#include <unordered_map>

namespace fala {
enum Lingua { kIngles, kPortugues, kEspanhol, kOutra };
inline int g_lingua = -1;  // os testes escolhem; -1 lê o que está anotado

inline Lingua lingua() {
    if (g_lingua >= 0) return (Lingua)g_lingua;
    // Relido de vez em quando: na primeira abertura o mod chega antes da anotação.
    static ULONGLONG quando = 0;
    static Lingua ultima = kIngles;
    const ULONGLONG t = GetTickCount64();
    if (quando && t - quando < 3000) return ultima;
    quando = t;
    wchar_t i[16] = L"";
    DWORD n = sizeof i;
    LANGID w = 0;
    if (RegGetValueW(HKEY_CURRENT_USER, L"Software\\ThresholdMods\\Motor", L"Idioma", RRF_RT_REG_SZ, nullptr, i, &n) != ERROR_SUCCESS || !i[0]) w = PRIMARYLANGID(GetUserDefaultUILanguage());
    ultima = w == LANG_PORTUGUESE || (i[0] == L'p' && i[1] == L't') ? kPortugues : w == LANG_SPANISH || (i[0] == L'e' && i[1] == L's') ? kEspanhol : i[0] && !(i[0] == L'e' && i[1] == L'n') ? kOutra : kIngles;
    return ultima;
}
// "pt \x1f traduzido \x1e pt \x1f ...", em UTF-8. Lido uma vez e nunca solto: quem recebeu um texto pode guardar o ponteiro.
inline std::unordered_map<std::wstring, std::wstring> g_outra;
inline std::atomic<bool> g_leu{false};
inline void ler(const std::string& b) {
    std::wstring t(MultiByteToWideChar(CP_UTF8, 0, b.data(), (int)b.size(), nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, b.data(), (int)b.size(), t.data(), (int)t.size());
    for (size_t i = 0, f; (f = t.find(L'\x1e', i)) != std::wstring::npos; i = f + 1) if (const size_t m = t.find(L'\x1f', i); m < f) g_outra.emplace(t.substr(i, m - i), t.substr(m + 1, f - m - 1));
}
inline bool leu() {
    if (g_leu) return true;
    static std::mutex trava;
    static ULONGLONG quando = 0;
    std::lock_guard l(trava);
    if (g_leu || (quando && GetTickCount64() - quando < 3000)) return g_leu;
    quando = GetTickCount64();
    wchar_t d[600];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", d, 560);
    if (!n || n >= 560) return false;
    HANDLE f = CreateFileW((std::wstring(d) + L"\\ThresholdMods\\fala.txt").c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    const DWORD t = GetFileSize(f, nullptr);
    std::string b(t < 8u << 20 ? t : 0, 0);
    DWORD lidos = 0;
    ReadFile(f, b.data(), (DWORD)b.size(), &lidos, nullptr);
    CloseHandle(f);
    b.resize(lidos);
    ler(b);
    return g_leu = !g_outra.empty();
}
// Num idioma que o mod não traz: o do arquivo, ou inglês.
inline const wchar_t* outra(const wchar_t* en, const wchar_t* pt) {
    if (lingua() != kOutra || !leu()) return en;
    const auto i = g_outra.find(pt);
    return i == g_outra.end() ? en : i->second.c_str();
}
inline const wchar_t* em(const wchar_t* en, const wchar_t* pt, const wchar_t* es) {
    const Lingua l = lingua();
    return l == kPortugues ? pt : l == kEspanhol ? es : outra(en, pt);
}
}  // namespace fala
