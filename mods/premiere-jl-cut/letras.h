// Os números que o Premiere escreve na timeline: o tempo em cima da régua e o nome de cada faixa (V7, A1).
//
// A letra é sempre a mesma, então cada algarismo se compara com um molde tirado do 27.0.1. Número lido pela metade ou
// parecido com dois não vale: quem usa isto prefere não saber a errar.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <vector>
#include "achar.h"
namespace letras {
using achar::Foto;
constexpr int kAlto = 8;
constexpr const char* kNumeros[10][kAlto] = {
    {"058961", "374384", "561066", "760057", "760057", "571066", "384374", "158961"},
    {"147620", "257720", "004720", "004720", "004720", "004720", "004720", "489983"},
    {"589830", "421672", "100472", "100562", "103740", "127610", "376100", "799993"},
    {"389840", "220572", "001562", "159950", "000473", "000165", "320373", "489851"},
    {"003772", "016972", "046772", "364572", "661472", "799997", "000472", "000472"},
    {"169983", "363000", "473000", "368840", "000473", "100275", "320373", "489851"},
    {"002672", "048640", "485100", "787751", "862375", "851056", "573275", "158862"},
    {"699995", "000373", "100561", "102740", "105710", "117400", "047300", "175100"},
    {"158840", "473472", "562373", "572463", "379961", "661274", "661274", "269861"},
    {"169840", "562482", "851075", "771175", "468994", "100571", "026730", "376300"}};
// Nos nomes das faixas os algarismos são um pouco menores que a letra ao lado.
constexpr const char* kNomes[10][kAlto] = {
    {"000000", "266510", "540540", "610350", "610260", "610350", "540540", "266510"},
    {"000000", "279300", "259300", "019300", "019300", "019300", "019300", "689970"},
    {"000000", "466510", "200540", "000540", "001620", "015400", "164000", "666650"},
    {"000000", "466610", "100540", "001530", "046620", "000350", "100350", "466520"},
    {"000000", "004620", "026620", "163620", "440620", "666661", "000620", "000620"},
    {"000000", "166630", "350000", "463100", "124620", "000450", "100440", "566510"},
    {"000000", "004640", "153000", "466520", "640450", "620261", "540361", "156620"},
    {"000000", "566661", "000440", "001620", "004500", "016300", "045000", "163000"},
    {"000000", "266610", "540450", "540440", "366620", "530350", "630350", "266620"},
    {"000000", "266620", "540450", "620261", "540361", "156650", "003620", "264100"}};
constexpr const char* kLetraV[kAlto] = {"5500045", "2610054", "0630261", "0450450", "0261540", "0064610", "0046500", "0026400"};
constexpr const char* kLetraA[kAlto] = {"0005900", "0008840", "0008570", "0056090", "0084084", "0098887", "0570009", "0740007"};
// O visual antigo escreve os nomes mais finos e mais baixos: sete linhas. Tirados do 14.9; a primeira coluna do algarismo fica
// vazia porque o V e o A encostam nela.
constexpr const char* kNomesAntigos[10][kAlto] = {
    {"006971", "026053", "053024", "053026", "053024", "036053", "006971", "000000"},
    {"006820", "003620", "000620", "000620", "000620", "000620", "029994", "000000"},
    {"039970", "000173", "000063", "000161", "001730", "006300", "059995", "000000"},
    {"039960", "000172", "000161", "003950", "000054", "000055", "039971", "000000"},
    {"000161", "000681", "002661", "006261", "035161", "069997", "000161", "000000"},
    {"000699", "001610", "003810", "000188", "000005", "000006", "033996", "000000"},
    {"000000", "002992", "017100", "059992", "053036", "055036", "017981", "000000"},
    {"059995", "000042", "000151", "000350", "001610", "002600", "017200", "000000"},
    {"006971", "036053", "024053", "006960", "033035", "055036", "018981", "000000"},
    {"017971", "035063", "053036", "055024", "017993", "000171", "017920", "000000"}};
constexpr const char* kLetraVAntiga[kAlto] = {"7200360", "3500620", "1711710", "0633600", "0366300", "0187100", "0066000", "0000000"};
constexpr const char* kLetraAAntiga[kAlto] = {"0065000", "0166100", "0346300", "0513500", "1899710", "3500630", "7300370", "0000000"};

// Um pedaço da foto em cinza, com o fundo dele: a cor que mais aparece.
struct Corte {
    int w = 0, h = 0;
    std::vector<float> v;  // quanto cada ponto sai do fundo
    float em(int x, int y) const { return x < 0 || y < 0 || x >= w || y >= h ? 0 : v[(size_t)y * w + x]; }
    float entre(double x, double y) const {
        const int i = (int)std::floor(x), j = (int)std::floor(y);
        const float a = (float)(x - i), b = (float)(y - j);
        return (em(i, j) * (1 - a) + em(i + 1, j) * a) * (1 - b) + (em(i, j + 1) * (1 - a) + em(i + 1, j + 1) * a) * b;
    }
};
Corte cortar(const Foto& f, int x0, int y0, int x1, int y1) {
    Corte c;
    x0 = std::max(0, x0); y0 = std::max(0, y0); x1 = std::min(f.w, x1); y1 = std::min(f.h, y1);
    if (x1 - x0 < 4 || y1 - y0 < 4) return c;
    c.w = x1 - x0; c.h = y1 - y0;
    for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) { const DWORD p = f.em(x, y); c.v.push_back(((p & 255) + (p >> 8 & 255) + (p >> 16 & 255)) / 3.f); }
    std::vector<float> o = c.v;
    std::nth_element(o.begin(), o.begin() + o.size() / 2, o.end());
    const float fundo = o[o.size() / 2];
    for (float& p : c.v) p = std::abs(p - fundo);
    return c;
}
float parecido(const Corte& c, double x, double y, double e, const char* const* molde) {
    const int w = (int)strlen(molde[0]), n = w * kAlto;
    float a[64], b[64], ma = 0, mb = 0, ab = 0, aa = 0, bb = 0;
    for (int i = 0; i < n; i++) {
        // Acima de 100% cada ponto do molde cobre mais de um da tela.
        const double px = x + (i % w + .5) * e - .5, py = y + (i / w + .5) * e - .5;
        a[i] = c.entre(px, py);
        b[i] = (float)(molde[i / w][i % w] - '0');
        ma += a[i] / n; mb += b[i] / n;
    }
    for (int i = 0; i < n; i++) { const float p = a[i] - ma, q = b[i] - mb; ab += p * q; aa += p * p; bb += q * q; }
    return aa < n * 64 ? 0 : ab / std::sqrt(aa * bb);
}
// O algarismo que começa perto de x, ou -1. O pedaço da foto é tirado uma vez por posição e comparado com os dez moldes: isto
// roda na tela do Premiere.
int algarismo(const Corte& c, double x, double y, double e, const char* const (*moldes)[kAlto] = kNumeros) {
    constexpr int n = 6 * kAlto;
    struct Moldes { float v[3][10][n]; };
    static const Moldes prontos = [] {
        Moldes m;
        for (int q = 0; q < 3; q++) for (int d = 0; d < 10; d++) {
            float media = 0, soma = 0;
            for (int i = 0; i < n; i++) media += (m.v[q][d][i] = (float)((q == 2 ? kNomesAntigos : q ? kNomes : kNumeros)[d][i / 6][i % 6] - '0')) / n;
            for (float& p : m.v[q][d]) { p -= media; soma += p * p; }
            for (float& p : m.v[q][d]) p /= std::sqrt(soma);
        }
        return m;
    }();
    const bool antigo = moldes == kNomesAntigos;
    const auto& v = prontos.v[antigo ? 2 : moldes == kNomes];
    float nota[10] = {};
    for (double k : {-.75, -.5, -.25, 0., .25, .5, .75}) for (double j : {-.4, 0., .4}) {
        float a[n], media = 0, soma = 0;
        for (int i = 0; i < n; i++) media += (a[i] = antigo && i % 6 == 0 ? 0 : c.entre(x + (k + i % 6 + .5) * e - .5, y + (j + i / 6 + .5) * e - .5)) / n;
        for (float& p : a) { p -= media; soma += p * p; }
        if (soma < n * 64) continue;
        for (int d = 0; d < 10; d++) { float s = 0; for (int i = 0; i < n; i++) s += a[i] * v[d][i]; nota[d] = std::max(nota[d], s / std::sqrt(soma)); }
    }
    const int qual = (int)(std::max_element(nota, nota + 10) - nota);
    float dois = 0;
    for (int d = 0; d < 10; d++) if (d != qual) dois = std::max(dois, nota[d]);
    return nota[qual] > .8f && nota[qual] - dois > .06f ? qual : -1;
}

