// Onde está o nome de cada efeito no Effect Controls, lido do Premiere enquanto ele desenha a lista.
//
// Mesmos campos do Expressões (premiere-expressoes/lista.h), aqui só com os efeitos. O que não tiver a cara esperada faz a
// leitura falhar: o Puppet então pede para a pessoa clicar no efeito, e nada mais muda.
#pragma once
#include <windows.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstring>
#include <mutex>
#include <string>
#include <vector>
#include "../../nativo/compat/lugar.h"
namespace lista {

struct Lista {
    HWND pai = nullptr;
    void *este = nullptr, *vt = nullptr;
    RECT r{};
    int rolou = 0;
    struct Efeito { std::string nome; int topo, alt; bool operator==(const Efeito&) const = default; };
    std::vector<Efeito> efeitos;
    bool operator==(const Lista& o) const { return pai == o.pai && este == o.este && vt == o.vt && EqualRect(&r, &o.r) && rolou == o.rolou && efeitos == o.efeitos; }
};

inline std::string estreito(const std::wstring& w) {
    std::string s(WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), nullptr, 0, nullptr, nullptr), 0);
    WideCharToMultiByte(CP_UTF8, 0, w.data(), (int)w.size(), s.data(), (int)s.size(), nullptr, nullptr);
    return s;
}
// Perguntar ao Windows custa ~2 us por MB da região, e ela é percorrida inteira a cada vez. Os itens moram quase todos nas mesmas:
// dentro de uma leitura (Lendo), a resposta vale de um para o outro. Entre um desenho e outro não: a memória pode ter sido devolvida.
struct Regiao { uintptr_t de = 0, ate = 0; };
inline thread_local Regiao t_boas[4];
inline thread_local int t_lendo = 0, t_vez = 0;
struct Lendo {
    Lendo() { if (!t_lendo++) for (auto& r : t_boas) r = {}; }
    ~Lendo() { t_lendo--; }
};
inline bool legivel(const void* p, size_t n) {
    MEMORY_BASIC_INFORMATION m;
    const uintptr_t a = (uintptr_t)p;
    if (!p || a % 4) return false;
    if (t_lendo) for (auto& r : t_boas) if (a >= r.de && a < r.ate && n <= r.ate - a) return true;
    if (!VirtualQuery(p, &m, sizeof m) || m.State != MEM_COMMIT || m.Protect & (PAGE_NOACCESS | PAGE_GUARD)) return false;
    const uintptr_t de = (uintptr_t)m.BaseAddress, ate = de + m.RegionSize;
    if (t_lendo) t_boas[t_vez++ % 4] = {de, ate};
    return a + n <= ate;
}
// O programa ou uma DLL da pasta dele: até o 26.2 o Premiere é feito de centenas de DLLs.
inline bool doPremiere(const void* p) {
    static std::mutex m;
    static std::vector<std::pair<uintptr_t, size_t>> sim;
    std::lock_guard g(m);
    for (auto& [b, n] : sim) if ((uintptr_t)p - b < n) return true;
    HMODULE h = nullptr;
    wchar_t a[1024], e[1024];
    if (!GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCWSTR)p, &h)) return false;
    const DWORD na = GetModuleFileNameW(h, a, 1024), ne = GetModuleFileNameW(nullptr, e, 1024);
    if (!na || !ne || na >= 1024 || ne >= 1024) return false;
    const size_t pasta = std::wstring(e).rfind(L'\\') + 1;
    if (_wcsnicmp(a, e, pasta) || std::wstring(a).rfind(L'\\') + 1 != pasta) return false;
    sim.push_back({(uintptr_t)h, ((IMAGE_NT_HEADERS*)((char*)h + ((IMAGE_DOS_HEADER*)h)->e_lfanew))->OptionalHeader.SizeOfImage});
    return true;
}

