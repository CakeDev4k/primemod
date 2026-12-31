// Peças que o Shake Prime, o Glow Prime e o Turbulence Prime repetiam, cada um
// com a sua cópia: o pool de threads e o cache de buffers grandes. Uma cópia
// só para corrigir um defeito uma vez. Só cabeçalho, sem nada da Adobe: os
// motores (e os testes de linha de comando deles) incluem direto.
//
// Cada .aex é uma DLL própria, então cada efeito continua com o seu pool e o
// seu cache (as variáveis estáticas das funções abaixo são por DLL).
#pragma once

#include <algorithm>
#include <atomic>
#include <condition_variable>
#include <cstddef>
#include <deque>
#include <exception>
#include <functional>
#include <memory>
#include <mutex>
#include <thread>
#include <vector>

namespace thr {

// ---------------------------------------------------------------------------
// Pool de threads
// ---------------------------------------------------------------------------
// Vários quadros podem renderizar ao mesmo tempo (o After tem renderização em
// vários quadros, o Premiere renderiza em paralelo), então o pool aceita
// trabalhos concorrentes: cada chamada enfileira o seu, ajuda a executá-lo e
// espera só por ele.
struct Job {
  std::function<void(int, int)> fn;
  int count = 0, chunk = 1, chunks = 0;
  std::atomic<int> next{0}, done{0};
  std::mutex m;
  std::condition_variable cv;
  std::exception_ptr error; // a primeira exceção, com m preso
};

class Pool {
public:
  Pool() {
    unsigned n = std::thread::hardware_concurrency();
    threads_ = n > 1 ? int(n) : 1;
    for (int i = 0; i + 1 < threads_; ++i) workers_.emplace_back([this] { loop(); });
  }

  int threads() const { return threads_; }

  void run(int count, const std::function<void(int, int)>& fn) {
    if (count <= 0) return;
    if (threads_ == 1 || count == 1) { fn(0, count); return; }
    auto job = std::make_shared<Job>();
    job->fn = fn;
    job->count = count;
    // 4 pedaços por thread: o balanço entre linhas caras e baratas sem pagar
    // a fila a cada linha.
    job->chunk = std::max(1, count / (threads_ * 4));
    job->chunks = (count + job->chunk - 1) / job->chunk;
    {
      std::lock_guard<std::mutex> l(m_);
      jobs_.push_back(job);
    }
    cv_.notify_all();
    work(*job);
    std::unique_lock<std::mutex> l(job->m);
    job->cv.wait(l, [&] { return job->done.load() == job->chunks; });
    if (job->error) std::rethrow_exception(job->error);
  }

  void stop() {
    {
      std::lock_guard<std::mutex> l(m_);
      stop_ = true;
    }
    cv_.notify_all();
    for (auto& t : workers_) if (t.joinable()) t.join();
    workers_.clear();
    threads_ = 1;
  }

private:
  static void work(Job& j) {
    for (;;) {
      int c = j.next.fetch_add(1);
      if (c >= j.chunks) return;
      int b = c * j.chunk, e = std::min(j.count, b + j.chunk);
      // Exceção (falta de memória) solta numa thread daqui é std::terminate: o
      // Premiere caía no meio do render. Na de quem chamou, run() voltava com
      // as outras ainda usando a pilha dele. Fica guardada, o pedaço conta
      // como feito, e run() a relança quando ninguém mais usa o trabalho.
      try {
        j.fn(b, e);
      } catch (...) {
        std::lock_guard<std::mutex> l(j.m);
        if (!j.error) j.error = std::current_exception();
      }
      if (j.done.fetch_add(1) + 1 == j.chunks) {
        std::lock_guard<std::mutex> l(j.m);
        j.cv.notify_all();
      }
    }
  }

  void loop() {
    for (;;) {
      std::shared_ptr<Job> j;
      {
        std::unique_lock<std::mutex> l(m_);
        cv_.wait(l, [&] { return stop_ || !jobs_.empty(); });
        if (stop_) return;
        j = jobs_.front();
        if (j->next.load() >= j->chunks) { jobs_.pop_front(); continue; }
      }
      work(*j);
    }
  }