struct Tempo { double x = 0; std::array<int, 4> v{}; int cima = 0; double k = 1; };  // x: o meio do texto, em pontos da foto; v: horas, minutos, segundos, quadros; cima, k: a linha e o tamanho da letra
constexpr double kCasa[8] = {0, 6, 14.75, 20.75, 29.5, 35.5, 44.5, 50.5};
Corte alto(const Foto& f, int y, int esq, int dir, double e) { return cortar(f, esq, std::max(0, y - (int)std::lround(24 * e)), dir, y - (int)std::lround(11 * e)); }
// Os "00:00:15:00" em cima da régua, da esquerda para a direita. y é a última linha da régua na foto.
std::vector<Tempo> regua(const Foto& f, int y, int esq, int dir, double e) {
    std::vector<Tempo> r;
    const Corte c = alto(f, y, esq, dir, e);
    if (!c.w) return r;
    struct Bloco { int a, b, cima, baixo; };
    std::vector<Bloco> bs;
    for (int x = 0; x < c.w; x++) {
        int cima = -1, baixo = -1;
        for (int j = 0; j < c.h; j++) if (c.em(x, j) > 55) { if (cima < 0) cima = j; baixo = j; }
        if (cima < 0) continue;
        if (bs.empty() || x - bs.back().b > 9 * e) bs.push_back({x, x, cima, baixo});
        else { Bloco& b = bs.back(); b.b = x; b.cima = std::min(b.cima, cima); b.baixo = std::max(b.baixo, baixo); }
    }
    for (const Bloco& b : bs) {
        const double larg = b.b - b.a + 1, k = larg / 57;
        if (b.a < 2 || b.b > c.w - 3 || larg < 54 * e || larg > 60 * e) continue;
        // Com drop frame os números vêm separados por ponto e vírgula, que desce mais que eles.
        if (const int alt = b.baixo - b.cima + 1; alt < 6.4 * e || alt > 10.6 * e) continue;
        int d[8];
        bool ok = true;
        for (int i = 0; i < 8 && ok; i++) ok = (d[i] = algarismo(c, b.a + kCasa[i] * k, b.cima, k)) >= 0;
        if (!ok) continue;
        r.push_back({std::max(0, esq) + (b.a + b.b) / 2., {d[0] * 10 + d[1], d[2] * 10 + d[3], d[4] * 10 + d[5], d[6] * 10 + d[7]}, b.cima, k});
        if (r.back().v[1] > 59 || r.back().v[2] > 59) r.pop_back();
    }
    return r;
}

