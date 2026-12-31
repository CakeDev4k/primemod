// "Alinhar e distribuir" no botão direito do clipe da timeline.
//
// Só acrescenta o submenu e deixa um arquivo de pedido; quem mede e move é o agente (agente.js), pela API de script.
#include <windhawk_utils.h>
#include "menu.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {

constexpr UINT kComando = 0xE7A0;
struct Acao { const char* pedido; const wchar_t* nomes[3]; };  // sem pedido: uma linha
constexpr Acao kAcoes[] = {
    {"tela", {L"Center in Frame", L"Centralizar na tela", L"Centrar en el fotograma"}},
    {nullptr, {}},
    {"esq", {L"Left", L"Esquerda", L"Izquierda"}},
    {"meio-x", {L"Horizontal Center", L"Centro na horizontal", L"Centro horizontal"}},
    {"dir", {L"Right", L"Direita", L"Derecha"}},
    {nullptr, {}},
    {"topo", {L"Top", L"Topo", L"Arriba"}},
    {"meio-y", {L"Vertical Center", L"Centro na vertical", L"Centro vertical"}},
    {"base", {L"Bottom", L"Base", L"Abajo"}},
    {nullptr, {}},
    {"espaco-x", {L"Distribute Horizontally", L"Distribuir na horizontal", L"Distribuir en horizontal"}},
    {"espaco-y", {L"Distribute Vertically", L"Distribuir na vertical", L"Distribuir en vertical"}},
};
constexpr const wchar_t* kNome[3] = {L"Align and Distribute", L"Alinhar e distribuir", L"Alinear y distribuir"};

bool por(HMENU m, int pos) {
    HMENU s = CreatePopupMenu();
    if (!s) return false;
    for (UINT i = 0; i < ARRAYSIZE(kAcoes); i++) AppendMenuW(s, kAcoes[i].pedido ? MF_STRING : MF_SEPARATOR, kAcoes[i].pedido ? kComando + i : 0, kAcoes[i].pedido ? menu::nosso(kAcoes[i].nomes) : nullptr);
    if (InsertMenuW(m, pos, MF_BYPOSITION | MF_POPUP | MF_STRING, (UINT_PTR)s, menu::nosso(kNome))) return true;
    DestroyMenu(s);
    return false;
}
template <typename F>
BOOL mostrar(HMENU m, UINT flags, HWND dono, F original) {
    return menu::mostrar(m, flags, dono, kComando, ARRAYSIZE(kAcoes), original, por, [](UINT i) { if (kAcoes[i].pedido) menu::pedir(L"alinhar", kAcoes[i].pedido); });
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
    return WindhawkUtils::SetFunctionHook(TrackPopupMenu, TrackPopupMenu_Hook, &TrackPopupMenu_Original) &&
           WindhawkUtils::SetFunctionHook(TrackPopupMenuEx, TrackPopupMenuEx_Hook, &TrackPopupMenuEx_Original);
}
void Wh_ModBeforeUninit() { menu::g_fim = true; }
void Wh_ModUninit() { menu::sair(); }
