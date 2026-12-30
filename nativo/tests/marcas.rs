//! A impressão digital das funções (marca.rs): num programa inventado e nos Premieres instalados, sem abrir nenhum.
use motor::{alcas::Exe, marca::*};

/// Um .exe só com o que o leitor usa: código em 0x1000, tabela de tamanhos em 0x3000.
fn exe(codigo: &[(usize, &[u8])]) -> Exe {
    let mut b = vec![0u8; 0x4000];
    let mut p = |o: usize, v: u32| b[o..o + 4].copy_from_slice(&v.to_le_bytes());
    let pe = 0x80;
    p(0x3c, pe as u32); p(pe + 6, 2); p(pe + 20, 240);
    p(pe + 160, 0x3000); p(pe + 164, 12 * codigo.len() as u32);
    for (i, (va, tam, flags)) in [(0x1000u32, 0x2000u32, 0x2000_0000u32), (0x3000, 0x1000, 0)].into_iter().enumerate() {
        let o = pe + 24 + 240 + 40 * i;
        p(o + 8, tam); p(o + 12, va); p(o + 16, tam); p(o + 20, va); p(o + 36, flags);
    }
    for (i, (rva, c)) in codigo.iter().enumerate() { p(0x3000 + 12 * i, *rva as u32); p(0x3004 + 12 * i, (rva + c.len()) as u32); }
    for (rva, c) in codigo { b[*rva..rva + c.len()].copy_from_slice(c); }
    static N: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    let f = std::env::temp_dir().join(format!("marca-{}-{}.exe", std::process::id(), N.fetch_add(1, std::sync::atomic::Ordering::SeqCst)));
    std::fs::write(&f, &b).unwrap();
    Exe::abrir(&f).unwrap()
}
// lea rcx,[rip+a] ; call b ; mov eax,[rbx+campo] ; add eax,soma ; ret
fn corpo(a: u8, b: u8, campo: u8, soma: u8) -> Vec<u8> { vec![0x48, 0x8D, 0x0D, a, 0, 0, 0, 0xE8, b, 0, 0, 0, 0x8B, 0x43, campo, 0x83, 0xC0, soma, 0xC3] }

#[test]
fn endereco_nao_conta_e_o_resto_conta() {
    let de = |c: Vec<u8>| marca(&mut exe(&[(0x1100, &c)]), 0x1100).unwrap();
    let certa = de(corpo(1, 2, 0x20, 5));
    assert_eq!(certa, de(corpo(9, 7, 0x20, 5)), "só os endereços mudaram");
    assert_ne!(certa, de(corpo(1, 2, 0x28, 5)), "o campo do objeto mudou de lugar");
    assert_ne!(certa, de(corpo(1, 2, 0x20, 6)), "a conta mudou");
    let c = corpo(1, 2, 0x20, 5);
    assert_eq!(certa, marca(&mut exe(&[(0x1000, &[0xC3]), (0x1500, &c)]), 0x1500).unwrap(), "a função mudou de lugar");
}
#[test]
fn desvio_leva_ao_corpo() {
    let c = corpo(1, 2, 0x20, 5);
    // jmp 0x1100, e o mesmo com sub rcx,8 antes
    let m = |rva: usize, d: &[u8]| marca(&mut exe(&[(0x1000, d), (0x1100, &c)]), rva).unwrap();
    assert_eq!(m(0x1000, &[0xE9, 0xFB, 0, 0, 0]), m(0x1100, &[0xC3]));
    assert_ne!(m(0x1000, &[0x48, 0x83, 0xE9, 8, 0xE9, 0xF7, 0, 0, 0]), m(0x1100, &[0xC3]));
}
#[test]
fn o_que_nao_e_codigo_nao_tem_marca() {
    let mut e = exe(&[(0x1100, &[0x06, 0x06, 0x06])]);
    assert_eq!(marca(&mut e, 0x1100), None);
    assert_eq!(marca(&mut e, 0x9000), None);
    assert!(aceita("aa bb", "bb") && !aceita("aa bb", "b") && !aceita("aa", "") && !aceita("", ""));
}

/// Todo Th_Virtual dos mods, contra cada Premiere 2027 instalado. Falhou depois de uma atualização? A mensagem diz que mod
/// olhar. Confira a função no projeto de teste antes de pôr a marca nova: ela quer dizer "eu testei".
#[test]
fn marcas_dos_mods_valem_nos_premieres_instalados() {
    let mods = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../mods");
    let mut usos = vec![];
    for m in std::fs::read_dir(mods).unwrap().flatten() {
        let t = std::fs::read_to_string(m.path().join("mod.cpp")).unwrap_or_default();
        for p in t.split("Th_Virtual(\"").skip(1) {
            let p = p.split(')').next().unwrap();
            let (classe, resto) = p.split_once('"').unwrap();
            let v: Vec<&str> = resto.split(',').map(|x| x.trim().trim_matches('"')).collect();
            usos.push((m.file_name().into_string().unwrap(), classe.to_string(), v[1].parse::<u32>().unwrap(), v[2].parse::<usize>().unwrap(), v[3].to_string()));
        }
    }
    assert!(usos.len() >= 2, "nenhum uso achado: a busca deste teste quebrou");
    let mut ruins = vec![];
    for p in ["Adobe Premiere Pro 2027\\Adobe Premiere Pro.exe", "Adobe Premiere Pro (Beta)\\Adobe Premiere Pro (Beta).exe"] {
        let Some(mut e) = Exe::abrir(format!("C:\\Program Files\\Adobe\\{p}").as_ref()) else { continue };
        for (m, classe, d, i, marcas) in &usos {
            let tem = e.virtual_de(0x1_4000_0000, classe, *d, *i).and_then(|f| marca(&mut e, f)).unwrap_or("não achada".into());
            println!("{p}: {m} {classe}+{d}.{i} {tem}");
            if !aceita(marcas, &tem) { ruins.push(format!("{p}: {m} usa {classe}+{d}.{i}, que mudou. Agora: {tem}")); }
        }
    }
    assert!(ruins.is_empty(), "{}", ruins.join("\n"));
}
