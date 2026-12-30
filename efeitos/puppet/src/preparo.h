// O que os dois caminhos (placa e CPU) dividem: os controles, as contas já feitas e o registro.
#pragma once
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <memory>
#include <mutex>
#include "malha.h"

namespace pup {
// Ordem no painel. O ID gravado no projeto é idDe(): controle novo ganha ID novo, nunca reusa.
enum { P_ENTRADA = 0, P_DENSIDADE, P_FORMA, P_MODO, P_PINOS, P_TOTAL = P_PINOS + kMaxPinos * 3 };
constexpr int pPos(int i) { return P_PINOS + i * 3; }       // o ponto que se arrasta e anima
constexpr int pBase(int i) { return P_PINOS + i * 3 + 1; }  // onde o pino foi posto (escondido)
constexpr int pUsa(int i) { return P_PINOS + i * 3 + 2; }   // o pino existe (escondido)
constexpr int idDe(int i) { return i < P_PINOS ? i : 100 + (i - P_PINOS); }
enum { FORMA_IMAGEM = 1, FORMA_QUADRO = 2 };
enum { MODO_AUTO = 1, MODO_GPU = 2, MODO_CPU = 3 };

struct Pronta {
  std::shared_ptr<const Malha> malha;
  std::vector<float> x, y;
  Folga folga;
  // O desenho para esta saída; fica guardado, porque um quadro parado se repete.
  std::shared_ptr<const Desenho> desenho(int w, int h, int ox, int oy) const;
private:
  mutable std::mutex m_;
  mutable std::shared_ptr<const Desenho> ultimo_;
  mutable int chave_[4] = {};
};
// nullptr = nada a deformar: a imagem sai como entrou.
std::shared_ptr<const Pronta> preparar(const Silhueta& s, const Pinos& p, int densidade);
void esquecer();

// Registro para a bancada: só existe se houver o arquivo %LOCALAPPDATA%\ThresholdMods\puppet-registrar.
bool registrando();
void anotar(const char* f, ...);
} // namespace pup
