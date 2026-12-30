// Nome, versão e o que o efeito sabe fazer, num lugar só (o PiPL recebe por ferramentas/pipl_flags.cpp).
#pragma once
#define PUP_VERSAO PF_VERSION(0, 1, 0, PF_Stage_DEVELOP, 1)
#define PUP_FLAGS (PF_OutFlag_CUSTOM_UI | PF_OutFlag_SEND_UPDATE_PARAMS_UI | PF_OutFlag_I_EXPAND_BUFFER)
#define PUP_FLAGS2 (PF_OutFlag2_SUPPORTS_THREADED_RENDERING)
// Nunca mude o MATCH: é por ele que os projetos salvos acham o efeito.
#define PUP_MATCH "THRESHOLD PuppetPrime"
#define PUP_NOME "Puppet Prime"
#define PUP_GRUPO "Threshold"
