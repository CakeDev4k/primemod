// Botão direito no espaço vazio da timeline: criar e importar ali mesmo.
//
// Entre dois clipes o Premiere abre um menu com "Excluir com ondulação", e os nossos itens entram embaixo dele. Depois do último clipe ele não
// abre nada, e o menu é só nosso. O que foi escolhido vira um pedido ao agente (agente.js), com o tempo e a faixa do clique, lidos da
// imagem da timeline (tempo.h, letras.h). Quem cria, importa e põe na timeline é o script (inserir.jsx).
#include "../../nativo/compat/fala.h"
#include <windhawk_utils.h>
#include <windowsx.h>
#include <commdlg.h>
#include <shlobj.h>
#include <shobjidl.h>
#include <array>
#include <atomic>
#include <map>
#include <memory>
#include <mutex>
#include <string>
#include <vector>
#include "achar.h"
#include "copiado.h"
#include "cor.h"
#include "nome.h"
#include "letras.h"
#include "tempo.h"

extern "C" __declspec(dllexport) void Th_SemTrava() {}

namespace {
std::atomic<bool> g_fim{false};
std::atomic<int> g_emVoo{0};
struct EmVoo { EmVoo() { g_emVoo++; } ~EmVoo() { g_emVoo--; } };

// ------------------------------------------------------------------ falar com o agente

std::wstring dados() {
    wchar_t p[1024];
    const DWORD n = GetEnvironmentVariableW(L"LOCALAPPDATA", p, 1024);
    return !n || n > 900 ? L"" : std::wstring(p) + L"\\ThresholdMods";
}
std::wstring numero() {
    static std::atomic<int> vez{0};
    return std::to_wstring(GetCurrentProcessId()) + L"-" + std::to_wstring(GetTickCount64() * 100 + vez++ % 100);
}
bool gravar(const std::wstring& arquivo, const void* p, size_t n) {
    HANDLE f = CreateFileW(arquivo.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    DWORD foi = 0;
    const bool ok = WriteFile(f, p, (DWORD)n, &foi, nullptr) && foi == n;
    CloseHandle(f);
    if (!ok) DeleteFileW(arquivo.c_str());
    return ok;
}
std::wstring largo(const std::string& s) {
    std::wstring r(MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), r.data(), (int)r.size());
    return r;
}
std::string estreito(const std::wstring& s) {
    std::string r(WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0, nullptr, nullptr), 0);
    WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), r.data(), (int)r.size(), nullptr, nullptr);
    return r;
}
// Uma coisa por linha: "o=ajuste", "quadro=120", "f=C:\\...".
void pedir(const std::wstring& texto) {
    const std::wstring d = dados(), nome = L"\\inserir-" + numero();
    if (d.empty()) return;
    const std::string s = estreito(texto);
    CreateDirectoryW(d.c_str(), nullptr);
    CreateDirectoryW((d + L"\\pedidos").c_str(), nullptr);
    // Pronto antes de ter o nome certo: o agente nunca lê pela metade.
    if (gravar(d + nome + L".novo", s.data(), s.size())) MoveFileExW((d + nome + L".novo").c_str(), (d + L"\\pedidos" + nome).c_str(), MOVEFILE_REPLACE_EXISTING);
}

