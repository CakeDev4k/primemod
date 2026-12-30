//! Acha os pontos certos em todo Premiere instalado, sem abrir nenhum. Versão nova na máquina entra sozinha.
use motor::alcas::{achar, Exe};
use std::path::PathBuf;

fn instalados() -> Vec<(String, PathBuf)> {
    let mut v: Vec<_> = std::fs::read_dir("C:\\Program Files\\Adobe").into_iter().flatten().flatten()
        .filter_map(|p| Some((p.file_name().to_str()?.strip_prefix("Adobe Premiere Pro ")?.to_string(), p.path().join("Adobe Premiere Pro.exe"))))
        .filter(|(a, p)| a.parse::<u32>().is_ok_and(|a| a >= 2024) && p.is_file()).collect();
    v.sort();
    v
}
#[test]
fn acha_nos_premieres_instalados() {
    // Conferidos à mão no 24.0.0, 26.5.0 e 27.0.1. O Premiere se atualiza sozinho: se falhar por endereço novo, compare as
    // funções com as de outra versão antes de trocar.
    let conferidos = [
        ("2024", [("ScriptLayerPPro.dll", 0x7bff0usize), ("Backend.dll", 0x4f6ca0), ("Backend.dll", 0x516fd0)], 0x18),
        ("2026", [("Adobe Premiere Pro.exe", 0x18417ca0), ("Adobe Premiere Pro.exe", 0x19544e30), ("Adobe Premiere Pro.exe", 0x19d1abf0)], 0x10),
        ("2027", [("Adobe Premiere Pro.exe", 0x18533cf0), ("Adobe Premiere Pro.exe", 0x196ca790), ("Adobe Premiere Pro.exe", 0x19f12b70)], 0x10),
    ];
    let mut faltou = Vec::new();
    for (ano, exe) in instalados() {
        let t = std::time::Instant::now();
        let r = achar(&exe);
        println!("{ano}: {r:x?} em {:?} (data {:08x})", t.elapsed(), Exe::abrir(&exe).unwrap().data);
        let Some(r) = r else { faltou.push(ano); continue };
        if let Some((_, e, l)) = conferidos.iter().find(|c| c.0 == ano) { assert_eq!(r.lista, *l, "{ano}"); for (p, (a, v)) in [&r.pega, &r.aplica, &r.raiz].into_iter().zip(e) { assert_eq!((p.arquivo.as_str(), p.rva), (*a, *v), "{ano}"); } }
    }
    assert!(faltou.is_empty(), "sem as alças em: {faltou:?}");
}
#[test]
fn recusa_outro_programa() { assert_eq!(achar("C:\\Windows\\notepad.exe".as_ref()), None); }
