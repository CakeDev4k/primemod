// Junta os kernels num cabeçalho: a fonte OpenCL (com os #include dentro), o PTX tirado dela pelo driver da
// NVIDIA (sem CUDA Toolkit) e o DXIL do dxc. Reprova a montagem se algum não carregar nesta máquina.
//   gerar.exe puppet.cl pasta_do_dxil saida.h
#include <cctype>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <d3d12.h>
#include <dxgi1_4.h>
#include <wrl/client.h>

#include "../src/gpu_api.h"

using namespace gpuapi;

namespace {

const char* const kKernels[] = {"PupDeforma", "PupSilhueta"};

// Mesmas opções que o efeito usa ao compilar no host (gpu.cpp): divisão e
// raiz arredondadas certo, como na CPU.
const char* const kClOptions = "-cl-fp32-correctly-rounded-divide-sqrt";

bool readFile(const std::string& path, std::string& out) {
  std::ifstream in(path, std::ios::binary);
  if (!in) return false;
  std::stringstream ss;
  ss << in.rdbuf();
  out = ss.str();
  return true;
}

// Troca cada linha #include "x" pelo arquivo x (da mesma pasta), uma vez.
bool inlineIncludes(const std::string& dir, std::string& text, std::string& why) {
  for (int guard = 0; guard < 16; ++guard) {
    const size_t p = text.find("#include \"");
    if (p == std::string::npos) return true;
    const size_t q = text.find('"', p + 10);
    const std::string name = text.substr(p + 10, q - p - 10);
    std::string body;
    if (!readFile(dir + "\\" + name, body)) { why = "não abri " + name; return false; }
    text.replace(p, text.find('\n', q) - p, "// --- " + name + "\n" + body);
  }
  why = "includes demais";
  return false;
}

std::string literal(const std::string& name, const std::string& text) {
  // O MSVC limita cada literal a ~16 KB: em pedaços, que o compilador junta.
  std::string out = "static const char* const " + name + " =\n";
  const size_t chunk = 8000;
  if (text.empty()) out += "  \"\"";
  for (size_t i = 0; i < text.size(); i += chunk) out += "  R\"KRN(" + text.substr(i, chunk) + ")KRN\"\n";
  out += ";\n";
  return out;
}

std::string makePtx(const std::string& src, std::string& why) {
  const OpenCL& cl = opencl();
  if (!cl.ok) { why = "sem OpenCL.dll"; return {}; }
  cl_platform_id plats[16];
  cl_uint np = 0;
  cl.GetPlatformIDs(16, plats, &np);
  cl_device_id dev = nullptr;
  for (cl_uint i = 0; i < np && !dev; ++i) {
    char name[256] = {};
    cl.GetPlatformInfo(plats[i], CL_PLATFORM_NAME, sizeof(name), name, nullptr);
    cl_uint nd = 0;
    if (strstr(name, "NVIDIA") && cl.GetDeviceIDs(plats[i], CL_DEVICE_TYPE_GPU, 1, &dev, &nd) != CL_SUCCESS) dev = nullptr;
  }
  if (!dev) { why = "nenhuma placa NVIDIA no OpenCL desta máquina"; return {}; }
  cl_int e = 0;
  cl_context ctx = cl.CreateContext(nullptr, 1, &dev, nullptr, nullptr, &e);
  const char* s = src.c_str();
  size_t len = src.size();
  cl_program prog = cl.CreateProgramWithSource(ctx, 1, &s, &len, &e);
  if (cl.BuildProgram(prog, 1, &dev, kClOptions, nullptr, nullptr) != CL_SUCCESS) {
    static char log[65536];
    cl.GetProgramBuildInfo(prog, dev, CL_PROGRAM_BUILD_LOG, sizeof(log), log, nullptr);
    why = std::string("os kernels não compilaram:\n") + log;
    return {};
  }
  size_t bsz = 0;
  cl.GetProgramInfo(prog, CL_PROGRAM_BINARY_SIZES, sizeof(bsz), &bsz, nullptr);
  std::string ptx(bsz, '\0');
  unsigned char* bp = reinterpret_cast<unsigned char*>(&ptx[0]);
  cl.GetProgramInfo(prog, CL_PROGRAM_BINARIES, sizeof(bp), &bp, nullptr);
  cl.ReleaseProgram(prog);
  cl.ReleaseContext(ctx);
  while (!ptx.empty() && ptx.back() == '\0') ptx.pop_back();

  for (size_t p; (p = ptx.find("%envreg")) != std::string::npos;) {
    size_t q = p + 7;
    while (q < ptx.size() && isdigit(static_cast<unsigned char>(ptx[q]))) ++q;
    const int idx = atoi(ptx.c_str() + p + 7);
    if (idx > 2) { why = "PTX usa %envreg" + std::to_string(idx) + " (um kernel chamou algo além de id de grupo/local)"; return {}; }
    ptx.replace(p, q - p, "0");
  }
  const size_t v = ptx.find(".version "), t = ptx.find(".target ");
  if (v == std::string::npos || t == std::string::npos) { why = "PTX sem .version/.target"; return {}; }
  ptx.replace(t, ptx.find('\n', t) - t, ".target sm_52, texmode_independent");
  ptx.replace(v, ptx.find('\n', v) - v, ".version 7.0");
  while (ptx.compare(0, 2, "//") == 0) ptx.erase(0, ptx.find('\n') + 1);

  // Prova que carrega no CUDA (JIT para a placa daqui), com todas as funções.
  const Cuda& cu = cuda();
  if (!cu.ok) { why = "sem nvcuda.dll para conferir o PTX"; return {}; }
  cu.Init(0);
  CUdevice d;
  CUcontext cctx;
  if (cu.DeviceGet(&d, 0) != CUDA_SUCCESS || cu.CtxCreate(&cctx, 0, d) != CUDA_SUCCESS) { why = "sem contexto CUDA"; return {}; }
  static char elog[16384];
  int opts[2] = {CU_JIT_ERROR_LOG_BUFFER, CU_JIT_ERROR_LOG_BUFFER_SIZE_BYTES};
  void* vals[2] = {elog, reinterpret_cast<void*>(static_cast<uintptr_t>(sizeof(elog)))};
  CUmodule mod;
  bool ok = cu.ModuleLoadDataEx(&mod, ptx.c_str(), 2, opts, vals) == CUDA_SUCCESS;
  for (const char* k : kKernels) {
    CUfunction fn;
    if (ok && cu.ModuleGetFunction(&fn, mod, k) != CUDA_SUCCESS) { ok = false; snprintf(elog, sizeof(elog), "sem a função %s", k); }
  }
  cu.CtxDestroy(cctx);
  if (!ok) { why = std::string("o PTX não carregou no CUDA:\n") + elog; return {}; }
  return ptx;
}

std::string bytesLiteral(const std::string& name, const std::string& data) {
  std::string out = "static const unsigned char " + name + "[] = {";
  char b[8];
  for (size_t i = 0; i < data.size(); ++i) {
    if (i % 24 == 0) out += "\n ";
    snprintf(b, sizeof(b), " %u,", unsigned(static_cast<unsigned char>(data[i])));
    out += b;
  }
  if (data.empty()) out += " 0";
  out += "\n};\nstatic const size_t " + name + "Size = " + std::to_string(data.size()) + ";\n";
  return out;
}

// "" = carregou; senão o motivo. skipped = não havia D3D12 para conferir.
std::string checkDxil(const std::string& dxil, bool& skipped) {
  using Microsoft::WRL::ComPtr;
  skipped = false;
  ComPtr<ID3D12Device> dev;
  if (FAILED(D3D12CreateDevice(nullptr, D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(&dev)))) {
    ComPtr<IDXGIFactory4> f;
    ComPtr<IDXGIAdapter> warp;
    if (FAILED(CreateDXGIFactory1(IID_PPV_ARGS(&f))) || FAILED(f->EnumWarpAdapter(IID_PPV_ARGS(&warp))) ||
        FAILED(D3D12CreateDevice(warp.Get(), D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(&dev)))) {
      skipped = true;
      return "sem D3D12 nesta máquina";
    }
  }
  ComPtr<ID3D12RootSignature> rs;
  if (FAILED(dev->CreateRootSignature(0, dxil.data(), dxil.size(), IID_PPV_ARGS(&rs))))
    return "a assinatura de raiz embutida não carregou";
  D3D12_COMPUTE_PIPELINE_STATE_DESC d = {};
  d.pRootSignature = rs.Get();
  d.CS.pShaderBytecode = dxil.data();
  d.CS.BytecodeLength = dxil.size();
  ComPtr<ID3D12PipelineState> pso;
  if (FAILED(dev->CreateComputePipelineState(&d, IID_PPV_ARGS(&pso))))
    return "o pipeline não nasceu (DXIL sem assinatura do dxil.dll?)";
  return {};
}

} // namespace

