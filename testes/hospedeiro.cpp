// Um "Adobe Premiere Pro.exe" 27.0.1 de mentira: uma janela, e o registro do
// usuário desviado para uma chave de teste, para não tocar no de verdade.
#include <windows.h>
#include <stdio.h>
#ifndef MN_GETHMENU
#define MN_GETHMENU 0x01E1
#endif
static LRESULT CALLBACK P(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (m == WM_DESTROY) PostQuitMessage(0);
    // WM_APP: abre o menu da timeline (wParam 1 = com TPM_RETURNCMD, +2 = o menu do clipe) e escolhe o item lParam sozinho.
    if (m == WM_APP) {
        static LPARAM escolha; escolha = l;
        HMENU u = CreatePopupMenu();
        const wchar_t* c[] = {L"Cut", L"Copy", L"Clear", L"&Nest...", L"Rename...", L"Label"};
        const wchar_t* t[] = {L"Close Panel", L"Work Area Bar", L"Create Preset from Sequence...", L"&Reveal Sequence in Project\tX", L"Link Media...", L"Label"};
        for (int i = 0; i < 6; i++) AppendMenuW(u, MF_STRING, 100 + i, w & 2 ? c[i] : t[i]);
        SetTimer(h, 2, 150, [](HWND w, UINT, UINT_PTR id, DWORD) {
            KillTimer(w, id);
            HWND p = FindWindowW(L"#32768", nullptr); DWORD pid = 0;
            if (p) GetWindowThreadProcessId(p, &pid);
            if (pid != GetCurrentProcessId()) { EndMenu(); return; }
            HMENU u = (HMENU)SendMessageW(p, MN_GETHMENU, 0, 0); wchar_t b[128] = L"";
            GetMenuStringW(u, 4, b, 128, MF_BYPOSITION);
            printf("itens %d quinto %ls\n", GetMenuItemCount(u), b); fflush(stdout);
            PostMessageW(p, 0x01E5, escolha, 0); PostMessageW(p, WM_KEYDOWN, VK_RETURN, 0);
        });
        int r = TrackPopupMenuEx(u, w & 1 ? TPM_RETURNCMD : 0, -2900, -2900, h, nullptr);
        printf("menu %d sobra %d\n", r, GetMenuItemCount(u)); fflush(stdout);
        DestroyMenu(u); return 0;
    }
    if (m == WM_COMMAND) { printf("comando %d\n", (int)LOWORD(w)); fflush(stdout); return 0; }
    if (m == WM_PAINT) { PAINTSTRUCT p; HDC d = BeginPaint(h, &p); RECT r; GetClientRect(h, &r); FillRect(d, &r, GetSysColorBrush(COLOR_WINDOW)); EndPaint(h, &p); return 0; }
    return DefWindowProcW(h, m, w, l);
}
int main() {
    HKEY k;
    RegCreateKeyW(HKEY_CURRENT_USER, L"Software\\ThresholdModsHospedeiro", &k);
    RegOverridePredefKey(HKEY_CURRENT_USER, k);
    WNDCLASSW c = {}; c.lpfnWndProc = P; c.lpszClassName = L"HospedeiroTeste"; c.hInstance = GetModuleHandleW(nullptr);
    RegisterClassW(&c);
    HWND h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, c.lpszClassName, L"teste", WS_OVERLAPPEDWINDOW, -3000, -3000, 300, 200, 0, 0, c.hInstance, 0);
    ShowWindow(h, SW_SHOWNOACTIVATE);
    SetTimer(h, 1, 15, [](HWND w, UINT, UINT_PTR, DWORD) { InvalidateRect(w, 0, TRUE); UpdateWindow(w); });
    printf("pronto %llu\n", (unsigned long long)(ULONG_PTR)h); fflush(stdout);
    CreateThread(0, 0, [](void* w) -> DWORD { int a, b; while (scanf("%d %d", &a, &b) == 2) PostMessageW((HWND)w, WM_APP, a, b); return 0; }, h, 0, 0);
    MSG m;
    while (GetMessageW(&m, 0, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
    return 0;
}