// Os algarismos que se veem de um número cortado na beirada, com o meio do texto em x: -1 no que está cortado, -2 no que está à
// vista e não se lê.
std::array<int, 8> cortado(const Corte& c, double x, const Tempo& vizinho) {
    std::array<int, 8> r;
    r.fill(-1);
    for (int i = 0; i < 8; i++) {
        const double a = x - 28.5 * vizinho.k + kCasa[i] * vizinho.k;
        if (a < 2 || a + 6 * vizinho.k > c.w - 2) continue;
        for (double d : {0., -1., 1.}) if ((r[i] = algarismo(c, a + d, vizinho.cima, vizinho.k)) >= 0) break;
        if (r[i] < 0) r[i] = -2;
    }
    return r;
}

// O nome de uma faixa, com o meio do ícone de sync em y: 7 é V7, -1 é A1, 0 é "não sei". sync: onde a coluna dele começa.
int faixa(const Foto& f, int sync, int y, double e) {
    const bool antigo = achar::g_medida == 1;
    const auto molde = antigo ? kNomesAntigos : kNomes;
    const Corte c = cortar(f, sync + (int)std::lround((antigo ? -26 : -19) * e), y - (int)std::lround(7 * e), sync + (int)std::lround((antigo ? -2 : 3) * e), y + (int)std::lround(8 * e));
    int a = -1, b = -1, cima = -1, baixo = -1;
    for (int j = 0; j < c.h; j++) for (int x = 0; x < c.w; x++) if (c.em(x, j) > 55) {
        if (a < 0 || x < a) a = x;
        b = std::max(b, x);
        if (cima < 0) cima = j;
        baixo = j;
    }
    if (a < 0 || std::abs(baixo - cima + 1 - (antigo ? 7 : kAlto) * e) > 1.6 * e) return 0;
    const double larg = (b - a + 1) / e;
    const double falta = antigo ? 1.3 : 0;
    const int casas = larg > 10.5 - falta && larg < 14.5 - falta ? 1 : larg > 16.5 - 1.5 * falta && larg < 21 - falta ? 2 : 0;
    if (!casas) return 0;
    float v = 0, s = 0;
    for (double k : {-1., -.5, 0., .5, 1.}) { v = std::max(v, parecido(c, a + k * e, cima, e, antigo ? kLetraVAntiga : kLetraV)); s = std::max(s, parecido(c, a + k * e, cima, e, antigo ? kLetraAAntiga : kLetraA)); }
    if (std::max(v, s) < .75f || std::abs(v - s) < .15f) return 0;
    int n = 0;
    // Pelo fim do texto, que é onde o último algarismo encosta.
    for (int i = 0; i < casas; i++) {
        int d = -1;
        for (double k : {0., .5, -.5, 1., -1.}) if ((d = algarismo(c, b + 1 - (casas - i) * 6 * e + k * e, cima, e, molde)) >= 0) break;
        if (d < 0) return 0;
        n = n * 10 + d;
    }
    return v > s ? n : -n;
}
// As faixas que estão na tela, pelos nomes delas. V1 é 1; 0 quando não há nenhuma daquele tipo.
struct Faixas { bool ok = false; int vDe = 0, vAte = 0, aDe = 0, aAte = 0; };
// A foto pode ser só a coluna do cabeçalho; x0 é onde ela começa na janela.
RECT coluna(const achar::Linha& l) { const int s = (int)(achar::kMedidas[achar::g_medida].sync * l.e); return {std::max(0L, (LONG)(s - (achar::g_medida ? 27 : 20) * l.e)), 0, s + (LONG)(32 * l.e) + 2, l.fundo}; }
Faixas faixas(const Foto& f, const achar::Linha& l, int x0 = 0) {
    Faixas r;
    const int sync = (int)(achar::kMedidas[achar::g_medida].sync * l.e) - x0, larg = (int)(32 * l.e) + 1;
    if (f.w < sync + larg) return r;
    Foto s;
    s.w = larg; s.h = std::min(f.h, l.fundo);
    for (int y = 0; y < s.h; y++) s.px.insert(s.px.end(), f.px.begin() + (size_t)y * f.w + sync, f.px.begin() + (size_t)y * f.w + sync + larg);
    // Cada faixa tem um ícone de sync, e ele diz a altura do nome.
    std::vector<std::pair<int, float>> ys;
    for (int y = (int)(l.regua / l.e) + 4; y < s.h / l.e - 4; y++) {
        // No meio do ícone há traço; linha lisa é o vão entre uma faixa e outra, a maior parte da coluna.
        const int linha = (int)((y + .5f) * l.e);
        bool lisa = true;
        for (int x = (int)(9 * l.e); x < (int)(23 * l.e) && lisa; x++) lisa = achar::dif(s.em(x, linha), s.em((int)(8 * l.e), linha)) < 16;
        if (lisa) continue;
        const float n = std::max(achar::parecido(s, l.e, y, 0), achar::parecido(s, l.e, y, 1));
        if (n < .7f) continue;
        if (!ys.empty() && y - ys.back().first < 10) { if (n > ys.back().second) ys.back() = {y, n}; }
        else ys.push_back({y, n});
    }
    // De cima para baixo os nomes andam de um em um: V3 V2 V1 A1 A2. Um fora da ordem é leitura errada.
    int lidas = 0, antes = 0, onde = 0, escondida = 0;
    for (int i = 0; i < (int)ys.size(); i++) {
        const int n = faixa(f, sync, (int)(ys[i].first * l.e), l.e);
        if (!n) continue;
        const bool video = n > 0;
        if (antes && ((antes < 0 && video) || ((antes > 0) == video && antes - n != i - onde))) return {};
        if (antes > 0 && !video) escondida = i - onde - 1;
        antes = n; onde = i; lidas++;
        if (video) { r.vDe = r.vDe ? std::min(r.vDe, n) : n; r.vAte = std::max(r.vAte, n); }
        else { r.aDe = r.aDe ? std::min(r.aDe, -n) : -n; r.aAte = std::max(r.aAte, -n); }
    }
    // A faixa junto da divisa costuma aparecer pela metade: o ícone se vê, o nome não.
    if (escondida == 1 && r.vDe > 1 && r.aDe == 1) r.vDe--;
    else if (escondida == 1 && r.vDe == 1 && r.aDe > 1) r.aDe--;
    r.ok = lidas && lidas * 2 >= (int)ys.size();
    return r;
}
}  // namespace letras
