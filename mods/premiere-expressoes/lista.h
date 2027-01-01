// As linhas do Effect Controls, lidas do Premiere enquanto ele desenha a lista: que efeito, que propriedade e onde.
//
// Mesmos campos que o Curvas usa (premiere-curvas/mod.cpp, lerForma e lerLista), que aqui servem para toda propriedade.
// O que não tiver a cara esperada faz a leitura inteira falhar: sem lista não há campo de expressão, e nada mais muda.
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

// efeito: o nome dele; vez, total: qual dos de mesmo nome. O mesmo para a propriedade: qual, iguais; indice: a ordem no efeito, que o
// script conta igual. -1: a fileira das máscaras, que não é propriedade.
struct Prop { std::string efeito, nome; int vez = 0, total = 0, qual = 0, iguais = 0, indice = 0, topo = 0, alt = 0; };
struct Lista {
    HWND pai = nullptr;
    void *este = nullptr, *vt = nullptr;
    RECT r{};
    int rolou = 0;
    std::vector<Prop> ps;
    std::vector<std::pair<int, int>> efeitos;  // topo e altura de cada um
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
// Até o 25, a primeira linha de cada efeito que aceita máscara é a fileira de desenhar máscaras, sem nome (visto no 14.9, no 24.0 e no 25.5; no 26.5 já não há). Contada
// como propriedade, o sinal saía na linha de baixo, e o clique numa caixinha, que também não tem nome no painel, abria a vizinha.
inline bool g_fileiraDeMascaras = false;
inline bool temFileira(int premiere) { return premiere < 26; }
// No Premiere feito de DLLs as funções que tocam cada campo têm nome: o lugar do campo é lido na instrução delas.
inline bool lerForma(Achar achar) {
    HMODULE efeitos = GetModuleHandleW(L"HandlerEffectControls.dll"), hsl = GetModuleHandleW(L"HSL.dll"), janelas = GetModuleHandleW(L"UIFramework.dll");
    if (!efeitos && !hsl) { g_forma.lugar = lugar::achar(achar); return true; }
    if (!efeitos || !hsl || !janelas) return false;
    auto campo = [](HMODULE m, const char* nome, std::initializer_list<int> abre, int bytes) {
        auto* p = (const unsigned char*)GetProcAddress(m, nome);
        // Dois 0xcc seguidos: a função acabou, e o que vem depois é de outra.
        for (int i = 0; p && i < 64 && (p[i] != 0xcc || p[i + 1] != 0xcc); i++) {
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
    // No 25 a DLL do painel só exporta uma função (são 198 no 24.0). A lista herda do SubView, que continua com nome, e cada função fica na
    // mesma posição nas duas tabelas. Repetida na tabela, não diz qual é.
    auto posicao = [&](const char* nome) {
        void **t = (void**)GetProcAddress(janelas, "??_7SubView@UIF@@6BCommander@1@@"), *q = (void*)GetProcAddress(janelas, nome);
        int r = -1;
        for (int i = 0; t && q && i < 60; i++) if (t[i] == q) { if (r >= 0) return -1; r = i; }
        return r;
    };
    // Lá quem percorre a lista pergunta a ela onde começa e onde acaba. O lugar dela vale se for o mesmo nas duas perguntas.
    if (const int n = f.efeitos <= 0 ? posicao("?SetBoundsSelf@SubView@UIF@@MEAAXAEBV?$RectT@H@geom@dvacore@@@Z") : -1; n >= 0) {
        auto* p = (const unsigned char*)achar("EffectControlsListView@HandlerEffectControls@@", 8, n);
        int ini = 0, fim = 0;
        for (int i = 0; p && i < 96 && !fim; i++) {
            if (p[i] == 0x48 && p[i + 1] == 0x83 && p[i + 2] == 0xe9 && p[i + 4] == 0xff && p[i + 5] == 0x15) ini = -(signed char)p[i + 3];  // sub rcx,-N ; call
            if (p[i] == 0x48 && p[i + 1] == 0x81 && p[i + 2] == 0xc1 && p[i + 7] == 0xff && p[i + 8] == 0x15) memcpy(&ini, p + i + 3, 4);     // add rcx,N ; call
            if ((p[i] & 0xfe) == 0x48 && p[i + 1] == 0x8d && (p[i + 2] & 0xf8) == 0x88 && p[i + 7] == 0xff && p[i + 8] == 0x15) memcpy(&fim, p + i + 3, 4);  // lea rcx,[lista+N] ; call
        }
        f.efeitos = ini == fim && fim > 0 && fim < 0x2000 ? fim : 0;
    }
    f.filhos = campo(hsl, "?AddItem@EffectItem@HSL@@QEAAXV?$shared_ptr@VEffectItem@HSL@@@std@@@Z", {0x48, 0x83, 0xc1}, 1);
    if (!f.filhos) f.filhos = campo(hsl, "?AddItem@EffectItem@HSL@@QEAAXV?$shared_ptr@VEffectItem@HSL@@@boost@@@Z", {0x48, 0x83, 0xc1}, 1);  // 2020
    // No 25 ela lê direto o fim e o compara com o que cabe, que vem logo depois. O começo é o vizinho de antes.
    if (const char* n = "?AddItem@EffectItem@HSL@@QEAAXV?$shared_ptr@VEffectItem@HSL@@@std@@@Z"; !f.filhos) {
        const int fim = campo(hsl, n, {0x48, 0x8b, 0x51}, 1), cabe = campo(hsl, n, {0x48, 0x3b, 0x51}, 1);
        f.filhos = fim > 8 && cabe == fim + 8 ? fim - 8 : 0;
    }
    f.topo = campo(hsl, "?Top@EffectItem@HSL@@UEBAHXZ", {0x8b, 0x41}, 1);
    f.naoVale = campo(hsl, "?IsSetAside@EffectItem@HSL@@QEBA_NXZ", {0x0f, 0xb6, 0x81}, 4);
    if (!f.naoVale) f.naoVale = campo(hsl, "?IsSetAside@EffectItem@HSL@@QEBA_NXZ", {0x0f, 0xb6, 0x41}, 1);  // no 25 o lugar cabe num byte
    f.rolou = campo(hsl, "?SetViewTopAndBottom@EffectItem@HSL@@UEAAXHH@Z", {0x89, 0x91}, 4);
    f.lugar = (decltype(f.lugar))(void*)GetProcAddress(janelas, "?GetBounds@SubView@UIF@@UEBA?AV?$RectT@H@geom@dvacore@@XZ");
    auto indice = [&](const char* classe, int base, std::initializer_list<int> onde, HMODULE m, const char* nome) {
        void* q = (void*)GetProcAddress(m, nome);
        for (int i : onde) if (q && achar(classe, base, i) == q) return i;
        return -1;
    };
    f.altura = indice("EffectItem@HSL@@", 0, {4, 3, 5, 2}, hsl, "?Height@EffectItem@HSL@@UEBAIXZ");
    f.desenha = indice("EffectControlsListView@HandlerEffectControls@@", 8, {28, 29, 27, 30, 32, 31, 33}, efeitos, "?PaintSelf@EffectControlsListView@HandlerEffectControls@@UEAAXAEAVDC@UIF@@@Z");
    // Quem não tem a própria traz ali um salto (jmp [..]) para a do SubView, que serve a todos os painéis: essa não se intercepta.
    if (const int n = f.desenha < 0 ? posicao("?PaintSelf@SubView@UIF@@MEAAXAEAVDC@2@@Z") : -1; n >= 0)
        if (auto* p = (const unsigned char*)achar("EffectControlsListView@HandlerEffectControls@@", 8, n); p && (p[0] != 0xff || p[1] != 0x25)) f.desenha = n;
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
// As propriedades de um efeito, entrando nos grupos. Contam todas, para a ordem; só as visíveis ganham lugar.
inline bool props(char* f, bool vista, int fundo, std::vector<Prop>& r) {
    std::vector<char*> l;
    if (fundo > 6 || !itens(f + g_forma.filhos, 400, l)) return false;
    const bool aberto = vista && f[g_forma.naoVale + 8];
    for (char* q : l) {
        Prop p;
        // O nome primeiro: chamar a função de um objeto que não é uma linha derrubaria o Premiere.
        const int alt = nomeDe(q, p.nome) ? alturaDe(q) : -1;
        if (alt < 0) return false;
        std::vector<char*> dentro;
        if (!itens(q + g_forma.filhos, 400, dentro)) return false;
        const bool aqui = aberto && !q[g_forma.naoVale];
        if (!dentro.empty()) { if (!props(q, aqui, fundo + 1, r)) return false; continue; }
        if (aqui) { p.topo = *(int*)(q + g_forma.topo); p.alt = alt; }
        r.push_back(p);
    }
    return true;
}
inline bool ler(void* este, Lista& l) {
    Lendo lendo;
    std::vector<char*> es;
    if (!itens((char*)este + g_forma.efeitos, 500, es)) return false;
    std::vector<std::string> nomes;
    for (char* f : es) {
        std::string nome;
        const int alt = nomeDe(f, nome) ? alturaDe(f) : -1;
        std::vector<Prop> ps;
        if (alt < 0 || !props(f, true, 0, ps)) return false;
        l.rolou = *(int*)(f + g_forma.rolou);
        const int de = *(int*)(f + g_forma.topo);
        l.efeitos.push_back({de, alt});
        // Recolhido, o efeito encolhe, e as linhas dele ficam com a posição de antes de recolher. A Velocidade do Remapeamento de tempo
        // cai assim em cima da linha de outro efeito, e o clique abriria a expressão dela.
        for (Prop& p : ps) if (p.alt > 0 && (p.topo < de || p.topo >= de + alt)) p.alt = p.topo = 0;
        const int vez = (int)std::count(nomes.begin(), nomes.end(), nome);
        nomes.push_back(nome);
        const size_t pula = g_fileiraDeMascaras && !ps.empty() && ps[0].nome.empty();
        for (size_t i = 0; i < ps.size(); i++) {
            Prop& p = ps[i];
            p.efeito = nome; p.vez = vez; p.indice = (int)i - (int)pula;
            for (size_t k = i < pula ? i : pula; k < ps.size(); k++) if (ps[k].nome == p.nome) { p.iguais++; p.qual += k < i; }
        }
        l.ps.insert(l.ps.end(), ps.begin(), ps.end());
    }
    for (Prop& p : l.ps) p.total = (int)std::count(nomes.begin(), nomes.end(), p.efeito);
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

// O trecho de tempo à vista na área dos keyframes: o primeiro ponto é o tick ini da sequência, e cada ponto vale porPx.
// Não há função com nome para isso. O Premiere guarda três números seguidos, o começo, os segundos por ponto e os ticks por
// ponto, e um confere o outro: a procura é por eles, e não por um endereço fixo (medido no 27.0.1).
constexpr double kTicks = 254016000000.0;
struct Escala { long long ini = 0; double porPx = 0; };
inline bool tres(const char* p, Escala& e) {
    const double s = *(const double*)(p + 8);
    const long long ini = *(const long long*)p, t = *(const long long*)(p + 16);
    if (!(s > 1e-6 && s < 600) || t < 1 || std::fabs(s * kTicks - (double)t) > 1.5 || ini < 0 || ini > (long long)(kTicks * 400000)) return false;
    e = {ini, s * kTicks};
    return true;
}
inline bool escala(void* este, Escala& e) {
    static int o1 = -1, o2 = 0;  // onde estava da última vez
    const char* b = (const char*)este - 8;
    if (!legivel(b, 0x400)) return false;
    if (o1 >= 0) { const char* q = *(const char* const*)(b + o1); if (legivel(q + o2, 24) && tres(q + o2, e)) return true; o1 = -1; }
    for (int i = 0; i < 0x400; i += 8) {
        const char* q = *(const char* const*)(b + i);
        if ((uintptr_t)q % 8 || !legivel(q, 0x400)) continue;
        for (int k = 0; k <= 0x400 - 24; k += 8) if (tres(q + k, e)) { o1 = i; o2 = k; return true; }
    }
    return false;
}
}  // namespace lista