int main(int argc, char** argv) {
  if (argc < 4) { fprintf(stderr, "uso: gerar puppet.cl pasta_do_dxil saida.h\n"); return 2; }
  std::string clPath = argv[1], src, why;
  if (!readFile(clPath, src)) { fprintf(stderr, "não abri %s\n", argv[1]); return 2; }
  const size_t slash = clPath.find_last_of("\\/");
  if (!inlineIncludes(slash == std::string::npos ? "." : clPath.substr(0, slash), src, why)) { fprintf(stderr, "ERRO: %s\n", why.c_str()); return 1; }

  const std::string ptx = makePtx(src, why);
  // Sem NVIDIA aqui, o CUDA só desliga; kernel que não compila reprova o build.
  if (ptx.empty() && why.rfind("os kernels", 0) == 0) { fprintf(stderr, "ERRO: %s\n", why.c_str()); return 1; }
  if (ptx.empty()) fprintf(stderr, "AVISO: caminho CUDA desligado: %s\n", why.c_str());
  else fprintf(stderr, "PTX: %zu bytes, carregou no CUDA\n", ptx.size());

  std::string out = "// Gerado por ferramentas/gerar.cpp. Não editar.\n#pragma once\n";
  out += literal("kPupCL", src);
  out += literal("kPupPTX", ptx);
  for (const char* k : kKernels) {
    std::string dxil;
    if (!readFile(std::string(argv[2]) + "\\" + k + ".dxil", dxil)) { fprintf(stderr, "não abri %s.dxil\n", k); return 2; }
    bool skipped = false;
    const std::string dxWhy = checkDxil(dxil, skipped);
    if (skipped) fprintf(stderr, "AVISO: DXIL %s sem conferir: %s\n", k, dxWhy.c_str());
    else if (!dxWhy.empty()) { fprintf(stderr, "ERRO: DXIL %s: %s\n", k, dxWhy.c_str()); return 1; }
    else fprintf(stderr, "DXIL %s: %zu bytes, pipeline D3D12 criado\n", k, dxil.size());
    out += bytesLiteral(std::string("k") + k, dxil);
  }
  std::ofstream o(argv[3], std::ios::binary);
  o << out;
  return o ? 0 : 1;
}
