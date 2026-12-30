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
enum { DEFORMA, SILHUETA };
const char* const kNomes[2] = {"PupDeforma", "PupSilhueta"};
unsigned grupos(int n) { return (unsigned(n) + PUP_BLOCO - 1) / PUP_BLOCO; }

// ------------------------------------------------------------------ CUDA
// Memória emprestada na placa. O kernel ainda está na fila quando a função volta, então cada pedaço leva um
// evento e só é reusado depois que ele passa.
struct Pedaco { CUdeviceptr m = 0; size_t cabe = 0; CUevent fim = nullptr; bool preso = false; };
struct Cu { CUfunction f[2] = {}; bool ok = false; std::vector<std::unique_ptr<Pedaco>> memoria; };
std::mutex g_cu;
std::map<CUcontext, Cu> g_cus;

Cu& noCuda(const Cuda& cu, CUcontext c) {
  std::lock_guard<std::mutex> l(g_cu);
  auto it = g_cus.find(c);
  if (it != g_cus.end()) return it->second;
  Cu& n = g_cus[c]; // guarda até a falha: não tenta de novo a cada quadro
  CUmodule m = nullptr;
  n.ok = cu.ModuleLoadDataEx(&m, kPupPTX, 0, nullptr, nullptr) == CUDA_SUCCESS;
  for (int i = 0; i < 2 && n.ok; ++i) n.ok = cu.ModuleGetFunction(&n.f[i], m, kNomes[i]) == CUDA_SUCCESS;
  return n;
}
Pedaco* pegar(const Cuda& cu, Cu& c, size_t bytes) {
  std::lock_guard<std::mutex> l(g_cu);
  Pedaco* p = nullptr;
  for (auto& q : c.memoria) if (!q->preso && cu.EventQuery(q->fim) == CUDA_SUCCESS && (!p || (p->cabe < bytes && q->cabe > p->cabe))) p = q.get();
  if (!p) {
    auto q = std::make_unique<Pedaco>();
    if (cu.EventCreate(&q->fim, 2 /* sem medir tempo */) != CUDA_SUCCESS) return nullptr;
    c.memoria.push_back(std::move(q));
    p = c.memoria.back().get();
  }
  if (p->cabe < bytes) {
    if (p->m) cu.MemFree(p->m);
    p->m = 0; p->cabe = 0;
    const size_t quer = (bytes + (size_t(256) << 10)) & ~((size_t(64) << 10) - 1);
    if (cu.MemAlloc(&p->m, quer) != CUDA_SUCCESS) return nullptr;
    p->cabe = quer;
  }
  p->preso = true;
  return p;
}
void largar(Pedaco* p) { std::lock_guard<std::mutex> l(g_cu); p->preso = false; }

bool cuda_(const Placa& pl, int qual, const PupArgs& args, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  const Cuda& cu = cuda();
  CUcontext ctx = static_cast<CUcontext>(pl.contexto), tirado;
  if (!ctx && cu.CtxGetCurrent(&ctx) != CUDA_SUCCESS) return false;
  if (cu.CtxPushCurrent(ctx) != CUDA_SUCCESS) return false;
  Cu& c = noCuda(cu, ctx);
  CUstream f = static_cast<CUstream>(pl.fila);
  Pedaco* p = c.ok ? pegar(cu, c, std::max(bytes, nvolta * 4)) : nullptr;
  bool ok = p != nullptr;
  if (ok) {
    if (bytes) ok = cu.MemcpyHtoDAsync(p->m, dados, bytes, f) == CUDA_SUCCESS; // memória comum: o driver copia antes de voltar
    CUdeviceptr s = reinterpret_cast<CUdeviceptr>(src), d = volta ? p->m : reinterpret_cast<CUdeviceptr>(dst), t = p->m;
    PupArgs a = args;
    void* par[] = {&s, &t, &d, &a};
    ok = ok && cu.LaunchKernel(c.f[qual], grupos(a.outW), grupos(a.outH), 1, PUP_BLOCO, PUP_BLOCO, 1, 0, f, par, nullptr) == CUDA_SUCCESS;
    if (volta) ok = cu.StreamSynchronize(f) == CUDA_SUCCESS && ok && cu.MemcpyDtoH(volta, p->m, nvolta * 4) == CUDA_SUCCESS;
    cu.EventRecord(p->fim, f);
    largar(p);
  }
  cu.CtxPopCurrent(&tirado);
  return ok;
}

