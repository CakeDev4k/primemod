//! A impressão digital de uma função do Premiere: diz se ela ainda é a que o mod conhece.
//!
//! O nome da classe costuma durar entre versões, mas o número da função na tabela pode andar, e então o mod
//! interceptaria outra. A marca resume as instruções sem o que muda só porque o programa foi montado de novo
//! (endereços). Deslocamento dentro de objeto entra: se ele muda, o mod leria o lugar errado.
//!
//! Lê o arquivo, e não a memória: lá a função pode já estar interceptada por outro mod.

use crate::alcas::Exe;
use iced_x86::{Decoder, DecoderOptions, FlowControl, Instruction, Mnemonic, OpKind, Register};

const MAIOR: usize = 0x20000;

fn resumir(i: &Instruction, r: &mut Vec<u8>) {
    r.extend((i.code() as u16).to_le_bytes());
    for n in 0..i.op_count() {
        let k = i.op_kind(n);
        r.push(k as u8);
        match k {
            OpKind::Register => r.extend((i.op_register(n) as u16).to_le_bytes()),
            OpKind::NearBranch16 | OpKind::NearBranch32 | OpKind::NearBranch64 => {}
            OpKind::Memory => {
                r.extend((i.memory_base() as u16).to_le_bytes());
                r.extend((i.memory_index() as u16).to_le_bytes());
                r.push(i.memory_index_scale() as u8);
                r.push(i.segment_prefix() as u8);
                // Com índice e número grande é uma tabela de saltos, que guarda endereço do programa.
                let d = i.memory_displacement64();
                if !i.is_ip_rel_memory_operand() && !(i.memory_index() != Register::None && d > 0x10000 && d < 0x8000_0000) { r.extend(d.to_le_bytes()); }
            }
            _ => if let Ok(v) = i.try_immediate(n) { r.extend(v.to_le_bytes()); },
        }
    }
}

/// None: o endereço não é código que dê para ler inteiro.
pub fn marca(e: &mut Exe, rva: usize) -> Option<String> {
    let (mut alvo, mut r) = (rva, Vec::new());
    // Conserto do "this" ou desvio puro: o corpo está adiante.
    for _ in 0..2 {
        let b = e.ler(alvo, 16)?;
        let mut d = Decoder::with_ip(64, &b, alvo as u64, DecoderOptions::NONE);
        let mut i = d.decode();
        let ajuste = matches!(i.mnemonic(), Mnemonic::Sub | Mnemonic::Add) && i.op0_register() == Register::RCX && i.op1_kind() != OpKind::Register;
        let primeira = i;
        if ajuste { i = d.decode(); }
        if i.is_invalid() || !i.is_jmp_short_or_near() { break; }
        if ajuste { resumir(&primeira, &mut r); }
        alvo = i.near_branch_target() as usize;
    }
    let tam = e.tamanho_de(alvo);
    if tam.is_some_and(|n| n == 0 || n > MAIOR) { return None; }
    let b = match tam { Some(n) => e.ler(alvo, n)?, None => (4..=10).rev().find_map(|p| e.ler(alvo, 1 << p))? };
    let mut d = Decoder::with_ip(64, &b, alvo as u64, DecoderOptions::NONE);
    let mut fim = false;
    while d.can_decode() {
        let i = d.decode();
        if i.is_invalid() { return None; }
        resumir(&i, &mut r);
        // Função folha não tem tabela de tamanho: acaba no primeiro retorno.
        if tam.is_none() && matches!(i.flow_control(), FlowControl::Return | FlowControl::IndirectBranch | FlowControl::UnconditionalBranch) { fim = true; break; }
    }
    if tam.is_none() && !fim { return None; }
    crate::ficha::sha256(&r).map(|h| h[..16].to_string())
}

/// Várias marcas, separadas por espaço: uma por versão testada em que a função mudou.
pub fn aceita(marcas: &str, m: &str) -> bool { marcas.split_whitespace().any(|x| x == m) }
