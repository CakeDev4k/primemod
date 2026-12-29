//! O que o painel escreve e lê: HKCU\Software\ThresholdMods.
use windows_sys::Win32::System::Registry::*;

pub const RAIZ: &str = "Software\\ThresholdMods";
pub fn w(s: &str) -> Vec<u16> { s.encode_utf16().chain([0]).collect() }

pub fn ler(chave: &str, nome: &str) -> Option<String> {
    unsafe {
        let mut b = vec![0u16; 2048];
        let mut t = (b.len() * 2) as u32;
        let r = RegGetValueW(HKEY_CURRENT_USER, w(chave).as_ptr(), w(nome).as_ptr(), RRF_RT_REG_SZ, std::ptr::null_mut(), b.as_mut_ptr() as _, &mut t);
        if r != 0 { return None; }
        Some(String::from_utf16_lossy(&b[..(t as usize / 2).saturating_sub(1)]))
    }
}

pub fn gravar(chave: &str, nome: &str, valor: &str) {
    let v = w(valor);
    unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, w(chave).as_ptr(), w(nome).as_ptr(), REG_SZ, v.as_ptr() as _, (v.len() * 2) as u32); }
}