// Onde cada coisa fica. Os números daqui são os do Premiere de um arquivo só (26.3 em diante).
struct Forma {
    int efeitos = 0x90, filhos = 0x38, topo = 0x70, naoVale = 0x85, rolou = 0x9c, altura = 3, desenha = 29;
    void* (*lugar)(const void*, int*) = nullptr;
};
inline Forma g_forma;
using Achar = void* (*)(const char*, unsigned, unsigned);
inline std::atomic<bool> g_largas{false};
// No Premiere feito de DLLs as funções que tocam cada campo têm nome: o lugar do campo é lido na instrução delas.
inline bool lerForma(Achar achar) {
    HMODULE efeitos = GetModuleHandleW(L"HandlerEffectControls.dll"), hsl = GetModuleHandleW(L"HSL.dll"), janelas = GetModuleHandleW(L"UIFramework.dll");
    if (!efeitos && !hsl) { g_forma.lugar = lugar::achar(achar); return true; }
    if (!efeitos || !hsl || !janelas) return false;
    auto campo = [](HMODULE m, const char* nome, std::initializer_list<int> abre, int bytes) {
        auto* p = (const unsigned char*)GetProcAddress(m, nome);
        for (int i = 0; p && i < 64; i++) {
            if (!std::equal(abre.begin(), abre.end(), p + i, [](int a, unsigned char b) { return a == b; })) continue;
            int v = 0;
            memcpy(&v, p + i + abre.size(), bytes);
            return v > 0 && v < 0x2000 ? v : 0;
        }
        return 0;
    };
    Forma f;
    f.efeitos = campo(efeitos, "?GetEffectItems@EffectControlsListView@HandlerEffectControls@@QEBAAEBVEffectItemList@HSL@@XZ", {0x48, 0x8d, 0x81}, 4) - 8;
    // O 2020 não tem essa função. Lá quem percorre a lista, ao mudar o tamanho do painel, pega o começo e compara com o fim, que é o vizinho.
    if (const char* n = "?SetBoundsSelf@EffectControlsListView@HandlerEffectControls@@UEAAXAEBV?$RectT@H@geom@dvacore@@@Z"; f.efeitos <= 0) {
        const int ini = campo(efeitos, n, {0x48, 0x8b, 0x59}, 1), fim = campo(efeitos, n, {0x48, 0x3b, 0x59}, 1);
        f.efeitos = fim == ini + 8 ? ini : 0;
    }
    f.filhos = campo(hsl, "?AddItem@EffectItem@HSL@@QEAAXV?$shared_ptr@VEffectItem@HSL@@@std@@@Z", {0x48, 0x83, 0xc1}, 1);
    if (!f.filhos) f.filhos = campo(hsl, "?AddItem@EffectItem@HSL@@QEAAXV?$shared_ptr@VEffectItem@HSL@@@boost@@@Z", {0x48, 0x83, 0xc1}, 1);  // 2020
    f.topo = campo(hsl, "?Top@EffectItem@HSL@@UEBAHXZ", {0x8b, 0x41}, 1);
    f.naoVale = campo(hsl, "?IsSetAside@EffectItem@HSL@@QEBA_NXZ", {0x0f, 0xb6, 0x81}, 4);
    f.rolou = campo(hsl, "?SetViewTopAndBottom@EffectItem@HSL@@UEAAXHH@Z", {0x89, 0x91}, 4);
    f.lugar = (decltype(f.lugar))(void*)GetProcAddress(janelas, "?GetBounds@SubView@UIF@@UEBA?AV?$RectT@H@geom@dvacore@@XZ");
    auto indice = [&](const char* classe, int base, std::initializer_list<int> onde, HMODULE m, const char* nome) {
        void* q = (void*)GetProcAddress(m, nome);
        for (int i : onde) if (q && achar(classe, base, i) == q) return i;
        return -1;
    };
    f.altura = indice("EffectItem@HSL@@", 0, {4, 3, 5, 2}, hsl, "?Height@EffectItem@HSL@@UEBAIXZ");
    f.desenha = indice("EffectControlsListView@HandlerEffectControls@@", 8, {28, 29, 27, 30, 32, 31, 33}, efeitos, "?PaintSelf@EffectControlsListView@HandlerEffectControls@@UEAAXAEAVDC@UIF@@@Z");
    if (f.desenha < 0 || !f.lugar || f.efeitos <= 0 || !f.filhos || f.topo < 0x40 || !f.naoVale || !f.rolou || f.altura < 0) return false;
    g_forma = f;
    // A letra do nome: quem desfaz o item deixa o nome vazio, e nele cabem 7 só se for larga. Sem isto, num Premiere em português, em que
    // nenhum efeito tem nome tão curto, a letra larga não se mostrava e os nomes saíam errados.
    if (auto* p = (const unsigned char*)GetProcAddress(hsl, "??1EffectItem@HSL@@UEAA@XZ"))
        for (int i = 0; i < 0x200; i++) if (p[i] == 0xc7 && (p[i + 1] & 0xf8) == 0x40 && p[i + 2] == f.topo - 8 && !memcmp(p + i + 3, "\7\0\0", 4)) { g_largas = true; break; }
    return true;
}