  int threads_ = 1;
  std::vector<std::thread> workers_;
  std::mutex m_;
  std::condition_variable cv_;
  std::deque<std::shared_ptr<Job>> jobs_;
  bool stop_ = false;
};

// Nunca destruído no descarregamento: o destrutor estático rodaria no
// DLL_PROCESS_DETACH, sob o loader lock, e o join travaria o host.
// shutdownPool() é o caminho limpo, no GLOBAL_SETDOWN.
inline std::mutex& poolMutex() {
  static std::mutex* m = new std::mutex();
  return *m;
}
inline Pool*& poolPtr() {
  static Pool* p = nullptr;
  return p;
}
inline Pool& pool() {
  std::lock_guard<std::mutex> l(poolMutex());
  if (!poolPtr()) poolPtr() = new Pool();
  return *poolPtr();
}
inline void shutdownPool() {
  std::lock_guard<std::mutex> l(poolMutex());
  if (poolPtr()) poolPtr()->stop();
}

template <class F>
void parallelRows(int rows, F&& f) {
  pool().run(rows, [&](int b, int e) { for (int y = b; y < e; ++y) f(y); });
}

// ---------------------------------------------------------------------------
// Catraca de quadros
// ---------------------------------------------------------------------------
// O Premiere pede vários quadros ao mesmo tempo (um por thread de render), e
// cada quadro já usa o pool inteiro. Mais quadros simultâneos não deixam a
// conta mais rápida, só multiplicam a memória de trabalho: no Glow, ~1 GB por
// quadro de 3240x1920 com a margem do brilho. Na máquina do dono (15 GB) o
// Premiere chegou a 19,7 GB privados, e aí o Windows pagina e tudo trava.
// A catraca deixa N quadros entrarem; os outros esperam a vez sem ocupar nada.
class Gate {
public:
  explicit Gate(int n) : free_(n) {}
  void enter() {
    std::unique_lock<std::mutex> l(m_);
    cv_.wait(l, [&] { return free_ > 0; });
    --free_;
  }
  void leave() {
    {
      std::lock_guard<std::mutex> l(m_);
      ++free_;
    }
    cv_.notify_one();
  }

private:
  std::mutex m_;
  std::condition_variable cv_;
  int free_;
};

class GatePass {
public:
  explicit GatePass(Gate& g) : g_(g) { g_.enter(); }
  ~GatePass() { g_.leave(); }
  GatePass(const GatePass&) = delete;
  GatePass& operator=(const GatePass&) = delete;

private:
  Gate& g_;
};

// ---------------------------------------------------------------------------
// Cache de buffers grandes
// ---------------------------------------------------------------------------
// Alocar dezenas de MB por quadro (a entrada convertida, o quadro auxiliar)
// custa falta de página em cada quadro: em 1080p pesa mais que a conta. O
// buffer volta para cá no fim do quadro e o próximo o reaproveita com a mesma
// capacidade. O conteúdo NÃO é zerado: quem precisa de zeros zera.
class BufferCache {
public:
  std::unique_ptr<std::vector<unsigned char>> take(size_t bytes) {
    std::unique_ptr<std::vector<unsigned char>> best;
    {
      std::lock_guard<std::mutex> l(m_);
      // O menor que já cabe; senão o maior (cresce menos).
      size_t pick = free_.size();
      for (size_t i = 0; i < free_.size(); ++i) {
        const size_t cap = free_[i]->capacity();
        if (pick == free_.size()) { pick = i; continue; }
        const size_t pc = free_[pick]->capacity();
        const bool fits = cap >= bytes, pfits = pc >= bytes;
        if ((fits && (!pfits || cap < pc)) || (!fits && !pfits && cap > pc)) pick = i;
      }
      if (pick < free_.size()) {
        best = std::move(free_[pick]);
        free_.erase(free_.begin() + std::ptrdiff_t(pick));
        held_ -= best->capacity();
      }
    }
    if (!best) best = std::make_unique<std::vector<unsigned char>>();
    best->resize(bytes);
    return best;
  }

  void give(std::unique_ptr<std::vector<unsigned char>> b) {
    if (!b) return;
    std::lock_guard<std::mutex> l(m_);
    // Teto de memória parada: com renderização em vários quadros, guardar
    // tudo seria segurar centenas de MB depois que o render acaba.
    const size_t cap = b->capacity();
    if (held_ + cap > kMaxHeld || int(free_.size()) >= kMaxBuffers) return;
    held_ += cap;
    free_.push_back(std::move(b));
  }

  void clear() {
    std::lock_guard<std::mutex> l(m_);
    free_.clear();
    held_ = 0;
  }

private:
  // Por efeito: cada .aex tem o seu cache, então são quatro tetos somados.
  // Com 768 MB cada, até 3 GB ficavam parados no Premiere depois do render;
  // 384 MB ainda guardam dois quadros de 4K em 32 bits por efeito.
  static constexpr size_t kMaxHeld = size_t(384) << 20;
  static constexpr int kMaxBuffers = 16;
  std::mutex m_;
  std::vector<std::unique_ptr<std::vector<unsigned char>>> free_;
  size_t held_ = 0;
};

inline BufferCache& buffers() {
  static BufferCache* c = new BufferCache(); // mesmo motivo do pool
  return *c;
}

// Um buffer emprestado do cache pelo tempo de um quadro.
class Buffer {
public:
  explicit Buffer(size_t bytes) : v_(buffers().take(bytes)) {}
  ~Buffer() { buffers().give(std::move(v_)); }
  Buffer(const Buffer&) = delete;
  Buffer& operator=(const Buffer&) = delete;
  unsigned char* data() { return v_->data(); }
  size_t size() const { return v_->size(); }
  template <class T> T* as() { return reinterpret_cast<T*>(v_->data()); }

private:
  std::unique_ptr<std::vector<unsigned char>> v_;
};

} // namespace thr
