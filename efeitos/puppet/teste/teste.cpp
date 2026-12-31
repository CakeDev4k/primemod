// A malha, a pose e o desenho na CPU, sem Premiere: teste.exe [pasta para as imagens]
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstring>
#include <new>
#include <string>
#include "../src/args.h"
#include "../src/pool.h"
#include "cena.h"
using namespace pup;
static int g_ruim = 0;
static void certo(bool ok, const char* nome) { std::printf("%s %s\n", ok ? "ok    " : "FALHOU", nome); g_ruim += !ok; }
template <class F> static double ms(int n, F f) {
  double m = 1e9;
  for (int i = 0; i < n; ++i) { auto t = std::chrono::steady_clock::now(); f(); m = std::min(m, std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t).count()); }
  return m;
}
static void ppm(const std::string& f, const Cena& c, const Malha* m = nullptr) {
  FILE* a = std::fopen(f.c_str(), "wb"); if (!a) return;
  std::fprintf(a, "P6 %d %d 255\n", c.w, c.h);
  for (int i = 0; i < c.w * c.h; ++i) { const float* p = &c.p[size_t(i) * 4]; for (int k = 2; k >= 0; --k) std::fputc(int(255 * (p[k] * p[3] + .12f * (1 - p[3])) + .5f), a); }
  std::fclose(a); (void)m;
}
int main(int argc, char** argv) {
  const std::string pasta = argc > 1 ? argv[1] : "";
  Cena in = boneco(1920, 1080), out{1920, 1080, std::vector<float>(in.p.size())};
  Quadro qi = quadro(in), qo = quadro(out);
  Silhueta s;
  std::printf("silhueta        %.3f ms\n", ms(9, [&] { lerSilhueta(qi, s); }));
  // mãos, pés, quadril, cabeça
  Pinos p; p.n = 6;
  const float r[6][2] = {{620, 520}, {1300, 520}, {860, 1000}, {1060, 1000}, {960, 720}, {960, 230}};
  for (int i = 0; i < 6; ++i) p.v[i] = {r[i][0], r[i][1], r[i][0], r[i][1]};
  std::shared_ptr<const Malha> m;
  std::vector<float> x, y;
  for (int dens : {24, 40, 64, 96}) {
    double t = ms(5, [&] { m = Malha::criar(s, p, dens); });
    Pinos q = p; q.v[0].px = 700; q.v[0].py = 200; q.v[5].px = 1010;
    std::printf("densidade %-3d    %d vertices, criar %.2f ms, pose %.3f ms\n", dens, m->vertices(), t, ms(9, [&] { m->pose(q, x, y); }));
  }
  m = Malha::criar(s, p, 40);
  certo(m && m->vertices() > 300, "a malha nasce");
  Desenho d;
  m->pose(p, x, y);
  d.montar(*m, x, y, 1920, 1080, 0, 0);
  desenhar(d, qi, qo);
  float pior = 0;
  for (int i = 0; i < 1920 * 1080; ++i) for (int k = 0; k < 4; ++k) pior = std::max(pior, std::fabs(in.p[i * 4 + k] * (k < 3 ? in.p[i * 4 + 3] : 1) - out.p[i * 4 + k] * (k < 3 ? out.p[i * 4 + 3] : 1)));
  std::printf("parado: pior diferenca %.6f\n", pior);
  certo(pior < 0.004f, "pinos parados devolvem a imagem");
  Pinos q = p; q.v[0].px = 640; q.v[0].py = 180; q.v[1].px = 1180; q.v[1].py = 720; q.v[2].px = 760; q.v[2].py = 930; q.v[5].px = 1010; q.v[5].py = 240;
  m->pose(q, x, y);
  std::printf("montar          %.3f ms\n", ms(9, [&] { d.montar(*m, x, y, 1920, 1080, 0, 0); }));
  std::printf("dados           %zu KB\n", d.dados.size() * 4 / 1024);
  std::printf("desenhar CPU    %.2f ms\n", ms(9, [&] { desenhar(d, qi, qo); }));
  ppm(pasta.empty() ? "nul" : pasta + "/pose.ppm", out);
  // O pino leva o ponto dele: a imagem ali tem de ser a que estava embaixo do pino.
  auto cor = [](const Cena& c, float a, float b) { return &c.p[(size_t(b) * c.w + size_t(a)) * 4]; };
  bool leva = true;
  for (int i = 0; i < 6; ++i) leva &= cor(out, q.v[i].px, q.v[i].py)[3] > .99f;
  certo(leva, "cada pino leva a imagem com ele");
  std::vector<float> x2, y2; m->pose(q, x2, y2);
  certo(x == x2 && y == y2, "mesma entrada, mesma pose");
  // A prévia em meia resolução e a exportação têm de dobrar do mesmo jeito.
  for (int div : {2, 4}) {
    Cena pq = boneco(1920 / div, 1080 / div);
    Silhueta sp; lerSilhueta(quadro(pq), sp);
    Pinos r2 = q; for (int i = 0; i < 6; ++i) { r2.v[i].rx /= div; r2.v[i].ry /= div; r2.v[i].px /= div; r2.v[i].py /= div; }
    auto mp = Malha::criar(sp, r2, 40);
    std::vector<float> xp, yp, rx, ry, rxp, ryp; mp->pose(r2, xp, yp);
    Pinos z = q, zp = r2; for (int i = 0; i < 6; ++i) { z.v[i].px = z.v[i].rx; z.v[i].py = z.v[i].ry; zp.v[i].px = zp.v[i].rx; zp.v[i].py = zp.v[i].ry; }
    m->pose(z, rx, ry); mp->pose(zp, rxp, ryp);
    float longe = 0; int iguais = 0;
    for (size_t i = 0; i < x.size(); ++i) for (size_t k = 0; k < xp.size(); ++k)
      if (std::hypot(rxp[k] * div - rx[i], ryp[k] * div - ry[i]) < 1) { ++iguais; longe = std::max(longe, std::hypot(xp[k] * div - x[i], yp[k] * div - y[i])); }
    std::printf("1/%d da resolucao: a pose muda ate %.2f px de 1920 (%d vertices em comum de %d)\n", div, longe, iguais, m->vertices());
    certo(iguais > m->vertices() * 9 / 10 && longe < 2.5f * div, "a mesma pose em qualquer resolucao");
  }
  // Continuidade: um passo pequeno do pino nao pode fazer a imagem pular.
  float pulo = 0; Pinos a = p; m->pose(a, x, y);
  for (int i = 1; i <= 120; ++i) {
    const float t = i / 120.f * 3.1f;
    a.v[0].px = 900 - 304 * std::cos(t); a.v[0].py = 400 + 120 * std::cos(t) - 300 * std::sin(t);
    m->pose(a, x2, y2);
    for (size_t k = 0; k < x.size(); ++k) pulo = std::max(pulo, std::hypot(x2[k] - x[k], y2[k] - y[k]));
    x.swap(x2); y.swap(y2);
  }
  std::printf("arrasto de meia volta: maior passo %.1f px\n", pulo);
  // A conta levada até o fim (1500 voltas) dá 42,6: é o braço virando para o outro lado, e não um pulo.
  certo(pulo < 46, "a deformacao acompanha sem pular");
  d.montar(*m, x, y, 1920, 1080, 0, 0); desenhar(d, qi, qo); ppm(pasta.empty() ? "nul" : pasta + "/volta.ppm", out);
  // Quadro cheio, opaco: a borda e a dobra.
  for (float* k = in.p.data() + 3, *f = in.p.data() + in.p.size(); k < f; k += 4) *k = 1;
  lerSilhueta(qi, s);
  Pinos c; c.n = 4; c.v[0] = {200, 200, 320, 260}; c.v[1] = {1700, 200, 1700, 200}; c.v[2] = {960, 540, 1100, 700}; c.v[3] = {960, 1000, 960, 1000};
  std::printf("quadro cheio: criar %.2f ms\n", ms(3, [&] { m = Malha::criar(s, c, 40); }));
  std::printf("quadro cheio: pose %.3f ms\n", ms(5, [&] { m->pose(c, x, y); }));
  d.montar(*m, x, y, 1920, 1080, 0, 0);
  std::printf("quadro cheio: desenhar CPU %.2f ms\n", ms(5, [&] { desenhar(d, qi, qo); }));
  ppm(pasta.empty() ? "nul" : pasta + "/cheio.ppm", out);
  int furos = 0;
  for (int yy = 400; yy < 900; ++yy) for (int xx = 400; xx < 1500; ++xx) furos += out.p[(size_t(yy) * 1920 + xx) * 4 + 3] < .999f;
  certo(furos == 0, "sem furos entre os triangulos");
  Pinos longe; longe.n = 1; longe.v[0] = {5000, 5000, 5000, 5000};
  certo(!Malha::criar(s, longe, 40), "pino longe da imagem nao vale");
  { // O mesmo pixel conta, ou não, igual em 8 bits e em float (a placa lê float): senão a prévia dobra diferente da exportação.
    bool igual = true, limite = true;
    for (int nivel = 0; nivel < 5; ++nivel) {
      Cena f{320, 180, std::vector<float>(size_t(320) * 180 * 4)}; std::vector<uint8_t> b(f.p.size());
      for (size_t i = 3; i < b.size(); i += 4) { b[i] = uint8_t(nivel); f.p[i] = nivel / 255.f; }
      Silhueta sf, sb; lerSilhueta(quadro(f), sf); lerSilhueta({b.data(), 320 * 4, 320, 180, false, 3}, sb);
      const bool tem = std::count(sf.tem.begin(), sf.tem.end(), uint8_t(1)) > 0;
      igual &= sf.tem == sb.tem; limite &= tem == (nivel > 1);
    }
    certo(igual, "a silhueta em 8 bits e a do float, em qualquer alfa"); certo(limite, "alfa de 1 em 255 e sujeira, 2 ja e imagem");
  }
  { // Falta de memória numa thread do pool volta para quem pediu, depois de todas pararem. Solta, derrubava o Premiere.
    int pegou = 0; std::atomic<int> dentro{0}, fez{0}; bool sobrou = false;
    for (int k = 0; k < 200; ++k) {
      try { thr::pool().run(400, [&](int a, int) { ++dentro; if (a % 3 == 0) { --dentro; throw std::bad_alloc(); } for (volatile int z = 0; z < 2000; z = z + 1) {} --dentro; }); } catch (const std::bad_alloc&) { ++pegou; }
      sobrou |= dentro != 0;
    }
    thr::pool().run(400, [&](int a, int b) { fez += b - a; });
    certo(pegou == 200 && !sobrou && fez == 400, "falta de memoria no pool vira um erro so, e ele continua servindo");
  }
  encerrar();
  return g_ruim;
}
