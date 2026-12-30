// Imprime os números de flags.h para o PiPL. Roda só na montagem.
#include "AEConfig.h"
#include "AE_Effect.h"
#include "../src/flags.h"
#include <cstdio>
int main() {
  std::printf("#define P_FLAGS 0x%08lX\n#define P_FLAGS2 0x%08lX\n#define P_VERSAO %lu\n", static_cast<unsigned long>(PUP_FLAGS), static_cast<unsigned long>(PUP_FLAGS2), static_cast<unsigned long>(PUP_VERSAO));
}
