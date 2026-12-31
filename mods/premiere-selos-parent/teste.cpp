// Onde cada selo cai, contra fotos de verdade dos nomes das faixas, e o desenho deles numa imagem.
#define WH_MOD
#include "../../nativo/compat/windhawk_api.h"
#include "mod.cpp"
#include <objidl.h>
using std::min; using std::max;
#include <gdiplus.h>
static int g_erros = 0;
#define CONFERE(c) do { if (!(c)) { printf("FALHOU linha %d: %s\n", __LINE__, #c); g_erros++; } } while (0)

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
static achar::Foto cortar(const achar::Foto& f, RECT r) {
    achar::Foto t;
    t.w = r.right - r.left; t.h = r.bottom - r.top;
    for (int y = r.top; y < r.bottom; y++) t.px.insert(t.px.end(), f.px.begin() + (size_t)y * f.w + r.left, f.px.begin() + (size_t)y * f.w + r.right);
    return t;
}
static achar::Foto esticar(achar::Foto f, double v) {
    if (v == 1) return f;
    Gdiplus::Bitmap de(f.w, f.h, f.w * 4, PixelFormat32bppRGB, (BYTE*)f.px.data()), b((int)std::lround(f.w * v), (int)std::lround(f.h * v), PixelFormat32bppRGB);
    { Gdiplus::Graphics g(&b); Gdiplus::ImageAttributes k; k.SetWrapMode(Gdiplus::WrapModeTileFlipXY); g.SetPixelOffsetMode(Gdiplus::PixelOffsetModeHalf); g.SetInterpolationMode(Gdiplus::InterpolationModeHighQualityBicubic); g.DrawImage(&de, Gdiplus::Rect(0, 0, b.GetWidth(), b.GetHeight()), 0, 0, f.w, f.h, Gdiplus::UnitPixel, &k); }
    return daImagem(b);
}
static void leitura() {
    Mapa m;
    CONFERE(lerMapa("3 25 90000 1\n0 10 60 f 2 0 Controle | \xC3\xA9 meu\n2 0 100 p 2 3 \n-1 0 5 f 0 0 som\n1 9 9 f 0 0 vazio\nlixo\n", m));
    CONFERE(m.versao == 3 && m.fps == 25 && m.zero == 90000 && m.pula && m.selos.size() == 2);
    CONFERE(m.selos[0].nome == L"Controle | \u00e9 meu" && m.selos[0].faixa == 0 && m.selos[1].tipo == 'p' && m.selos[1].filhos == 3 && m.selos[1].nome.empty());
    CONFERE(lerMapa("4 0 0 0\n", m) && m.selos.empty());
    CONFERE(!lerMapa("4 0", m) && !lerMapa("", m) && m.versao == 4);  // pela metade: fica o que havia
}
static void lugares() {
    achar::Linha l; l.esq = 200; l.dir = 1000; l.regua = 56; l.fundo = 400; l.e = 1;
    const tempo::Tempo t{true, 200, 0, 1};  // um ponto por quadro
    const std::vector<Altura> as = {{2, 80}, {1, 120}, {0, 160}};
    auto mede = [](const std::wstring& s) { return s.size() * 6.f; };
    auto faz = [&](std::vector<Selo> s, bool nome = true, bool pai = true) { return arrumar(s, as, t, l, nome, pai, mede); };
    auto a = faz({{0, 100, 400, 'f', 1, 0, L"null"}});
    CONFERE(a.size() == 1 && a[0].x + a[0].w == 200 + 400 - kBeira && a[0].texto == L"null" && std::abs(a[0].y + a[0].h / 2 - 160) < 1);
    // Clipe estreito: só o ícone. Mais estreito ainda: nada.
    a = faz({{0, 100, 140, 'f', 1, 0, L"null"}}); CONFERE(a.size() == 1 && a[0].w == kIcone && a[0].texto.empty());
    CONFERE(faz({{0, 100, 120, 'f', 1, 0, L"null"}}).empty());
    // Nome comprido fica com metade do clipe, no máximo.
    a = faz({{0, 0, 200, 'f', 1, 0, std::wstring(60, L'x')}}); CONFERE(a.size() == 1 && a[0].w <= 100 && a[0].w >= 54);
    // Meio da corrente: os dois selos, um ao lado do outro.
    a = faz({{1, 0, 300, 'f', 1, 0, L"null"}, {1, 0, 300, 'p', 2, 12, L""}});
    CONFERE(a.size() == 2 && a[1].x + a[1].w == a[0].x - kVao && a[1].texto == L"12");
    a = faz({{1, 0, 300, 'f', 1, 0, L"null"}, {1, 0, 300, 'p', 2, 12, L""}}, false, false); CONFERE(a.size() == 1 && a[0].texto.empty());
    // O fim do clipe fora da tela: o selo encosta na beirada. Todo fora, ou em faixa que não se vê: nada.
    a = faz({{0, 700, 5000, 'f', 1, 0, L"null"}}); CONFERE(a.size() == 1 && a[0].x + a[0].w == 1000 - kBeira);
    CONFERE(faz({{0, 900, 5000, 'f', 1, 0, L"n"}, {7, 0, 300, 'f', 1, 0, L"n"}}).empty());
    CONFERE(arrumar({{0, 100, 400, 'f', 1, 0, L"n"}}, as, {}, l, true, true, mede).empty());  // sem saber o tempo
    CONFERE(arrumar({{0, 100, 400, 'f', 1, 0, L"n"}}, {{0, 62}}, t, l, true, true, mede).empty());  // faixa cortada pela régua
}
static void faixasDeVerdade(const std::wstring& foto) {
    constexpr int kFaixas[10][2] = {{1, 10}, {6, 15}, {11, 20}, {16, 25}, {13, 22}, {18, 27}, {3, 12}, {1, 10}, {2, 11}, {7, 16}};
    Gdiplus::Bitmap b(foto.c_str());
    const achar::Foto nomes = daImagem(b);
    CONFERE(nomes.w == 1500);
    if (nomes.w != 1500) return;
    achar::g_medida = 0;
    for (double e : {1., 1.25, 1.5, 2.}) {
        int certas = 0, erradas = 0;
        for (int i = 0; i < 10; i++) {
            achar::Linha l; l.e = (float)e; l.regua = (int)(56 * e); l.fundo = (int)(nomes.h * e);
            const auto as = alturas(esticar(cortar(nomes, {i * 150, 0, (i + 1) * 150, nomes.h}), e), l, 0);
            bool ok = as.size() >= 8;
            // As faixas dessas fotos têm 41 pontos: a altura e o número têm de andar juntos.
            for (size_t k = 0; k < as.size(); k++) if (as[k].faixa + 1 < kFaixas[i][0] || as[k].faixa + 1 > kFaixas[i][1] || std::abs(as[k].y - as[0].y - (as[0].faixa - as[k].faixa) * 41 * e) > 2.5 * e) { ok = false; erradas++; }
            certas += ok;
        }
        printf("faixas a %d%%: %d fotos certas de 10, %d faixas erradas\n", (int)(e * 100), certas, erradas);
        CONFERE(erradas == 0); CONFERE(certas >= (e == 1 ? 10 : 8));
    }
}
static CLSID png() {
    UINT n = 0, t = 0; Gdiplus::GetImageEncodersSize(&n, &t); std::vector<char> b(t); auto* c = (Gdiplus::ImageCodecInfo*)b.data(); Gdiplus::GetImageEncoders(n, t, c);
    for (UINT i = 0; i < n; i++) if (!wcscmp(c[i].MimeType, L"image/png")) return c[i].Clsid;
    return {};
}
static void desenho(const std::wstring& sai) {
    for (float e : {1.f, 2.f}) {
        achar::Linha l; l.esq = 0; l.dir = (int)(520 * e); l.regua = 0; l.fundo = (int)(200 * e); l.e = e;
        std::vector<Selo> s = {{4, 0, 500, 'p', 0, 3, L""}, {3, 0, 300, 'f', 0, 0, L"Controle \u00b7 V5"}, {3, 310, 380, 'f', 0, 0, L"Controle"}, {2, 0, 400, 'f', 0, 0, L"Controle \u00b7 V5"}, {2, 0, 400, 'p', 1, 1, L""}, {1, 0, 260, 'f', 1, 0, L"um nome de clipe bem comprido mesmo.png"}, {0, 0, 200, 'x', 0, 0, L""}};
        for (int i = 0; i < 6; i++) s.push_back({0, 210. + i * 45, 250. + i * 45, 'f', i + 2, 0, L"x"});
        std::vector<Altura> as;
        for (int i = 0; i < 5; i++) as.push_back({4 - i, (24 + i * 36) * e});
        const auto ps = arrumar(s, as, {true, 0, 0, 1 / e}, l, true, true, medir);
        CONFERE(ps.size() == s.size());
        const int w = l.dir, h = l.fundo;
        std::vector<DWORD> px((size_t)w * h);
        desenhar(px.data(), w, h, ps, e, 0, 0, true);
        // Fora dos selos tudo segue transparente, e a cor nunca passa da transparência.
        bool limpo = true, certo = true;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            const DWORD c = px[(size_t)y * w + x]; const DWORD a = c >> 24;
            for (int k = 0; k < 24; k += 8) certo = certo && (c >> k & 255) <= a;
            if (a && std::none_of(ps.begin(), ps.end(), [&](const Placa& p) { return x >= p.x - 3 * e && x < p.x + p.w + 3 * e && y >= p.y - 3 * e && y < p.y + p.h + 3 * e; })) limpo = false;
        }
        CONFERE(limpo); CONFERE(certo);
        // Para olhar: os selos em cima de clipes.
        Gdiplus::Bitmap b(w, h, PixelFormat32bppRGB);
        { Gdiplus::Graphics g(&b); g.Clear(Gdiplus::Color(255, 24, 24, 26)); Gdiplus::SolidBrush k(Gdiplus::Color(255, 114, 154, 204)); for (const Selo& q : s) g.FillRectangle(&k, (float)q.ini * e, (24 + (4 - q.faixa) * 36 - 16) * e, (float)(q.fim - q.ini - 2) * e, 32 * e); Gdiplus::Bitmap m(w, h, w * 4, PixelFormat32bppPARGB, (BYTE*)px.data()); g.DrawImage(&m, 0, 0, w, h); }
        const CLSID c = png();
        b.Save((sai + (e == 1 ? L"\\selos-100.png" : L"\\selos-200.png")).c_str(), &c, nullptr);
    }
}
int wmain(int n, wchar_t** a) {
    fala::g_lingua = fala::kPortugues;
    if (!gdi() || n < 3) return 1;
    leitura(); lugares(); faixasDeVerdade(std::wstring(a[2]) + L"\\..\\premiere-minimapa\\fotos-faixas.png"); desenho(a[1]);
    printf(g_erros ? "%d FALHAS\n" : "selos: tudo certo\n", g_erros);
    return g_erros != 0;
}
