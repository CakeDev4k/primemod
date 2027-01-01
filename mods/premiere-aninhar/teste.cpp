// A faixa do mod de aninhar embaixo de uma janela de mentira, fora da tela. Uso: aninhar.exe <pasta>
#include <windows.h>
#include <d2d1.h>
#include <dwrite.h>
#include <dwmapi.h>
#include <string>
#include <tuple>
#include <stdlib.h>
// Nada aqui pode aparecer na tela nem tirar o foco de quem usa o PC.
static BOOL falsoMonitor(HMONITOR, MONITORINFO* m) { m->rcWork = {-6000, 0, -3000, 900}; return TRUE; }
#define GetMonitorInfoW falsoMonitor
#define SetActiveWindow(h) (HWND)nullptr
#define SetFocus(h) (HWND)nullptr
#define TH_ESTADO L"Software\\ThresholdMods\\teste-aninhar"
#define TH_RAIZ TH_ESTADO L"\\"
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)
static void bombear(int ms) { ULONGLONG f = GetTickCount64() + ms; MSG m; do { while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m); Sleep(1); } while (GetTickCount64() < f); }
static void foto(const std::wstring& arq) {
    // O campo, desenhado por ele mesmo: fora da tela a foto da janela nem sempre o traz.
    bombear(60); UpdateWindow(g.h); { HDC q = GetDC(nullptr), o = CreateCompatibleDC(q); HBITMAP z = CreateCompatibleBitmap(q, 300, 30); HGDIOBJ v = SelectObject(o, z); SendMessageW(g.campo, WM_PRINT, (WPARAM)o, PRF_CLIENT | PRF_ERASEBKGND); COLORREF k = GetPixel(o, 270, 4); CONFERE(k == g_dentro); SelectObject(o, v); DeleteObject(z); DeleteDC(o); ReleaseDC(nullptr, q); }
    // A composição do Windows anda depois da pintura: sem esperar, a foto pega o campo ainda vazio.
    UpdateWindow(g.campo); GdiFlush(); DwmFlush(); DwmFlush();
    RECT r; GetClientRect(g.h, &r); HDC t = GetDC(nullptr), m = CreateCompatibleDC(t); BITMAPINFO b{}; b.bmiHeader = {sizeof(BITMAPINFOHEADER), r.right, -r.bottom, 1, 32, BI_RGB}; void* px; HBITMAP bm = CreateDIBSection(t, &b, 0, &px, nullptr, 0); SelectObject(m, bm); PrintWindow(g.h, m, PW_CLIENTONLY | 2); GdiFlush();
    FILE* f = _wfopen(arq.c_str(), L"wb"); BITMAPFILEHEADER h{0x4D42, (DWORD)(54 + r.right * r.bottom * 4), 0, 0, 54}; fwrite(&h, 14, 1, f); fwrite(&b.bmiHeader, 40, 1, f); fwrite(px, r.right * r.bottom * 4, 1, f); fclose(f); DeleteDC(m); DeleteObject(bm); ReleaseDC(nullptr, t);
}
// A janela do Premiere de mentira: Enter confirma, WM_CLOSE cancela.
static int g_ok = 0, g_cancelou = 0; static bool g_surda = false;
static LRESULT CALLBACK dela(HWND h, UINT m, WPARAM w, LPARAM l) {
    if (g_surda && (m == WM_KEYDOWN || m == WM_CLOSE)) return 0;
    if (m == WM_KEYDOWN && w == VK_RETURN) { g_ok++; DestroyWindow(h); return 0; }
    if (m == WM_CLOSE) g_cancelou++;
    return DefWindowProcW(h, m, w, l);
}
static std::string ultimo2(const std::wstring& d, const wchar_t* q) { WIN32_FIND_DATAW a; std::wstring p = d + L"\\ThresholdMods\\pedidos\\"; HANDLE h = FindFirstFileW((p + q + L"-*").c_str(), &a); if (h == INVALID_HANDLE_VALUE) return "?"; FindClose(h); DeleteFileW((p + a.cFileName).c_str()); return "sim"; }
static void fotoDe(HWND h, const std::wstring& arq) { DwmFlush(); DwmFlush(); RECT r; GetClientRect(h, &r); HDC t = GetDC(nullptr), m = CreateCompatibleDC(t); BITMAPINFO b{}; b.bmiHeader = {sizeof(BITMAPINFOHEADER), r.right, -r.bottom, 1, 32, BI_RGB}; void* px; HBITMAP bm = CreateDIBSection(t, &b, 0, &px, nullptr, 0); SelectObject(m, bm); PrintWindow(h, m, PW_CLIENTONLY | 2); GdiFlush(); FILE* f = _wfopen(arq.c_str(), L"wb"); BITMAPFILEHEADER c{0x4D42, (DWORD)(54 + r.right * r.bottom * 4), 0, 0, 54}; fwrite(&c, 14, 1, f); fwrite(&b.bmiHeader, 40, 1, f); fwrite(px, r.right * r.bottom * 4, 1, f); fclose(f); DeleteDC(m); DeleteObject(bm); ReleaseDC(nullptr, t); }
static std::string ultimo(const std::wstring& d, const wchar_t* q) { WIN32_FIND_DATAW a; std::wstring p = d + L"\\ThresholdMods\\pedidos\\"; std::string b = "?"; HANDLE h = FindFirstFileW((p + L"aninhar-" + q + L"-*").c_str(), &a); if (h == INVALID_HANDLE_VALUE) return b; ler(p + a.cFileName, b); FindClose(h); DeleteFileW((p + a.cFileName).c_str()); return b; }
static void responde(const char* t) { std::wstring f = resposta(); FILE* a = _wfopen(f.c_str(), L"wb"); fputs(t, a); fclose(a); bombear(90); }
static void clica(int p) { auto r = onde(p); SendMessageW(g.h, WM_LBUTTONDOWN, 0, MAKELPARAM(esc(r.left + 12), esc(r.top + 12))); }
static bool aperta(WPARAM t) { MSG m{g.campo, WM_KEYDOWN, t, 0, 0, {}}; mensagens(HC_ACTION, PM_REMOVE, (LPARAM)&m); bombear(30); return m.message == WM_NULL; }
// Visível para o Windows não basta: a composição pode estar escondendo a janela junto com a dona.
int wmain(int, wchar_t** v) {
    fala::g_lingua = fala::kPortugues;
    std::wstring d = v[1];
    SetEnvironmentVariableW(L"LOCALAPPDATA", d.c_str());
    RegDeleteTreeW(HKEY_CURRENT_USER, TH_ESTADO);
    // O trecho dos dicionários que o mod lê, gravado como a Adobe grava: o teste vale também onde não há Premiere, como no GitHub.
    for (auto [l, titulo, comeco, tirar] : {std::tuple{L"en_US", "Nested Sequence Name", "Nested Sequence @0", "Remove Attributes"}, {L"pt_BR", "Nome de sequência aninhada", "Sequência aninhada @0", "Remover atributos"}}) {
        const std::wstring arq = d + L"\\zdictionary_PPRO_" + l + L".dat"; FILE* a = _wfopen(arq.c_str(), L"wb");
        fprintf(a, "\xef\xbb\xbf\"$$$/=\"\r\n\"$$$/Premiere/DLG/NestedSequenceNameDialog/kResDLGNestedSequenceNameDialogTitle=%s\"\r\n\"$$$/Premiere/DLG/RemoveAttributesDialog/kResRemoveAttributesDialogTitle=%s\"\r\n\"$$$/Premiere/MZ/NestedSequenceNamePrefix=%s\"\r\n", titulo, tirar, comeco); fclose(a);
        lerIdioma(arq);
    }
    CONFERE(g_titulos[L"Nested Sequence Name"] == L"Nested Sequence " && g_titulos.size() == 2);
    // Com o Premiere instalado, os dicionários dele têm de dar o mesmo que o trecho acima.
    if (const std::wstring real = L"C:\\Program Files\\Adobe\\Adobe Premiere Pro 2027\\Dictionaries\\"; GetFileAttributesW(real.c_str()) != INVALID_FILE_ATTRIBUTES) {
        const auto titulos = g_titulos; const auto remover = g_remover; g_titulos.clear(); g_remover.clear();
        for (auto l : {L"en_US", L"pt_BR"}) lerIdioma(real + l + L"\\zdictionary_PPRO_" + l + L".dat");
        CONFERE(g_titulos == titulos && g_remover == remover);
    } else printf("sem o Premiere 2027 aqui: so o trecho guardado\n");
    WNDCLASSW c{}; c.lpfnWndProc = dela; c.lpszClassName = L"dlg"; c.hbrBackground = CreateSolidBrush(RGB(17, 25, 8)); RegisterClassW(&c);
    auto nova = [&](const wchar_t* t) { HWND h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"dlg", t, WS_POPUP, -4000, 300, 300, 134, nullptr, nullptr, nullptr, nullptr); ShowWindow(h, SW_SHOWNOACTIVATE); UpdateWindow(h); ativou(HCBT_ACTIVATE, (WPARAM)h, 0); bombear(120); return h; };
    HWND x = nova(L"Outra"); CONFERE(!g.h); DestroyWindow(x);
    // mover: confirma na do Premiere; o nome mandado é o que está à vista
    x = nova(L"Nested Sequence Name"); CONFERE(aparece(g.h)); CONFERE(g.h && !g.deixar && ultimo(d, L"abriu") == "0\tNested Sequence \t");
    RECT r; GetWindowRect(g.h, &r); CONFERE(r.right < -3000 && r.bottom - r.top > 300);
    responde("Nested Sequence 672\tPessy v2 - olhos e boca bem comprido demais.png\t"); wchar_t t[99]; GetWindowTextW(g.campo, t, 99); CONFERE(!wcscmp(t, L"Nested Sequence 672"));
    foto(d + L"\\mover.bmp");
    clica(kOk); bombear(120); CONFERE(!g.h && !IsWindow(x) && g_ok == 1 && !g_cancelou && ultimo(d, L"mover") == "0\tNested Sequence \tNested Sequence 672");
    // deixar: cancela a do Premiere, manda nome e "abrir"
    x = nova(L"Nested Sequence Name"); responde("Nested Sequence 672\tolho.png\t"); clica(kDeixar); clica(kAbrir); SetWindowTextW(g.campo, L"  Olho ção "); g.sobre = kOk; foto(d + L"\\deixar.bmp");
    CONFERE(aperta(VK_LEFT) && aperta(VK_RETURN)); bombear(120); CONFERE(!g.h && g_cancelou == 1 && g_ok == 1 && ultimo(d, L"deixar") == "1\tNested Sequence \tOlho ção");
    // lembra a escolha, mas vários clipes não deixam usar; cancelar não pede nada
    x = nova(L"Nested Sequence Name"); CONFERE(g.deixar && g.abrir); responde("Nested Sequence 673\t\tSó funciona com um clipe selecionado, como no After"); CONFERE(!g.deixar); clica(kDeixar); CONFERE(!g.deixar); foto(d + L"\\varios.bmp");
    aperta(VK_ESCAPE); bombear(120); CONFERE(!g.h && g_ok == 1 && g_cancelou == 2 && ultimo(d, L"nada") != "?" && ultimo(d, L"deixar") == "?" && ultimo(d, L"mover") == "?");
    // a do Premiere não obedece: a nossa sai da frente e ela continua lá
    g_surda = true; x = nova(L"Nested Sequence Name"); clica(kMover); clica(kOk); CONFERE(!IsWindowVisible(g.h)); { RECT q; GetWindowRect(x, &q); CONFERE(q.left < GetSystemMetrics(SM_XVIRTUALSCREEN) - 400); } bombear(2000); { RECT q; GetWindowRect(x, &q); CONFERE(aparece(x) && q.left == -4000 && q.top == 300); }
    // e se a nossa não aparecer, a do Premiere volta sozinha
    g_surda = false; DestroyWindow(x); bombear(60); x = nova(L"Nested Sequence Name"); ShowWindow(g.h, SW_HIDE); bombear(600); { RECT q; GetWindowRect(x, &q); CONFERE(!g.h && aparece(x) && q.left == -4000); } ultimo(d, L"nada"); g_surda = true; g_surda = false; DestroyWindow(x); bombear(60); CONFERE(!g.h);
    // sem tema, a cor é a da janela do Premiere, mesmo fora da tela; com tema, as da paleta
    auto poe = [](const wchar_t* c, const wchar_t* n, const wchar_t* t) { RegSetKeyValueW(HKEY_CURRENT_USER, (std::wstring(TH_RAIZ) + c).c_str(), n, REG_SZ, t, (DWORD)(wcslen(t) + 1) * 2); };
    const wchar_t *tema = L"Config\\premiere-pro-theme", *op = L"Config\\premiere-pro-theme\\Opcoes";
    x = nova(L"Nested Sequence Name"); CONFERE(g_fundo == RGB(17, 25, 8) && g_destaque == RGB(20, 115, 230)); DestroyWindow(x); bombear(60);
    poe(L"Motor", L"Paletas", (std::wstring(v[2]) + L"\\mods\\paletas.js").c_str()); poe(tema, L"Ligado", L"1");
    struct { const wchar_t* id; COLORREF f, l, d; } ps[] = {{L"onyx", RGB(9, 9, 9), RGB(230, 230, 230), RGB(20, 115, 230)}, {L"violet", RGB(18, 8, 39), RGB(226, 212, 250), RGB(109, 40, 217)}, {L"miku", RGB(10, 25, 32), RGB(221, 251, 255), RGB(99, 243, 238)}, {L"custom", RGB(12, 19, 5), RGB(233, 247, 192), RGB(255, 0, 185)}};
    poe(op, L"customTheme.panel", L"#0C1305"); poe(op, L"customTheme.base", L"#060A02"); poe(op, L"customTheme.text", L"#E9F7C0"); poe(op, L"customTheme.highlight", L"#FF00B9");
    for (auto& p : ps) { poe(op, L"palette", p.id); x = nova(L"Nested Sequence Name"); responde("Nested Sequence 672\tolho.png\t"); CONFERE(g_fundo == p.f && g_letra == p.l && g_destaque == p.d); foto(d + L"\\tema-" + p.id + L".bmp"); DestroyWindow(x); bombear(60); }
    // texto que sumiria no fundo não vale, e o destaque pode estar desligado
    poe(op, L"customTheme.text", L"#101810"); poe(op, L"highlight", L"false"); x = nova(L"Nested Sequence Name"); CONFERE(g_letra == RGB(255, 255, 255) && g_destaque == RGB(20, 115, 230)); DestroyWindow(x); bombear(60);
    // Remove Attributes: o botão mora na janela do Premiere, conta, e só pede para tirar quando há o quê
    CONFERE(g_remover.count(L"Remove Attributes") && g_remover.count(L"Remover atributos"));
    { auto abre = [&](const char* n) { HWND q = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"dlg", L"Remove Attributes", WS_POPUP | WS_CLIPCHILDREN, -4000, 300, 387, 618, nullptr, nullptr, nullptr, nullptr); ShowWindow(q, SW_SHOWNOACTIVATE); ativou(HCBT_ACTIVATE, (WPARAM)q, 0); CONFERE(g_rem.h && !g.h && ultimo2(d, L"atributos-abriu") != "?"); if (n) { FILE* a = _wfopen(respostaRemover().c_str(), L"wb"); fputs(n, a); fclose(a); } bombear(180); return q; };
      int c0 = g_cancelou; g_surda = false; x = abre("12"); RECT q; GetWindowRect(g_rem.h, &q); CONFERE(IsWindowVisible(g_rem.h) && g_rem.n == 12 && q.left == -4000 + (int)(20 * GetDpiForWindow(x) / 96. + .5) && q.bottom < 300 + 618); fotoDe(x, d + L"\\remover.bmp");
      SendMessageW(g_rem.h, WM_LBUTTONUP, 0, 0); bombear(120); CONFERE(!g_rem.h && !IsWindow(x) && g_cancelou == c0 + 1 && ultimo2(d, L"atributos-tirar") != "?");
      x = abre("0"); SendMessageW(g_rem.h, WM_LBUTTONUP, 0, 0); bombear(60); CONFERE(g_rem.h && IsWindow(x) && ultimo2(d, L"atributos-tirar") == "?"); DestroyWindow(x); bombear(40); CONFERE(!g_rem.h); }
    // desligar o mod com a janela aberta
    x = nova(L"Nested Sequence Name"); g.dela = nullptr; bombear(60); CONFERE(!g.h && IsWindow(x)); DestroyWindow(x);
    auto gdi = [] { return GetGuiResources(GetCurrentProcess(), GR_GDIOBJECTS); }; DWORD g0 = gdi(); for (int i = 0; i < 10; i++) { DestroyWindow(nova(L"Nested Sequence Name")); bombear(40); } DWORD g1 = gdi(); printf("GDI %lu -> %lu\n", g0, g1); CONFERE(g1 <= g0 + 4);
    RegDeleteTreeW(HKEY_CURRENT_USER, TH_ESTADO);
    printf(g_erros ? "%d erros\n" : "tudo certo\n", g_erros); return g_erros;
}
