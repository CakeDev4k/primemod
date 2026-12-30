// Render Mode (Auto | GPU | CPU) dos filtros de GPU do Premiere, num lugar só.
// Veio do Bounce Prime (07/11/2026), que provou o caminho no Premiere real.
//
// O problema: o quadro que um filtro de GPU cria nasce preso no canto de cima
// à esquerda da sequência (PPix2Suite::GetOrigin = 0,0), e o SDK não tem como
// mudar isso. O que o efeito espalhar para a direita e para baixo cabe num
// quadro maior; para cima e para a esquerda cai em coordenada negativa e corta
// (com o Motion encolhendo o clipe depois, o corte aparece no meio da tela).
// O caminho de CPU não tem o limite: o FRAME_SETUP pede o quadro com o canto
// onde precisar, e o Premiere respeita.
//
// Auto decide por INSTÂNCIA, não por quadro. O SDK diz que não há volta para o
// software no meio de um render, e o log real do Bounce confirmou: o quadro
// recusado no Render some. Recusar no CreateInstance manda o clipe inteiro
// para a CPU, e o Premiere cria uma instância nova a cada mudança de
// parâmetro, então a decisão segue os keyframes.
#pragma once

#include "PrSDKVideoSegmentSuite.h"
#include "PrSDKVideoSegmentProperties.h"
#include "PrSDKMemoryManagerSuite.h"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <vector>

