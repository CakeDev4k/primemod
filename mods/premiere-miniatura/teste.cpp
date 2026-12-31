// O que a Miniatura calcula e desenha, sem o Premiere e sem janela na tela. O tempo de cada ponto é provado no Minimapa.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)
static bool gravarBmp(const std::wstring& nome, int w, int h, DWORD cor) {
    BITMAPFILEHEADER f{0x4d42, (DWORD)(54 + w * h * 4), 0, 0, 54};
    BITMAPINFOHEADER i{sizeof i, w, -h, 1, 32, BI_RGB, 0, 0, 0, 0, 0};
    std::vector<DWORD> px((size_t)w * h, cor);
    FILE* a = _wfopen(nome.c_str(), L"wb");
    if (!a) return false;
    fwrite(&f, 14, 1, a); fwrite(&i, 40, 1, a); fwrite(px.data(), 4, px.size(), a); fclose(a);
    return true;
}
static int g_naTela = 0;  // quantas vezes uma janela do teste ficou à mostra, sem estar encoberta
static bool encoberta(HWND h) { static const auto f = (HRESULT(WINAPI*)(HWND, DWORD, PVOID, DWORD))GetProcAddress(LoadLibraryW(L"dwmapi.dll"), "DwmGetWindowAttribute"); DWORD c = 0; f(h, 14, &c, 4); return c; }
static LRESULT CALLBACK procCartao(HWND h, UINT m, WPARAM w, LPARAM l) { if (m == WM_WINDOWPOSCHANGED && IsWindowVisible(h) && !encoberta(h)) g_naTela++; return DefWindowProcW(h, m, w, l); }
// Tecla que só anda não faz ler a timeline de novo; a que edita, faz. O teclado aqui é o desta thread, não o da pessoa.
static void teclas() {
    const DWORD era = g_linha; const HWND ctl = g_ctl;
    g_linha = GetCurrentThreadId(); g_ctl = CreateWindowExW(0, L"Static", L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, nullptr, nullptr);
    auto edita = [](UINT i, WPARAM k, int com = 0) {
        BYTE e[256]{}; if (com) e[com] = 0x80; SetKeyboardState(e);
        MSG m{}; m.message = i; m.wParam = k; g_editou = false;
        entregar(&m, [](const MSG*) -> LRESULT { return 0; });
        const bool r = g_editou; e[com] = 0; SetKeyboardState(e); return r;
    };
    for (WPARAM k : {(WPARAM)VK_SHIFT, (WPARAM)VK_CONTROL, (WPARAM)VK_MENU, (WPARAM)VK_SPACE, (WPARAM)VK_LEFT, (WPARAM)VK_DOWN, (WPARAM)VK_HOME, (WPARAM)VK_NEXT, (WPARAM)'J', (WPARAM)'K', (WPARAM)'L', (WPARAM)VK_VOLUME_UP}) CONFERE(!edita(WM_KEYDOWN, k));
    CONFERE(edita(WM_KEYDOWN, 'K', VK_CONTROL)); CONFERE(edita(WM_SYSKEYDOWN, VK_LEFT, VK_MENU)); CONFERE(edita(WM_KEYDOWN, VK_DELETE)); CONFERE(edita(WM_KEYDOWN, 'Q')); CONFERE(edita(WM_COMMAND, 0));
    CONFERE(edita(WM_LBUTTONDOWN, 0)); CONFERE(!edita(WM_MOUSEWHEEL, 0));
    DestroyWindow(g_ctl); g_linha = era; g_ctl = ctl; g_editou = true;
}

