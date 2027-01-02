// Curvas prontas no rodapé do Effect Controls, ao lado do tempo: aparecem quando há keyframes
// selecionados e um clique aplica. Incluído dentro do namespace de mod.cpp.
//
// O script não conta quais keyframes estão selecionados na lista do Premiere. Quem conta é a
// tela: só o selecionado é pintado com a cor de destaque, e os outros são cinza. Com um destaque também
// cinza no Tema, vale o tom exato que ele dá ao keyframe. Para aplicar,
// o próprio Premiere abre o menu do keyframe achado, e o gancho responde antes de ele aparecer.

constexpr int kRodX = 88, kRodCel = 26, kRodSeta = 18, kRodDir = 160;  // depois do tempo; à direita, os botões do Premiere e o vão de lerFundo
Tela g_rod;
HWND g_rodDica = nullptr;
std::vector<POINT> g_marcados;       // na janela do painel
std::vector<Alvo> g_rodAlvos;
std::vector<int> g_rodOrdem;         // as mais usadas na frente, na ordem da lista; depois o resto
int g_rodRola = 0, g_rodMax = 0;      // quantas passaram para a esquerda
int g_rodSobre = 0, g_rodUsa = 0;    // sob o mouse; a que está sendo aplicada

// O que o Tema faz com um azul do Premiere: o matiz do destaque, com o brilho que o azul tinha.
COLORREF tomDoTema(COLORREF destaque, COLORREF azul) {
    double alvo = brilho(azul), a = 0, b = 1;
    auto em = [&](double t) { auto f = [&](int v) { double h = v / 255.; return (int)std::lround(255 * (t <= .5 ? h * t * 2 : h + (1 - h) * (t * 2 - 1))); }; return RGB(f(GetRValue(destaque)), f(GetGValue(destaque)), f(GetBValue(destaque))); };
    for (int i = 0; i < 20; i++) { double t = (a + b) / 2; (brilho(em(t)) < alvo ? a : b) = t; }
    return em((a + b) / 2);
}
// Os tons do keyframe selecionado com o destaque do Tema: do azul de hoje e do que o 24 usava. Vazio: o azul mesmo.
std::vector<COLORREF> tonsDoTema() {
    unsigned v;
    if (swscanf(destaqueDoTema().c_str(), L"#%6x", &v) != 1) return {};
    COLORREF d = RGB(v >> 16 & 255, v >> 8 & 255, v & 255);
    return {tomDoTema(d, RGB(0x40, 0x96, 0xF3)), tomDoTema(d, RGB(0x2D, 0x8C, 0xEB))};
}

// Os losangos selecionados de uma imagem w x h, de cima para baixo. s: escala da tela.
std::vector<POINT> acharMarcados(const DWORD* px, int w, int h, double s = 1, const std::vector<COLORREF>& tons = {}) {
    std::vector<char> m(w * h);
    std::vector<int> col(w);
    for (int i = 0; i < w * h; i++) {
        int r = px[i] >> 16 & 255, g = px[i] >> 8 & 255, b = px[i] & 255;
        bool sim = std::max({r, g, b}) - std::min({r, g, b}) >= 50;
        for (COLORREF c : tons) sim |= std::abs(r - GetRValue(c)) <= 4 && std::abs(g - GetGValue(c)) <= 4 && std::abs(b - GetBValue(c)) <= 4;
        if (sim) { m[i] = 1; col[i % w]++; }
    }
    // A agulha pode ter a mesma cor e atravessar um keyframe: ela sai, e sobram as metades dele.
    for (int x = 0; x < w; x++) if (col[x] > h * .6) for (int y = 0; y < h; y++) m[y * w + x] = 0;
    std::vector<POINT> r;
    std::vector<int> fila;
    for (int i = 0; i < w * h; i++) {
        if (!m[i]) continue;
        int x0 = w, x1 = 0, y0 = h, y1 = 0;
        long long sx = 0, sy = 0;
        fila.assign(1, i);
        m[i] = 0;
        for (size_t k = 0; k < fila.size(); k++) {
            int x = fila[k] % w, y = fila[k] / w;
            x0 = std::min(x0, x); x1 = std::max(x1, x); y0 = std::min(y0, y); y1 = std::max(y1, y);
            sx += x; sy += y;
            for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
                int a = x + dx, b = y + dy;
                if (a >= 0 && b >= 0 && a < w && b < h && m[b * w + a]) { m[b * w + a] = 0; fila.push_back(b * w + a); }
            }
        }
        int l = x1 - x0 + 1, a = y1 - y0 + 1, n = (int)fila.size();
        // Ficam de fora a barra do clipe (20 de altura), os pontos do gráfico do Premiere e as linhas.
        if (l >= 3 * s && l <= 17 * s && a >= 8 * s && a <= 17 * s && n >= l * a * .3) r.push_back({(LONG)(sx / n), (LONG)(sy / n)});
    }
    return r;
}
bool graficoVisivel() { return g_aberto && g_vale; }
void olharMarcados() {
    if (nativoAndando()) return;  // no meio da troca o desenho muda sozinho
    g_marcados.clear();
    int w = g_area.right - g_area.left, h = g_area.bottom - g_area.top;
    if (!g_comRodape || !g_pai || !g_vale || graficoVisivel() || w < 1 || h < 1 || !IsWindowVisible(g_pai)) return;
    BITMAPINFO b{};
    b.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB, 0, 0, 0, 0, 0};
    void* px = nullptr;
    HDC d = GetDC(g_pai), m = CreateCompatibleDC(d);
    if (HBITMAP bm = CreateDIBSection(d, &b, DIB_RGB_COLORS, &px, nullptr, 0)) {
        HGDIOBJ era = SelectObject(m, bm);
        if (BitBlt(m, 0, 0, w, h, d, g_area.left, g_area.top, SRCCOPY)) { GdiFlush(); g_marcados = acharMarcados((DWORD*)px, w, h, GetDpiForWindow(g_pai) / 96., tonsDoTema()); }
        SelectObject(m, era);
        DeleteObject(bm);
    }
    DeleteDC(m);
    ReleaseDC(g_pai, d);
    for (auto& p : g_marcados) { p.x += g_area.left; p.y += g_area.top; }
}

