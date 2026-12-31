// Rolagem que desliza por cima de uma janela que demora para se redesenhar.
//
// A janela pinta como sempre, no ritmo dela. Por cima vai uma foto da área que rola, movida pelo compositor do
// Windows (DirectComposition): a animação continua mesmo com a thread da tela presa num redesenho.
// O quanto rolou é medido comparando a foto de antes com a de depois; nada é perguntado ao programa.
#pragma once
#include <d3d11.h>
#include <dcomp.h>
#include <dxgi.h>
#include <windows.h>

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <deque>
#include <map>
#include <vector>

template <class T> void larga(T*& p) { if (p) p->Release(); p = nullptr; }

struct Foto {
    int w = 0, h = 0;
    std::vector<uint32_t> px;
    Foto linhas(int de, int ate) const { return {w, ate - de, {px.begin() + (size_t)de * w, px.begin() + (size_t)ate * w}}; }
};

inline bool difere(uint32_t a, uint32_t b) {
    int d = 0;
    for (int s = 0; s < 24; s += 8) d += std::abs((int)(a >> s & 255) - (int)(b >> s & 255));
    return d > 36;
}

// A linha em que as faixas acabam e começa a barra de rolagem. f: um pedaço do pé da timeline que termina dentro da borda
// lisa da barra; sobe dali enquanto a cor for a mesma. Devolve palpite se não achar, como num tema em que tudo ali é igual.
template <class F>
int fimDasFaixas(const F& f, int palpite) {
    const auto cor = f.px[(size_t)(f.h - 1) * f.w];
    auto daBarra = [&](int y) { const auto* l = &f.px[(size_t)y * f.w]; return std::count(l, l + f.w, cor) >= f.w * 97 / 100; };
    int y = f.h;
    while (y > 0 && daBarra(y - 1)) y--;
    return y > 0 && y < f.h - 2 ? y : palpite;
}

// Fração de pontos diferentes se B for A rolada d pixels: B[x] == A[x + d].
inline double erroEm(const Foto& a, const Foto& b, int d, int passoX, int passoY) {
    int de = std::max(0, -d), ate = std::min(b.w, b.w - d), n = 0, ruim = 0;
    for (int y = passoY / 2; y < b.h; y += passoY) {
        const uint32_t *la = &a.px[(size_t)y * a.w], *lb = &b.px[(size_t)y * b.w];
        for (int x = de + (y * 5) % passoX; x < ate; x += passoX) { n++; ruim += difere(la[x + d], lb[x]); }
    }
    return n ? (double)ruim / n : 1;
}

// Só onde há contorno na horizontal: borda de clipe, letra, traço da régua. A timeline é quase toda lisa, e o
// fundo combina com qualquer deslocamento.
struct Ponto { int x, y; };
inline std::vector<Ponto> contornos(const Foto& f) {
    std::vector<Ponto> r;
    for (int y = 0; y < f.h; y++) {
        const uint32_t* l = &f.px[(size_t)y * f.w];
        for (int x = 1; x < f.w; x++) if (l[x] != l[x - 1] && difere(l[x], l[x - 1])) r.push_back({x, y});
    }
    return r;
}
// folga: aceita o contorno até tantos pontos ao lado. Na régua cada risco é arredondado por si, e muda de lado com a rolagem.
// Fração dos contornos, das duas fotos, que não aparecem na outra se B for A rolada d pixels. salto: usa um a cada tantos.
inline double erroNos(const Foto& a, const Foto& b, const std::vector<Ponto>& ca, const std::vector<Ponto>& cb, int d, size_t salto, int* usados = nullptr, int folga = 0) {
    int n = 0, ruim = 0;
    auto confere = [&](const Foto& de, const Foto& em, const std::vector<Ponto>& c, int s) {
        for (size_t i = 0; i < c.size(); i += salto) {
            const int x = c[i].x + s;
            if (x < 1 || x >= em.w) continue;
            const size_t p = (size_t)c[i].y * de.w + c[i].x, l = (size_t)c[i].y * em.w;
            bool achou = false;
            for (int k = std::max(1, x - folga); !achou && k <= std::min(em.w - 1, x + folga); k++) achou = !difere(de.px[p], em.px[l + k]) && !difere(de.px[p - 1], em.px[l + k - 1]);
            n++;
            ruim += !achou;
        }
    };
    confere(b, a, cb, d);
    confere(a, b, ca, -d);
    if (usados) *usados = n;
    return n ? (double)ruim / n : 1;
}

