// Os argumentos dos kernels, lidos igual pelo C++, pelo OpenCL C e pelo HLSL: só escalares soltos.
// No DirectX 12 vão como constantes de raiz.
#ifndef PUP_ARGS_H
#define PUP_ARGS_H
#define PUP_BLOCO 16
#define PUP_PALAVRAS 16
#define PUP_CASAS 190     // casas da silhueta no lado maior da imagem
// Alfa abaixo disto não conta como imagem. No meio de dois níveis de 8 bits (1,5 de 255): o mesmo pixel dá a mesma resposta na placa, na
// CPU em float e na CPU em 8 bits. Com 0,004 o nível 1 contava só em 8 bits, e a prévia dobrava diferente da exportação.
#define PUP_CORTE 0.00588235f
typedef struct PupArgs {
  int srcPitch, dstPitch;  // em pixels
  int is16f;               // quadros em meia precisão
  int inW, inH;
  int outW, outH;
  int blocosX;
  int triEm;               // palavra em que os triângulos começam
  int copia;               // 1 = cópia exata, com o canto da saída em (ox, oy)
  int ox, oy;
  int maior;               // o lado maior da imagem, para a silhueta
  int cols;
} PupArgs;
#define PUP_NARGS 14
#endif