// O que o agente deixa pronto: a contagem da sequência, as últimas cores e os últimos itens usados.
struct Par { std::wstring nome, valor; };
struct Pronto { tempo::Cena cena; bool tem = false; std::vector<std::wstring> cores; std::vector<Par> usados; };
Pronto separar(const std::string& b) {
    Pronto r;
    const std::wstring t = largo(b);
    for (size_t i = 0; i < t.size();) {
        const size_t f = std::min(t.find(L'\n', i), t.size());
        const std::wstring l = t.substr(i, f - i);
        i = f + 1;
        int fps = 0, zero = 0, pula = 0;
        if (l.size() == 7 && l[0] == L'#') r.cores.push_back(l.substr(1));
        else if (swscanf(l.c_str(), L"C %d %d %d", &fps, &zero, &pula) == 3 && fps > 0) { r.tem = true; r.cena.fps = fps; r.cena.zero = zero; r.cena.pula = pula != 0; }
        else if (const size_t m = l.find(L'\t', 2); l.size() > 3 && l[0] == L'U' && l[1] == L'\t' && m != std::wstring::npos) r.usados.push_back({l.substr(m + 1), l.substr(2, m - 2)});
    }
    return r;
}
Pronto lerPronto() {
    HANDLE f = CreateFileW((dados() + L"\\inserir-" + std::to_wstring(GetCurrentProcessId()) + L".txt").c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return {};
    std::string b(std::min<DWORD>(GetFileSize(f, nullptr), 1 << 16), 0);
    DWORD n = 0;
    ReadFile(f, b.data(), (DWORD)b.size(), &n, nullptr);
    CloseHandle(f);
    b.resize(n);
    return separar(b);
}

// ------------------------------------------------------------------ onde foi o clique

// Cada faixa da tela: o meio do botão de sync dela, em pontos, e o nome (0 é V1, -1 é A1), como o script conta.
struct Faixa { int y; int qual; };
std::vector<Faixa> lerFaixas(const achar::Foto& f, const achar::Linha& l) {
    const int sync = (int)(achar::kMedidas[achar::g_medida].sync * l.e), larg = (int)(32 * l.e) + 1;
    std::vector<Faixa> r;
    if (f.w < sync + larg) return r;
    achar::Foto s;
    s.w = larg; s.h = std::min(f.h, l.fundo);
    for (int j = 0; j < s.h; j++) s.px.insert(s.px.end(), f.px.begin() + (size_t)j * f.w + sync, f.px.begin() + (size_t)j * f.w + sync + larg);
    std::vector<std::pair<int, float>> ys;
    for (int j = (int)(l.regua / l.e) + 4; j < s.h / l.e - 4; j++) {
        const float n = std::max(achar::parecido(s, l.e, j, 0), achar::parecido(s, l.e, j, 1));
        if (n < .7f) continue;
        if (!ys.empty() && j - ys.back().first < 10) { if (n > ys.back().second) ys.back() = {j, n}; } else ys.push_back({j, n});
    }
    std::vector<int> nome;
    for (auto& y : ys) nome.push_back(letras::faixa(f, sync, (int)(y.first * l.e), l.e));  // V1 é 1, A1 é -1, 0 é "não li"
    for (size_t i = 0; i < ys.size(); i++) {
        int n = nome[i];
        // Cortada pela divisa: vale a vizinha. Para baixo o nome diminui: V3, V2, V1; e A1, A2.
        for (int d : {-1, 1}) if (const int o = (int)i + d; !n && o >= 0 && o < (int)ys.size() && nome[o]) { const int este = nome[o] + d; if (este && (este > 0) == (nome[o] > 0)) n = este; }
        if (n) r.push_back({(int)(ys[i].first * l.e), n > 0 ? n - 1 : n});
    }
    return r;
}
// A faixa embaixo de y. Sem certeza, falso: rolar o corte da faixa errada seria pior do que não rolar.
bool faixaEm(const std::vector<Faixa>& fs, int y, float e, int& qual) {
    int perto = 1 << 20;
    for (const Faixa& f : fs) if (std::abs(f.y - y) < perto) { perto = std::abs(f.y - y); qual = f.qual; }
    return perto <= 40 * e;
}

struct Lugar { bool timeline = false, temFaixa = false; int faixa = 0; double quadro = -1, folga = 0; };
Lugar medirTela(HWND h, POINT p, const tempo::Cena& c, bool sabe) {
    Lugar r;
    const achar::Linha& l = achar::g_tl;
    achar::Foto f;
    if (!achar::ehTimeline(h, true) || !l.dentro(p) || !achar::fotografar(h, {0, 0, l.tam.cx, l.tam.cy}, f)) return r;
    r.timeline = true;
    r.temFaixa = faixaEm(lerFaixas(f, l), p.y, l.e, r.faixa);
    if (sabe) if (const tempo::Tempo t = tempo::pelosNumeros(f, l.regua, l, c); t.ok) { r.quadro = std::max(0., std::floor(t.em(p.x))); r.folga = std::ceil(8 * l.e * t.porPx); }
    return r;
}
Lugar (*medir)(HWND, POINT, const tempo::Cena&, bool) = medirTela;  // o teste põe a dele

// ------------------------------------------------------------------ os últimos baixados

struct Baixado { std::wstring caminho, nome; ULONGLONG quando = 0; HBITMAP figura = nullptr; };
bool ehMidia(const std::wstring& nome) {
    const size_t p = nome.rfind(L'.');
    if (p == std::wstring::npos) return false;
    std::wstring e = nome.substr(p + 1);
    for (wchar_t& c : e) c = towlower(c);
    for (const wchar_t* x : {L"png", L"jpg", L"jpeg", L"jfif", L"gif", L"bmp", L"tif", L"tiff", L"psd", L"webp", L"heic", L"mp4", L"mov", L"mkv", L"avi", L"webm", L"mxf", L"m4v", L"mpg", L"wmv", L"wav", L"mp3", L"m4a", L"aac", L"flac", L"ogg", L"aif", L"aiff"}) if (e == x) return true;
    return false;
}
std::vector<Baixado> listar(const std::wstring& pasta, size_t quantos) {
    std::vector<Baixado> r;
    WIN32_FIND_DATAW a;
    HANDLE h = FindFirstFileExW((pasta + L"\\*").c_str(), FindExInfoBasic, &a, FindExSearchNameMatch, nullptr, FIND_FIRST_EX_LARGE_FETCH);
    if (h == INVALID_HANDLE_VALUE) return r;
    do {
        if ((a.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_HIDDEN)) || !ehMidia(a.cFileName)) continue;
        // Quem baixa do navegador guarda a data de agora na criação; a de escrita pode ser a do arquivo no site.
        auto n = [](FILETIME t) { return ((ULONGLONG)t.dwHighDateTime << 32) | t.dwLowDateTime; };
        r.push_back({pasta + L"\\" + a.cFileName, a.cFileName, std::max(n(a.ftCreationTime), n(a.ftLastWriteTime))});
    } while (FindNextFileW(h, &a));
    FindClose(h);
    std::sort(r.begin(), r.end(), [](const Baixado& x, const Baixado& y) { return x.quando > y.quando; });
    if (r.size() > quantos) r.resize(quantos);
    return r;
}
// A lista e as miniaturas ficam prontas fora da thread da tela, a partir do aperto do botão. O menu espera só um instante: miniatura que não
// chegou a tempo fica para a próxima.
std::mutex g_trava;
std::vector<Baixado> g_baixados;
std::map<std::wstring, HBITMAP> g_figuras;  // por caminho e data; soltas quando o mod sai
std::atomic<bool> g_listou{false}, g_buscando{false};
HBITMAP miniatura(const std::wstring& caminho, int lado) {
    IShellItemImageFactory* f = nullptr;
    HBITMAP b = nullptr;
    if (SUCCEEDED(SHCreateItemFromParsingName(caminho.c_str(), nullptr, __uuidof(IShellItemImageFactory), (void**)&f))) { f->GetImage({lado, lado}, SIIGBF_RESIZETOFIT, &b); f->Release(); }
    return b;
}
DWORD WINAPI buscarBaixados(void* lado) {
    CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    PWSTR p = nullptr;
    if (SUCCEEDED(SHGetKnownFolderPath(FOLDERID_Downloads, 0, nullptr, &p))) {
        auto l = listar(p, 12);
        { std::lock_guard g(g_trava); g_baixados = l; }
        g_listou = true;
        for (const Baixado& b : l) {
            if (g_fim) break;
            const std::wstring k = b.caminho + L"|" + std::to_wstring(b.quando);
            { std::lock_guard g(g_trava); if (g_figuras.count(k)) continue; }
            if (HBITMAP h = miniatura(b.caminho, (int)(INT_PTR)lado)) { std::lock_guard g(g_trava); g_figuras[k] = h; }
        }
    }
    CoTaskMemFree(p);
    CoUninitialize();
    g_listou = true;
    g_buscando = false;
    g_emVoo--;
    return 0;
}
void preparar(float e) {
    if (g_buscando.exchange(true)) return;
    g_listou = false;
    g_emVoo++;
    if (HANDLE t = CreateThread(nullptr, 0, buscarBaixados, (void*)(INT_PTR)(int)(28 * e), 0, nullptr)) CloseHandle(t);
    else { g_emVoo--; g_buscando = false; g_listou = true; }
}
std::vector<Baixado> baixados() {
    for (int i = 0; i < 30 && !g_listou; i++) Sleep(5);
    std::lock_guard g(g_trava);
    auto l = g_baixados;
    for (Baixado& b : l) if (const auto i = g_figuras.find(b.caminho + L"|" + std::to_wstring(b.quando)); i != g_figuras.end()) b.figura = i->second;
    return l;
}

