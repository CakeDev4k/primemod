// Os ícones que não são do menu do clipe: os painéis do Window, as extensões instaladas e as opções de Alinhar e distribuir.
#pragma once
#include "itens.h"
#include <gdiplus.h>
#include <map>
#include <mutex>
namespace figuras {
using itens::Grupo;
struct Icone { wchar_t letra = 0; int grupo = itens::kOutros; };
constexpr wchar_t kPainel = 0xE737, kPeca = 0xEA86;

// ------------------------------------------------------------------ o menu Window
// O caminho do nome no dicionário, depois de $$$/Premiere/. Os que não passam por ele vão pelo nome em inglês.
struct Painel { const char* chave; Icone i; };
inline constexpr Painel kPaineis[] = {
    {"Menu/MainMenu/Window/Mode", {0xE771, itens::kClipe}}, {"Menu/MainMenu/Window/Workspaces", {0xE8A9, itens::kClipe}}, {"Menu/MainMenu/Window/BrowseAddOns", {0xE719, itens::kMods}},
    {"Menu/MainMenu/Window/Extensions", {kPeca, itens::kMods}}, {"Menu/MainMenu/Window/UXPPlugins", {0xE950, itens::kMods}}, {"Menu/MainMenu/Window/MaximizeFrame", {0xE740, itens::kClipe}},
    {"Menu/MainMenu/Window/RestoreFrameSize", {0xE73F, itens::kClipe}}, {"Menu/MainMenu/Window/AudioClipEffectEditor", {0xE9E9, itens::kAudio}}, {"Menu/MainMenu/Window/AudioTrackEffectEditor", {0xE9E9, itens::kAudio}},
    {"Menu/MainMenu/Window/PPro.StockUnifiedContentPanel", {0xEB9F, itens::kMidia}}, {"Handlers/AudioClipMixer/AudioClipMixerWindowTitle", {0xE9E9, itens::kAudio}},
    {"Handlers/AudioMixer/AudioMeters", {0xE9D2, itens::kAudio}}, {"Handlers/AudioMixer/AudioTrackMixerWindowTitle", {0xE9E9, itens::kAudio}}, {"Handlers/AudioMixer/AudioMixerTrackWindowTitle", {0xE9E9, itens::kAudio}},
    {"Handlers/ColorTools", {0xE790, itens::kImagem}}, {"Handlers/Color/ColorManagement", {0xE790, itens::kImagem}}, {"Handlers/Color/ColorManagementPanel", {0xE790, itens::kImagem}},
    {"Handlers/Color/LumetriColor", {0xE790, itens::kImagem}}, {"Handlers/EffectControls/EffectControls", {0xE713, itens::kImagem}}, {"Handlers/Effects/Effects", {0xE945, itens::kImagem}},
    {"Handlers/EssentialSound/EssentialSound", {0xE767, itens::kAudio}}, {"Handlers/Events/Events", {0xE7BA, itens::kOutros}}, {"Libraries/UIF/EssentialGraphics", {0xE8D2, itens::kEditar}},
    {"Handlers/History/History", {0xE81C, itens::kTempo}}, {"Handlers/Info/Info", {0xE946, itens::kOutros}}, {"Handlers/CSXS/Learn", {0xE7BE, itens::kOutros}}, {"Handlers/CSXS/Libraries", {0xE8F1, itens::kMidia}},
    {"Handlers/MarkerList/MarkersWindowTitle", {0xE7C1, itens::kTempo}}, {"Handlers/MediaBrowser/MediaBrowser", {0xE8B7, itens::kMidia}}, {"Handlers/MetadataEditor/TabName/Metadata", {0xE8EC, itens::kMidia}},
    {"Handlers/Production/ProductionWindowTitle", {0xE821, itens::kMidia}}, {"Handlers/Monitor/ProgramMonitorWindowTitle", {0xE7F4, itens::kImagem}}, {"Handlers/Monitor/SourceMonitor", {0xE7F4, itens::kImagem}},
    {"Libraries/UIF/Progress", {0xE9F5, itens::kTempo}}, {"Libraries/UIF/Projects", {0xE8F4, itens::kMidia}}, {"Handlers/Properties/Properties", {0xE8FD, itens::kClipe}},
    {"Handlers/Search/SearchTitle", {0xE721, itens::kClipe}}, {"Handlers/Timecode/Timecode", {0xE916, itens::kTempo}}, {"Handlers/Tools/Tools", {0xE90F, itens::kEditar}},
    {"Handlers/Scopes/VideoScopes", {0xE9D9, itens::kImagem}}, {"Libraries/UIF/Capture", {0xE722, itens::kMidia}}, {"HSL/TextControlView/Text", {0xE8D2, itens::kEditar}},
    {"Menu/MainMenu/Window/Workspace/EditWorkspaceDots", {0xE70F, itens::kClipe}}, {"Menu/MainMenu/Window/Workspace/ImportWorkspacefromProjects", {0xE8B5, itens::kClipe}},
    {"Menu/MainMenu/Window/Workspace/ResetWorkspaceToSaved", {0xE777, itens::kClipe}}, {"Menu/MainMenu/Window/Workspace/SaveAsNewWorkspace", {0xE710, itens::kClipe}},
    {"Menu/MainMenu/Window/Workspace/SaveChangesToWorkspace", {0xE74E, itens::kClipe}},
};
struct PeloNome { const wchar_t* nome; Icone i; };
inline constexpr PeloNome kEmIngles[] = {
    {L"Graphics Templates", {0xE8D2, itens::kEditar}}, {L"Sequence Index", {0xE8FD, itens::kTempo}}, {L"Timelines", {0xE81E, itens::kTempo}}, {L"Frame.io", {0xE753, itens::kMidia}},
    {L"AI Assistant (beta)", {0xE99A, itens::kAudio}}, {L"Text", {0xE8D2, itens::kEditar}}, {L"Reference Monitor", {0xE7F4, itens::kImagem}},
};
inline std::unordered_map<std::wstring, Icone> g_janela;
inline std::unordered_map<std::wstring, bool> g_extensoes;  // o nome do item Extensions, e do UXP Plugins, em cada idioma

inline void lerJanela(const std::string& b) {
    static const auto porChave = [] { std::unordered_map<std::string_view, const Painel*> m; for (const auto& p : kPaineis) m[p.chave] = &p; return m; }();
    constexpr std::string_view kIni = "\"$$$/Premiere/";
    for (size_t i = b.find(kIni); i != std::string::npos; i = b.find(kIni, i + 1)) {
        const size_t j = i + kIni.size(), igual = b.find('=', j), fim = igual == std::string::npos ? igual : b.find('"', igual);
        if (fim == std::string::npos) break;
        if (igual - j > 90 || fim - igual < 2 || fim - igual > 300) continue;
        const auto p = porChave.find(std::string_view(&b[j], igual - j));
        if (p == porChave.end()) continue;
        std::string_view v(&b[igual + 1], fim - igual - 1);
        v = v.substr(0, v.find("#{"));
        const auto nome = itens::limpo(itens::largo(v.data(), v.size()));
        if (nome.empty()) continue;
        g_janela.try_emplace(nome, p->second->i);
        if (p->first.ends_with("/Extensions") || p->first.ends_with("/UXPPlugins")) g_extensoes[nome] = true;
    }
}
inline void emIngles() { for (const auto& n : kEmIngles) g_janela.try_emplace(n.nome, n.i); }
// O menu Window é o único que lista os painéis: nomes como Text e Markers sozinhos não dizem nada.
inline bool doWindow(const std::vector<itens::Item>& v) { return std::count_if(v.begin(), v.end(), [](const auto& x) { return g_janela.count(itens::limpo(x.texto)); }) >= 8; }

// ------------------------------------------------------------------ texto e forma: o menu do monitor e o Graphics
// O fim do caminho no dicionário, igual nos dois menus. desenho: um dos de Alinhar. abre: o submenu dele é de alinhar.
struct Grafico { const char* chave; Icone i; char desenho = 0; bool abre = false; };
inline constexpr Grafico kGraficos[] = {
    {"EditProperties", {0xE70F, itens::kEditar}}, {"Nudge", {0xE7C2, itens::kImagem}}, {"FontSize", {0xE8E9, itens::kEditar}}, {"Kerning", {0xE8D2, itens::kEditar}}, {"Paste", {0xE77F, itens::kEditar}},
    {"AlignToVideoFrame", {0, itens::kImagem}, 'e', true}, {"AlignToVideoFrameAsGroup", {0, itens::kImagem}, 'e', true}, {"AlignToSelection", {0, itens::kImagem}, 'x', true}, {"Distribute", {0, itens::kImagem}, 'h', true},
    {"Align/Left", {0, itens::kImagem}, 'e'}, {"Align/CenterHorizontally", {0, itens::kImagem}, 'x'}, {"Align/Right", {0, itens::kImagem}, 'd'}, {"Align/Top", {0, itens::kImagem}, 'c'}, {"Align/CenterVertically", {0, itens::kImagem}, 'y'},
    {"Align/Bottom", {0, itens::kImagem}, 'b'}, {"Align/HorizontalCenterDistribution", {0, itens::kImagem}, 'h'}, {"Align/VerticalCenterDistribution", {0, itens::kImagem}, 'v'},
    {"Align/HorizontalSpaceDistribution", {0, itens::kImagem}, 'h'}, {"Align/VerticalSpaceDistribution", {0, itens::kImagem}, 'v'},
    {"Nudge/NudgeUp1", {0xE74A, itens::kImagem}}, {"Nudge/NudgeUp5", {0xE74A, itens::kImagem}}, {"Nudge/NudgeDown1", {0xE74B, itens::kImagem}}, {"Nudge/NudgeDown5", {0xE74B, itens::kImagem}},
    {"Nudge/NudgeLeft1", {0xE72B, itens::kImagem}}, {"Nudge/NudgeLeft5", {0xE72B, itens::kImagem}}, {"Nudge/NudgeRight1", {0xE72A, itens::kImagem}}, {"Nudge/NudgeRight5", {0xE72A, itens::kImagem}},
    {"FontSize/IncreaseFontSize1", {0xE8E8, itens::kEditar}}, {"FontSize/IncreaseFontSize5", {0xE8E8, itens::kEditar}}, {"FontSize/DecreaseFontSize1", {0xE8E7, itens::kEditar}}, {"FontSize/DecreaseFontSize5", {0xE8E7, itens::kEditar}},
    {"Kerning/IncreaseKerning1", {0xE710, itens::kEditar}}, {"Kerning/IncreaseKerning50", {0xE710, itens::kEditar}}, {"Kerning/DecreaseKerning1", {0xE738, itens::kEditar}}, {"Kerning/DecreaseKerning50", {0xE738, itens::kEditar}},
    {"Arrange", {0xE81E, itens::kImagem}}, {"Arrange/MoveToFront", {0xE898, itens::kImagem}}, {"Arrange/MoveUp", {0xE74A, itens::kImagem}}, {"Arrange/MoveDown", {0xE74B, itens::kImagem}}, {"Arrange/MoveToBack", {0xE896, itens::kImagem}},
    {"NewLayer", {0xE710, itens::kClipe}}, {"Text", {0xE8D2, itens::kEditar}}, {"VerticalText", {0xE8D2, itens::kEditar}}, {"Rectangle", {0xE739, itens::kImagem}}, {"Ellipse", {0xEA3A, itens::kImagem}}, {"FromFile", {0xE8E5, itens::kMidia}},
    {"Select", {0xE8B3, itens::kClipe}}, {"SelectNextGraphic", {0xE893, itens::kClipe}}, {"SelectNextGraphicLayer", {0xE893, itens::kClipe}}, {"SelectPreviousGraphic", {0xE892, itens::kClipe}}, {"SelectPreviousGraphicLayer", {0xE892, itens::kClipe}},
    {"InstallMogrt", {0xE896, itens::kMidia}}, {"ExportMogrt", {0xE78C, itens::kMidia}}, {"AddFontsFromAdobe", {0xE8D2, itens::kMidia}}, {"ReplaceFonts", {0xE8AB, itens::kMidia}},
    {"ResetAllParameters", {0xE777, itens::kTempo}}, {"ResetDuration", {0xE916, itens::kTempo}}, {"UpgradeToSourceGraphic", {0xE74A, itens::kMidia}}, {"UpgradeCaptionToGraphic", {0xE7F0, itens::kMidia}},
};
inline std::unordered_map<std::wstring, const Grafico*> g_graficos, g_deAlinhar;  // Left, Top... só valem dentro de um submenu de alinhar
inline void lerGraficos(const std::string& b) {
    static const auto porChave = [] { std::unordered_map<std::string_view, const Grafico*> m; for (const auto& g : kGraficos) m[g.chave] = &g; return m; }();
    for (std::string_view ini : {"$$$/Premiere/Menu/6150/", "$$$/Premiere/Menu/6151/", "$$$/Premiere/Menu/MainMenu/Graphics/"}) for (size_t i = b.find(ini); i != std::string::npos; i = b.find(ini, i + 1)) {
        const size_t j = i + ini.size(), igual = b.find('=', j), fim = igual == std::string::npos ? igual : b.find('"', igual);
        if (fim == std::string::npos) break;
        if (igual - j > 90 || fim - igual < 2 || fim - igual > 300) continue;
        std::string_view c(&b[j], igual - j), v(&b[igual + 1], fim - igual - 1);
        if (constexpr std::string_view k = "WithAccelerator"; c.ends_with(k)) c.remove_suffix(k.size());
        const auto p = porChave.find(c);
        if (p == porChave.end()) continue;
        v = v.substr(0, v.find("#{"));
        if (const auto nome = itens::limpo(itens::largo(v.data(), v.size())); !nome.empty()) (c.starts_with("Align/") ? g_deAlinhar : g_graficos).try_emplace(nome, p->second);
    }
}
inline const Grafico* grafico(const std::wstring& texto, bool alinhando) {
    const auto t = itens::limpo(texto);
    if (alinhando) if (const auto i = g_deAlinhar.find(t); i != g_deAlinhar.end()) return i->second;
    const auto i = g_graficos.find(t);
    return i == g_graficos.end() ? nullptr : i->second;
}

// ------------------------------------------------------------------ a barra de cima
// File, Edit, Clip... O caminho depois de MainMenu/, sem as reticências. Só vale nos menus da barra: lá "Full" e "Clear" têm um sentido só.
inline constexpr Painel kBarra[] = {
    {"File/New", {0xE710, itens::kClipe}}, {"File/OpenProject", {0xE8E5, itens::kMidia}}, {"File/OpenProduction", {0xE838, itens::kMidia}},
    {"File/AdobeAnywhereHostedCollaborationOnly", {0xE716, itens::kMidia}}, {"File/OpenRecentProject", {0xE81C, itens::kTempo}}, {"File/Close", {0xE711, itens::kOutros}},
    {"File/ClosePanel", {0xE711, itens::kOutros}}, {"File/CloseProject", {0xE711, itens::kOutros}}, {"File/CloseProduction", {0xE711, itens::kOutros}},
    {"File/CloseAllProjects", {0xE711, itens::kOutros}}, {"File/CloseAllOtherProjects", {0xE711, itens::kOutros}}, {"File/RefreshAllProjects", {0xE72C, itens::kOutros}},
    {"File/Save", {0xE74E, itens::kClipe}}, {"File/SaveAs", {0xE792, itens::kClipe}}, {"File/SaveaCopy", {0xE8C8, itens::kClipe}}, {"File/SaveAsTemplate", {0xE8A5, itens::kClipe}},
    {"File/SaveAllProjects", {0xEA35, itens::kClipe}}, {"File/Revert", {0xE7A7, itens::kTempo}}, {"File/AdobeDynamicLink", {0xE71B, itens::kAudio}},
    {"File/AdobeDynamicLink/ImportAfterEffectsComposition", {0xE8B5, itens::kAudio}}, {"File/AdobeDynamicLink/NewAfterEffectsComposition", {0xE710, itens::kAudio}},
    {"File/AdobeDynamicLink/ReplacewithAfterEffectsComposition", {0xE8AB, itens::kAudio}}, {"File/ImportfromBrowser", {0xE8B5, itens::kMidia}}, {"File/Import", {0xE8B5, itens::kMidia}},
    {"File/ImportRecentFile", {0xE81C, itens::kMidia}}, {"File/ImportPremiereMobileProject", {0xE8EA, itens::kMidia}},
    {"File/ImportMobileProjects/PreviouslyImported", {0xE81C, itens::kMidia}}, {"File/CreateInAdobeFirefly", {0xE945, itens::kTempo}},
    {"File/BrainstormInAdobeFireflyBoards", {0xEA80, itens::kTempo}}, {"File/SearchAdobeStock", {0xE721, itens::kMidia}}, {"File/Export", {0xEDE1, itens::kImagem}},
    {"File/Export/Media", {0xE714, itens::kImagem}}, {"File/Export/Mogrt", {0xE8D2, itens::kImagem}}, {"File/Export/Captions", {0xE7F0, itens::kImagem}},
    {"File/Export/EDL", {0xE8A5, itens::kImagem}}, {"File/Export/Markers", {0xE7C1, itens::kImagem}}, {"File/Export/OMF", {0xE8A5, itens::kImagem}},
    {"File/Export/Project", {0xE8E5, itens::kImagem}}, {"File/Export/SendToMediaEncoder", {0xE724, itens::kImagem}}, {"File/GetPropertiesfor", {0xE946, itens::kOutros}},
    {"File/GetPropertiesfor/File", {0xE8A5, itens::kOutros}}, {"File/GetPropertiesfor/Selection", {0xE8B3, itens::kOutros}}, {"File/Exit", {0xE7E8, itens::kEditar}},
    {"File/Quit", {0xE7E8, itens::kEditar}}, {"File/New/AdjustmentLayer", {0xE81E, itens::kImagem}}, {"File/New/Bin", {0xE8F4, itens::kMidia}},
    {"File/New/BinFromSelection", {0xE8F4, itens::kMidia}}, {"File/New/OfflineFile", {0xEB5E, itens::kMidia}}, {"File/New/PhotoshopFile", {0xEB9F, itens::kImagem}},
    {"File/New/Production", {0xE821, itens::kMidia}}, {"File/New/Project", {0xE8E5, itens::kMidia}}, {"File/New/ProjectShortcut", {0xE71B, itens::kMidia}},
    {"File/New/Sequence", {0xE8B2, itens::kClipe}}, {"File/New/SequenceFromClip", {0xE8B2, itens::kClipe}}, {"File/New/SmartBin", {0xE721, itens::kMidia}},
    {"File/New/SmartCollection", {0xE734, itens::kMidia}}, {"Edit/Undo", {0xE7A7, itens::kTempo}}, {"Edit/Redo", {0xE7A6, itens::kTempo}}, {"Edit/PasteInsert", {0xE77F, itens::kEditar}},
    {"Edit/SelectAll", {0xE8B3, itens::kClipe}}, {"Edit/SelectAllMatching", {0xE8B3, itens::kClipe}}, {"Edit/DeselectAll", {0xE8E6, itens::kClipe}}, {"Edit/Find", {0xE721, itens::kClipe}},
    {"Edit/FindNext", {0xE893, itens::kClipe}}, {"Edit/Spelling", {0xF87B, itens::kClipe}}, {"Edit/CheckSpelling", {0xF87B, itens::kClipe}},
    {"Edit/SpellCheckSettings", {0xE713, itens::kOutros}}, {"Edit/EditIn", {0xE70F, itens::kMidia}}, {"Edit/EditInAdobeAudition", {0xE70F, itens::kAudio}},
    {"Edit/ManageClips", {0xE8FD, itens::kMidia}}, {"Edit/KeyboardShortcuts", {0xE765, itens::kOutros}}, {"Edit/Preferences", {0xE713, itens::kOutros}},
    {"Edit/Preferences/Appearance", {0xE771, itens::kImagem}}, {"Edit/Preferences/Audio", {0xE767, itens::kAudio}}, {"Edit/Preferences/AudioHardware", {0xE7F5, itens::kAudio}},
    {"Edit/Preferences/AutoSave", {0xE74E, itens::kTempo}}, {"Edit/Preferences/Collaboration", {0xE716, itens::kClipe}}, {"Edit/Preferences/ControlSurface", {0xE9E9, itens::kAudio}},
    {"Edit/Preferences/General", {0xE713, itens::kOutros}}, {"Edit/Preferences/Graphics", {0xE8D2, itens::kEditar}}, {"Edit/Preferences/Media", {0xE714, itens::kMidia}},
    {"Edit/Preferences/MediaAnalysisAndTranscription", {0xE7F0, itens::kMidia}}, {"Edit/Preferences/MediaCache", {0xEDA2, itens::kMidia}},
    {"Edit/Preferences/Memory", {0xE964, itens::kOutros}}, {"Edit/Preferences/Playback", {0xE768, itens::kTempo}}, {"Edit/Preferences/Trim", {0xE8C6, itens::kEditar}},
    {"Clip/EditSubclip", {0xE70F, itens::kEditar}}, {"Clip/EditOffline", {0xEB5E, itens::kMidia}}, {"Clip/SourceSettings", {0xE713, itens::kMidia}}, {"Clip/Modify", {0xE70F, itens::kClipe}},
    {"Clip/Modify/AudioChannels", {0xE9E9, itens::kAudio}}, {"Clip/Modify/ColorProperties", {0xE790, itens::kImagem}}, {"Clip/Modify/InterpretFootage", {0xE8B2, itens::kMidia}},
    {"Clip/Modify/Timecode", {0xE916, itens::kTempo}}, {"Clip/Modify/VRProperties", {0xE809, itens::kImagem}}, {"Clip/VideoOptions", {0xE714, itens::kImagem}},
    {"Clip/AudioOptions", {0xE767, itens::kAudio}}, {"Clip/AudioOptions/BreakouttoMono", {0xE8C6, itens::kAudio}}, {"Clip/AudioOptions/ExtractAudio", {0xE8D6, itens::kAudio}},
    {"Clip/GenerateAudioWaveform", {0xE9D9, itens::kAudio}}, {"Clip/UpdateMetadata", {0xE8EC, itens::kMidia}}, {"Clip/Insert", {0xE710, itens::kClipe}},
    {"Clip/Overwrite", {0xE8AB, itens::kClipe}}, {"Clip/ReplaceFootage", {0xE8AB, itens::kMidia}}, {"Clip/CreateMulticam", {0xE722, itens::kClipe}},
    {"Clip/ItemActions", {0xE712, itens::kClipe}}, {"Clip/Multi-Camera/Flatten", {0xE81E, itens::kClipe}}, {"Clip/VideoActions/TimeInterpolation/FrameSampling", {0xE8B2, itens::kTempo}},
    {"Clip/VideoActions/TimeInterpolation/FrameBlend", {0xE8B2, itens::kTempo}}, {"Clip/VideoActions/TimeInterpolation/OpticalFlow", {0xE945, itens::kTempo}},
    {"Sequence/SequenceSettings", {0xE713, itens::kOutros}}, {"Sequence/RenderEffectsInToOut", {0xE768, itens::kImagem}}, {"Sequence/RenderEffectsinWorkArea", {0xE768, itens::kImagem}},
    {"Sequence/RenderEffectsinWorkAre", {0xE768, itens::kImagem}}, {"Sequence/RenderInToOut", {0xE768, itens::kImagem}}, {"Sequence/RenderEntireWorkArea", {0xE768, itens::kImagem}},
    {"Sequence/RenderSelection", {0xE768, itens::kImagem}}, {"Sequence/RenderAudio", {0xE767, itens::kAudio}}, {"Sequence/RenderSequence", {0xE768, itens::kImagem}},
    {"Sequence/DeleteRenderFiles", {0xE74D, itens::kEditar}}, {"Sequence/DeleteInOutRenderFiles", {0xE74D, itens::kEditar}}, {"Sequence/DeleteWorkAreaRenderFiles", {0xE74D, itens::kEditar}},
    {"Sequence/MatchFrame", {0xE81D, itens::kTempo}}, {"Sequence/ReverseMatchFrame", {0xE81D, itens::kTempo}}, {"Sequence/AddEdit", {0xE8C6, itens::kEditar}},
    {"Sequence/AddEditToAllTracks", {0xE8C6, itens::kEditar}}, {"Sequence/TrimEdit", {0xE8C6, itens::kEditar}}, {"Sequence/ExtendSelectedEditToPlayhead", {0xE72A, itens::kEditar}},
    {"Sequence/ApplyVideoTransition", {0xE8AB, itens::kImagem}}, {"Sequence/ApplyAudioTransition", {0xE8AB, itens::kAudio}},
    {"Sequence/ApplyDefaultTransitionstoSelection", {0xE8AB, itens::kImagem}}, {"Sequence/ApplyTransition", {0xE8AB, itens::kImagem}}, {"Sequence/Lift", {0xE74A, itens::kEditar}},
    {"Sequence/Extract", {0xE750, itens::kEditar}}, {"Sequence/ZoomIn", {0xE8A3, itens::kClipe}}, {"Sequence/ZoomOut", {0xE71F, itens::kClipe}},
    {"Sequence/CloseGap", {0xE73F, itens::kClipe}}, {"Sequence/GotoGap", {0xE72A, itens::kClipe}}, {"Sequence/FindNextSequenceGap", {0xE893, itens::kClipe}},
    {"Sequence/FindPreviousSequenceGap", {0xE892, itens::kClipe}}, {"Sequence/FindNextTrackGap", {0xE893, itens::kClipe}}, {"Sequence/FindPreviousTrackGap", {0xE892, itens::kClipe}},
    {"Sequence/Snap", {0xE718, itens::kClipe}}, {"Sequence/LinkedSelection", {0xE71B, itens::kClipe}}, {"Sequence/SelectionFollowsPlayhead", {0xE8B3, itens::kClipe}},
    {"Sequence/ShowThroughEdits", {0xE7B3, itens::kClipe}}, {"Sequence/NormalizeMixTrack", {0xE9E9, itens::kAudio}}, {"Sequence/MakeSubsequence", {0xE8F4, itens::kClipe}},
    {"Sequence/AutoReframeSequence", {0xE799, itens::kImagem}}, {"Sequence/SimplifySequence", {0xE75C, itens::kClipe}}, {"Sequence/TranscribeSequence", {0xE7F0, itens::kAudio}},
    {"Sequence/AddTracks", {0xE710, itens::kClipe}}, {"Sequence/DeleteTracks", {0xE74D, itens::kEditar}}, {"Sequence/TimelineOptions", {0xE713, itens::kOutros}},
    {"Sequence/EditActions", {0xE70F, itens::kEditar}}, {"Sequence/SequenceActions", {0xE712, itens::kClipe}}, {"Sequence/Captions", {0xE7F0, itens::kAudio}},
    {"Sequence/Captions/AddCaptionTrack", {0xE710, itens::kAudio}}, {"Sequence/Captions/AddCaptionTrackItem", {0xE7F0, itens::kAudio}},
    {"Sequence/Captions/GoToNextCaption", {0xE893, itens::kAudio}}, {"Sequence/Captions/GoToPreviousCaption", {0xE892, itens::kAudio}},
    {"Sequence/Captions/HideAllCaptionTracks", {0xED1A, itens::kAudio}}, {"Sequence/Captions/ShowActiveCaptionTracks", {0xE7B3, itens::kAudio}},
    {"Sequence/Captions/ShowAllCaptionTracks", {0xE7B3, itens::kAudio}}, {"Marker/MarkIn", {0xE8B3, itens::kTempo}}, {"Marker/MarkOut", {0xE8B3, itens::kTempo}},
    {"Marker/MarkClip", {0xE8B2, itens::kTempo}}, {"Marker/MarkSelection", {0xE8B3, itens::kTempo}}, {"Marker/MarkSplit", {0xE8C6, itens::kTempo}}, {"Marker/Mark", {0xE8B3, itens::kTempo}},
    {"Marker/GoTo", {0xE72A, itens::kClipe}}, {"Marker/GoToIn", {0xE892, itens::kClipe}}, {"Marker/GoToOut", {0xE893, itens::kClipe}}, {"Marker/GotoSplit", {0xE8C6, itens::kClipe}},
    {"Marker/MarkSplit/VideoIn", {0xE714, itens::kImagem}}, {"Marker/MarkSplit/VideoOut", {0xE714, itens::kImagem}}, {"Marker/MarkSplit/AudioIn", {0xE767, itens::kAudio}},
    {"Marker/MarkSplit/AudioOut", {0xE767, itens::kAudio}}, {"Marker/ClearIn", {0xE894, itens::kEditar}}, {"Marker/ClearOut", {0xE894, itens::kEditar}},
    {"Marker/ClearInandOut", {0xE894, itens::kEditar}}, {"Marker/Marker/AddMarker", {0xE7C1, itens::kImagem}}, {"Marker/Marker/AddRangedMarker", {0xE7C1, itens::kImagem}},
    {"Marker/Marker/AddRangedMarkerFromInAndOut", {0xE7C1, itens::kImagem}}, {"Marker/Marker/GotoNextMarker", {0xE893, itens::kClipe}},
    {"Marker/Marker/GotoPreviousMarker", {0xE892, itens::kClipe}}, {"Marker/Marker/ClearSelectedMarker", {0xE74D, itens::kEditar}}, {"Marker/Marker/ClearMarkers", {0xE74D, itens::kEditar}},
    {"Marker/Marker/EditMarker", {0xE70F, itens::kEditar}}, {"Marker/Marker/ClearMarkerFilters", {0xE894, itens::kEditar}}, {"Marker/Marker/ShowAllMarkerColors", {0xE790, itens::kImagem}},
    {"Marker/AddEncoreChapterMarker", {0xE8A4, itens::kImagem}}, {"Marker/AddFlashCueMarker", {0xE945, itens::kImagem}}, {"Marker/AddColorReferenceMarker", {0xE790, itens::kImagem}},
    {"Marker/RippleSequenceMarkers", {0xE8AB, itens::kOutros}}, {"Marker/CopyPasteIncludesSequenceMarkers", {0xE8C8, itens::kOutros}}, {"View/PlaybackResolution", {0xE768, itens::kImagem}},
    {"View/PausedResolution", {0xE769, itens::kImagem}}, {"View/PlaybackQualityIsHigh", {0xE734, itens::kImagem}}, {"View/ResolutionAndQuality", {0xE7F4, itens::kImagem}},
    {"View/DisplayMode", {0xE7B3, itens::kClipe}}, {"View/DisplayMode/CompositeVideo", {0xE714, itens::kImagem}}, {"View/DisplayMode/Alpha", {0xE7B3, itens::kOutros}},
    {"View/DisplayMode/AudioWaveform", {0xE9D9, itens::kAudio}}, {"View/DisplayMode/AudioVideo", {0xE9D9, itens::kAudio}}, {"View/DisplayMode/ComparisonView", {0xE8A9, itens::kImagem}},
    {"View/DisplayMode/Multicam", {0xE722, itens::kClipe}}, {"View/DisplayMode/Red", {0xE790, itens::kEditar}}, {"View/DisplayMode/Green", {0xE790, itens::kImagem}},
    {"View/DisplayMode/Blue", {0xE790, itens::kClipe}}, {"View/Magnification", {0xE8A3, itens::kClipe}}, {"View/Fit", {0xE9A6, itens::kClipe}}, {"View/ShowRulers", {0xED5E, itens::kTempo}},
    {"View/ShowGuides", {0xF0E2, itens::kTempo}}, {"View/LockGuides", {0xE72E, itens::kTempo}}, {"View/AddGuide", {0xE710, itens::kTempo}},
    {"View/ClearCurrentGuides", {0xE74D, itens::kEditar}}, {"View/Snap", {0xE718, itens::kTempo}}, {"View/GuideTemplates", {0xE8A5, itens::kTempo}},
    {"View/SaveGuides", {0xE74E, itens::kTempo}}, {"View/ManageGuides", {0xE713, itens::kTempo}}, {"View/VolumeWaveformScaling", {0xE9D9, itens::kAudio}},
    {"Help/AdobePremiereProHelp", {0xE897, itens::kClipe}}, {"Help/InAppTutorials", {0xE7BE, itens::kClipe}}, {"Help/OnlineTutorials", {0xE774, itens::kClipe}},
    {"Help/UserVoiceProvideFeedback", {0xE939, itens::kClipe}}, {"Help/SystemCompatibilityReport", {0xE9F9, itens::kOutros}}, {"Help/ApplicationOptimizer", {0xE945, itens::kTempo}},
    {"Help/SystemInfo", {0xE977, itens::kOutros}}, {"Help/Keyboard", {0xE765, itens::kOutros}}, {"Help/RevealLogFiles", {0xE838, itens::kMidia}},
    {"Help/AboutAdobePremierePro", {0xE946, itens::kOutros}},
    {"OpenProduction/Hosted", {0xE753, itens::kMidia}}, {"Project/ProjectSettings", {0xE713, itens::kOutros}}, {"PrProduction/PrProductionSettings", {0xE713, itens::kOutros}},
    {"Project/ProjectManager", {0xE8B7, itens::kMidia}}, {"Project/ProjectSettings/General", {0xE713, itens::kOutros}}, {"Project/ProjectSettings/Color", {0xE790, itens::kImagem}},
    {"Project/ProjectSettings/IngestSettings", {0xE896, itens::kMidia}}, {"Project/ProjectSettings/ScratchDisks", {0xEDA2, itens::kMidia}},
    {"PrProduction/PrProductionSettings/General", {0xE713, itens::kOutros}}, {"PrProduction/PrProductionSettings/Color", {0xE790, itens::kImagem}},
    {"PrProduction/PrProductionSettings/IngestSettings", {0xE896, itens::kMidia}}, {"PrProduction/PrProductionSettings/ScratchDisks", {0xEDA2, itens::kMidia}},
    {"Project/ProjectSettings/PeopleRecognition", {0xE716, itens::kClipe}}, {"Project/AutomatetoSequence", {0xE945, itens::kClipe}},
    {"Project/ConsolidateDuplicates", {0xE8C8, itens::kMidia}}, {"Project/GenerateSourceClipsForMedia", {0xE8B2, itens::kMidia}}, {"Project/ReassociateSourceClips", {0xE71B, itens::kMidia}},
    {"Project/RemoveUnused", {0xE74D, itens::kEditar}}, {"Project/ManageClips/ConsolidateDuplicates", {0xE8C8, itens::kMidia}},
    {"Project/ManageClips/GenerateSourceClipsForMedia", {0xE8B2, itens::kMidia}}, {"Project/ManageClips/ReassociateSourceClips", {0xE71B, itens::kMidia}},
    {"Project/ManageClips/RemoveUnused", {0xE74D, itens::kEditar}},
};
inline std::unordered_map<std::wstring, Icone> g_daBarra;
inline void lerBarra(const std::string& b) {
    static const auto porChave = [] { std::unordered_map<std::string_view, const Painel*> m; for (const auto& p : kBarra) m[p.chave] = &p; return m; }();
    // O Open Team Project mora noutro canto do dicionário.
    for (std::string_view kIni : {"$$$/Premiere/Menu/MainMenu/", "$$$/EAPrBridge/MenuItemLabel/"}) for (size_t i = b.find(kIni); i != std::string::npos; i = b.find(kIni, i + 1)) {
        const size_t j = i + kIni.size(), igual = b.find('=', j), fim = igual == std::string::npos ? igual : b.find('"', igual);
        if (fim == std::string::npos) break;
        if (igual - j > 90 || fim - igual < 2 || fim - igual > 300) continue;
        std::string_view c(&b[j], igual - j), v(&b[igual + 1], fim - igual - 1);
        for (std::string_view k : {"WithAccelerator", "NoAccel"}) if (c.ends_with(k)) c.remove_suffix(k.size());
        while (c.ends_with('.')) c.remove_suffix(1);
        const auto p = porChave.find(c);
        if (p == porChave.end()) continue;
        v = v.substr(0, v.find("#{"));
        if (const auto nome = itens::limpo(itens::largo(v.data(), v.size())); !nome.empty()) g_daBarra.try_emplace(nome, p->second->i);
    }
}

// ------------------------------------------------------------------ as extensões
// Sem figura na pasta: um símbolo pelo nome. Vale o primeiro trecho que combinar.
// nossa: o símbolo num quadrado da cor dela. Eram todas vermelhas, e de relance pareciam a mesma; as cores foram escolhidas pela ordem
// do menu, para vizinhas nunca se parecerem. figura: o desenho da pasta dela já se distingue e vem primeiro.
struct Trecho { const wchar_t* tem; wchar_t letra; bool nossa = false; COLORREF cor = RGB(220, 38, 38); bool figura = false; };
inline constexpr Trecho kConhecidas[] = {
// O que ainda não foi lançado fica fora do Git: figuras.local.h só existe no PC de quem desenvolve.
#if __has_include("figuras.local.h")
#include "figuras.local.h"
#endif
    {L"cut prime", 0xE8C6, true, RGB(220, 38, 38)}, {L"autoprime", 0xE945, true, RGB(250, 204, 21)}, {L"primesfx", 0xE995, true, RGB(34, 211, 238)}, {L"primedrop", 0xE896, true, RGB(2, 132, 199)},
    {L"primesearch", 0xE721, true, RGB(220, 38, 38)}, {L"primetune", 0xE8D6, true, RGB(219, 39, 119)}, {L"primenotes", 0xE70B, true, RGB(253, 224, 71)}, {L"primelevel", 0xE9E9, true, RGB(234, 88, 12)},
    {L"primetrack", 0xE81D, true, RGB(163, 230, 53)}, {L"primechat", 0xE8BD, true, RGB(22, 163, 74)}, {L"primelegenda", 0xE7F0, true, RGB(244, 244, 245)},
    {L"drevu", 0xE8B2, true, RGB(124, 58, 237)},
    {L"primemod", kPeca, true, RGB(220, 38, 38), true}, {L"kprime", 0xE765, true, RGB(37, 99, 235), true},
    {L"animation composer", 0xE805}, {L"premiere composer", 0xE805}, {L"wingman", 0xE805}, {L"motion bro", 0xE805}, {L"motion factory", 0xE805}, {L"motion array", 0xE714}, {L"atomx", 0xE805}, {L"aejuice", 0xE805}, {L"pixflow", 0xE805},
    {L"grid maker", 0xF0E2}, {L"frey", 0xE8C6}, {L"jotnotes", 0xE70B}, {L"copy pasta", 0xE8C8}, {L"dresser", 0xE8B9}, {L"macapis", 0xE805}, {L"keystone", 0xE805}, {L"kbar", 0xE765}, {L"flow", 0xE9D2},
    {L"colorista", 0xE790}, {L"magic bullet", 0xE790}, {L"dehancer", 0xE790}, {L"filmconvert", 0xE790}, {L"universe", 0xE774}, {L"red giant", 0xE774}, {L"maxon", 0xE774}, {L"film impact", 0xE8AB}, {L"geolayers", 0xE707},
    {L"boris", 0xE945}, {L"continuum", 0xE945}, {L"sapphire", 0xE945}, {L"mocha", 0xE81D}, {L"neat video", 0xE945}, {L"twixtor", 0xEC4A}, {L"videocopilot", 0xE945},
    {L"autocut", 0xE8C6}, {L"firecut", 0xE8C6}, {L"autopod", 0xE8C6}, {L"timebolt", 0xE8C6}, {L"silence", 0xE74F}, {L"excalibur", 0xE765}, {L"brevidy", 0xE7F0}, {L"submachine", 0xE7F0}, {L"caption", 0xE7F0}, {L"subtitle", 0xE7F0},
    {L"frame.io", 0xE753}, {L"dropbox", 0xE753}, {L"libraries", 0xE8F1}, {L"envato", 0xE8B9}, {L"storyblocks", 0xE8B9}, {L"shutterstock", 0xE8B9}, {L"pexels", 0xE8B9}, {L"pixabay", 0xE8B9}, {L"giphy", 0xE8B9},
    {L"artlist", 0xE8D6}, {L"epidemic", 0xE8D6}, {L"musicbed", 0xE8D6}, {L"soundstripe", 0xE8D6}, {L"soundly", 0xE995}, {L"plume", 0xE8D2}, {L"typo", 0xE8D2}, {L"youtube", 0xE714},
};
inline Trecho simbolo(std::wstring nome) {
    CharLowerW(nome.data());
    for (const auto& t : kConhecidas) if (nome.find(t.tem) != std::wstring::npos) return t;
    return {L"", kPeca};
}
inline std::string lerTexto(const std::wstring& f) {
    HANDLE h = CreateFileW(f.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (h == INVALID_HANDLE_VALUE) return "";
    const DWORD n = GetFileSize(h, nullptr);
    std::string b(n < 1u << 20 ? n : 0, 0);
    DWORD lidos = 0;
    ReadFile(h, b.data(), (DWORD)b.size(), &lidos, nullptr);
    CloseHandle(h);
    b.resize(lidos);
    return b;
}
inline bool existe(const std::wstring& f) { const DWORD a = GetFileAttributesW(f.c_str()); return a != INVALID_FILE_ATTRIBUTES && !(a & FILE_ATTRIBUTE_DIRECTORY); }
// A figura é lida da pasta da própria extensão, a cada PC: nenhum logotipo vem com o mod.
inline std::wstring figuraDaPasta(const std::wstring& pasta, const std::string& manifesto) {
    for (const char* tipo : {"Type=\"DarkNormal\"", "Type=\"Normal\""}) {
        const size_t t = manifesto.find(tipo), a = t == std::string::npos ? t : manifesto.find('>', t), f = a == std::string::npos ? a : manifesto.find('<', a);
        if (f == std::string::npos || f - a < 5 || f - a > 200) continue;
        std::wstring q = itens::largo(&manifesto[a + 1], f - a - 1);
        if (q.starts_with(L"./")) q = q.substr(2);
        if (q.find(L"..") == std::wstring::npos && q.find(L':') == std::wstring::npos && existe(pasta + q)) return pasta + q;
    }
    for (const wchar_t* c : {L"icone.ico", L"janela\\icone.ico", L"native\\janela\\icone.ico", L"native\\hotkey\\icone.ico", L"nativo\\icone.ico", L"nativo\\janela\\icone.ico", L"keybind\\icone.ico", L"icones\\icone-32.png",
                             L"icons\\icon.ico", L"icons\\icon.png", L"img\\icon.png", L"img\\logo.png", L"images\\icon.png", L"assets\\icon.png", L"icon.png"}) if (existe(pasta + c)) return pasta + c;
    return L"";
}
inline void lerPasta(const std::wstring& base, std::unordered_map<std::wstring, std::wstring>& r) {
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileW((base + L"*").c_str(), &a);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        if (!(a.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || a.cFileName[0] == L'.') continue;
        const std::wstring p = base + a.cFileName + L"\\";
        const std::string m = lerTexto(p + L"CSXS\\manifest.xml");
        std::wstring f;
        bool olhou = false;
        for (size_t i = m.find("<Menu>"); i != std::string::npos; i = m.find("<Menu>", i + 1)) {
            const size_t fim = m.find('<', i + 6);
            if (fim == std::string::npos || fim - i < 7 || fim - i > 120) continue;
            if (!olhou) { f = figuraDaPasta(p, m); olhou = true; }
            if (!f.empty()) r.try_emplace(itens::limpo(itens::largo(&m[i + 6], fim - i - 6)), f);
        }
    } while (FindNextFileW(h, &a));
    FindClose(h);
}
// Onde está a figura de cada extensão, pelo nome no menu. Lido uma vez: extensão nova só aparece com o Premiere reaberto.
inline const std::unordered_map<std::wstring, std::wstring>& instaladas() {
    static const auto r = [] {
        std::unordered_map<std::wstring, std::wstring> m;
        for (const wchar_t* v : {L"APPDATA", L"CommonProgramFiles(x86)", L"CommonProgramFiles"}) {
            wchar_t d[600];
            const DWORD n = GetEnvironmentVariableW(v, d, 560);
            if (n && n < 560) lerPasta(std::wstring(d) + L"\\Adobe\\CEP\\extensions\\", m);
        }
        return m;
    }();
    return r;
}
inline HICON abrir(const std::wstring& f, int lado) {
    if (f.ends_with(L".ico")) return (HICON)LoadImageW(nullptr, f.c_str(), IMAGE_ICON, lado, lado, LR_LOADFROMFILE);
    Gdiplus::Bitmap de(f.c_str());
    if (de.GetLastStatus() != Gdiplus::Ok || !de.GetWidth() || !de.GetHeight() || de.GetWidth() > 2048 || de.GetHeight() > 2048) return nullptr;
    Gdiplus::Bitmap b(lado, lado, PixelFormat32bppARGB);
    {
        Gdiplus::Graphics g(&b);
        g.SetInterpolationMode(Gdiplus::InterpolationModeHighQualityBicubic);
        g.SetPixelOffsetMode(Gdiplus::PixelOffsetModeHighQuality);
        const float k = lado / (float)std::max(de.GetWidth(), de.GetHeight()), w = de.GetWidth() * k, h = de.GetHeight() * k;
        g.DrawImage(&de, (lado - w) / 2, (lado - h) / 2, w, h);
    }
    HICON i = nullptr;
    b.GetHICON(&i);
    return i;
}
// Guardadas até o mod sair: são poucas e pequenas. Sem figura, guarda o vazio para não tentar de novo.
inline std::map<std::pair<std::wstring, int>, HICON> g_abertas;
inline std::mutex g_trava;
inline HICON daExtensao(const std::wstring& nome, int lado) {
    std::lock_guard l(g_trava);
    const auto& m = instaladas();
    const auto i = m.find(nome);
    if (i == m.end()) return nullptr;
    const auto [a, nova] = g_abertas.try_emplace({i->second, lado}, nullptr);
    if (nova) a->second = abrir(i->second, lado);
    return a->second;
}
inline void soltar() { std::lock_guard l(g_trava); for (auto& [_, i] : g_abertas) if (i) DestroyIcon(i); g_abertas.clear(); }

// ------------------------------------------------------------------ Alinhar e distribuir
// A fonte do Windows não tem as nove: são desenhadas aqui, numa grade de 16.
struct Alinha { const wchar_t* nomes[3]; char desenho; };
inline constexpr Alinha kAlinhar[] = {
    {{L"Align and Distribute", L"Alinhar e distribuir", L"Alinear y distribuir"}, 'e'}, {{L"Center in Frame", L"Centralizar na tela", L"Centrar en el fotograma"}, 't'},
    {{L"Left", L"Esquerda", L"Izquierda"}, 'e'}, {{L"Horizontal Center", L"Centro na horizontal", L"Centro horizontal"}, 'x'}, {{L"Right", L"Direita", L"Derecha"}, 'd'},
    {{L"Top", L"Topo", L"Arriba"}, 'c'}, {{L"Vertical Center", L"Centro na vertical", L"Centro vertical"}, 'y'}, {{L"Bottom", L"Base", L"Abajo"}, 'b'},
    {{L"Distribute Horizontally", L"Distribuir na horizontal", L"Distribuir en horizontal"}, 'h'}, {{L"Distribute Vertically", L"Distribuir na vertical", L"Distribuir en vertical"}, 'v'},
};
inline char alinha(const std::wstring& texto) {
    const auto t = itens::limpo(texto);
    for (const auto& a : kAlinhar) for (auto n : {a.nomes[0], a.nomes[1], a.nomes[2], fala::outra(a.nomes[0], a.nomes[1])}) if (t == n) return a.desenho;
    return 0;
}
inline void desenhar(HDC dc, char que, float x, float y, float lado, COLORREF c) {
    Gdiplus::Graphics g(dc);
    g.SetSmoothingMode(Gdiplus::SmoothingModeAntiAlias);
    g.TranslateTransform(x, y);
    g.ScaleTransform(lado / 16, lado / 16);
    // Os de cima e de baixo são os do lado, deitados.
    if (que == 'c' || que == 'y' || que == 'b' || que == 'v') { Gdiplus::Matrix m(0, 1, 1, 0, 0, 0); g.MultiplyTransform(&m); que = que == 'c' ? 'e' : que == 'y' ? 'x' : que == 'b' ? 'd' : 'h'; }
    const Gdiplus::Color k(255, GetRValue(c), GetGValue(c), GetBValue(c));
    Gdiplus::SolidBrush p(k);
    Gdiplus::Pen l(k, 1.4f);
    auto bar = [&](float a, float b, float w, float h) { g.FillRectangle(&p, a, b, w, h); };
    if (que == 't') { g.DrawRectangle(&l, 1.2f, 2.7f, 13.6f, 10.6f); bar(5, 6, 6, 4); }
    else if (que == 'h') { bar(1, 1.5f, 1.4f, 13); bar(13.6f, 1.5f, 1.4f, 13); bar(6, 4, 4, 8); }
    else { const float e = que == 'e' ? 1 : que == 'x' ? 7.3f : 13.6f; bar(e, 1, 1.4f, 14); for (int i = 0; i < 2; i++) { const float w = i ? 7 : 11; bar(que == 'e' ? 3.8f : que == 'x' ? 8 - w / 2 : 12.2f - w, i ? 9.2f : 3.6f, w, 3.2f); } }
}
}  // namespace figuras