// Quanto rolou. Devolve false na dúvida: sem certeza é melhor pular do que deslizar para o lado errado.
// regua: os números vizinhos só diferem num algarismo, então o lugar errado também combina quase tudo (5 a 10% de erro no
// Premiere). Ali o certo é praticamente exato, e é isso que se cobra. O palpite pode errar mais: a agulha muda entre as fotos.
inline bool quantoRolou(const Foto& a, const Foto& b, int palpite, int& d, bool regua = false) {
    if (a.w != b.w || a.h != b.h || a.w < 64 || a.h < 16) return false;
    if (a.px == b.px) { d = 0; return true; }
    const auto ca = contornos(a), cb = contornos(b);
    const size_t todos = std::max<size_t>(1, (ca.size() + cb.size()) / 6000);
    int n = 0;
    auto serve = [&](int v) { const double e = erroNos(a, b, ca, cb, v, todos, &n, regua) + (regua ? .01 * erroNos(a, b, ca, cb, v, todos) : 0); return n >= 24 ? e : 1.; };
    const double parado = serve(0);
    if (parado < .02) { d = 0; return true; }
    // O palpite do passo anterior quase sempre acerta, e aí custa uma comparação só.
    if (palpite && serve(palpite) < (regua ? .06 : .02)) { d = palpite; return true; }
    const int max = a.w * 3 / 4;
    const size_t poucos = std::max<size_t>(1, (ca.size() + cb.size()) / 500);
    std::vector<std::pair<double, int>> c;
    for (int v = -max; v <= max; v++) c.push_back({erroNos(a, b, ca, cb, v, poucos, nullptr, regua), v});
    std::partial_sort(c.begin(), c.begin() + std::min<size_t>(40, c.size()), c.end());
    c.resize(std::min<size_t>(40, c.size()));
    double melhor = 1, segundo = 1;
    int qual = 0;
    for (auto& [e, v] : c) { e = serve(v); if (e < melhor) { melhor = e; qual = v; } }
    for (auto& [e, v] : c) if (std::abs(v - qual) > 3) segundo = std::min(segundo, e);
    // Desenho repetido combina em vários lugares: isso não prova nada.
    if (regua && melhor < .02 && segundo > melhor + .03) { d = qual; return true; }
    if (melhor > .15 || parado < melhor + .1 || segundo < melhor + .1) return false;
    d = qual;
    return true;
}

// Zoom: xb = s * xa + t.
struct Escala { double s = 1, t = 0; };
// Bordas altas, que atravessam a faixa. Os clipes esticam com o zoom; nome, ícone e miniatura não, e só confundiriam.
struct Borda { int x, y; };
inline std::vector<Borda> bordas(const Foto& f) {
    std::vector<Borda> r;
    std::vector<int> n(f.w);
    for (int y = 0; y <= f.h; y++) {
        const uint32_t* l = y < f.h ? &f.px[(size_t)y * f.w] : nullptr;
        for (int x = 1; x < f.w; x++) {
            if (l && l[x] != l[x - 1] && difere(l[x], l[x - 1])) { n[x]++; continue; }
            if (n[x] >= 14) r.push_back({x, y - n[x]});
            n[x] = 0;
        }
    }
    return r;
}
// Quanto esticou, e em volta de onde. ancora: o mouse. Perto do começo da timeline o Premiere segura a ponta esquerda,
// então ela também vale como centro. Devolve false na dúvida.
// pista: quanto se espera que estique (1: não sei). Perto dela não preciso procurar o resto.
inline bool medirZoom(const Foto& a, const Foto& b, int ancora, Escala& e, double pista = 1) {
    if (a.w != b.w || a.h != b.h || a.w < 64) return false;
    const auto ba = bordas(a), bb = bordas(b);
    if (ba.size() < 2 || bb.size() < 2 || ba.size() + bb.size() > 6000) return false;
    // Por faixa, onde há borda, com 1 ponto de folga: cada clipe é arredondado por si.
    using Mapa = std::map<int, std::vector<char>>;
    auto mapear = [&](const std::vector<Borda>& v) {
        Mapa m;
        for (auto& p : v) for (int dy = -1; dy <= 1; dy++) { auto& l = m[p.y + dy]; if (l.empty()) l.assign(a.w, 0); for (int k = std::max(0, p.x - 1); k <= std::min(a.w - 1, p.x + 1); k++) l[k] = 1; }
        return m;
    };
    const Mapa ma = mapear(ba), mb = mapear(bb);
    struct Par { int x; const std::vector<char>* l; };
    auto juntar = [](const std::vector<Borda>& v, const Mapa& m) { std::vector<Par> r; for (auto& p : v) { auto i = m.find(p.y); r.push_back({p.x, i == m.end() ? nullptr : &i->second}); } return r; };
    const auto pa = juntar(ba, mb), pb = juntar(bb, ma);
    // Procurar com todas as bordas levaria 350 ms numa timeline cheia. Uma amostra acha os candidatos; todas decidem entre eles.
    auto nota = [&](double s, double t, size_t quantas = 1 << 30) {
        int n = 0, bons = 0;
        auto ver = [&](const std::vector<Par>& v, double s, double t) { const size_t pulo = std::max<size_t>(1, v.size() / quantas); for (size_t i = 0; i < v.size(); i += pulo) { const auto& p = v[i]; const int x = (int)std::lround(p.x * s + t); if (x < 2 || x >= a.w - 2) continue; n++; bons += p.l && (*p.l)[x]; } };
        ver(pa, s, t); ver(pb, 1 / s, -t / s);
        return n >= 4 ? (double)bons / n : 0.;
    };
    struct C { double n, s, t; };
    std::vector<C> c;
    auto procurar = [&](double de, double ate) {
        c.clear();
    for (double centro : {(double)ancora, 0.}) for (double s = de; s < ate; s *= 1.004) for (int o = -6; o <= 6; o++) {
        const double t = centro * (1 - s) + o, n = nota(s, t, 90) - std::abs(o) * .002 - (centro != ancora) * .002;
        if (n > .15) c.push_back({n, s, t});
    }
        std::sort(c.begin(), c.end(), [](const C& x, const C& y) { return x.n > y.n; });
    };
    // O que está preso ao clipe não estica: miniatura, moldura da seleção, ícone. Anda com a ponta esquerda ou com a direita dele, e não
    // conta nem a favor nem contra. Numa timeline com poucos clipes isso é quase tudo o que há para ver.
    auto notaInteira = [&](double s, double t) {
        double bons = 0, ruins = 0;
        auto ver = [&](const std::vector<Borda>& v, const std::vector<Par>& pares, double s, double t) {
            const size_t pulo = std::max<size_t>(1, v.size() / 400);
            for (size_t i = 0; i < v.size(); i += pulo) {
                const int x = (int)std::lround(v[i].x * s + t);
                if (x < 2 || x >= a.w - 2) continue;
                if (pares[i].l && (*pares[i].l)[x]) { bons++; continue; }
                bool preso = false;
                // v vem em ordem de altura: os vizinhos na lista são os da mesma faixa.
                auto tentar = [&](size_t k) {
                    if (std::abs(v[k].y - v[i].y) > 25) return false;
                    const int l = (int)std::lround(v[k].x * s + t), q = l + v[i].x - v[k].x;
                    if (k != i && l >= 0 && l < a.w && pares[k].l && (*pares[k].l)[l]) preso = q < 0 || q >= a.w || (pares[i].l && (*pares[i].l)[q]);
                    return !preso;
                };
                for (size_t k = i + 1; k < v.size() && k < i + 150 && tentar(k); k++) {}
                if (!preso) for (size_t k = i; k-- > 0 && k + 150 > i && tentar(k);) {}
                if (!preso) ruins++;
            }
        };
        ver(ba, pa, s, t); ver(bb, pb, 1 / s, -t / s);
        return bons >= 4 ? bons / (bons + ruins) : 0.;
    };
    auto melhorDe = [&](auto serve) {
        C r{0, 1, 0};
        int n = 0;
        for (auto& k : c) if (serve(k)) { const double v = notaInteira(k.s, k.t); if (v > r.n) r = {v, k.s, k.t}; if (++n == 60) break; }
        return r;
    };
    const auto todos = [](const C&) { return true; };
    C m{0, 1, 0};
    double rival = 0;
    if (pista != 1) { procurar(pista * .98, pista * 1.02); m = melhorDe(todos); }
    if (m.n < .85) {
        procurar(.5, 2);
        m = melhorDe(todos);
        rival = melhorDe([&](const C& k) { return std::fabs(std::log(k.s / m.s)) > .04; }).n;
    }
    if (m.n < .75 || std::fabs(m.s - 1) < .01 || notaInteira(1, 0) > m.n - .2 || rival > m.n - .1) return false;
    // Acerto fino: a reta que melhor liga cada borda à sua parceira.
    double n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (auto& p : ba) {
        const double x = p.x * m.s + m.t;
        int melhor = 99, qual = 0;
        for (auto& q : bb) if (std::abs(q.y - p.y) <= 1) if (const int d = std::abs(q.x - (int)std::lround(x)); d < melhor) { melhor = d; qual = q.x; }
        if (melhor > 2) continue;
        n++; sx += p.x; sy += qual; sxx += (double)p.x * p.x; sxy += (double)p.x * qual;
    }
    const double den = n * sxx - sx * sx;
    e = {m.s, m.t};
    if (n >= 3 && den > n * n * 400) { const double s = (n * sxy - sx * sy) / den; if (std::fabs(s / m.s - 1) < .02) e = {s, (sy - s * sx) / n}; }
    return true;
}

