//! Põe o motor no Premiere que abriu este programa (ou no do pid dado) e sai.
//! Não precisa de administrador. Com `--copia`, só confere e deixa a cópia pronta: quem a põe para dentro é o script do Premiere.
//! Sem isso, usa o gancho de mensagens do Windows. É a reserva: a tabela de ganchos é curta, vale para todos os programas da sessão, e
//! cheia recusa qualquer arquivo novo (erro 126) até a pessoa sair da conta. Aconteceu nesta máquina em 31/12/2026.
#![windows_subsystem = "windows"]
use motor::ficha::sha256;
use motor::registro::{gravar, w, RAIZ};
use windows_sys::Win32::Foundation::*;
use windows_sys::Win32::System::Diagnostics::ToolHelp::*;
use windows_sys::Win32::System::LibraryLoader::*;
use windows_sys::Win32::System::Threading::*;
use windows_sys::Win32::UI::WindowsAndMessaging::*;

unsafe fn processos() -> Vec<(u32, u32, String)> {
    let mut v = vec![];
    let s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    let mut e: PROCESSENTRY32W = std::mem::zeroed();
    e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
    let mut tem = Process32FirstW(s, &mut e);
    while tem != 0 {
        let n = e.szExeFile.iter().position(|c| *c == 0).unwrap_or(0);
        v.push((e.th32ProcessID, e.th32ParentProcessID, String::from_utf16_lossy(&e.szExeFile[..n])));
        tem = Process32NextW(s, &mut e);
    }
    CloseHandle(s);
    v
}
fn premiere(n: &str) -> bool { n == "Adobe Premiere Pro.exe" || n == "Adobe Premiere Pro (Beta).exe" }

unsafe extern "system" fn janela(h: HWND, p: LPARAM) -> i32 {
    let r = &mut *(p as *mut (u32, u32));
    let mut pid = 0;
    let tid = GetWindowThreadProcessId(h, &mut pid);
    if pid == r.0 && IsWindowVisible(h) != 0 && GetWindowLongPtrW(h, GWL_STYLE) as u32 & WS_CAPTION == WS_CAPTION { r.1 = tid; return 0; }
    1
}
unsafe fn dentro(pid: u32) -> bool {
    let h = OpenEventW(0x0010_0000, 0, w(&format!("Local\\ThresholdMods-motor-{pid}")).as_ptr());
    if h.is_null() { return false; }
    CloseHandle(h);
    true
}

fn main() {
    let codigo = unsafe { rodar() };
    std::process::exit(codigo);
}

// 0 pronto, 2 não achou o Premiere, 3 sem janela, 4 o Windows recusou, 5 o motor não entrou, 6 motor.dll incompleto ou trocado, 7 a cópia está pronta.
unsafe fn rodar() -> i32 {
    let ps = processos();
    let mut pid = std::env::args().skip(1).find_map(|a| a.parse().ok()).unwrap_or(0u32);
    if pid == 0 {
        let mut p = GetCurrentProcessId();
        for _ in 0..8 {
            let Some(e) = ps.iter().find(|e| e.0 == p) else { break };
            if premiere(&e.2) { pid = p; break; }
            p = e.1;
        }
    }
    if !ps.iter().any(|e| e.0 == pid && premiere(&e.2)) { return 2; }
    // O agente do painel precisa saber qual Premiere é o dele.
    { use std::io::Write; let _ = writeln!(std::io::stdout(), "{pid}"); }
    // Antes de sair cedo: o motor já dentro lê os mods desta pasta.
    let Some(pasta) = std::env::current_exe().ok().and_then(|e| e.parent().map(|p| p.to_path_buf())) else { return 4 };
    gravar(&format!("{RAIZ}\\Motor"), "Pasta", &pasta.to_string_lossy());
    if dentro(pid) { return 0; }
    // A janela principal pode ainda não existir: o painel chama isto junto com a abertura.
    let mut r = (pid, 0u32);
    for _ in 0..240 {
        EnumWindows(Some(janela), &mut r as *mut _ as LPARAM);
        if r.1 != 0 { break; }
        Sleep(250);
    }
    if r.1 == 0 { return 3; }
    // Cópia, para a atualização da extensão não esbarrar num arquivo em uso.
    let exec = std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("ThresholdMods").join("exec");
    let _ = std::fs::create_dir_all(&exec);
    let copia = exec.join(format!("motor-{pid}.dll"));
    let (Ok(dll), Ok(certo)) = (std::fs::read(pasta.join("motor.dll")), std::fs::read_to_string(pasta.join("motor.sha256"))) else { return 6 };
    if sha256(&dll).as_deref() != Some(certo.trim()) { return 6; }
    let _ = std::fs::write(&copia, &dll);
    if std::env::args().any(|a| a == "--copia") { return 7; }
    let dll = LoadLibraryW(w(&copia.to_string_lossy()).as_ptr());
    if dll.is_null() { return 4; }
    let Some(f) = GetProcAddress(dll, c"th_entrada".as_ptr() as *const u8) else { return 4 };
    let g = SetWindowsHookExW(WH_GETMESSAGE, Some(std::mem::transmute(f)), dll, r.1);
    if g.is_null() { return 4; }
    let mut ok = false;
    for _ in 0..300 {
        PostThreadMessageW(r.1, WM_NULL, 0, 0);
        Sleep(100);
        if dentro(pid) { ok = true; break; }
    }
    UnhookWindowsHookEx(g);
    if ok { 0 } else { 5 }
}
