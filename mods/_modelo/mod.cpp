// Modelo: entra, lê uma opção e escreve no log. Copie a pasta, troque o nome dela e comece daqui.

// O motor vigia os primeiros 20 s: se o Premiere fechar nesse tempo, o mod espera um "Religar".
extern "C" __declspec(dllexport) void Th_SemTrava() {}

static bool g_exemplo;

static void LerOpcoes() {
    g_exemplo = Wh_GetIntSetting(L"exemplo");
    Wh_Log(L"modelo: exemplo %s", g_exemplo ? L"ligado" : L"desligado");
}

// Peça os ganchos aqui, com Wh_SetFunctionHook. FALSE: o mod não serve neste Premiere e não entra.
BOOL Wh_ModInit() {
    LerOpcoes();
    return TRUE;
}

// A pessoa mexeu numa opção. O mod continua ligado.
void Wh_ModSettingsChanged() { LerOpcoes(); }

// Desligado: os ganchos já saíram. Desfaça aqui o resto (janelas, temporizadores, threads).
void Wh_ModUninit() { Wh_Log(L"modelo: saiu"); }
