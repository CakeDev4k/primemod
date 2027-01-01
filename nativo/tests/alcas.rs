//! Acha os pontos certos em todo Premiere instalado, sem abrir nenhum. Versão nova na máquina entra sozinha.
use motor::alcas::{achar, Conta, Exe};
use std::path::PathBuf;

fn instalados() -> Vec<(String, PathBuf)> {
    let mut v: Vec<_> = std::fs::read_dir("C:\\Program Files\\Adobe").into_iter().flatten().flatten()
        .filter_map(|p| Some((p.file_name().to_str()?.strip_prefix("Adobe Premiere Pro ")?.to_string(), p.path().join("Adobe Premiere Pro.exe"))))
        .filter(|(a, p)| a.parse::<u32>().is_ok_and(|a| a >= 2020) && p.is_file()).collect();
    v.sort();
    v
}
#[test]
fn acha_nos_premieres_instalados() {
    // Conferidos à mão no 14.9.0, 24.0.0, 25.5.0, 26.5.0 e 27.0.1. O Premiere se atualiza sozinho: se falhar por endereço novo, compare as
    // funções com as de outra versão antes de trocar.
    let conferidos = [
        ("2020", [("ScriptLayerPPro.dll", 0xbdfd0usize), ("Backend.dll", 0x32c9a0), ("Backend.dll", 0x33e940)], 0x10),
        ("2024", [("ScriptLayerPPro.dll", 0x7bff0), ("Backend.dll", 0x4f6ca0), ("Backend.dll", 0x516fd0)], 0x18),
        ("2025", [("ScriptLayerPPro.dll", 0xa9df0), ("Backend.dll", 0x4f8090), ("Backend.dll", 0x5155a0)], 0x18),
        ("2026", [("Adobe Premiere Pro.exe", 0x18417ca0), ("Adobe Premiere Pro.exe", 0x19544e30), ("Adobe Premiere Pro.exe", 0x19d1abf0)], 0x10),
        ("2027", [("Adobe Premiere Pro.exe", 0x18533cf0), ("Adobe Premiere Pro.exe", 0x196ca790), ("Adobe Premiere Pro.exe", 0x19f12b70)], 0x10),
    ];
    let mut faltou = Vec::new();
    for (ano, exe) in instalados() {
        let t = std::time::Instant::now();
        let r = achar(&exe);
        println!("{ano}: {r:x?} em {:?} (data {:08x})", t.elapsed(), Exe::abrir(&exe).unwrap().data);
        let Some(r) = r else { faltou.push(ano); continue };
        // O 2020 conta as referências no próprio objeto, e lá o keyframe fica três palavras antes. Trocado, o lugar errado seria escrito.
        // No 25.5.0 os dados da ação ganharam uma tabela própria no começo, e ele foi uma palavra adiante: com o 6 de sempre, nenhum
        // keyframe novo ou movido entrava ("O Premiere recusou este keyframe.").
        let forma = match ano.as_str() { "2020" => (Conta::NoObjeto, 3), "2025" => (Conta::AoLado, 7), _ => (Conta::AoLado, 6) };
        if let Some((_, e, l)) = conferidos.iter().find(|c| c.0 == ano) { assert_eq!((r.lista, (r.conta, r.keyframe)), (*l, forma), "{ano}"); for (p, (a, v)) in [&r.pega, &r.aplica, &r.raiz].into_iter().zip(e) { assert_eq!((p.arquivo.as_str(), p.rva), (*a, *v), "{ano}"); } }
    }
    assert!(faltou.is_empty(), "sem as alças em: {faltou:?}");
}
/// O que os mods pedem ao motor (thVirtual) para ler o Effect Controls: a lista, a área dos keyframes e a altura de um item.
/// Conferidas à mão no 14.9.0, no 24.0.0 e no 25.5.0; nas de um arquivo só, a busca é a mesma e a DLL não existe.
#[test]
fn acha_o_effect_controls_nas_versoes_de_dlls() {
    let conferidos = [("2020", 32, 0xa89a0usize, 0x67d70usize, 5), ("2024", 28, 0xbe570, 0x66b90, 4), ("2025", 29, 0xcdbf0, 0x700f0, 2)];
    for (ano, exe) in instalados() {
        let Some((_, desenha, lista, area, altura)) = conferidos.iter().find(|c| c.0 == ano) else { continue };
        let mut e = Exe::abrir(&exe.with_file_name("HandlerEffectControls.dll")).unwrap();
        assert_eq!(e.virtual_de("EffectControlsListView@HandlerEffectControls@@", Some(8), 0, *desenha), Some(*lista), "{ano}");
        assert_eq!(e.virtual_de("EffectControlsKeyframeView@HandlerEffectControls@@", Some(8), 0, *desenha), Some(*area), "{ano}");
        assert!(Exe::abrir(&exe.with_file_name("HSL.dll")).unwrap().virtual_de("EffectItem@HSL@@", Some(0), 0, *altura).is_some(), "{ano}");
    }
}
/// No Premiere de um arquivo só, quem diz o lugar de um pedaço de painel é a função 7 da tabela (nativo/compat/lugar.h). O campo que ela lê
/// muda de endereço entre o 26.5 e o 27.0.1; o começo do código, não. Reprovou numa versão nova? Os mods do Effect Controls ficariam mudos.
#[test]
fn a_funcao_do_lugar_e_a_mesma_nas_versoes_de_um_arquivo_so() {
    let h = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/compat/lugar.h")).unwrap();
    let codigo: Vec<u8> = h.split("codigo[] = {").nth(1).unwrap().split('}').next().unwrap().split(',').map(|x| u8::from_str_radix(x.trim().trim_start_matches("0x"), 16).unwrap()).collect();
    let na_tabela: usize = h.split("kNaTabela = ").nth(1).unwrap().split(';').next().unwrap().parse().unwrap();
    for (ano, exe) in instalados() {
        if exe.with_file_name("HandlerEffectControls.dll").exists() { continue; }
        let mut e = Exe::abrir(&exe).unwrap();
        let f = e.virtual_de("EffectControlsListView@HandlerEffectControls@@", Some(8), 0, na_tabela).expect(&ano);
        assert_eq!(e.ler(f, codigo.len()).unwrap(), codigo, "{ano}");
        assert_eq!(e.virtual_de("EffectControlsKeyframeView@HandlerEffectControls@@", Some(8), 0, na_tabela), Some(f), "{ano}: a área dos keyframes usa a mesma");
    }
}
#[test]
fn recusa_outro_programa() { assert_eq!(achar("C:\\Windows\\notepad.exe".as_ref()), None); }
