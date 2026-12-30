// O cartão que o Premiere lê sem carregar o efeito. Nomes iguais aos de flags.h.
#include "AEConfig.h"
#include "AE_EffectVers.h"
#include "PuppetFlags.h"
resource 'PiPL' (16000) {
	{
		Kind { AEEffect },
		Name { "Puppet Prime" },
		Category { "Threshold" },
		CodeWin64X86 {"EffectMain"},
		AE_PiPL_Version { 2, 0 },
		AE_Effect_Spec_Version { PF_PLUG_IN_VERSION, PF_PLUG_IN_SUBVERS },
		AE_Effect_Version { P_VERSAO },
		AE_Effect_Info_Flags { 0 },
		AE_Effect_Global_OutFlags { P_FLAGS },
		AE_Effect_Global_OutFlags_2 { P_FLAGS2 },
		AE_Effect_Match_Name { "THRESHOLD PuppetPrime" },
		AE_Reserved_Info { 0 }
	}
};
