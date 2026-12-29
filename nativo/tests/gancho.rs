// Os mesmos tipos de função que os mods interceptam, de verdade, com outras threads usando-as.
use motor::gancho::Motor;
use std::sync::atomic::*;
use windows_sys::Win32::Graphics::Gdi::*;
use windows_sys::Win32::System::LibraryLoader::*;
use windows_sys::Win32::UI::WindowsAndMessaging::*;

static ORIG: AtomicUsize = AtomicUsize::new(0);
static VEZES: AtomicUsize = AtomicUsize::new(0);
unsafe extern "system" fn meu(i: i32) -> u32 {
    VEZES.fetch_add(1, Ordering::Relaxed);
    let f: unsafe extern "system" fn(i32) -> u32 = std::mem::transmute(ORIG.load(Ordering::SeqCst));
    f(i) ^ 0x1
}

unsafe fn proc(m: &str, n: &str) -> usize {
    let h = LoadLibraryW(m.encode_utf16().chain([0]).collect::<Vec<_>>().as_ptr());
    GetProcAddress(h, format!("{n}\0").as_ptr()).map(|f| f as usize).unwrap_or(0)
}

#[test]
fn liga_e_desliga_com_threads_chamando() {
    unsafe {
        let alvo = proc("user32.dll", "GetSysColor");
        let certo = GetSysColor(5);
        let fim = &AtomicBool::new(false);
        let ruins = &AtomicUsize::new(0);
        std::thread::scope(|s| {
            for _ in 0..8 {
                s.spawn(move || while !fim.load(Ordering::Relaxed) {
                    let c = GetSysColor(5);
                    if c != certo && c != certo ^ 1 { ruins.fetch_add(1, Ordering::Relaxed); }
                });
            }
            let mut m = Motor::default();
            for v in 1..=60 {
                let o = m.preparar(v, alvo, meu as *const () as usize).unwrap();
                ORIG.store(o, Ordering::SeqCst);
                assert_eq!(GetSysColor(5), certo, "preparar não muda nada");
                assert!(m.aplicar());
                assert_eq!(GetSysColor(5), certo ^ 1);
                m.soltar(v);
                assert_eq!(GetSysColor(5), certo);
            }
            fim.store(true, Ordering::Relaxed);
        });
        assert_eq!(ruins.load(Ordering::SeqCst), 0);
        assert!(VEZES.load(Ordering::SeqCst) > 0);
    }
}

#[test]
fn todas_as_que_os_mods_usam() {
    unsafe {
        let mut m = Motor::default();
        let mut ruins = vec![];
        for (dll, nomes) in [
            ("user32.dll", "BeginPaint ValidateRect ValidateRgn RedrawWindow UpdateWindow ScrollWindow ScrollWindowEx ShowWindow SetWindowPos DispatchMessageW DispatchMessageA InvalidateRect CreateWindowExW CreateWindowExA GetSysColorBrush FillRect DefWindowProcW DefWindowProcA DefFrameProcW DefFrameProcA"),
            ("gdi32.dll", "CreateSolidBrush CreatePen SetBkColor"),
            ("uxtheme.dll", "OpenThemeData OpenThemeDataForDpi OpenThemeDataEx CloseThemeData DrawThemeBackground DrawThemeBackgroundEx DrawThemeText DrawThemeTextEx SetWindowTheme"),
            ("kernelbase.dll", "LoadLibraryExW CreateFileW CreateFile2"),
            ("d3d12.dll", "D3D12CreateDevice"),
        ] {
            for n in nomes.split(' ') {
                let a = proc(dll, n);
                assert!(a != 0, "{n}");
                if let Err(e) = m.preparar(1, a, a) { ruins.push(format!("{dll}!{n}: {e}")); }
            }
        }
        assert!(ruins.is_empty(), "{ruins:#?}");
    }
}

/// Dois mods na mesma função, e o de baixo sai primeiro.
#[test]
fn dois_na_mesma_funcao() {
    static A: AtomicUsize = AtomicUsize::new(0);
    static B: AtomicUsize = AtomicUsize::new(0);
    type F = unsafe extern "system" fn(i32) -> i32;
    unsafe extern "system" fn a(i: i32) -> i32 { std::mem::transmute::<usize, F>(A.load(Ordering::SeqCst))(i) + 1000 }
    unsafe extern "system" fn b(i: i32) -> i32 { std::mem::transmute::<usize, F>(B.load(Ordering::SeqCst))(i) + 20000 }
    unsafe {
        let alvo = proc("user32.dll", "GetSystemMetrics");
        let c = GetSystemMetrics(4);
        let mut m = Motor::default();
        A.store(m.preparar(1, alvo, a as *const () as usize).unwrap(), Ordering::SeqCst);
        assert!(m.aplicar());
        B.store(m.preparar(2, alvo, b as *const () as usize).unwrap(), Ordering::SeqCst);
        assert!(m.aplicar());
        assert_eq!(GetSystemMetrics(4), c + 21000);
        m.soltar(1);
        assert_eq!(GetSystemMetrics(4), c + 20000);
        A.store(m.preparar(3, alvo, a as *const () as usize).unwrap(), Ordering::SeqCst);
        assert!(m.aplicar());
        assert_eq!(GetSystemMetrics(4), c + 21000);
        m.soltar(2);
        m.soltar(3);
        assert_eq!(GetSystemMetrics(4), c);
    }
}

#[test]
fn recusa_o_que_nao_da() {
    unsafe {
        let mut m = Motor::default();
        assert!(m.preparar(1, 0x1000, 1).is_err());
        let dado = Box::new(5u64);
        assert!(m.preparar(1, &*dado as *const u64 as usize, 1).is_err());
    }
}
