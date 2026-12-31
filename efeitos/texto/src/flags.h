// Nome, versão e o que o efeito sabe fazer, num lugar só (o PiPL recebe por ferramentas/pipl_flags.cpp).
#pragma once
#define TXT_VERSAO PF_VERSION(0, 1, 0, PF_Stage_DEVELOP, 1)
// O resultado muda com o tempo mesmo sem keyframe: é a onda e o tremor.
#define TXT_FLAGS (PF_OutFlag_NON_PARAM_VARY)
#define TXT_FLAGS2 (PF_OutFlag2_SUPPORTS_THREADED_RENDERING)
// Nunca mude o MATCH: é por ele que os projetos salvos acham o efeito.
#define TXT_MATCH "THRESHOLD TextMotion"
#define TXT_NOME "Text Motion"
#define TXT_GRUPO "Threshold"