// ------------------------------------------------------------------ o menu

constexpr UINT kPrimeiro = 0xE300, kUltimo = 0xE3FF;
constexpr UINT kExcluir = 11305;             // "Excluir com ondulação", igual do 14.9 ao 27.0
enum { kNada, kColar, kArquivo, kCor, kNome };     // escolhas que ainda perguntam ou leem algo antes do pedido
struct Acao { std::wstring pedido; int que = kNada; };
std::vector<Acao> g_acoes;

// Num menu, "&" sublinha a letra seguinte, e a tabulação separa o atalho. E um nome enorme faria um menu enorme.
std::wstring rotulo(std::wstring s) {
    if (s.size() > 48) s = s.substr(0, 30) + L"…" + s.substr(s.size() - 16);
    std::wstring r;
    for (wchar_t c : s) { if (c == L'&') r += L'&'; r += c == L'\t' ? L' ' : c; }
    return r;
}
void item(HMENU m, const std::wstring& nome, Acao a, HBITMAP figura = nullptr, bool apagado = false) {
    if (kPrimeiro + g_acoes.size() > kUltimo) return;
    MENUITEMINFOW i = {};
    i.cbSize = sizeof i;
    i.fMask = MIIM_ID | MIIM_STRING | MIIM_FTYPE | MIIM_STATE | (figura ? MIIM_BITMAP : 0);
    i.fState = apagado ? MFS_GRAYED : MFS_ENABLED;
    i.wID = kPrimeiro + (UINT)g_acoes.size();
    i.dwTypeData = (wchar_t*)nome.c_str();
    i.hbmpItem = figura;
    if (InsertMenuItemW(m, GetMenuItemCount(m), TRUE, &i)) g_acoes.push_back(std::move(a));
}
void risco(HMENU m) { AppendMenuW(m, MF_SEPARATOR, 0, nullptr); }
void pasta(HMENU m, const wchar_t* nome, HMENU dentro) { AppendMenuW(m, MF_POPUP | (GetMenuItemCount(dentro) ? 0 : MF_GRAYED), (UINT_PTR)dentro, nome); }

