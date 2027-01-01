//! O que se confere antes de pôr um mod no Premiere: a versão e o próprio arquivo.
//! `<id>.ficha` é gravada pela montagem ao lado da DLL.
use std::collections::BTreeMap;
use std::path::Path;
use windows_sys::Win32::Security::Cryptography::{BCryptHash, BCRYPT_SHA256_ALG_HANDLE};
use windows_sys::Win32::Storage::FileSystem::*;

pub fn sha256(b: &[u8]) -> Option<String> {
    let mut r = [0u8; 32];
    let s = unsafe { BCryptHash(BCRYPT_SHA256_ALG_HANDLE, std::ptr::null(), 0, b.as_ptr(), b.len() as u32, r.as_mut_ptr(), 32) };
    (s == 0).then(|| r.iter().map(|x| format!("{x:02x}")).collect())
}

#[derive(Default, Debug)]
pub struct Ficha { pub id: String, pub arquivos: BTreeMap<String, String>, pub versao: String, pub sha256: String, de: Vec<u32>, ate: Vec<u32>, pub firme: bool }

fn partes(v: &str) -> Option<Vec<u32>> { v.split('.').map(|p| p.trim().parse().ok()).collect() }
/// Só as partes escritas no limite são comparadas.
fn entre(v: &[u32], de: &[u32], ate: &[u32]) -> bool {
    let (d, a) = (de.len().min(v.len()), ate.len().min(v.len()));
    v[..d] >= de[..d] && v[..a] <= ate[..a]
}
/// As versões de um mod desligadas à distância. Cada regra, separada por ";": "de,até,Premiere de,Premiere até", e vazio é sem limite.
/// Quem confere a assinatura e escreve é o painel escondido (js/avisos.js, com a mesma conta em `bate`). Regra que não se entende não
/// desliga ninguém.
pub fn barrada(regras: &str, versao: &str, premiere: [u32; 3]) -> bool {
    let limite = |t: &str| if t.is_empty() { Some(vec![]) } else { partes(t) };
    let Some(v) = partes(versao) else { return false };
    regras.split(';').any(|r| {
        let l: Option<Vec<_>> = r.split(',').map(limite).collect();
        l.is_some_and(|l| l.len() == 4 && entre(&v, &l[0], &l[1]) && entre(&premiere, &l[2], &l[3]))
    })
}

impl Ficha {
    /// Nada se a ficha falta ou não se entende: sem ela não dá para conferir, e o mod não entra.
    pub fn de_texto(t: &str) -> Option<Ficha> {
        let mut f = Ficha::default();
        for (n, v) in t.lines().filter_map(|l| l.split_once('=')) {
            match n {
                "id" => f.id = v.into(),
                "versao" => f.versao = v.into(),
                "sha256" => f.sha256 = v.into(),
                "de" => f.de = partes(v)?,
                "ate" => f.ate = partes(v)?,
                "firme" => f.firme = v == "1",
                _ => if let Some(a) = n.strip_prefix("arquivo:") { f.arquivos.insert(a.into(), v.into()); }
            }
        }
        (f.sha256.len() == 64).then_some(f)
    }
    pub fn ler(mods: &Path, id: &str) -> Option<Ficha> { Ficha::de_texto(&std::fs::read_to_string(mods.join(format!("{id}.ficha"))).ok()?) }

    /// "até 27.0" inclui o 27.0.1: só as partes escritas são comparadas.
    pub fn aceita(&self, v: [u32; 3]) -> bool {
        entre(&v, &self.de, &self.ate)
    }
}

