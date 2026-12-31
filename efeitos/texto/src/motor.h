// O motor do Text Motion: acha letras, palavras e linhas na imagem do texto e anima cada pedaço. Sem nada da Adobe.
//
// O Premiere não diz a um efeito onde está cada letra; a imagem diz. Por isso serve para qualquer fonte, e um MOGRT ou
// um PNG de texto também anima. Letra que encosta na vizinha (manuscrita, contorno grosso) anda junto com ela.
#pragma once
#include <cstdint>
#include <memory>
#include <vector>
namespace txt {
// Quadro de 4 canais, alfa reto. alfa = posição do alfa no pixel (3 em BGRA, 0 em ARGB).
struct Quadro { void* dados; int passo; int larg, alt; bool flutua; int alfa; };
struct Caixa { int x0 = 1 << 30, y0 = 1 << 30, x1 = 0, y1 = 0; void junta(const Caixa& c); int w() const { return x1 - x0; } int h() const { return y1 - y0; } };
struct Letra { Caixa c; int palavra = 0, linha = 0; };
struct Texto {
  int w = 0, h = 0;
  Caixa area;                   // o pedaço do quadro que px guarda: o que tem letra
  std::vector<float> px;        // premultiplicado, na ordem do quadro
  std::vector<int32_t> dono;    // letra de cada pixel, ou -1
  std::vector<Letra> letras;    // na ordem de leitura
  std::vector<Caixa> linhas;
  int palavras = 0;
  const float* em(int x, int y) const { return &px[(size_t(y - area.y0) * area.w() + (x - area.x0)) * 4]; }  // só dentro de area
};
enum { POR_LETRA = 1, POR_PALAVRA, POR_LINHA, POR_TUDO };
enum { ORDEM_NORMAL = 1, ORDEM_INVERSA, ORDEM_DO_MEIO, ORDEM_DAS_PONTAS, ORDEM_SORTEADA };
enum { CURVA_SUAVE = 1, CURVA_LINEAR, CURVA_PASSA, CURVA_QUICA, CURVA_ELASTICO, CURVA_SECO };
enum { SAIDA_IGUAL = 1, SAIDA_OPOSTA };
enum { QUIQUE_PASSA = 1, QUIQUE_VOLTA };
enum { ANCORA_MEIO = 1, ANCORA_BASE, ANCORA_TOPO, ANCORA_ESQUERDA, ANCORA_DIREITA };
// A curva que a pessoa deu aos keyframes de In ou Out. Com ela, cada pedaço anda por esta curva, um depois do outro, no lugar
// do Easing. Keyframe reto não tem curva: aí vale o Easing.
struct Curva {
  bool ha = false; float t = 0;                      // t: quanto do tempo entre o primeiro e o último keyframe já passou, 0 a 1
  int n = 0; float x[65], v[65];                     // instante (0 a 1) e valor (1 = 100)
  float em(float q) const;
  // O tempo dos keyframes, para o bounce, que vem depois do último: segundos desde o primeiro, quanto duram, e de que valor a que valor (1 = 100).
  bool tem = false; double desde = 0; float dura = 0, de = 0, ate = 1;
};
struct Ajustes {
  float entra = 100, sai = 0;                        // 0 a 100, com keyframes
  int por = POR_LETRA, ordem = ORDEM_NORMAL, curva = CURVA_SUAVE, saida = SAIDA_IGUAL, ancora = ANCORA_MEIO, semente = 1;
  float atraso = 70;                                 // 0 = todos juntos, 100 = um de cada vez
  // De onde cada pedaço vem. x, y e desfoque em % da altura da linha: o preset serve para qualquer tamanho de letra.
  float x = 0, y = 0, escala = 100, escalaX = 100, giro = 0, giroX = 0, giroY = 0, opacidade = 100, desfoque = 0, espaco = 0, sorteio = 0, redemoinho = 0;
  float tinta = 0, cor[3] = {1, 1, 1};               // na ordem dos canais do quadro, sem o alfa
  bool mascara = false; int rastro = 0;
  // O que não para enquanto o texto está na tela.
  float ondaY = 0, ondaGiro = 0, ondaEscala = 0, tremor = 0, ritmo = 1, onda = 20;
  // O bounce: cada pedaço chega e balança no lugar, no tempo dele. Na saída, balança antes de ir.
  float quique = 0, quiqueRitmo = 2.5f, quiqueCai = 5;  // % do caminho que passa do ponto; balanços por segundo; quanto morre por segundo
  float quiquePulo = 0, quiqueAmassa = 0;               // altura em % da linha, e amassar em %: valem também em preset que não sai do lugar
  int quiqueTipo = QUIQUE_PASSA; bool quiquePos = true, quiqueEsc = true, quiqueGiro = true;
  double segundos = 0;
  Curva cEntra, cSai;
};
std::shared_ptr<const Texto> ler(const Quadro& q);   // guarda as últimas leituras: texto parado não se lê de novo
bool parado(const Ajustes& a);
void animar(const Texto& t, const Ajustes& a, const Quadro& in, const Quadro& out);
void copiar(const Quadro& in, const Quadro& out);
void encerrar();
}