bool temLink() {
    if (!IsClipboardFormatAvailable(CF_UNICODETEXT) || !OpenClipboard(nullptr)) return false;
    bool r = false;
    if (HANDLE h = GetClipboardData(CF_UNICODETEXT)) if (const wchar_t* p = (const wchar_t*)GlobalLock(h)) { r = GlobalSize(h) > 20 && (!wcsncmp(p, L"http://", 7) || !wcsncmp(p, L"https://", 8)); GlobalUnlock(h); }
    CloseClipboard();
    return r;
}
// Um quadradinho da cor, com um fio em volta para o preto aparecer no menu escuro.
std::vector<HBITMAP> g_amostras;
void soltarAmostras() { for (HBITMAP h : g_amostras) DeleteObject(h); g_amostras.clear(); }
HBITMAP amostra(const std::wstring& cor) {
    const int l = std::max(12, (int)(14 * achar::g_tl.e));
    BITMAPINFO bi{};
    bi.bmiHeader = {sizeof(BITMAPINFOHEADER), l, -l, 1, 32, BI_RGB};
    void* p = nullptr;
    HBITMAP h = CreateDIBSection(nullptr, &bi, DIB_RGB_COLORS, &p, nullptr, 0);
    if (!h) return nullptr;
    const DWORD dentro = 0xFF000000 | wcstoul(cor.c_str(), nullptr, 16);
    for (int i = 0; i < l * l; i++) ((DWORD*)p)[i] = i < l || i >= l * (l - 1) || i % l == 0 || i % l == l - 1 ? 0xFF808080 : dentro;
    g_amostras.push_back(h);
    return h;
}
std::vector<std::wstring> g_ultimas;
std::array<HMENU, 2> montar(const Pronto& p, const std::vector<Baixado>& bs) {
    using fala::em;
    g_acoes.clear();
    soltarAmostras();
    g_ultimas = p.cores;
    HMENU criar = CreatePopupMenu(), cores = CreatePopupMenu(), seq = CreatePopupMenu(), importar = CreatePopupMenu(), baix = CreatePopupMenu(), usados = CreatePopupMenu();
    item(criar, em(L"Adjustment Layer", L"Camada de ajuste", L"Capa de ajuste"), {L"o=ajuste"});
    item(criar, em(L"Adjustment Layer Over the Clip Below", L"Camada de ajuste no clipe de baixo", L"Capa de ajuste sobre el clip de abajo"), {L"o=ajuste\nbaixo=1"});
    item(criar, em(L"Null", L"Null", L"Nulo"), {L"o=null"});
    item(cores, em(L"Black", L"Preto", L"Negro"), {L"o=cor\ncor=000000"}, amostra(L"000000"));
    item(cores, em(L"White", L"Branco", L"Blanco"), {L"o=cor\ncor=FFFFFF"}, amostra(L"FFFFFF"));
    for (const auto& c : p.cores) item(cores, L"#" + c, {L"o=cor\ncor=" + c}, amostra(c));
    risco(cores);
    item(cores, em(L"Choose Color...", L"Escolher cor...", L"Elegir color..."), {L"o=cor", kCor});
    pasta(criar, em(L"Solid Color", L"Cor sólida", L"Color sólido"), cores);
    item(criar, em(L"Text", L"Texto", L"Texto"), {L"o=texto"});
    risco(criar);
    item(seq, em(L"Same as This One", L"Igual a esta", L"Igual a esta"), {L"o=sequencia", kNome});
    item(seq, em(L"Vertical, 1080 x 1920", L"Vertical, 1080 x 1920", L"Vertical, 1080 x 1920"), {L"o=sequencia\nw=1080\nh=1920", kNome});
    item(seq, em(L"Horizontal, 1920 x 1080", L"Horizontal, 1920 x 1080", L"Horizontal, 1920 x 1080"), {L"o=sequencia\nw=1920\nh=1080", kNome});
    item(seq, em(L"Square, 1080 x 1080", L"Quadrada, 1080 x 1080", L"Cuadrada, 1080 x 1080"), {L"o=sequencia\nw=1080\nh=1080", kNome});
    pasta(criar, em(L"New Sequence", L"Nova sequência", L"Nueva secuencia"), seq);

    item(importar, em(L"Paste What You Copied", L"Colar o que foi copiado", L"Pegar lo copiado"), {L"", kColar}, nullptr, !copiado::temDeFora());
    for (const Baixado& b : bs) item(baix, rotulo(b.nome), {L"o=arquivos\nf=" + b.caminho}, b.figura);
    pasta(importar, em(L"Recent Downloads", L"Últimos baixados", L"Últimas descargas"), baix);
    for (const auto& u : p.usados) item(usados, rotulo(u.nome), {L"o=item\nid=" + u.valor + L"\nnome=" + u.nome});
    pasta(importar, em(L"Recently Used", L"Últimos usados", L"Últimos usados"), usados);
    item(importar, em(L"File From This PC...", L"Arquivo do PC...", L"Archivo del PC..."), {L"o=arquivos", kArquivo});
    item(importar, em(L"Copied Link, in PrimeDrop", L"Link copiado, no PrimeDrop", L"Enlace copiado, en PrimeDrop"), {L"o=link"}, nullptr, !temLink());
    return {criar, importar};
}