int wmain(int n, wchar_t** arg) {
    teclas();
    Mapa m;
    CONFERE(lerMapa("12 25 1000 40 90000 1\n0 0 500 3\n1 400 900 -1\n-1 0 1000 2\n", m) && m.numero == 12 && m.agulha == 40 && m.zero == 90000 && m.pula && m.video.size() == 2 && m.bordas.size() == 6);
    Mapa v; CONFERE(!lerMapa("", v) && !lerMapa("12 25\n", v));
    CONFERE(relogio(0, 25) == L"00:00:00:00" && relogio(25 * 3661 + 7, 25) == L"01:01:01:07");
    { SIZE s = caber(1920, 1080, 320); CONFERE(s.cx == 320 && s.cy == 180); s = caber(1080, 1920, 320); CONFERE(s.cx == 180 && s.cy == 320); }
    // acima do mouse; perto do alto, abaixo; nas beiradas, para dentro
    const RECT tela{0, 0, 1000, 800};
    { POINT p = lugar({500, 400}, {322, 202}, tela, 14); CONFERE(p.x == 339 && p.y == 184); p = lugar({500, 60}, {322, 202}, tela, 14); CONFERE(p.y == 80); p = lugar({5, 400}, {322, 202}, tela, 14); CONFERE(p.x == 0); p = lugar({995, 400}, {322, 202}, tela, 14); CONFERE(p.x == 678); p = lugar({500, 400}, {322, 202}, tela, 14, true); CONFERE(p.y == 420); p = lugar({500, 700}, {322, 202}, tela, 14, true); CONFERE(p.y == 484); }
    // a imagem, na proporção dela, com o rodapé
    wchar_t t[600]; GetTempPathW(600, t);
    const std::wstring a = std::wstring(t) + L"th-miniatura-" + std::to_wstring(GetCurrentProcessId()) + L".bmp";
    CONFERE(gravarBmp(a, 640, 360, 0x00c83232));
    // Um ponto da imagem pronta: a cor já vem multiplicada pela transparência.
    SIZE s{}; int folga = 0;
    auto monta = [&](const Estilo& k, const std::wstring& texto, float e = 1) { std::vector<DWORD> r; HBITMAP b = montar(a, (int)(320 * e), e, texto, k, s, folga); if (b) { DIBSECTION d; GetObjectW(b, sizeof d, &d); r.assign((DWORD*)d.dsBm.bmBits, (DWORD*)d.dsBm.bmBits + s.cx * s.cy); DeleteObject(b); } return r; };
    Estilo k; k.sombra = 0; k.moldura = 0; k.cantos = 0; k.relogio = kSemRelogio;
    auto px = monta(k, L"");
    CONFERE(px.size() == 320 * 180 && folga == 0 && px[90 * 320 + 160] == 0xffc83232 && px[0] >> 24 == 255);  // tudo em 0: só a imagem, reta
    k.cantos = 20; px = monta(k, L"");
    CONFERE(px[0] == 0 && px[319] == 0 && px[179 * 320] == 0 && px[179 * 320 + 319] == 0 && px[160] >> 24 == 255);
    { int meios = 0; for (int x = 0; x < 20; x++) meios += (px[2 * 320 + x] >> 24) % 255 != 0; CONFERE(meios > 0); }  // o canto é liso, não em degraus
    k.moldura = 6; k.cor = RGB(255, 0, 0); px = monta(k, L"");
    CONFERE(s.cx == 332 && s.cy == 192 && px[3 * 332 + 166] == 0xffff0000 && px[96 * 332 + 166] == 0xffc83232);
    k.sombra = 100; px = monta(k, L"");
    CONFERE(folga == 22 && s.cx == 376 && px[0] >> 24 < 12);
    { const int perto = px[(s.cy - folga + 2) * s.cx + 188] >> 24, longe = px[(s.cy - 4) * s.cx + 188] >> 24; CONFERE(perto > 60 && perto > longe * 2 && perto < 230); k.sombra = 30; CONFERE((int)(monta(k, L"")[(s.cy - folga + 2) * s.cx + 188] >> 24) < perto); }
    // O tempo: sobre a imagem não muda o tamanho; embaixo abre uma faixa, com letra escura em moldura clara.
    k = {}; k.sombra = 0; k.cor = RGB(255, 255, 255); auto sem = (k.relogio = kSemRelogio, monta(k, L"00:00:01:00")); const SIZE era = s;
    k.relogio = kDentro; CONFERE(monta(k, L"00:00:01:00") != sem && s.cy == era.cy);
    k.relogio = kEmbaixo; px = monta(k, L"00:00:01:00"); CONFERE(s.cy == era.cy + 22);
    { int escuros = 0; for (int y = s.cy - 22; y < s.cy; y++) for (int x = 100; x < 230; x++) escuros += (px[y * s.cx + x] & 255) < 120; CONFERE(escuros > 60); }
    CONFERE(monta({}, L"", 2).size() && s.cx == 640 + 16 + 88 && folga == 44);
    // O clipe do ponto: só o da faixa certa, e o nome pode ter barra e acento.
    {
        std::string arq; std::wstring tempo; Info i;
        const std::string t = "7 miniatura-quadro-1-0.jpg\n00:00:37:00\n0|a|b|c|fundo.png\n2|00:00:36:10|00:00:39:16|00:00:03:07|C\xc3\xa9u|2\n";
        CONFERE(lerPronta(t, 7, true, 2, arq, tempo, i) && arq == "miniatura-quadro-1-0.jpg" && tempo == L"00:00:37:00" && i.nome == L"C\u00e9u|2" && i.ini == L"00:00:36:10" && i.dura == L"00:00:03:07");
        i = {}; CONFERE(lerPronta(t, 7, true, 5, arq, tempo, i) && i.nome.empty()); CONFERE(lerPronta(t, 7, false, 2, arq, tempo, i) && i.nome.empty());
        CONFERE(!lerPronta(t, 8, true, 2, arq, tempo, i) && !lerPronta("7 ..\\x.jpg\n", 7, true, 2, arq, tempo, i) && !lerPronta("", 7, true, 2, arq, tempo, i));
        CONFERE(curto(L"00:00:03:07") == L"3:07" && curto(L"01:00:00:00") == L"1:00:00:00" && curto(L"00:00:00:05") == L"0:05" && curto(L"00;00;12;01") == L"12;01");
    }
    { Estilo j; j.sombra = 0; monta(j, L"x"); const int semInfo = s.cy; HBITMAP h = montar(a, 160, 1, L"x", j, s, folga, {L"Um nome de clipe comprido demais.png", L"00:00:36:10", L"00:00:39:16", L"00:00:03:07"}); CONFERE(h && s.cy == 90 + 8 + 36 && semInfo == 188); DeleteObject(h); }
    // O aviso do Premiere: só o de nome certo, pequeno e perto do mouse. Fora da tela, para não aparecer.
    {
        auto janela = [](const wchar_t* nome, int w, int h) { return CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"Static", nome, WS_POPUP | WS_VISIBLE, -20000, -20000, w, h, nullptr, nullptr, nullptr, nullptr); };
        const POINT p{-20012, -20040}, longe{-20300, -20000};
        HWND a = janela(L"OS_PopupWindow", 122, 93);
        CONFERE(acharAviso(p) == a && !acharAviso(longe));
        ShowWindow(a, SW_HIDE); CONFERE(!acharAviso(p));
        HWND b = janela(L"DroverLord - Overlay Window", 122, 93); CONFERE(acharAviso(p) == b); DestroyWindow(b);
        HWND c = janela(L"DroverLord - Overlay Window", 1500, 1000), d = janela(L"Outra", 122, 93); CONFERE(!acharAviso(p));
        // A dica do Windows, a que o Premiere 27 usa: não tem título.
        HWND e = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"tooltips_class32", L"", WS_POPUP, 0, 0, 0, 0, nullptr, nullptr, nullptr, nullptr);
        SetWindowPos(e, nullptr, -20000, -20000, 122, 93, SWP_NOACTIVATE | SWP_NOZORDER | SWP_SHOWWINDOW);
        CONFERE(e && acharAviso(p) == e && !acharAviso(longe));
        for (HWND h : {a, c, d, e}) DestroyWindow(h);
    }
    // O mouse que "saiu" por um instante não desliga a vigia; só depois de um tempo.
    {
        HWND h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"Static", L"DroverLord - TabPanel Window", WS_POPUP, -20000, -20000, 50, 50, nullptr, nullptr, nullptr, nullptr);
        { std::lock_guard t(g_trancaEstilo); g_estilo.semAviso = true; }
        g_sobre = h; vigiarAviso(); CONFERE(g_sobre == h); Sleep(100); vigiarAviso(); CONFERE(g_sobre == h);
        Sleep(3100); vigiarAviso(); CONFERE(!g_sobre);
        g_sobre = h; { std::lock_guard t(g_trancaEstilo); g_estilo.semAviso = false; } vigiarAviso(); CONFERE(!g_sobre);
        DestroyWindow(h);
    }
    // O cartão "Exported frame": o canto certo, e só quando o quadro caiu na pasta dos mods. Medido no 27.0.1.
    {
        const RECT j{0, 0, 1920, 1032}, r{1620, 872, 1920, 1012};
        CONFERE(noCanto(r, j, 1) && !noCanto({0, 872, 300, 1012}, j, 1) && !noCanto({1620, 100, 1920, 240}, j, 1) && !noCanto({900, 400, 1920, 1012}, j, 1));
        wchar_t era[600]; GetEnvironmentVariableW(L"LOCALAPPDATA", era, 600);
        const std::wstring base = std::wstring(t) + L"th-exportado-" + std::to_wstring(GetCurrentProcessId()), d = base + L"\\ThresholdMods", f = d + L"\\q.jpg";
        CreateDirectoryW(base.c_str(), nullptr); CreateDirectoryW(d.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str());
        WNDCLASSW k{}; k.lpfnWndProc = DefWindowProcW; k.lpszClassName = L"th-exportado"; RegisterClassW(&k);
        HWND pai = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"th-exportado", L"", WS_POPUP | WS_VISIBLE, -20000, -20000, 1920, 1032, nullptr, nullptr, nullptr, nullptr);
        comecar(); CONFERE(g_ctl && g_antes && g_depois);
        auto cartao = [&] { HWND h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"th-exportado", L"DroverLord - Overlay Window", WS_POPUP, -20000 + 1620, -20000 + 872, 300, 140, pai, nullptr, nullptr, nullptr); ShowWindow(h, SW_SHOWNOACTIVATE); const bool v = IsWindowVisible(h); DestroyWindow(h); return v; };
        CONFERE(cartao());  // o da pessoa fica
        CONFERE(gravarBmp(f, 4, 4, 0)); CONFERE(!cartao());
        // com a sombra do Windows, que nasce depois
        { WNDCLASSW z{}; z.style = CS_DROPSHADOW; z.lpfnWndProc = procCartao; z.lpszClassName = L"th-sombra"; RegisterClassW(&z);
          HWND h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"th-sombra", L"DroverLord - Overlay Window", WS_POPUP, -20000 + 1620, -20000 + 872, 300, 140, pai, nullptr, nullptr, nullptr);
          g_naTela = 0; ShowWindow(h, SW_SHOWNOACTIVATE); CONFERE(!g_naTela);
          for (MSG x; PeekMessageW(&x, nullptr, 0, 0, PM_REMOVE);) DispatchMessageW(&x);
          int sombras = 0; EnumThreadWindows(GetCurrentThreadId(), [](HWND s, LPARAM l) -> BOOL { wchar_t c[16] = L""; GetClassNameW(s, c, 16); if (IsWindowVisible(s) && !wcscmp(c, L"SysShadow")) ++*(int*)l; return TRUE; }, (LPARAM)&sombras);
          CONFERE(!IsWindowVisible(h) && !sombras && !encoberta(h));
          DeleteFileW(f.c_str()); ShowWindow(h, SW_SHOWNOACTIVATE); CONFERE(g_naTela && IsWindowVisible(h)); CONFERE(gravarBmp(f, 4, 4, 0)); DestroyWindow(h); }
        // nasce fora do lugar e depois vai para o canto
        { HWND h = CreateWindowExW(WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW, L"th-exportado", L"DroverLord - Overlay Window", WS_POPUP | WS_VISIBLE, -20000, -20000, 10, 10, pai, nullptr, nullptr, nullptr); CONFERE(IsWindowVisible(h)); SetWindowPos(h, nullptr, -20000 + 1620, -20000 + 872, 300, 140, SWP_NOZORDER | SWP_NOACTIVATE); CONFERE(!IsWindowVisible(h)); DestroyWindow(h); }
        SendMessageW(g_ctl, kAcabou, 0, 0); CONFERE(!g_ctl && !g_antes && !g_depois && cartao());
        DestroyWindow(pai); DeleteFileW(f.c_str()); RemoveDirectoryW(d.c_str()); RemoveDirectoryW(base.c_str()); SetEnvironmentVariableW(L"LOCALAPPDATA", era);
    }
    // Com uma foto no comando, mostra como fica: miniatura.exe <pasta> <foto>
    if (n > 2) {
        Estilo e[4]; e[1].cantos = 0; e[1].moldura = 0; e[1].relogio = kEmbaixo; e[2].cantos = 28; e[2].moldura = 8; e[2].cor = RGB(255, 255, 255); e[2].relogio = kEmbaixo; e[3].cor = RGB(217, 39, 45); e[3].cantos = 20; e[3].relogio = kSemRelogio;
        Gdiplus::Bitmap folha(800, 560, PixelFormat32bppRGB);
        { Gdiplus::Graphics g(&folha); g.Clear(Gdiplus::Color(255, 70, 70, 78));
          for (int i = 0; i < 4; i++) { HBITMAP h = montar(arg[2], 320, 1, L"00:00:07:04", e[i], s, folga, i < 3 ? Info{i ? L"fundo.png" : L"Um nome de clipe bem comprido, desses de câmera.mp4", L"00:00:36:10", L"00:00:39:16", L"00:00:03:07"} : Info{}); if (!h) break; DIBSECTION d; GetObjectW(h, sizeof d, &d); Gdiplus::Bitmap c(s.cx, s.cy, s.cx * 4, PixelFormat32bppPARGB, (BYTE*)d.dsBm.bmBits); g.DrawImage(&c, i % 2 * 400 + 12, i / 2 * 280 + 16, s.cx, s.cy); DeleteObject(h); } }
        CLSID png; CLSIDFromString(L"{557CF406-1A04-11D3-9A73-0000F81EF32E}", &png);
        folha.Save((std::wstring(arg[1]) + L"\\folha.png").c_str(), &png, nullptr);
    }
    CONFERE(DeleteFileW(a.c_str()));  // a imagem não fica presa
    CONFERE(monta(k, L"").empty());
    if (g_gdi) Gdiplus::GdiplusShutdown(g_gdi);
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
