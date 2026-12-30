#include "preparo.h"
#include <cstring>
#include <cstdlib>
#include <deque>
#include <string>
#define WIN32_LEAN_AND_MEAN
#include <windows.h>

namespace pup {
namespace {
std::mutex g_m;
uint64_t mistura(uint64_t h, const void* p, size_t n) {
  const uint8_t* b = static_cast<const uint8_t*>(p);
  for (; n >= 8; n -= 8, b += 8) { uint64_t v; std::memcpy(&v, b, 8); h = (h ^ v) * 0x9E3779B97F4A7C15ull; h ^= h >> 32; }
  uint64_t v = 0; std::memcpy(&v, b, n);
  h = (h ^ v ^ n) * 0x9E3779B97F4A7C15ull;
  return h ^ (h >> 29);
}
template <class T> struct Guarda { // as últimas usadas
  size_t max;
  std::deque<std::pair<uint64_t, std::shared_ptr<const T>>> v;
  bool achar(uint64_t k, std::shared_ptr<const T>& o) {
    for (size_t i = 0; i < v.size(); ++i) if (v[i].first == k) { auto e = v[i]; v.erase(v.begin() + ptrdiff_t(i)); v.push_front(e); o = e.second; return true; }
    return false;
  }
  void por(uint64_t k, std::shared_ptr<const T> o) { v.push_front({k, std::move(o)}); if (v.size() > max) v.pop_back(); }
};
Guarda<Malha> g_malhas{16, {}};
Guarda<Pronta> g_prontas{32, {}};
} // namespace

std::shared_ptr<const Pronta> preparar(const Silhueta& s, const Pinos& p, int densidade) {
  if (parado(p)) return nullptr;
  const int d[4] = {s.larg, s.alt, densidade, p.n};
  uint64_t k = mistura(mistura(1469598103934665603ull, d, sizeof d), s.tem.data(), s.tem.size());
  for (int i = 0; i < p.n; ++i) k = mistura(k, &p.v[i].rx, 8);
  uint64_t q = k;
  for (int i = 0; i < p.n; ++i) q = mistura(q, &p.v[i].px, 8);
  std::shared_ptr<const Malha> m;
  std::shared_ptr<const Pronta> r;
  bool temMalha;
  {
    std::lock_guard<std::mutex> l(g_m);
    if (g_prontas.achar(q, r)) return r;
    temMalha = g_malhas.achar(k, m);
  }
  if (!temMalha) { m = Malha::criar(s, p, densidade); std::lock_guard<std::mutex> l(g_m); g_malhas.por(k, m); }
  if (m) {
    auto n = std::make_shared<Pronta>();
    n->malha = m;
    m->pose(p, n->x, n->y);
    n->folga = folga(n->x, n->y, s.larg, s.alt);
    r = n;
  }
  std::lock_guard<std::mutex> l(g_m);
  g_prontas.por(q, r);
  return r;
}

std::shared_ptr<const Desenho> Pronta::desenho(int w, int h, int ox, int oy) const {
  const int k[4] = {w, h, ox, oy};
  std::lock_guard<std::mutex> l(m_);
  if (ultimo_ && !std::memcmp(k, chave_, sizeof k)) return ultimo_;
  auto d = std::make_shared<Desenho>();
  d->montar(*malha, x, y, w, h, ox, oy);
  std::memcpy(chave_, k, sizeof k);
  ultimo_ = d;
  return ultimo_;
}

void esquecer() { std::lock_guard<std::mutex> l(g_m); g_malhas.v.clear(); g_prontas.v.clear(); }

static const std::string& pasta() {
  static const std::string p = [] { char b[MAX_PATH] = {}; const DWORD n = GetEnvironmentVariableA("LOCALAPPDATA", b, MAX_PATH); return n && n < MAX_PATH ? std::string(b) + "\\ThresholdMods\\" : std::string(); }();
  return p;
}
bool registrando() {
  static const bool r = !pasta().empty() && GetFileAttributesA((pasta() + "puppet-registrar").c_str()) != INVALID_FILE_ATTRIBUTES;
  return r;
}
void anotar(const char* f, ...) {
  if (!registrando()) return;
  static std::mutex m;
  std::lock_guard<std::mutex> l(m);
  static FILE* a = _fsopen((pasta() + "puppet-registro.txt").c_str(), "w", 0x40 /* outros leem */);
  static long linhas = 0;
  if (!a || ++linhas > 200000) return;
  std::fprintf(a, "%llu ", static_cast<unsigned long long>(GetTickCount64()));
  va_list v; va_start(v, f); std::vfprintf(a, f, v); va_end(v);
  std::fputc('\n', a); std::fflush(a);
}
} // namespace pup