/// A versão do programa em que estamos, ou zeros.
pub fn versao_daqui() -> [u32; 3] {
    let nada = [0; 3];
    let Ok(exe) = std::env::current_exe() else { return nada };
    let f = crate::registro::w(&exe.to_string_lossy());
    unsafe {
        let n = GetFileVersionInfoSizeW(f.as_ptr(), std::ptr::null_mut());
        if n == 0 { return nada; }
        let mut b = vec![0u64; n as usize / 8 + 1];
        if GetFileVersionInfoW(f.as_ptr(), 0, n, b.as_mut_ptr() as _) == 0 { return nada; }
        let (mut p, mut t) = (std::ptr::null_mut(), 0);
        if VerQueryValueW(b.as_ptr() as _, crate::registro::w("\\").as_ptr(), &mut p, &mut t) == 0 || (t as usize) < std::mem::size_of::<VS_FIXEDFILEINFO>() { return nada; }
        let i = &*(p as *const VS_FIXEDFILEINFO);
        [i.dwFileVersionMS >> 16, i.dwFileVersionMS & 0xffff, i.dwFileVersionLS >> 16]
    }
}
pub fn escrita(v: [u32; 3]) -> String { format!("{}.{}.{}", v[0], v[1], v[2]) }

#[cfg(test)]
mod testes {
    use super::*;
    fn f(extra: &str) -> Ficha { Ficha::de_texto(&format!("versao=0.1.0\n{extra}sha256={}\n", "0".repeat(64))).unwrap() }

    #[test]
    fn faixa_de_versoes() {
        let s = f("de=27.0\nate=27.0\n");
        assert!(s.aceita([27, 0, 0]) && s.aceita([27, 0, 9]) && !s.aceita([27, 1, 0]) && !s.aceita([26, 5, 3]) && !s.aceita([0; 3]));
        let s = f("de=27.0.1\nate=27.0.1\n");
        assert!(s.aceita([27, 0, 1]) && !s.aceita([27, 0, 0]) && !s.aceita([27, 0, 2]));
        assert!(f("ate=27.0\n").aceita([26, 5, 3]) && !f("ate=27.0\n").aceita([28, 0, 0]));
        assert!(f("").aceita([99, 0, 0]));
    }
    /// O testes/avisos.test.mjs lê estes casos daqui e cobra o mesmo do painel.
    #[test]
    fn desligado_a_distancia() {
        for (regras, versao, premiere, certo) in [
            (",0.3.1,,", "0.3.1", [27, 0, 1], true), (",0.3.1,,", "0.3.0", [27, 0, 1], true), (",0.3.1,,", "0.3.2", [27, 0, 1], false), (",0.3.1,,", "0.4.0", [14, 0, 0], false),
            ("0.3.0,0.3.1,,", "0.2.9", [27, 0, 1], false), ("0.3.0,0.3.1,,", "0.3.0", [27, 0, 1], true), (",0.3,,", "0.3.9", [27, 0, 1], true), (",,,", "9.9.9", [14, 0, 0], true),
            (",0.3.1,27.0,", "0.3.1", [26, 5, 0], false), (",0.3.1,27.0,", "0.3.1", [27, 0, 1], true), (",0.3.1,,24.6", "0.3.1", [24, 6, 4], true), (",0.3.1,,24.6", "0.3.1", [25, 0, 0], false),
            (",0.1.0,,;0.3.0,0.3.1,,", "0.3.1", [27, 0, 1], true), ("", "0.3.1", [27, 0, 1], false), (",0.3.1", "0.3.1", [27, 0, 1], false), (",x,,", "0.3.1", [27, 0, 1], false), (",0.3.1,,", "", [27, 0, 1], false),
        ] { assert_eq!(barrada(regras, versao, premiere), certo, "{regras} {versao} {premiere:?}"); }
    }
    #[test]
    fn ficha_ruim_nao_passa() {
        assert!(Ficha::de_texto("").is_none());
        assert!(Ficha::de_texto("versao=1\nsha256=abc\n").is_none());
        assert!(Ficha::de_texto(&format!("ate=tudo\nsha256={}\n", "0".repeat(64))).is_none());
    }
    #[test]
    fn sha256_conhecido() {
        assert_eq!(sha256(b"abc").unwrap(), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
}
