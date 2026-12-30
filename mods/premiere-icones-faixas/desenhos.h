// Os desenhos dos tipos de faixa, numa grade de 16 por 16. São formas, e não imagens: ficam nítidas em qualquer escala do Windows.
#pragma once
#include <algorithm>
#include <cmath>
#include <initializer_list>
#include <vector>
namespace desenhos {
// Distância até a beirada da forma: negativa dentro dela.
struct Ponto { float x, y; };
inline float traco(Ponto p, float x0, float y0, float x1, float y1, float largo = 1.3f) {
    const float dx = x1 - x0, dy = y1 - y0, c = dx * dx + dy * dy, t = c > 0 ? std::clamp(((p.x - x0) * dx + (p.y - y0) * dy) / c, 0.f, 1.f) : 0;
    return std::hypot(p.x - x0 - t * dx, p.y - y0 - t * dy) - largo / 2;
}
inline float bola(Ponto p, float x, float y, float r) { return std::hypot(p.x - x, p.y - y) - r; }
inline float caixa(Ponto p, float x0, float y0, float x1, float y1, float r) {
    const float qx = std::abs(p.x - (x0 + x1) / 2) - (x1 - x0) / 2 + r, qy = std::abs(p.y - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
    return std::hypot(std::max(qx, 0.f), std::max(qy, 0.f)) + std::min(std::max(qx, qy), 0.f) - r;
}
inline float contorno(float d, float largo = 1.3f) { return std::abs(d) - largo / 2; }
inline float poligono(Ponto p, std::initializer_list<Ponto> l) {
    const Ponto* v = l.begin();
    const int n = (int)l.size();
    float d = 1e9f;
    bool dentro = false;
    for (int i = 0, j = n - 1; i < n; j = i++) {
        d = std::min(d, traco(p, v[j].x, v[j].y, v[i].x, v[i].y, 0));
        if ((v[i].y > p.y) != (v[j].y > p.y) && p.x < (v[j].x - v[i].x) * (p.y - v[i].y) / (v[j].y - v[i].y) + v[i].x) dentro = !dentro;
    }
    return dentro ? -d : d;
}
inline float forma(char tipo, Ponto p) {
    auto junta = [](std::initializer_list<float> l) { return std::min(l); };
    switch (tipo) {
    case 'v': return junta({caixa(p, 1.2f, 4, 10.4f, 12, 1.6f), poligono(p, {{11.4f, 7.2f}, {14.8f, 4.8f}, {14.8f, 11.2f}, {11.4f, 8.8f}})});                    // câmera
    case 'i': return junta({contorno(caixa(p, 1.8f, 2.8f, 14.2f, 13.2f, 1.6f)), bola(p, 5.3f, 6.2f, 1.2f), traco(p, 2.6f, 12, 6.6f, 8.8f), traco(p, 6.6f, 8.8f, 8.6f, 10.4f), traco(p, 8.6f, 10.4f, 10.8f, 8), traco(p, 10.8f, 8, 13.6f, 10.8f)});  // foto
    case 't': return junta({traco(p, 3.2f, 3.4f, 12.8f, 3.4f, 1.6f), traco(p, 8, 3.4f, 8, 12.8f, 1.6f), traco(p, 3.2f, 3.4f, 3.2f, 5.2f, 1.6f), traco(p, 12.8f, 3.4f, 12.8f, 5.2f, 1.6f), traco(p, 6.2f, 12.8f, 9.8f, 12.8f, 1.6f)});  // T
    case 'a': return junta({contorno(bola(p, 8, 8, 5.6f)), std::max(bola(p, 8, 8, 5.6f), p.x - 8)});                                                          // meio a meio
    case 'n': return junta({caixa(p, 1.6f, 5.8f, 10.6f, 13.4f, 1.4f), traco(p, 5, 2.9f, 13.4f, 2.9f), traco(p, 13.4f, 2.9f, 13.4f, 10.4f)});                   // uma dentro da outra
    case 'c': return junta({contorno(caixa(p, 1.6f, 3.2f, 14.4f, 12.8f, 1.8f)), traco(p, 4.2f, 7.6f, 7, 7.6f), traco(p, 9.2f, 7.6f, 11.8f, 7.6f), traco(p, 4.2f, 10.2f, 9.4f, 10.2f)});  // legenda
    case 'z': return junta({contorno(caixa(p, 1.8f, 2.4f, 14.2f, 10.8f, 2.6f)), poligono(p, {{4, 10.8f}, {8, 10.8f}, {4.4f, 14.2f}}), traco(p, 5.4f, 5.8f, 5.4f, 7.4f), traco(p, 8, 4.8f, 8, 8.4f), traco(p, 10.6f, 5.8f, 10.6f, 7.4f)});  // fala
    case 'u': return junta({bola(p, 4.6f, 12, 2.1f), bola(p, 11.4f, 10.6f, 2.1f), traco(p, 6.1f, 12, 6.1f, 4), traco(p, 12.9f, 10.6f, 12.9f, 2.6f), traco(p, 6.1f, 4.2f, 12.9f, 2.8f, 2)});  // notas
    case 'e': return poligono(p, {{9.8f, 1.2f}, {3.2f, 9.2f}, {7.2f, 9.2f}, {6.2f, 14.8f}, {12.8f, 6.6f}, {8.8f, 6.6f}});                                       // raio
    case 'o': return junta({traco(p, 2.6f, 6.8f, 2.6f, 9.2f, 1.5f), traco(p, 5.3f, 4.4f, 5.3f, 11.6f, 1.5f), traco(p, 8, 2.6f, 8, 13.4f, 1.5f), traco(p, 10.7f, 5, 10.7f, 11, 1.5f), traco(p, 13.4f, 6.8f, 13.4f, 9.2f, 1.5f)});  // onda
    }
    return 1e9f;
}
// Quanto da forma cobre o ponto (x, y) da tela, de 0 a 1. e: pontos da tela por ponto da grade.
inline float tinta(char tipo, float x, float y, float e) { return std::clamp(.5f - forma(tipo, {x / e, y / e}) * e, 0.f, 1.f); }
}  // namespace desenhos
