// Que tempo está em cada ponto, em timelines sorteadas, e a faixa do minimapa numa janela que não aparece na tela.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include <objidl.h>
using std::min; using std::max;
#include <gdiplus.h>
#include <random>
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)

struct Caso { achar::Foto f; achar::Linha l; tempo::Cena c; double t0, porPx; };
// Uma timeline desenhada como a do Premiere: riscos, clipes com miniatura, linha de opacidade e agulha.
static Caso sortear(std::mt19937& g, bool comAgulha, bool claro) {
    auto r = [&](double a, double b) { return std::uniform_real_distribution<double>(a, b)(g); };
    Caso k;
    const int w = 900, h = 420, fps[] = {24, 25, 30, 50, 60};
    k.c.fps = fps[g() % 5];
    const DWORD fundo = claro ? 0xd0d0d0 : 0x12101a, traco = claro ? 0x404040 : 0x9a9a9a;
    k.f.w = w; k.f.h = h; k.f.px.assign((size_t)w * h, fundo);
    k.l.esq = 205; k.l.dir = w - 32; k.l.regua = 56; k.l.fundo = h - 28; k.l.tam = {w, h};
    auto ret = [&](int x0, int y0, int x1, int y1, DWORD c) { for (int y = y0; y < y1; y++) for (int x = std::max(k.l.esq, x0); x < std::min(k.l.dir, x1); x++) k.f.px[(size_t)y * w + x] = c; };
    const double seg[] = {.2, .5, 1, 2, 5, 10, 30, 60}, passo = r(6, 28), u = seg[g() % 8] * k.c.fps;
    k.porPx = u / passo;
    k.c.fim = r(40, 400) * u;
    k.t0 = std::max(0., r(-.05, .8) * k.c.fim);
    auto px = [&](double t) { return (int)std::lround(k.l.esq + (t - k.t0) / k.porPx); };
    for (double t = std::ceil(k.t0 / u) * u; px(t) < k.l.dir; t += u) ret(px(t), 51, px(t) + 1, 57, traco);
    for (int v = 0; v < 5; v++) for (double t = r(0, 30) * k.porPx; t < k.c.fim;) {
        const double a = std::round(t), b = std::round(t + r(20, 260) * k.porPx);
        if (b > a) {
            k.c.bordas.push_back(a); k.c.bordas.push_back(b);
            const int y = 90 + v * 44;
            ret(px(a), y, px(b), y + 40, claro ? 0x8a6fd0 : 0x74358a);
            ret(px(a) + 2, y + 2, std::min(px(b) - 1, px(a) + 40), y + 38, 0x303030 + (g() & 0x3f3f3f));
            ret(px(a), y + 14, px(b), y + 15, 0xdddddd);
        }
        t = b + (g() % 3 ? r(5, 120) * k.porPx : 0);
    }
    std::sort(k.c.bordas.begin(), k.c.bordas.end());
    if (comAgulha) { k.c.agulha = std::round(k.t0 + r(40, 600) * k.porPx); const int x = px(k.c.agulha); ret(x, 50, x + 1, h - 28, 0x4a90ff); ret(x - 4, 44, x + 5, 52, 0x4a90ff); }
    else k.c.agulha = std::round(k.t0 + 5000 * k.porPx);
    return k;
}
static void contas() {
    std::mt19937 g(7);
    int certo = 0, naoSei = 0, errado = 0, semCerto = 0, semErrado = 0;
    for (int i = 0; i < 400; i++) {
        const bool ag = i % 4 != 0;
        const Caso k = sortear(g, ag, i % 5 == 0);
        const tempo::Tempo t = tempo::ajustar(k.f, k.l, k.c);
        const bool ok = t.ok && std::abs(t.em(k.l.esq) - k.t0) < 3 * k.porPx && std::abs(t.em(k.l.dir) - (k.t0 + (k.l.dir - k.l.esq) * k.porPx)) < 3 * k.porPx;
        (ok ? certo : t.ok ? errado : naoSei)++;
        if (!ag) { semCerto += ok; semErrado += t.ok && !ok; }
    }
    printf("tempo: %d certos, %d nao sei, %d errados (sem agulha: %d de 100, %d errados)\n", certo, naoSei, errado, semCerto, semErrado);
    CONFERE(errado == 0); CONFERE(certo >= 360); CONFERE(semCerto >= 75);
    // Clipes que não são os da imagem: a resposta tem de ser "não sei".
    int inventou = 0;
    for (int i = 0; i < 200; i++) {
        Caso k = sortear(g, i % 2, false);
        const Caso outro = sortear(g, true, false);
        k.c.bordas.clear();
        for (double b : outro.c.bordas) k.c.bordas.push_back(b / outro.porPx * k.porPx);
        inventou += tempo::ajustar(k.f, k.l, k.c).ok;
    }
    printf("clipes trocados: inventou %d de 200\n", inventou);
    CONFERE(inventou <= 6);
    achar::Foto vazia; vazia.w = 900; vazia.h = 420; vazia.px.assign(900 * 420, 0);
    Caso k = sortear(g, true, false);
    CONFERE(!tempo::ajustar(vazia, k.l, k.c).ok);
}
// Algarismos de 5 por 7, como os números da régua.
static const char* kNumeros[11] = {"01110100011000110001100011000101110", "00100011000010000100001000010001110", "01110100010000100010001000100011111", "11111000100010000010000011000101110", "00010001100101010010111110001000010",
    "11111100001111000001000011000101110", "00110010001000011110100011000101110", "11111000010001000100010000100001000", "01110100011000101110100011000101110", "01110100011000101111000010001001100", "00000001000010000000001000010000000"};
