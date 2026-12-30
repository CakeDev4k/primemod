//! A marca de uma função do Premiere, para pôr no mod. Só lê o arquivo; não abre o programa.
//!   cargo run --release --offline --example marca -- "<Adobe Premiere Pro.exe>" "Classe@@" <desvio> <número>
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let r = (|| {
        let mut e = motor::alcas::Exe::abrir(a.first()?.as_ref())?;
        let f = e.virtual_de(0x1_4000_0000, a.get(1)?, a.get(2)?.parse().ok()?, a.get(3)?.parse().ok()?)?;
        Some((f, motor::marca::marca(&mut e, f)?))
    })();
    match r {
        Some((f, m)) => println!("{m}  (função em {f:x})"),
        None => { eprintln!("Não achei. Uso: marca <Premiere.exe> <Classe@@> <desvio> <número>"); std::process::exit(1); }
    }
}
