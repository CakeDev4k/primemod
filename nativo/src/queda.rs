//! A queda, anotada por nós. No Premiere, a janela de erro da Adobe trata o erro antes do Windows, e o registro de eventos fica vazio:
//! sem isto, ninguém saberia que foi um mod, e ele voltaria a derrubar o programa (js/quedas.js lê a linha na abertura seguinte).
//!
//! Daqui em diante o programa já está perdido: a memória pode estar estragada e outra thread pode ter parado segurando uma trava. Por
//! isso nada de alocar, nada de perguntar ao carregador de DLLs, e tudo o que dava para preparar antes já está pronto.
use std::ffi::c_void;
use std::fmt::Write;
use std::sync::atomic::{AtomicPtr, AtomicUsize, Ordering};
use windows_sys::Win32::Foundation::*;
use windows_sys::Win32::Storage::FileSystem::*;
use windows_sys::Win32::System::Diagnostics::Debug::EXCEPTION_POINTERS;
use windows_sys::Win32::System::LibraryLoader::*;
use windows_sys::Win32::System::SystemInformation::GetSystemTimeAsFileTime;

type NomeDoArquivo = unsafe extern "system" fn(HANDLE, *const c_void, u32, *mut c_void, usize, *mut usize) -> i32;

static ORIGINAL: AtomicUsize = AtomicUsize::new(0);
static NOME: AtomicUsize = AtomicUsize::new(0);
static SESSAO: AtomicPtr<u16> = AtomicPtr::new(std::ptr::null_mut());
static VEZES: AtomicUsize = AtomicUsize::new(0);

struct Linha { b: [u8; 1600], n: usize }
impl Write for Linha {
    fn write_str(&mut self, s: &str) -> std::fmt::Result {
        let s = s.as_bytes();
        let Some(d) = self.b.get_mut(self.n..self.n + s.len()) else { return Err(std::fmt::Error) };
        d.copy_from_slice(s);
        self.n += s.len();
        Ok(())
    }
}

/// O arquivo de onde veio o código em `a`: o Windows guarda o nome junto da memória, sem passar pelo carregador.
unsafe fn arquivo(a: *const c_void, l: &mut Linha) {
    let f = NOME.load(Ordering::SeqCst);
    // UNICODE_STRING e, logo depois, o texto.
    let mut b = [0u64; 134];
    if f == 0 || a.is_null() || std::mem::transmute::<usize, NomeDoArquivo>(f)(-1isize as HANDLE, a, 2, b.as_mut_ptr() as _, std::mem::size_of_val(&b), std::ptr::null_mut()) < 0 { return; }
    let (n, p) = ((b[0] as u16 / 2) as usize, b[1] as *const u16);
    if p.is_null() { return; }
    for c in char::decode_utf16(std::slice::from_raw_parts(p, n.min(520)).iter().copied()) { let _ = l.write_char(c.unwrap_or('?')); }
}

unsafe fn anotar(e: *const EXCEPTION_POINTERS) {
    let f = SESSAO.load(Ordering::SeqCst);
    if f.is_null() || e.is_null() || (*e).ExceptionRecord.is_null() || VEZES.fetch_add(1, Ordering::SeqCst) > 3 { return; }
    let r = &*(*e).ExceptionRecord;
    let mut q = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
    GetSystemTimeAsFileTime(&mut q);
    let mut l = Linha { b: [0; 1600], n: 0 };
    let _ = write!(l, "caiu\t{:x}\t{:x}\t", r.ExceptionCode as u32, (q.dwHighDateTime as u64) << 32 | q.dwLowDateTime as u64);
    arquivo(r.ExceptionAddress as _, &mut l);
    let _ = l.write_str("\n");
    let h = CreateFileW(f, FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, std::ptr::null(), OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, std::ptr::null_mut());
    if h == INVALID_HANDLE_VALUE { return; }
    let mut n = 0;
    WriteFile(h, l.b.as_ptr(), l.n as u32, &mut n, std::ptr::null_mut());
    CloseHandle(h);
}

unsafe extern "system" fn sem_tratamento(e: *const EXCEPTION_POINTERS) -> i32 {
    anotar(e);
    std::mem::transmute::<usize, unsafe extern "system" fn(*const EXCEPTION_POINTERS) -> i32>(ORIGINAL.load(Ordering::SeqCst))(e)
}

/// Por aqui passa todo erro que ninguém tratou, antes do tratador que o programa registrou.
pub unsafe fn vigiar(sessao: &std::path::Path) {
    use std::os::windows::ffi::OsStrExt;
    let alvo = GetProcAddress(GetModuleHandleW(crate::registro::w("kernelbase.dll").as_ptr()), c"UnhandledExceptionFilter".as_ptr() as _);
    let nome = GetProcAddress(GetModuleHandleW(crate::registro::w("ntdll.dll").as_ptr()), c"NtQueryVirtualMemory".as_ptr() as _);
    let Some(alvo) = alvo else { return };
    NOME.store(nome.map_or(0, |f| f as usize), Ordering::SeqCst);
    // Fica na memória para sempre: a queda pode vir a qualquer hora.
    let f: Vec<u16> = sessao.as_os_str().encode_wide().chain([0]).collect();
    SESSAO.store(Box::leak(f.into_boxed_slice()).as_mut_ptr(), Ordering::SeqCst);
    crate::com_motor(|m| if let Ok(o) = m.preparar(0, alvo as usize, sem_tratamento as *const () as usize) { ORIGINAL.store(o, Ordering::SeqCst); m.aplicar(); });
}
