// O mínimo do OpenCL e da API de driver do CUDA, declarado à mão e carregado
// na hora (LoadLibrary). Sem os headers do CUDA Toolkit nem do OpenCL SDK:
// o .aex não pode depender de nvcuda.dll ou OpenCL.dll para carregar, porque
// quem não tem placa NVIDIA não tem nvcuda.dll, e um import estático faria o
// efeito inteiro sumir do Premiere dessa pessoa. Faltando a DLL, só o caminho
// de GPU fica indisponível e a CPU assume.
#pragma once

#include <cstddef>
#include <cstdint>

namespace gpuapi {

// ---------------------------------------------------------------- OpenCL
typedef int32_t cl_int;
typedef uint32_t cl_uint;
typedef uint64_t cl_ulong;
typedef cl_ulong cl_bitfield;
typedef cl_bitfield cl_device_type;
typedef struct _cl_platform_id* cl_platform_id;
typedef struct _cl_device_id* cl_device_id;
typedef struct _cl_context* cl_context;
typedef struct _cl_command_queue* cl_command_queue;
typedef struct _cl_mem* cl_mem;
typedef struct _cl_program* cl_program;
typedef struct _cl_kernel* cl_kernel;
typedef struct _cl_event* cl_event;
typedef intptr_t cl_context_properties;

enum : cl_int { CL_SUCCESS = 0 };
enum : cl_uint {
  CL_PLATFORM_NAME = 0x0902,
  CL_DEVICE_NAME = 0x102B,
  CL_PROGRAM_BUILD_LOG = 0x1183,
  CL_PROGRAM_BINARY_SIZES = 0x1165,
  CL_PROGRAM_BINARIES = 0x1166,
};
const cl_device_type CL_DEVICE_TYPE_GPU = 1 << 2;
const cl_bitfield CL_MEM_READ_WRITE = 1 << 0;

struct OpenCL {
  bool ok = false;
  cl_int (__stdcall* GetPlatformIDs)(cl_uint, cl_platform_id*, cl_uint*);
  cl_int (__stdcall* GetPlatformInfo)(cl_platform_id, cl_uint, size_t, void*, size_t*);
  cl_int (__stdcall* GetDeviceIDs)(cl_platform_id, cl_device_type, cl_uint, cl_device_id*, cl_uint*);
  cl_int (__stdcall* GetDeviceInfo)(cl_device_id, cl_uint, size_t, void*, size_t*);
  cl_context (__stdcall* CreateContext)(const cl_context_properties*, cl_uint, const cl_device_id*, void*, void*, cl_int*);
  cl_command_queue (__stdcall* CreateCommandQueue)(cl_context, cl_device_id, cl_bitfield, cl_int*);
  cl_program (__stdcall* CreateProgramWithSource)(cl_context, cl_uint, const char**, const size_t*, cl_int*);
  cl_int (__stdcall* BuildProgram)(cl_program, cl_uint, const cl_device_id*, const char*, void*, void*);
  cl_int (__stdcall* GetProgramBuildInfo)(cl_program, cl_device_id, cl_uint, size_t, void*, size_t*);
  cl_int (__stdcall* GetProgramInfo)(cl_program, cl_uint, size_t, void*, size_t*);
  cl_kernel (__stdcall* CreateKernel)(cl_program, const char*, cl_int*);
  cl_int (__stdcall* SetKernelArg)(cl_kernel, cl_uint, size_t, const void*);
  cl_int (__stdcall* EnqueueNDRangeKernel)(cl_command_queue, cl_kernel, cl_uint, const size_t*, const size_t*, const size_t*, cl_uint, const cl_event*, cl_event*);
  cl_mem (__stdcall* CreateBuffer)(cl_context, cl_bitfield, size_t, void*, cl_int*);
  cl_int (__stdcall* EnqueueWriteBuffer)(cl_command_queue, cl_mem, cl_uint, size_t, size_t, const void*, cl_uint, const cl_event*, cl_event*);
  cl_int (__stdcall* EnqueueReadBuffer)(cl_command_queue, cl_mem, cl_uint, size_t, size_t, void*, cl_uint, const cl_event*, cl_event*);
  cl_int (__stdcall* Finish)(cl_command_queue);
  cl_int (__stdcall* ReleaseMemObject)(cl_mem);
  cl_int (__stdcall* ReleaseKernel)(cl_kernel);
  cl_int (__stdcall* ReleaseProgram)(cl_program);
  cl_int (__stdcall* ReleaseCommandQueue)(cl_command_queue);
  cl_int (__stdcall* ReleaseContext)(cl_context);
};

// --------------------------------------------------- CUDA (API de driver)
typedef int CUresult;
typedef int CUdevice;
typedef struct CUctx_st* CUcontext;
typedef struct CUmod_st* CUmodule;
typedef struct CUfunc_st* CUfunction;
typedef struct CUstream_st* CUstream;
typedef struct CUevent_st* CUevent;
typedef unsigned long long CUdeviceptr;
enum : CUresult { CUDA_SUCCESS = 0 };
enum { CU_JIT_ERROR_LOG_BUFFER = 5, CU_JIT_ERROR_LOG_BUFFER_SIZE_BYTES = 6 };

struct Cuda {
  bool ok = false;
  CUresult (__stdcall* Init)(unsigned);
  CUresult (__stdcall* DeviceGet)(CUdevice*, int);
  CUresult (__stdcall* DeviceGetName)(char*, int, CUdevice);
  CUresult (__stdcall* CtxCreate)(CUcontext*, unsigned, CUdevice);
  CUresult (__stdcall* CtxDestroy)(CUcontext);
  CUresult (__stdcall* CtxGetCurrent)(CUcontext*);
  CUresult (__stdcall* CtxPushCurrent)(CUcontext);
  CUresult (__stdcall* CtxPopCurrent)(CUcontext*);
  CUresult (__stdcall* CtxSynchronize)();
  CUresult (__stdcall* ModuleLoadDataEx)(CUmodule*, const void*, unsigned, int*, void**);
  CUresult (__stdcall* ModuleGetFunction)(CUfunction*, CUmodule, const char*);
  CUresult (__stdcall* LaunchKernel)(CUfunction, unsigned, unsigned, unsigned, unsigned, unsigned, unsigned, unsigned, CUstream, void**, void**);
  CUresult (__stdcall* MemAlloc)(CUdeviceptr*, size_t);
  CUresult (__stdcall* MemFree)(CUdeviceptr);
  CUresult (__stdcall* MemcpyHtoD)(CUdeviceptr, const void*, size_t);
  CUresult (__stdcall* MemcpyHtoDAsync)(CUdeviceptr, const void*, size_t, CUstream);
  CUresult (__stdcall* StreamSynchronize)(CUstream);
  CUresult (__stdcall* MemcpyDtoH)(void*, CUdeviceptr, size_t);
  CUresult (__stdcall* EventCreate)(CUevent*, unsigned);
  CUresult (__stdcall* EventRecord)(CUevent, CUstream);
  CUresult (__stdcall* EventQuery)(CUevent);
  CUresult (__stdcall* EventSynchronize)(CUevent);
  CUresult (__stdcall* GetErrorString)(CUresult, const char**);
};

// Carregam uma vez (thread-safe). ok = false quando a DLL ou uma função falta.
const OpenCL& opencl();
const Cuda& cuda();

} // namespace gpuapi