namespace thr {
namespace prauto {

const double kTicks = 254016000000.0; // a unidade de PrTime

// Inside = nada passa da borda de cima nem da esquerda da sequência em nenhum
// quadro: GPU. Outside = passa em algum: CPU. Unknown = faltou algo para
// medir: CPU também, que é a resposta que nunca corta (só é mais lenta).
enum class Reach { Inside, Outside, Unknown };
inline const char* reachName(Reach r) {
  return r == Reach::Inside ? "dentro da borda" : r == Reach::Outside ? "passa da borda" : "sem medida";
}

struct Host {
  PrSDKVideoSegmentSuite* seg;
  PrSDKMemoryManagerSuite* mem;
  csSDK_int32 node;
  PrTimelineID timeline;
};

// O quadro que chega ao efeito e a sequência, em pixels cheios.
struct Sizes { double w = 0, h = 0, sw = 0, sh = 0; };

// Uma propriedade numérica de um nó, que o host devolve como texto.
inline bool nodeNumber(const Host& host, csSDK_int32 node, const char* key, double& out) {
  PrMemoryPtr buf = nullptr;
  if (host.seg->GetNodeProperty(node, key, &buf) != suiteError_NoError || !buf) return false;
  char* end = nullptr;
  out = std::strtod(buf, &end);
  bool ok = end != buf;
  if (!ok && (!std::strcmp(buf, "true") || !std::strcmp(buf, "false"))) { out = buf[0] == 't' ? 1 : 0; ok = true; }
  if (host.mem) host.mem->PrDisposePtr(buf);
  return ok;
}

// O efeito é um operador do clipe; a mídia está na cadeia de entradas dele.
// A conta vale em qualquer resolução de prévia: tudo escala junto.
inline bool frameSizes(const Host& host, Sizes& s) {
  PrSDKVideoSegmentSuite* seg = host.seg;
  if (!seg->AcquireOperatorOwnerNodeID || !seg->GetNodeProperty) return false;
  csSDK_int32 node = 0;
  if (seg->AcquireOperatorOwnerNodeID(host.node, &node) != suiteError_NoError) return false;
  std::vector<csSDK_int32> held{node};
  bool found = false;
  double par = 1, spar = 1, fit = 0;
  for (int depth = 0; depth < 6; ++depth) {
    if (nodeNumber(host, node, kVideoSegmentProperty_Media_StreamFrameWidth, s.w) &&
        nodeNumber(host, node, kVideoSegmentProperty_Media_StreamFrameHeight, s.h)) {
      found = true;
      double n = 0, d = 0;
      if (nodeNumber(host, node, kVideoSegmentProperty_Media_StreamPixelAspectRatioNum, n) &&
          nodeNumber(host, node, kVideoSegmentProperty_Media_StreamPixelAspectRatioDen, d) && n > 0 && d > 0) par = n / d;
      if (nodeNumber(host, node, kVideoSegmentProperty_Media_SequencePixelAspectRatioNum, n) &&
          nodeNumber(host, node, kVideoSegmentProperty_Media_SequencePixelAspectRatioDen, d) && n > 0 && d > 0) spar = n / d;
      if (!nodeNumber(host, node, kVideoSegmentProperty_Media_SequenceWidth, s.sw) ||
          !nodeNumber(host, node, kVideoSegmentProperty_Media_SequenceHeight, s.sh)) s.sw = s.sh = 0;
      nodeNumber(host, node, kVideoSegmentProperty_Media_ClipScaleToFrameSize, fit);
      break;
    }
    PrTime offset = 0;
    csSDK_int32 input = 0;
    if (!seg->AcquireInputNodeID || seg->AcquireInputNodeID(node, 0, &offset, &input) != suiteError_NoError) break;
    held.push_back(input);
    node = input;
  }
  if (seg->ReleaseVideoNodeID)
    for (csSDK_int32 n : held) seg->ReleaseVideoNodeID(n);
  if (!found || s.w <= 0 || s.h <= 0) return false;
  if (s.sw <= 0 || s.sh <= 0) {
    prRect b = {};
    csSDK_int32 n = 0, d = 0;
    PrTime rate = 0;
    prFieldType f = prFieldsNone;
    if (!seg->GetVideoSegmentsProperties || seg->GetVideoSegmentsProperties(host.timeline, &b, &n, &d, &rate, &f) != suiteError_NoError)
      return false;
    s.sw = b.right - b.left;
    s.sh = b.bottom - b.top;
    if (s.sw <= 0 || s.sh <= 0) return false;
  }
  s.w *= par / spar; // o quadro chega no pixel da sequência
  // "Scale to Frame Size" encolhe a mídia antes dos efeitos, para caber na
  // sequência. ("Set to Frame Size" mexe só no Motion, depois do efeito.)
  if (fit != 0) {
    const double k = std::min(s.sw / s.w, s.sh / s.h);
    s.w *= k;
    s.h *= k;
  }
  return true;
}

// A duração de um quadro da sequência, em ticks.
inline PrTime frameTicks(const Host& host) {
  PrTime rate = 0;
  prRect b = {};
  csSDK_int32 n = 0, d = 0;
  prFieldType f = prFieldsNone;
  if (host.seg->GetVideoSegmentsProperties &&
      host.seg->GetVideoSegmentsProperties(host.timeline, &b, &n, &d, &rate, &f) == suiteError_NoError &&
      rate >= PrTime(kTicks / 1000) && rate <= PrTime(kTicks))
    return rate;
  return PrTime(kTicks / 30); // sem a sequência: 30 fps, a conta só fica um pouco mais grossa
}

// Onde há keyframe. Fora do primeiro e do último os valores ficam parados.
struct Span { bool any = false; PrTime first = 0, last = 0; };

// Os keyframes de um controle (índice como o host conta). true = tem algum.
inline bool keyframes(const Host& host, int hostIndex, Span& span) {
  if (!host.seg->GetNextKeyframeTime) return false;
  PrTime t = -PrTime(kTicks) * 1000000; // bem antes de qualquer clipe
  bool keyed = false;
  for (int n = 0; n < 100000; ++n) {
    PrTime next = 0;
    csSDK_int32 mode = 0;
    if (host.seg->GetNextKeyframeTime(host.node, hostIndex, t, &next, &mode) != suiteError_NoError || next <= t) break;
    keyed = true;
    span.first = span.any ? std::min(span.first, next) : next;
    span.last = span.any ? std::max(span.last, next) : next;
    span.any = true;
    t = next;
  }
  return keyed;
}

// Cada quadro do trecho com keyframe, mais `lead` quadros antes e `tail`
// segundos depois (o que o efeito ainda muda depois do último keyframe). Sem
// keyframe nenhum, um instante só vale para o clipe inteiro.
// outside(t) = true quando, em t, o efeito passa da borda de cima ou da esquerda.
template <class Outside>
Reach sweep(const Span& span, PrTime tick, int lead, double tail, Outside outside) {
  if (!span.any) return outside(PrTime(0)) ? Reach::Outside : Reach::Inside;
  const PrTime start = span.first - PrTime(lead) * tick;
  const long long frames = (span.last - span.first) / tick + 2LL * lead + (long long)std::ceil(std::max(tail, 0.0) * kTicks / double(tick)) + 1;
  // Mais que isso (uns 10 min a 60 fps de keyframes) a conta deixa de ser
  // barata para cada mudança de parâmetro: vai pela CPU, que nunca corta.
  if (frames > 36000) return Reach::Unknown;
  for (long long i = 0; i < frames; ++i)
    if (outside(start + PrTime(i) * tick)) return Reach::Outside;
  return Reach::Inside;
}

// O clipe fica no centro da sequência (é onde o Premiere o põe). `left`/`top`
// = quanto o efeito espalha além da borda esquerda/de cima do clipe, em pixels
// cheios. Passar da borda da sequência = mais de meio pixel.
inline bool crossesTopLeft(const Sizes& s, double left, double top) {
  return (s.sw - s.w) / 2 - left < -0.5 || (s.sh - s.h) / 2 - top < -0.5;
}

// O quadro de saída do filtro de GPU quando o efeito espalha além do clipe.
// Do tamanho da sequência, com o clipe no centro, crescendo à direita e para
// baixo até uma sequência a mais por eixo (na 0.1.2 do Bounce um quadro do
// tamanho da imagem transformada inteira acabou em falta de memória).
// sequence = false: o efeito fica no quadro do clipe que o Premiere entrega,
// o jeito antigo (nada a espalhar, ou o clipe já passa da sequência, onde
// centralizar cortaria o próprio clipe).
struct Grown { bool sequence = false; int width = 0, height = 0, clipX = 0, clipY = 0; };
inline Grown grownFrame(int w, int h, int rw, int rh, int l, int t, int r, int b) {
  Grown g;
  g.clipX = (rw - w) / 2;
  g.clipY = (rh - h) / 2;
  if ((l <= 0 && t <= 0 && r <= 0 && b <= 0) || g.clipX < 0 || g.clipY < 0) return g;
  auto grow = [](double edge, int side) { return edge <= side ? 0 : int(std::min(std::ceil(edge - side) + 2, double(side))); };
  g.sequence = true;
  g.width = rw + grow(double(g.clipX) + w + std::max(r, 0), rw);
  g.height = rh + grow(double(g.clipY) + h + std::max(b, 0), rh);
  return g;
}

} // namespace prauto
} // namespace thr
