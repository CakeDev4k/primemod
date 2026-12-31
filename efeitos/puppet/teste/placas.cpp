// Os kernels contra a CPU, em cada placa e API desta máquina, e o tempo de cada um.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <d3d12.h>
#include <dxgi1_4.h>
#include <wrl/client.h>
#include <chrono>
#include <cstdio>
#include <cstring>
#include "../src/gpu.h"
#include "../src/gpu_api.h"
#include "cena.h"
using namespace gpuapi;
using Microsoft::WRL::ComPtr;
static int g_ruim = 0;
static double agora() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
struct Mem { void* p; ComPtr<ID3D12Resource> r; };
struct Maquina { // subir, baixar e criar memória na placa, para o teste
  pupgpu::Placa pl; ComPtr<ID3D12Device> d; ComPtr<ID3D12CommandQueue> q;
  ComPtr<ID3D12Resource> buf(D3D12_HEAP_TYPE t, size_t n) {
    D3D12_HEAP_PROPERTIES h = {}; h.Type = t; D3D12_RESOURCE_DESC r = {}; r.Dimension = D3D12_RESOURCE_DIMENSION_BUFFER; r.Width = n; r.Height = 1; r.DepthOrArraySize = 1; r.MipLevels = 1; r.SampleDesc.Count = 1; r.Layout = D3D12_TEXTURE_LAYOUT_ROW_MAJOR;
    if (t == D3D12_HEAP_TYPE_DEFAULT) r.Flags = D3D12_RESOURCE_FLAG_ALLOW_UNORDERED_ACCESS;
    ComPtr<ID3D12Resource> o; d->CreateCommittedResource(&h, D3D12_HEAP_FLAG_NONE, &r, t == D3D12_HEAP_TYPE_UPLOAD ? D3D12_RESOURCE_STATE_GENERIC_READ : t == D3D12_HEAP_TYPE_READBACK ? D3D12_RESOURCE_STATE_COPY_DEST : D3D12_RESOURCE_STATE_COMMON, nullptr, IID_PPV_ARGS(&o)); return o;
  }
  void copia(ID3D12Resource* a, ID3D12Resource* b, size_t n) {
    ComPtr<ID3D12CommandAllocator> al; ComPtr<ID3D12GraphicsCommandList> l; ComPtr<ID3D12Fence> f;
    d->CreateCommandAllocator(D3D12_COMMAND_LIST_TYPE_COMPUTE, IID_PPV_ARGS(&al)); d->CreateCommandList(0, D3D12_COMMAND_LIST_TYPE_COMPUTE, al.Get(), nullptr, IID_PPV_ARGS(&l)); d->CreateFence(0, D3D12_FENCE_FLAG_NONE, IID_PPV_ARGS(&f));
    l->CopyBufferRegion(a, 0, b, 0, n); l->Close(); ID3D12CommandList* v[] = {l.Get()}; q->ExecuteCommandLists(1, v); q->Signal(f.Get(), 1); while (f->GetCompletedValue() < 1) Sleep(0);
  }
  Mem nova(size_t n) {
    Mem m{}; const Cuda& cu = cuda(); cl_int e;
    if (pl.api == pupgpu::Api::Cuda) { CUdeviceptr p; cu.MemAlloc(&p, n); m.p = reinterpret_cast<void*>(p); }
    else if (pl.api == pupgpu::Api::OpenCL) m.p = opencl().CreateBuffer(static_cast<cl_context>(pl.contexto), CL_MEM_READ_WRITE, n, nullptr, &e);
    else { m.r = buf(D3D12_HEAP_TYPE_DEFAULT, n); m.p = m.r.Get(); }
    return m;
  }
  void sobe(Mem& m, const void* v, size_t n) {
    if (pl.api == pupgpu::Api::Cuda) cuda().MemcpyHtoD(reinterpret_cast<CUdeviceptr>(m.p), v, n);
    else if (pl.api == pupgpu::Api::OpenCL) opencl().EnqueueWriteBuffer(static_cast<cl_command_queue>(pl.fila), static_cast<cl_mem>(m.p), 1, 0, n, v, 0, nullptr, nullptr);
    else { auto u = buf(D3D12_HEAP_TYPE_UPLOAD, n); void* p; u->Map(0, nullptr, &p); memcpy(p, v, n); u->Unmap(0, nullptr); copia(m.r.Get(), u.Get(), n); }
  }
  void desce(Mem& m, void* v, size_t n) {
    if (pl.api == pupgpu::Api::Cuda) cuda().MemcpyDtoH(v, reinterpret_cast<CUdeviceptr>(m.p), n);
    else if (pl.api == pupgpu::Api::OpenCL) opencl().EnqueueReadBuffer(static_cast<cl_command_queue>(pl.fila), static_cast<cl_mem>(m.p), 1, 0, n, v, 0, nullptr, nullptr);
    else { auto u = buf(D3D12_HEAP_TYPE_READBACK, n); copia(u.Get(), m.r.Get(), n); void* p; u->Map(0, nullptr, &p); memcpy(v, p, n); u->Unmap(0, nullptr); }
  }
};
static uint16_t paraMeia(float v) { __m128i h = _mm_setzero_si128(); (void)h; // só valores 0..1 aqui
  if (v <= 0) return 0; int e; float m = std::frexp(v, &e); int ex = e + 14; if (ex <= 0) return uint16_t(std::lrint(v * 16777216.f)); int r = int(std::lrint((m * 2 - 1) * 1024)); return uint16_t((ex << 10) + r); }
