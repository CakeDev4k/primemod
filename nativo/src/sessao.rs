//! Quais mods estavam ligados neste Premiere, num arquivo que sobrevive à queda.
//! Quem sabe se houve queda é o Windows, ou o próprio motor (queda.rs); o agente cruza tudo na abertura seguinte (js/quedas.js).
use std::io::Write;
use std::path::PathBuf;
use windows_sys::Win32::Foundation::FILETIME;
use windows_sys::Win32::System::Threading::*;

pub struct Sessao(Option<PathBuf>);

fn agora() -> u64 { std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) }

impl Sessao {
    /// O nome leva o número do processo e a hora exata em que ele abriu: é como o Windows o identifica.
    pub fn abrir(dados: &std::path::Path, premiere: &str) -> Sessao {
        let z = FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 };
        let (mut c, mut a, mut b, mut d) = (z, z, z, z);
        if unsafe { GetProcessTimes(GetCurrentProcess(), &mut c, &mut a, &mut b, &mut d) } == 0 { return Sessao(None); }
        let pasta = dados.join("sessoes");
        let _ = std::fs::create_dir_all(&pasta);
        let nasceu = (c.dwHighDateTime as u64) << 32 | c.dwLowDateTime as u64;
        let s = Sessao(Some(pasta.join(format!("{}-{nasceu:x}.txt", std::process::id()))));
        s.linha(&format!("premiere\t{premiere}\t{}", env!("CARGO_PKG_VERSION")));
        s
    }
    pub fn arquivo(&self) -> Option<&std::path::Path> { self.0.as_deref() }
    fn linha(&self, t: &str) {
        let Some(f) = &self.0 else { return };
        if let Ok(mut a) = std::fs::OpenOptions::new().create(true).append(true).open(f) { let _ = writeln!(a, "{t}"); }
    }
    pub fn entrou(&self, id: &str, versao: &str) { self.linha(&format!("+\t{id}\t{versao}\t{}", agora())); }
    pub fn saiu(&self, id: &str) { self.linha(&format!("-\t{id}\t\t{}", agora())); }
}