const Curva& curvaDe(int id) { return id >= kSalva ? (const Curva&)g_salvas[id - kSalva] : kProntas[id - kPreset].c; }
std::wstring nomeDaCurva(int id) { return id == kMais ? fala::em(L"Curve presets", L"Presets de curva", L"Preajustes de curva") : id >= kSalva ? nomeDe(id - kSalva) : id >= kPreset ? kProntas[id - kPreset].nome() : L""; }

// Sem uso ainda, valem as primeiras desta fila: Suave, Forte, Chega macio, Sai macio…
void ordenarRodape() {
    static const int fila[] = {1, 3, 4, 5, 7, 2, 6, 8, 9, 0};
    static_assert(std::size(fila) == std::size(kProntas));
    std::vector<int> todas, melhores;
    for (int i = 0; i < (int)g_salvas.size(); i++) todas.push_back(kSalva + i);
    for (int i = 0; i < (int)std::size(kProntas); i++) todas.push_back(kPreset + i);
    melhores = todas;
    auto usos = [](int id) { auto u = g_usos.find(chaveDe(curvaDe(id))); return u == g_usos.end() ? 0 : u->second; };
    auto lugar = [](int id) { return id >= kSalva ? 100 + id - kSalva : (int)(std::find(std::begin(fila), std::end(fila), id - kPreset) - std::begin(fila)); };
    std::stable_sort(melhores.begin(), melhores.end(), [&](int a, int b) { int x = usos(a), y = usos(b); return x != y ? x > y : lugar(a) < lugar(b); });
    melhores.resize(std::min(melhores.size(), (size_t)g_quantas));
    // Mostradas na ordem de sempre: a curva não troca de lugar a cada uso.
    g_rodOrdem.clear();
    for (bool frente : {true, false}) for (int id : todas) if ((std::find(melhores.begin(), melhores.end(), id) != melhores.end()) == frente) g_rodOrdem.push_back(id);
}
void porRodape() {
    // Com o gráfico aberto a fileira dele já está à vista; o rodapé só entra quando ela não está.
    bool ha = graficoVisivel() ? selecionados() > 0 && !(g_rFaixa.bottom > g_rFaixa.top) : !g_marcados.empty();
    RECT cli{};
    if (g_pai) GetClientRect(g_pai, &cli);
    int n = (int)g_salvas.size() + (int)std::size(kProntas), cel = naTela(kRodCel), seta = naTela(kRodSeta), livre = cli.right - naTela(kRodDir) - naTela(kRodX) - seta, cabem = std::clamp(livre / cel, 0, std::min(n, g_quantas));
    if (!g_comRodape || !g_pai || !g_vale || !g_ligado || !ha || livre < 0) { if (g_rod.h) ShowWindow(g_rod.h, SW_HIDE); return; }
    if (!g_rod.h) g_rod.h = CreateWindowExW(WS_EX_NOACTIVATE, classeDe(L"ThCurvasRodape").c_str(), L"", WS_CHILD | WS_CLIPSIBLINGS, 0, 0, 10, 10, g_pai, nullptr, eu(), nullptr);
    if (!g_rod.h) return;
    // A escolha é refeita quando a barra aparece, e não a cada clique nela.
    static int eram = 0;
    if (!IsWindowVisible(g_rod.h) || (int)g_rodOrdem.size() != n || eram != g_quantas) { eram = g_quantas; g_rodRola = 0; ordenarRodape(); }
    int alto = naTela(g_baixinho ? kBaixo : 22), larg = cabem * cel + seta;
    if (!g_erro.empty()) larg = std::max(larg, std::min((int)(360 * lupa()), livre + seta));  // o aviso precisa caber
    g_rodAlvos.clear();
    g_rodMax = n - cabem;
    g_rodRola = std::clamp(g_rodRola, 0, g_rodMax);
    for (int i = 0; i < cabem; i++) { g_rodAlvos.push_back({g_rodOrdem[i + g_rodRola], {i * cel, 0, (i + 1) * cel, alto}}); }
    g_rodAlvos.push_back({kMais, {cabem * cel, 0, cabem * cel + seta, alto}});
    SetWindowPos(g_rod.h, HWND_TOP, naTela(kRodX), std::max(0L, cli.bottom - naTela(g_baixinho ? kBaixo + 1 : 31)), larg, alto, SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_SHOWWINDOW);
    if (!g_rodDica && (g_rodDica = CreateWindowExW(WS_EX_TOPMOST | WS_EX_NOACTIVATE, TOOLTIPS_CLASSW, nullptr, WS_POPUP | TTS_ALWAYSTIP | TTS_NOPREFIX, 0, 0, 0, 0, g_rod.h, nullptr, eu(), nullptr))) {
        TOOLINFOW t = {.cbSize = (UINT)TTTOOLINFOW_V1_SIZE, .uFlags = TTF_SUBCLASS | TTF_IDISHWND, .hwnd = g_rod.h, .uId = (UINT_PTR)g_rod.h, .lpszText = (LPWSTR)L""};
        SendMessageW(g_rodDica, TTM_ADDTOOLW, 0, (LPARAM)&t);
    }
    InvalidateRect(g_rod.h, nullptr, FALSE);
}

