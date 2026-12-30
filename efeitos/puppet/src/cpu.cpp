#include "cpu.h"
#include "args.h"
#include "pool.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <emmintrin.h>

namespace pup {
namespace {
inline const uint8_t* linha(const Quadro& q, int y) { return static_cast<const uint8_t*>(q.dados) + ptrdiff_t(q.passo) * y; }

template <bool F> struct Pix;
template <> struct Pix<true> {
  static const int tam = 16;
  static float alfa(const uint8_t* p, int a) { return reinterpret_cast<const float*>(p)[a]; }
  static __m128 ler(const uint8_t* p) { return _mm_loadu_ps(reinterpret_cast<const float*>(p)); }
  static void por(uint8_t* p, __m128 v) { _mm_storeu_ps(reinterpret_cast<float*>(p), v); }
};
template <> struct Pix<false> {
  static const int tam = 4;
  static float alfa(const uint8_t* p, int a) { return p[a] * (1.f / 255); }
  static __m128 ler(const uint8_t* p) {
    int32_t i; std::memcpy(&i, p, 4);
    const __m128i z = _mm_setzero_si128(), v = _mm_unpacklo_epi16(_mm_unpacklo_epi8(_mm_cvtsi32_si128(i), z), z);
    return _mm_mul_ps(_mm_cvtepi32_ps(v), _mm_set1_ps(1.f / 255));
  }
  static void por(uint8_t* p, __m128 v) {
    __m128i i = _mm_cvtps_epi32(_mm_mul_ps(v, _mm_set1_ps(255)));
    i = _mm_packs_epi32(i, i); i = _mm_packus_epi16(i, i);
    const int32_t r = _mm_cvtsi128_si32(i); std::memcpy(p, &r, 4);
  }
};

// A é a posição do alfa: 0 ou 3.
template <int A> inline __m128 alfaEm(__m128 v) { return _mm_shuffle_ps(v, v, _MM_SHUFFLE(A, A, A, A)); }
template <int A> inline __m128 mascara() { return _mm_castsi128_ps(A == 3 ? _mm_setr_epi32(0, 0, 0, -1) : _mm_setr_epi32(-1, 0, 0, 0)); }
template <int A> inline __m128 troca(__m128 cor, __m128 alfa) { const __m128 m = mascara<A>(); return _mm_or_ps(_mm_andnot_ps(m, cor), _mm_and_ps(m, alfa)); }

template <bool F, int A> inline __m128 tap(const Quadro& q, int i, int j) {
  if (unsigned(i) >= unsigned(q.larg) || unsigned(j) >= unsigned(q.alt)) return _mm_setzero_ps();
  const __m128 c = Pix<F>::ler(linha(q, j) + ptrdiff_t(i) * Pix<F>::tam);
  return troca<A>(_mm_mul_ps(c, alfaEm<A>(c)), c);
}

template <bool F, int A> void blocos(const Desenho& d, const Quadro& in, const Quadro& out, int by) {
  const uint32_t* D = d.dados.data();
  const int y0 = by * kBloco, y1 = std::min(y0 + kBloco, out.alt);
  for (int bx = 0; bx < d.bx; ++bx) {
    const int x0 = bx * kBloco, x1 = std::min(x0 + kBloco, out.larg), b = by * d.bx + bx;
    const int ini = int(D[b]), fim = int(D[b + 1]);
    __m128 acc[kBloco * kBloco];
    std::memset(acc, 0, sizeof acc);
    for (int k = fim - 1; k >= ini; --k) {
      const uint32_t* t = D + d.triEm + size_t(D[k]) * kPalavras;
      float f[15]; std::memcpy(f, t, sizeof f);
      const uint32_t s = t[15];
      for (int y = y0; y < y1; ++y) {
        const float py = float(y) + 0.5f;
        for (int x = x0; x < x1; ++x) {
          const float px = float(x) + 0.5f;
          if ((f[0] * px + f[1] * py + f[2] < 0) != ((s & 1) != 0) || (f[3] * px + f[4] * py + f[5] < 0) != ((s & 2) != 0) ||
              (f[6] * px + f[7] * py + f[8] < 0) != ((s & 4) != 0)) continue;
          __m128& r = acc[(y - y0) * kBloco + x - x0];
          const float ja = _mm_cvtss_f32(alfaEm<A>(r));
          if (ja > 0.9999f) continue;
          const float u = f[9] * px + f[10] * py + f[11] - 0.5f, v = f[12] * px + f[13] * py + f[14] - 0.5f;
          const float fu = std::floor(u), fv = std::floor(v), a = u - fu, e = v - fv;
          const int i = int(fu), j = int(fv);
          __m128 c = _mm_mul_ps(tap<F, A>(in, i, j), _mm_set1_ps((1 - a) * (1 - e)));
          c = _mm_add_ps(c, _mm_mul_ps(tap<F, A>(in, i + 1, j), _mm_set1_ps(a * (1 - e))));
          c = _mm_add_ps(c, _mm_mul_ps(tap<F, A>(in, i, j + 1), _mm_set1_ps((1 - a) * e)));
          c = _mm_add_ps(c, _mm_mul_ps(tap<F, A>(in, i + 1, j + 1), _mm_set1_ps(a * e)));
          r = _mm_add_ps(r, _mm_mul_ps(c, _mm_set1_ps(1 - ja)));
        }
      }
    }
    for (int y = y0; y < y1; ++y) {
      uint8_t* o = const_cast<uint8_t*>(linha(out, y)) + ptrdiff_t(x0) * Pix<F>::tam;
      for (int x = x0; x < x1; ++x, o += Pix<F>::tam) {
        const __m128 r = acc[(y - y0) * kBloco + x - x0], a = alfaEm<A>(r);
        Pix<F>::por(o, _mm_cvtss_f32(a) > 0 ? troca<A>(_mm_div_ps(r, a), r) : _mm_setzero_ps());
      }
    }
  }
}

static_assert(PUP_CASAS == kCasas, "a silhueta da placa e a da CPU têm as mesmas casas");
template <bool F> void silhueta(const Quadro& q, Silhueta& s) {
  std::vector<int> xs(size_t(s.cols) * 2);
  for (int c = 0; c < s.cols; ++c) s.faixa(c, q.larg, xs[size_t(c) * 2], xs[size_t(c) * 2 + 1]);
  thr::parallelRows(s.lins, [&](int j) {
    int y0, y1;
    s.faixa(j, q.alt, y0, y1);
    uint8_t* tem = &s.tem[size_t(j) * s.cols];
    for (int y = y0; y < y1; ++y) {
      const uint8_t* p = linha(q, y);
      for (int c = 0; c < s.cols; ++c) {
        if (tem[c]) continue;
        for (int x = xs[size_t(c) * 2]; x < xs[size_t(c) * 2 + 1]; ++x)
          if (Pix<F>::alfa(p + ptrdiff_t(x) * Pix<F>::tam, q.alfa) > PUP_CORTE * (F ? 1 : 0.9f)) { tem[c] = 1; break; }
      }
    }
  });
}
} // namespace

void lerSilhueta(const Quadro& q, Silhueta& s) {
  s.medir(q.larg, q.alt);
  if (q.flutua) silhueta<true>(q, s); else silhueta<false>(q, s);
}

void desenhar(const Desenho& d, const Quadro& in, const Quadro& out) {
  auto f = in.flutua ? (in.alfa ? blocos<true, 3> : blocos<true, 0>) : (in.alfa ? blocos<false, 3> : blocos<false, 0>);
  thr::parallelRows(d.by, [&](int j) { f(d, in, out, j); });
}

void copiar(const Quadro& in, const Quadro& out, int ox, int oy) {
  const int tam = in.flutua ? 16 : 4, x0 = std::clamp(-ox, 0, out.larg), x1 = std::clamp(in.larg - ox, x0, out.larg);
  for (int y = 0; y < out.alt; ++y) {
    uint8_t* o = const_cast<uint8_t*>(linha(out, y));
    const int sy = y + oy;
    if (sy < 0 || sy >= in.alt || x1 <= x0) { std::memset(o, 0, size_t(out.larg) * tam); continue; }
    std::memset(o, 0, size_t(x0) * tam);
    std::memcpy(o + size_t(x0) * tam, linha(in, sy) + size_t(x0 + ox) * tam, size_t(x1 - x0) * tam);
    std::memset(o + size_t(x1) * tam, 0, size_t(out.larg - x1) * tam);
  }
}

void encerrar() { thr::shutdownPool(); }
} // namespace pup
