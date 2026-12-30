// O pixel do Puppet na placa, um texto só para o OpenCL (puppet.cl) e o HLSL (puppet.hlsl).
// Antes de incluir: FN, PARAMS, PASS, ARG(f), MK4, FLOOR, SRC(i, j) = pixel BGRA da imagem,
// DADO(i) = palavra do Desenho e DADOF(i) = a mesma palavra como float.

FN float4 pupTap(PARAMS, int i, int j) {
  float4 c;
  if (i < 0 || j < 0 || i >= ARG(inW) || j >= ARG(inH)) return MK4(0.0f, 0.0f, 0.0f, 0.0f);
  c = SRC(i, j);
  c.x *= c.w; c.y *= c.w; c.z *= c.w;
  return c;
}

FN float4 pupPixel(PARAMS, int x, int y) {
  if (ARG(copia) != 0) {
    const int sx = x + ARG(ox), sy = y + ARG(oy);
    if (sx < 0 || sy < 0 || sx >= ARG(inW) || sy >= ARG(inH)) return MK4(0.0f, 0.0f, 0.0f, 0.0f);
    return SRC(sx, sy);
  }
  float4 r = MK4(0.0f, 0.0f, 0.0f, 0.0f);
  const float px = (float)x + 0.5f, py = (float)y + 0.5f;
  const int b = (y / PUP_BLOCO) * ARG(blocosX) + x / PUP_BLOCO;
  const int ini = (int)DADO(b);
  // Da frente para trás: quando já está opaco, o que está atrás nem é lido.
  for (int k = (int)DADO(b + 1) - 1; k >= ini; --k) {
    const int t = ARG(triEm) + (int)DADO(k) * PUP_PALAVRAS;
    const int sinais = (int)DADO(t + 15);
    const float e0 = DADOF(t) * px + DADOF(t + 1) * py + DADOF(t + 2);
    if ((e0 < 0.0f) != ((sinais & 1) != 0)) continue;
    const float e1 = DADOF(t + 3) * px + DADOF(t + 4) * py + DADOF(t + 5);
    if ((e1 < 0.0f) != ((sinais & 2) != 0)) continue;
    const float e2 = DADOF(t + 6) * px + DADOF(t + 7) * py + DADOF(t + 8);
    if ((e2 < 0.0f) != ((sinais & 4) != 0)) continue;
    const float u = DADOF(t + 9) * px + DADOF(t + 10) * py + DADOF(t + 11) - 0.5f;
    const float v = DADOF(t + 12) * px + DADOF(t + 13) * py + DADOF(t + 14) - 0.5f;
    const float fu = FLOOR(u), fv = FLOOR(v);
    const int i = (int)fu, j = (int)fv;
    const float a = u - fu, d = v - fv;
    float4 c = pupTap(PASS, i, j) * ((1.0f - a) * (1.0f - d));
    c += pupTap(PASS, i + 1, j) * (a * (1.0f - d));
    c += pupTap(PASS, i, j + 1) * ((1.0f - a) * d);
    c += pupTap(PASS, i + 1, j + 1) * (a * d);
    r += c * (1.0f - r.w);
    if (r.w > 0.9999f) break;
  }
  if (r.w > 0.0f) { const float inv = 1.0f / r.w; r.x *= inv; r.y *= inv; r.z *= inv; }
  return r;
}

// 1 = há imagem na casa (cx, cy) da silhueta. A casa 0 e a última são a folga: valem o que vale a beirada.
FN int pupCasa(PARAMS, int cx, int cy) {
  const int m = ARG(maior), c1 = PUP_CASAS - 1;
  const int x0 = min(max((cx - 1) * m / PUP_CASAS, 0), ARG(inW) - 1), x1 = min(max((cx * m + c1) / PUP_CASAS, 1), ARG(inW));
  const int y0 = min(max((cy - 1) * m / PUP_CASAS, 0), ARG(inH) - 1), y1 = min(max((cy * m + c1) / PUP_CASAS, 1), ARG(inH));
  for (int y = y0; y < y1; ++y)
    for (int x = x0; x < x1; ++x)
      if (SRC(x, y).w > PUP_CORTE) return 1;
  return 0;
}