// ---------------------------------------------------------------- OpenCL
struct Cl { cl_kernel k[2] = {}; bool ok = false; std::mutex m; }; // o cl_kernel guarda os argumentos: um por vez
std::mutex g_cl;
std::map<std::pair<cl_context, cl_device_id>, std::unique_ptr<Cl>> g_cls;
Cl& noOpenCL(const OpenCL& cl, cl_context c, cl_device_id d) {
  std::lock_guard<std::mutex> l(g_cl);
  auto& n = g_cls[{c, d}];
  if (n) return *n;
  n = std::make_unique<Cl>();
  cl_int e = 0;
  const char* t = kPupCL;
  const size_t tam = std::strlen(t);
  cl_program p = cl.CreateProgramWithSource(c, 1, &t, &tam, &e);
  n->ok = e == CL_SUCCESS && cl.BuildProgram(p, 1, &d, "-cl-fp32-correctly-rounded-divide-sqrt", nullptr, nullptr) == CL_SUCCESS;
  for (int i = 0; i < 2 && n->ok; ++i) { n->k[i] = cl.CreateKernel(p, kNomes[i], &e); n->ok = e == CL_SUCCESS; }
  return *n;
}
bool opencl_(const Placa& pl, int qual, const PupArgs& a, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  const OpenCL& cl = opencl();
  cl_context c = static_cast<cl_context>(pl.contexto);
  cl_command_queue f = static_cast<cl_command_queue>(pl.fila);
  Cl& n = noOpenCL(cl, c, static_cast<cl_device_id>(pl.aparelho));
  if (!n.ok) return false;
  cl_int e = 0;
  cl_mem t = cl.CreateBuffer(c, CL_MEM_READ_WRITE, std::max<size_t>({bytes, nvolta * 4, 64}), nullptr, &e);
  if (e != CL_SUCCESS) return false;
  bool ok = !bytes || cl.EnqueueWriteBuffer(f, t, 1, 0, bytes, dados, 0, nullptr, nullptr) == CL_SUCCESS;
  cl_mem s = static_cast<cl_mem>(src), d = volta ? t : static_cast<cl_mem>(dst);
  {
    std::lock_guard<std::mutex> l(n.m);
    cl_kernel k = n.k[qual];
    const size_t local[2] = {PUP_BLOCO, PUP_BLOCO}, total[2] = {size_t(grupos(a.outW)) * PUP_BLOCO, size_t(grupos(a.outH)) * PUP_BLOCO};
    ok = ok && cl.SetKernelArg(k, 0, sizeof s, &s) == CL_SUCCESS && cl.SetKernelArg(k, 1, sizeof t, &t) == CL_SUCCESS &&
         cl.SetKernelArg(k, 2, sizeof d, &d) == CL_SUCCESS && cl.SetKernelArg(k, 3, sizeof a, &a) == CL_SUCCESS &&
         cl.EnqueueNDRangeKernel(f, k, 2, nullptr, total, local, 0, nullptr, nullptr) == CL_SUCCESS;
  }
  if (volta) ok = ok && cl.EnqueueReadBuffer(f, t, 1, 0, nvolta * 4, volta, 0, nullptr, nullptr) == CL_SUCCESS;
  cl.ReleaseMemObject(t); // o OpenCL só solta de verdade quando o kernel termina
  return ok;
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
  bool ok = false;
  std::mutex m;
  ~Dx() { if (ev) CloseHandle(ev); }
};
std::mutex g_dx;
auto* g_dxs = new std::map<std::pair<void*, void*>, std::shared_ptr<Dx>>(); // de propósito nunca destruído na saída
bool recurso(ID3D12Device* d, D3D12_HEAP_TYPE tipo, UINT64 bytes, ComPtr<ID3D12Resource>& r) {
  D3D12_HEAP_PROPERTIES h = {}; h.Type = tipo;
  D3D12_RESOURCE_DESC q = {};
  q.Dimension = D3D12_RESOURCE_DIMENSION_BUFFER; q.Width = bytes; q.Height = 1; q.DepthOrArraySize = 1; q.MipLevels = 1;
  q.SampleDesc.Count = 1; q.Layout = D3D12_TEXTURE_LAYOUT_ROW_MAJOR;
  if (tipo == D3D12_HEAP_TYPE_DEFAULT) q.Flags = D3D12_RESOURCE_FLAG_ALLOW_UNORDERED_ACCESS;
  const D3D12_RESOURCE_STATES e = tipo == D3D12_HEAP_TYPE_UPLOAD ? D3D12_RESOURCE_STATE_GENERIC_READ
      : tipo == D3D12_HEAP_TYPE_READBACK ? D3D12_RESOURCE_STATE_COPY_DEST : D3D12_RESOURCE_STATE_COMMON;
  r.Reset();
  return SUCCEEDED(d->CreateCommittedResource(&h, D3D12_HEAP_FLAG_NONE, &q, e, nullptr, IID_PPV_ARGS(&r)));
}
std::shared_ptr<Dx> noDirectX(ID3D12Device* d, ID3D12CommandQueue* q) {
  std::lock_guard<std::mutex> l(g_dx);
  auto& n = (*g_dxs)[{d, q}];
  if (n) return n;
  n = std::make_shared<Dx>();
  n->dev = d; n->fila = q;
  const D3D12_COMMAND_LIST_TYPE t = q->GetDesc().Type;
  D3D12_COMPUTE_PIPELINE_STATE_DESC a = {}, b = {};
  n->ok = (t == D3D12_COMMAND_LIST_TYPE_COMPUTE || t == D3D12_COMMAND_LIST_TYPE_DIRECT) &&
          SUCCEEDED(d->CreateRootSignature(0, kPupDeforma, kPupDeformaSize, IID_PPV_ARGS(&n->rs)));
  if (!n->ok) return n;
  a.pRootSignature = b.pRootSignature = n->rs.Get();
  a.CS = {kPupDeforma, kPupDeformaSize}; b.CS = {kPupSilhueta, kPupSilhuetaSize};
  n->ok = SUCCEEDED(d->CreateComputePipelineState(&a, IID_PPV_ARGS(&n->pso[DEFORMA]))) && SUCCEEDED(d->CreateComputePipelineState(&b, IID_PPV_ARGS(&n->pso[SILHUETA]))) &&
          SUCCEEDED(d->CreateCommandAllocator(t, IID_PPV_ARGS(&n->aloc))) && SUCCEEDED(d->CreateCommandList(0, t, n->aloc.Get(), nullptr, IID_PPV_ARGS(&n->lista))) &&
          SUCCEEDED(n->lista->Close()) && SUCCEEDED(d->CreateFence(0, D3D12_FENCE_FLAG_NONE, IID_PPV_ARGS(&n->cerca))) && (n->ev = CreateEventW(nullptr, FALSE, FALSE, nullptr)) != nullptr;
  return n;
}
bool cabeNo(ID3D12Resource* r, int passo, int w, int h, int meia) {
  const D3D12_RESOURCE_DESC d = r->GetDesc(); // o descritor de raiz não tem limite: conferir aqui é o que protege
  return d.Dimension == D3D12_RESOURCE_DIMENSION_BUFFER && d.Width >= (UINT64(passo) * UINT64(h - 1) + UINT64(w)) * (meia ? 8u : 16u);
}
bool directx_(const Placa& pl, int qual, const PupArgs& a, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  if (!pl.aparelho || !pl.fila) return false;
  auto n = noDirectX(static_cast<ID3D12Device*>(pl.aparelho), static_cast<ID3D12CommandQueue*>(pl.fila));
  if (!n->ok) return false;
  auto* s = static_cast<ID3D12Resource*>(src);
  auto* d = static_cast<ID3D12Resource*>(dst);
  if (!cabeNo(s, a.srcPitch, a.inW, a.inH, a.is16f) || (d && !cabeNo(d, a.dstPitch, a.outW, a.outH, a.is16f))) return false;
  std::lock_guard<std::mutex> l(n->m);
  const UINT64 quer = std::max<UINT64>({bytes, nvolta * 4, 256});
  if (n->cabe < quer) {
    n->cabe = 0;
    const UINT64 t = quer + (UINT64(256) << 10);
    if (!recurso(n->dev.Get(), D3D12_HEAP_TYPE_UPLOAD, t, n->sobe) || !recurso(n->dev.Get(), D3D12_HEAP_TYPE_DEFAULT, t, n->fica) ||
        !recurso(n->dev.Get(), D3D12_HEAP_TYPE_READBACK, t, n->desce)) return false;
    n->cabe = t;
  }
  if (bytes) {
    void* p = nullptr; const D3D12_RANGE nada = {0, 0};
    if (FAILED(n->sobe->Map(0, &nada, &p))) return false;
    std::memcpy(p, dados, bytes);
    n->sobe->Unmap(0, nullptr);
  }
  if (FAILED(n->aloc->Reset()) || FAILED(n->lista->Reset(n->aloc.Get(), n->pso[qual].Get()))) return false;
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
  if (FAILED(c->Close())) return false;
  ID3D12CommandList* ls[] = {c};
  n->fila->ExecuteCommandLists(1, ls);
  const UINT64 v = ++n->vez;
  if (FAILED(n->fila->Signal(n->cerca.Get(), v))) return false;
  if (n->cerca->GetCompletedValue() < v && SUCCEEDED(n->cerca->SetEventOnCompletion(v, n->ev))) WaitForSingleObject(n->ev, INFINITE);
  if (n->dev->GetDeviceRemovedReason() != S_OK) return false;
  if (volta) {
    void* p = nullptr; const D3D12_RANGE le = {0, nvolta * 4}, nada = {0, 0};
    if (FAILED(n->desce->Map(0, &le, &p))) return false;
    std::memcpy(volta, p, nvolta * 4);
    n->desce->Unmap(0, &nada);
  }
  return true;
}

bool rodar(const Placa& p, int qual, const PupArgs& a, const void* dados, size_t bytes, void* src, void* dst, uint32_t* volta, size_t nvolta) {
  if (!src || (!dst && !volta) || a.inW <= 0 || a.inH <= 0 || a.outW <= 0 || a.outH <= 0 || a.srcPitch < a.inW || !pode(p.api)) return false;
  if (p.api == Api::Cuda) return cuda_(p, qual, a, dados, bytes, src, dst, volta, nvolta);
  if (p.api == Api::OpenCL) return opencl_(p, qual, a, dados, bytes, src, dst, volta, nvolta);
  return directx_(p, qual, a, dados, bytes, src, dst, volta, nvolta);
}
} // namespace

bool pode(Api api) {
  if (api == Api::Cuda) return kPupPTX[0] && cuda().ok;
  if (api == Api::OpenCL) return opencl().ok;
  return kPupDeformaSize > 0;
}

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
  { std::lock_guard<std::mutex> l(g_dx); for (auto& n : *g_dxs) v.push_back(n.second); g_dxs->clear(); }
  for (auto& n : v) std::lock_guard<std::mutex> l(n->m); // um desenho em andamento termina antes
}
} // namespace pupgpu