void pintarRodape() {
    Tela& t = g_rod;
    if (!recursos() || !t.abrir()) return;
    RECT c;
    GetClientRect(t.h, &c);
    t.dentro(1);  // as curvas já vêm em pontos da tela; só o recado usa a lupa
    t.rt->BeginDraw();
    t.rt->Clear(cor(g_fundo));
    bool escuro = brilho(g_fundo) < .2;
    auto claro = [&](int d) { return cor(clareia(g_fundo, escuro ? d : -d)); };
    // No rodapé baixo o desenho encolhe e desce um pixel, para ficar na altura do tempo ao lado.
    const float e = (g_baixinho ? .6f : .75f) * g_e, desce = g_baixinho ? 1.f : 0.f;
    if (!g_erro.empty() && c.right > 150) t.texto(largo(g_erro), t.dentro(lupa()), cor(RGB(255, 120, 110)), g_txt);
    else for (auto& a : g_rodAlvos) {
        bool sob = g_rodSobre == a.id, usa = g_rodUsa == a.id && nativoAndando();
        if (sob || usa) t.caixa(a.r, claro(28));
        D2D1_COLOR_F k = usa ? cor(g_destaque) : sob ? claro(210) : claro(125);
        float x = (a.r.left + a.r.right) / 2.f, y = c.bottom / 2.f + desce;
        if (a.id == kMais) { const float q = lupa(); t.linha(x - 3.5f * q, y - 2 * q, x, y + 1.5f * q, k, 1.4f * q); t.linha(x, y + 1.5f * q, x + 3.5f * q, y - 2 * q, k, 1.4f * q); continue; }
        miniatura(t, x - 20 * e, y - 11 * e, curvaDe(a.id), k, e);
    }
    if (t.rt->EndDraw() == D2DERR_RECREATE_TARGET) { t.fechar(); InvalidateRect(t.h, nullptr, FALSE); }
}