static float deMeia(uint16_t h) { const int e = h >> 10 & 31, m = h & 1023; const float v = e ? std::ldexp(1.f + m / 1024.f, e - 15) : std::ldexp(float(m), -24); return h >> 15 ? -v : v; }

static void provar(Maquina& M, const char* nome, int w, int h) {
  using namespace pup;
  Cena in = boneco(w, h);
  const int fw = w + 200, fh = h + 100, ox = -60, oy = -40; // saída maior que a entrada, fora do canto
  Cena cpu{fw, fh, std::vector<float>(size_t(fw) * fh * 4)}, gpu = cpu;
  Quadro qi = quadro(in), qo = quadro(cpu);
  const float e = h / 1080.f, o = w / 2.f - 960 * e;
  Pinos p; p.n = 5;
  const float r[5][4] = {{620, 520, 640, 180}, {1300, 520, 1180, 720}, {860, 1000, 760, 930}, {1060, 1000, 1060, 1000}, {960, 230, 1010, 240}};
  for (int i = 0; i < 5; ++i) p.v[i] = {r[i][0] * e + o, r[i][1] * e, r[i][2] * e + o, r[i][3] * e};
  Silhueta sc, sg; lerSilhueta(qi, sc);
  auto m = Malha::criar(sc, p, 40);
  std::vector<float> x, y; m->pose(p, x, y);
  Desenho d; d.montar(*m, x, y, fw, fh, ox, oy); desenhar(d, qi, qo);
  for (int meia = 0; meia < 2; ++meia) {
    const size_t bpp = meia ? 8 : 16, passo = size_t(w) + 32, ni = passo * h * bpp, no = size_t(fw) * fh * bpp;
    std::vector<uint8_t> a(ni), b(no);
    for (int yy = 0; yy < h; ++yy) for (int xx = 0; xx < w * 4; ++xx) { const float v = in.p[size_t(yy) * w * 4 + xx]; uint8_t* t = &a[(yy * passo) * bpp + xx * (bpp / 4)]; if (meia) { uint16_t k = paraMeia(v); memcpy(t, &k, 2); } else memcpy(t, &v, 4); }
    Mem mi = M.nova(ni), mo = M.nova(no); M.sobe(mi, a.data(), ni);
    PupArgs g = pupgpu::argumentos(w, h, int(passo), meia != 0); g.dstPitch = fw;
    bool ok = pupgpu::carregar(M.pl) && pupgpu::lerSilhueta(M.pl, g, mi.p, sg) && pupgpu::desenhar(M.pl, g, d, mi.p, mo.p);
    M.desce(mo, b.data(), no);
    int difs = 0; for (size_t i = 0; i < sc.tem.size(); ++i) difs += sc.tem[i] != sg.tem[i];
    float pior = 0; int fora = 0;
    for (size_t i = 0; i < size_t(fw) * fh; ++i) { float q[4]; if (meia) { uint16_t k[4]; memcpy(k, &b[i * 8], 8); for (int c = 0; c < 4; ++c) q[c] = deMeia(k[c]); } else memcpy(q, &b[i * 16], 16);
      const float* c0 = &cpu.p[i * 4]; float dd = 0; for (int c = 0; c < 4; ++c) dd = std::max(dd, std::fabs(q[c] * (c < 3 ? q[3] : 1) - c0[c] * (c < 3 ? c0[3] : 1))); pior = std::max(pior, dd); fora += dd > 1.5f / 255; }
    double ts = 1e9, td = 1e9;
    for (int k = 0; k < 40; ++k) { double t = agora(); pupgpu::lerSilhueta(M.pl, g, mi.p, sg); ts = std::min(ts, agora() - t); t = agora(); pupgpu::desenhar(M.pl, g, d, mi.p, mo.p); pupgpu::esperar(M.pl); td = std::min(td, agora() - t); }
    ok = ok && difs == 0 && fora <= 4; // um pixel bem na linha entre dois triângulos pode cair do outro lado
    printf("%s %-34s %dx%d %s: pior %.4f, %d fora, silhueta %.3f ms, desenho %.3f ms\n", ok ? "ok    " : "FALHOU", nome, w, h, meia ? "16f" : "32f", pior, fora, ts, td);
    g_ruim += !ok;
  }
}
int main() {
  int n = 0;
  const Cuda& cu = cuda();
  if (cu.ok && cu.Init(0) == CUDA_SUCCESS) { CUdevice d; CUcontext c; char nome[128] = {}; if (cu.DeviceGet(&d, 0) == CUDA_SUCCESS && cu.CtxCreate(&c, 0, d) == CUDA_SUCCESS) { cu.DeviceGetName(nome, 128, d); Maquina m; m.pl = {pupgpu::Api::Cuda, c, nullptr, nullptr}; provar(m, (std::string("CUDA ") + nome).c_str(), 1920, 1080); provar(m, "CUDA", 3840, 2160); ++n; } }
  const OpenCL& cl = opencl();
  if (cl.ok) { cl_platform_id ps[8]; cl_uint np = 0; cl.GetPlatformIDs(8, ps, &np); for (cl_uint i = 0; i < np; ++i) { cl_device_id ds[4]; cl_uint nd = 0; if (cl.GetDeviceIDs(ps[i], CL_DEVICE_TYPE_GPU, 4, ds, &nd) != CL_SUCCESS) continue; for (cl_uint k = 0; k < nd && k < 4; ++k) { char nome[128] = {}; cl.GetDeviceInfo(ds[k], CL_DEVICE_NAME, 128, nome, nullptr); cl_int e; cl_context c = cl.CreateContext(nullptr, 1, &ds[k], nullptr, nullptr, &e); Maquina m; m.pl = {pupgpu::Api::OpenCL, c, ds[k], cl.CreateCommandQueue(c, ds[k], 0, &e)}; provar(m, (std::string("OpenCL ") + nome).c_str(), 1920, 1080); ++n; } } }
  ComPtr<IDXGIFactory4> f; CreateDXGIFactory1(IID_PPV_ARGS(&f)); ComPtr<IDXGIAdapter1> ad;
  for (UINT i = 0; f && f->EnumAdapters1(i, &ad) == S_OK; ++i) { DXGI_ADAPTER_DESC1 ds; ad->GetDesc1(&ds); if (ds.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) continue; Maquina m; if (FAILED(D3D12CreateDevice(ad.Get(), D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(&m.d)))) continue; D3D12_COMMAND_QUEUE_DESC q = {}; q.Type = D3D12_COMMAND_LIST_TYPE_COMPUTE; m.d->CreateCommandQueue(&q, IID_PPV_ARGS(&m.q)); m.pl = {pupgpu::Api::DirectX, nullptr, m.d.Get(), m.q.Get()}; char nome[160]; snprintf(nome, 160, "DX12 %ls", ds.Description); provar(m, nome, 1920, 1080); ++n; pupgpu::soltar(); }
  if (!n) printf("sem placa: nada a conferir\n");
  pup::encerrar(); fflush(stdout); ExitProcess(UINT(g_ruim)); // os drivers se enrolam na saída normal
}
