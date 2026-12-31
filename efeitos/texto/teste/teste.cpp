// O motor sem o Premiere: separa textos desenhados com fontes de verdade, confere os presets e mede o tempo.
//   teste.exe [pasta para as fotos]
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <new>
#include <string>
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <objidl.h>
using std::max; using std::min;
#include <gdiplus.h>
#include "../src/motor.h"
#include "../src/pool.h"
#include "presets_gen.h"
// Cada pedido de memória passa por aqui: o teste mede o pico, e pode fazer faltar.
static std::atomic<long long> g_vivo{0}, g_pico{0}, g_teto{1LL << 60};
void* operator new(size_t n) { const long long v = g_vivo += (long long)n; size_t* q = v > g_teto ? nullptr : static_cast<size_t*>(std::malloc(n + 16)); if (!q) { g_vivo -= (long long)n; throw std::bad_alloc(); } long long p = g_pico; while (v > p && !g_pico.compare_exchange_weak(p, v)) {} *q = n; return q + 2; }
void operator delete(void* p) noexcept { if (p) { size_t* q = static_cast<size_t*>(p) - 2; g_vivo -= (long long)*q; std::free(q); } }
void operator delete(void* p, size_t) noexcept { operator delete(p); }
using namespace txt;
static int g_ruim = 0;
static void certo(bool ok, const std::string& n) { std::printf("%s %s\n", ok ? "ok    " : "FALHOU", n.c_str()); g_ruim += !ok; }
struct Img { int w, h; std::vector<uint8_t> p; Quadro q() { return {p.data(), w * 4, w, h, false, 3}; } };
static Img escreve(int w, int h, const wchar_t* t, const wchar_t* fonte, float tam, int estilo = 0, float borda = 0, bool sombra = false) {
  Gdiplus::Bitmap b(w, h, PixelFormat32bppARGB); Gdiplus::Graphics g(&b); g.SetSmoothingMode(Gdiplus::SmoothingModeAntiAlias);
  Gdiplus::FontFamily f(fonte); Gdiplus::StringFormat s; s.SetAlignment(Gdiplus::StringAlignmentCenter); s.SetLineAlignment(Gdiplus::StringAlignmentCenter);
  Gdiplus::GraphicsPath c; c.AddString(t, -1, &f, estilo, tam, Gdiplus::RectF(0, 0, float(w), float(h)), &s);
  if (sombra) for (int k = 6; k > 0; --k) { Gdiplus::Matrix m(1, 0, 0, 1, 6, 6); Gdiplus::GraphicsPath* z = c.Clone(); z->Transform(&m); Gdiplus::Pen p(Gdiplus::Color(22, 0, 0, 0), k * 2.f); g.DrawPath(&p, z); delete z; }
  if (borda > 0) { Gdiplus::Pen p(Gdiplus::Color(255, 200, 30, 30), borda * 2); p.SetLineJoin(Gdiplus::LineJoinRound); g.DrawPath(&p, &c); }
  Gdiplus::SolidBrush br(Gdiplus::Color(255, 250, 240, 235)); g.FillPath(&br, &c);
  Img i{w, h, std::vector<uint8_t>(size_t(w) * h * 4)}; Gdiplus::BitmapData d; Gdiplus::Rect r(0, 0, w, h); b.LockBits(&r, Gdiplus::ImageLockModeRead, PixelFormat32bppARGB, &d);
  for (int y = 0; y < h; ++y) memcpy(&i.p[size_t(y) * w * 4], static_cast<uint8_t*>(d.Scan0) + ptrdiff_t(y) * d.Stride, size_t(w) * 4);
  b.UnlockBits(&d); return i;
}
static void grava(const std::wstring& arq, const Img& i) { CLSID k; CLSIDFromString(L"{557cf406-1a04-11d3-9a73-0000f81ef32e}", &k); Gdiplus::Bitmap b(i.w, i.h, i.w * 4, PixelFormat32bppRGB, const_cast<uint8_t*>(i.p.data())); b.Save(arq.c_str(), &k); }
template <class F> static double picoMB(F f) { const long long a = g_vivo; g_pico = a; f(); return double(g_pico - a) / 1048576; }
static double agora() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
int wmain(int argc, wchar_t** argv) {
  SetConsoleOutputCP(65001); setvbuf(stdout, nullptr, _IONBF, 0);
  ULONG_PTR tk; Gdiplus::GdiplusStartupInput gi; Gdiplus::GdiplusStartup(&tk, &gi, nullptr);
  struct Caso { const wchar_t *t, *fonte; float tam; int estilo; float borda; bool sombra; int letras, palavras, linhas; const char* nome; };
  for (const Caso& c : {
         Caso{L"Texto animado", L"Arial", 120, 1, 0, false, 12, 2, 1, "Arial negrito"},
         Caso{L"mim visto: ação já!", L"Segoe UI", 100, 0, 0, false, 16, 4, 1, "pingos, acentos e pontuação"},
         Caso{L"PRIMEIRA LINHA\nsegunda linha aqui\nmim", L"Calibri", 110, 1, 0, false, 32, 6, 3, "três linhas, a última sem letra alta"},
         Caso{L"AVATAR To Yo", L"Times New Roman", 130, 2, 0, false, 10, 3, 1, "serifa itálica, letras coladas"},
         Caso{L"um dois três", L"Impact", 140, 0, 5, false, 10, 3, 1, "com contorno"},
         Caso{L"Sombra macia", L"Verdana", 100, 1, 0, true, 11, 2, 1, "com sombra"},
         Caso{L"50% = 1.234,5", L"Arial", 110, 0, 0, false, 11, 3, 1, "números e sinais"},
         Caso{L"1.5% ou 20%", L"Verdana", 120, 0, 0, false, 9, 3, 1, "o % é uma letra só"},
         Caso{L"5%5 o/o a/b", L"Arial", 120, 1, 0, false, 9, 3, 1, "o % sim, a barra entre letras não"},
         Caso{L"T E X T O", L"Arial", 100, 1, 0, false, 5, 1, 1, "letras afastadas: uma palavra só"},
         Caso{L"Fim. Agora, sim", L"Georgia", 110, 1, 8, true, 13, 3, 1, "ponto, vírgula, contorno e sombra"},
         Caso{L"привет мир", L"Segoe UI", 110, 1, 0, false, 9, 2, 1, "russo"},
         Caso{L"a b", L"Arial", 26, 0, 0, false, 2, 2, 1, "letra pequena"}}) {
    Img i = escreve(1500, 600, c.t, c.fonte, c.tam, c.estilo, c.borda, c.sombra); const auto t = ler(i.q());
    certo(int(t->letras.size()) == c.letras && t->palavras == c.palavras && int(t->linhas.size()) == c.linhas, std::string(c.nome) + ": " + std::to_string(t->letras.size()) + " letras, " + std::to_string(t->palavras) + " palavras, " + std::to_string(t->linhas.size()) + " linhas (esperado " + std::to_string(c.letras) + ", " + std::to_string(c.palavras) + ", " + std::to_string(c.linhas) + ")");
    size_t perdidos = 0; for (size_t k = 0; k < t->dono.size(); ++k) perdidos += t->dono[k] < 0 && i.p[k * 4 + 3] > 2;
    certo(!perdidos, "       nenhum pedaço da imagem ficou sem dono");
  }
  Img v{640, 360, std::vector<uint8_t>(640 * 360 * 4)}; { const auto t = ler(v.q()); Ajustes a; a.entra = 40; Img o = v; animar(*t, a, v.q(), o.q()); certo(t->letras.empty() && o.p == v.p, "imagem vazia não dá erro"); }
  Img cheia = v; std::fill(cheia.p.begin(), cheia.p.end(), uint8_t(255)); { const auto t = ler(cheia.q()); Ajustes a; a.entra = 50; a.x = 100; Img o = v; animar(*t, a, cheia.q(), o.q()); certo(t->letras.size() == 1, "imagem cheia é um pedaço só"); }
  // Os presets: antes de entrar nada aparece, no fim o texto é o original, e no meio nada sai estragado.
  Img base = escreve(960, 540, L"Texto animado\nletra por letra", L"Segoe UI", 100, 1); const auto t = ler(base.q()); const auto ps = presets(); bool some = true, chega = true, meio = true;
  const int cw = 240, ch = 135, col = 7; Img folha{cw * col, ch * int(ps.size()), std::vector<uint8_t>(size_t(cw) * col * ch * ps.size() * 4, 24)};
  for (size_t k = 0; k < ps.size(); ++k) for (int c = 0; c < col; ++c) {
    Ajustes a = ps[k].a; const bool loop = ps[k].dura == 0; a.entra = loop ? 100 : c * 100.f / (col - 1); a.segundos = c * .13; Img o = base; std::fill(o.p.begin(), o.p.end(), uint8_t(9)); animar(*t, a, base.q(), o.q());
    size_t cheio = 0; int pior = 0; for (size_t z = 0; z < o.p.size(); z += 4) { cheio += o.p[z + 3] > 8; if (base.p[z + 3] || o.p[z + 3]) for (int m = 0; m < 4; ++m) pior = std::max(pior, std::abs(int(o.p[z + m]) - int(base.p[z + m]))); }
    if (!loop && !c && cheio) { some = false; std::printf("       aparece cedo: %s\n", ps[k].nome); }
    if (!loop && c == col - 1 && pior > 1) { chega = false; std::printf("       não chega igual: %s (%d)\n", ps[k].nome, pior); }
    if (c > 1 && !cheio) { meio = false; std::printf("       sumiu no meio: %s\n", ps[k].nome); }
    for (int y = 0; y < ch; ++y) for (int x = 0; x < cw; ++x) for (int m = 0; m < 3; ++m) { int s = 0; for (int q = 0; q < 16; ++q) { const uint8_t* e = &o.p[(size_t(y * 4 + q / 4) * 960 + x * 4 + q % 4) * 4]; s += e[m] * e[3] / 255 + 24 * (255 - e[3]) / 255; } folha.p[((k * ch + y) * folha.w + c * cw + x) * 4 + m] = uint8_t(s / 16); }
  }
  certo(some, "em 0% nada aparece"); certo(chega, "em 100% o texto é o original"); certo(meio, "no meio sempre há texto");
  { // A curva da pessoa: cada letra anda por ela, uma depois da outra, e o Easing do preset sai de cena.
    auto faz = [&](auto f) { Curva c; c.ha = true; c.n = 65; for (int k = 0; k < 65; ++k) { c.x[k] = k / 64.f; c.v[k] = float(f(k / 64.)); } return c; };
    auto img = [&](const Ajustes& a) { Img o = base; animar(*t, a, base.q(), o.q()); return o.p; };
    Ajustes a; a.y = 100; a.curva = CURVA_LINEAR; a.entra = 45; Ajustes b = a; b.curva = CURVA_QUICA; b.cEntra = faz([](double x) { return x; }); b.cEntra.t = .45f;
    certo(img(a) == img(b), "curva reta da pessoa: igual ao linear, sem o Easing do preset");
    b.cEntra = faz([](double x) { return x * x * x; }); b.cEntra.t = .45f; certo(img(a) != img(b), "curva torta muda o andar de cada letra");
    b.cEntra = faz([](double x) { return x < 1 ? 1 + .5 * std::sin(x * 3.14159) : 1; }); b.cEntra.t = .5f; b.entra = 150; certo(!parado(b) && img(b) != base.p, "passar do 100 leva a letra além do lugar");
    b.cEntra.t = 1; b.entra = 100; certo(parado(b) && img(b) == base.p, "e no fim o texto e o de antes");
    b.cEntra = faz([](double x) { return x * x; }); b.cEntra.t = 0; b.entra = 0; { const auto o = img(b); certo(std::all_of(o.begin(), o.end(), [](uint8_t v) { return !v; }), "no comeco, nada"); }
    Ajustes c; c.y = 100; c.cSai = faz([](double x) { return x * x; }); c.cSai.t = 1; c.sai = 100; { const auto o = img(c); certo(std::all_of(o.begin(), o.end(), [](uint8_t v) { return !v; }), "a saida com curva termina vazia"); } c.cSai.t = .5f; c.sai = 25; certo(img(c) != base.p, "e anda no meio"); }
  { // O bounce: cada letra chega, balança e para. O tempo é o dos keyframes, 1 s de In.
    auto em = [&](Ajustes a, double s) { a.cEntra.tem = true; a.cEntra.desde = s; a.cEntra.dura = 1; a.entra = float(std::clamp(s, 0., 1.) * 100); Img o = base; if (parado(a)) copiar(base.q(), o.q()); else animar(*t, a, base.q(), o.q()); return o; };
    auto topo = [&](const Img& o) { for (int y = 0; y < o.h; ++y) for (int x = 0; x < o.w; ++x) if (o.p[(size_t(y) * o.w + x) * 4 + 3] > 128) return y; return o.h; };
    auto pico = [&](const Ajustes& a, bool alto) { int r = topo(base); for (double s = 1; s < 1.7; s += .02) { const int y = topo(em(a, s)); r = alto ? std::min(r, y) : std::max(r, y); } return r - topo(base); };
    Ajustes a; a.y = 200; a.atraso = 0; certo(em(a, 1.1).p == base.p && em(a, .5).p != base.p, "sem bounce, chegou parou");
    const Ajustes puro = a; a.quique = 10; const int p1 = pico(a, true); a.quique = 20; const int p2 = pico(a, true); std::printf("       passa %d e %d px\n", p1, p2); certo(p1 < -2 && std::abs(p2 - 2 * p1) <= 3, "passa do lugar, e o dobro de Bounce Amount passa o dobro");
    certo(em(a, 6).p == base.p, "e no fim o texto e o de antes, ponto por ponto"); certo(em(a, 0).p != base.p && !parado(a) == false, "sem keyframe, nada balanca");
    { Ajustes b = a; b.quiqueCai = 15; certo(em(b, 1.9).p == base.p && em(a, 1.9).p != base.p, "Bounce Decay maior para antes"); b = a; b.quiqueRitmo = 5; certo(em(b, 1.05).p != em(a, 1.05).p, "Bounce Speed muda o ritmo"); }
    { Ajustes b = a; b.quiqueTipo = QUIQUE_VOLTA; certo(pico(b, true) >= -1 && pico(b, false) > 2, "Bounce Back nunca passa do lugar"); }
    { Ajustes b = a; b.quiquePos = false; certo(em(b, 1.1).p == base.p, "Bounce Position desligado: a posicao nao balanca"); b.escala = 0; certo(em(b, 1.1).p != base.p, "e a escala continua"); b.quiqueEsc = false; certo(em(b, 1.1).p == base.p, "ate desligar tambem"); }
    { Ajustes b; b.curva = CURVA_LINEAR; b.atraso = 0; b.quiquePulo = 40; certo(pico(b, true) < -5, "Bounce Height vale em preset que nao sai do lugar"); b.quiquePulo = 0; b.quiqueAmassa = 40; certo(em(b, 1.12).p != base.p && em(b, 9).p == base.p, "e o Squash tambem"); }
    { Ajustes b = a; b.atraso = 100; const Img o = em(b, .5); Ajustes c = puro; c.atraso = 100; certo(o.p != em(c, .5).p, "a primeira letra balanca enquanto as outras chegam"); }
    { Ajustes b = a; b.mascara = true; certo(pico(b, true) <= p2 + 1, "a mascara nao corta o bounce"); }
    { double maior = 0; int antes = topo(em(a, .9)); for (double s = .9; s < 1.3; s += .01) { const int y = topo(em(a, s)); maior = std::max(maior, double(std::abs(y - antes))); antes = y; } std::printf("       maior passo %.0f px\n", maior); certo(maior < 14, "sem tranco na chegada"); }
    { Ajustes b; b.y = 200; b.atraso = 0; b.quique = 20; b.cSai.tem = true; b.cSai.dura = 1; auto sai = [&](double s) { Ajustes c = b; c.cSai.desde = s; c.sai = float(std::clamp(s, 0., 1.) * 100); Img o = base; if (parado(c)) copiar(base.q(), o.q()); else animar(*t, c, base.q(), o.q()); return o; }; certo(sai(-6).p == base.p && sai(-.1).p != base.p && sai(1).p != base.p, "na saida, balanca antes de ir"); } }
  { Ajustes a = ps[0].a, b = a; a.entra = 45; b.entra = 100; b.sai = 100 - 45; b.ordem = ORDEM_INVERSA; Img x = base, y = base; animar(*t, a, base.q(), x.q()); animar(*t, b, base.q(), y.q()); certo(x.p != base.p && y.p != base.p, "a saída anima"); b.sai = 100; animar(*t, b, base.q(), y.q()); certo(std::all_of(y.p.begin(), y.p.end(), [](uint8_t z) { return !z; }), "com a saída em 100% o texto sumiu"); }
  { std::vector<float> f(base.p.size()), g(f.size()); for (size_t k = 0; k < f.size(); ++k) f[k] = base.p[k] / 255.f; Quadro q{f.data(), 960 * 16, 960, 540, true, 3}, r{g.data(), 960 * 16, 960, 540, true, 3}; Ajustes a = ps[3].a; a.entra = 50; animar(*ler(q), a, q, r); Img o = base; animar(*t, a, base.q(), o.q()); float pior = 0; for (size_t k = 0; k < g.size(); k += 4) for (int m = 0; m < 4; ++m) pior = std::max(pior, std::fabs(g[k + m] * (m < 3 ? g[k + 3] : 1) - o.p[k + m] / 255.f * (m < 3 ? o.p[k + 3] / 255.f : 1))); certo(pior < .02f, "8 bits igual ao float"); }
  { // Falta de memória numa thread do pool volta para quem pediu, depois de todas pararem; solta, derrubava o Premiere.
    int pegou = 0; std::atomic<int> dentro{0}; bool sobrou = false; for (int k = 0; k < 200; ++k) { try { thr::pool().run(400, [&](int a, int) { ++dentro; if (a % 3 == 0) { --dentro; throw std::bad_alloc(); } for (volatile int z = 0; z < 2000; z = z + 1) {} --dentro; }); } catch (const std::bad_alloc&) { ++pegou; } sobrou |= dentro != 0; }
    std::atomic<int> fez{0}; thr::pool().run(400, [&](int a, int b) { fez += b - a; }); certo(pegou == 200 && !sobrou && fez == 400, "falta de memória no pool vira um erro só, e ele continua servindo");
    // O motor inteiro, com pouco: ou desenha certo, ou devolve o erro.
    Ajustes a; a.y = 60; a.entra = 20; a.atraso = 0; a.desfoque = 6; a.rastro = 6; Img o = base; animar(*t, a, base.q(), o.q()); const auto bom = o.p; int faltou = 0, deu = 0; bool igual = true;
    for (int kb = 0; kb < 24000; kb += 400) { g_teto = g_vivo + kb * 1024LL; bool ok = true; try { animar(*t, a, base.q(), o.q()); } catch (const std::bad_alloc&) { ok = false; } g_teto = 1LL << 60; if (ok) { ++deu; igual &= o.p == bom; } else ++faltou; }
    std::printf("       faltou %d vezes, deu %d\n", faltou, deu); certo(faltou && deu && igual, "desenhar com pouca memória não derruba nem estraga"); }
  { // O desfoque largo é feito num quadro encolhido: tem de ser o mesmo do tamanho cheio (três médias, a conta de antes, refeita aqui).
    const int w = 960, h = 540, H = [&] { std::vector<int> z; for (auto& l : t->linhas) z.push_back(l.h()); std::sort(z.begin(), z.end()); return z[z.size() / 2]; }(); double pior = 0, menor = 99;
    for (float d : {12.f, 14.f, 17.f, 22.f, 30.f, 45.f, 70.f, 100.f, 160.f, 300.f}) {
      Ajustes a; a.por = POR_TUDO; a.curva = CURVA_LINEAR; a.entra = 1; a.desfoque = d; Img o = base; animar(*t, a, base.q(), o.q());
      const int r = int(d * H / 100 * .99f * .5f + .5f), m = 3 * r + 1, W = w + 2 * m, A = h + 2 * m; std::vector<float> p(size_t(W) * A * 2), z(p.size());  // só o alfa e um canal
      for (int y = 0; y < h; ++y) for (int x = 0; x < w; ++x) { const uint8_t* e = &base.p[(size_t(y) * w + x) * 4]; float* q = &p[(size_t(y + m) * W + x + m) * 2]; q[1] = e[3] / 255.f; q[0] = e[1] / 255.f * q[1]; }
      auto media = [&](int n, int linhas, size_t passo, size_t entre) { for (int l = 0; l < linhas; ++l) for (int c = 0; c < 2; ++c) { double s = 0; const float* e = &p[l * entre + c]; float* q = &z[l * entre + c]; for (int k = 0; k < r && k < n; ++k) s += e[k * passo]; for (int k = 0; k < n; ++k) { if (k + r < n) s += e[(k + r) * passo]; if (k > r) s -= e[(k - r - 1) * passo]; q[k * passo] = float(s / (2 * r + 1)); } } p.swap(z); };
      for (int k = 0; k < 3; ++k) { media(W, A, 2, size_t(W) * 2); media(A, W, size_t(W) * 2, 2); }
      double se = 0, mx = 0; size_t n = 0; for (int y = 0; y < h; ++y) for (int x = 0; x < w; ++x) { const uint8_t* e = &o.p[(size_t(y) * w + x) * 4]; const float* q = &p[(size_t(y + m) * W + x + m) * 2]; const double da = e[3] - q[1] * 255., dc = e[1] * e[3] / 255. - q[0] * 255.; if (e[3] || q[1] > .002) { ++n; se += da * da + dc * dc; } mx = std::max({mx, std::fabs(da), std::fabs(dc)}); }
      const double psnr = 10 * std::log10(65025. / (se / double(2 * n))); std::printf("       Blur %3.0f (%d px): difere até %.1f de 255, PSNR %.1f dB\n", d, 2 * r, mx, psnr); pior = std::max(pior, mx); menor = std::min(menor, psnr); }
    certo(pior < 2.5 && menor > 48, "o desfoque encolhido é o do tamanho cheio"); }
  { // Chuvisco: milhares de pontinhos não são letras.
    Img g{1920, 1080, std::vector<uint8_t>(1920 * 1080 * 4)}; uint32_t s = 7; for (int k = 0; k < 60000; ++k) { s = s * 1664525u + 1013904223u; const int x = 2 + int((s >> 8) % 1915), y = 2 + int((s >> 4) * 2654435761u % 1075u); for (int z = 0; z < 1 + int(s >> 30); ++z) std::fill_n(&g.p[(size_t(y + z / 2) * 1920 + x + z % 2) * 4], 4, uint8_t(255)); }
    const double a0 = agora(); const auto T = ler(g.q()); const double d = agora() - a0; std::printf("       60 mil pontinhos: %.0f ms, %zu pedaço(s)\n", d, T->letras.size()); certo(T->letras.size() == 1 && d < 1500, "chuvisco anda inteiro, sem segurar o render"); }
  for (auto [w, h, tam] : {std::tuple{1920, 1080, 200.f}, std::tuple{3840, 2160, 400.f}}) {
    Img g = escreve(w, h, L"Texto animado\nletra por letra", L"Segoe UI", tam, 1), o = g; const double a0 = agora(); const auto T = ler(g.q()); const double a1 = agora(); double pior = 0, soma = 0; std::string qual; int n = 0;
    for (const auto& p : ps) { double m = 0; for (int k = 0; k < 3; ++k) { Ajustes a = p.a; a.entra = p.dura ? 30.f + k * 20 : 100.f; a.segundos = .3; const double z = agora(); animar(*ler(g.q()), a, g.q(), o.q()); m += agora() - z; } m /= 3; soma += m; ++n; if (m > pior) { pior = m; qual = p.nome; } }
    std::printf("%dx%d: ler %.0f ms (uma vez), animar %.1f ms em média, pior %.1f ms (%s)\n", w, h, a1 - a0, soma / n, pior, qual.c_str());
  }
  { // Quanto ele chega a usar de memória.
    Img g = escreve(1920, 1080, L"Texto animado\nletra por letra", L"Segoe UI", 200, 1), o = g; const auto T = ler(g.q()); Ajustes a; a.y = 60; a.entra = 10; a.atraso = 0; a.desfoque = 100; a.rastro = 10; a.opacidade = 0;
    const double p1 = picoMB([&] { animar(*T, a, g.q(), o.q()); }); std::printf("       1080p, Blur 100 e Trail 10: %.0f MB\n", p1); certo(p1 < 60, "desfoque largo com rastro não enche a memória");
    Img c = escreve(3840, 2160, L"Texto animado\nletra por letra", L"Segoe UI", 400, 1), q = c; const auto C = ler(c.q()); a.por = POR_TUDO; a.entra = 40; a.desfoque = 3; a.rastro = 12;
    const double p2 = picoMB([&] { animar(*C, a, c.q(), q.q()); }); std::printf("       4K, desfoque fino e Trail 12: %.0f MB\n", p2); certo(p2 < 300, "nem o fino, em 4K"); }
  { encerrar(); const long long antes = g_vivo; for (int k = 0; k < 4; ++k) { Img g{3840, 2160, std::vector<uint8_t>(3840 * 2160 * 4)}; for (int y : {5, 2100}) for (int x : {5, 3800}) for (int z = 0; z < 30 * 40; ++z) std::fill_n(&g.p[(size_t(y + z / 30) * 3840 + x + z % 30) * 4], 4, uint8_t(255 - k)); ler(g.q()); }
    const double fica = double(g_vivo - antes) / 1048576; std::printf("       quatro textos que tomam o quadro 4K: ficam %.0f MB\n", fica); certo(fica < 260, "os textos lidos não se acumulam"); encerrar(); certo(g_vivo - antes < 1 << 20, "e somem ao sair"); }
  if (argc > 1) grava(std::wstring(argv[1]) + L"\\folha.png", folha);
  encerrar(); std::printf(g_ruim ? "%d FALHA(S)\n" : "TUDO CERTO\n", g_ruim); return g_ruim;
}