class Deslize {
public:
    enum { LEVE, MEDIA, FORTE, SAIDA };
    int curva = LEVE, duracao = 100;  // duração em % da de fábrica
    // Contas para o teste e para o aviso na tela.
    struct { int passos = 0, deslizou = 0, pulou = 0, reguaDepois = 0, reguaNao = 0, pelaRegua = 0, zoons = 0; double fotoMs = 0, medirMs = 0, subirMs = 0; } conta;

    // Leva uns 200 ms: dá para fazer antes, em outra thread.
    static ID3D11Device* criarPlaca() {
        ID3D11Device* d = nullptr;
        D3D_FEATURE_LEVEL n;
        D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, D3D11_CREATE_DEVICE_BGRA_SUPPORT, nullptr, 0, D3D11_SDK_VERSION, &d, &n, nullptr);
        return d;
    }
    // placa: se vier, continua sendo de quem chamou.
    bool abrir(HWND janela, ID3D11Device* placa = nullptr) {
        h_ = janela;
        if (placa) { d3d_ = placa; d3d_->AddRef(); } else d3d_ = criarPlaca();
        if (d3d_) d3d_->GetImmediateContext(&ctx_);
        IDXGIDevice* dx = nullptr;
        bool ok = d3d_ &&
                  SUCCEEDED(d3d_->QueryInterface(__uuidof(IDXGIDevice), (void**)&dx)) &&
                  SUCCEEDED(DCompositionCreateDevice(dx, __uuidof(IDCompositionDevice), (void**)&dc_)) &&
                  SUCCEEDED(dc_->CreateTargetForHwnd(h_, TRUE, &alvo_)) && SUCCEEDED(dc_->CreateVisual(&raiz_)) && SUCCEEDED(dc_->CreateVisual(&mundo_));
        if (ok) raiz_->AddVisual(mundo_, FALSE, nullptr);
        larga(dx);
        if (!ok) fechar();
        QueryPerformanceFrequency(&freq_);
        return ok;
    }
    void fechar() {
        parar();
        larga(escala_); larga(mundo_); larga(raiz_); larga(alvo_); larga(dc_); larga(ctx_); larga(d3d_);
        if (bmp_) { DeleteDC(mem_); DeleteObject(bmp_); bmp_ = nullptr; }
    }
    // A área que rola, em pixels da janela. Cabeçalhos parados ficam de fora. regua: quantas linhas do alto são pintadas
    // à parte, depois do resto (no Premiere, 15 a 25 ms depois).
    void area(RECT r, int regua = 0) { if (!EqualRect(&r, &r_) || regua != regua_) { parar(); r_ = r; regua_ = regua; } }

    // Antes de o programa tratar o giro. giro: o delta da roda. chave: as teclas juntas, porque a mesma roda pode rolar
    // ou dar zoom. ancora: o mouse, em pontos da área; o zoom é em volta dele (-1: não sei). Devolve false se este gesto já mostrou que não é rolagem para o lado.
    bool antes(int giro, int chave = 0, int ancora = -1) {
        if (!dc_) return false;
        comecou_ = agora();
        if (sabido_[chave].naoAte > comecou_) { parar(); return false; }
        conta.passos++;
        giro_ = giro; chave_ = chave; ancora_ = ancora;
        if (ativo_ && espera_) medirRegua();
        if (ativo_) verRegua();
        else {
            Foto f;
            if (!fotografar(f)) return false;
            velha_ = f.linhas(regua_, f.h);
            mundoX_ = reguaX_ = 0; mundoZ_ = reguaZ_ = esperaZ_ = 1; cam_ = {}; pendente_ = espera_ = duvida_ = false; esperaPal_ = esperaN_ = 0;
            if (!ladrilho(velha_, 0, 1, 1) || (regua_ && !ladrilho(velhaRegua_ = f.linhas(0, regua_), 0, 1, 0))) { ativo_ = true; parar(); return false; }
            // Escala nova a cada deslize: devolver a antiga a 1 não vale para o primeiro quadro, que sairia no tamanho do zoom anterior.
            larga(escala_);
            ativo_ = true;
            if (FAILED(dc_->CreateScaleTransform(&escala_)) || FAILED(mundo_->SetTransform(escala_))) { parar(); return false; }
            raiz_->SetOffsetX((float)r_.left); raiz_->SetOffsetY((float)r_.top);
            raiz_->SetClip(D2D_RECT_F{0, 0, (float)f.w, (float)f.h});
            alvo_->SetRoot(raiz_);
        }
        // Já sei quanto um giro destes anda: começa a deslizar sem esperar o redesenho.
        prever();
        esperar();
        return true;
    }
    // Outros giros entraram na mesma mensagem (a Timeline leve junta os que estão na fila), e só depois dela se sabe. Sem contá-los,
    // aprenderia que um giro só anda o que eles andaram juntos, e o próximo deslizaria longe demais.
    void juntou(int mais) { if (mais) { giro_ += mais; prever(); } }
    // Depois que o programa redesenhou.
    void depois() {
        if (!ativo_) return;
        const double t0 = agora();
        demora_ = demora_ ? demora_ * .6 + (t0 - comecou_) * .4 : t0 - comecou_;
        int d = 0;
        Foto f;
        if (!fotografar(f)) { parar(); return; }
        Foto nova = f.linhas(regua_, f.h);
        const double t1 = agora();
        // O que este gesto já fez antes é o que se tenta primeiro.
        const bool eraZoom = sabido_[chave_].fator != 0;
        Escala z;
        bool ok = !eraZoom && quantoRolou(velha_, nova, esperaPal_ + palpite_, d), zoom = false;
        if (!ok && ancora_ >= 0 && nova.px != velha_.px) {
            // No primeiro giro a pista é a medida de fábrica do Premiere; se não servir, medirZoom procura o resto.
            const double sei = esperaZ_ * palpiteZ_;
            zoom = medirZoom(velha_, nova, ancora_, z, sei != 1 ? sei : std::pow(1.112, giro_ / 120.));
        }
        if (!ok && !zoom && eraZoom) ok = quantoRolou(velha_, nova, 0, d);
        const double t2 = agora();
        conta.fotoMs += (t1 - t0) * 1000; conta.medirMs += (t2 - t1) * 1000;
        if (!zoom && (!ok || !d)) {
            // Um clipe comprido enche a vista, uma borda acabou de entrar, ou não é rolagem para o lado: quem diz é a régua,
            // que ainda vai ser pintada. Até lá segue o palpite.
            if (regua_) {
                espera_ = true; duvida_ |= !ok; esperaN_++; esperaPal_ += palpite_; esperaZ_ *= palpiteZ_; esperaDesde_ = t2;
                palpite_ = 0; palpiteZ_ = 1;
                medirRegua();
            } else if (!ok) desistir();
            else if (agora() > cam_.ini + cam_.dura) parar();
            else mirar(mundoX_, mundoZ_);
            return;
        }
        if (!esperaN_) { if (zoom) sabido_[chave_] = {0, giro_, 0, 0, 0, z.s}; else sabido_[chave_] = {d, giro_, 0}; }
        espera_ = duvida_ = false; esperaPal_ = esperaN_ = 0; esperaZ_ = 1;
        if (zoom) { mundoZ_ *= z.s; mundoX_ -= z.t / mundoZ_; conta.zoons++; }
        else mundoX_ += d / mundoZ_;
        if (!ladrilho(nova, mundoX_, mundoZ_, 1)) { parar(); return; }
        std::swap(velha_, nova);
        conta.subirMs += (agora() - t2) * 1000;
        conta.deslizou++;
        pendente_ = regua_ > 0;
        conferir_ = false;
        candidata_.px.clear();  // o tempo preso redesenhando este giro não prova que ela parou de mudar
        reguaDesde_ = agora();
        verRegua(&f);
        mirar(mundoX_, mundoZ_);
    }
    // Chamar de vez em quando: recebe a régua atrasada e tira a foto da frente quando o deslize acabou.
    void vigiar() {
        if (!ativo_) return;
        if (pendente_) { verRegua(); dc_->Commit(); }
        if (espera_) {
            medirRegua();
            if (!ativo_) return;
            // Sem a resposta não acabo, mesmo com o deslize já parado: é ela que diz se a timeline chegou ao limite.
            if (espera_ && agora() - esperaDesde_ <= .06 + demora_) return;
            if (espera_) {
                // A régua não andou. Os clipes mudaram: rolagem de cima para baixo. Não mudaram: é o fim da timeline.
                if (duvida_) { desistir(); return; }
                sabido_[chave_].parede = giro_ > 0 ? 1 : -1;
                if (esperaPal_ || esperaZ_ != 1) { esperaPal_ = 0; esperaZ_ = 1; mirar(mundoX_, mundoZ_); }
            }
        }
        const double fim = cam_.ini + cam_.dura + .02, t = agora();
        if (t > fim && pendente_ && t < fim + .1) return;
        if (t > fim) { conta.reguaNao += pendente_; parar(); }
    }
    // Clique, tecla, outra pintura: a tela de verdade volta na hora.
    void parar() {
        if (!dc_) return;
        for (auto& p : ladrilhos_) { for (auto& l : p) soltar(l); p.clear(); }
        // De volta ao zero: até a animação seguinte começar, vale a posição que ficou aqui, e o deslize nasceria fora do lugar.
        if (ativo_) { mundo_->RemoveAllVisuals(); mundo_->SetOffsetX(0.f); alvo_->SetRoot(nullptr); dc_->Commit(); }
        ativo_ = pendente_ = espera_ = duvida_ = false;
        esperaPal_ = esperaN_ = 0; esperaZ_ = 1;
    }
    bool ativo() const { return ativo_; }
    LONG esquerda() const { return r_.left; }

