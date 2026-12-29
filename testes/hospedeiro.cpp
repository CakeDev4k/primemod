// Um "Adobe Premiere Pro.exe" 27.0.1 de mentira: uma janela, e o registro do
// usuário desviado para uma chave de teste, para não tocar no de verdade.
#include <windows.h>
#include <stdio.h>
static int g_escolha;
// No lugar do TrackPopupMenuEx do Windows, posto antes de o motor entrar. Um menu de verdade fecha
// ou perde a tecla conforme o que a pessoa faz no PC, e o teste falhava sem defeito nenhum no mod.
static BOOL WINAPI MenuFalso(HMENU u, UINT f, int, int, HWND h, LPTPMPARAMS) {
    wchar_t b[128] = L""; GetMenuStringW(u, 4, b, 128, MF_BYPOSITION);
    printf("itens %d quinto %ls\n", GetMenuItemCount(u), b); fflush(stdout);
    const UINT id = GetMenuItemID(u, g_escolha); SetLastError(0);
    if (f & TPM_RETURNCMD) return (BOOL)id;
    PostMessageW(h, WM_COMMAND, id, 0); return TRUE;
}
static bool TrocarMenu() {
    BYTE* p = (BYTE*)GetProcAddress(GetModuleHandleW(L"user32.dll"), "TrackPopupMenuEx"); DWORD v;
    BYTE s[16] = {0x48, 0xB8, 0, 0, 0, 0, 0, 0, 0, 0, 0xFF, 0xE0, 0x90, 0x90, 0x90, 0x90}; void* f = (void*)MenuFalso; memcpy(s + 2, &f, 8);
    if (!p || !VirtualProtect(p, 16, PAGE_EXECUTE_READWRITE, &v)) return false;
    memcpy(p, s, 16); VirtualProtect(p, 16, v, &v); FlushInstructionCache(GetCurrentProcess(), p, 16); return true;
}
static LRESULT CALLBACK P(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_DESTROY) PostQuitMessage(0);
    // WM_APP: abre o menu da timeline (wParam 1 = com TPM_RETURNCMD, +2 = o menu do clipe) e escolhe o item lParam sozinho.
    if (m == WM_APP) {
        g_escolha = (int)l;
        HMENU u = CreatePopupMenu();
        const wchar_t* c[] = {L"Cut", L"Copy", L"Clear", L"&Nest...", L"Rename...", L"Label"};
        const wchar_t* t[] = {L"Close Panel", L"Work Area Bar", L"Create Preset from Sequence...", L"&Reveal Sequence in Project\tX", L"Link Media...", L"Label"};
        for (int i = 0; i < 6; i++) AppendMenuW(u, MF_STRING, 100 + i, w & 2 ? c[i] : t[i]);
        int r = TrackPopupMenuEx(u, w & 1 ? TPM_RETURNCMD : 0, -2900, -2900, h, nullptr);
        printf("menu %d sobra %d\n", r, GetMenuItemCount(u)); fflush(stdout);
        DestroyMenu(u); return 0;
    }
    if (m == WM_COMMAND) { printf("comando %d\n", (int)LOWORD(w)); fflush(stdout); return 0; }
    if (m == WM_PAINT) { PAINTSTRUCT p; HDC d = BeginPaint(h, &p); RECT r; GetClientRect(h, &r); FillRect(d, &r, GetSysColorBrush(COLOR_WINDOW)); EndPaint(h, &p); return 0; }
    return DefWindowProcW(h, m, w, l);
}
int main() {
    if (!TrocarMenu()) return 1;
    HKEY k;
    RegCreateKeyW(HKEY_CURRENT_USER, L"Software\\ThresholdModsHospedeiro", &k);
    RegOverridePredefKey(HKEY_CURRENT_USER, k);
    WNDCLASSW c = {}; c.lpfnWndProc = P; c.lpszClassName = L"HospedeiroTeste"; c.hInstance = GetModuleHandleW(nullptr);
    RegisterClassW(&c);
    HWND h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, c.lpszClassName, L"teste", WS_OVERLAPPEDWINDOW, -3000, -3000, 300, 200, 0, 0, c.hInstance, 0);
    ShowWindow(h, SW_SHOWNOACTIVATE);
    SetTimer(h, 1, 15, [](HWND w, UINT, UINT_PTR, DWORD) { InvalidateRect(w, 0, TRUE); UpdateWindow(w); });
    printf("pronto %llu\n", (unsigned long long)(ULONG_PTR)h); fflush(stdout);
    CreateThread(0, 0, [](void* w) -> DWORD { int a, b; while (scanf("%d %d", &a, &b) == 2) if (a == 99) { SetErrorMode(0); __fastfail(7); } else PostMessageW((HWND)w, WM_APP, a, b); return 0; }, h, 0, 0);
    MSG m;
    while (GetMessageW(&m, 0, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
    return 0;
}
