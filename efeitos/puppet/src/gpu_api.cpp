#include "gpu_api.h"

#define WIN32_LEAN_AND_MEAN
#include <windows.h>

namespace gpuapi {
namespace {

template <class F>
bool load(HMODULE m, F& f, const char* name) {
  f = reinterpret_cast<F>(GetProcAddress(m, name));
  return f != nullptr;
}

OpenCL makeOpenCL() {
  OpenCL o;
  // LOAD_LIBRARY_SEARCH_SYSTEM32: só a DLL do sistema, nunca uma OpenCL.dll
  // largada na pasta do projeto ou do host.
  HMODULE m = LoadLibraryExW(L"OpenCL.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
  if (!m) return o;
  bool ok = true;
  ok &= load(m, o.GetPlatformIDs, "clGetPlatformIDs");
  ok &= load(m, o.GetPlatformInfo, "clGetPlatformInfo");
  ok &= load(m, o.GetDeviceIDs, "clGetDeviceIDs");
  ok &= load(m, o.GetDeviceInfo, "clGetDeviceInfo");
  ok &= load(m, o.CreateContext, "clCreateContext");
  ok &= load(m, o.CreateCommandQueue, "clCreateCommandQueue");
  ok &= load(m, o.CreateProgramWithSource, "clCreateProgramWithSource");
  ok &= load(m, o.BuildProgram, "clBuildProgram");
  ok &= load(m, o.GetProgramBuildInfo, "clGetProgramBuildInfo");
  ok &= load(m, o.GetProgramInfo, "clGetProgramInfo");
  ok &= load(m, o.CreateKernel, "clCreateKernel");
  ok &= load(m, o.SetKernelArg, "clSetKernelArg");
  ok &= load(m, o.EnqueueNDRangeKernel, "clEnqueueNDRangeKernel");
  ok &= load(m, o.CreateBuffer, "clCreateBuffer");
  ok &= load(m, o.EnqueueWriteBuffer, "clEnqueueWriteBuffer");
  ok &= load(m, o.EnqueueReadBuffer, "clEnqueueReadBuffer");
  ok &= load(m, o.Finish, "clFinish");
  ok &= load(m, o.ReleaseMemObject, "clReleaseMemObject");
  ok &= load(m, o.ReleaseKernel, "clReleaseKernel");
  ok &= load(m, o.ReleaseProgram, "clReleaseProgram");
  ok &= load(m, o.ReleaseCommandQueue, "clReleaseCommandQueue");
  ok &= load(m, o.ReleaseContext, "clReleaseContext");
  o.ok = ok;
  return o;
}

Cuda makeCuda() {
  Cuda c;
  HMODULE m = LoadLibraryExW(L"nvcuda.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
  if (!m) return c;
  bool ok = true;
  ok &= load(m, c.Init, "cuInit");
  ok &= load(m, c.DeviceGet, "cuDeviceGet");
  ok &= load(m, c.DeviceGetName, "cuDeviceGetName");
  ok &= load(m, c.CtxCreate, "cuCtxCreate_v2");
  ok &= load(m, c.CtxDestroy, "cuCtxDestroy_v2");
  ok &= load(m, c.CtxGetCurrent, "cuCtxGetCurrent");
  ok &= load(m, c.CtxPushCurrent, "cuCtxPushCurrent_v2");
  ok &= load(m, c.CtxPopCurrent, "cuCtxPopCurrent_v2");
  ok &= load(m, c.CtxSynchronize, "cuCtxSynchronize");
  ok &= load(m, c.ModuleLoadDataEx, "cuModuleLoadDataEx");
  ok &= load(m, c.ModuleGetFunction, "cuModuleGetFunction");
  ok &= load(m, c.LaunchKernel, "cuLaunchKernel");
  ok &= load(m, c.MemAlloc, "cuMemAlloc_v2");
  ok &= load(m, c.MemFree, "cuMemFree_v2");
  ok &= load(m, c.MemcpyHtoD, "cuMemcpyHtoD_v2");
  ok &= load(m, c.MemcpyHtoDAsync, "cuMemcpyHtoDAsync_v2");
  ok &= load(m, c.StreamSynchronize, "cuStreamSynchronize");
  ok &= load(m, c.MemcpyDtoH, "cuMemcpyDtoH_v2");
  ok &= load(m, c.EventCreate, "cuEventCreate");
  ok &= load(m, c.EventRecord, "cuEventRecord");
  ok &= load(m, c.EventQuery, "cuEventQuery");
  ok &= load(m, c.EventSynchronize, "cuEventSynchronize");
  ok &= load(m, c.GetErrorString, "cuGetErrorString");
  c.ok = ok;
  return c;
}

} // namespace

const OpenCL& opencl() { static const OpenCL o = makeOpenCL(); return o; }
const Cuda& cuda() { static const Cuda c = makeCuda(); return c; }

} // namespace gpuapi