private:
    struct Ladrilho { IDCompositionVisual* v[3]{}; };
    // De x0 com velocidade v0 até x1 parado, em dura segundos: um giro novo no meio não dá tranco.
    // Na tela, um ponto do mundo aparece em z * ponto - x. Rolar muda x; o zoom muda os dois juntos, e o mouse fica parado.
    struct Trilho { double x0, v0, x1; };
    struct Camera { double ini = 0, dura = 0; int entra = 1, sai = 1; Trilho x{0, 0, 0}, z{1, 0, 1}; };
    struct Sabido { int passo = 0, giro = 0; double naoAte = 0; int falhas = 0, parede = 0; double fator = 0; };  // parede: para este lado a timeline acabou

    // Zoom, rolagem de cima para baixo, outra coisa: por um tempo nem tenta de novo com estas teclas. Cada tentativa segura a
    // tela até a régua responder, então o tempo cresce enquanto der errado.
    void desistir() {
        conta.pulou++;
        auto& k = sabido_[chave_];
        k = {0, 0, agora() + (2 << std::min(k.falhas, 3)), k.falhas + 1};
        parar();
    }
    // Sem borda de clipe para medir, a régua diz quanto rolou.
    void medirRegua() {
        Foto r;
        if (!fotografar(r, regua_)) { parar(); return; }
        if (r.px == velhaRegua_.px) return;
        int d = 0, andou = 0;
        const double fz = esperaZ_;
        if (fz != 1) {
            // Zoom sem borda à vista: já se sabe quanto um giro destes estica, e a régua mudou.
            const double z = mundoZ_ * fz;
            mundoX_ += ancora_ / mundoZ_ - ancora_ / z;
            mundoZ_ = z;
        } else {
            if (reguaZ_ != mundoZ_ || !quantoRolou(velhaRegua_, r, (int)std::lround((mundoX_ - reguaX_) * mundoZ_) + esperaPal_, d, true)) {
                // Só insisto em não tentar de novo se os clipes também mudaram de um jeito que não é rolagem.
                if (duvida_) desistir(); else parar();
                return;
            }
            // Pode ser só a agulha andando, ou a pintura de um giro anterior: sigo esperando.
            andou = (int)std::lround((reguaX_ - mundoX_) * mundoZ_ + d);
            mundoX_ += andou / mundoZ_;
        }
        Foto f;
        if ((andou || fz != 1) && !fotografar(f)) { parar(); return; }
        if (!ladrilho(r, mundoX_, mundoZ_, 0)) { parar(); return; }
        velhaRegua_ = std::move(r); reguaX_ = mundoX_; reguaZ_ = mundoZ_; pendente_ = false;
        if (!andou && fz == 1) { dc_->Commit(); return; }
        velha_ = f.linhas(regua_, f.h);
        if (!ladrilho(velha_, mundoX_, mundoZ_, 1)) { parar(); return; }
        esperaZ_ = 1;
        if (fz != 1) { espera_ = duvida_ = false; esperaN_ = esperaPal_ = 0; conta.deslizou++; conta.zoons++; mirar(mundoX_, mundoZ_); return; }
        if (esperaN_ == 1) sabido_[chave_] = {andou, giro_, 0};
        // Mais de um giro na fila: a régua pode ter mostrado só o primeiro.
        espera_ = --esperaN_ > 0;
        esperaPal_ = espera_ && std::abs(esperaPal_) > std::abs(andou) ? esperaPal_ - andou : 0;
        duvida_ = false;
        conta.deslizou++; conta.pelaRegua++;
        mirar(mundoX_ + esperaPal_ / mundoZ_, mundoZ_);
    }

    static void soltar(Ladrilho& l) { for (auto*& v : l.v) larga(v); }
    double agora() const { LARGE_INTEGER t; QueryPerformanceCounter(&t); return (double)t.QuadPart / freq_.QuadPart; }

    // O caminho: a velocidade é proporcional a u^entra * (1-u)^sai, então quanto maior o número, mais mole a partida ou a chegada. (1, 1) é o
    // vai e vem comum. A velocidade que já havia some junto com a chegada, sem passar do ponto.
    static double caminho(int a, int b, double u) {
        double c = 1, r = 0, bin = 1;
        for (int k = 1; k <= b; k++) c *= (double)(a + 1 + k) / k;  // (a+b+1)! / (a! b!), sem o (a+1) que se cancela embaixo
        c *= a + 1;
        for (int k = 0; k <= b; k++) { r += bin * std::pow(u, a + k + 1) / (a + k + 1); bin *= -(double)(b - k) / (k + 1); }
        return c * r;
    }
    static double ritmo(int a, int b, double u) {
        double c = a + 1;
        for (int k = 1; k <= b; k++) c *= (double)(a + 1 + k) / k;
        return c * std::pow(u, a) * std::pow(1 - u, b);
    }
    void ponto(const Trilho& c, double u, double& x, double& v) const {
        const int a = cam_.entra, b = cam_.sai;
        const double d = c.x1 - c.x0, T = cam_.dura;
        x = c.x0 + d * caminho(a, b, u) + c.v0 * T * u * std::pow(1 - u, b + 1);
        v = d / T * ritmo(a, b, u) + c.v0 * std::pow(1 - u, b) * (1 - (b + 2) * u);
    }
    void onde(const Trilho& c, double t, double& x, double& v) const {
        const double T = cam_.dura, u = T > 0 ? std::clamp((t - cam_.ini) / T, 0., 1.) : 1;
        if (u >= 1) { x = c.x1; v = 0; return; }
        ponto(c, u, x, v);
    }
    // Quanto o giro de agora deve andar, pelo que os anteriores ensinaram.
    void prever() {
        const auto& k = sabido_[chave_];
        const bool livre = k.giro && k.parede * giro_ <= 0;
        palpite_ = livre ? (int)std::lround((double)k.passo * giro_ / k.giro) : 0;
        palpiteZ_ = livre && k.fator && ancora_ >= 0 ? std::pow(k.fator, (double)giro_ / k.giro) : 1;
    }
    // Para onde vai a câmera contando os giros que ainda não foram medidos.
    void esperar() {
        const double f = esperaZ_ * palpiteZ_, z = mundoZ_ * f;
        mirar(mundoX_ + (f != 1 ? ancora_ / mundoZ_ - ancora_ / z : 0) + (esperaPal_ + palpite_) / z, z, demora_);
    }
    // x1: o ponto do mundo na borda esquerda. z1: a escala.
    // mais: tempo além do normal. No começo do giro ainda vem o redesenho, e a curva precisa caber inteira nele e no resto.
    void mirar(double x1, double z1, double mais = 0) {
        // A animação antiga e a nova trocam no mesmo quadro: as duas contas usam a hora dele.
        DCOMPOSITION_FRAME_STATISTICS e{};
        double t = agora();
        if (SUCCEEDED(dc_->GetFrameStatistics(&e)) && e.timeFrequency.QuadPart) t = std::max(t, (double)e.nextEstimatedFrameTime.QuadPart / e.timeFrequency.QuadPart);
        // Com zoom no meio, o limite de velocidade tem de ser o mesmo nos dois trilhos, ou o ponto sob o mouse sairia do lugar.
        double x, vx, z, vz;
        // O mesmo destino: a curva segue. Recomeçar do meio, quando o redesenho confirma o previsto, estragaria a partida mole.
        if (t < cam_.ini + cam_.dura && std::fabs(x1 * z1 - cam_.x.x1) < .5 && std::fabs(z1 / cam_.z.x1 - 1) < .001 && !mais) { dc_->Commit(); return; }
        onde(cam_.x, t, x, vx); onde(cam_.z, t, z, vz);
        // A partida mole só vale saindo do repouso: recomeçar devagar a cada clique da roda daria trancos.
        const bool andando = std::fabs(vx) > 20 || std::fabs(vz) > .02;
        const int sai = curva == SAIDA ? 2 : curva == FORTE ? 6 : curva == MEDIA ? 3 : 1, entra = curva == SAIDA ? 0 : andando ? 1 : sai;
        if (!entra) vx = vz = 0;
        // As curvas moles passam mais depressa pelo meio: duram um pouco mais, para o meio não virar um pulo.
        const double T = std::clamp(demora_ * 1.7, .14, .30) * (curva == MEDIA ? 1.15 : curva == FORTE ? 1.3 : 1) * std::clamp((double)duracao, 25., 400.) / 100 + mais;
        const double dx = x1 * z1 - x, dz = z1 - z;
        auto freio = [&](double v, double d) { const double teto = (sai + 2) * std::fabs(d) / T; return v * d > 0 && std::fabs(v) > teto ? teto / std::fabs(v) : 1.; };
        // Acima deste limite a curva passaria do ponto e voltaria.
        const bool zoom = std::fabs(dz) > 1e-6 || std::fabs(vz) > 1e-6;
        const double fr = zoom ? freio(vz, dz) : freio(vx, dx);
        vx *= fr; vz *= fr;
        cam_ = {t, T, entra, sai, {x, vx, x1 * z1}, {z, vz, z1}};
        LARGE_INTEGER i;
        i.QuadPart = (LONGLONG)(t * freq_.QuadPart);
        auto animar = [&](const Trilho& c, double sinal) {
            IDCompositionAnimation* a = nullptr;
            if (FAILED(dc_->CreateAnimation(&a))) return a;
            a->SetAbsoluteBeginTime(i);
            // O Windows só anima cúbicas: a curva vai em pedaços que se encontram na posição e na velocidade. A comum já é uma cúbica só.
            const int n = entra + sai <= 2 ? 1 : 8;
            const double p = T / n;
            for (int k = 0; k < n; k++) {
                double q0, v0, q1, v1;
                ponto(c, (double)k / n, q0, v0); ponto(c, (double)(k + 1) / n, q1, v1);
                const double d = q1 - q0;
                a->AddCubic(k * p, (float)(sinal * q0), (float)(sinal * v0), (float)(sinal * (3 * d - (2 * v0 + v1) * p) / (p * p)), (float)(sinal * ((v0 + v1) * p - 2 * d) / (p * p * p)));
            }
            a->End(T, (float)(sinal * c.x1));
            return a;
        };
        auto* ax = animar(cam_.x, -1);
        if (ax) mundo_->SetOffsetX(ax);
        larga(ax);
        if (zoom) { auto* az = animar(cam_.z, 1); if (az) escala_->SetScaleX(az); larga(az); }
        else escala_->SetScaleX((float)z1);
        dc_->Commit();
    }

    // A régua já foi pintada no lugar novo? Só então a foto dela entra; até lá segue a de antes, deslizando junto.
    void verRegua(const Foto* f = nullptr) {
        if (!pendente_) return;
        Foto minha;
        if (!f) { if (!fotografar(minha, regua_)) return; f = &minha; }  // só ela: isto roda a cada 10 ms
        Foto r = f->linhas(0, regua_);
        const auto ca = contornos(velhaRegua_), cb = contornos(r);
        const int d = (int)std::lround((mundoX_ - reguaX_) * mundoZ_);
        const bool esticou = reguaZ_ != mundoZ_;  // depois do zoom ela é outra: basta ter mudado
        // Igual: ainda não foi pintada, ou foi e voltou ao mesmo lugar.
        const bool assentou = agora() - reguaDesde_ > .04 + demora_;
        if (r.px == velhaRegua_.px) { if (!d && !esticou && (!conferir_ || assentou)) pendente_ = false; return; }
        // Depois do zoom o Premiere a pinta em duas etapas, a primeira com a agulha no lugar errado: só vale quando para de mudar.
        if (esticou) {
            if (r.px != candidata_.px) { candidata_ = std::move(r); candidataDesde_ = agora(); return; }
            if (agora() - candidataDesde_ < .055) return;  // no Premiere a primeira etapa dura de 17 a 33 ms
        }
        // Muitos giros juntos não deixam pedaço em comum para conferir. E, passado o tempo da pintura, ela só pode estar certa.
        if (!assentou && !esticou && std::abs(d) < r.w * 3 / 4 && erroNos(velhaRegua_, r, ca, cb, d, 1, nullptr, 1) > .1) return;
        conta.reguaDepois += f == &minha;
        if (!ladrilho(r, mundoX_, mundoZ_, 0)) return;
        velhaRegua_ = std::move(r);
        reguaX_ = mundoX_; reguaZ_ = mundoZ_;
        // E, se ainda pode mudar, sigo olhando.
        conferir_ = esticou || conferir_;
        pendente_ = conferir_ && !assentou;
    }
    // so: só estas linhas do alto; 0 é a área toda.
    bool fotografar(Foto& f, int so = 0) {
        const int w = r_.right - r_.left, h = r_.bottom - r_.top, n = so ? so : h;
        if (w < 64 || h < 16) return false;
        HDC d = GetDC(h_);
        if (!bmp_ || bw_ != w || bh_ != h) {
            if (bmp_) { DeleteDC(mem_); DeleteObject(bmp_); }
            BITMAPINFO bi{};
            bi.bmiHeader = {sizeof(BITMAPINFOHEADER), w, -h, 1, 32, BI_RGB};
            mem_ = CreateCompatibleDC(d);
            bmp_ = CreateDIBSection(d, &bi, 0, &bits_, nullptr, 0);
            SelectObject(mem_, bmp_);
            bw_ = w; bh_ = h;
        }
        const bool ok = bmp_ && BitBlt(mem_, 0, 0, w, n, d, r_.left, r_.top, SRCCOPY);
        ReleaseDC(h_, d);
        if (!ok) return false;
        GdiFlush();
        f.w = w; f.h = n;
        f.px.assign((uint32_t*)bits_, (uint32_t*)bits_ + (size_t)w * n);
        return true;
    }
    // A cor que mais aparece em 24 pontos: uma letra na beirada não vira um risco comprido.
    static uint32_t corDaPonta(const uint32_t* p) {
        uint32_t r = p[0];
        for (int i = 0, m = 0; i < 24; i++) if (const int n = (int)std::count(p, p + 24, p[i]); n > m) { m = n; r = p[i]; }
        return r;
    }
    IDCompositionSurface* superficie(const uint32_t* px, int w, int h, int linha) {
        IDCompositionSurface* s = nullptr;
        if (FAILED(dc_->CreateSurface(w, h, DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_ALPHA_MODE_IGNORE, &s))) return nullptr;
        ID3D11Texture2D* t = nullptr;
        POINT o{};
        if (FAILED(s->BeginDraw(nullptr, __uuidof(ID3D11Texture2D), (void**)&t, &o))) { larga(s); return nullptr; }
        D3D11_BOX b = {(UINT)o.x, (UINT)o.y, 0, (UINT)(o.x + w), (UINT)(o.y + h), 1};
        ctx_->UpdateSubresource(t, 0, &b, px, linha * 4, 0);
        larga(t);
        s->EndDraw();
        return s;
    }
    // Uma foto no lugar dela do mundo. A cor de cada linha da ponta, esticada, cobre o que ainda não foi pintado:
    // um clipe comprido parece continuar, em vez de abrir um buraco preto.
    // parte: 0 é a régua, 1 são os clipes.
    bool ladrilho(const Foto& f, double x, double z, int parte) {
        const double w = f.w / z;
        auto& meus = ladrilhos_[parte];
        Ladrilho l;
        std::vector<uint32_t> ponta(f.h);
        for (int i = 0; i < 3; i++) {
            IDCompositionSurface* s;
            if (!i) s = superficie(f.px.data(), f.w, f.h, f.w);
            else {
                for (int y = 0; y < f.h; y++) ponta[y] = corDaPonta(&f.px[(size_t)y * f.w + (i == 1 ? 0 : f.w - 24)]);
                s = superficie(ponta.data(), 1, f.h, 1);
            }
            if (!s || FAILED(dc_->CreateVisual(&l.v[i]))) { larga(s); soltar(l); return false; }
            l.v[i]->SetContent(s);
            larga(s);
            l.v[i]->SetOffsetX((float)(i == 1 ? x - w : i == 2 ? x + w : x));
            l.v[i]->SetOffsetY(parte ? (float)regua_ : 0.f);
            l.v[i]->SetTransform(D2D_MATRIX_3X2_F{{{(float)(i ? w : 1 / z), 0, 0, 1, 0, 0}}});
            if (!i) l.v[i]->SetBitmapInterpolationMode(DCOMPOSITION_BITMAP_INTERPOLATION_MODE_LINEAR);
            if (i) { l.v[i]->SetBitmapInterpolationMode(DCOMPOSITION_BITMAP_INTERPOLATION_MODE_NEAREST_NEIGHBOR); }
        }
        // As pontas só valem para a foto mais nova, e ficam atrás de todas as fotos.
        for (auto& o : meus) for (int i = 1; i < 3; i++) if (o.v[i]) { mundo_->RemoveVisual(o.v[i]); larga(o.v[i]); }
        // Sem referência, FALSE é na frente de todas e TRUE é atrás (o contrário do que o nome diz).
        mundo_->AddVisual(l.v[0], FALSE, nullptr);
        for (int i = 1; i < 3; i++) mundo_->AddVisual(l.v[i], TRUE, nullptr);
        meus.push_back(l);
        while (meus.size() > 6) { mundo_->RemoveVisual(meus[0].v[0]); soltar(meus[0]); meus.pop_front(); }
        return true;
    }

    HWND h_ = nullptr;
    RECT r_{};
    ID3D11Device* d3d_ = nullptr;
    ID3D11DeviceContext* ctx_ = nullptr;
    IDCompositionDevice* dc_ = nullptr;
    IDCompositionTarget* alvo_ = nullptr;
    IDCompositionVisual *raiz_ = nullptr, *mundo_ = nullptr;
    IDCompositionScaleTransform* escala_ = nullptr;
    HDC mem_ = nullptr;
    HBITMAP bmp_ = nullptr;
    void* bits_ = nullptr;
    int bw_ = 0, bh_ = 0;
    LARGE_INTEGER freq_{};
    std::deque<Ladrilho> ladrilhos_[2];
    Foto velha_, velhaRegua_, candidata_;
    std::map<int, Sabido> sabido_;
    Camera cam_{};
    bool ativo_ = false, pendente_ = false, espera_ = false, duvida_ = false, conferir_ = false;
    double mundoX_ = 0, reguaX_ = 0, comecou_ = 0, demora_ = 0;
    int giro_ = 0, chave_ = 0, palpite_ = 0, regua_ = 0;
    int esperaPal_ = 0, esperaN_ = 0;  // giros que só a régua vai medir: quanto se espera que andem, e quantos são
    double esperaDesde_ = 0, reguaDesde_ = 0, candidataDesde_ = 0;
    // O mesmo para o zoom: escala da foto mais nova, da régua mais nova, do giro de agora e dos que esperam.
    double mundoZ_ = 1, reguaZ_ = 1, palpiteZ_ = 1, esperaZ_ = 1;
    int ancora_ = -1;
};
