// Um boneco desenhado por conta, para os testes não dependerem de arquivo.
#pragma once
#include <algorithm>
#include <cmath>
#include <vector>
#include "../src/cpu.h"
struct Cena { int w, h; std::vector<float> p; };
inline float capsula(float x, float y, float ax, float ay, float bx, float by, float r) {
  const float vx = bx - ax, vy = by - ay, t = std::clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy + 1e-6f), 0.f, 1.f);
  return std::hypot(x - ax - t * vx, y - ay - t * vy) - r;
}
inline Cena boneco(int w, int h) {
  Cena c{w, h, std::vector<float>(size_t(w) * h * 4)};
  const float s = h / 1080.f, ox = w / 2.f - 960 * s;
  for (int y = 0; y < h; ++y)
    for (int x = 0; x < w; ++x) {
      const float X = (x + .5f - ox) / s, Y = (y + .5f) / s;
      const float d = std::min({capsula(X, Y, 960, 420, 960, 700, 95), capsula(X, Y, 960, 230, 960, 231, 110), capsula(X, Y, 900, 400, 620, 520, 38),
        capsula(X, Y, 1020, 400, 1300, 520, 38), capsula(X, Y, 920, 760, 860, 1000, 45), capsula(X, Y, 1000, 760, 1060, 1000, 45)});
      float* p = &c.p[(size_t(y) * w + x) * 4];
      const bool q = (int(std::floor(X / 24)) + int(std::floor(Y / 24))) & 1;
      p[0] = q ? .25f : .75f; p[1] = q ? .55f : .7f; p[2] = q ? .95f : .3f; p[3] = std::clamp(.5f - d * s, 0.f, 1.f);
    }
  return c;
}
inline pup::Quadro quadro(Cena& c) { return {c.p.data(), c.w * 16, c.w, c.h, true, 3}; }
