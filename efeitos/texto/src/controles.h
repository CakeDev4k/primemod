// Os controles, na ordem do painel. O ID gravado no projeto é o segundo número: controle novo ganha ID novo, nunca reusa.
//   S(nome no código, ID, "nome", mínimo, máximo, mín. do deslizante, máx. do deslizante, padrão)   deslizante
//   M(…, ID, "nome", opções, padrão, "lista")   menu      C(…, ID, "nome", padrão)   chave      G/F   grupo
// O presets.json e o texto-animado.jsx usam estes nomes: o teste do mod confere os dois.
#define TXT_CONTROLES \
  S(entra, 1, "In", -1000, 1000, 0, 100, 100) \
  S(sai, 2, "Out", -1000, 1000, 0, 100, 0) \
  M(por, 3, "Animate By", 4, 1, "Letters|Words|Lines|Everything") \
  M(ordem, 4, "Order", 5, 1, "First to Last|Last to First|Center to Edges|Edges to Center|Random") \
  S(atraso, 5, "Stagger", 0, 100, 0, 100, 70) \
  M(curva, 6, "Easing", 6, 1, "Smooth|Linear|Overshoot|Bounce|Elastic|Snap") \
  M(saida, 7, "Exit", 2, 1, "Same Way|Opposite Way") \
  G(g1, 20, "From") \
  S(x, 21, "Position X", -5000, 5000, -500, 500, 0) \
  S(y, 22, "Position Y", -5000, 5000, -500, 500, 60) \
  S(escala, 23, "Scale", 0, 2000, 0, 500, 100) \
  S(escalaX, 24, "Scale Width", 0, 2000, 0, 500, 100) \
  S(giro, 25, "Rotation", -3600, 3600, -180, 180, 0) \
  S(giroX, 26, "Rotation X", -3600, 3600, -180, 180, 0) \
  S(giroY, 27, "Rotation Y", -3600, 3600, -180, 180, 0) \
  S(opacidade, 28, "Opacity", 0, 100, 0, 100, 0) \
  S(desfoque, 29, "Blur", 0, 300, 0, 100, 0) \
  S(espaco, 30, "Spread", -100, 500, -100, 100, 0) \
  S(redemoinho, 31, "Swirl", -3600, 3600, -360, 360, 0) \
  S(sorteio, 32, "Randomize", 0, 100, 0, 100, 0) \
  M(ancora, 33, "Anchor", 5, 1, "Center|Bottom|Top|Left|Right") \
  C(mascara, 34, "Reveal Mask", 0) \
  S(rastro, 35, "Trail", 0, 12, 0, 12, 0) \
  S(tinta, 36, "Tint", 0, 100, 0, 100, 0) \
  K(cor, 37, "Tint Color") \
  F(f1, 38) \
  G(g2, 50, "Loop") \
  S(ondaY, 51, "Wave", 0, 500, 0, 100, 0) \
  S(ondaGiro, 52, "Swing", 0, 360, 0, 45, 0) \
  S(ondaEscala, 53, "Pulse", 0, 100, 0, 50, 0) \
  S(tremor, 54, "Shake", 0, 200, 0, 50, 0) \
  S(ritmo, 55, "Speed", 0, 20, 0, 5, 1) \
  S(onda, 56, "Offset per Item", -200, 200, -100, 100, 20) \
  F(f2, 57) \
  S(semente, 60, "Random Seed", 1, 10000, 1, 100, 1) \
  G(g3, 70, "Bounce") \
  S(quique, 71, "Bounce Amount", 0, 300, 0, 100, 0) \
  M(quiqueTipo, 72, "Bounce Type", 2, 1, "Overshoot|Bounce Back") \
  S(quiqueRitmo, 73, "Bounce Speed", 0.1, 20, 0.5, 8, 2.5) \
  S(quiqueCai, 74, "Bounce Decay", 0.5, 60, 1, 15, 5) \
  S(quiquePulo, 75, "Bounce Height", 0, 500, 0, 100, 0) \
  S(quiqueAmassa, 76, "Squash", 0, 90, 0, 60, 0) \
  C(quiquePos, 77, "Bounce Position", 1) \
  C(quiqueEsc, 78, "Bounce Scale", 1) \
  C(quiqueGiro, 79, "Bounce Rotation", 1) \
  F(f3, 80)