// O nome fica logo antes do topo. É largo no Premiere feito de DLLs, e UTF-8 depois.
inline bool nomeDe(const char* f, std::string& nome) {
    const char* s = f + g_forma.topo - 0x20;
    const size_t n = *(const size_t*)(s + 0x10), cabe = *(const size_t*)(s + 0x18);
    if (cabe == 7) g_largas = true;
    const int letra = g_largas ? 2 : 1;
    const char* t = cabe * letra < 16 ? s : *(const char* const*)s;
    if (n > cabe || n > 400 || !legivel(t, (n + 1) * letra)) return false;
    nome = g_largas ? estreito(std::wstring((const wchar_t*)t, n)) : std::string(t, n);
    for (char& c : nome) if (c == '\t' || c == '\n' || c == '\r') c = ' ';
    while (!nome.empty() && nome.back() == ' ') nome.pop_back();
    while (!nome.empty() && nome.front() == ' ') nome.erase(nome.begin());
    return true;
}
// A tabela dentro do Premiere já é memória que se lê: perguntar ao Windows por ela percorria os 76 MB de constantes do programa, a cada linha.
inline int alturaDe(char* f) {
    void** vt = *(void***)f;
    return (uintptr_t)vt % 8 == 0 && doPremiere(vt) && doPremiere(vt + g_forma.altura) && doPremiere(vt[g_forma.altura]) ? ((int (*)(void*))vt[g_forma.altura])(f) : -1;
}
// Os itens de uma lista do Premiere: pares de ponteiros. false se não parece uma.
inline bool itens(const char* v, int maximo, std::vector<char*>& r) {
    if (!legivel(v, 16)) return false;
    char *a = *(char* const*)v, *b = *(char* const*)(v + 8);
    if (a == b) return true;
    if (b < a || (b - a) % 16 || b - a > 16 * maximo || !legivel(a, b - a)) return false;
    for (; a < b; a += 16) { if (!legivel(*(char**)a, g_forma.rolou + 12)) return false; r.push_back(*(char**)a); }
    return true;
}
inline bool ler(void* este, Lista& l) {
    Lendo lendo;
    std::vector<char*> es;
    if (!itens((char*)este + g_forma.efeitos, 500, es)) return false;
    for (char* f : es) {
        Lista::Efeito e;
        // O nome primeiro: chamar a função de um objeto que não é uma linha derrubaria o Premiere.
        e.alt = nomeDe(f, e.nome) ? alturaDe(f) : -1;
        if (e.alt < 0) return false;
        e.topo = *(int*)(f + g_forma.topo);
        l.rolou = *(int*)(f + g_forma.rolou);
        l.efeitos.push_back(std::move(e));
    }
    return true;
}

// Posição e tamanho da lista, na janela dela.
inline bool lugarDe(void* sub, const RECT& cli, RECT& r) {
    float f[4];
    if (g_forma.lugar) {
        int x[4] = {};
        g_forma.lugar(sub, x);
        for (int i = 0; i < 4; i++) f[i] = (float)x[i];
    } else {
        void** q = (void**)((char*)sub + 0x40);
        if (!legivel(q, 8) || !legivel((char*)*q + lugar::kAntes, 16)) return false;
        memcpy(f, (char*)*q + lugar::kAntes, 16);
    }
    for (float v : f) if (!std::isfinite(v) || v < 0 || v > 20000 || std::fabs(v - std::round(v)) > .51f) return false;
    if (f[2] < 60 || f[3] < 60 || f[0] + f[2] > cli.right + 2 || f[1] + f[3] > cli.bottom + 2) return false;
    r = {(LONG)f[0], (LONG)f[1], (LONG)(f[0] + f[2]), (LONG)(f[1] + f[3])};
    return true;
}
}  // namespace lista