std::wstring escolherArquivos(HWND dono) {
    std::vector<wchar_t> b(32768, 0);
    std::wstring filtro = fala::em(L"Media", L"Mídia", L"Medios");
    filtro.push_back(0);
    filtro += L"*.mp4;*.mov;*.mkv;*.avi;*.webm;*.mxf;*.m4v;*.mpg;*.wmv;*.png;*.jpg;*.jpeg;*.jfif;*.gif;*.bmp;*.tif;*.tiff;*.psd;*.ai;*.webp;*.heic;*.wav;*.mp3;*.m4a;*.aac;*.flac;*.ogg;*.aif;*.aiff";
    filtro.push_back(0);
    OPENFILENAMEW o = {};
    o.lStructSize = sizeof o;
    o.hwndOwner = GetAncestor(dono, GA_ROOT);
    o.lpstrFilter = filtro.c_str();
    o.lpstrFile = b.data();
    o.nMaxFile = (DWORD)b.size();
    o.Flags = OFN_ALLOWMULTISELECT | OFN_EXPLORER | OFN_FILEMUSTEXIST | OFN_NOCHANGEDIR;
    if (!GetOpenFileNameW(&o)) return L"";
    // Um só: o caminho inteiro. Vários: a pasta, e depois cada nome.
    const std::wstring d = b.data();
    std::wstring r;
    const wchar_t* p = b.data() + d.size() + 1;
    if (!*p) return L"\nf=" + d;
    for (; *p; p += wcslen(p) + 1) r += L"\nf=" + d + (d.back() == L'\\' ? L"" : L"\\") + p;
    return r;
}
std::wstring escolherCor(HWND dono) {
    const std::vector<std::wstring> ultimas = g_ultimas;
    POINT onde{};  // diz em qual monitor abrir
    GetCursorPos(&onde);
    // No preto a área de cor não diria nada: começa na última cor usada, ou numa viva.
    const std::wstring c = cor::escolher(dono, onde, ultimas.empty() ? RGB(224, 32, 32) : cor::deTexto(ultimas[0]), ultimas, achar::escala(dono), g_fim);
    return c.empty() ? c : L"\ncor=" + c;
}
// A sugestão diz o tamanho, que é o que muda de uma para a outra.
std::wstring escolherNome(HWND dono, const std::wstring& pedido) {
    std::wstring s = fala::em(L"Sequence", L"Sequência", L"Secuencia");
    if (const size_t w = pedido.find(L"\nw="), h = pedido.find(L"\nh="); w != std::wstring::npos && h != std::wstring::npos) s += L" " + pedido.substr(w + 3, h - w - 3) + L"x" + pedido.substr(h + 3);
    POINT onde{};
    GetCursorPos(&onde);
    const std::wstring n = nome::perguntar(dono, onde, s, achar::escala(dono), g_fim);
    return n.empty() ? n : L"\nnome=" + n;
}
std::wstring (*perguntarNome)(HWND, const std::wstring&) = escolherNome;  // o teste põe a dele
// Uma imagem 4K leva uns décimos de segundo para virar arquivo: fora da thread da tela.
struct Colar { copiado::Copiado c; std::wstring onde; };
DWORD WINAPI colar(void* p) {
    {
        std::unique_ptr<Colar> x((Colar*)p);
        std::wstring fs;
        if (!x->c.arquivos.empty()) {
            for (size_t i = 0, f; (f = x->c.arquivos.find(L'\n', i)) != std::wstring::npos; i = f + 1) fs += L"\nf=" + x->c.arquivos.substr(i, f - i);
            pedir(L"o=arquivos" + fs + x->onde);
        } else {
            const std::wstring f = dados() + L"\\colado-" + numero() + L".png";
            CreateDirectoryW(dados().c_str(), nullptr);
            const bool ok = x->c.png.empty() ? copiado::salvarDib(x->c.dib, x->c.alfa, f) : gravar(f, x->c.png.data(), x->c.png.size());
            pedir(ok ? L"o=imagem\nf=" + f + x->onde : L"o=falhou");
        }
    }
    g_emVoo--;
    return 0;
}
// Gráficos > Nova camada > Texto, o Ctrl+T do Premiere. O agente leva a agulha até o lugar, pede com um arquivo vazio, e nós mandamos.
constexpr UINT kTexto = 21801;
struct { HWND h = nullptr; int vezes = 0; } g_texto;
void CALLBACK textoPronto(HWND, UINT, UINT_PTR id, DWORD) {
    const std::wstring f = dados() + L"\\inserir-" + std::to_wstring(GetCurrentProcessId()) + L"-texto.fazer";
    const bool pediu = GetFileAttributesW(f.c_str()) != INVALID_FILE_ATTRIBUTES;
    if (!pediu && !g_fim && ++g_texto.vezes < 400) return;
    KillTimer(nullptr, id);
    HWND h = GetAncestor(g_texto.h, GA_ROOT);
    while (h && !GetMenu(h)) h = GetWindow(h, GW_OWNER);  // painel solto: o menu é o da janela principal
    if (pediu && !g_fim && h && IsWindowEnabled(h) && GetMenuState(GetMenu(h), kTexto, MF_BYCOMMAND) != (UINT)-1 && DeleteFileW(f.c_str())) PostMessageW(h, WM_COMMAND, kTexto, 0);
    g_emVoo--;
}
void fazer(UINT id, HWND dono, const Lugar& l) {
    if (id < kPrimeiro || id - kPrimeiro >= g_acoes.size()) return;
    const Acao a = g_acoes[id - kPrimeiro];
    std::wstring onde = L"\nquadro=" + std::to_wstring((long long)l.quadro) + L"\nfolga=" + std::to_wstring((long long)l.folga);
    if (l.temFaixa) onde += L"\nfaixa=" + std::to_wstring(l.faixa);
    if (a.que == kColar) {
        auto* c = new Colar{copiado::ler(dono), onde};
        if (!c->c.tem()) { delete c; pedir(L"o=falhou"); return; }
        g_emVoo++;
        if (HANDLE t = CreateThread(nullptr, 0, colar, c, 0, nullptr)) CloseHandle(t); else colar(c);
        return;
    }
    const std::wstring mais = a.que == kArquivo ? escolherArquivos(dono) : a.que == kCor ? escolherCor(dono) : a.que == kNome ? perguntarNome(dono, a.pedido) : L"";
    if (a.que && mais.empty()) return;  // desistiu
    pedir(a.pedido + mais + onde);
    if (a.pedido != L"o=texto") return;
    g_texto = {dono, 0};
    g_emVoo++;
    if (!SetTimer(nullptr, 0, 25, textoPronto)) g_emVoo--;
}

