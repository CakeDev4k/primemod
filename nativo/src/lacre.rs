//! Mod instalado: uma pasta com o lacre (a ficha com o SHA-256 de cada arquivo) e a assinatura dele.
//! ECDSA P-256 porque o Windows e o Node já sabem conferir, sem biblioteca nova.
use crate::ficha::{sha256, Ficha};
use std::path::Path;
use windows_sys::Win32::Security::Cryptography::*;

/// X e Y da chave de quem publica. Só zeros = nenhuma chave escolhida, e nada instalado entra.
static CHAVE: &str = include_str!("../../chave-publica.txt");
pub const COMECO: &str = "primemod-mod 1\n";

fn de_hex(t: &str) -> Option<Vec<u8>> {
    let t = t.trim();
    if t.len() % 2 != 0 || !t.is_ascii() { return None; }
    (0..t.len() / 2).map(|i| u8::from_str_radix(&t[i * 2..i * 2 + 2], 16).ok()).collect()
}

pub fn conferir_com(chave: &str, texto: &[u8], assinatura: &[u8]) -> bool {
    let Some(xy) = de_hex(chave).filter(|c| c.len() == 64 && c.iter().any(|b| *b != 0)) else { return false };
    let Some(h) = sha256(texto).and_then(|h| de_hex(&h)) else { return false };
    if assinatura.len() != 64 { return false; }
    let mut b = BCRYPT_ECDSA_PUBLIC_P256_MAGIC.to_le_bytes().to_vec();
    b.extend(32u32.to_le_bytes());
    b.extend(xy);
    unsafe {
        let mut k: BCRYPT_KEY_HANDLE = std::ptr::null_mut();
        if BCryptImportKeyPair(BCRYPT_ECDSA_P256_ALG_HANDLE, std::ptr::null_mut(), BCRYPT_ECCPUBLIC_BLOB, &mut k, b.as_ptr(), b.len() as u32, 0) != 0 { return false; }
        let r = BCryptVerifySignature(k, std::ptr::null(), h.as_ptr(), h.len() as u32, assinatura.as_ptr(), 64, 0);
        BCryptDestroyKey(k);
        r == 0
    }
}

/// A ficha de um mod instalado, só se a assinatura vale e o lacre é mesmo desta pasta.
pub fn ler(pasta: &Path, id: &str) -> Option<Ficha> {
    let t = std::fs::read(pasta.join("lacre.txt")).ok()?;
    if !conferir_com(std::hint::black_box(CHAVE), &t, &std::fs::read(pasta.join("lacre.assinatura")).ok()?) { return None; }
    let t = String::from_utf8(t).ok()?;
    Ficha::de_texto(t.strip_prefix(COMECO)?).filter(|f| f.id == id)
}

/// Um arquivo da pasta, só se é o que o lacre diz.
pub fn arquivo(pasta: &Path, ficha: &Ficha, nome: &str) -> Option<Vec<u8>> {
    let b = std::fs::read(pasta.join(nome)).ok()?;
    (sha256(&b)? == *ficha.arquivos.get(nome)?).then_some(b)
}

#[cfg(test)]
mod testes {
    use super::*;
    // Do RFC 6979, A.2.5: P-256, SHA-256, mensagem "sample".
    const XY: &str = "60FED4BA255A9D31C961EB74C6356D68C049B8923B61FA6CE669622E60F29FB67903FE1008B8BC99A41AE9E95628BC64F2F1B20C2D7E9F5177A3C294D4462299";
    const RS: &str = "EFD48B2AACB6A8FD1140DD9CD45E81D69D2C877B56AAF991C34D0EA84EAF3716F7CB1C942D657C41D436C7A1B6E29F65F3E900DBB9AFF4064DC4AB2F843ACDA8";

    #[test]
    fn assinatura_conhecida() {
        let s = de_hex(RS).unwrap();
        assert!(conferir_com(XY, b"sample", &s));
        assert!(!conferir_com(XY, b"samplE", &s) && !conferir_com(XY, b"sample", &s[..63]));
        let mut r = s.clone(); r[5] ^= 1;
        assert!(!conferir_com(XY, b"sample", &r));
        assert!(!conferir_com(&"0".repeat(128), b"sample", &s) && !conferir_com("", b"sample", &s));
        assert!(!conferir_com(&"0".repeat(128), b"sample", &[0; 64]));
    }
}
