#include "motor.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <list>
#include <mutex>
#include <numeric>
#ifndef TXT_SEM_THREADS
#include "pool.h"
#endif
namespace txt {
namespace {
using thr::pool;
constexpr float kNucleo = .4f, kNada = .003f, kPi = 3.14159265f;
constexpr size_t kLote = size_t(128) << 20;      // peças desfocadas ao mesmo tempo, em bytes
constexpr size_t kGuardado = size_t(256) << 20;  // textos lidos que ficam na memória, em bytes
constexpr size_t kManchas = 8000;

void linhaPara(const Quadro& q, int y, float* p) {
  const uint8_t* s = static_cast<const uint8_t*>(q.dados) + ptrdiff_t(y) * q.passo;
  for (int x = 0; x < q.larg; ++x, p += 4) {
    float v[4];
    if (q.flutua) std::memcpy(v, s + x * 16, 16);
    else for (int k = 0; k < 4; ++k) v[k] = s[x * 4 + k] * (1 / 255.f);
    const float a = v[q.alfa];
    for (int k = 0; k < 4; ++k) p[k] = k == q.alfa ? a : v[k] * a;
  }
}
void linhaDe(const Quadro& q, int y, const float* p) {
  uint8_t* d = static_cast<uint8_t*>(q.dados) + ptrdiff_t(y) * q.passo;
  for (int x = 0; x < q.larg; ++x, p += 4) {
    const float a = p[q.alfa], i = a > 1e-6f ? 1 / a : 0; float v[4];
    for (int k = 0; k < 4; ++k) v[k] = k == q.alfa ? a : p[k] * i;
    if (q.flutua) std::memcpy(d + x * 16, v, 16);
    else for (int k = 0; k < 4; ++k) d[x * 4 + k] = uint8_t(std::clamp(v[k], 0.f, 1.f) * 255 + .5f);
  }
}
uint64_t marca(const Quadro& q) {  // o conteúdo do quadro, para saber se o texto é o mesmo
  const int bytes = q.larg * (q.flutua ? 16 : 4);
  std::vector<uint64_t> h(size_t(q.alt));
  pool().run(q.alt, [&](int a, int b) { for (int y = a; y < b; ++y) {
    const uint8_t* s = static_cast<const uint8_t*>(q.dados) + ptrdiff_t(y) * q.passo; uint64_t r = 1469598103934665603ull + uint64_t(y), v;
    for (int i = 0; i + 8 <= bytes; i += 8) { std::memcpy(&v, s + i, 8); r = (r ^ v) * 1099511628211ull; r ^= r >> 29; }
    h[size_t(y)] = r; } });
  uint64_t r = uint64_t(q.larg) << 32 ^ uint64_t(q.alt) << 3 ^ uint64_t(q.alfa) << 1 ^ uint64_t(q.flutua);
  for (uint64_t v : h) { r = (r ^ v) * 1099511628211ull; r ^= r >> 31; }
  return r;
}
int raiz(std::vector<int>& p, int i) { while (p[size_t(i)] != i) i = p[size_t(i)] = p[size_t(p[size_t(i)])]; return i; }
void une(std::vector<int>& p, int a, int b) { a = raiz(p, a); b = raiz(p, b); if (a != b) p[size_t(std::max(a, b))] = std::min(a, b); }
int sobra(int a0, int a1, int b0, int b1) { return std::min(a1, b1) - std::max(a0, b0); }  // quanto dois trechos têm em comum; negativo = a distância

// O miolo das letras. Com contorno grosso as letras vizinhas se encostam: aí vale só o que não tem a cor da beirada.
std::vector<uint8_t> miolo(const Texto& t, int alfa) {
  const int w = t.w, h = t.h; std::vector<uint8_t> r(size_t(w) * h);
  // Com sombra (meio transparente numa área larga, e não só na beirada), o corte sobe para deixá-la de fora.
  size_t sombra = 0, opaco = 0; float forte = 0;
  auto meia = [&](size_t i) { const float a = t.px[i * 4 + alfa]; return a >= .12f && a < .85f; };
  for (int y = 1; y < h - 1; ++y) for (int x = 1; x < w - 1; ++x) { const size_t i = size_t(y) * w + x; const float a = t.px[i * 4 + alfa]; if (a < .1f) continue; forte = std::max(forte, a); opaco += a >= .95f; sombra += meia(i) && meia(i - 1) && meia(i + 1) && meia(i - size_t(w)) && meia(i + size_t(w)); }
  const float corte = opaco > 20 ? (sombra * 100 > opaco ? .8f : kNucleo) : std::max(.05f, forte * .5f);
  for (size_t i = 0; i < r.size(); ++i) r[i] = t.px[i * 4 + alfa] >= corte;
  double m[4] = {}, q[4] = {}; size_t n = 0;
  auto cor = [&](size_t i, int k) { return k == alfa ? 0.f : t.px[i * 4 + k] / t.px[i * 4 + alfa]; };
  for (int y = 2; y < h - 2; ++y) for (int x = 2; x < w - 2; ++x) {
    const size_t i = size_t(y) * w + x; if (t.px[i * 4 + alfa] < .9f || (r[i - 2] && r[i + 2] && r[i - 2 * size_t(w)] && r[i + 2 * size_t(w)])) continue;
    for (int k = 0; k < 4; ++k) { const double c = cor(i, k); m[k] += c; q[k] += c * c; } ++n;
  }
  if (n < 20) return r;
  double varia = 0; for (int k = 0; k < 4; ++k) { m[k] /= double(n); varia += q[k] / double(n) - m[k] * m[k]; }
  if (varia > .03) return r;  // a beirada tem várias cores: não é contorno
  std::vector<float> d(r.size()); size_t cheio = 0, longe = 0; float maior = 0;
  for (size_t i = 0; i < r.size(); ++i) if (r[i]) { float v = 0; for (int k = 0; k < 4; ++k) { const float e = cor(i, k) - float(m[k]); v += e * e; } d[i] = std::sqrt(v); ++cheio; if (d[i] > .25f) ++longe; maior = std::max(maior, d[i]); }
  if (longe * 6 < cheio) return r;
  for (size_t i = 0; i < r.size(); ++i) r[i] = r[i] && d[i] > std::max(.2f, maior * .5f);
  return r;
}
void separar(Texto& t, int alfa) {
  const int w = t.w, h = t.h;
  t.dono.assign(size_t(w) * h, -1);
  // Manchas ligadas, por trechos de cada linha.
  struct Trecho { int y, a, b; };
  const auto nucleo = miolo(t, alfa);
  std::vector<Trecho> tr; std::vector<int> pai, comeco(size_t(h) + 1, 0);
  for (int y = 0; y < h; ++y) {
    comeco[size_t(y)] = int(tr.size());
    const uint8_t* p = &nucleo[size_t(y) * w];
    for (int x = 0; x < w;) {
      if (!p[x]) { ++x; continue; }
      const int a = x; while (x < w && p[x]) ++x;
      tr.push_back({y, a, x}); pai.push_back(int(pai.size()));
    }
    if (y) for (int i = comeco[size_t(y)], j = comeco[size_t(y) - 1]; i < int(tr.size()) && j < comeco[size_t(y)];) {
      if (tr[size_t(i)].a <= tr[size_t(j)].b && tr[size_t(j)].a <= tr[size_t(i)].b) une(pai, i, j);
      if (tr[size_t(i)].b < tr[size_t(j)].b) ++i; else ++j;
    }
  }
  if (tr.empty()) return;
  std::vector<int> num(tr.size(), -1); std::vector<Caixa> m;
  for (size_t i = 0; i < tr.size(); ++i) {
    const int r = raiz(pai, int(i));
    if (num[size_t(r)] < 0) { num[size_t(r)] = int(m.size()); m.emplace_back(); }
    num[i] = num[size_t(r)]; m[size_t(num[i])].junta({tr[i].a, tr[i].y, tr[i].b, tr[i].y + 1});
  }
  // Chuvisco, grão, uma imagem que não é texto: a conta daqui para baixo é de cada mancha com todas as outras, e 120 mil pontinhos
  // seguravam o render 16 s por quadro. Anda tudo junto.
  if (m.size() > kManchas) { Caixa c; for (const auto& k : m) c.junta(k); m.assign(1, c); std::fill(num.begin(), num.end(), 0); }
  const int n = int(m.size());
  // Letras de corpo inteiro formam as linhas; pingo, acento e pontuação procuram a sua depois.
  std::vector<int> alt; for (const auto& c : m) alt.push_back(c.h());
  std::vector<int> ord(alt); std::sort(ord.begin(), ord.end());
  int tipica = ord[size_t(ord.size()) * 3 / 4];
  std::vector<int> ordem(static_cast<size_t>(n)); std::iota(ordem.begin(), ordem.end(), 0);
  std::vector<int> linhaDe_(static_cast<size_t>(n), -1), junto(static_cast<size_t>(n)); std::iota(junto.begin(), junto.end(), 0);
  auto corpo = [&](int i) { return m[size_t(i)].h() * 100 >= tipica * 55; };
  struct Linha { int y0, y1; }; std::vector<Linha> ls;
  std::sort(ordem.begin(), ordem.end(), [&](int a, int b) { return m[size_t(a)].y0 + m[size_t(a)].y1 < m[size_t(b)].y0 + m[size_t(b)].y1; });
  for (int i : ordem) if (corpo(i)) {
    const Caixa& c = m[size_t(i)]; int melhor = -1, quanto = 0;
    for (size_t l = 0; l < ls.size(); ++l) { const int s = sobra(c.y0, c.y1, ls[l].y0, ls[l].y1); if (s * 2 > std::min(c.h(), ls[l].y1 - ls[l].y0) && s > quanto) { quanto = s; melhor = int(l); } }
    if (melhor < 0) { melhor = int(ls.size()); ls.push_back({c.y0, c.y1}); }
    else if (c.h() < tipica * 2) { ls[size_t(melhor)].y0 = std::min(ls[size_t(melhor)].y0, c.y0); ls[size_t(melhor)].y1 = std::max(ls[size_t(melhor)].y1, c.y1); }
    linhaDe_[size_t(i)] = melhor;
  }
  for (int i = 0; i < n; ++i) if (!corpo(i)) {
    const Caixa& c = m[size_t(i)]; int melhor = -1, perto = tipica * 6 / 10;
    for (int j = 0; j < n; ++j) if (corpo(j)) {
      const Caixa& d = m[size_t(j)]; const int s = sobra(c.x0, c.x1, d.x0, d.x1), v = std::max(0, -sobra(c.y0, c.y1, d.y0, d.y1));
      if (s * 2 >= std::min(c.w(), d.w()) && v < perto) { perto = v; melhor = j; }
    }
    if (melhor >= 0) { une(junto, i, melhor); continue; }
    int l = -1, dist = 1 << 30;
    for (size_t k = 0; k < ls.size(); ++k) { const int v = std::max(0, -sobra(c.y0, c.y1, ls[k].y0, ls[k].y1)); if (v < dist) { dist = v; l = int(k); } }
    linhaDe_[size_t(i)] = l;
    // Dois-pontos, igual, reticências na vertical: pedaços pequenos um em cima do outro.
    for (int j = 0; j < i; ++j) if (!corpo(j) && sobra(c.x0, c.x1, m[size_t(j)].x0, m[size_t(j)].x1) * 2 >= std::min(c.w(), m[size_t(j)].w()) && -sobra(c.y0, c.y1, m[size_t(j)].y0, m[size_t(j)].y1) < perto) une(junto, i, j);
  }
  // O %: um traço alto com uma bolinha de cada lado, a da esquerda em cima e a da direita embaixo, do mesmo tamanho. Pelas outras regras
  // ele virava três letras em metade das fontes. Só bolinha de verdade conta: vírgula e aspas ao lado de uma barra são bem menores.
  for (int i = 0; i < n && n < 4000; ++i) if (corpo(i)) {
    const Caixa& barra = m[size_t(i)]; const int H = barra.h(), folga = H * 12 / 100; int a = -1, b = -1;
    if (barra.w() > H * 11 / 10) continue;
    auto bola = [&](const Caixa& c) { return c.h() * 100 >= H * 32 && c.h() * 100 <= H * 72 && c.w() * 100 >= H * 14 && c.w() * 100 <= H * 85; };
    for (int j = 0; j < n; ++j) if (j != i && bola(m[size_t(j)])) {
      const Caixa& c = m[size_t(j)];
      if (c.x0 < barra.x0 + folga && c.x1 > barra.x0 - folga && c.x1 < barra.x1 && std::abs(c.y0 - barra.y0) <= H * 18 / 100 && (a < 0 || c.x1 > m[size_t(a)].x1)) a = j;
      if (c.x1 > barra.x1 - folga && c.x0 < barra.x1 + folga && c.x0 > barra.x0 && std::abs(c.y1 - barra.y1) <= H * 18 / 100 && (b < 0 || c.x0 < m[size_t(b)].x0)) b = j;
    }
    if (a < 0 || b < 0 || a == b) continue;
    const Caixa &p = m[size_t(a)], &q = m[size_t(b)];
    if (std::abs(p.w() - q.w()) * 4 > std::max(p.w(), q.w()) || std::abs(p.h() - q.h()) * 4 > std::max(p.h(), q.h()) || q.y0 - p.y0 < H * 25 / 100) continue;
    une(junto, a, i); une(junto, b, i);
  }
  // Partes da mesma letra uma dentro da outra na horizontal (Ξ, 二): só quando uma cobre quase toda a outra.
  for (int i = 0; i < n; ++i) for (int j = i + 1; j < n && n < 4000; ++j) if (corpo(i) && corpo(j) && linhaDe_[size_t(i)] == linhaDe_[size_t(j)] && sobra(m[size_t(i)].x0, m[size_t(i)].x1, m[size_t(j)].x0, m[size_t(j)].x1) * 10 >= std::min(m[size_t(i)].w(), m[size_t(j)].w()) * 7) une(junto, i, j);
  std::vector<int> letra(static_cast<size_t>(n), -1); std::vector<Letra> L;
  for (int i = 0; i < n; ++i) {
    const int r = raiz(junto, i);
    if (letra[size_t(r)] < 0) { letra[size_t(r)] = int(L.size()); L.emplace_back(); L.back().linha = -1; }
    Letra& k = L[size_t(letra[size_t(i)] = letra[size_t(r)])]; k.c.junta(m[size_t(i)]);
    if (linhaDe_[size_t(i)] >= 0) k.linha = std::max(k.linha, linhaDe_[size_t(i)]);
  }
  for (auto& k : L) k.linha = std::max(k.linha, 0);
  if (ls.empty()) ls.push_back({m[0].y0, m[0].y1});
  // As linhas de cima para baixo, as letras da esquerda para a direita, e as palavras pelo espaço entre elas.
  std::vector<int> lo(ls.size()), nova(ls.size()); std::iota(lo.begin(), lo.end(), 0);
  std::sort(lo.begin(), lo.end(), [&](int a, int b) { return ls[size_t(a)].y0 < ls[size_t(b)].y0; });
  for (size_t i = 0; i < lo.size(); ++i) nova[size_t(lo[i])] = int(i);
  for (auto& k : L) k.linha = nova[size_t(k.linha)];
  std::vector<int> o(L.size()), pos(L.size()); std::iota(o.begin(), o.end(), 0);
  std::sort(o.begin(), o.end(), [&](int a, int b) { const Letra &p = L[size_t(a)], &q = L[size_t(b)]; return p.linha != q.linha ? p.linha < q.linha : p.c.x0 != q.c.x0 ? p.c.x0 < q.c.x0 : a < b; });
  t.linhas.assign(ls.size(), {});
  for (size_t i = 0; i < o.size(); ++i) { pos[size_t(o[i])] = int(i); t.letras.push_back(L[size_t(o[i])]); t.linhas[size_t(t.letras.back().linha)].junta(t.letras.back().c); }
  int palavra = 0;
  for (size_t i = 0; i < t.letras.size();) {
    size_t f = i; while (f < t.letras.size() && t.letras[f].linha == t.letras[i].linha) ++f;
    std::vector<int> v; for (size_t k = i + 1; k < f; ++k) {
      const Caixa &p = t.letras[k - 1].c, &q = t.letras[k].c;
      // Ponto e vírgula têm folga dos lados sem serem espaço.
      const bool ponto = std::min(p.h(), q.h()) * 100 < tipica * 35 && std::max(p.y0, q.y0) > t.linhas[size_t(t.letras[i].linha)].y0 + tipica / 2;
      v.push_back(q.x0 - p.x1 - (ponto ? tipica * 15 / 100 : 0));
    }
    std::vector<int> z(v); std::sort(z.begin(), z.end());
    // O espaço é onde os vãos dão o maior salto: vale para letra apertada e para letra bem afastada.
    const float H = float(std::min(tipica, t.linhas[size_t(t.letras[i].linha)].h())); float corte = 1e9f, salto = H * .12f;
    if (z.size() == 1) corte = H * .42f;
    for (size_t k = 1; k < z.size(); ++k) if (const float d = float(z[k] - z[k - 1]); d > salto && z[k] > H * .15f) { salto = d; corte = (z[k] + z[k - 1]) * .5f; }
    for (size_t k = 1; k < z.size(); ++k) if (float(z[k] - z[k - 1]) > H * .12f && z[k] > H * .3f) { corte = (z[k] + z[k - 1]) * .5f; break; }
    t.letras[i].palavra = palavra;
    for (size_t k = i + 1; k < f; ++k) t.letras[k].palavra = v[k - i - 1] > corte ? ++palavra : palavra;
    ++palavra; i = f;
  }
  t.palavras = palavra;
  // Cada pixel fica com a letra dele; a borda macia e a sombra, com a letra mais próxima.
  std::vector<int> frente, prox;
  for (size_t i = 0; i < tr.size(); ++i) {
    const int d = pos[size_t(letra[size_t(num[i])])];
    for (int x = tr[i].a; x < tr[i].b; ++x) { const int k = tr[i].y * w + x; t.dono[size_t(k)] = d; frente.push_back(k); }
  }
  while (!frente.empty()) {
    prox.clear();
    for (int k : frente) {
      const int x = k % w, d = t.dono[size_t(k)];
      auto vai = [&](int j) { if (t.dono[size_t(j)] < 0 && t.px[size_t(j) * 4 + alfa] > kNada) { t.dono[size_t(j)] = d; prox.push_back(j); } };
      if (x) vai(k - 1);
      if (x + 1 < w) vai(k + 1);
      if (k >= w) vai(k - w);
      if (k + w < w * h) vai(k + w);
    }
    frente.swap(prox);
  }
  for (int y = 0; y < h; ++y) for (int x = 0; x < w; ++x) if (const int d = t.dono[size_t(y) * w + x]; d >= 0) t.letras[size_t(d)].c.junta({x, y, x + 1, y + 1});
}

float acaso(int semente, int i, int k) {  // -1 a 1, sempre o mesmo para a mesma letra
  uint32_t h = uint32_t(semente) * 374761393u + uint32_t(i) * 668265263u + uint32_t(k) * 2246822519u;
  h = (h ^ h >> 13) * 1274126177u; h ^= h >> 16; return float(h & 0xffffff) / 8388607.5f - 1;
}
float curva(int c, float t) {
  t = std::clamp(t, 0.f, 1.f);
  if (t <= 0 || t >= 1) return t;
  const float u = 1 - t;
  switch (c) {
    case CURVA_LINEAR: return t;
    case CURVA_PASSA: return 1 - u * u * (u * 2.70158f - 1.70158f);
    case CURVA_SECO: return 1 - std::pow(2.f, -10 * t) * u;
    case CURVA_ELASTICO: return 1 - std::pow(2.f, -9 * t) * std::cos(t * kPi * 5) * std::min(1.f, u * 5);
    case CURVA_QUICA: {
      const float n = 7.5625f, d = 2.75f; float x = t;
      if (x < 1 / d) return n * x * x;
      if (x < 2 / d) { x -= 1.5f / d; return n * x * x + .75f; }
      if (x < 2.5f / d) { x -= 2.25f / d; return n * x * x + .9375f; }
      x -= 2.625f / d; return n * x * x + .984375f;
    }
    default: return 1 - u * u * u;
  }
}
// O bounce de um pedaço, u segundos depois de chegar. vai: do caminho; pulo: para cima; amassa: 1 = o máximo pedido.
struct Quique { float vai = 0, pulo = 0, amassa = 0; };
bool quica(const Ajustes& a) { return a.quique > 0 || a.quiquePulo > 0 || a.quiqueAmassa > 0; }
float w0(const Ajustes& a) { return (a.quiqueTipo == QUIQUE_VOLTA ? 1.f : 2.f) * kPi * std::max(.1f, a.quiqueRitmo); }
// O primeiro pico de seno que morre fica abaixo de 1. Com isto, Bounce Amount é mesmo o quanto passa.
float cheio(const Ajustes& a) { const float w = w0(a), k = std::max(.5f, a.quiqueCai); return std::min(8.f, std::exp(k * std::atan2(w, k) / w) * std::sqrt(w * w + k * k) / w); }
// Quantos segundos até não se ver mais: daí em diante o texto é o de antes, ponto por ponto.
double descansa(const Ajustes& a) { return quica(a) ? std::log(std::max({a.quique, a.quiquePulo, a.quiqueAmassa}) / 100 * cheio(a) / .0008f + 1) / std::max(.5f, a.quiqueCai) : 0; }
Quique quicar(const Ajustes& a, double u) {
  Quique q; if (u <= 0 || !quica(a) || u >= descansa(a)) return q;
  const float t = float(u), cai = std::exp(-std::max(.5f, a.quiqueCai) * t), s = std::sin(w0(a) * t), n = cheio(a) * cai, r = std::max(.1f, a.quiqueRitmo), sobe = std::min(1.f, t * r * 6);
  const bool volta = a.quiqueTipo == QUIQUE_VOLTA;
  q.vai = (volta ? std::fabs(s) : -s) * n * a.quique / 100; q.pulo = (volta ? std::fabs(s) : s) * n * a.quiquePulo / 100;
  q.amassa = std::cos(2 * kPi * r * t) * cai * sobe * sobe * (3 - 2 * sobe) * a.quiqueAmassa / 100; return q;
}
// Quem vai quicar não freia antes de chegar: a curva do preset cede lugar a uma que bate com a velocidade do bounce.
float chega(const Ajustes& a, float t, float dura) {
  const float e = curva(a.curva, t); if (a.curva == CURVA_LINEAR || !quica(a) || dura <= 0) return e;
  const float m = a.quiqueTipo == QUIQUE_VOLTA ? 3 * std::min(1.f, (a.quique + a.quiquePulo + a.quiqueAmassa) / 10) : std::min(3.f, a.quique / 100 * cheio(a) * w0(a) * dura), k = std::min(1.f, m);
  return e + (t * (3 - t * (3 - t)) + m * t * t * (t - 1) - e) * k;
}
struct Andar { float v, t; bool dela; };  // o andamento de um pedaço, o tempo dele, e se a curva é a da pessoa
struct Pose { float m[9], inv[9], op = 1, tinta = 0, borra = 0; Caixa sai, corta; bool ha = false; };
bool inverte(const float* m, float* r) {
  const float a = m[4] * m[8] - m[5] * m[7], b = m[5] * m[6] - m[3] * m[8], c = m[3] * m[7] - m[4] * m[6], d = m[0] * a + m[1] * b + m[2] * c;
  if (std::fabs(d) < 1e-9f) return false;
  const float i = 1 / d;
  const float v[9] = {a * i, (m[2] * m[7] - m[1] * m[8]) * i, (m[1] * m[5] - m[2] * m[4]) * i, b * i, (m[0] * m[8] - m[2] * m[6]) * i, (m[2] * m[3] - m[0] * m[5]) * i, c * i, (m[1] * m[6] - m[0] * m[7]) * i, (m[0] * m[4] - m[1] * m[3]) * i};
  std::memcpy(r, v, sizeof v); return true;
}
struct Pedaco { Caixa c; int linha = 0; std::vector<int> letras; };

struct Cena {
  const Texto& t; const Ajustes& a; std::vector<Pedaco> p; std::vector<int> de; std::vector<float> vez; float H = 1; Caixa tudo;
  Cena(const Texto& T, const Ajustes& A) : t(T), a(A) {
    de.resize(t.letras.size());
    for (size_t i = 0; i < t.letras.size(); ++i) {
      const Letra& l = t.letras[i]; const int k = a.por == POR_LETRA ? int(i) : a.por == POR_PALAVRA ? l.palavra : a.por == POR_LINHA ? l.linha : 0;
      if (int(p.size()) <= k) p.resize(size_t(k) + 1);
      p[size_t(k)].c.junta(l.c); p[size_t(k)].linha = l.linha; p[size_t(k)].letras.push_back(int(i)); de[i] = k; tudo.junta(l.c);
    }
    std::vector<int> hs; for (const auto& l : t.linhas) hs.push_back(l.h());
    std::sort(hs.begin(), hs.end()); H = float(std::max(4, hs[hs.size() / 2]));
    const int n = int(p.size()); vez.resize(size_t(n));
    std::vector<int> o(static_cast<size_t>(n)); std::iota(o.begin(), o.end(), 0);
    if (a.ordem == ORDEM_SORTEADA) std::sort(o.begin(), o.end(), [&](int x, int y) { const float u = acaso(a.semente, x, 9), v = acaso(a.semente, y, 9); return u != v ? u < v : x < y; });
    for (int i = 0; i < n; ++i) {
      const float u = n > 1 ? float(i) / float(n - 1) : 0, meio = std::fabs(u * 2 - 1);
      vez[size_t(o[size_t(i)])] = a.ordem == ORDEM_INVERSA ? 1 - u : a.ordem == ORDEM_DO_MEIO ? meio : a.ordem == ORDEM_DAS_PONTAS ? 1 - meio : u;
    }
  }
  // Segundos desde que o pedaço chegou (entrada), ou que faltam para ele ir (saída). Negativo: ainda não, ou não se sabe.
  float passo() const { return 1 + (1 / float(p.size()) - 1) * std::clamp(a.atraso, 0.f, 100.f) / 100; }
  double noLugar(int i, const Curva& c, bool saindo) const {
    if (!c.tem || c.ate <= c.de) return -1;
    double x = vez[size_t(i)] * (1 - passo()) + (saindo ? 0 : passo()); if (!c.ha) x = (x - c.de) / (c.ate - c.de);
    if (x > 1.0001 || (saindo && x < 0)) return -1;  // os keyframes param antes de este pedaço chegar
    return saindo ? x * c.dura - c.desde : c.desde - std::max(0., x) * c.dura;
  }
  float levou(const Curva& c) const { return c.tem && c.ate > c.de ? passo() * c.dura / (c.ha ? 1 : c.ate - c.de) : 0; }
  float parte(int i, float P) const {  // o andamento deste pedaço, de 0 a 1
    const float n = float(p.size()), d = 1 + (1 / n - 1) * std::clamp(a.atraso, 0.f, 100.f) / 100;
    return std::clamp((P / 100 - vez[size_t(i)] * (1 - d)) / d, 0.f, 1.f);
  }
  // atras: o rastro olha um pouco antes.
  Andar entrada(int i, float atras = 0) const { const float q = parte(i, (a.cEntra.ha ? a.cEntra.t * 100 : a.entra) - atras); return {a.cEntra.ha ? a.cEntra.em(q) : q, q, a.cEntra.ha}; }
  Andar saida(int i) const { const float q = parte(i, a.cSai.ha ? a.cSai.t * 100 : a.sai); return {a.cSai.ha ? a.cSai.em(q) : q, q, a.cSai.ha}; }
  Pose pose(int i, float atras) const {
    const Pedaco& k = p[size_t(i)]; Pose r;
    if (k.letras.empty()) return r;
    const Andar vem = entrada(i, atras), vai = saida(i); const bool saindo = vai.t > 0, dela = saindo ? vai.dela : vem.dela;
    const float bruto = saindo ? 1 - vai.v : vem.v, e = dela ? bruto : chega(a, bruto, levou(saindo ? a.cSai : a.cEntra)), f0 = 1 - e;  // f = quanto ainda falta para o lugar
    const float lado = saindo && a.saida == SAIDA_OPOSTA ? -1.f : 1.f, s = a.sorteio / 100, liso = std::clamp(dela ? bruto : curva(a.curva == CURVA_LINEAR ? CURVA_LINEAR : CURVA_SUAVE, bruto), 0.f, 1.f);
    // O bounce começa quando o pedaço chega; o da saída acaba quando ele vai.
    const Quique qe = saindo || vem.t < 1 ? Quique{} : quicar(a, noLugar(i, a.cEntra, false)), qs = saindo || vem.t < 1 ? Quique{} : quicar(a, noLugar(i, a.cSai, true));
    const float ls = a.saida == SAIDA_OPOSTA ? -1.f : 1.f, qv = qe.vai + qs.vai * ls, amassa = qe.amassa + qs.amassa;
    const float f = f0 + (a.quiquePos ? qv : 0), fe = f0 + (a.quiqueEsc ? qe.vai + qs.vai : 0), fg = f0 + (a.quiqueGiro ? qv : 0);
    auto sorte = [&](int q) { return 1 + (acaso(a.semente, i, q) - 1) * s; };  // 0 = o valor; 100 = qualquer um entre -valor e +valor
    float dx = a.x * lado * sorte(1) * f, dy = a.y * lado * sorte(2) * f;
    if (a.redemoinho != 0) { const float g = a.redemoinho * f * kPi / 180, c = std::cos(g), z = std::sin(g), x = dx * c - dy * z; dy = dx * z + dy * c; dx = x; }
    dx *= H / 100; dy *= H / 100;
    const float cx = (tudo.x0 + tudo.x1) * .5f; dx += ((k.c.x0 + k.c.x1) * .5f - cx) * a.espaco / 100 * f;
    // O pulo vai para o lado em que o texto já vinha: quem cai do alto afunda, quem sobe passa para cima. Quicando no chão, sempre para cima.
    { const float desce = a.quiqueTipo == QUIQUE_PASSA && a.y * sorte(2) < 0 ? 1.f : -1.f; dy += (qe.pulo + qs.pulo * (a.quiqueTipo == QUIQUE_PASSA ? ls : 1.f)) * desce * H; }
    float ex = std::max(0.f, 1 + (a.escala / 100 - 1) * fe), ey = ex; ex *= std::max(0.f, 1 + (a.escalaX / 100 - 1) * fe);
    // Amassa com o pé no lugar, e alarga o que perde em altura.
    if (amassa != 0) { const float z = std::max(.1f, 1 - amassa), pe = a.ancora == ANCORA_BASE ? 0.f : a.ancora == ANCORA_TOPO ? float(k.c.h()) : k.c.h() * .5f; dy += pe * ey * (1 - z); ey *= z; ex /= std::sqrt(z); }
    float g = a.giro * lado * sorte(3) * fg, gx = a.giroX * lado * sorte(4) * fg, gy = a.giroY * lado * sorte(5) * fg;
    const float fase = float(a.segundos) * a.ritmo * 2 * kPi - float(i) * a.onda / 100 * kPi;
    dy += std::sin(fase) * a.ondaY * H / 100; g += std::sin(fase + .9f) * a.ondaGiro;
    { const float z = 1 + std::sin(fase) * a.ondaEscala / 100; ex *= std::max(0.f, z); ey *= std::max(0.f, z); }
    if (a.tremor > 0) { const int q = int(std::floor(a.segundos * a.ritmo * 12)); dx += acaso(a.semente + q, i, 6) * a.tremor * H / 100; dy += acaso(a.semente + q, i, 7) * a.tremor * H / 100; g += acaso(a.semente + q, i, 8) * a.tremor * .5f; }
    r.op = std::clamp(1 + (a.opacidade / 100 - 1) * (1 - liso), 0.f, 1.f);
    // Quem ainda não começou não aparece, mesmo num preset sem esmaecer: senão o texto inteiro ficaria parado fora do lugar.
    // Com a curva da pessoa o valor pode passar de 0 e voltar no meio do caminho: vale o tempo.
    if (bruto <= 0 && (!dela || (saindo ? vai.t >= 1 : vem.t <= 0))) r.op = 0;
    r.tinta = std::clamp(a.tinta / 100 * (1 - liso), 0.f, 1.f); r.borra = std::max(0.f, a.desfoque * H / 100 * (1 - liso));
    if (r.op <= 0 || ex < 1e-3f || ey < 1e-3f) return r;
    const float ax = a.ancora == ANCORA_ESQUERDA ? float(k.c.x0) : a.ancora == ANCORA_DIREITA ? float(k.c.x1) : (k.c.x0 + k.c.x1) * .5f, ay = a.ancora == ANCORA_BASE ? float(k.c.y1) : a.ancora == ANCORA_TOPO ? float(k.c.y0) : (k.c.y0 + k.c.y1) * .5f;
    // Escala, giros X, Y e Z em volta da âncora, com perspectiva, e o deslocamento.
    const float rz = g * kPi / 180, rx = gx * kPi / 180, ry = gy * kPi / 180, cz = std::cos(rz), sz = std::sin(rz), cX = std::cos(rx), sX = std::sin(rx), cY = std::cos(ry), sY = std::sin(ry), D = H * 5;
    const float A = ex * cY * cz, B = ey * (sX * sY * cz - cX * sz), C = ex * cY * sz, E = ey * (sX * sY * sz + cX * cz), G = -ex * sY, I = ey * sX * cY;
    const float px = ax + dx, py = ay + dy, wx = G / D, wy = I / D;  // w = 1 + z / D
    const float M[9] = {A + px * wx, B + px * wy, 0, C + py * wx, E + py * wy, 0, wx, wy, 1};
    for (int l = 0; l < 3; ++l) { r.m[l * 3] = M[l * 3]; r.m[l * 3 + 1] = M[l * 3 + 1]; r.m[l * 3 + 2] = (l == 0 ? px : l == 1 ? py : 1) - M[l * 3] * ax - M[l * 3 + 1] * ay; }
    if (!inverte(r.m, r.inv)) return r;
    const float sb = r.borra * 1.5f + 1; float x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f;
    for (int q = 0; q < 4; ++q) {
      const float x = q & 1 ? k.c.x1 + sb : k.c.x0 - sb, y = q & 2 ? k.c.y1 + sb : k.c.y0 - sb, W = r.m[6] * x + r.m[7] * y + r.m[8];
      if (W < .05f) return r;  // passou para trás da câmera
      const float X = (r.m[0] * x + r.m[1] * y + r.m[2]) / W, Y = (r.m[3] * x + r.m[4] * y + r.m[5]) / W;
      x0 = std::min(x0, X); x1 = std::max(x1, X); y0 = std::min(y0, Y); y1 = std::max(y1, Y);
    }
    r.corta = {0, 0, t.w, t.h};
    // Quem já chegou não tem o que esconder: a máscara cortaria o bounce.
    if (a.mascara && bruto < 1) { const Caixa& l = t.linhas[size_t(k.linha)]; const int m = int(H * .06f) + 1; r.corta.y0 = std::max(0, std::min(l.y0, k.c.y0) - m); r.corta.y1 = std::min(t.h, std::max(l.y1, k.c.y1) + m); }
    r.sai = {std::max(r.corta.x0, int(std::floor(std::max(x0, -1e6f)))), std::max(r.corta.y0, int(std::floor(std::max(y0, -1e6f)))), std::min(r.corta.x1, int(std::ceil(std::min(x1, 1e6f)))), std::min(r.corta.y1, int(std::ceil(std::min(y1, 1e6f))))};
    r.ha = r.sai.w() > 0 && r.sai.h() > 0; return r;
  }
};
// O pedaço desfocado, num quadro só dele. Três passadas de média = quase um desfoque gaussiano.
// Desfoque largo não guarda detalhe: o quadro encolhe k vezes, e a memória e a conta k² vezes. Em tamanho cheio, a margem do desfoque
// fazia uma letra em 4K com Blur 300 passar de 200 MB, e o texto inteiro de vários GB. Até uns 10 px, k = 1: a conta de sempre.
struct Borrada { Caixa c; int k = 1, w = 0, h = 0, n = 1; float f = 0; std::vector<float> px; size_t bytes() const { return size_t(w) * h * 16; } };  // média de n vizinhos de cada lado, mais f do seguinte
Borrada medir(const Cena& s, int i, float raio) {
  Borrada b; b.n = std::max(1, int(raio * .5f + .5f)); b.k = std::max(1, b.n / 3);
  if (b.k > 1) {
    // Encolher pela média e voltar pela reta já desfocam um pouco. Cada passada dá um terço do que falta para o mesmo desfoque do tamanho cheio.
    const float k = float(b.k), v = (float(b.n * b.n + b.n) - (k * k - 1) / 12 - k * k / 6) / (3 * k * k);
    int n = 1; while (float((n + 1) * (n + 2)) / 3 <= v) ++n;
    b.n = n; b.f = std::clamp((v * float(2 * n + 1) - float(n * (n + 1) * (2 * n + 1)) / 3) / (2 * (float((n + 1) * (n + 1)) - v)), 0.f, 1.f);
  }
  const Caixa& p = s.p[size_t(i)].c; const int m = (b.n + (b.f > 0)) * 3 + 1;
  b.w = (p.w() + b.k - 1) / b.k + 2 * m; b.h = (p.h() + b.k - 1) / b.k + 2 * m; b.c = {p.x0 - m * b.k, p.y0 - m * b.k, 0, 0}; b.c.x1 = b.c.x0 + b.w * b.k; b.c.y1 = b.c.y0 + b.h * b.k;
  return b;
}
void borrar(const Cena& s, int i, Borrada& b) {
  const Caixa& p = s.p[size_t(i)].c; const int w = b.w, h = b.h, r = b.n; const float peso = 1.f / float(b.k * b.k), q = 1.f / (float(2 * r + 1) + 2 * b.f), f = b.f;
  b.px.assign(size_t(w) * h * 4, 0); std::vector<float> o(size_t(std::max(w, h)) * 4);  // uma linha só, e não outra cópia do quadro
  for (int y = p.y0; y < p.y1; ++y) for (int x = p.x0, X = (p.x0 - b.c.x0) / b.k, resto = 0; x < p.x1; ++x) {
    const size_t k = size_t(y) * s.t.w + x; if (const int d = s.t.dono[k]; d >= 0 && s.de[size_t(d)] == i) { float* e = &b.px[(size_t((y - b.c.y0) / b.k) * w + X) * 4]; const float* de = s.t.em(x, y); for (int z = 0; z < 4; ++z) e[z] += de[z] * peso; }
    if (++resto == b.k) { resto = 0; ++X; }
  }
  auto passa = [&](int n, int linhas, size_t passo, size_t entre) { for (int l = 0; l < linhas; ++l) {
    float* d = &b.px[size_t(l) * entre]; const float* e = o.data(); float v[4] = {};
    for (int k = 0; k < n; ++k) std::memcpy(&o[size_t(k) * 4], d + size_t(k) * passo, 16);
    for (int k = 0; k < std::min(r, n); ++k) for (int z = 0; z < 4; ++z) v[z] += e[k * 4 + z];
    for (int k = 0; k < n; ++k) for (int z = 0; z < 4; ++z) {
      if (k + r < n) v[z] += e[(k + r) * 4 + z];
      if (k - r - 1 >= 0) v[z] -= e[(k - r - 1) * 4 + z];
      const float ponta = f > 0 ? ((k + r + 1 < n ? e[(k + r + 1) * 4 + z] : 0) + (k - r - 1 >= 0 ? e[(k - r - 1) * 4 + z] : 0)) * f : 0;
      d[size_t(k) * passo + z] = std::max(0.f, (v[z] + ponta) * q);
    }
  } };
  for (int k = 0; k < 3; ++k) { passa(w, h, 4, size_t(w) * 4); passa(h, w, size_t(w) * 4, 4); }
}
struct Guardado { uint64_t m; std::shared_ptr<const Texto> t; };
std::list<Guardado> g_lidos; std::mutex g_lidosM;
} // namespace

void Caixa::junta(const Caixa& c) { x0 = std::min(x0, c.x0); y0 = std::min(y0, c.y0); x1 = std::max(x1, c.x1); y1 = std::max(y1, c.y1); }

std::shared_ptr<const Texto> ler(const Quadro& q) {
  const uint64_t m = marca(q);
  { std::lock_guard<std::mutex> l(g_lidosM); for (auto i = g_lidos.begin(); i != g_lidos.end(); ++i) if (i->m == m) { g_lidos.splice(g_lidos.begin(), g_lidos, i); return i->t; } }
  auto t = std::make_shared<Texto>(); t->w = q.larg; t->h = q.alt; t->px.resize(size_t(q.larg) * q.alt * 4);
  pool().run(q.alt, [&](int a, int b) { for (int y = a; y < b; ++y) linhaPara(q, y, &t->px[size_t(y) * q.larg * 4]); });
  separar(*t, q.alfa);
  // Fica só o pedaço do quadro que tem letra: inteiro, cada texto em 4K segurava 166 MB até o Premiere fechar.
  Caixa c; for (const auto& k : t->letras) c.junta(k.c); if (t->letras.empty()) c = {0, 0, 0, 0};
  if (c.w() < t->w || c.h() < t->h) {
    for (int y = 0; y < c.h(); ++y) std::memmove(&t->px[size_t(y) * c.w() * 4], &t->px[(size_t(y + c.y0) * t->w + c.x0) * 4], size_t(c.w()) * 16);
    t->px.resize(size_t(c.w()) * c.h() * 4); t->px.shrink_to_fit();
  }
  t->area = c;
  auto bytes = [](const Texto& x) { return (x.px.size() + x.dono.size()) * 4; };
  std::lock_guard<std::mutex> l(g_lidosM);
  for (const auto& g : g_lidos) if (g.m == m) return g.t;  // outro quadro leu o mesmo texto ao mesmo tempo
  g_lidos.push_front({m, t}); size_t junto = 0; for (const auto& g : g_lidos) junto += bytes(*g.t);
  while (g_lidos.size() > 1 && (g_lidos.size() > 3 || junto > kGuardado)) { junto -= bytes(*g_lidos.back().t); g_lidos.pop_back(); }
  return t;
}
float Curva::em(float q) const {
  if (n < 2 || q <= 0) return n ? v[0] : 0;
  for (int i = 1; i < n; ++i) if (q <= x[i]) { const float d = x[i] - x[i - 1]; return d > 0 ? v[i - 1] + (v[i] - v[i - 1]) * (q - x[i - 1]) / d : v[i]; }
  return v[n - 1];
}
bool parado(const Ajustes& a) {
  if (quica(a)) { const double d = descansa(a); if ((a.cEntra.tem && a.cEntra.desde > 0 && a.cEntra.desde < a.cEntra.dura + d) || (a.cSai.tem && a.cSai.desde > -d && a.cSai.desde < a.cSai.dura)) return false; }
  return a.entra >= 100 && a.sai <= 0 && (!a.cEntra.ha || a.cEntra.t >= 1) && (!a.cSai.ha || a.cSai.t <= 0) && a.ondaY == 0 && a.ondaGiro == 0 && a.ondaEscala == 0 && a.tremor <= 0;
}
void copiar(const Quadro& in, const Quadro& out) {
  const int b = std::min(in.larg, out.larg) * (in.flutua ? 16 : 4);
  for (int y = 0; y < std::min(in.alt, out.alt); ++y) std::memcpy(static_cast<uint8_t*>(out.dados) + ptrdiff_t(y) * out.passo, static_cast<const uint8_t*>(in.dados) + ptrdiff_t(y) * in.passo, size_t(b));
}
void animar(const Texto& t, const Ajustes& a, const Quadro& in, const Quadro& out) {
  if (t.letras.empty() || parado(a)) { copiar(in, out); return; }
  const Cena s(t, a); const int n = int(s.p.size()), al = in.alfa, ecos = std::clamp(a.rastro, 0, 12);
  struct Desenho { Pose p; int i; Borrada b; }; std::vector<Desenho> v;
  for (int e = ecos; e >= 0; --e) for (int i = 0; i < n; ++i) {  // o rastro vai embaixo
    const float anda = a.sai > 0 || (a.cSai.ha && a.cSai.t > 0) ? 0.f : float(e) * 1.6f;
    if (e && (s.entrada(i, anda).t >= 1 || s.entrada(i).t <= 0)) continue;
    Desenho d{s.pose(i, anda), i, {}};
    if (e) d.p.op *= .55f * (1 - float(e) / float(ecos + 1));
    if (d.p.ha && d.p.op > .002f) { if (d.p.borra >= .7f) d.b = medir(s, i, d.p.borra); v.push_back(std::move(d)); }
  }
  const int w = std::min(t.w, out.larg);
  // As peças desfocadas vivem só enquanto se desenham: quando não cabem num lote, um lote por vez, de trás para a frente, por cima de
  // uma tela. Todas juntas, com Trail 12, eram 13 cópias do texto na memória.
  std::unique_ptr<float[]> tela; const size_t larg = size_t(out.larg) * 4;
  size_t de = 0;
  do {
    size_t ate = de, junto = 0; while (ate < v.size() && (ate == de || junto + v[ate].b.bytes() <= kLote)) junto += v[ate++].b.bytes();
    if (ate < v.size() && !tela) tela.reset(new float[larg * size_t(out.alt)]);
    pool().run(int(ate - de), [&](int x, int y) { for (size_t k = de + size_t(x); k < de + size_t(y); ++k) if (v[k].b.w) borrar(s, v[k].i, v[k].b); });
    pool().run(out.alt, [&](int ya, int yb) {
      std::vector<float> uma(tela ? 0 : larg);
      for (int y = ya; y < yb; ++y) {
        float* l = tela ? &tela[size_t(y) * larg] : uma.data(); if (!tela || !de) std::fill(l, l + larg, 0.f);
        for (size_t qual = de; qual < ate; ++qual) {
          const Desenho& d = v[qual]; const Pose& p = d.p; if (y < p.sai.y0 || y >= p.sai.y1) continue;
          const Borrada& b = d.b; const bool encolheu = b.k > 1; const float ik = 1 / float(b.k); const int b0x = encolheu ? 0 : b.c.x0, b0y = encolheu ? 0 : b.c.y0;
          for (int x = p.sai.x0; x < std::min(w, p.sai.x1); ++x) {
            const float X = x + .5f, Y = y + .5f, W = p.inv[6] * X + p.inv[7] * Y + p.inv[8]; if (W <= 1e-6f) continue;
            float u = (p.inv[0] * X + p.inv[1] * Y + p.inv[2]) / W - .5f, z = (p.inv[3] * X + p.inv[4] * Y + p.inv[5]) / W - .5f;
            if (!(std::fabs(u) < 1e6f && std::fabs(z) < 1e6f)) continue;
            if (encolheu) { u = (u + .5f - b.c.x0) * ik - .5f; z = (z + .5f - b.c.y0) * ik - .5f; }
            const int ix = int(std::floor(u)), iy = int(std::floor(z)); const float fx = u - ix, fy = z - iy; float c[4] = {};
            for (int q = 0; q < 4; ++q) {
              const int sx = ix + (q & 1), sy = iy + (q >> 1); const float k = (q & 1 ? fx : 1 - fx) * (q >> 1 ? fy : 1 - fy); const float* o;
              if (k <= 0) continue;
              if (b.w) { const int bx = sx - b0x, by = sy - b0y; if (bx < 0 || by < 0 || bx >= b.w || by >= b.h) continue; o = &b.px[(size_t(by) * b.w + bx) * 4]; }
              else { if (sx < 0 || sy < 0 || sx >= t.w || sy >= t.h) continue; const size_t g = size_t(sy) * t.w + sx; const int dn = t.dono[g]; if (dn < 0 || s.de[size_t(dn)] != d.i) continue; o = t.em(sx, sy); }
              for (int m = 0; m < 4; ++m) c[m] += o[m] * k;
            }
            if (c[al] <= 0) continue;
            if (p.tinta > 0) for (int m = 0, j = 0; m < 4; ++m) if (m != al) c[m] += (a.cor[j++] * c[al] - c[m]) * p.tinta;
            const float r = 1 - c[al] * p.op; float* e = l + size_t(x) * 4;
            for (int m = 0; m < 4; ++m) e[m] = c[m] * p.op + e[m] * r;
          }
        }
        if (ate == v.size()) linhaDe(out, y, l);
      }
    });
    for (; de < ate; ++de) std::vector<float>().swap(v[de].b.px);
  } while (de < v.size());
}
void encerrar() { { std::lock_guard<std::mutex> l(g_lidosM); g_lidos.clear(); } thr::shutdownPool(); }
} // namespace txt