// ------------------------------------------------------------------ o clique

// Do aperto até o menu: tudo na thread da tela.
struct Clique { HWND h = nullptr; POINT p{}; bool vale = false, abriu = false; } g_clique;
bool g_nosso = false;  // o menu aberto é o que nós abrimos

// O menu do espaço vazio: curto, e com o "Excluir com ondulação". O do clipe também o tem, mas é comprido.
bool ehDoVazio(HMENU m) {
    const int n = GetMenuItemCount(m);
    if (n < 1 || n > 8) return false;
    for (int i = 0; i < n; i++) if (GetMenuItemID(m, i) == kExcluir) return true;
    return false;
}
template <typename F>
BOOL mostrar(HMENU menu, UINT flags, HWND dono, F original) {
    if (g_nosso || !g_clique.vale || g_fim) return original(flags);
    g_clique.abriu = true;
    g_clique.vale = false;
    MENUINFO info = {sizeof(info), MIM_STYLE, 0, 0, nullptr, 0, 0};
    GetMenuInfo(menu, &info);
    const bool devolve = flags & TPM_RETURNCMD;
    if (!ehDoVazio(menu) || (!devolve && ((info.dwStyle & MNS_NOTIFYBYPOS) || (flags & TPM_NONOTIFY)))) return original(flags);
    const Pronto p = lerPronto();
    const Lugar l = medir(g_clique.h, g_clique.p, p.cena, p.tem);
    // Numa faixa que não se lê (legenda), um menu com mais itens é de outra coisa.
    if (!l.timeline || (!l.temFaixa && GetMenuItemCount(menu) > 1)) return original(flags);
    const int antes = GetMenuItemCount(menu);
    const auto nossos = montar(p, baixados());
    risco(menu);
    pasta(menu, fala::em(L"Create Here", L"Criar aqui", L"Crear aquí"), nossos[0]);
    pasta(menu, fala::em(L"Import Here", L"Importar aqui", L"Importar aquí"), nossos[1]);
    SetLastError(0);
    const BOOL escolhido = original(flags | TPM_RETURNCMD);
    const DWORD erro = GetLastError();
    while (GetMenuItemCount(menu) > antes) if (!DeleteMenu(menu, antes, MF_BYPOSITION)) break;  // leva as pastas junto
    if ((UINT)escolhido >= kPrimeiro && (UINT)escolhido <= kUltimo) {
        fazer((UINT)escolhido, dono, l);
        return devolve ? 0 : TRUE;
    }
    if (!devolve) {
        if (escolhido) PostMessageW(dono, WM_COMMAND, (WPARAM)(UINT)escolhido, 0);
        return escolhido || !erro ? TRUE : FALSE;
    }
    SetLastError(erro);
    return escolhido;
}
decltype(&TrackPopupMenu) TrackPopupMenu_Original;
decltype(&TrackPopupMenuEx) TrackPopupMenuEx_Original;
BOOL WINAPI TrackPopupMenu_Hook(HMENU m, UINT f, int x, int y, int r, HWND h, const RECT* p) {
    EmVoo v;
    return mostrar(m, f, h, [&](UINT g) { return TrackPopupMenu_Original(m, g, x, y, r, h, p); });
}
BOOL WINAPI TrackPopupMenuEx_Hook(HMENU m, UINT f, int x, int y, HWND h, LPTPMPARAMS p) {
    EmVoo v;
    return mostrar(m, f, h, [&](UINT g) { return TrackPopupMenuEx_Original(m, g, x, y, h, p); });
}
UINT abrirMenu(HMENU m, POINT p, HWND h) { return (UINT)TrackPopupMenuEx(m, TPM_RETURNCMD | TPM_RIGHTBUTTON, p.x, p.y, h, nullptr); }
UINT (*abrir)(HMENU, POINT, HWND) = abrirMenu;  // o teste põe o dele

