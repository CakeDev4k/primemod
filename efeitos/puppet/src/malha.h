// A malha do Puppet e a conta que a deforma. Não sabe nada de Premiere nem de GPU.
//
// Três etapas, da rara para a frequente:
//   1. Malha: a silhueta da imagem vira uma grade de quadrados, e a matriz do sistema é fatorada.
//      Só quando um pino nasce ou some, ou quando a silhueta muda.
//   2. Pose: com os pinos num lugar novo, acha a posição de cada vértice (ARAP: cada quadrado
//      gira livre, mas resiste a esticar). Só quando um pino anda.
//   3. Desenho: triângulos em blocos de 16x16 pixels, para a placa (ou a CPU) achar o seu na hora.
#pragma once
#include <algorithm>
#include <cstdint>
#include <memory>
#include <vector>

namespace pup {

const int kMaxPinos = 16;
const int kBloco = 16;       // pixels do lado de um bloco (o mesmo dos kernels)
const int kCasas = 190;      // casas da silhueta no lado maior do quadro (o mesmo dos kernels)
const int kPalavras = 16;    // por triângulo, ver Desenho

// r = onde o pino foi posto; p = onde ele está agora. Em pixels do quadro que se desenha.
struct Pino { float rx, ry, px, py; };
struct Pinos { int n = 0; Pino v[kMaxPinos]; };

// Onde há imagem. Cada casa é uma fração do quadro, e não um tanto de pixels: em meia resolução a silhueta, a malha e a
// pose são as mesmas, só menores, e a prévia não muda de jeito na hora de exportar. Há uma casa de folga em cada borda, para
// a beirada de uma imagem que enche o quadro sair suave.
struct Silhueta {
  int larg = 0, alt = 0;     // do quadro
  int cols = 0, lins = 0, maior = 1; // maior = o lado maior do quadro
  float lado() const { return float(maior) / kCasas; } // de uma casa, em pixels
  std::vector<uint8_t> tem;
  // Os pixels da casa c, de n: todos os que ela toca (a mesma conta de pupCasa, em kernel.h).
  void faixa(int c, int n, int& a, int& b) const { a = std::min(std::max((c - 1) * maior / kCasas, 0), n - 1); b = std::min(std::max((c * maior + kCasas - 1) / kCasas, 1), n); }
  void medir(int w, int h);  // acerta cols, lins e maior, e zera
  void encher() { tem.assign(size_t(cols) * lins, 1); }
};

class Malha {
public:
  // nullptr = nenhum pino caiu perto da imagem.
  static std::shared_ptr<const Malha> criar(const Silhueta& s, const Pinos& pinos, int densidade);
  int vertices() const { return int(rx_.size()); }
  int quadrados() const { return int(cel_.size()); }
  // Vértices na pose dos pinos: x e y, vertices() de cada. Mesma entrada, mesma saída, em qualquer
  // ordem de quadros: a prévia e a exportação dependem disso.
  void pose(const Pinos& pinos, std::vector<float>& x, std::vector<float>& y) const;
  bool pinoVale(int i) const { return i < kMaxPinos && cola_[i].cel >= 0; }

private:
  friend struct Montador;
  struct Cel { int v[4]; };                       // 0 1 / 2 3
  struct Cola { int cel = -1; float w[4] = {}; float dx = 0, dy = 0; };
  std::vector<float> rx_, ry_;
  std::vector<Cel> cel_;                          // na ordem de desenho: a última fica na frente
  std::vector<int> viz_;                          // 4 vizinhos por quadrado, ou o próprio
  std::vector<int> grupo_;                        // pedaço solto de cada vértice
  std::vector<uint8_t> preso_;                    // o pedaço tem pino?
  std::vector<int> ini_, pos_;                    // perfil da fatoração: 1ª coluna e começo de cada linha
  std::vector<float> l_, inv_;
  std::vector<int> ordem_;                        // vértice de cada linha
  std::vector<int> lugar_;                        // linha de cada vértice
  Cola cola_[kMaxPinos];
  float lado_ = 1;
  friend struct Desenho;
};

// O que a placa recebe: [começo de cada bloco (+1)] [triângulos de cada bloco] [triângulos].
// Triângulo: 3 lados (a, b, c), a origem na imagem (ux, uy, uc, vx, vy, vc) e os sinais dos lados.
struct Desenho {
  int larg = 0, alt = 0, bx = 0, by = 0;          // saída e blocos
  uint32_t triEm = 0;                             // palavra em que os triângulos começam
  std::vector<uint32_t> dados;
  // (ox, oy) = canto da saída no plano da imagem.
  void montar(const Malha& m, const std::vector<float>& x, const std::vector<float>& y, int w, int h, int ox, int oy);
};

// Quanto a pose passa das bordas do quadro da imagem.
struct Folga { int e = 0, c = 0, d = 0, b = 0; };
Folga folga(const std::vector<float>& x, const std::vector<float>& y, int w, int h);

bool parado(const Pinos& p);                      // nenhum pino saiu do lugar

} // namespace pup
