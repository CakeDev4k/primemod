// O que cada item do menu é, e como arrumar o menu do clipe. Sem tela: o teste roda isto direto.
#pragma once
#include "../../nativo/compat/fala.h"
#include <windows.h>
#include <algorithm>
#include <string>
#include <string_view>
#include <unordered_map>
#include <vector>
namespace itens {
constexpr wchar_t kEtiqueta = 0xE8EC;
enum Grupo { kEditar, kClipe, kTempo, kImagem, kAudio, kMidia, kMods, kOutros, kGrupos };
enum Idioma { kIngles, kPortugues, kEspanhol };
inline Idioma g_idioma = kIngles;  // o do menu do clipe aberto. O instalador põe todos os idiomas: ter o arquivo não diz qual está em uso
inline const wchar_t* kNomes[kGrupos + 1][3] = {
    {L"Edit", L"Editar", L"Editar"}, {L"Clip", L"Clipe", L"Clip"}, {L"Time", L"Tempo", L"Tiempo"}, {L"Image", L"Imagem", L"Imagen"}, {L"Audio", L"Áudio", L"Audio"},
    {L"Media", L"Mídia", L"Medios"}, {L"PrimeMod", L"PrimeMod", L"PrimeMod"}, {L"Other", L"Outros", L"Otros"}, {L"More", L"Mais", L"Más"}};
inline const wchar_t* nome(int g) { return g_idioma ? kNomes[g][g_idioma] : fala::outra(kNomes[g][0], kNomes[g][1]); }

// chave: o nome do item no dicionário do Premiere, igual em todos os idiomas. icone: na fonte de ícones do Windows.
struct Tipo { const char* chave; wchar_t icone; Grupo grupo; bool essencial; };
inline constexpr Tipo kTipos[] = {
    {"Cut", 0xE8C6, kEditar, true}, {"Copy", 0xE8C8, kEditar, true}, {"Paste", 0xE77F, kEditar, true}, {"PasteAttributes", 0xE77F, kEditar, true},
    {"RemoveAttributes", 0xE75C, kEditar, false}, {"Clear", 0xE74D, kEditar, true}, {"RippleDelete", 0xE750, kEditar, true}, {"Duplicate", 0xF413, kEditar, true},
    {"Enable", 0xE7B3, kClipe, true}, {"Rename", 0xE8AC, kClipe, true}, {"Label", kEtiqueta, kClipe, true}, {"Unlink", 0xE71B, kClipe, true}, {"Link", 0xE71B, kClipe, true},
    {"Group", 0xF168, kClipe, false}, {"Ungroup", 0xF168, kClipe, false}, {"Synchronize", 0xE895, kClipe, false}, {"LinkGroupSync", 0xE71B, kClipe, false},
    {"MergeClips", 0xE7C4, kClipe, false}, {"Nest", 0xE7B8, kClipe, true}, {"MakeSubSequence", 0xE8F4, kClipe, false}, {"MakeSubclip", 0xE7A8, kClipe, false},
    {"Multi-Camera", 0xE722, kClipe, false}, {"New", 0xE710, kClipe, false},
    {"Speed/Duration", 0xEC4A, kTempo, true}, {"SceneEditDetection", 0xE721, kTempo, false}, {"FrameHoldOptions", 0xE713, kTempo, false}, {"AddFrameHold", 0xE769, kTempo, false},
    {"InsertFrameHoldSegment", 0xE710, kTempo, false}, {"TimeInterpolation", 0xE823, kTempo, false},
    {"FieldOptions", 0xE713, kImagem, false}, {"ScaletoFrameSize", 0xE799, kImagem, false}, {"FitToFrame", 0xE9A6, kImagem, true}, {"FillFrame", 0xE740, kImagem, true},
    {"AdjustmentLayer", 0xE81E, kImagem, false}, {"VideoActions", 0xE714, kImagem, false},
    {"AudioGain", 0xE767, kAudio, true}, {"AudioChannels", 0xE9E9, kAudio, false}, {"AudioActions", 0xE767, kAudio, false}, {"EnhanceAudioMenu", 0xE720, kAudio, false},
    {"EnableEnhanceSpeech", 0xE720, kAudio, false}, {"EnableEnhanceAudio", 0xE720, kAudio, false}, {"AutoCategorizeAudio", 0xE8EC, kAudio, false}, {"Remix", 0xEC4F, kAudio, false},
    {"SeparateCrosstalk", 0xE8BD, kAudio, false}, {"EditInAdobeAudition", 0xE70F, kAudio, false}, {"EditInAdobeAuditionWin", 0xE70F, kAudio, false}, {"AudioStock", 0xE721, kAudio, false},
    {"SplitIntoClips", 0xE8C6, kAudio, false},
    {"EditOriginal", 0xE70F, kMidia, false}, {"EditinAdobePhotoshop", 0xE70F, kMidia, false}, {"License", 0xE8A5, kMidia, false}, {"ReplaceWithAfterEffectsComposition", 0xE8AB, kMidia, false},
    {"ReplaceWithClip", 0xE8AB, kMidia, false}, {"RenderAndReplace", 0xE9F3, kMidia, false}, {"ReplaceRenderRestore", 0xE8AB, kMidia, false}, {"RestoreUnrendered", 0xE7A7, kMidia, false},
    {"RestoreCaptions", 0xE7A7, kMidia, false}, {"ExportToMogrt", 0xE78C, kMidia, false}, {"LinkMedia", 0xE71B, kMidia, false}, {"MakeOffline", 0xEB5E, kMidia, false},
    {"RevealinProject", 0xE8B7, kMidia, true}, {"RevealinExplorer", 0xE838, kMidia, false}, {"RevealEdit", 0xE838, kMidia, false}, {"Properties", 0xE946, kMidia, false},
    {"MediaActions", 0xE8B9, kMidia, false}, {"IgnoreTranscript", 0xE8BD, kMidia, false},
};
// Os itens dos nossos mods não estão no dicionário.
struct Nosso { const wchar_t* nomes[3]; wchar_t icone; };
inline constexpr Nosso kNossos[] = {
    {{L"Color by Type", L"Colorir por tipo", L"Colorear por tipo"}, 0xE790}, {{L"Duplicate Nest", L"Duplicar nest", L"Duplicar anidamiento"}, 0xF413}, {{L"Unnest", L"Desfazer nest", L"Deshacer anidamiento"}, 0xE7D8},
    {{L"Create Control Null", L"Criar null de controle", L"Crear nulo de control"}, 0xE7C9}, {{L"Pause Adjustment Layers", L"Pausar camadas de ajuste", L"Pausar capas de ajuste"}, 0xE769},
    {{L"Resume Adjustment Layers", L"Religar camadas de ajuste", L"Reactivar capas de ajuste"}, 0xE768}, {{L"Align and Distribute", L"Alinhar e distribuir", L"Alinear y distribuir"}, 0xE8E3},
    {{L"Animate Text", L"Animar texto", L"Animar texto"}, 0xE8D2}, {{L"Weight X-Ray", L"Raio-X do peso", L"Rayos X del peso"}, 0xE9D9}, {{L"Duplicate Sequence", L"Duplicar sequência", L"Duplicar secuencia"}, 0xF413},
    // Do "Inserir na timeline".
    {{L"Create Here", L"Criar aqui", L"Crear aquí"}, 0xE710},
    {{L"Import Here", L"Importar aqui", L"Importar aquí"}, 0xE8B5},
    {{L"Adjustment Layer Over the Clip Below", L"Camada de ajuste no clipe de baixo", L"Capa de ajuste sobre el clip de abajo"}, 0xE81E},
    {{L"Null", L"Null", L"Nulo"}, 0xE7C9},
    {{L"Solid Color", L"Cor sólida", L"Color sólido"}, 0xE771},
    {{L"Choose Color", L"Escolher cor", L"Elegir color"}, 0xE790},
    {{L"New Sequence", L"Nova sequência", L"Nueva secuencia"}, 0xE8F4},
    {{L"Same as This One", L"Igual a esta", L"Igual a esta"}, 0xE8C8},
    {{L"Vertical, 1080 x 1920", L"Vertical, 1080 x 1920", L"Vertical, 1080 x 1920"}, 0xE8EA},
    {{L"Horizontal, 1920 x 1080", L"Horizontal, 1920 x 1080", L"Horizontal, 1920 x 1080"}, 0xE7F4},
    {{L"Square, 1080 x 1080", L"Quadrada, 1080 x 1080", L"Cuadrada, 1080 x 1080"}, 0xE739},
    {{L"Paste What You Copied", L"Colar o que foi copiado", L"Pegar lo copiado"}, 0xE77F},
    {{L"Recent Downloads", L"Últimos baixados", L"Últimas descargas"}, 0xE896},
    {{L"Recently Used", L"Últimos usados", L"Últimos usados"}, 0xE81C},
    {{L"File From This PC", L"Arquivo do PC", L"Archivo del PC"}, 0xE8E5},
    {{L"Copied Link, in PrimeDrop", L"Link copiado, no PrimeDrop", L"Enlace copiado, en PrimeDrop"}, 0xE71B},
};
struct Sabe { wchar_t icone; Grupo grupo; bool essencial, aninhar; Idioma idioma = kIngles; };
inline std::unordered_map<std::wstring, Sabe> g_sabe;

inline std::wstring largo(const char* p, size_t n) {
    std::wstring s(MultiByteToWideChar(CP_UTF8, 0, p, (int)n, nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, p, (int)n, s.data(), (int)s.size());
    return s;
}
// "&Nest...\tCtrl+X" e "Nest…" são o mesmo item.
inline std::wstring limpo(const std::wstring& s) {
    std::wstring r;
    for (wchar_t c : s) { if (c == L'\t') break; if (c != L'&') r += c; }
    while (!r.empty() && (r.back() == L'.' || r.back() == L'…' || r.back() == L' ')) r.pop_back();
    return r;
}
inline void lerIdioma(const std::string& b, const std::wstring& idioma) {
    static const auto porChave = [] { std::unordered_map<std::string_view, const Tipo*> m; for (const auto& t : kTipos) m[t.chave] = &t; return m; }();
    // O menu do clipe é o 5500 a 5507. Ajustar e Preencher quadro só têm nome na barra de menus.
    constexpr std::string_view kMenu = "/Menu/", kBarra = "MainMenu/Clip/";
    for (size_t i = b.find(kMenu); i != std::string::npos; i = b.find(kMenu, i + 1)) {
        const size_t j = i + kMenu.size();
        if (b.compare(j, 2, "55") && b.compare(j, kBarra.size(), kBarra)) continue;
        const size_t ini = b.find('/', j), igual = ini == std::string::npos ? ini : b.find('=', ini), fim = igual == std::string::npos ? igual : b.find('"', igual);
        if (fim == std::string::npos) break;
        if (ini - i > 16 || igual - ini > 80 || fim - igual < 2 || fim - igual > 600) continue;
        std::string_view c(&b[ini + 1], igual - ini - 1), v(&b[igual + 1], fim - igual - 1);
        while (c.ends_with('.')) c.remove_suffix(1);
        v = v.substr(0, v.find("#{"));
        auto t = porChave.find(c);
        if (t == porChave.end()) if (const size_t p = c.rfind('/'); p != std::string_view::npos && !c.starts_with("Multi-Camera/")) t = porChave.find(c.substr(p + 1));
        if (t == porChave.end() || v.empty()) continue;
        g_sabe.try_emplace(limpo(largo(v.data(), v.size())), Sabe{t->second->icone, t->second->grupo, t->second->essencial, c == "Nest", idioma.starts_with(L"pt") ? kPortugues : idioma.starts_with(L"es") ? kEspanhol : kIngles});
    }
}
inline void nossos() { for (const auto& n : kNossos) for (auto t : n.nomes) g_sabe.try_emplace(t, Sabe{n.icone, kMods, false, false}); }
inline const Sabe* sabe(const std::wstring& texto) {
    const auto t = limpo(texto);
    if (const auto i = g_sabe.find(t); i != g_sabe.end()) return &i->second;
    // Nossos itens num idioma que o mod não traz: o nome está no arquivo que o agente deixou.
    if (fala::lingua() == fala::kOutra) for (const auto& n : kNossos) if (t == limpo(fala::outra(n.nomes[0], n.nomes[1])) || t == limpo(fala::outra(n.nomes[0], (std::wstring(n.nomes[1]) + L"...").c_str()))) return &g_sabe.try_emplace(t, Sabe{n.icone, kMods, false, false}).first->second;
    return nullptr;
}

// Um item do menu, como o Premiere deixou.
struct Item { MENUITEMINFOW i{}; std::wstring texto; bool separador() const { return i.fType & MFT_SEPARATOR; } bool apagado() const { return i.fState & MFS_DISABLED; } };
inline std::vector<Item> ler(HMENU m) {
    std::vector<Item> r;
    for (int n = GetMenuItemCount(m), k = 0; k < n; k++) {
        Item x;
        wchar_t t[512] = L"";
        x.i = {.cbSize = sizeof(MENUITEMINFOW), .fMask = MIIM_FTYPE | MIIM_STATE | MIIM_ID | MIIM_SUBMENU | MIIM_CHECKMARKS | MIIM_DATA | MIIM_BITMAP | MIIM_STRING};
        x.i.dwTypeData = t; x.i.cch = 512;
        if (!GetMenuItemInfoW(m, k, TRUE, &x.i)) return {};
        x.texto = t; x.i.dwTypeData = nullptr; x.i.cch = 0;
        x.i.fState &= ~MFS_HILITE;
        r.push_back(std::move(x));
    }
    return r;
}
inline bool doClipe(const std::vector<Item>& v) { return v.size() >= 5 && std::any_of(v.begin(), v.end(), [](const Item& x) { const Sabe* s = sabe(x.texto); return s && s->aninhar; }); }

// O menu arrumado: itens, títulos e submenus nossos. coluna: começa outra coluna aqui.
struct No { enum { kItem, kLinha, kTitulo, kPasta } que = kItem; const Item* item = nullptr; int grupo = kOutros; std::vector<No> dentro; bool coluna = false; };
inline void linha(std::vector<No>& r) { if (!r.empty() && r.back().que != No::kLinha) r.push_back({No::kLinha}); }
inline void apara(std::vector<No>& r) { while (!r.empty() && r.back().que == No::kLinha) r.pop_back(); }
inline int grupoDe(const Item& x) { const Sabe* s = sabe(x.texto); return s ? s->grupo : kOutros; }
inline std::vector<No> comoEra(const std::vector<const Item*>& v) {
    std::vector<No> r;
    for (const Item* x : v) if (x->separador()) linha(r); else r.push_back({No::kItem, x, grupoDe(*x)});
    apara(r);
    return r;
}
// Uma pasta com um item só não vale o clique a mais.
inline void pasta(std::vector<No>& r, int g, std::vector<No> d) {
    apara(d);
    const auto n = std::count_if(d.begin(), d.end(), [](const No& x) { return x.que == No::kItem; });
    if (n == 1) r.push_back(*std::find_if(d.begin(), d.end(), [](const No& x) { return x.que == No::kItem; }));
    else if (n) r.push_back({No::kPasta, nullptr, g, std::move(d)});
}
inline std::vector<No> arrumar(const std::vector<Item>& todos, const std::wstring& modo, bool esconder) {
    // "Nest..." é diferente em cada idioma: diz em qual o Premiere está.
    for (const auto& x : todos) if (const Sabe* s = sabe(x.texto); s && s->aninhar) g_idioma = s->idioma;
    std::vector<const Item*> v;
    const bool grande = todos.size() >= 12, clipe = doClipe(todos);
    const bool some = esconder && grande && std::any_of(todos.begin(), todos.end(), [](const Item& x) { return !x.separador() && !x.apagado(); });
    for (const auto& x : todos) if (x.separador() || !some || !x.apagado()) v.push_back(&x);
    if (!clipe || (modo != L"resumo" && modo != L"grupos" && modo != L"colunas")) return comoEra(v);
    std::vector<No> r, de[kGrupos];
    for (const Item* x : v) if (!x->separador()) de[grupoDe(*x)].push_back({No::kItem, x, grupoDe(*x)});
    if (modo == L"resumo") {
        std::vector<const Item*> resto;
        for (int g = 0; g < kGrupos; g++) {
            if (g == kMods) continue;
            for (const No& n : de[g]) if (const Sabe* s = sabe(n.item->texto); s && s->essencial) r.push_back(n);
            if (g == kEditar || g == kClipe) linha(r);
        }
        for (const Item* x : v) { const Sabe* s = sabe(x->texto); if (x->separador() || ((!s || !s->essencial) && grupoDe(*x) != kMods)) resto.push_back(x); }
        linha(r);
        pasta(r, kMods, de[kMods]);
        pasta(r, kGrupos, comoEra(resto));
        apara(r);
        return r;
    }
    if (modo == L"grupos") {
        r = de[kEditar];
        linha(r);
        for (int g = kClipe; g < kOutros; g++) pasta(r, g, de[g]);
        // O que não conhecemos fica à vista.
        linha(r);
        r.insert(r.end(), de[kOutros].begin(), de[kOutros].end());
        apara(r);
        return r;
    }
    // Colunas: cada grupo inteiro numa só, as alturas parecidas.
    size_t total = 0, altura = 0;
    for (const auto& g : de) if (!g.empty()) total += g.size() + 1;
    const size_t quantas = total > 26 ? 3 : 2, meta = (total + quantas - 1) / quantas;
    size_t feitas = 1;
    for (int g = 0; g < kGrupos; g++) {
        if (de[g].empty()) continue;
        const size_t h = de[g].size() + 1;
        const bool nova = altura && feitas < quantas && altura + h / 2 > meta;
        if (nova) { altura = 0; feitas++; } else if (altura) linha(r);
        r.push_back({No::kTitulo, nullptr, g, {}, nova});
        r.insert(r.end(), de[g].begin(), de[g].end());
        altura += h;
    }
    return r;
}
}  // namespace itens
