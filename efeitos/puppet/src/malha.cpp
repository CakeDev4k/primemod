#include "malha.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <emmintrin.h>

namespace pup {

void Silhueta::medir(int w, int h) {
  larg = w; alt = h;
  maior = std::max({w, h, 1});
  cols = (w * kCasas + maior - 1) / maior + 2;
  lins = (h * kCasas + maior - 1) / maior + 2;
  tem.assign(size_t(cols) * lins, 0);
}

bool parado(const Pinos& p) {
  for (int i = 0; i < p.n; ++i)
    if (std::fabs(p.v[i].px - p.v[i].rx) > 1e-3f || std::fabs(p.v[i].py - p.v[i].ry) > 1e-3f) return false;
  return true;
}

// Lados e diagonais de um quadrado, com o peso de cada um. As diagonais seguram o cisalhamento.
static const int kLig[6][2] = {{0, 1}, {2, 3}, {0, 2}, {1, 3}, {0, 3}, {1, 2}};
static const float kPeso[6] = {1, 1, 1, 1, 0.5f, 0.5f};
static const float kPrende = 1000.f;   // força do pino contra a malha

std::shared_ptr<const Malha> Malha::criar(const Silhueta& s, const Pinos& pinos, int densidade) {
  // O tamanho do quadrado sai do tamanho da figura, não do quadro: um boneco pequeno numa imagem
  // grande ganha a mesma malha. Em múltiplos da casa, para não tremer quando a silhueta muda pouco.
  int x0 = s.cols, x1 = -1, y0 = s.lins, y1 = -1;
  for (int j = 0; j < s.lins; ++j)
    for (int i = 0; i < s.cols; ++i)
      if (s.tem[size_t(j) * s.cols + i]) { x0 = std::min(x0, i); x1 = std::max(x1, i); y0 = std::min(y0, j); y1 = std::max(y1, j); }
  if (x1 < 0 || pinos.n <= 0) return nullptr;
  const int maior = std::max(x1 - x0, y1 - y0) + 1;
  const int k = std::max(1, int(std::lround(double(maior) / std::clamp(densidade, 8, 96))));
  const int gc = (s.cols + k - 1) / k, gl = (s.lins + k - 1) / k;

  auto m = std::make_shared<Malha>();
  const float lado = float(k) * s.lado(), folga = s.lado();
  m->lado_ = lado;
  std::vector<int> qual(size_t(gc) * gl, -1);
  std::vector<std::pair<int, int>> onde;
  for (int j = 0; j < gl; ++j)
    for (int i = 0; i < gc; ++i) {
      bool tem = false;
      for (int b = j * k; b < std::min((j + 1) * k, s.lins) && !tem; ++b)
        for (int a = i * k; a < std::min((i + 1) * k, s.cols) && !tem; ++a) tem = s.tem[size_t(b) * s.cols + a] != 0;
      if (tem) { qual[size_t(j) * gc + i] = int(onde.size()); onde.push_back({i, j}); }
    }
  const int nc = int(onde.size());

  // Pedaços ligados por um lado. Um canto só não liga: o quadrado giraria solto em volta dele.
  std::vector<int> viz(size_t(nc) * 4), pedaco(nc, -1);
  for (int c = 0; c < nc; ++c) {
    const auto [i, j] = onde[c];
    const int d[4][2] = {{i - 1, j}, {i + 1, j}, {i, j - 1}, {i, j + 1}};
    for (int q = 0; q < 4; ++q) {
      const bool dentro = d[q][0] >= 0 && d[q][0] < gc && d[q][1] >= 0 && d[q][1] < gl;
      const int o = dentro ? qual[size_t(d[q][1]) * gc + d[q][0]] : -1;
      viz[size_t(c) * 4 + q] = o < 0 ? c : o;
    }
  }
  int np = 0;
  std::vector<int> fila;
  for (int c = 0; c < nc; ++c) {
    if (pedaco[c] >= 0) continue;
    fila.assign(1, c);
    pedaco[c] = np;
    for (size_t f = 0; f < fila.size(); ++f)
      for (int q = 0; q < 4; ++q) {
        const int o = viz[size_t(fila[f]) * 4 + q];
        if (pedaco[o] < 0) { pedaco[o] = np; fila.push_back(o); }
      }
    ++np;
  }

  // Vértices por (nó da grade, pedaço): dois pedaços que só se tocam num canto não dividem o vértice.
  std::vector<std::pair<int64_t, int>> chaves; // nó*np+pedaço
  std::vector<Cel> cels(nc);
  chaves.reserve(size_t(nc) * 4);
  auto chave = [&](int c, int q) {
    const auto [i, j] = onde[c];
    return (int64_t(j + (q >> 1)) * (gc + 1) + i + (q & 1)) * np + pedaco[c];
  };
  std::vector<int64_t> nos;
  nos.reserve(size_t(nc) * 4);
  for (int c = 0; c < nc; ++c) for (int q = 0; q < 4; ++q) nos.push_back(chave(c, q));
  std::sort(nos.begin(), nos.end());
  nos.erase(std::unique(nos.begin(), nos.end()), nos.end());
  const int nv = int(nos.size());
  m->rx_.resize(nv); m->ry_.resize(nv); m->grupo_.resize(nv);
  for (int v = 0; v < nv; ++v) {
    const int64_t no = nos[v] / np;
    m->grupo_[v] = int(nos[v] % np);
    m->rx_[v] = float(no % (gc + 1)) * lado - folga;
    m->ry_[v] = float(no / (gc + 1)) * lado - folga;
  }
  for (int c = 0; c < nc; ++c)
    for (int q = 0; q < 4; ++q) cels[c].v[q] = int(std::lower_bound(nos.begin(), nos.end(), chave(c, q)) - nos.begin());

  // Cada pino se cola no quadrado mais perto de onde foi posto, até dois quadrados de distância.
  m->preso_.assign(np, 0);
  bool algum = false;
  int semente[kMaxPinos];
  for (int p = 0; p < pinos.n; ++p) {
    semente[p] = -1;
    float melhor = 2 * lado;
    const float x = pinos.v[p].rx, y = pinos.v[p].ry;
    for (int c = 0; c < nc; ++c) {
      const float cx = m->rx_[cels[c].v[0]], cy = m->ry_[cels[c].v[0]];
      const float ex = std::max({cx - x, 0.f, x - cx - lado}), ey = std::max({cy - y, 0.f, y - cy - lado});
      const float d = std::sqrt(ex * ex + ey * ey);
      if (d < melhor) { melhor = d; semente[p] = c; }
    }
    if (semente[p] < 0) continue;
    const int v0 = cels[semente[p]].v[0];
    const float qx = std::clamp(x, m->rx_[v0], m->rx_[v0] + lado), qy = std::clamp(y, m->ry_[v0], m->ry_[v0] + lado);
    const float a = (qx - m->rx_[v0]) / lado, b = (qy - m->ry_[v0]) / lado;
    Cola& k2 = m->cola_[p];
    k2.cel = semente[p];
    k2.w[0] = (1 - a) * (1 - b); k2.w[1] = a * (1 - b); k2.w[2] = (1 - a) * b; k2.w[3] = a * b;
    k2.dx = qx - x; k2.dy = qy - y;
    m->preso_[pedaco[k2.cel]] = 1;
    algum = true;
  }
  if (!algum) return nullptr;

  // Quem fica na frente quando a imagem dobra sobre si: a região do pino criado por último.
  std::vector<int> dono(nc, -1);
  fila.clear();
  for (int p = pinos.n - 1; p >= 0; --p)
    if (semente[p] >= 0 && dono[semente[p]] < 0) { dono[semente[p]] = p; fila.push_back(semente[p]); }
  for (size_t f = 0; f < fila.size(); ++f)
    for (int q = 0; q < 4; ++q) {
      const int o = viz[size_t(fila[f]) * 4 + q];
      if (dono[o] < 0) { dono[o] = dono[fila[f]]; fila.push_back(o); }
    }
  std::vector<int> seq(nc), nova(nc);
  for (int c = 0; c < nc; ++c) seq[c] = c;
  std::stable_sort(seq.begin(), seq.end(), [&](int a, int b) { return dono[a] < dono[b]; });
  for (int c = 0; c < nc; ++c) nova[seq[c]] = c;
  m->cel_.resize(nc); m->viz_.resize(size_t(nc) * 4);
  for (int c = 0; c < nc; ++c) {
    m->cel_[c] = cels[seq[c]];
    for (int q = 0; q < 4; ++q) m->viz_[size_t(c) * 4 + q] = nova[viz[size_t(seq[c]) * 4 + q]];
  }
  for (int p = 0; p < pinos.n; ++p) if (m->cola_[p].cel >= 0) m->cola_[p].cel = nova[m->cola_[p].cel];

  // Ordem das linhas: varre pelo lado menor da figura, que deixa o perfil da matriz estreito.
  const bool deitada = x1 - x0 >= y1 - y0;
  m->ordem_.clear();
  for (int v = 0; v < nv; ++v) if (m->preso_[m->grupo_[v]]) m->ordem_.push_back(v);
  std::sort(m->ordem_.begin(), m->ordem_.end(), [&](int a, int b) {
    if (m->grupo_[a] != m->grupo_[b]) return m->grupo_[a] < m->grupo_[b];
    const float a1 = deitada ? m->rx_[a] : m->ry_[a], b1 = deitada ? m->rx_[b] : m->ry_[b];
    if (a1 != b1) return a1 < b1;
    return (deitada ? m->ry_[a] : m->rx_[a]) < (deitada ? m->ry_[b] : m->rx_[b]);
  });
  const int n = int(m->ordem_.size());
  m->lugar_.assign(nv, -1);
  for (int i = 0; i < n; ++i) m->lugar_[m->ordem_[i]] = i;

  std::vector<int>&ini = m->ini_, &pos = m->pos_;
  ini.resize(n); pos.resize(size_t(n) + 1);
  for (int i = 0; i < n; ++i) ini[i] = i;
  auto toca = [&](const Cel& c) {
    int menor = n;
    for (int v : c.v) menor = std::min(menor, m->lugar_[v]);
    for (int v : c.v) ini[m->lugar_[v]] = std::min(ini[m->lugar_[v]], menor);
  };
  for (const Cel& c : m->cel_) if (m->lugar_[c.v[0]] >= 0) toca(c);
  pos[0] = 0;
  for (int i = 0; i < n; ++i) pos[i + 1] = pos[i] + (i - ini[i]) + 1;
  std::vector<double> a(size_t(pos[n]), 0.0);
  auto soma = [&](int i, int j, double w) { if (i < j) std::swap(i, j); a[size_t(pos[i]) + (j - ini[i])] += w; };
  for (const Cel& c : m->cel_) {
    if (m->lugar_[c.v[0]] < 0) continue;
    for (int e = 0; e < 6; ++e) {
      const int i = m->lugar_[c.v[kLig[e][0]]], j = m->lugar_[c.v[kLig[e][1]]];
      soma(i, i, kPeso[e]); soma(j, j, kPeso[e]); soma(i, j, -kPeso[e]);
    }
  }
  for (int p = 0; p < pinos.n; ++p) {
    const Cola& k2 = m->cola_[p];
    if (k2.cel < 0) continue;
    for (int s1 = 0; s1 < 4; ++s1)
      for (int s2 = 0; s2 <= s1; ++s2)
        soma(m->lugar_[m->cel_[k2.cel].v[s1]], m->lugar_[m->cel_[k2.cel].v[s2]], double(kPrende) * k2.w[s1] * k2.w[s2]);
  }
  // Cholesky em perfil: A = L Lt.
  for (int i = 0; i < n; ++i) {
    double* li = &a[size_t(pos[i])] - ini[i];
    for (int j = ini[i]; j < i; ++j) {
      const double* lj = &a[size_t(pos[j])] - ini[j];
      double t = li[j];
      int q = std::max(ini[i], ini[j]);
      __m128d s2 = _mm_setzero_pd();
      for (; q + 1 < j; q += 2) s2 = _mm_add_pd(s2, _mm_mul_pd(_mm_loadu_pd(li + q), _mm_loadu_pd(lj + q)));
      double b2[2]; _mm_storeu_pd(b2, s2); t -= b2[0] + b2[1];
      for (; q < j; ++q) t -= li[q] * lj[q];
      li[j] = t / lj[j];
    }
    double t = li[i];
    for (int q = ini[i]; q < i; ++q) t -= li[q] * li[q];
    li[i] = std::sqrt(std::max(t, 1e-9));
  }
  m->l_.resize(a.size());
  for (size_t i = 0; i < a.size(); ++i) m->l_[i] = float(a[i]);
  m->inv_.resize(n);
  for (int i = 0; i < n; ++i) m->inv_[i] = float(1.0 / a[size_t(pos[i]) + (i - ini[i])]);
  return m;
}

// Primeira aproximação: cada vértice segue os pinos do pedaço dele num movimento rígido, pesado pela
// distância (Schaefer 2006). Parte perto da resposta, então poucas voltas do ARAP bastam.
static void rigido(const Pinos& P, const bool* vale, float x, float y, float& ox, float& oy) {
  float sw = 0, cx = 0, cy = 0, qx = 0, qy = 0, w[kMaxPinos];
  for (int i = 0; i < P.n; ++i) {
    if (!vale[i]) { w[i] = 0; continue; }
    const float dx = P.v[i].rx - x, dy = P.v[i].ry - y;
    w[i] = 1.f / (dx * dx + dy * dy + 1.f);
    sw += w[i]; cx += w[i] * P.v[i].rx; cy += w[i] * P.v[i].ry; qx += w[i] * P.v[i].px; qy += w[i] * P.v[i].py;
  }
  cx /= sw; cy /= sw; qx /= sw; qy /= sw;
  float a = 0, b = 0;
  for (int i = 0; i < P.n; ++i) {
    const float rx = P.v[i].rx - cx, ry = P.v[i].ry - cy, tx = P.v[i].px - qx, ty = P.v[i].py - qy;
    a += w[i] * (rx * tx + ry * ty); b += w[i] * (rx * ty - ry * tx);
  }
  const float d = std::sqrt(a * a + b * b);
  if (d > 1e-9f) { a /= d; b /= d; } else { a = 1; b = 0; }
  const float dx = x - cx, dy = y - cy;
  ox = qx + a * dx - b * dy; oy = qy + b * dx + a * dy;
}

void Malha::pose(const Pinos& P, std::vector<float>& x, std::vector<float>& y) const {
  const int nv = vertices(), n = int(ordem_.size()), nc = quadrados();
  x = rx_; y = ry_;
  if (parado(P)) return;
  // Os pinos de cada pedaço, já descontando o quanto o pino ficou fora da figura.
  std::vector<uint8_t> vale(preso_.size() * kMaxPinos, 0);
  for (int p = 0; p < P.n; ++p) if (cola_[p].cel >= 0) vale[size_t(grupo_[cel_[cola_[p].cel].v[0]]) * kMaxPinos + p] = 1;
  for (int v = 0; v < nv; ++v)
    if (preso_[grupo_[v]]) rigido(P, reinterpret_cast<const bool*>(&vale[size_t(grupo_[v]) * kMaxPinos]), rx_[v], ry_[v], x[v], y[v]);

  // x e y lado a lado, na ordem das linhas: as duas contas andam juntas no mesmo registrador.
  std::vector<float> f(size_t(n) * 2), base(size_t(n) * 2, 0.f), rot(size_t(nc) * 2), liso(size_t(nc) * 2);
  for (int p = 0; p < P.n; ++p) {
    const Cola& k = cola_[p];
    if (k.cel < 0) continue;
    for (int q = 0; q < 4; ++q) {
      const int i = lugar_[cel_[k.cel].v[q]];
      base[size_t(i) * 2] += kPrende * k.w[q] * (P.v[p].px + k.dx);
      base[size_t(i) * 2 + 1] += kPrende * k.w[q] * (P.v[p].py + k.dy);
    }
  }
  const float L = lado_;
  // Cada volta sozinha anda pouco, e a parte solta (um pé longe dos pinos) seria a última a chegar. O passo de Chebyshev usa
  // as duas últimas voltas para adiantar as próximas: em 40 chega aonde se chegava em centenas.
  const int kVoltas = 40, kCalma = 6;
  const float kRo = 0.96f;
  std::vector<float> ax(x), ay(y); // a volta anterior
  float omega = 1;
  for (int volta = 0; volta < kVoltas; ++volta) {
    // Local: o giro que melhor leva cada quadrado do repouso para onde está. Num quadrado regular a
    // conta com os quatro lados e as duas diagonais se resume a esta soma.
    for (int c = 0; c < nc; ++c) {
      const int* v = cel_[c].v;
      const float hx = (x[v[1]] - x[v[0]]) + (x[v[3]] - x[v[2]]), hy = (y[v[1]] - y[v[0]]) + (y[v[3]] - y[v[2]]);
      const float wx = (x[v[2]] - x[v[0]]) + (x[v[3]] - x[v[1]]), wy = (y[v[2]] - y[v[0]]) + (y[v[3]] - y[v[1]]);
      rot[size_t(c) * 2] = hx + wy; rot[size_t(c) * 2 + 1] = hy - wx;
    }
    // Mistura com os vizinhos: sem isto a imagem faz bico em volta do pino.
    for (int c = 0; c < nc; ++c) {
      const int* v = &viz_[size_t(c) * 4];
      float a = rot[size_t(c) * 2], b = rot[size_t(c) * 2 + 1];
      for (int q = 0; q < 4; ++q) { a += 0.5f * rot[size_t(v[q]) * 2]; b += 0.5f * rot[size_t(v[q]) * 2 + 1]; }
      const float d = std::sqrt(a * a + b * b);
      if (d > 1e-6f) { a /= d; b /= d; } else { a = 1; b = 0; }
      liso[size_t(c) * 2] = a; liso[size_t(c) * 2 + 1] = b;
    }
    // Global: as posições que melhor obedecem a todos os giros e aos pinos.
    f = base;
    for (int c = 0; c < nc; ++c) {
      const int* v = cel_[c].v;
      if (lugar_[v[0]] < 0) continue;
      const float a = liso[size_t(c) * 2] * L, b = liso[size_t(c) * 2 + 1] * L;
      // Lados: (L,0) gira para (a,b); (0,L) para (-b,a). Diagonais com peso 0,5.
      const float px[6] = {a, a, -b, -b, 0.5f * (a - b), 0.5f * (-a - b)}, py[6] = {b, b, a, a, 0.5f * (b + a), 0.5f * (-b + a)};
      for (int e = 0; e < 6; ++e) {
        const size_t i = size_t(lugar_[v[kLig[e][0]]]) * 2, j = size_t(lugar_[v[kLig[e][1]]]) * 2;
        f[i] -= px[e]; f[i + 1] -= py[e]; f[j] += px[e]; f[j + 1] += py[e];
      }
    }
    // L z = f, depois Lt u = z.
    for (int i = 0; i < n; ++i) {
      const float* li = &l_[size_t(pos_[i])];
      const float* z = &f[size_t(ini_[i]) * 2];
      const int k = i - ini_[i];
      __m128 s = _mm_setzero_ps(), s2 = _mm_setzero_ps();
      int q = 0;
      for (; q + 3 < k; q += 4) {
        const __m128 w = _mm_loadu_ps(li + q);
        s = _mm_add_ps(s, _mm_mul_ps(_mm_unpacklo_ps(w, w), _mm_loadu_ps(z + 2 * q)));
        s2 = _mm_add_ps(s2, _mm_mul_ps(_mm_unpackhi_ps(w, w), _mm_loadu_ps(z + 2 * q + 4)));
      }
      float t[4]; _mm_storeu_ps(t, _mm_add_ps(s, s2));
      float a = t[0] + t[2], b = t[1] + t[3];
      for (; q < k; ++q) { a += li[q] * z[2 * q]; b += li[q] * z[2 * q + 1]; }
      f[size_t(i) * 2] = (f[size_t(i) * 2] - a) * inv_[i];
      f[size_t(i) * 2 + 1] = (f[size_t(i) * 2 + 1] - b) * inv_[i];
    }
    float anda = 0;
    omega = volta < kCalma ? 1.f : volta == kCalma ? 2 / (2 - kRo * kRo) : 4 / (4 - kRo * kRo * omega);
    const bool ultima = volta == kVoltas - 1;
    for (int i = n - 1; i >= 0; --i) {
      const float a = f[size_t(i) * 2] * inv_[i], b = f[size_t(i) * 2 + 1] * inv_[i];
      const int v = ordem_[i];
      anda = std::max({anda, std::fabs(a - x[v]), std::fabs(b - y[v])});
      const float qx = x[v], qy = y[v];
      x[v] = ultima ? a : omega * (a - ax[v]) + ax[v];
      y[v] = ultima ? b : omega * (b - ay[v]) + ay[v];
      ax[v] = qx; ay[v] = qy;
      const float* li = &l_[size_t(pos_[i])];
      float* z = &f[size_t(ini_[i]) * 2];
      const int k = i - ini_[i];
      const __m128 u = _mm_setr_ps(a, b, a, b);
      int q = 0;
      for (; q + 3 < k; q += 4) {
        const __m128 w = _mm_loadu_ps(li + q);
        _mm_storeu_ps(z + 2 * q, _mm_sub_ps(_mm_loadu_ps(z + 2 * q), _mm_mul_ps(_mm_unpacklo_ps(w, w), u)));
        _mm_storeu_ps(z + 2 * q + 4, _mm_sub_ps(_mm_loadu_ps(z + 2 * q + 4), _mm_mul_ps(_mm_unpackhi_ps(w, w), u)));
      }
      for (; q < k; ++q) { z[2 * q] -= li[q] * a; z[2 * q + 1] -= li[q] * b; }
    }
    if (anda < 0.0008f * L) break; // na medida do quadrado, para parar na mesma volta em qualquer resolução
  }
}

Folga folga(const std::vector<float>& x, const std::vector<float>& y, int w, int h) {
  float x0 = 0, x1 = float(w), y0 = 0, y1 = float(h);
  for (size_t i = 0; i < x.size(); ++i) { x0 = std::min(x0, x[i]); x1 = std::max(x1, x[i]); y0 = std::min(y0, y[i]); y1 = std::max(y1, y[i]); }
  auto fora = [](float v) { return v <= 1.5f ? 0 : int(std::ceil(v)); }; // a malha já nasce um pixel para fora
  return {fora(-x0), fora(-y0), fora(x1 - float(w)), fora(y1 - float(h))};
}

void Desenho::montar(const Malha& m, const std::vector<float>& x, const std::vector<float>& y, int w, int h, int ox, int oy) {
  larg = w; alt = h;
  bx = (w + kBloco - 1) / kBloco; by = (h + kBloco - 1) / kBloco;
  const int nb = bx * by;
  struct Tri { uint32_t p[kPalavras]; };
  static thread_local std::vector<Tri> tris;
  static thread_local std::vector<uint64_t> pares; // bloco << 32 | triângulo
  tris.clear(); pares.clear();
  std::vector<uint32_t> conta(size_t(nb) + 1, 0);
  for (const Malha::Cel& c : m.cel_) {
    const int t[2][3] = {{c.v[0], c.v[1], c.v[2]}, {c.v[2], c.v[1], c.v[3]}};
    for (const auto& v : t) {
      const double X[3] = {double(x[v[0]]) - ox, double(x[v[1]]) - ox, double(x[v[2]]) - ox};
      const double Y[3] = {double(y[v[0]]) - oy, double(y[v[1]]) - oy, double(y[v[2]]) - oy};
      const double area = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]);
      if (!(std::fabs(area) > 1e-3)) continue;
      const int i0 = std::max(0, int(std::floor((std::min({X[0], X[1], X[2]})) / kBloco))), i1 = std::min(bx - 1, int(std::floor(std::max({X[0], X[1], X[2]}) / kBloco)));
      const int j0 = std::max(0, int(std::floor((std::min({Y[0], Y[1], Y[2]})) / kBloco))), j1 = std::min(by - 1, int(std::floor(std::max({Y[0], Y[1], Y[2]}) / kBloco)));
      if (i0 > i1 || j0 > j1) continue;
      Tri r;
      uint32_t sinais = 0;
      float lados[3][3];
      double fora[3];
      for (int e = 0; e < 3; ++e) {
        // O lado é calculado sempre do vértice menor para o maior: os dois triângulos que o dividem
        // fazem a mesma conta, bit a bit, e cada pixel cai em exatamente um deles.
        int a = e, b = (e + 1) % 3;
        const bool troca = v[a] > v[b];
        if (troca) std::swap(a, b);
        const double la = -(Y[b] - Y[a]), lb = X[b] - X[a];
        lados[e][0] = float(la); lados[e][1] = float(lb); lados[e][2] = float(-(la * X[a] + lb * Y[a]));
        const bool menos = (area > 0) == troca;
        if (menos) sinais |= 1u << e;
        fora[e] = menos ? -1 : 1;
      }
      const float U[3] = {m.rx_[v[0]], m.rx_[v[1]], m.rx_[v[2]]}, V[3] = {m.ry_[v[0]], m.ry_[v[1]], m.ry_[v[2]]};
      auto plano = [&](const float* q, float* s) {
        const double d1 = double(q[1]) - q[0], d2 = double(q[2]) - q[0];
        const double gx = (d1 * (Y[2] - Y[0]) - d2 * (Y[1] - Y[0])) / area, gy = (d2 * (X[1] - X[0]) - d1 * (X[2] - X[0])) / area;
        s[0] = float(gx); s[1] = float(gy); s[2] = float(q[0] - gx * X[0] - gy * Y[0]);
      };
      float uv[6];
      plano(U, uv); plano(V, uv + 3);
      std::memcpy(r.p, lados, 36); std::memcpy(r.p + 9, uv, 24); r.p[15] = sinais;
      const uint32_t id = uint32_t(tris.size());
      bool usado = false;
      for (int j = j0; j <= j1; ++j)
        for (int i = i0; i <= i1; ++i) {
          bool dentro = true;
          if (i1 > i0 || j1 > j0)
            for (int e = 0; e < 3 && dentro; ++e) { // o canto do bloco mais para dentro do lado
              const double a = lados[e][0] * fora[e], b = lados[e][1] * fora[e];
              dentro = a * (a > 0 ? (i + 1) * kBloco : i * kBloco) + b * (b > 0 ? (j + 1) * kBloco : j * kBloco) + lados[e][2] * fora[e] >= -0.5;
            }
          if (!dentro) continue;
          const uint32_t bl = uint32_t(j * bx + i);
          pares.push_back(uint64_t(bl) << 32 | id); ++conta[size_t(bl) + 1]; usado = true;
        }
      if (usado) tris.push_back(r);
    }
  }
  for (int i = 0; i < nb; ++i) conta[size_t(i) + 1] += conta[i];
  triEm = uint32_t(nb + 1 + pares.size());
  dados.resize(size_t(triEm) + tris.size() * kPalavras);
  for (int i = 0; i <= nb; ++i) dados[i] = conta[i] + uint32_t(nb + 1);
  for (uint64_t p : pares) dados[size_t(nb) + 1 + conta[size_t(p >> 32)]++] = uint32_t(p);
  if (!tris.empty()) std::memcpy(&dados[triEm], tris.data(), tris.size() * sizeof(Tri));
}

} // namespace pup