// O Premiere não abriu nada: depois do último clipe, ou numa faixa vazia.
void sozinho() {
    const Clique c = g_clique;
    g_clique.vale = false;
    if (!c.vale || c.abriu || g_fim || !IsWindow(c.h)) return;
    const Pronto p = lerPronto();
    const Lugar l = medir(c.h, c.p, p.cena, p.tem);
    if (!p.tem || !l.timeline || !l.temFaixa) return;
    const auto nossos = montar(p, baixados());
    HMENU m = CreatePopupMenu();
    pasta(m, fala::em(L"Create Here", L"Criar aqui", L"Crear aquí"), nossos[0]);
    pasta(m, fala::em(L"Import Here", L"Importar aqui", L"Importar aquí"), nossos[1]);
    POINT t = c.p;
    ClientToScreen(c.h, &t);
    g_nosso = true;
    const UINT id = abrir(m, t, c.h);
    g_nosso = false;
    DestroyMenu(m);
    fazer(id, c.h, l);
}
void CALLBACK depois(HWND, UINT, UINT_PTR id, DWORD) {
    KillTimer(nullptr, id);
    sozinho();
    g_emVoo--;
}
using Entrega = LRESULT(WINAPI*)(const MSG*);
LRESULT despachar(const MSG* m, Entrega f) {
    if (!m || g_fim || (m->message != WM_RBUTTONDOWN && m->message != WM_RBUTTONUP && m->message != WM_LBUTTONDOWN)) return f(m);
    const MSG c = *m;
    if (c.message == WM_RBUTTONDOWN) {
        g_clique = {c.hwnd, {GET_X_LPARAM(c.lParam), GET_Y_LPARAM(c.lParam)}};
        g_clique.vale = achar::ehPainel(c.hwnd) && achar::ehTimeline(c.hwnd, true) && achar::g_tl.dentro(g_clique.p);
        if (g_clique.vale) preparar(achar::g_tl.e);
        return f(m);
    }
    if (c.message == WM_LBUTTONDOWN) { g_clique.vale = false; return f(m); }
    const LRESULT r = f(m);
    // Um instante de espera: o menu do Premiere pode vir numa mensagem seguinte.
    if (g_clique.vale && !g_clique.abriu && g_clique.h == c.hwnd) { g_emVoo++; if (!SetTimer(nullptr, 0, 60, depois)) g_emVoo--; }
    return r;
}
decltype(&DispatchMessageW) DispatchMessageW_Original;
decltype(&DispatchMessageA) DispatchMessageA_Original;
LRESULT WINAPI DispatchMessageW_Hook(const MSG* m) { EmVoo v; return despachar(m, DispatchMessageW_Original); }
LRESULT WINAPI DispatchMessageA_Hook(const MSG* m) { EmVoo v; return despachar(m, DispatchMessageA_Original); }

}  // namespace

BOOL Wh_ModInit() {
#define LIGAR(f) WindhawkUtils::SetFunctionHook(f, f##_Hook, &f##_Original)
    return LIGAR(TrackPopupMenu) && LIGAR(TrackPopupMenuEx) && LIGAR(DispatchMessageW) && LIGAR(DispatchMessageA);
}
void Wh_ModBeforeUninit() { g_fim = true; }
void Wh_ModUninit() {
    for (int i = 0; i < 200 && g_emVoo; i++) Sleep(10);
    if (g_emVoo) {
        // Um menu ou uma janela de escolha ainda está aberta: a DLL fica até o Premiere fechar.
        HMODULE eu;
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, (LPCWSTR)(void*)&DispatchMessageW_Hook, &eu);
        return;
    }
    Sleep(50);
    for (auto& [k, h] : g_figuras) DeleteObject(h);
    g_figuras.clear();
    soltarAmostras();
}
