//! Acha o ponto certo nos Premieres instalados (sem abrir nenhum).
#[test]
fn acha_nos_premieres_instalados() {
    let mut vistos = 0;
    for (ano, esperado) in [(2026, [0x18417ee0usize, 0x19558260, 0x19d2dfa0]), (2027, [0x18533cf0, 0x196ca790, 0x19f12b70])] {
        let p = format!("C:\\Program Files\\Adobe\\Adobe Premiere Pro {ano}\\Adobe Premiere Pro.exe");
        let Some(mut e) = motor::alcas::Exe::abrir(p.as_ref()) else { continue };
        let t = std::time::Instant::now();
        let r = e.achar();
        println!("{ano}: {:x?} em {:?} (selo {:08x})", r, t.elapsed(), e.data);
        assert_eq!(r, Some(motor::alcas::Pontos { pega: esperado[0], aplica: esperado[1], raiz: esperado[2] }));
        vistos += 1;
    }
    println!("{vistos} versões conferidas");
}
#[test]
fn recusa_outro_programa() {
    let mut e = motor::alcas::Exe::abrir("C:\\Windows\\notepad.exe".as_ref()).unwrap();
    assert_eq!(e.achar(), None);
}
