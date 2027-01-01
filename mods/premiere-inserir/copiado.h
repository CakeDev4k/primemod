// A imagem ou os arquivos que a pessoa copiou fora do Premiere. Cópia do que o Colar arquivos usa (premiere-colar-arquivos/mod.cpp):
// mudou lá, mude aqui. O teste confere.
#pragma once
#include <windows.h>
#include <shellapi.h>
#include <gdiplus.h>
#include <string>
#include <vector>
namespace copiado {
using Bytes = std::vector<BYTE>;
struct Copiado {
    std::wstring arquivos;  // um por linha
    Bytes png, dib;
    bool alfa = false;      // o dib traz transparência
    bool tem() const { return !arquivos.empty() || !png.empty() || !dib.empty(); }
};
UINT formatoPng() { static const UINT f = RegisterClipboardFormatW(L"PNG"); return f; }
bool temDeFora() {
    if (!IsClipboardFormatAvailable(CF_HDROP) && !IsClipboardFormatAvailable(formatoPng()) && !IsClipboardFormatAvailable(CF_DIB)) return false;
    // O que o próprio Premiere copiou é ele quem cola.
    DWORD pid = 0;
    if (HWND dono = GetClipboardOwner()) GetWindowThreadProcessId(dono, &pid);
    return pid != GetCurrentProcessId();
}
Bytes copiar(UINT formato) {
    HANDLE h = GetClipboardData(formato);
    const size_t n = h ? GlobalSize(h) : 0;
    const BYTE* p = n && n < (1u << 30) ? (const BYTE*)GlobalLock(h) : nullptr;
    if (!p) return {};
    Bytes r(p, p + n);
    GlobalUnlock(h);
    return r;
}

struct Dib {
    int w = 0, h = 0;
    bool deCima = false;  // a primeira linha é a de cima
    size_t pontos = 0;    // onde eles começam
    const BITMAPINFO* info = nullptr;
};
bool abrirDib(const Bytes& b, Dib& d) {
    if (b.size() < sizeof(BITMAPINFOHEADER)) return false;
    d.info = (const BITMAPINFO*)b.data();
    const BITMAPINFOHEADER& c = d.info->bmiHeader;
    if (c.biSize < sizeof(BITMAPINFOHEADER) || c.biSize > b.size() || c.biWidth <= 0 || !c.biHeight || c.biWidth > 32767 || c.biHeight > 32767 || c.biHeight < -32767) return false;
    if (c.biCompression != BI_RGB && c.biCompression != BI_BITFIELDS) return false;
    d.w = c.biWidth; d.h = abs(c.biHeight); d.deCima = c.biHeight < 0;
    const size_t cores = c.biClrUsed ? c.biClrUsed : c.biBitCount <= 8 ? (size_t)1 << c.biBitCount : 0, linha = ((size_t)d.w * c.biBitCount + 31) / 32 * 4, cheio = linha * d.h;
    if (cores > 256 && c.biBitCount <= 8) return false;
    d.pontos = c.biSize + cores * 4 + (c.biCompression == BI_BITFIELDS && c.biSize == sizeof(BITMAPINFOHEADER) ? 12 : 0);
    // Alguns programas repetem as máscaras depois do cabeçalho grande.
    if (c.biCompression == BI_BITFIELDS && c.biSize > sizeof(BITMAPINFOHEADER) && b.size() == d.pontos + 12 + cheio) d.pontos += 12;
    return cheio && d.pontos + cheio <= b.size();
}
// Só o cabeçalho V5 diz que há transparência. Toda zerada quer dizer que o programa não a preencheu.
bool comAlfa(const Bytes& b) {
    Dib d;
    if (b.size() < sizeof(BITMAPV5HEADER) || !abrirDib(b, d) || d.info->bmiHeader.biSize < sizeof(BITMAPV5HEADER) || d.info->bmiHeader.biBitCount != 32) return false;
    const BITMAPV5HEADER& c = *(const BITMAPV5HEADER*)b.data();
    if (c.bV5AlphaMask != 0xff000000 || (c.bV5Compression == BI_BITFIELDS && (c.bV5RedMask != 0xff0000 || c.bV5GreenMask != 0xff00 || c.bV5BlueMask != 0xff))) return false;
    for (size_t i = d.pontos + 3, fim = d.pontos + (size_t)d.w * d.h * 4; i < fim; i += 4) if (b[i]) return true;
    return false;
}

Copiado ler(HWND dono) {
    Copiado r;
    bool abriu = false;
    // Quem acabou de copiar, ou um histórico de cópias, pode estar com ela aberta.
    for (int i = 0; i < 10 && !(abriu = OpenClipboard(dono)); i++) Sleep(10);
    if (!abriu) return r;
    // Arquivo antes da imagem: alguns programas põem os dois, e o arquivo é o original.
    if (HDROP h = (HDROP)GetClipboardData(CF_HDROP)) {
        const UINT n = DragQueryFileW(h, 0xffffffff, nullptr, 0);
        for (UINT i = 0; i < n && i < 500; i++) {
            std::wstring f(DragQueryFileW(h, i, nullptr, 0), 0);
            DragQueryFileW(h, i, f.data(), (UINT)f.size() + 1);
            if (!f.empty()) r.arquivos += f + L"\n";
        }
    }
    if (r.arquivos.empty()) {
        r.png = copiar(formatoPng());
        if (r.png.size() < 33 || memcmp(r.png.data(), "\x89PNG\r\n\x1a\n", 8)) r.png.clear();
    }
    if (!r.tem()) {
        r.dib = copiar(CF_DIBV5);
        r.alfa = comAlfa(r.dib);
        if (!r.alfa) r.dib = copiar(CF_DIB);
        Dib d;
        if (!abrirDib(r.dib, d)) r.dib.clear();
    }
    CloseClipboard();
    return r;
}

// ------------------------------------------------------------------ imagem em arquivo

bool salvarDib(const Bytes& b, bool alfa, const std::wstring& arquivo) {
    using namespace Gdiplus;
    Dib d;
    if (!abrirDib(b, d)) return false;
    ULONG_PTR gdi = 0;
    GdiplusStartupInput entrada;
    if (GdiplusStartup(&gdi, &entrada, nullptr) != Ok) return false;
    const CLSID png = {0x557cf406, 0x1a04, 0x11d3, {0x9a, 0x73, 0x00, 0x00, 0xf8, 0x1e, 0xf3, 0x2e}};
    bool ok = false;
    if (alfa) {
        const int linha = d.w * 4;
        BYTE* p = (BYTE*)b.data() + d.pontos;
        Bitmap m(d.w, d.h, d.deCima ? linha : -linha, PixelFormat32bppARGB, d.deCima ? p : p + (size_t)linha * (d.h - 1));
        ok = m.Save(arquivo.c_str(), &png, nullptr) == Ok;
    } else {
        // O Windows entende todo tipo de dib; a GDI+, não.
        BITMAPINFO bi{};
        bi.bmiHeader = {sizeof(BITMAPINFOHEADER), d.w, -d.h, 1, 32, BI_RGB};
        void* p = nullptr;
        HDC dc = CreateCompatibleDC(nullptr);
        if (HBITMAP h = CreateDIBSection(dc, &bi, DIB_RGB_COLORS, &p, nullptr, 0)) {
            HGDIOBJ v = SelectObject(dc, h);
            const bool foi = StretchDIBits(dc, 0, 0, d.w, d.h, 0, 0, d.w, d.h, b.data() + d.pontos, d.info, DIB_RGB_COLORS, SRCCOPY) > 0;
            GdiFlush();
            if (foi) { Bitmap m(d.w, d.h, d.w * 4, PixelFormat32bppRGB, (BYTE*)p); ok = m.Save(arquivo.c_str(), &png, nullptr) == Ok; }
            SelectObject(dc, v);
            DeleteObject(h);
        }
        DeleteDC(dc);
    }
    GdiplusShutdown(gdi);
    if (!ok) DeleteFileW(arquivo.c_str());
    return ok;
}
}  // namespace copiado
