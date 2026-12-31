// Que tempo está em cada ponto da timeline.
//
// O Premiere não conta a um mod nem o zoom nem a rolagem. Os números em cima da régua dizem tudo, e vale o que eles disserem.
// Se não dá para ler (outro formato de tempo, painel estreito), o script sabe onde cada clipe começa e termina, e onde a
// agulha está; e a imagem mostra os riscos da régua, as beiradas dos clipes e a agulha. O zoom certo é o que põe tudo no
// lugar. Se dois servem quase igual, a resposta é "não sei": melhor não mostrar nada do que mostrar o quadro errado.
#pragma once
#include <algorithm>
#include <cmath>
#include <vector>
#include "achar.h"
#include "letras.h"
namespace tempo {
using achar::Foto;
struct Tempo {
    bool ok = false;
    double x0 = 0, t0 = 0, porPx = 0;  // o ponto x0 é o quadro t0, e cada ponto vale porPx quadros
    double passo = 0, vao = 0;       // a distância entre dois riscos da régua, e entre dois números, em pontos; 0 se não se sabe
    double em(double x) const { return t0 + (x - x0) * porPx; }
    double onde(double t) const { return x0 + (t - t0) / porPx; }
};
struct Cena {
    std::vector<double> bordas;  // começo e fim dos clipes, em quadros, em ordem
    double agulha = -1, fim = 0;
    int fps = 24;
    double zero = 0;     // o quadro que a régua chama de 00:00:00:00
    Tempo antes;         // o último trecho que se soube ao certo
    bool pula = false;   // 29,97 com "drop frame": a régua pula números para não atrasar
};

// A distância exata entre os riscos: a de um para o outro varia de um ponto, a do primeiro ao último não.
bool compasso(const Foto& f, int y, const achar::Regua& r, double& ini, double& passo) {
    std::vector<int> xs;
    for (int x = std::max(4, r.esq - 1); x < std::min(f.w - 4, r.dir + 3);) {
        int n = 0;
        while (n < 4 && x + n < f.w - 4 && achar::dif(f.em(x + n, y), f.em(x - 1, y)) > 40) n++;
        if (n >= 1 && n <= 3) { xs.push_back(x); x += n + 1; } else x += std::max(1, n);
    }
    if (xs.size() < 4) return false;
    // O compasso certo é o que põe todos os riscos na mesma batida. Contar de um em um erraria se faltasse algum, ou se a
    // pontinha da agulha parecesse mais um.
    double forca = 0, fase = 0;
    const double fino = std::min(.02, .3 * r.vao / (xs.back() - xs[0]));
    for (double p = r.vao - 1; p <= r.vao + 1; p += fino) {
        double c = 0, s = 0;
        for (int x : xs) { const double a = 2 * 3.14159265358979 * (x - xs[0]) / p; c += std::cos(a); s += std::sin(a); }
        if (const double n = std::hypot(c, s); n > forca) { forca = n; passo = p; fase = std::atan2(s, c) * p / (2 * 3.14159265358979); }
    }
    if (forca < .75 * xs.size()) return false;
    ini = xs[0] + fase;
    std::vector<std::pair<int, int>> bons;
    for (int x : xs) if (const int n = (int)std::lround((x - ini) / passo); std::abs(x - ini - n * passo) < 1.2) bons.push_back({n, x});
    if (bons.size() < 4) return false;
    double sn = 0, sx = 0, snn = 0, snx = 0;
    for (auto [n, x] : bons) { sn += n; sx += x; snn += (double)n * n; snx += (double)n * x; }
    const double m = (double)bons.size(), d = m * snn - sn * sn;
    if (d <= 0) return false;
    passo = (m * snx - sn * sx) / d;
    ini = (sx - passo * sn) / m;
    return passo > 3;
}
// Em cada coluna, o maior degrau de cor de pé: é o que a beirada de um clipe faz.
std::vector<int> degraus(const Foto& f, const achar::Linha& l) {
    std::vector<int> r(f.w, 0), agora(f.w, 0);
    for (int y = l.regua + (int)(6 * l.e); y < std::min(f.h, l.fundo); y++) for (int x = l.esq + 1; x < l.dir; x++) {
        if (achar::dif(f.em(x, y), f.em(x - 1, y)) > 12) r[x] = std::max(r[x], ++agora[x]); else agora[x] = 0;
    }
    return r;
}
// Logo abaixo da régua, a linha do que falta renderizar só muda de cor onde um clipe começa ou acaba, mesmo com as faixas
// deles roladas para fora da tela.
std::vector<int> barra(const Foto& f, const achar::Linha& l, double agulha) {
    std::vector<int> r;
    const int y = l.regua + (int)(3 * l.e);
    if (y >= f.h) return r;
    for (int x = l.esq + 2; x < l.dir - 3; x++) {
        if (agulha >= 0 && std::abs(x - agulha) < 9 * l.e) continue;
        const DWORD a = f.em(x - 1, y), b = f.em(x, y);
        if (achar::dif(a, b) > 60 && achar::dif(a, f.em(x - 2, y)) < 14 && achar::dif(b, f.em(x + 1, y)) < 14) r.push_back(x);
    }
    return r;
}
// A agulha é a única linha que desce a timeline inteira na mesma cor.
double acharAgulha(const Foto& f, const achar::Linha& l) {
    const int a = l.regua + (int)(6 * l.e), b = std::min(f.h, l.fundo) - (int)(24 * l.e);
    if (b - a < 40) return -1;
    double melhor = -1;
    int nota = 0;
    for (int x = l.esq + 3; x < l.dir - 3; x++) {
        const DWORD c = f.em(x, a);
        if (achar::dif(c, f.em(x - 3, a)) < 40 || achar::dif(c, f.em(x + 3, a)) < 40) continue;
        int n = 0, t = 0;
        for (int y = a; y < b; y += 2, t++) n += achar::dif(f.em(x, y), c) < 14;
        if (n * 10 > t * 8 && n > nota) { nota = n; melhor = x; }
    }
    if (melhor < 0) return -1;
    int fim = (int)melhor;
    while (fim + 1 < l.dir && achar::dif(f.em(fim + 1, a), f.em((int)melhor, a)) < 14) fim++;
    return (melhor + fim) / 2;
}

// O quadro, contado do começo da sequência, de um "00:00:15:00"; NAN se esse tempo não existe.
double quadroDe(const std::array<int, 4>& v, const Cena& c) {
    if (v[1] > 59 || v[2] > 59 || v[3] >= c.fps) return NAN;
    const long long m = v[0] * 60LL + v[1];
    long long q = (m * 60 + v[2]) * c.fps + v[3];
    if (c.pula) q -= (c.fps / 15) * (m - m / 10);
    return (double)q - c.zero;
}
// De quantos em quantos quadros o Premiere põe riscos e números.
std::vector<double> unidadesDe(int fps) {
    std::vector<double> unidades;
    for (int q : {1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 24, 25, 30, 50, 60}) unidades.push_back(q);
    for (double s : {.1, .2, .25, .5, 1., 2., 3., 5., 10., 15., 20., 30., 60., 120., 300., 600., 1200., 1800., 3600., 7200.}) unidades.push_back(s * fps);  // meio segundo em 25 fps são 12,5 quadros
    // Com 29,97 os riscos dobram de quadro em quadro, e não de segundo em segundo.
    for (int q = 16; q < 1 << 18; q *= 2) unidades.push_back(q);
    std::sort(unidades.begin(), unidades.end());
    unidades.erase(std::unique(unidades.begin(), unidades.end()), unidades.end());
    return unidades;
}
// O número q cai numa batida de vao em vao? Em 23,976 e 29,97 as batidas são de segundos de verdade, e não de 24 ou 30 quadros:
// a de 5 min se lê 00:04:59:16.
bool naBatida(double q, double vao) {
    if (vao <= 0) return false;
    for (double v : {vao, vao / 1.001, std::round(vao * 1.001) / 1.001}) if (std::abs(q - std::round(q / v) * v) < 1.5) return true;
    return false;
}
// Um número inteiro só, numa timeline estreita. O vizinho cortado na beirada ainda mostra parte dos algarismos: "00:00:02", sem os
// quadros. O zoom certo é o único que põe ali um número com esses algarismos. Dois servem? Então não se sabe.
double peloCortado(const Foto& f, int y, const achar::Linha& l, const Cena& c, const letras::Tempo& meu, double q, double passo, double& vao) {
    const letras::Corte alto = letras::alto(f, y, l.esq, l.dir, l.e);
    if (!alto.w || c.pula || q != std::floor(q)) return 0;
    const double base = q + c.zero, meio = meu.x - std::max(0, l.esq);
    double achou = 0;
    for (int n = 2; n <= 40; n++) {
        // Os dois vizinhos ficam à mesma distância: o zoom tem de explicar o que se vê dos dois lados.
        std::array<int, 8> d[2];
        bool serve = true;
        int lidos = 0;
        for (int i = 0; i < 2 && serve; i++) {
            const double x = meio + (i ? -n : n) * passo;
            serve = x < 32 * l.e || x > alto.w - 32 * l.e;  // caberia inteiro, e já teria sido lido
            if (!serve) break;
            d[i] = letras::cortado(alto, x, meu);
            for (int k : d[i]) { serve = serve && k != -2; lidos += k >= 0; }
        }
        if (!serve || lidos < 3) continue;
        for (double u : unidadesDe(c.fps)) {
            const double v = n * u;
            if (v != std::floor(v) || !naBatida(base, v)) continue;
            bool bate = true;
            for (int i = 0; i < 2 && bate; i++) {
                const long long t = (long long)(base + (i ? -v : v)), s = t / c.fps;
                const long long p[4] = {s / 3600, s / 60 % 60, s % 60, t % c.fps};
                for (int k = 0; k < 8; k++) if (d[i][k] >= 0) bate = bate && t >= 0 && d[i][k] == (k % 2 ? p[k / 2] % 10 : p[k / 2] / 10);
            }
            if (!bate) continue;
            if (achou && std::abs(u - achou) > .01 * u) return 0;
            achou = u; vao = n * passo;
        }
    }
    return achou;
}
// Pelos números da régua: não precisa de agulha nem de clipe na tela, nem de saber onde a timeline estava antes. y é a última
// linha da régua na foto. Todos os
// números têm de estar na mesma reta, com um passo que o Premiere usa: dois números lidos errado sempre fazem uma reta.
Tempo pelosNumeros(const Foto& f, int y, const achar::Linha& l, const Cena& c) {
    Tempo nada;
    if (c.fps < 1 || f.w < l.dir || y >= f.h) return nada;
    struct P { double x, q; };
    std::vector<P> ps;
    letras::Tempo lido;
    for (const auto& t : letras::regua(f, y, l.esq, l.dir, l.e)) if (const double q = quadroDe(t.v, c); !std::isnan(q)) { ps.push_back({t.x - 2 * l.e, q}); lido = t; }
    if (ps.empty()) return nada;
    // O texto cai num ponto inteiro; o risco embaixo dele dá o lugar com mais precisão.
    achar::Regua r;
    double ini, passo;
    const bool riscos = achar::linhaDeRegua(f, y, r) && compasso(f, y, r, ini, passo);
    if (riscos) for (P& p : ps) {
        const double x = ini + std::round((p.x - ini) / passo) * passo;
        if (std::abs(x - p.x) > 2.5 * l.e) return nada;  // número sem risco embaixo
        p.x = x;
    }
    const P a = ps.front(), b = ps.back();
    if (ps.size() == 1) {
        // Um número só diz o lugar, mas não o zoom. O zoom é o de antes, se os riscos estão à mesma distância; ou um dos dois
        // em que os números ficam tão longe que só cabe um: a cada 10 riscos de meio segundo, e a cada 15 de 20 s (medido em
        // 23,976, 24, 25 e 30; em cada um deles, qualquer outro zoom com esses riscos mostraria o número vizinho).
        if (!riscos) return nada;
        auto cabe = [&](double d) { return a.x + d + 32 * l.e < l.dir || a.x - d - 32 * l.e > l.esq; };  // o vizinho apareceria
        double u = 0, vao = 0;
        if (const Tempo& k = c.antes; k.ok && k.passo > 0 && k.vao > 0 && std::abs(k.passo - passo) < .004 * passo && !cabe(k.vao)) { u = k.porPx * k.passo; vao = k.vao; }
        else if (!c.pula && (c.fps == 24 || c.fps == 25 || c.fps == 30)) {
            const double q = a.q + c.zero;
            if (passo > 24.2 * l.e && passo < 34 * l.e && cabe(5 * passo) && !cabe(10 * passo) && naBatida(q, 5 * c.fps)) { u = c.fps / 2.; vao = 10 * passo; }
            else if (passo > 13.8 * l.e && passo < 23.8 * l.e && cabe(12 * passo) && !cabe(15 * passo) && naBatida(q, 300 * c.fps)) { u = 20 * c.fps; vao = 15 * passo; }
        }
        if (!(u > 0)) u = peloCortado(f, y, l, c, lido, a.q, passo, vao);
        const Tempo t{true, a.x, a.q, u / passo, passo, vao};
        return u > 0 && t.em(l.esq) > -8 * t.porPx ? t : nada;
    }
    // Um número pode faltar: até o 24 a linha que segue o mouse passa por cima dele. O vão certo é o menor entre dois vizinhos.
    size_t junto = 1;
    for (size_t i = 2; i < ps.size(); i++) if (ps[i].q - ps[i - 1].q < ps[junto].q - ps[junto - 1].q) junto = i;
    const double vao = ps[junto].q - ps[junto - 1].q;
    const Tempo t{true, a.x, a.q, (b.q - a.q) / (b.x - a.x), riscos ? passo : 0, riscos ? ps[junto].x - ps[junto - 1].x : 0};
    const double u = riscos ? t.porPx * passo : vao;
    bool usa = false;
    for (double n : unidadesDe(c.fps)) usa = usa || std::abs(u - n) < .01 * n;
    // E cada número é um múltiplo da distância até o vizinho: 2:30 e 2:45, nunca 2:35 e 2:45.
    if (!c.pula) for (const P& p : ps) if (!naBatida(p.q + c.zero, vao)) return nada;
    if (!usa || t.porPx <= 0 || t.em(l.esq) < -8 * t.porPx) return nada;
    for (const P& p : ps) if (std::abs(t.em(p.x) - p.q) > std::max(1. + (c.pula ? c.fps / 5. : 0), 2.5 * l.e * t.porPx)) return nada;
    return t;
}

Tempo ajustar(const Foto& f, const achar::Linha& l, const Cena& c) {
    Tempo nada;
    if (const Tempo t = pelosNumeros(f, l.regua, l, c); t.ok) return t;
    achar::Regua r;
    if (f.w < l.dir || f.h < l.regua + 20 || c.fps < 1 || !achar::linhaDeRegua(f, l.regua, r)) return nada;
    double ini, passo;
    if (!compasso(f, l.regua, r, ini, passo)) return nada;
    const std::vector<int> alt = degraus(f, l);
    const int alto = (int)(12 * l.e);
    std::vector<int> vistas;
    std::vector<char> perto(f.w, 0);
    for (int x = l.esq + 1; x < l.dir; x++) if (alt[x] >= alto) {
        if (vistas.empty() || x - vistas.back() > 1) vistas.push_back(x);
        for (int k = -2; k <= 2; k++) if (x + k >= 0 && x + k < f.w) perto[x + k] = 1;
    }
    int cheio = 0;
    for (int x = l.esq; x < l.dir; x++) cheio += perto[x];
    const double acaso = std::clamp(cheio / (double)std::max(1, l.dir - l.esq), .02, .9), certo = std::max(.8, acaso + .05);
    const double ganha = std::log(certo / acaso), perde = std::log((1 - certo) / (1 - acaso));
    const double xAg = c.agulha >= 0 ? acharAgulha(f, l) : -1;
    const std::vector<int> render = barra(f, l, xAg);
    std::vector<int> pistas = vistas;
    pistas.insert(pistas.end(), render.begin(), render.end());

    const std::vector<double> unidades = unidadesDe(c.fps);

    // Cada corte repetido (vídeo e áudio, fim de um clipe e começo do outro) vota uma vez com o peso de todos. E só uma amostra
    // vota: num projeto de milhares de cortes a conta de todos prendia o Premiere por meio segundo. Quem decide é provar(), com todos.
    std::vector<std::pair<double, unsigned>> votam;
    for (double b : c.bordas) if (votam.empty() || votam.back().first != b) votam.push_back({b, 1}); else votam.back().second++;
    const size_t salta = votam.size() / 3500 + 1;

    Tempo melhor;
    double nota = -1e9, segunda = -1e9;
    int acertos = 0;
    auto provar = [&](double u, double tIni) {
        const Tempo t{true, ini, tIni, u / passo};
        if (t.em(l.esq) < -3 * t.porPx) return;  // antes do zero não há timeline
        if (c.agulha >= 0) {
            const double x = t.onde(c.agulha);
            if (xAg >= 0 ? std::abs(x - xAg) > 2.5 : x > l.esq + 6 && x < l.dir - 6) return;
        }
        double n = 0;
        int bate = 0;
        double antes = -9;
        const double de = t.em(l.esq + 5), ate = t.em(l.dir - 5);
        double cobre = 0, coberto = l.esq;  // quanto da tela fica a 2 pontos de algum corte
        for (auto i = std::lower_bound(c.bordas.begin(), c.bordas.end(), de); i != c.bordas.end() && *i < ate; ++i) {
            const double x = t.onde(*i);
            if (x + 2 > coberto) { cobre += x + 2 - std::max(coberto, x - 2); coberto = x + 2; }
            if (vistas.empty() || x - antes < 3) continue;  // sem nenhum clipe à vista, as faixas deles estão fora da tela
            antes = x;
            if (perto[(int)std::lround(x)]) { n += ganha; bate++; } else n += perde;
        }
        // Onde há cortes em toda parte, acertar um não diz nada.
        const double sorte = std::clamp(cobre / std::max(1, l.dir - l.esq), .02, .94);
        for (int v : render) {
            const double q = t.em(v);
            auto i = std::lower_bound(c.bordas.begin(), c.bordas.end(), q - 2 * t.porPx);
            if (i != c.bordas.end() && *i <= q + 2 * t.porPx) { n += std::log(.95 / sorte); bate++; } else n += std::log(.05 / (1 - sorte));
        }
        // O que a imagem mostra e a conta não explica também pesa, mas pouco: miniaturas têm beiradas.
        for (int v : vistas) if (v > l.esq + 6 && v < l.dir - 6) {
            const double q = t.em(v);
            auto i = std::lower_bound(c.bordas.begin(), c.bordas.end(), q - 2.5 * t.porPx);
            n += i != c.bordas.end() && *i <= q + 2.5 * t.porPx ? .15 : -.15;
        }
        // Quase o mesmo lugar é a mesma resposta, não uma concorrente.
        const bool igual = melhor.ok && std::abs(t.em(l.esq) - melhor.em(l.esq)) < 4 * t.porPx && std::abs(t.em(l.dir) - melhor.em(l.dir)) < 4 * t.porPx;
        if (n > nota) { if (!igual) segunda = nota; nota = n; melhor = t; acertos = bate; }
        else if (!igual && n > segunda) segunda = n;
    };
    for (double u : unidades) {
        const double porPx = u / passo;
        if (xAg >= 0) {
            // Um risco cai sempre num múltiplo da unidade: o mais perto do que a agulha diz.
            const double k = std::round((c.agulha - (xAg - ini) * porPx) / u);
            if (k >= 0) provar(u, k * u);
            continue;
        }
        const size_t casas = (size_t)std::max(0., c.fim / u) + 2;
        if (casas > 400000 || pistas.empty()) continue;
        std::vector<unsigned> votos(casas, 0);
        const size_t pula = std::max<size_t>(1, pistas.size() / 120);
        const double folga = std::min(2. / passo, .2);
        for (size_t i = 0; i < pistas.size(); i += pula) for (size_t j = 0; j < votam.size(); j += salta) {
            const double k = (votam[j].first - (pistas[i] - ini) * porPx) / u + .5;
            const long long n = (long long)k;  // o inteiro mais perto, sem chamar round() dezenas de milhões de vezes
            if (k > 0 && n < (long long)casas && std::abs(k - .5 - n) < folga) votos[n] += votam[j].second;
        }
        for (int vez = 0; vez < 4; vez++) {
            const auto m = std::max_element(votos.begin(), votos.end());
            if (*m < 2) break;
            provar(u, (double)(m - votos.begin()) * u);
            *m = 0;
        }
    }
    // Com a agulha à vista, uma beirada a mais já decide; sem ela, o zoom e o lugar saem só das beiradas.
    if (!melhor.ok || acertos < (xAg >= 0 ? 1 : 3) || nota < (xAg >= 0 ? 2 : 5) || nota - segunda < 1.5) return nada;
    return melhor;
}

// A régua, dos números até os riscos: é o que se guarda para seguir a rolagem.
RECT tira(const achar::Linha& l) { return {0, std::max(0L, (LONG)(l.regua - (int)(24 * l.e))), l.tam.cx, l.regua + 1}; }
// A timeline rolou sem mudar o zoom: os números da régua dizem quanto. a e b são duas tiras, e t vale para a. Entre dois
// lugares parecidos quase todo algarismo é igual, então vale o pior deles, e não a média. Na dúvida, "não sei".
Tempo seguir(const Foto& a, const Foto& b, const achar::Linha& l, const Tempo& t) {
    Tempo nada;
    achar::Regua ra, rb;
    double ia, pa, ib, pb;
    if (!t.ok || a.w != b.w || a.h != b.h || b.h < 12 || b.w < l.dir) return nada;
    if (!achar::linhaDeRegua(a, a.h - 1, ra) || !achar::linhaDeRegua(b, b.h - 1, rb) || !compasso(a, a.h - 1, ra, ia, pa) || !compasso(b, b.h - 1, rb, ib, pb)) return nada;
    if (std::abs(pa - pb) * (l.dir - l.esq) / pa > 2) return nada;  // o zoom mudou
    const int alto = (int)(14 * l.e), casa = std::max(5, (int)(6 * l.e)), x0 = l.esq + 3, x1 = l.dir - 3;
    // O fundo é a cor que mais aparece; letra é o que sai dele.
    auto letras = [&](const Foto& f) {
        std::vector<DWORD> v;
        for (int y = 0; y < alto; y += 3) for (int x = x0; x < x1; x += 2) v.push_back(f.em(x, y) & 0xffffff);
        std::nth_element(v.begin(), v.begin() + v.size() / 2, v.end());
        std::vector<int> r((size_t)f.w * alto);
        for (int y = 0; y < alto; y++) for (int x = 0; x < f.w; x++) r[(size_t)y * f.w + x] = achar::dif(f.em(x, y), v[v.size() / 2]);
        return r;
    };
    const std::vector<int> la = letras(a), lb = letras(b);
    // Quanto do pior algarismo não bate, com b andado de s pontos; 1 quando há letra de menos para dizer.
    auto pior = [&](int s) {
        const int de = std::max(x0, x0 + s) + 1, ate = std::min(x1, x1 + s) - 1;
        double r = 0;
        int total = 0;
        for (int c = de; c + casa <= ate; c += casa) {
            int tem = 1, erra = 1 << 20;
            // Cada número é posto num ponto inteiro, e pode cair um ao lado.
            for (int d = -1; d <= 1; d++) {
                int n = 0, e = 0;
                for (int y = 0; y < alto; y++) for (int x = c; x < c + casa; x++) {
                    const int p = la[(size_t)y * a.w + x - s + d], q = lb[(size_t)y * b.w + x];
                    if (p > 60 || q > 60) { n++; e += std::abs(p - q) > 60; }
                }
                if ((double)e * std::max(1, tem) < (double)erra * std::max(1, n)) { erra = e; tem = n; }
            }
            total += tem;
            if (tem >= 12) r = std::max(r, erra / (double)tem);
            if (r > .37) return 1.;  // daqui para cima não muda a resposta, e isto roda na tela do Premiere
        }
        return total < 300 * l.e * l.e ? 1. : r;
    };
    double melhor = 1, segundo = 1, foi = 0;
    const int casas = (int)((l.dir - l.esq) / pb) + 1;
    for (int n = -casas; n <= casas; n++) {
        const double s = ib - ia + n * pb;
        const double v = std::min(pior((int)std::floor(s)), pior((int)std::ceil(s)));
        if (v < melhor) { segundo = melhor; melhor = v; foi = s; } else segundo = std::min(segundo, v);
    }
    if (melhor > .25 || segundo < melhor + .12) return nada;
    // Um risco cai sempre num múltiplo da unidade: assim o erro não se soma de uma rolagem para a outra.
    const double u = t.porPx * pa;
    return {true, ib, std::round(t.em(ib - foi) / u) * u, u / pb};
}
}  // namespace tempo