// Aplica (ou, em kMais, guarda) a curva id nos keyframes selecionados.
void usarNoRodape(int id) {
    if (graficoVisivel()) { comando(id); return; }
    if (nativoAndando() || !g_ligado) return;
    olharMarcados();
    if (g_marcados.empty()) { porRodape(); return; }
    g_erro.clear();
    g_nat = {};
    g_nat.fase = kFotografando;
    g_nat.escolheu = g_nat.rodape = true;
    g_nat.t0 = GetTickCount64();
    g_nat.salvar = id == kMais;
    if (id != kMais) { g_nat.c = curvaDe(id); usou(g_nat.c); }
    g_rodUsa = id;
    mandar("N");
    SetTimer(g_ctl, kRelogioNativo, 7000, nullptr);  // sem resposta
    repintar();
}
// A foto dos keyframes chegou: pede ao Premiere o menu do primeiro selecionado.
void chamarMenuDoKeyframe() {
    if (g_marcados.empty() || !IsWindow(g_pai)) { falhouNativo("Selecione dois keyframes da mesma propriedade"); return; }
    LPARAM l = MAKELPARAM(g_marcados[0].x, g_marcados[0].y);
    PostMessageW(g_pai, WM_RBUTTONDOWN, MK_RBUTTON, l);
    PostMessageW(g_pai, WM_RBUTTONUP, 0, l);
    SetTimer(g_ctl, kRelogioNativo, 1500, nullptr);  // o menu não veio
}
// No gancho do menu: o que responder no lugar da pessoa. Zero: nada escolhido.
UINT responderMenu(HMENU menu, HWND dono) {
    UINT parada = 0, reta = 0;
    if (!deKeyframe(menu, parada, reta)) { falhouNativo("Não deu certo. Use o botão direito no keyframe"); return 0; }
    g_nat.dono = dono; g_nat.parada = parada; g_nat.reta = reta;
    return comecarSonda();
}

LRESULT CALLBACK procRodape(HWND h, UINT m, WPARAM w, LPARAM l) {
    POINT p = {GET_X_LPARAM(l), GET_Y_LPARAM(l)};
    auto qual = [&] { for (auto& a : g_rodAlvos) if (PtInRect(&a.r, p)) return a.id; return 0; };
    switch (m) {
    case WM_PAINT: { PAINTSTRUCT ps; BeginPaint(h, &ps); pintarRodape(); EndPaint(h, &ps); return 0; }
    case WM_ERASEBKGND: return 1;
    case WM_SIZE: g_rod.tamanho(LOWORD(l), HIWORD(l)); return 0;
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_MOUSEMOVE: {
        int s = qual();
        if (s != g_rodSobre) {
            g_rodSobre = s;
            InvalidateRect(h, nullptr, FALSE);
            if (g_rodDica) {
                std::wstring n = nomeDaCurva(s);
                TOOLINFOW t = {.cbSize = (UINT)TTTOOLINFOW_V1_SIZE, .uFlags = TTF_SUBCLASS | TTF_IDISHWND, .hwnd = h, .uId = (UINT_PTR)h, .lpszText = n.data()};
                SendMessageW(g_rodDica, TTM_UPDATETIPTEXTW, 0, (LPARAM)&t);
            }
        }
        TRACKMOUSEEVENT t = {sizeof t, TME_LEAVE, h, 0};
        TrackMouseEvent(&t);
        return 0;
    }
    case WM_MOUSEWHEEL: {
        static int resto = 0;
        resto += GET_WHEEL_DELTA_WPARAM(w);
        g_rodRola = std::clamp(g_rodRola - resto / 120, 0, g_rodMax);
        resto %= 120;
        g_rodSobre = 0;
        porRodape();
        return 0;
    }
    case WM_MOUSELEAVE: g_rodSobre = 0; InvalidateRect(h, nullptr, FALSE); return 0;
    case WM_LBUTTONDOWN: {
        int id = qual();
        if (!g_erro.empty()) { g_erro.clear(); repintar(); return 0; }
        if (id == kMais) {  // todas, com as que não couberam, salvar e excluir
            MenuCurvas c(0, h, true);
            RECT r;
            GetWindowRect(h, &r);
            id = TrackPopupMenu(c.m, TPM_RETURNCMD | TPM_NONOTIFY | TPM_BOTTOMALIGN | TPM_RIGHTALIGN, r.right, r.top - 2, 0, h, nullptr);
            DestroyMenu(c.m);
        }
        if (id >= kTira) { tirarSalva(id - kTira); porRodape(); }
        else if (id) usarNoRodape(id);
        return 0;
    }
    case WM_NCDESTROY: g_rod.fechar(); g_rod.h = nullptr; g_rodSobre = 0; if (g_rodDica) { HWND d = g_rodDica; g_rodDica = nullptr; DestroyWindow(d); } break;
    }
    return DefWindowProcW(h, m, w, l);
}
