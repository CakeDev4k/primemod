// "Animar texto" no botão direito do clipe da timeline, e "Animar" na linha do Text do Effect Controls (botao.h): os
// presets do efeito Text Motion (efeitos/texto).
//
// Só abre o menu e deixa um arquivo de pedido; quem põe o efeito e os keyframes é o agente (agente.js), pela
// API de script. O pedido é "entra 3", "sai 3", "continuo 21", "quique 26" ou "tirar": o número é o lugar do preset em presets.js.
#include <windhawk_utils.h>
#include "menu.h"
#include "botao.h"
#include "presets.h"
#include "previa.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

constexpr UINT kComando = 0xE500, kN = ARRAYSIZE(kPresets), kQuantos = kN * 2 + 1;  // os de entrada, os mesmos na saída, e o tirar
constexpr const wchar_t* kNome[3] = {L"Animate Text", L"Animar texto", L"Animar texto"};
constexpr const wchar_t* kBotao[3] = {L"Animate", L"Animar", L"Animar"};
constexpr const wchar_t* kPastas[4][3] = {{L"In", L"Entrada", L"Entrada"}, {L"Out", L"Saída", L"Salida"}, {L"Loop", L"Contínuo", L"Continuo"}, {L"Bounce", L"Bounce", L"Rebote"}};
constexpr const wchar_t* kTirar[3] = {L"Remove Animation", L"Tirar a animação", L"Quitar la animación"};

// O mod Menus pede daqui a miniatura de cada linha.
bool amostra(UINT comando, uint32_t* px, int w, int h, double seg, COLORREF tinta) {
    const UINT i = comando - kComando;
    return i < kN * 2 && previa::fazer(i % kN, kPresets[i % kN].pasta == 2, i >= kN, px, w, h, seg, tinta);
}
ThPrevia g_previa = {"", previa::kLarg, previa::kAlt, amostra};
void porItem(HMENU d, UINT comando, const wchar_t* nome) {
    memcpy(g_previa.marca, kThPrevia, sizeof kThPrevia);
    MENUITEMINFOW x = {.cbSize = sizeof(x), .fMask = MIIM_ID | MIIM_STRING | MIIM_DATA, .wID = comando, .dwItemData = (ULONG_PTR)&g_previa, .dwTypeData = (LPWSTR)nome};
    InsertMenuItemW(d, GetMenuItemCount(d), TRUE, &x);
}
HMENU montar() {
    HMENU s = CreatePopupMenu();
    if (!s) return nullptr;
    for (int k = 0; k < 4; k++) {
        HMENU d = CreatePopupMenu();
        if (!d) break;
        for (UINT i = 0; i < kN; i++) if (kPresets[i].pasta == (k == 1 ? 0 : k)) porItem(d, kComando + i + (k == 1 ? kN : 0), menu::nosso(kPresets[i].nomes));
        AppendMenuW(s, MF_POPUP | MF_STRING, (UINT_PTR)d, menu::nosso(kPastas[k]));
    }
    AppendMenuW(s, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(s, MF_STRING, kComando + kN * 2, menu::nosso(kTirar));
    return s;
}
bool por(HMENU m, int pos) {
    HMENU s = montar();
    if (!s) return false;
    if (InsertMenuW(m, pos, MF_BYPOSITION | MF_POPUP | MF_STRING, (UINT_PTR)s, menu::nosso(kNome))) return true;
    DestroyMenu(s);
    return false;
}
std::string pedido(UINT i) {
    if (i >= kN * 2) return "tirar";
    const UINT p = i % kN;
    return (kPresets[p].pasta == 3 ? "quique " : kPresets[p].pasta == 2 ? "continuo " : i < kN ? "entra " : "sai ") + std::to_string(p);
}
// Pelo botão, o idioma é o que o agente deixou: não há menu do Premiere de onde ler.
void abrirNoBotao(HWND dono, POINT p) {
    HMENU m = montar();
    if (!m) return;
    const UINT c = TrackPopupMenu(m, TPM_RETURNCMD | TPM_NONOTIFY, p.x, p.y, 0, dono, nullptr);
    DestroyMenu(m);
    if (c >= kComando && c < kComando + kQuantos) menu::pedir(L"texto", pedido(c - kComando));
}
template <typename F>
BOOL mostrar(HMENU m, UINT flags, HWND dono, F original) {
    return menu::mostrar(m, flags, dono, kComando, kQuantos, original, por, [](UINT i) { menu::pedir(L"texto", pedido(i)); });
}

decltype(&TrackPopupMenu) TrackPopupMenu_Original;
decltype(&TrackPopupMenuEx) TrackPopupMenuEx_Original;
BOOL WINAPI TrackPopupMenu_Hook(HMENU m, UINT f, int x, int y, int r, HWND h, const RECT* p) {
    return mostrar(m, f, h, [&](UINT g) { return TrackPopupMenu_Original(m, g, x, y, r, h, p); });
}
BOOL WINAPI TrackPopupMenuEx_Hook(HMENU m, UINT f, int x, int y, HWND h, LPTPMPARAMS p) {
    return mostrar(m, f, h, [&](UINT g) { return TrackPopupMenuEx_Original(m, g, x, y, h, p); });
}

}  // namespace

BOOL Wh_ModInit() {
    if (!menu::lerIdiomas()) { Wh_Log(L"menu do clipe não encontrado nos dicionários"); return FALSE; }
    botao::g_abrir = abrirNoBotao;
    botao::g_nome = [] { return fala::em(kBotao[0], kBotao[1], kBotao[2]); };
    if (!botao::ganchar()) Wh_Log(L"não achei a lista do Effect Controls: fica só o botão direito");
    return WindhawkUtils::SetFunctionHook(TrackPopupMenu, TrackPopupMenu_Hook, &TrackPopupMenu_Original) &&
           WindhawkUtils::SetFunctionHook(TrackPopupMenuEx, TrackPopupMenuEx_Hook, &TrackPopupMenuEx_Original);
}
void Wh_ModAfterInit() { botao::redesenhar(); }
void Wh_ModBeforeUninit() { menu::g_fim = true; botao::acabar(); }
void Wh_ModUninit() { menu::sair(!botao::g_ctl); }
