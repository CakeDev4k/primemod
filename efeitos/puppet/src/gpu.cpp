#include "gpu.h"

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <d3d12.h>
#include <wrl/client.h>

#include <algorithm>
#include <cstring>
#include <map>
#include <memory>
#include <mutex>
#include <vector>

#include "gpu_api.h"
#include "kernels_gen.h"

namespace pupgpu {
namespace {
using namespace gpuapi;
static_assert(sizeof(PupArgs) == PUP_NARGS * 4, "PupArgs mudou: acerte PUP_NARGS e puppet.hlsl");
enum { SO_CARREGAR = -1, DEFORMA, SILHUETA };
const char* const kNomes[2] = {"PupDeforma", "PupSilhueta"};
// Falta de memória é à parte: passa, e o Premiere pode soltar a dele.
enum Fim { CERTO, FALHOU, SEM_MEMORIA };
Fim fim(CUresult r) { return r == CUDA_SUCCESS ? CERTO : r == 2 ? SEM_MEMORIA : FALHOU; }
Fim fimCL(cl_int r) { return r == CL_SUCCESS ? CERTO : r <= -4 && r >= -6 ? SEM_MEMORIA : FALHOU; } // do objeto, dos recursos, do host
Fim fimDX(HRESULT r) { return SUCCEEDED(r) ? CERTO : r == E_OUTOFMEMORY ? SEM_MEMORIA : FALHOU; }
unsigned grupos(int n) { return (unsigned(n) + PUP_BLOCO - 1) / PUP_BLOCO; }

// ------------------------------------------------------------------ CUDA
// Memória emprestada na placa. O kernel ainda está na fila quando a função volta, então cada pedaço leva um
// evento e só é reusado depois que ele passa.
struct Pedaco { CUdeviceptr m = 0; size_t cabe = 0; CUevent fim = nullptr; bool preso = false; };
struct Cu { CUfunction f[2] = {}; Fim kernels = SEM_MEMORIA; std::vector<std::unique_ptr<Pedaco>> memoria; };
std::mutex g_cu;
std::map<CUcontext, Cu> g_cus;

Fim noCuda(const Cuda& cu, CUcontext c, Cu*& o) {
  std::lock_guard<std::mutex> l(g_cu);
  Cu& n = g_cus[c];
  o = &n;
  if (n.kernels != SEM_MEMORIA) return n.kernels; // guarda até a falha: não tenta de novo a cada quadro
  CUmodule m = nullptr;
  n.kernels = fim(cu.ModuleLoadDataEx(&m, kPupPTX, 0, nullptr, nullptr));
  for (int i = 0; i < 2 && n.kernels == CERTO; ++i) n.kernels = fim(cu.ModuleGetFunction(&n.f[i], m, kNomes[i]));
  return n.kernels;
}
Pedaco* pegar(const Cuda& cu, Cu& c, size_t bytes, Fim& r) {
  std::lock_guard<std::mutex> l(g_cu);
  Pedaco* p = nullptr;
  for (auto& q : c.memoria) if (!q->preso && cu.EventQuery(q->fim) == CUDA_SUCCESS && (!p || (p->cabe < bytes && q->cabe > p->cabe))) p = q.get();
  if (!p) {
    auto q = std::make_unique<Pedaco>();
    if ((r = fim(cu.EventCreate(&q->fim, 2 /* sem medir tempo */))) != CERTO) return nullptr;
    c.memoria.push_back(std::move(q));
    p = c.memoria.back().get();
  }
  if (p->cabe < bytes) {
    if (p->m) cu.MemFree(p->m);
    p->m = 0; p->cabe = 0;
    const size_t quer = (bytes + (size_t(256) << 10)) & ~((size_t(64) << 10) - 1);
    if ((r = fim(cu.MemAlloc(&p->m, quer))) != CERTO) { p->m = 0; return nullptr; }
    p->cabe = quer;
  }
  p->preso = true;
  return p;
}
void largar(Pedaco* p) { std::lock_guard<std::mutex> l(g_cu); p->preso = false; }

Fim cuda_(const Placa& pl, int qual, const PupArgs& args, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  const Cuda& cu = cuda();
  CUcontext ctx = static_cast<CUcontext>(pl.contexto), tirado;
  if (!ctx && cu.CtxGetCurrent(&ctx) != CUDA_SUCCESS) return FALHOU;
  if (cu.CtxPushCurrent(ctx) != CUDA_SUCCESS) return FALHOU;
  Cu* c = nullptr;
  Fim r = noCuda(cu, ctx, c);
  CUstream f = static_cast<CUstream>(pl.fila);
  Pedaco* p = r == CERTO && qual != SO_CARREGAR ? pegar(cu, *c, std::max(bytes, nvolta * 4), r) : nullptr;
  if (p) {
    auto vai = [&](CUresult x) { if (r == CERTO) r = fim(x); return r == CERTO; };
    if (bytes) vai(cu.MemcpyHtoDAsync(p->m, dados, bytes, f)); // memória comum: o driver copia antes de voltar
    CUdeviceptr s = reinterpret_cast<CUdeviceptr>(src), d = volta ? p->m : reinterpret_cast<CUdeviceptr>(dst), t = p->m;
    PupArgs a = args;
    void* par[] = {&s, &t, &d, &a};
    if (r == CERTO) vai(cu.LaunchKernel(c->f[qual], grupos(a.outW), grupos(a.outH), 1, PUP_BLOCO, PUP_BLOCO, 1, 0, f, par, nullptr));
    if (volta) { vai(cu.StreamSynchronize(f)); if (r == CERTO) vai(cu.MemcpyDtoH(volta, p->m, nvolta * 4)); }
    cu.EventRecord(p->fim, f);
    largar(p);
  }
  cu.CtxPopCurrent(&tirado);
  return r;
}

// ---------------------------------------------------------------- OpenCL
struct Cl { cl_kernel k[2] = {}; Fim kernels = SEM_MEMORIA; std::mutex m; }; // o cl_kernel guarda os argumentos: um por vez
std::mutex g_cl;
std::map<std::pair<cl_context, cl_device_id>, std::unique_ptr<Cl>> g_cls;
Fim noOpenCL(const OpenCL& cl, cl_context c, cl_device_id d, Cl*& o) {
  std::lock_guard<std::mutex> l(g_cl);
  auto& n = g_cls[{c, d}];
  if (!n) n = std::make_unique<Cl>();
  o = n.get();
  if (n->kernels != SEM_MEMORIA) return n->kernels;
  cl_int e = 0;
  const char* t = kPupCL;
  const size_t tam = std::strlen(t);
  cl_program p = cl.CreateProgramWithSource(c, 1, &t, &tam, &e);
  if (e == CL_SUCCESS) e = cl.BuildProgram(p, 1, &d, "-cl-fp32-correctly-rounded-divide-sqrt", nullptr, nullptr);
  for (int i = 0; i < 2 && e == CL_SUCCESS; ++i) n->k[i] = cl.CreateKernel(p, kNomes[i], &e);
  return n->kernels = fimCL(e);
}
Fim opencl_(const Placa& pl, int qual, const PupArgs& a, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  const OpenCL& cl = opencl();
  cl_context c = static_cast<cl_context>(pl.contexto);
  cl_command_queue f = static_cast<cl_command_queue>(pl.fila);
  Cl* n = nullptr;
  const Fim r = noOpenCL(cl, c, static_cast<cl_device_id>(pl.aparelho), n);
  if (r != CERTO || qual == SO_CARREGAR) return r;
  cl_int e = 0;
  cl_mem t = cl.CreateBuffer(c, CL_MEM_READ_WRITE, std::max<size_t>({bytes, nvolta * 4, 64}), nullptr, &e);
  if (e != CL_SUCCESS) return fimCL(e);
  if (bytes) e = cl.EnqueueWriteBuffer(f, t, 1, 0, bytes, dados, 0, nullptr, nullptr);
  cl_mem s = static_cast<cl_mem>(src), d = volta ? t : static_cast<cl_mem>(dst);
  {
    std::lock_guard<std::mutex> l(n->m);
    cl_kernel k = n->k[qual];
    const size_t local[2] = {PUP_BLOCO, PUP_BLOCO}, total[2] = {size_t(grupos(a.outW)) * PUP_BLOCO, size_t(grupos(a.outH)) * PUP_BLOCO};
    auto vai = [&](cl_int x) { e = x; return e == CL_SUCCESS; };
    (void)(e == CL_SUCCESS && vai(cl.SetKernelArg(k, 0, sizeof s, &s)) && vai(cl.SetKernelArg(k, 1, sizeof t, &t)) && vai(cl.SetKernelArg(k, 2, sizeof d, &d)) && vai(cl.SetKernelArg(k, 3, sizeof a, &a)) &&
           vai(cl.EnqueueNDRangeKernel(f, k, 2, nullptr, total, local, 0, nullptr, nullptr)));
  }
  if (volta && e == CL_SUCCESS) e = cl.EnqueueReadBuffer(f, t, 1, 0, nvolta * 4, volta, 0, nullptr, nullptr);
  cl.ReleaseMemObject(t); // o OpenCL só solta de verdade quando o kernel termina
  return fimCL(e);
}

// ------------------------------------------------------------- DirectX 12
// Nada chama função exportada do d3d12.dll: só métodos dos objetos do Premiere. Cada uso espera a placa
// terminar, como nos exemplos da Adobe; por isso um jogo de objetos por fila basta.
using Microsoft::WRL::ComPtr;
struct Dx {
  ComPtr<ID3D12Device> dev;
  ComPtr<ID3D12CommandQueue> fila;
  ComPtr<ID3D12RootSignature> rs;
  ComPtr<ID3D12PipelineState> pso[2];
  ComPtr<ID3D12CommandAllocator> aloc;
  ComPtr<ID3D12GraphicsCommandList> lista;
  ComPtr<ID3D12Fence> cerca;
  ComPtr<ID3D12Resource> sobe, fica, desce; // CPU -> placa, na placa, placa -> CPU
  UINT64 cabe = 0, vez = 0;
  HANDLE ev = nullptr;
  Fim kernels = FALHOU;
  std::mutex m;
  ~Dx() { if (ev) CloseHandle(ev); }
};
std::mutex g_dx;
auto* g_dxs = new std::map<std::pair<void*, void*>, std::shared_ptr<Dx>>(); // de propósito nunca destruído na saída
Fim recurso(ID3D12Device* d, D3D12_HEAP_TYPE tipo, UINT64 bytes, ComPtr<ID3D12Resource>& r) {
  D3D12_HEAP_PROPERTIES h = {}; h.Type = tipo;
  D3D12_RESOURCE_DESC q = {};
  q.Dimension = D3D12_RESOURCE_DIMENSION_BUFFER; q.Width = bytes; q.Height = 1; q.DepthOrArraySize = 1; q.MipLevels = 1;
  q.SampleDesc.Count = 1; q.Layout = D3D12_TEXTURE_LAYOUT_ROW_MAJOR;
  if (tipo == D3D12_HEAP_TYPE_DEFAULT) q.Flags = D3D12_RESOURCE_FLAG_ALLOW_UNORDERED_ACCESS;
  const D3D12_RESOURCE_STATES e = tipo == D3D12_HEAP_TYPE_UPLOAD ? D3D12_RESOURCE_STATE_GENERIC_READ
      : tipo == D3D12_HEAP_TYPE_READBACK ? D3D12_RESOURCE_STATE_COPY_DEST : D3D12_RESOURCE_STATE_COMMON;
  r.Reset();
  return fimDX(d->CreateCommittedResource(&h, D3D12_HEAP_FLAG_NONE, &q, e, nullptr, IID_PPV_ARGS(&r)));
}
std::shared_ptr<Dx> noDirectX(ID3D12Device* d, ID3D12CommandQueue* q) {
  std::lock_guard<std::mutex> l(g_dx);
  auto& guardado = (*g_dxs)[{d, q}];
  if (guardado) return guardado;
  auto n = std::make_shared<Dx>();
  n->dev = d; n->fila = q;
  const D3D12_COMMAND_LIST_TYPE t = q->GetDesc().Type;
  D3D12_COMPUTE_PIPELINE_STATE_DESC a = {}, b = {};
  HRESULT r = t == D3D12_COMMAND_LIST_TYPE_COMPUTE || t == D3D12_COMMAND_LIST_TYPE_DIRECT ? S_OK : E_FAIL;
  auto vai = [&](HRESULT x) { r = x; return SUCCEEDED(r); };
  if (SUCCEEDED(r) && vai(d->CreateRootSignature(0, kPupDeforma, kPupDeformaSize, IID_PPV_ARGS(&n->rs)))) {
    a.pRootSignature = b.pRootSignature = n->rs.Get();
    a.CS = {kPupDeforma, kPupDeformaSize}; b.CS = {kPupSilhueta, kPupSilhuetaSize};
    if (vai(d->CreateComputePipelineState(&a, IID_PPV_ARGS(&n->pso[DEFORMA]))) && vai(d->CreateComputePipelineState(&b, IID_PPV_ARGS(&n->pso[SILHUETA]))) &&
        vai(d->CreateCommandAllocator(t, IID_PPV_ARGS(&n->aloc))) && vai(d->CreateCommandList(0, t, n->aloc.Get(), nullptr, IID_PPV_ARGS(&n->lista))) &&
        vai(n->lista->Close()) && vai(d->CreateFence(0, D3D12_FENCE_FLAG_NONE, IID_PPV_ARGS(&n->cerca))) && !(n->ev = CreateEventW(nullptr, FALSE, FALSE, nullptr))) r = E_FAIL;
  }
  n->kernels = fimDX(r);
  if (n->kernels != SEM_MEMORIA) guardado = n; // falta de memória passa: o próximo tenta de novo
  return n;
}
bool cabeNo(ID3D12Resource* r, int passo, int w, int h, int meia) {
  const D3D12_RESOURCE_DESC d = r->GetDesc(); // o descritor de raiz não tem limite: conferir aqui é o que protege
  return d.Dimension == D3D12_RESOURCE_DIMENSION_BUFFER && d.Width >= (UINT64(passo) * UINT64(h - 1) + UINT64(w)) * (meia ? 8u : 16u);
}
Fim directx_(const Placa& pl, int qual, const PupArgs& a, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  if (!pl.aparelho || !pl.fila) return FALHOU;
  auto n = noDirectX(static_cast<ID3D12Device*>(pl.aparelho), static_cast<ID3D12CommandQueue*>(pl.fila));
  if (n->kernels != CERTO || qual == SO_CARREGAR) return n->kernels;
  auto* s = static_cast<ID3D12Resource*>(src);
  auto* d = static_cast<ID3D12Resource*>(dst);
  if (!cabeNo(s, a.srcPitch, a.inW, a.inH, a.is16f) || (d && !cabeNo(d, a.dstPitch, a.outW, a.outH, a.is16f))) return FALHOU;
  std::lock_guard<std::mutex> l(n->m);
  const UINT64 quer = std::max<UINT64>({bytes, nvolta * 4, 256});
  if (n->cabe < quer) {
    n->cabe = 0;
    const UINT64 t = quer + (UINT64(256) << 10);
    Fim r = recurso(n->dev.Get(), D3D12_HEAP_TYPE_UPLOAD, t, n->sobe);
    if (r == CERTO) r = recurso(n->dev.Get(), D3D12_HEAP_TYPE_DEFAULT, t, n->fica);
    if (r == CERTO) r = recurso(n->dev.Get(), D3D12_HEAP_TYPE_READBACK, t, n->desce);
    if (r != CERTO) return r;
    n->cabe = t;
  }
  if (bytes) {
    void* p = nullptr; const D3D12_RANGE nada = {0, 0};
    if (FAILED(n->sobe->Map(0, &nada, &p))) return FALHOU;
    std::memcpy(p, dados, bytes);
    n->sobe->Unmap(0, nullptr);
  }
  if (FAILED(n->aloc->Reset()) || FAILED(n->lista->Reset(n->aloc.Get(), n->pso[qual].Get()))) return FALHOU;
  ID3D12GraphicsCommandList* c = n->lista.Get();
  auto muda = [&](D3D12_RESOURCE_STATES de, D3D12_RESOURCE_STATES para) {
    D3D12_RESOURCE_BARRIER b = {}; b.Transition = {n->fica.Get(), D3D12_RESOURCE_BARRIER_ALL_SUBRESOURCES, de, para}; c->ResourceBarrier(1, &b);
  };
  D3D12_RESOURCE_STATES agora = D3D12_RESOURCE_STATE_COMMON;
  if (bytes) { muda(agora, D3D12_RESOURCE_STATE_COPY_DEST); c->CopyBufferRegion(n->fica.Get(), 0, n->sobe.Get(), 0, bytes); agora = D3D12_RESOURCE_STATE_COPY_DEST; }
  const D3D12_RESOURCE_STATES uso = volta ? D3D12_RESOURCE_STATE_UNORDERED_ACCESS : D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE;
  muda(agora, uso);
  D3D12_RESOURCE_BARRIER u = {}; u.Type = D3D12_RESOURCE_BARRIER_TYPE_UAV; // o efeito de antes pode ter acabado de escrever a entrada
  c->ResourceBarrier(1, &u);
  c->SetComputeRootSignature(n->rs.Get());
  c->SetComputeRoot32BitConstants(0, PUP_NARGS, &a, 0);
  c->SetComputeRootShaderResourceView(1, s->GetGPUVirtualAddress());
  c->SetComputeRootShaderResourceView(2, volta ? s->GetGPUVirtualAddress() : n->fica->GetGPUVirtualAddress());
  c->SetComputeRootUnorderedAccessView(3, volta ? n->fica->GetGPUVirtualAddress() : d->GetGPUVirtualAddress());
  c->Dispatch(grupos(a.outW), grupos(a.outH), 1);
  if (volta) { muda(uso, D3D12_RESOURCE_STATE_COPY_SOURCE); c->CopyBufferRegion(n->desce.Get(), 0, n->fica.Get(), 0, nvolta * 4); }
  // Buffers voltam sozinhos ao estado comum quando a fila termina.
  if (FAILED(c->Close())) return FALHOU;
  ID3D12CommandList* ls[] = {c};
  n->fila->ExecuteCommandLists(1, ls);
  const UINT64 v = ++n->vez;
  if (FAILED(n->fila->Signal(n->cerca.Get(), v))) return FALHOU;
  if (n->cerca->GetCompletedValue() < v && SUCCEEDED(n->cerca->SetEventOnCompletion(v, n->ev))) WaitForSingleObject(n->ev, INFINITE);
  if (n->dev->GetDeviceRemovedReason() != S_OK) return FALHOU;
  if (volta) {
    void* p = nullptr; const D3D12_RANGE le = {0, nvolta * 4}, nada = {0, 0};
    if (FAILED(n->desce->Map(0, &le, &p))) return FALHOU;
    std::memcpy(volta, p, nvolta * 4);
    n->desce->Unmap(0, &nada);
  }
  return CERTO;
}

Fim tentar(const Placa& p, int qual, const PupArgs& a, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  if (p.api == Api::Cuda) return cuda_(p, qual, a, dados, bytes, src, dst, volta, nvolta);
  if (p.api == Api::OpenCL) return opencl_(p, qual, a, dados, bytes, src, dst, volta, nvolta);
  return directx_(p, qual, a, dados, bytes, src, dst, volta, nvolta);
}
// Sem memória na placa, o Premiere solta quadros prontos que guarda nela, se alguém pede. No meio do render não há volta para a CPU:
// desistir na primeira fazia o clipe sumir do quadro. O pedido é feito sem nenhuma trava daqui presa.
bool insistir(const Placa& p, int qual, const PupArgs& a, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  Fim r = tentar(p, qual, a, dados, bytes, src, dst, volta, nvolta);
  if (r == SEM_MEMORIA && p.purgar) { p.purgar(p.quem, bytes + nvolta * 4 + (size_t(64) << 20)); r = tentar(p, qual, a, dados, bytes, src, dst, volta, nvolta); }
  return r == CERTO;
}
bool rodar(const Placa& p, int qual, const PupArgs& a, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  if (!src || (!dst && !volta) || a.inW <= 0 || a.inH <= 0 || a.outW <= 0 || a.outH <= 0 || a.srcPitch < a.inW || !pode(p.api)) return false;
  return insistir(p, qual, a, dados, bytes, src, dst, volta, nvolta);
}
} // namespace

bool pode(Api api) {
  if (api == Api::Cuda) return kPupPTX[0] && cuda().ok;
  if (api == Api::OpenCL) return opencl().ok;
  return kPupDeformaSize > 0;
}

bool carregar(const Placa& p) { return pode(p.api) && insistir(p, SO_CARREGAR, {}, nullptr, 0, nullptr, nullptr, nullptr, 0); }

PupArgs argumentos(int inW, int inH, int srcPitch, bool meia) {
  PupArgs a = {};
  a.inW = inW; a.inH = inH; a.srcPitch = srcPitch; a.is16f = meia;
  return a;
}

bool lerSilhueta(const Placa& p, PupArgs a, void* src, pup::Silhueta& s) {
  s.medir(a.inW, a.inH);
  a.maior = s.maior; a.cols = s.cols; a.outW = s.cols; a.outH = s.lins;
  std::vector<uint32_t> v(s.tem.size());
  if (!rodar(p, SILHUETA, a, nullptr, 0, src, nullptr, v.data(), v.size())) return false;
  for (size_t i = 0; i < v.size(); ++i) s.tem[i] = v[i] != 0;
  return true;
}

bool desenhar(const Placa& p, PupArgs a, const pup::Desenho& d, void* src, void* dst) {
  a.outW = d.larg; a.outH = d.alt; a.blocosX = d.bx; a.triEm = int(d.triEm); a.copia = 0;
  return a.dstPitch >= a.outW && rodar(p, DEFORMA, a, d.dados.data(), d.dados.size() * 4, src, dst, nullptr, 0);
}

bool copiar(const Placa& p, PupArgs a, void* src, void* dst) {
  a.copia = 1;
  return a.dstPitch >= a.outW && rodar(p, DEFORMA, a, nullptr, 0, src, dst, nullptr, 0);
}

void esperar(const Placa& p) {
  if (p.api == Api::OpenCL) { if (opencl().ok) opencl().Finish(static_cast<cl_command_queue>(p.fila)); return; }
  if (p.api != Api::Cuda || !cuda().ok) return;
  const Cuda& cu = cuda();
  CUcontext c = static_cast<CUcontext>(p.contexto), t;
  if ((!c && cu.CtxGetCurrent(&c) != CUDA_SUCCESS) || cu.CtxPushCurrent(c) != CUDA_SUCCESS) return;
  cu.StreamSynchronize(static_cast<CUstream>(p.fila));
  cu.CtxPopCurrent(&t);
}

void soltar() {
  std::vector<std::shared_ptr<Dx>> v;
  { std::lock_guard<std::mutex> l(g_dx); for (auto& n : *g_dxs) if (n.second) v.push_back(n.second); g_dxs->clear(); }
  for (auto& n : v) std::lock_guard<std::mutex> l(n->m); // um desenho em andamento termina antes
}
} // namespace pupgpu