static void numerar(Caso& k, DWORD cor, int risco) {
    const double u = risco * k.porPx * 5, seg = k.c.fps;  // um número a cada cinco riscos
    for (double t = std::floor(k.t0 / u) * u; k.l.esq + (t - k.t0) / k.porPx < k.l.dir + 30; t += u) {
        const int q = (int)std::lround(t), s = (int)(q / seg), f = q % k.c.fps;
        char b[16]; snprintf(b, 16, "%02d:%02d:%02d:%02d", s / 3600 % 100, s / 60 % 60, s % 60, f);
        const int x0 = (int)std::lround(k.l.esq + (t - k.t0) / k.porPx) - 32;
        for (int c = 0; b[c]; c++) for (int i = 0; i < 35; i++) {
            const int x = x0 + c * 6 + i % 5, y = 35 + i / 5;
            if (kNumeros[b[c] == ':' ? 10 : b[c] - '0'][i] == '1' && x >= k.l.esq && x < k.l.dir) k.f.px[(size_t)y * k.f.w + x] = cor;
        }
    }
}
static Caso vazia(double t0, int u, int risco, int fps) {  // só a régua: nem agulha, nem clipe
    Caso k;
    k.c.fps = fps; k.porPx = u / (double)risco; k.t0 = t0;
    k.f.w = 900; k.f.h = 420; k.f.px.assign(900 * 420, 0x12101a);
    k.l.esq = 205; k.l.dir = 868; k.l.regua = 56; k.l.fundo = 392; k.l.tam = {900, 420};
    for (double t = std::ceil(t0 / u) * u;; t += u) { const int x = (int)std::lround(205 + (t - t0) / k.porPx); if (x >= 868) break; for (int y = 51; y < 57; y++) k.f.px[(size_t)y * 900 + x] = 0x9a9a9a; }
    numerar(k, 0xb0b0b0, risco);
    return k;
}
static void rolar() {
    std::mt19937 g(11);
    int certo = 0, errado = 0, longe = 0, perto = 0;
    for (int i = 0; i < 200; i++) {
        const int fps = i % 2 ? 25 : 30, risco = 15 + g() % 12, u = (1 + g() % 3) * (i % 3 ? fps : 5);
        const double t0 = 500 * u + g() % 900, anda = (int)(g() % 1000) - 500;
        const Caso a = vazia(t0, u, risco, fps), b = vazia(t0 + anda * a.porPx, u, risco, fps);
        const RECT r = tempo::tira(a.l);
        const tempo::Tempo t = tempo::seguir(cortar(a.f, r), cortar(b.f, r), a.l, {true, 205, t0, a.porPx});
        const bool ok = t.ok && std::abs(t.em(205) - b.t0) < 2.5 * a.porPx;
        certo += ok; errado += t.ok && !ok; longe += !t.ok; perto += !ok && std::abs(anda) <= 350;
    }
    printf("rolagem: %d certas, %d erradas, %d nao sei\n", certo, errado, longe);
    CONFERE(errado == 0); CONFERE(perto == 0);  // rolou mais de meia tela de uma vez: pode não saber, nunca errar
    // Vinte rolagens seguidas: o erro não se soma.
    Caso a = vazia(9000, 25, 18, 25);
    tempo::Tempo t{true, 205, 9000, a.porPx};
    const RECT r = tempo::tira(a.l);
    for (int i = 0; i < 20; i++) { const Caso b = vazia(a.t0 + (i % 4 ? 137 : -90) * a.porPx, 25, 18, 25); t = tempo::seguir(cortar(a.f, r), cortar(b.f, r), a.l, t); a = b; }
    CONFERE(t.ok && std::abs(t.em(205) - a.t0) < 2.5 * a.porPx);
    // Outro zoom, ou longe demais: "não sei".
    const Caso z = vazia(9000, 25, 23, 25), l = vazia(90000, 25, 18, 25), o = vazia(9000, 25, 18, 25);
    CONFERE(!tempo::seguir(cortar(o.f, r), cortar(z.f, r), o.l, {true, 205, 9000, o.porPx}).ok);
    CONFERE(!tempo::seguir(cortar(o.f, r), cortar(l.f, r), o.l, {true, 205, 9000, o.porPx}).ok);
    CONFERE(!tempo::seguir({}, cortar(o.f, r), o.l, {true, 205, 9000, o.porPx}).ok);
}
// As faixas com clipe roladas para fora da tela: sobra a linha do que falta renderizar, embaixo da régua.
// Um projeto grande: milhares de cortes, e cada um repetido no áudio. Sem a agulha à vista, a conta passa por todos eles.
static void muitosCortes() {
    std::mt19937 g(11);
    int certo = 0, errado = 0;
    double pior = 0, soma = 0;
    for (int i = 0; i < 24; i++) {
        Caso k = sortear(g, false, false);
        auto r = [&](double a, double b) { return std::uniform_real_distribution<double>(a, b)(g); };
        for (int n = 0; n < 6000; n++) k.c.bordas.push_back(k.c.fim = std::round(k.c.fim + r(20, 260) * k.porPx));
        k.c.bordas.insert(k.c.bordas.end(), k.c.bordas.begin(), k.c.bordas.end());
        std::sort(k.c.bordas.begin(), k.c.bordas.end());
        LARGE_INTEGER a, b, hz; QueryPerformanceFrequency(&hz); QueryPerformanceCounter(&a);
        const tempo::Tempo t = tempo::ajustar(k.f, k.l, k.c);
        QueryPerformanceCounter(&b);
        const double ms = (b.QuadPart - a.QuadPart) * 1000. / hz.QuadPart;
        pior = std::max(pior, ms); soma += ms;
        const bool ok = t.ok && std::abs(t.em(k.l.esq) - k.t0) < 3 * k.porPx && std::abs(t.em(k.l.dir) - (k.t0 + (k.l.dir - k.l.esq) * k.porPx)) < 3 * k.porPx;
        certo += ok; errado += t.ok && !ok;
    }
    printf("milhares de cortes: %d certos de 24, %d errados, %.0f ms em media, %.0f no pior\n", certo, errado, soma / 24, pior);
    CONFERE(errado == 0); CONFERE(certo >= 22); CONFERE(soma / 24 < 100);
}
static void soBarra() {
    std::mt19937 g(5);
    int certo = 0, errado = 0;
    for (int i = 0; i < 100; i++) {
        const Caso c = sortear(g, false, false);
        Caso k = c;
        for (int y = 60; y < k.f.h; y++) for (int x = 0; x < k.f.w; x++) k.f.px[(size_t)y * k.f.w + x] = 0x12101a;
        // Toda mudança de cor cai num corte; nem todo corte muda a cor.
        std::vector<std::pair<double, double>> v;
        for (size_t n = 0; n + 1 < k.c.bordas.size(); n += 2) v.push_back({k.c.bordas[n], k.c.bordas[n + 1]});
        for (auto [a, b] : v) for (int x = std::max(k.l.esq, (int)std::lround(k.l.esq + (a - k.t0) / k.porPx)); x < std::min(k.l.dir, (int)std::lround(k.l.esq + (b - k.t0) / k.porPx)); x++) for (int y = 58; y < 60; y++) k.f.px[(size_t)y * k.f.w + x] = 0xffff00;
        const tempo::Tempo t = tempo::ajustar(k.f, k.l, k.c);
        const bool ok = t.ok && std::abs(t.em(k.l.esq) - k.t0) < 3 * k.porPx && std::abs(t.em(k.l.dir) - (k.t0 + (k.l.dir - k.l.esq) * k.porPx)) < 3 * k.porPx;
        certo += ok; errado += t.ok && !ok;
    }
    printf("so a linha de render: %d certos de 100, %d errados\n", certo, errado);
    CONFERE(errado == 0); CONFERE(certo >= 70);
}
// Fotos de verdade do 27.0.1, com zooms e lugares diferentes: a régua (30 linhas cada) e os nomes das faixas (150 colunas cada).
static achar::Foto daImagem(Gdiplus::Bitmap& b) {
    achar::Foto f;
    if (b.GetLastStatus() != Gdiplus::Ok) return f;
    f.w = b.GetWidth(); f.h = b.GetHeight(); f.px.resize((size_t)f.w * f.h);
    Gdiplus::BitmapData d; Gdiplus::Rect r(0, 0, f.w, f.h);
    b.LockBits(&r, Gdiplus::ImageLockModeRead, PixelFormat32bppRGB, &d);
    for (int y = 0; y < f.h; y++) memcpy(&f.px[(size_t)y * f.w], (char*)d.Scan0 + y * d.Stride, (size_t)f.w * 4);
    b.UnlockBits(&d);
    return f;
}
// A foto esticada: não é igual a um Premiere em 150%, mas diz se as medidas acompanham o tamanho.
static achar::Foto esticar(achar::Foto f, double vezes) {
    if (vezes == 1) return f;
    Gdiplus::Bitmap de(f.w, f.h, f.w * 4, PixelFormat32bppRGB, (BYTE*)f.px.data()), b((int)std::lround(f.w * vezes), (int)std::lround(f.h * vezes), PixelFormat32bppRGB);
    { Gdiplus::Graphics g(&b); Gdiplus::ImageAttributes k; k.SetWrapMode(Gdiplus::WrapModeTileFlipXY); g.SetPixelOffsetMode(Gdiplus::PixelOffsetModeHalf); g.SetInterpolationMode(Gdiplus::InterpolationModeHighQualityBicubic); g.DrawImage(&de, Gdiplus::Rect(0, 0, b.GetWidth(), b.GetHeight()), 0, 0, f.w, f.h, Gdiplus::UnitPixel, &k); }
    return daImagem(b);
}
static achar::Foto abrirFoto(const wchar_t* pasta, const wchar_t* nome) { Gdiplus::Bitmap b((std::wstring(pasta) + L"\\" + nome).c_str()); return daImagem(b); }
static void fotosDeVerdade(const wchar_t* pasta) {
    // O primeiro número inteiro de cada foto, em segundos, de quanto em quanto eles andam, e quantos são.
    constexpr int kFotos[20][3] = {{30, 15, 3}, {150, 15, 2}, {120, 15, 2}, {210, 5, 5}, {285, 15, 3}, {285, 15, 4}, {390, 5, 6}, {420, 5, 4}, {445, 5, 3}, {510, 5, 3}, {550, 5, 5}, {585, 15, 3}, {440, 5, 5}, {570, 5, 5}, {675, 5, 4}, {620, 5, 4}, {680, 5, 3}, {685, 5, 2}, {680, 5, 3}, {625, 5, 3}};
    // 27 faixas de vídeo e 3 de áudio, roladas; a que a divisa corta também conta.
    constexpr int kFaixas[10][2] = {{1, 10}, {6, 15}, {11, 20}, {16, 25}, {13, 22}, {18, 27}, {3, 12}, {1, 10}, {2, 11}, {7, 16}};
    const achar::Foto todas = abrirFoto(pasta, L"fotos-regua.png"), nomes = abrirFoto(pasta, L"fotos-faixas.png");
    CONFERE(todas.w == 700 && todas.h == 600 && nomes.w == 1500);
    if (g_erros) return;
    for (double e : {1., 1.25, 1.5, 2.}) {
        const int regua = (int)std::lround(28.5 * e - .5);
        achar::Linha l; l.e = (float)e; l.esq = (int)(204 * e); l.dir = (int)(668 * e); l.regua = regua; l.tam = {(LONG)(700 * e), (LONG)(30 * e)};
        int certas = 0, erradas = 0, trocas = 0, inventou = 0, riscadas = 0;
        for (int i = 0; i < 20; i++) {
            const achar::Foto f = esticar(cortar(todas, {0, i * 30, 700, (i + 1) * 30}), e);
            const auto n = letras::regua(f, regua, l.esq, l.dir, e);
            bool ok = (int)n.size() == kFotos[i][2];
            for (size_t k = 0; k < n.size(); k++) if (n[k].v[0] * 3600 + n[k].v[1] * 60 + n[k].v[2] != kFotos[i][0] + (int)k * kFotos[i][1] || n[k].v[3]) ok = false;
            const tempo::Tempo t = tempo::pelosNumeros(f, regua, l, {{}, -1, 0, 25});
            if (ok && t.ok) for (const auto& k : n) if (std::abs(t.em(k.x - 2 * e) - (k.v[1] * 60 + k.v[2]) * 25) > 2.5 * e * t.porPx) ok = false;
            certas += ok && t.ok; erradas += t.ok && !ok;
            // Um algarismo trocado por outro do mesmo número: a resposta tem de ser a certa ou "não sei". Só escapa com dois
            // números na régua, e quando o trocado também faria um passo redondo.
            constexpr double kCasa[8] = {0, 6, 14.75, 20.75, 29.5, 35.5, 44.5, 50.5};
            if (e == 1) for (const auto& k : n) for (int de = 0; de < 8; de++) for (int em = 0; em < 8; em++) {
                const int d[8] = {k.v[0] / 10, k.v[0] % 10, k.v[1] / 10, k.v[1] % 10, k.v[2] / 10, k.v[2] % 10, k.v[3] / 10, k.v[3] % 10};
                if (d[de] == d[em]) continue;
                achar::Foto m = f;
                for (int y = 0; y < 16; y++) for (int x = 0; x < 6; x++) m.px[(size_t)y * f.w + (int)(k.x - 28 + kCasa[em]) + x] = f.em((int)(k.x - 28 + kCasa[de]) + x, y);
                const tempo::Tempo q = tempo::pelosNumeros(m, regua, l, {{}, -1, 0, 25});
                trocas++; inventou += q.ok && std::abs(q.em(l.esq) - t.em(l.esq)) > 3 * t.porPx;
            }
            // Até o 24 uma linha cinza segue o mouse e passa por cima de um número. Sobrando dois vizinhos, a resposta continua a mesma.
            if (e == 1) for (size_t k = 0; k < n.size(); k++) {
                achar::Foto m = f;
                for (int y = 0; y < regua; y++) m.px[(size_t)y * f.w + (int)n[k].x + 12] = 0x707070;
                const tempo::Tempo q = tempo::pelosNumeros(m, regua, l, {{}, -1, 0, 25});
                riscadas++; CONFERE(!q.ok || std::abs(q.em(l.esq) - t.em(l.esq)) < 3 * t.porPx);
                if (n.size() > 3 || (n.size() == 3 && k != 1)) CONFERE(q.ok);
            }
        }
        // Timeline estreita: só um número cabe inteiro, e o cortado na beirada diz o zoom. Certo ou "não sei", nunca outro.
        int umSo = 0, umSoCertos = 0, umSoErrados = 0;
        for (int i = 0; i < 20; i++) {
            const achar::Foto f = esticar(cortar(todas, {0, i * 30, 700, (i + 1) * 30}), e);
            const tempo::Tempo t = tempo::pelosNumeros(f, regua, l, {{}, -1, 0, 25});
            for (int de = 204; t.ok && de < 500; de += 23) for (int larg = 130; larg < 300; larg += 17) {
                // O painel inteiro, estreito: o cabeçalho das faixas, o pedaço da régua que cabe e a rolagem.
                const int x0 = (int)(de * e), n = (int)(std::min(larg, 668 - de) * e);
                achar::Linha m = l; m.dir = m.esq + n; m.tam.cx = m.dir + (LONG)(32 * e);
                achar::Foto g; g.w = m.tam.cx; g.h = f.h; g.px.assign((size_t)g.w * g.h, 0x141414);
                for (int y = 0; y < g.h; y++) for (int x = 0; x < n; x++) g.px[(size_t)y * g.w + m.esq + x] = f.em(x0 + x, y);
                if (letras::regua(g, regua, m.esq, m.dir, e).size() != 1) continue;
                const tempo::Tempo q = tempo::pelosNumeros(g, regua, m, {{}, -1, 0, 25});
                umSo++; if (!q.ok) continue;
                (std::abs(q.em(m.esq) - t.em(x0)) < 3 * t.porPx && std::abs(q.porPx / t.porPx - 1) < .02 ? umSoCertos : umSoErrados)++;
            }
        }
        printf("um numero so a %d%%: %d certos e %d errados de %d\n", (int)(e * 100), umSoCertos, umSoErrados, umSo);
        CONFERE(umSoErrados == 0);
        // Num terço dos casos o vizinho nem aparece. A 125% e 150% a foto esticada borra os riscos da régua, que o Premiere desenha nítidos.
        if (e == 1 || e == 2) CONFERE(umSoCertos > 400);
        int faixas = 0, faixasErradas = 0;
        achar::g_medida = 0;
        for (int i = 0; i < 10; i++) {
            achar::Linha v = l; v.regua = (int)(56 * e); v.fundo = (int)(nomes.h * e);
            const letras::Faixas k = letras::faixas(esticar(cortar(nomes, {i * 150, 0, (i + 1) * 150, nomes.h}), e), v);
            const bool ok = k.ok && k.vDe == kFaixas[i][0] && k.vAte == kFaixas[i][1] && k.aDe == 1 && k.aAte == 3;
            faixas += ok; faixasErradas += k.ok && !ok;
        }
        printf("fotos a %d%%: %d reguas certas de 20, %d erradas, %d nomes certos de 10, %d errados\n", (int)(e * 100), certas, erradas, faixas, faixasErradas);
        if (trocas) printf("algarismo trocado: %d vezes, %d erradas; numero riscado: %d vezes\n", trocas, inventou, riscadas);
        CONFERE(erradas == 0); CONFERE(inventou <= 5); CONFERE(faixasErradas == 0);
        if (e == 1) { CONFERE(certas == 20); CONFERE(faixas == 10); }
    }
    // Outras taxas e zooms: um número só na régua, quadros soltos, e ponto e vírgula no drop frame.
    struct Taxa { int fps; bool pula; double esq, porPx; };
    constexpr int kTantas = 9;
    constexpr Taxa kTaxas[kTantas] = {{25, false, 41.38, 12.5 / 29}, {25, false, 42.38, 1 / 13.92}, {24, false, 3.94, 12 / 27.}, {24, false, 5.26, 1 / 25.51}, {30, true, 0, 16 / 8.16}, {30, true, 6.06, 2 / 4.96}, {25, false, 13, 500 / 22.07}, {25, false, 13, 500 / 15.07}, {24, false, 0, 480 / 1.001 / 18.07}};
    const achar::Foto taxas = abrirFoto(pasta, L"fotos-taxas.png");
    achar::Linha l; l.esq = 204; l.dir = 668; l.regua = 28; l.tam = {700, 30};
    for (int i = 0; i < kTantas; i++) {
        const tempo::Tempo t = tempo::pelosNumeros(cortar(taxas, {0, i * 30, 700, (i + 1) * 30}), 28, l, {{}, -1, 0, kTaxas[i].fps, 0, {}, kTaxas[i].pula});
        const bool ok = t.ok && std::abs(t.porPx / kTaxas[i].porPx - 1) < .01 && std::abs(t.em(204) - kTaxas[i].esq) < 3 * t.porPx;
        if (!ok) printf("taxa %d: %d %f %f\n", i, t.ok, t.em(204), t.porPx);
        CONFERE(ok);
        // As mesmas taxas numa timeline estreita: certo ou "não sei".
        const achar::Foto f = cortar(taxas, {0, i * 30, 700, (i + 1) * 30});
        for (int de = 204; de < 500; de += 7) for (int larg = 130; larg < 460; larg += 13) {
            achar::Linha m = l; const int n = std::min(larg, 668 - de); m.dir = m.esq + n; m.tam.cx = m.dir + 32;
            achar::Foto g; g.w = m.tam.cx; g.h = f.h; g.px.assign((size_t)g.w * g.h, 0x141414);
            for (int y = 0; y < g.h; y++) for (int x = 0; x < n; x++) g.px[(size_t)y * g.w + m.esq + x] = f.em(de + x, y);
            const tempo::Tempo q = tempo::pelosNumeros(g, 28, m, {{}, -1, 0, kTaxas[i].fps, 0, {}, kTaxas[i].pula});
            if (q.ok && (std::abs(q.em(m.esq) - t.em(de)) > 3 * t.porPx || std::abs(q.porPx / t.porPx - 1) > .02)) { printf("taxa %d estreita: de %d larg %d deu %f em vez de %f\n", i, de, larg, q.porPx, t.porPx); CONFERE(false); }
        }
    }
    CONFERE(tempo::naBatida(7192, 7193) && tempo::naBatida(12 * 7200 / 1.001, 7193) && !tempo::naBatida(7192 + 240, 7193) && tempo::naBatida(3750, 375) && !tempo::naBatida(3875, 375) && !tempo::naBatida(10, 0));
    // Um número só, com o zoom de antes: vale com a mesma distância entre os riscos, e só com ela.
    const achar::Foto so = cortar(taxas, {0, 0, 700, 30});
    const tempo::Tempo antes = tempo::pelosNumeros(so, 28, l, {{}, -1, 0, 25});
    CONFERE(antes.passo > 28.5 && antes.passo < 29.5 && std::abs(antes.vao - 10 * antes.passo) < 1);
    CONFERE(tempo::pelosNumeros(so, 28, l, {{}, -1, 0, 50, 0, antes}).ok && !tempo::pelosNumeros(so, 28, l, {{}, -1, 0, 50}).ok);
    { tempo::Tempo outro = antes; outro.passo *= 1.05; CONFERE(!tempo::pelosNumeros(so, 28, l, {{}, -1, 0, 50, 0, outro}).ok); outro = antes; outro.vao = 60; CONFERE(!tempo::pelosNumeros(so, 28, l, {{}, -1, 0, 50, 0, outro}).ok); }
    // O começo da sequência e o "drop frame" entram na conta.
    CONFERE(tempo::quadroDe({1, 0, 10, 5}, {{}, -1, 0, 25, 90000}) == 255);
    CONFERE(tempo::quadroDe({0, 1, 0, 2}, {{}, -1, 0, 30, 0, {}, true}) == 1800 && tempo::quadroDe({0, 10, 0, 0}, {{}, -1, 0, 30, 0, {}, true}) == 17982);
    CONFERE(std::isnan(tempo::quadroDe({0, 0, 0, 25}, {{}, -1, 0, 25})) && std::isnan(tempo::quadroDe({0, 0, 61, 0}, {{}, -1, 0, 25})));
}
// As faixas à vista contra as que o mapa tem: V1 a V4 e A1 a A2, em 26 pontos.
static void alturasDaArea() {
    const Mapa era = g_mapa;
    g_mapa.video = 4; g_mapa.som = 2;
    auto da = [](letras::Faixas f) { g_faixas = f; std::vector<int> r; for (const Pedaco& p : alturas(26)) { r.push_back(p.y0); r.push_back(p.y1); } return r; };
    using V = std::vector<int>;
    CONFERE((da({}) == V{0, 26}));                       // não se sabe: o mapa todo, como antes
    CONFERE((da({true, 1, 9, 1, 3}) == V{0, 26}));       // tudo à vista
    CONFERE((da({true, 1, 2, 1, 1}) == V{9, 21}));       // V2, V1 e A1, num pedaço só
    CONFERE((da({true, 3, 4, 2, 2}) == V{0, 9, 21, 26})); // sem V1, V2 e A1 no meio
    CONFERE((da({true, 7, 16, 1, 3}) == V{0, 3, 17, 26})); // as de vídeo estão todas abaixo: um fio em cima
    CONFERE((da({true, 1, 4, 5, 6}) == V{0, 17, 23, 26})); // o som está todo acima: um fio embaixo
    CONFERE((da({true, 0, 0, 1, 2}) == V{17, 26}));      // só áudio na tela
    g_mapa = era; g_faixas = {};
}
static std::vector<int> g_rodas;
static std::vector<std::wstring> pedidos() {
    std::vector<std::wstring> r;
    const std::wstring d = dados() + L"\\pedidos\\";
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((d + L"*-*").c_str(), &a);
    if (h != INVALID_HANDLE_VALUE) {
        do {
            r.push_back(a.cFileName);
            DeleteFileW((d + a.cFileName).c_str());
        } while (FindNextFileW(h, &a));
        FindClose(h);
    }
    return r;
}
// O lugar que a mão pede agora: "750 fim".
static std::string alvo() {
    FILE* f = _wfopen((dados() + L"\\minimapa-alvo-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str(), L"rb");
    if (!f) return "";
    char b[64]{}; fread(b, 1, 63, f); fclose(f);
    const std::string s = b;
    return s.substr(s.find(' ') + 1, s.find('\n') - s.find(' ') - 1);
}
// A agulha entre uma leitura e outra: 25 quadros por segundo, 400 pontos para 1000 quadros.
static void movimento() {
    g_mapa.agulha = 0;
    CONFERE(ritmoDe(0, 0, 7.5, 300) == 1 && ritmoDe(0, 0, 15, 300) == 2 && ritmoDe(100, 0, 92.5, 300) == -1);
    CONFERE(ritmoDe(5, 0, 5, 300) == 0 && ritmoDe(0, 0, 400, 300) == 0 && ritmoDe(0, 0, 4, 300) == 0 && ritmoDe(0, 0, 500, 20000) == 0);  // parada, pulo, mão devagar, leitura velha
    g_lida = {100, 1000, 1}; g_agulhaVista = 100; g_quando = 1000;
    CONFERE(agulhaAgora(1000) == 100 && agulhaAgora(1400) == 110 && agulhaAgora(9000) == 117.5);  // a leitura atrasou: espera, não corre
    // Tocando, leitura de 300 em 300 ms com erro de um quadro: anda sempre para a frente, em passos parecidos, e nunca longe.
    double pior = 0, passoMaior = 0, antes = 100; bool volta = false;
    for (int ms = 15; ms <= 3000; ms += 15) {
        if (ms % 300 == 0) { const double q = 100 + ms * .025 + (ms / 300 % 2 ? .5 : -.5), h = 1000 + ms; g_lida = {q, h, ritmoDe(g_lida.q, g_lida.hora, q, h)}; g_mapa.agulha = q; }
        animar(1000 + ms);
        volta |= g_agulhaVista < antes - 1e-9; passoMaior = std::max(passoMaior, g_agulhaVista - antes); antes = g_agulhaVista;
        if (ms > 300) pior = std::max(pior, std::abs(g_agulhaVista - (100 + ms * .025)));
    }
    CONFERE(!volta && passoMaior < 1 && pior < 2.5);
    // Parou: chega ao lugar e a animação acaba.
    g_lida = {175, 4300, 0}; g_mapa.agulha = 175; int n = 0; while (animar(4300 + 15 * ++n) && n < 100) {} CONFERE(n < 40 && g_agulhaVista == 175);
    // Pulo da agulha: desliza até lá, e assenta em menos de meio segundo.
    g_lida = {900, 6000, 0}; g_mapa.agulha = 900; g_quando = 6000; animar(6015); CONFERE(g_agulhaVista > 200 && g_agulhaVista < 800);
    for (n = 1; animar(6015 + 15 * n) && n < 100; n++) {} CONFERE(n < 33 && g_agulhaVista == 900);
    // A área também desliza, e o que ela é de verdade não muda por isso.
    g_vista = {true, 0, 250, 2.5}; g_areaDe = -1; animar(7000); g_vista.t0 = 500; animar(7015);
    int x0, x1; CONFERE(g_areaDe > 250 && g_areaDe < 500 && areaDe(400, x0, x1) && x0 == 200 && areaDe(400, x0, x1, true) && x0 > 100 && x0 < 200);
    for (n = 1; animar(7015 + 15 * n) && n < 100; n++) {} CONFERE(g_areaDe == 500);
    g_vista = {}; g_areaDe = g_agulhaVista = -1; g_lida = {}; g_mapa.agulha = 0;
}
static LRESULT CALLBACK deBaixo(HWND h, UINT m, WPARAM w, LPARAM l) { if (m == WM_MOUSEWHEEL) { g_rodas.push_back(GET_WHEEL_DELTA_WPARAM(w)); ReleaseCapture(); return 0;  /* como o Premiere */ } return DefWindowProcW(h, m, w, l); }

// Tecla que só anda não faz ler a timeline de novo; a que edita, faz. O teclado aqui é o desta thread, não o da pessoa.
static void teclas() {
    const DWORD era = g_linha; const HWND ctl = g_ctl;
    g_linha = GetCurrentThreadId(); g_ctl = CreateWindowExW(0, L"Static", L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, nullptr, nullptr);
    auto edita = [](UINT i, WPARAM k, int com = 0) {
        BYTE e[256]{}; if (com) e[com] = 0x80; SetKeyboardState(e);
        MSG m{}; m.message = i; m.wParam = k; g_editou = 0;
        entregar(&m, [](const MSG*) -> LRESULT { return 0; });
        const bool r = g_editou != 0; e[com] = 0; SetKeyboardState(e); return r;
    };
    for (WPARAM k : {(WPARAM)VK_SHIFT, (WPARAM)VK_CONTROL, (WPARAM)VK_MENU, (WPARAM)VK_SPACE, (WPARAM)VK_LEFT, (WPARAM)VK_DOWN, (WPARAM)VK_HOME, (WPARAM)VK_NEXT, (WPARAM)'J', (WPARAM)'K', (WPARAM)'L', (WPARAM)VK_VOLUME_UP}) CONFERE(!edita(WM_KEYDOWN, k));
    CONFERE(edita(WM_KEYDOWN, 'K', VK_CONTROL)); CONFERE(edita(WM_SYSKEYDOWN, VK_LEFT, VK_MENU)); CONFERE(edita(WM_KEYDOWN, VK_DELETE)); CONFERE(edita(WM_KEYDOWN, 'Q')); CONFERE(edita(WM_COMMAND, 0));
    CONFERE(!edita(WM_KEYUP, VK_SPACE)); CONFERE(edita(WM_KEYUP, VK_DELETE)); CONFERE(edita(WM_LBUTTONUP, 0));
    DestroyWindow(g_ctl); g_linha = era; g_ctl = ctl; g_editou = 0;
}

int wmain(int, wchar_t** argumentos) {
    setvbuf(stdout, nullptr, _IONBF, 0);
    Gdiplus::GdiplusStartupInput gi; ULONG_PTR gk; Gdiplus::GdiplusStartup(&gk, &gi, nullptr);
    fotosDeVerdade(argumentos[2]); teclas(); contas(); muitosCortes(); rolar(); soBarra(); alturasDaArea();
    wchar_t t[600]; GetTempPathW(600, t);
    const std::wstring base = std::wstring(t) + L"th-minimapa-" + std::to_wstring(GetCurrentProcessId());
    CreateDirectoryW(base.c_str(), nullptr); SetEnvironmentVariableW(L"LOCALAPPDATA", base.c_str()); CreateDirectoryW(dados().c_str(), nullptr);

    Mapa m;
    CONFERE(lerMapa("3 25 1000 90000 1\n0 0 500 3\n1 400 900 -1\n-1 0 1200 2\n0 7 7 1\n", m) && m.versao == 3 && m.zero == 90000 && m.pula && m.clipes.size() == 3 && m.video == 2 && m.som == 1 && m.fim == 1200 && std::is_sorted(m.bordas.begin(), m.bordas.end()));
    CONFERE(!lerMapa("", m) && m.clipes.size() == 3);
    CONFERE(lerMapa("4 0 0 0 0\n", m) && m.clipes.empty());

    // o arquivo só conta quando muda
    const std::wstring arq = dados() + L"\\minimapa-" + std::to_wstring(GetCurrentProcessId()) + L".txt";
    { FILE* f = _wfopen(arq.c_str(), L"wb"); fputs("1 25 1000 0 0\n0 0 500 3\n1 500 1000 5\n-1 0 1000 2\n", f); fclose(f); }
    FILETIME v{}; std::string s;
    CONFERE(lerNovo(L"minimapa-", v, s) && lerMapa(s, g_mapa) && !lerNovo(L"minimapa-", v, s));

    // a pintura: V2 em cima, V1, e a A1 embaixo; a agulha por cima
    HDC tela = GetDC(nullptr), d = CreateCompatibleDC(tela);
    HBITMAP b = CreateCompatibleBitmap(tela, 400, 20); SelectObject(d, b);
    g_mapa.agulha = 750; pintar(d, {0, 0, 400, 20});
    CONFERE(GetPixel(d, 100, 10) == mistura(g_fundo, kCores[3], .85) && GetPixel(d, 250, 3) == mistura(g_fundo, kCores[5], .85) && GetPixel(d, 100, 16) == mistura(g_fundo, kCores[2], .6));
    CONFERE(GetPixel(d, 100, 3) == mistura(g_fundo, RGB(255, 255, 255), .07) && GetPixel(d, 300, 10) == RGB(255, 255, 255));
    // o trecho à vista
    g_lugar.esq = 0; g_lugar.dir = 100; g_vista = {true, 0, 250, 5}; const COLORREF semArea = GetPixel(d, 170, 5); pintar(d, {0, 0, 400, 20});
    CONFERE(GetPixel(d, 170, 5) != semArea && GetPixel(d, 50, 5) == GetPixel(d, 60, 5) && GetPixel(d, 50, 5) == semArea);  // cheia e translúcida, só dentro dela
    CONFERE(GetPixel(d, 200, 0) == mistura(g_fundo, RGB(255, 255, 255), .8) && GetPixel(d, 50, 0) != GetPixel(d, 200, 0)); g_vista = {};
    // o desenho guardado só é refeito quando os clipes mudam
    g_clipes.px[0] = 0x123456; pintar(d, {0, 0, 400, 20}); CONFERE(GetPixel(d, 0, 0) == RGB(0x12, 0x34, 0x56)); g_desenho++; pintar(d, {0, 0, 400, 20}); CONFERE(GetPixel(d, 0, 0) != RGB(0x12, 0x34, 0x56));
    // sequência vazia não quebra nada
    { Mapa era = g_mapa; g_mapa = {}; g_desenho++; pintar(d, {0, 0, 400, 20}); g_mapa = era; g_desenho++; }
    // e com 4000 clipes, um quadro da animação não custa mais que com três
    { Mapa era = g_mapa; for (int i = 0; i < 4000; i++) g_mapa.clipes.push_back({i % 3, i / 4., i / 4. + .2, i % 16}); g_desenho++; pintar(d, {0, 0, 400, 20});
      LARGE_INTEGER f, a, z; QueryPerformanceFrequency(&f); QueryPerformanceCounter(&a); for (int i = 0; i < 100; i++) pintar(d, {0, 0, 400, 20}); QueryPerformanceCounter(&z);
      const double cada = (z.QuadPart - a.QuadPart) * 10. / f.QuadPart; printf("um quadro com 4000 clipes: %.3f ms\n", cada); CONFERE(cada < 1); g_mapa = era; g_desenho++; }

    // clicar e arrastar: um pedido por vez, sempre o lugar mais novo
    WNDCLASSW k{}; k.lpfnWndProc = deBaixo; k.lpszClassName = L"ThMinimapaPai"; RegisterClassW(&k);
    const std::wstring cl = classe(L"ThMinimapa"); k.lpfnWndProc = procFaixa; k.hInstance = eu(); k.lpszClassName = cl.c_str(); RegisterClassW(&k);
    HWND pai = CreateWindowExW(0, L"ThMinimapaPai", L"", WS_POPUP, 0, 0, 500, 200, nullptr, nullptr, nullptr, nullptr);
    g_faixa = CreateWindowExW(0, cl.c_str(), L"", WS_CHILD, 0, 0, 400, 20, pai, nullptr, eu(), nullptr);
    movimento();
    pedidos();
    auto manda = [&](UINT m, int x) { SendMessageW(g_faixa, m, m == WM_LBUTTONUP ? 0 : MK_LBUTTON, MAKELPARAM((WORD)x, 5)); };
    manda(WM_LBUTTONDOWN, 100); { auto p = pedidos(); CONFERE(p.size() == 1 && p[0].starts_with(L"minimapa-seguir-") && alvo() == "250 ."); }
    g_puxando = true; manda(WM_MOUSEMOVE, 200); CONFERE(alvo() == "500 ."); manda(WM_MOUSEMOVE, 300); CONFERE(alvo() == "750 ." && agulhaDe() == 750);
    manda(WM_MOUSEMOVE, -50); CONFERE(alvo() == "0 .");
    g_puxando = true; manda(WM_LBUTTONUP, 400); CONFERE(alvo() == "1000 fim" && g_querIr < 0 && g_mapa.agulha == 1000 && pedidos().empty());
    // O Premiere tirou o mouse no meio: acaba ali, no último lugar.
    manda(WM_LBUTTONDOWN, 100); g_puxando = true; manda(WM_MOUSEMOVE, 200); g_puxando = true; SendMessageW(g_faixa, WM_CAPTURECHANGED, 0, 0); CONFERE(!g_puxando && g_querIr < 0 && alvo().ends_with("fim") && std::abs(atof(alvo().c_str()) - 500) <= 3); pedidos();
    // A área: arrastar rola a timeline e não mexe na agulha; só apertar e soltar é um clique, e leva a agulha.
    g_painel = pai; g_lugar.esq = 0; g_lugar.dir = 100; g_lugar.tam = {500, 200}; g_certo = g_vista = {true, 0, 250, 2.5}; g_giro = 10; g_mapa.agulha = 0;
    SendMessageW(g_faixa, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(150, 5)); CONFERE(g_mao.sim && !g_puxando && pedidos().empty());
    SendMessageW(g_faixa, WM_MOUSEMOVE, MK_LBUTTON, MAKELPARAM(151, 5)); CONFERE(!g_mao.andou && g_rodas.empty());
    SendMessageW(g_faixa, WM_MOUSEMOVE, MK_LBUTTON, MAKELPARAM(190, 5)); CONFERE(g_area == 350 && g_rodas == std::vector<int>{-4 * 120} && pedidos().empty());
    CONFERE(g_mao.sim && GetCapture() == g_faixa);
    { int x0, x1; CONFERE(areaDe(400, x0, x1) && x0 == 140 && x1 == 240); }  // a área segue a mão, e não os pulos da roda
    // Uma foto ruim no meio do arrasto não larga a área nem faz a mão perder o lugar.
    { const tempo::Tempo era = g_vista; g_vista = {}; int x0, x1; assentou(); CONFERE(g_area == 350 && areaDe(400, x0, x1) && x0 == 140); g_vista = era; }
    SendMessageW(g_faixa, WM_LBUTTONUP, 0, MAKELPARAM(190, 5)); CONFERE(!g_mao.sim && g_area == 350 && g_acerta && pedidos().empty());
    // Soltou: o Premiere andou 3 giros dos 4 (o giro é de 13 pontos, e não de 10), e o mod vê, aprende e acerta.
    g_rodas.clear(); g_vista.t0 = 250 + 4 * 13 * 2.5; assentou(); CONFERE(g_giro == 13 && g_rodas == std::vector<int>{120}); g_vista.t0 -= 13 * 2.5; assentou(); CONFERE(g_area < 0 && !g_acerta && g_rodas.size() == 1);
    // Puxou até o começo e faltou menos de meio giro: mais um, e o Premiere para no zero. Longe do começo, meio giro é o que há.
    { const auto eraV = g_vista; const double eraP = g_parada, eraA = g_area; const int eraG = g_giros;
      g_rodas.clear(); g_giros = 0; g_area = 0; g_parada = 5 * g_certo.porPx; rolarAte(); CONFERE(g_rodas == std::vector<int>{120});
      g_rodas.clear(); g_giros = 0; g_parada = 2 * g_certo.porPx; rolarAte(); CONFERE(g_rodas.empty());
      g_rodas.clear(); g_giros = 0; g_area = 100; g_parada = 100 + 5 * g_certo.porPx; rolarAte(); CONFERE(g_rodas.empty());
      g_vista = eraV; g_parada = eraP; g_area = eraA; g_giros = eraG; g_rodas.clear(); }
    g_vista.t0 = 250; g_rodas.clear();
    SendMessageW(g_faixa, WM_LBUTTONDOWN, MK_LBUTTON, MAKELPARAM(150, 5)); SendMessageW(g_faixa, WM_LBUTTONUP, 0, MAKELPARAM(150, 5));
    { auto p = pedidos(); CONFERE(p.size() == 1 && alvo() == "375 fim" && g_rodas.empty()); }
    // Fora dela, ou com a sequência toda na tela, continua levando a agulha.
    CONFERE(!pegarArea(50)); g_vista.porPx = 10; g_vista.t0 = 0; CONFERE(!pegarArea(150)); g_vista = {}; CONFERE(!pegarArea(150));
    pedidos(); g_painel = nullptr;
    DestroyWindow(pai); g_faixa = nullptr;

    // o vão acima da régua, nos dois visuais
    { achar::Linha l; l.esq = 205; l.dir = 900; l.regua = 56; const RECT a = vao(l); l.regua = 43; const RECT c = vao(l); CONFERE(a.top == 3 && a.bottom == 23 && c.bottom - c.top >= 8 && c.bottom <= 15); }
    DeleteFileW((dados() + L"\\minimapa-alvo-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str());
    DeleteFileW(arq.c_str()); RemoveDirectoryW((dados() + L"\\pedidos").c_str()); RemoveDirectoryW(dados().c_str()); RemoveDirectoryW(base.c_str());
    printf(g_erros ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_erros);
    return g_erros;
}
