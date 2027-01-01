//! Alças de keyframe de verdade.
//!
//! O script do Premiere sabe ler e mudar um keyframe, mas não mostra as alças.
//! Por dentro, `getValueAtKey` e `setInterpolationTypeAtKey` pedem uma cópia do
//! keyframe à mesma função. Completamos essa cópia no caminho; quem grava,
//! redesenha e registra o desfazer continua sendo o Premiere.
//!
//! O desvio só entra na primeira vez que o script pede, e só age no pedido
//! seguinte.
//!
//! Até o 26.2 o Premiere é um programa pequeno com centenas de DLLs; depois virou um arquivo só.
//! O código é o mesmo: muda em que arquivo cada parte mora (`parte`).
//!
//! O 2020 conta as referências de outro jeito (`Conta`), e por isso as ações têm outra forma lá.

use crate::registro::{gravar, ler};
use iced_x86::{Decoder, DecoderOptions, Instruction, Mnemonic, OpKind, Register};
use std::ffi::{c_char, c_void, CStr, CString};
use std::io::{Read, Seek, SeekFrom};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;
use windows_sys::Win32::System::LibraryLoader::*;

const DONO: usize = usize::MAX - 7;
const NOME: &[u8] = b"\0setInterpolationTypeAtKey\0";

struct Secao { va: usize, tam: usize, arq: usize, bruto: usize, exec: bool }

pub struct Exe { f: std::fs::File, secoes: Vec<Secao>, pub data: u32, base: u64, importa: usize, exporta: usize }

fn u32em(b: &[u8], o: usize) -> Option<u32> { Some(u32::from_le_bytes(b.get(o..o + 4)?.try_into().ok()?)) }

impl Exe {
    pub fn abrir(p: &std::path::Path) -> Option<Exe> {
        let mut f = std::fs::File::open(p).ok()?;
        let mut b = vec![0u8; 0x1000];
        f.read_exact(&mut b).ok()?;
        let pe = u32em(&b, 0x3c)? as usize;
        let n = u16::from_le_bytes([*b.get(pe + 6)?, *b.get(pe + 7)?]) as usize;
        let op = u16::from_le_bytes([*b.get(pe + 20)?, *b.get(pe + 21)?]) as usize;
        let mut secoes = Vec::new();
        for i in 0..n {
            let o = pe + 24 + op + 40 * i;
            secoes.push(Secao { tam: u32em(&b, o + 8)? as usize, va: u32em(&b, o + 12)? as usize, bruto: u32em(&b, o + 16)? as usize, arq: u32em(&b, o + 20)? as usize, exec: u32em(&b, o + 36)? & 0x2000_0000 != 0 });
        }
        let base = u64::from_le_bytes(b.get(pe + 48..pe + 56)?.try_into().ok()?);
        Some(Exe { f, data: u32em(&b, pe + 8)?, secoes, base, importa: u32em(&b, pe + 144)? as usize, exporta: u32em(&b, pe + 136)? as usize })
    }
    fn n32(&mut self, rva: usize) -> Option<usize> { Some(u32::from_le_bytes(self.ler(rva, 4)?.try_into().ok()?) as usize) }
    fn texto(&mut self, rva: usize) -> Option<String> {
        let mut s = Vec::new();
        for i in (0..4096).step_by(16) {
            let b = self.ler(rva + i, 16)?;
            if let Some(z) = b.iter().position(|c| *c == 0) { s.extend(&b[..z]); return String::from_utf8(s).ok(); }
            s.extend(b);
        }
        None
    }
    /// De que DLL e com que nome vem o endereço importado nesta vaga.
    fn importado(&mut self, vaga: usize) -> Option<(String, String)> {
        let mut d = self.importa;
        loop {
            let (nomes, dll, vagas) = (self.n32(d)?, self.n32(d + 12)?, self.n32(d + 16)?);
            if dll == 0 { return None; }
            // Cada DLL tem as vagas dela em seguida, até um zero.
            let mut i = 0;
            while (vagas..vagas + 0x20000).contains(&vaga) && i < 0x20000 {
                let v = u64::from_le_bytes(self.ler(nomes + i, 8)?.try_into().ok()?);
                if v == 0 { break; }
                if vagas + i == vaga { return if v >> 63 == 0 { Some((self.texto(dll)?, self.texto(v as usize + 2)?)) } else { None }; }
                i += 8;
            }
            d += 20;
        }
    }
    fn exportado(&mut self, nome: &str) -> Option<usize> {
        if self.exporta == 0 { return None; }
        let (n, funcs, nomes, ordens) = (self.n32(self.exporta + 24)?, self.n32(self.exporta + 28)?, self.n32(self.exporta + 32)?, self.n32(self.exporta + 36)?);
        // A lista vem em ordem alfabética.
        let (mut a, mut b) = (0, n);
        while a < b {
            let m = (a + b) / 2;
            let p = self.n32(nomes + 4 * m)?;
            match self.texto(p)?.as_str().cmp(nome) {
                std::cmp::Ordering::Equal => { let o = self.ler(ordens + 2 * m, 2)?; return self.n32(funcs + 4 * u16::from_le_bytes([o[0], o[1]]) as usize); }
                std::cmp::Ordering::Less => a = m + 1,
                std::cmp::Ordering::Greater => b = m,
            }
        }
        None
    }
    pub fn ler(&mut self, rva: usize, n: usize) -> Option<Vec<u8>> {
        let s = self.secoes.iter().find(|s| rva >= s.va && rva + n <= s.va + s.bruto.min(s.tam))?;
        let mut b = vec![0u8; n];
        self.f.seek(SeekFrom::Start((s.arq + rva - s.va) as u64)).ok()?;
        self.f.read_exact(&mut b).ok()?;
        Some(b)
    }
    /// Passa a seção em pedaços com sobra, sem pôr o executável inteiro na memória.
    fn varrer(&mut self, exec: bool, mut ve: impl FnMut(usize, &[u8]) -> bool) {
        const P: usize = 4 << 20;
        const SOBRA: usize = 64;
        let faixas: Vec<_> = self.secoes.iter().filter(|s| s.exec == exec).map(|s| (s.va, s.bruto.min(s.tam))).collect();
        for (va, tam) in faixas {
            let mut o = 0;
            while o < tam {
                let n = (P + SOBRA).min(tam - o);
                let Some(b) = self.ler(va + o, n) else { break };
                if ve(va + o, &b) { return; }
                o += P;
            }
        }
    }
    /// Função `indice` da tabela virtual da classe, na base que fica em `desvio`. Sem desvio, a base (que não a
    /// primeira) cuja tabela tem `tam` funções: o lugar dela muda de versão, e a forma não.
    pub fn virtual_de(&mut self, classe: &str, desvio: Option<u32>, tam: usize, indice: usize) -> Option<usize> {
        let base = self.base;
        let nome = format!(".?AV{classe}\0").into_bytes();
        let mut tipo = None;
        self.varrer(false, |rva, b| { tipo = b.windows(nome.len()).position(|x| x == &nome[..]).map(|i| rva + i - 16); tipo.is_some() });
        let tipo = tipo? as u32;
        let mut col = Vec::new();
        self.varrer(false, |rva, b| {
            for i in (0..b.len().saturating_sub(24).min(4 << 20)).step_by(4) {
                if u32em(b, i + 12) == Some(tipo) && u32em(b, i) == Some(1) && u32em(b, i + 20) == Some((rva + i) as u32)
                    && (match desvio { Some(d) => u32em(b, i + 4) == Some(d), None => u32em(b, i + 4) != Some(0) }) { col.push((base + (rva + i) as u64).to_le_bytes()); }
            }
            false
        });
        let mut tab = Vec::new();
        self.varrer(false, |rva, b| {
            for i in (0..b.len().saturating_sub(8).min(4 << 20)).step_by(8) { if col.iter().any(|c| b[i..i + 8] == *c) { tab.push(rva + i + 8); } }
            false
        });
        if desvio.is_none() { let mut v = tab.clone(); v.retain(|t| self.tamanho(*t) == tam); tab = v; }
        let [tab] = tab[..] else { return None };
        self.funcao(tab + 8 * indice)
    }
    /// O endereço guardado nesta posição, se for de código deste arquivo.
    fn funcao(&mut self, rva: usize) -> Option<usize> {
        let f = u64::from_le_bytes(self.ler(rva, 8)?.try_into().ok()?).checked_sub(self.base)? as usize;
        self.secoes.iter().any(|s| s.exec && f >= s.va && f < s.va + s.tam).then_some(f)
    }
    fn tamanho(&mut self, tab: usize) -> usize { (0..64).take_while(|i| self.funcao(tab + 8 * i).is_some()).count() }

    /// As instruções de um trecho de código.
    fn codigo(&mut self, rva: usize, n: usize) -> Option<Vec<Instruction>> {
        let b = self.ler(rva, n)?;
        Some(Decoder::with_ip(64, &b, rva as u64, DecoderOptions::NONE).into_iter().collect())
    }
    /// No método do script: quem copia o keyframe, e quem aplica a ação (daqui ou importada).
    fn metodo(&mut self) -> Option<(usize, Chamada)> {
        let mut texto = None;
        self.varrer(false, |rva, b| { texto = b.windows(NOME.len()).position(|x| x == NOME).map(|i| rva + i + 1); texto.is_some() });
        let texto = texto?;
        // lea rcx,[nome]: o registro do método, logo depois de lea rax,[função]
        let mut uso = Vec::new();
        self.varrer(true, |rva, b| {
            for i in 0..b.len().saturating_sub(7).min(4 << 20) {
                if b[i] == 0x48 && b[i + 1] == 0x8D && b[i + 2] == 0x0D
                    && (rva + i + 7).wrapping_add_signed(i32::from_le_bytes([b[i + 3], b[i + 4], b[i + 5], b[i + 6]]) as isize) == texto { uso.push(rva + i); }
            }
            false
        });
        if uso.len() != 1 { return None; }
        let ini = uso[0] - 120;
        let b = self.ler(ini, 120)?;
        let i = (0..113).rev().find(|&i| b[i..i + 3] == [0x48, 0x8D, 0x05])?;
        let metodo = (ini + i + 7).wrapping_add_signed(i32::from_le_bytes(b[i + 3..i + 7].try_into().ok()?) as isize);

        let ins = self.codigo(metodo, 0x400)?;
        // mov rax,[rsp+N] ; mov [rax+10h],reg32 = o tipo novo entrando na cópia. No 2020 a pilha é contada a partir de rbp.
        let j = ins.windows(2).position(|w| w[0].mnemonic() == Mnemonic::Mov && w[0].op0_register() == Register::RAX && matches!(w[0].memory_base(), Register::RSP | Register::RBP) && w[0].op1_kind() == OpKind::Memory
            && w[1].mnemonic() == Mnemonic::Mov && w[1].op0_kind() == OpKind::Memory && w[1].memory_base() == Register::RAX && w[1].memory_displacement64() == 0x10 && w[1].op1_register().is_gpr32())?;
        let (pilha, vaga) = (ins[j].memory_base(), ins[j].memory_displacement64());
        let k = ins[..j].iter().position(|x| x.mnemonic() == Mnemonic::Lea && x.op0_register() == Register::RDX && x.memory_base() == pilha && x.memory_displacement64() == vaga)?;
        let c = ins[k..(k + 4).min(j)].iter().find(|x| x.is_call_near())?;
        // call r10 (monta a ação) e, logo depois, quem a aplica no parâmetro:
        // lea r9 ; movzx r8d ; lea rdx ; lea rcx ; call
        let fim = |w: &[Instruction]| w[0].mnemonic() == Mnemonic::Movzx && w[0].op0_register() == Register::R8D
            && matches!(w[1].mnemonic(), Mnemonic::Lea | Mnemonic::Mov) && w[1].op0_register() == Register::RDX
            && matches!(w[2].mnemonic(), Mnemonic::Lea | Mnemonic::Mov) && w[2].op0_register() == Register::RCX && (w[3].is_call_near() || w[3].is_call_near_indirect());
        let f = if let Some(ap) = ins[j..].windows(5).position(|w| w[0].mnemonic() == Mnemonic::Lea && w[0].op0_register() == Register::R9 && fim(&w[1..])) {
            let f = &ins[j + ap + 4];
            if f.is_call_near() { Chamada::Daqui(f.near_branch64() as usize) } else if f.is_ip_rel_memory_operand() { Chamada::Vaga(f.ip_rel_memory_address() as usize) } else { return None }
        } else {
            // O 2020 não tem o quarto argumento. Só vale importada: aí o nome diz se é ela mesma (`achar`).
            let f = &ins[j + ins[j..].windows(4).position(fim)? + 3];
            if !f.is_ip_rel_memory_operand() { return None; }
            Chamada::Curta(f.ip_rel_memory_address() as usize)
        };
        Some((c.near_branch64() as usize, f))
    }
}
enum Chamada { Daqui(usize), Vaga(usize), Curta(usize) }

/// Quem conta as referências a uma ação. Sai do código de cada versão, nunca do número dela.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Conta {
    /// Do 24 em diante: um contador ao lado do objeto. A referência tem três palavras (interface, objeto e contador).
    AoLado,
    /// 2020: o próprio objeto, pelas duas primeiras funções dele. A referência é só o ponteiro.
    NoObjeto,
}

/// Onde fica a lista dentro da ação composta: a função que percorre as ações lê o fim e o começo dela, vizinhos.
fn lista_da_composta(e: &mut Exe) -> Option<usize> {
    let f = e.virtual_de("CompoundAction@BE@@", None, 4, 2)?;
    lista_em(&e.codigo(f, 96)?)
}
fn lista_em(ins: &[Instruction]) -> Option<usize> {
    let campo = |i: &Instruction| (i.mnemonic() == Mnemonic::Mov && i.op0_register().is_gpr64() && i.op1_kind() == OpKind::Memory && i.memory_base() != Register::RSP && !i.is_ip_rel_memory_operand()).then(|| (i.memory_base(), i.memory_displacement64() as usize));
    ins.windows(2).find_map(|w| { let (a, b) = (campo(&w[0])?, campo(&w[1])?); (a.0 == b.0 && a.1 == b.1 + 8 && (8..0x80).contains(&b.1)).then_some(b.1) })
}

/// O mesmo no 2020. Lá a tabela traz antes as cinco funções de quem conta as referências, e cada ação da lista é um ponteiro só:
/// o passo de 8 tem de estar no laço que a percorre.
fn lista_de_ponteiros(e: &mut Exe) -> Option<usize> {
    let f = e.virtual_de("CompoundAction@BE@@", None, 8, 7)?;
    let ins = e.codigo(f, 96)?;
    let passo = |i: &Instruction| i.mnemonic() == Mnemonic::Add && i.op0_register().is_gpr64() && i.op0_register() != Register::RSP && i.op1_kind() == OpKind::Immediate8to64 && i.immediate8to64() == 8;
    if ins.iter().any(passo) { lista_em(&ins) } else { None }
}
/// Em que palavra da ação "adicionar keyframe" fica o keyframe; o contador dele e o tempo vêm em seguida. A função que a faz
/// chama outra com o endereço dos dados, e essa pega o keyframe, conta mais um uso e lê o tempo: os três têm de aparecer.
fn keyframe_da_acao(e: &mut Exe) -> Option<usize> {
    let f = e.virtual_de("?$Action@VComponentAddKeyframeAction@BE@@@BE@@", Some(0), 0, 5)?;
    let ins = e.codigo(f, 96)?;
    let i = ins.iter().position(|x| x.mnemonic() == Mnemonic::Lea && x.op0_register() == Register::RCX && !matches!(x.memory_base(), Register::RSP | Register::RBP | Register::RIP))?;
    let dados = ins[i].memory_displacement64() as usize;
    let g = ins[i..].iter().take(4).find(|x| x.is_call_near())?.near_branch64() as usize;
    let ins = e.codigo(g, 0x100)?;
    let este = ins.iter().take(16).find(|x| x.mnemonic() == Mnemonic::Mov && x.op1_register() == Register::RCX && x.op0_register().is_gpr64())?.op0_register();
    let campo = |x: &Instruction| (x.mnemonic() == Mnemonic::Mov && x.op0_register().is_gpr64() && x.op1_kind() == OpKind::Memory && x.memory_base() == este).then(|| x.memory_displacement64() as usize);
    let conta = ins.iter().position(|x| x.has_lock_prefix() && x.mnemonic() == Mnemonic::Xadd && x.memory_displacement64() == 8)?;
    let dono = ins[..conta].iter().rposition(|x| campo(x).is_some() && x.op0_register() == ins[conta].memory_base())?;
    let onde = campo(&ins[dono])?.checked_sub(8)?;
    let le = |d: usize| ins.iter().any(|x| campo(x) == Some(d));
    (le(onde) && le(onde + 16) && (dados + onde) % 8 == 0 && (8..0x80).contains(&(dados + onde))).then_some((dados + onde) / 8)
}

/// O mesmo do 24 em diante. Lá a função que a faz também passa o endereço dos dados a outra, mas o keyframe, o contador dele e o tempo
/// são os três últimos campos deles, e nem sempre no mesmo lugar: palavra 6 no 24.0, no 26.5 e no 27.0.1, e 7 no 25.5.0.
fn keyframe_ao_lado(e: &mut Exe) -> Option<usize> {
    let f = e.virtual_de("?$Action@VComponentAddKeyframeAction@BE@@@BE@@", Some(0), 0, 0)?;
    let ins = e.codigo(f, 0xc0)?;
    let i = ins.iter().position(|x| x.mnemonic() == Mnemonic::Lea && x.op0_register() == Register::RCX && !matches!(x.memory_base(), Register::RSP | Register::RBP | Register::RIP))?;
    let dados = ins[i].memory_displacement64() as usize;
    let g = ins[i..].iter().take(4).find(|x| x.is_call_near())?.near_branch64() as usize;
    let ins = e.codigo(g, 0xc0)?;
    let este = ins.iter().take(16).find(|x| x.mnemonic() == Mnemonic::Mov && x.op1_register() == Register::RCX && x.op0_register().is_gpr64())?.op0_register();
    // Cada campo é lido, ou tem o endereço passado adiante.
    let usa: Vec<usize> = ins.iter().filter(|x| matches!(x.mnemonic(), Mnemonic::Mov | Mnemonic::Lea) && x.op0_register().is_gpr64() && x.op1_kind() == OpKind::Memory && x.memory_base() == este)
        .map(|x| x.memory_displacement64() as usize).collect();
    let onde = usa.iter().max()?.checked_sub(16)?;
    (usa.contains(&onde) && (dados + onde) % 8 == 0 && (8..0x80).contains(&(dados + onde))).then_some((dados + onde) / 8)
}

/// O arquivo do Premiere em que uma parte mora: a DLL dela ou, nas versões de um arquivo só, o próprio programa.
pub fn parte(exe: &std::path::Path, dll: &str) -> std::path::PathBuf { let d = exe.with_file_name(dll); if d.is_file() { d } else { exe.to_path_buf() } }

/// Os três pontos de que precisamos. Qualquer dúvida devolve nada.
pub fn achar(exe: &std::path::Path) -> Option<Pontos> {
    let (script, fundo) = (parte(exe, "ScriptLayerPPro.dll"), parte(exe, "Backend.dll"));
    let mut s = Exe::abrir(&script)?;
    let (pega, aplica) = s.metodo()?;
    let curta = matches!(aplica, Chamada::Curta(_));
    let (aplica, conta) = match aplica {
        Chamada::Daqui(r) => (Ponto::novo(&script, r)?, Conta::AoLado),
        Chamada::Vaga(v) | Chamada::Curta(v) => {
            let (dll, nome) = s.importado(v)?;
            if !nome.contains("ExecuteActionWithoutUndo@BE@@") { return None; }
            // O nome traz os tipos: a referência que se conta sozinha repete a interface (U12@@).
            let conta = if nome.contains("InterfaceRef@UIExecutor@BE@@U12@@") { Conta::NoObjeto } else { Conta::AoLado };
            let p = exe.with_file_name(dll);
            (Ponto::novo(&p, Exe::abrir(&p)?.exportado(&nome)?)?, conta)
        }
    };
    // Um sinal de cada geração é uma versão que não conhecemos.
    if curta != (conta == Conta::NoObjeto) { return None; }
    let mut f = Exe::abrir(&fundo)?;
    // Sem achar o lugar do keyframe do 24 em diante, fica o mais comum: quem grava confere tudo antes, e no lugar errado só recusa.
    let (raiz, lista, keyframe) = match conta {
        Conta::AoLado => (f.virtual_de("Executor@BE@@", None, 14, 1)?, lista_da_composta(&mut f)?, keyframe_ao_lado(&mut f).unwrap_or(6)),
        Conta::NoObjeto => (f.virtual_de("Executor@BE@@", None, 19, 6)?, lista_de_ponteiros(&mut f)?, keyframe_da_acao(&mut f)?),
    };
    Some(Pontos { pega: Ponto::novo(&script, pega)?, aplica, raiz: Ponto::novo(&fundo, raiz)?, lista, conta, keyframe })
}

/// Um endereço do Premiere: o arquivo e o lugar dentro dele.
#[derive(Clone, Debug, PartialEq)]
pub struct Ponto { pub arquivo: String, pub rva: usize }
impl Ponto {
    fn novo(p: &std::path::Path, rva: usize) -> Option<Ponto> { Some(Ponto { arquivo: p.file_name()?.to_str()?.to_string(), rva }) }
    /// Onde ele está agora na memória. Nada se o arquivo ainda não foi carregado.
    unsafe fn aqui(&self) -> Option<usize> {
        let w: Vec<u16> = self.arquivo.encode_utf16().chain([0]).collect();
        let (b, n) = medida(GetModuleHandleW(w.as_ptr()) as usize)?;
        (self.rva != 0 && self.rva < n).then_some(b + self.rva)
    }
}
#[derive(Clone, Debug, PartialEq)]
pub struct Pontos { pub pega: Ponto, pub aplica: Ponto, pub raiz: Ponto, pub lista: usize, pub conta: Conta, pub keyframe: usize }
impl Pontos {
    fn escrito(&self) -> String {
        let t = [&self.pega, &self.aplica, &self.raiz].map(|p| format!("{:x}@{}", p.rva, p.arquivo)).join("|") + &format!("|{:x}", self.lista);
        t + &format!("|{}|{:x}", if self.conta == Conta::NoObjeto { "objeto" } else { "lado" }, self.keyframe)
    }
    fn lido(t: &str) -> Option<Pontos> {
        let (a, b, c, l, conta, keyframe) = match t.split('|').collect::<Vec<_>>()[..] {
            // O motor 0.3.0 não guardava o lugar do keyframe. Num arquivo só é sempre 6, e procurar de novo levaria segundos; em DLLs é
            // 6 no 24.0 e 7 no 25.5.0, e leva um décimo.
            [a, b, c, l] if !c.ends_with("@Backend.dll") => (a, b, c, l, Conta::AoLado, 6),
            [a, b, c, l, conta @ ("objeto" | "lado"), k] => (a, b, c, l, if conta == "lado" { Conta::AoLado } else { Conta::NoObjeto }, usize::from_str_radix(k, 16).ok().filter(|k| (1..16).contains(k))?),
            _ => return None,
        };
        let um = |p: &str| { let (r, a) = p.split_once('@')?; Some(Ponto { arquivo: a.to_string(), rva: usize::from_str_radix(r, 16).ok()? }) };
        Some(Pontos { pega: um(a)?, aplica: um(b)?, raiz: um(c)?, lista: usize::from_str_radix(l, 16).ok()?, conta, keyframe })
    }
}

/// Como o Premiere guarda um keyframe, até onde nos interessa.
#[repr(C)]
struct Keyframe { vt: usize, tempo: i64, modo: i32, extra: i32, alcas: [f64; 4] }

#[derive(Clone, Copy)]
enum Pedido { Nada, Ler, Gravar([f64; 4]) }

// O script roda numa thread e o keyframe é lido em outra, enquanto a primeira
// espera: o pedido é do processo, e não da thread. Só três métodos do script
// passam por aqui, e cada pedido vale para uma chamada.
static PEDIDO: Mutex<Pedido> = Mutex::new(Pedido::Nada);
static LIDO: Mutex<Option<String>> = Mutex::new(None);
fn trava<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> { m.lock().unwrap_or_else(|e| e.into_inner()) }

static CHAMADAS: AtomicUsize = AtomicUsize::new(0);
static SEM_KEYFRAME: AtomicUsize = AtomicUsize::new(0);
static RECUSA: Mutex<String> = Mutex::new(String::new());
static ORIGINAL: AtomicUsize = AtomicUsize::new(0);
static APLICA: AtomicUsize = AtomicUsize::new(0);
static RAIZ_ORIGINAL: AtomicUsize = AtomicUsize::new(0);
/// Onde a ação composta guarda a lista: +0x10 no 2020, no 2026 e no 2027, +0x18 no 2024.
static LISTA: AtomicUsize = AtomicUsize::new(0);
/// Em que palavra da ação "adicionar keyframe" ele fica: 3 no 2020, 7 no 2025, 6 nos outros. O contador dele e o tempo vêm em seguida.
static KEYFRAME: AtomicUsize = AtomicUsize::new(6);
static NO_OBJETO: AtomicBool = AtomicBool::new(false);
fn no_objeto() -> bool { NO_OBJETO.load(Ordering::Acquire) }

// ---- desfazer
//
// Mudança de propriedade por script não entra no Ctrl+Z do Premiere: ela é
// aplicada direto no parâmetro. Trocar o nome do clipe entra. Então seguramos as
// nossas ações em vez de aplicá-las e, quando o script pede um nome novo,
// trocamos o conteúdo dessa ação composta pelo nosso. O nome não muda, e tudo
// vira um Ctrl+Z só.

/// Referência contada a uma ação: interface, objeto e contador (o do MSVC). No 2020 é só a interface, e as outras duas ficam em
/// zero: na memória do Premiere elas nem existem (`copia`).
type Acao = [usize; 3];
unsafe fn copia(p: *const Acao) -> Acao { if no_objeto() { [*(p as *const usize), 0, 0] } else { *p } }
fn palavras() -> usize { if no_objeto() { 1 } else { 3 } }
/// No 2020, a primeira função de uma ação conta mais um uso e a segunda tira um; quem tira o último apaga o objeto.
const PRENDER: usize = 0;
const SOLTAR: usize = 1;
unsafe fn contar(objeto: usize, qual: usize) {
    let f = *(*(objeto as *const *const unsafe extern "system" fn(usize) -> usize)).add(qual);
    f(objeto);
}
#[derive(Default)]
struct Carona { segurar: bool, levar: bool, cheia: bool, acoes: Vec<Acao>, levadas: usize }
static CARONA: Mutex<Carona> = Mutex::new(Carona { segurar: false, levar: false, cheia: false, acoes: Vec::new(), levadas: 0 });
/// Um clipe com 2000 keyframes passa de 4 mil ações. O teto é só para um script perdido não comer a memória.
const MAXIMO: usize = 200_000;
impl Carona {
    /// Guarda a ação? Cheia, ela é engolida do mesmo jeito: aplicar o resto direto deixaria a edição pela metade e fora do Ctrl+Z.
    fn guardar(&mut self, a: Acao) -> bool {
        if self.acoes.len() < MAXIMO { self.acoes.push(a); return true; }
        self.cheia = true;
        false
    }
    /// Quantas ações vão no lugar da troca de nome. Zero: nada muda, e o script avisa.
    fn fechar(&mut self) -> usize {
        self.segurar = false;
        self.levar = !self.cheia && !self.acoes.is_empty();
        if self.levar { self.acoes.len() } else { 0 }
    }
}

unsafe fn contador(a: &Acao, desvio: usize) -> &std::sync::atomic::AtomicI32 { &*((a[2] + desvio) as *const std::sync::atomic::AtomicI32) }
unsafe fn largar(acoes: Vec<Acao>) {
    for a in acoes {
        if no_objeto() { if a[0] != 0 { contar(a[0], SOLTAR); } continue; }
        if a[2] == 0 || contador(&a, 8).fetch_sub(1, Ordering::AcqRel) != 1 { continue; }
        let tabela = *(a[2] as *const *const unsafe extern "system" fn(usize));
        (*tabela)(a[2]);
        if contador(&a, 12).fetch_sub(1, Ordering::AcqRel) == 1 { (*tabela.add(1))(a[2]); }
    }
}
/// Uma ação que já não vai ser aplicada, por qualquer motivo, é devolvida aqui.
fn recomecar() -> usize {
    let c = std::mem::take(&mut *trava(&CARONA));
    unsafe { largar(c.acoes) };
    c.levadas
}

/// Keyframe inteiro: `setValueAtKey` cria a ação "adicionar" com uma cópia só dela,
/// e a cópia sai daqui com o tempo, o tipo e as alças pedidos. Adicionar onde já
/// existe um keyframe troca o que estava lá. `cru` leva a cor, que não cabe num número do script.
struct Muda { tempo: i64, modo: i32, alcas: [f64; 4], cru: Option<u64>, caminho: Option<Caminho> }
static MUDA: Mutex<Option<Muda>> = Mutex::new(None);

unsafe fn mudar(acao: *const Acao) {
    if acao.is_null() || (*acao)[0] == 0 || (*acao)[0] % 8 != 0 || trava(&MUDA).is_none() { return; }
    let a = (*acao)[0] as *mut usize;
    if classe(*a, ".?AV?$Action@VComponentAddKeyframeAction@BE@@").is_none() { return; }
    let Some(m) = trava(&MUDA).take() else { return };
    let onde = KEYFRAME.load(Ordering::Acquire);
    let (k, dono) = (*a.add(onde) as *mut Keyframe, *a.add(onde + 1));
    if k as usize % 8 != 0 || dono % 8 != 0 || !legivel(k as usize, 64) || !legivel(dono, 16) { return; }
    let Some(tipo) = classe((*k).vt, ".?AV?$Keyframe@") else { return };
    // Só mexe se a forma for a esperada e se a cópia for só da ação e do script que a criou.
    if (*k).tempo as usize != *a.add(onde + 2) || contador(&[0, 0, dono], 8).load(Ordering::Acquire) > 3 { return; }
    if m.cru.is_some() != tipo.starts_with("_K") { return; }
    // Sem saber onde o caminho fica, nada é gravado, e o script avisa.
    let ponto = ponto(k, &tipo);
    if m.caminho.is_some() && ponto.is_none() { return; }
    (*k).tempo = m.tempo;
    *a.add(onde + 2) = m.tempo as usize;
    (*k).modo = m.modo;
    (*k).alcas = m.alcas;
    if let Some(c) = m.cru { *(k as *mut u64).add(7) = c; }
    if let (Some(c), Some(p)) = (m.caminho, ponto) { c.por(p); }
    *trava(&LIDO) = Some("{}".into());
}

/// Por onde a imagem passa num keyframe de ponto (Posição, âncora). O valor vem logo depois das alças, e isto depois dele. O automático
/// do Premiere é (5, 4), com tangentes de um sexto do caminho entre os vizinhos; o reto é (0, 0), sem tangente.
#[repr(C)]
struct Ponto2 { valor: [f64; 2], tipo: [i32; 2], tangentes: [f64; 4] }
/// Vira e Dobra: retos, e com a marca de quem os deixou assim: a virada que uma curva pronta criou, e a ponta dela, que volta ao automático
/// quando a curva sai. É um bilionésimo do quadro, que não muda imagem nenhuma.
#[derive(Clone, Copy, PartialEq, Debug)]
enum Caminho { Auto, Reto, Vira, Dobra }
const MARCAS: [(Caminho, f64); 3] = [(Caminho::Reto, 0.0), (Caminho::Vira, 7.25e-10), (Caminho::Dobra, 5.5e-10)];
impl Caminho {
    fn lido(t: &str) -> Option<Caminho> { Some(match t { "auto" => Caminho::Auto, "reto" => Caminho::Reto, "vira" => Caminho::Vira, "dobra" => Caminho::Dobra, _ => return None }) }
    /// 0: automático; 1: reto; 2: vira; 3: dobra; 4: puxado à mão.
    fn de(p: &Ponto2) -> u8 {
        if p.tipo != [0, 0] { return if p.tipo == [5, 4] { 0 } else { 4 }; }
        MARCAS.iter().position(|(_, m)| *m > 0.0 && (p.tangentes[0] - m).abs() < 1e-12).map_or(1, |i| i as u8 + 1)
    }
    fn por(self, p: &mut Ponto2) {
        match self {
            // As tangentes que a pessoa puxou ficam: só o que nós deixamos reto volta ao automático.
            Caminho::Auto => if p.tipo == [0, 0] { p.tipo = [5, 4]; p.tangentes = [0.0; 4]; },
            _ => { p.tipo = [0, 0]; p.tangentes = [MARCAS.iter().find(|(c, _)| *c == self).map_or(0.0, |(_, m)| *m), 0.0, 0.0, 0.0]; }
        }
    }
}
/// A parte de ponto de um keyframe, se ele for um e tiver a forma que se conhece. Lida nas DLLs do 2020 e do 2024 e vista no 2026 e no 2027.
unsafe fn ponto<'a>(k: *mut Keyframe, classe: &str) -> Option<&'a mut Ponto2> {
    if !classe.starts_with("V?$PointT@N@geom@dvacore@@@MF@@") || !legivel(k as usize, 56 + std::mem::size_of::<Ponto2>()) { return None; }
    let p = &mut *((k as *mut u8).add(56) as *mut Ponto2);
    let certo = p.tipo.iter().all(|t| (0..=8).contains(t)) && p.valor.iter().all(|v| v.is_finite() && v.abs() < 1e7) && p.tangentes.iter().all(|v| v.is_finite() && v.abs() < 1e7);
    certo.then_some(p)
}

/// O tipo de um keyframe que já existe, para o 2020. O número que o script manda entra cru no keyframe, e lá são os mesmos de hoje
/// (0 reta, 4 parada, 5 bézier). Só que ele é conferido como se fosse sim ou não, e do 2 em diante dá "Invalid parameter.". O script
/// pede com 0 ou 1, e o tipo certo entra na cópia depois de o Premiere pôr o dele e antes de ele a gravar.
struct Tipo { modo: i32, copia: usize, feito: bool }
static TIPO: Mutex<Option<Tipo>> = Mutex::new(None);
unsafe fn tipar(acao: *const Acao) {
    let mut g = trava(&TIPO);
    let Some(t) = g.as_mut() else { return };
    if t.feito || t.copia == 0 || acao.is_null() || (*acao)[0] == 0 || (*acao)[0] % 8 != 0 { return; }
    let a = (*acao)[0] as *const usize;
    // Só na ação que grava esta mesma cópia.
    if classe(*a, ".?AV?$Action@VComponentUpdateKeyframeAction@BE@@").is_none() || *a.add(KEYFRAME.load(Ordering::Acquire)) != t.copia { return; }
    let k = t.copia as *mut Keyframe;
    if !legivel(t.copia, 64) || classe((*k).vt, ".?AV?$Keyframe@").is_none() || !(0..2).contains(&(*k).modo) { return; }
    (*k).modo = t.modo;
    t.feito = true;
}

type Aplica = unsafe extern "system" fn(*mut c_void, *const Acao, usize, *mut c_void) -> usize;
unsafe extern "system" fn aplica(quem: *mut c_void, acao: *const Acao, avisa: usize, ctx: *mut c_void) -> usize {
    let original: Aplica = std::mem::transmute(APLICA.load(Ordering::Acquire));
    mudar(acao);
    tipar(acao);
    {
        let mut c = trava(&CARONA);
        if c.segurar && !acao.is_null() && (*acao)[0] != 0 && (no_objeto() || (*acao)[2] != 0)
            && classe(*((*acao)[0] as *const usize), ".?AV?$Action@VComponent").is_some() {
            let a = copia(acao);
            let guardou = c.guardar(a);
            if !no_objeto() { if guardou { contador(&a, 8).fetch_add(1, Ordering::AcqRel); } return 0; }
            drop(c);
            // No 2020 as duas referências que chegam são de quem é chamado, e o Premiere as solta antes de voltar. A da ação fica
            // conosco (ou sai agora, se não coube); a de quem a aplicaria tem de sair aqui.
            if !guardou { contar(a[0], SOLTAR); }
            let quem = if quem.is_null() { 0 } else { *(quem as *const usize) };
            if quem != 0 { contar(quem, SOLTAR); }
            return 0;
        }
    }
    original(quem, acao, avisa, ctx)
}

// ---- alças numa gravação que não é do script
//
// O gravador do Parenting (UXP) grava tudo numa ação composta, mas a API dele não tem alças.
// Antes de pedir a gravação, o script deixa aqui a lista dos keyframes que ela vai adicionar.
// Só age se a composta tiver exatamente essa quantidade, com esses tempos; senão nada muda e
// quem pediu fica sabendo pela conta.
type Alca = Option<(i64, i32, [f64; 4])>;
#[derive(Default)]
struct Arma { lista: Vec<Alca>, feitas: usize, viu: String }
static ARMA: Mutex<Option<Arma>> = Mutex::new(None);

unsafe fn colher(acao: &Acao, fundo: usize, ks: &mut Vec<*mut usize>, viu: &mut String) {
    if acao[0] == 0 || acao[0] % 8 != 0 || ks.len() > 100_000 { return; }
    let a = acao[0] as *mut usize;
    if classe(*a, ".?AV?$Action@VComponentAddKeyframeAction@BE@@").is_some() { ks.push(a); return; }
    if classe(*a, ".?AVCompoundAction@BE@@").is_some() && fundo < 4 {
        let [ini, fim, _] = *((acao[0] + LISTA.load(Ordering::Acquire)) as *const [usize; 3]);
        let tam = palavras() * 8;
        if ini == 0 || fim < ini || (fim - ini) % tam != 0 || (fim - ini) / tam > 200_000 { return; }
        for i in 0..(fim - ini) / tam { colher(&copia((ini + i * tam) as *const Acao), fundo + 1, ks, viu); }
        return;
    }
    if viu.len() < 600 { let n = classe(*a, ".?AV").unwrap_or_else(|| "?".into()); if !viu.contains(&n) { viu.push_str(&n); viu.push(' '); } }
}
unsafe fn completar(acao: *const Acao) {
    let mut g = trava(&ARMA);
    let Some(arma) = g.as_mut() else { return };
    if arma.feitas > 0 || acao.is_null() { return; }
    let mut ks = Vec::new();
    colher(&copia(acao), 0, &mut ks, &mut arma.viu);
    if ks.is_empty() { return; }
    if ks.len() != arma.lista.len() { arma.viu.push_str(&format!("[{} keyframes] ", ks.len())); return; }
    let onde = KEYFRAME.load(Ordering::Acquire);
    let mut faz = Vec::new();
    for (a, l) in ks.iter().zip(&arma.lista) {
        let Some((t, modo, al)) = l else { continue };
        let k = *a.add(onde) as *mut Keyframe;
        if k as usize % 8 != 0 || !legivel(k as usize, 64) || classe((*k).vt, ".?AV?$Keyframe@").is_none() || (*k).tempo != *t || *a.add(onde + 2) != *t as usize { arma.viu.push_str("[forma] "); return; }
        faz.push((k, *modo, *al));
    }
    for (k, modo, al) in &faz { (**k).modo = *modo; (**k).alcas = *al; }
    arma.feitas = faz.len();
}

type Raiz = unsafe extern "system" fn(*mut c_void, *const Acao, usize, usize, usize, usize) -> usize;
unsafe extern "system" fn raiz(este: *mut c_void, acao: *const Acao, a3: usize, a4: usize, a5: usize, a6: usize) -> usize {
    let original: Raiz = std::mem::transmute(RAIZ_ORIGINAL.load(Ordering::Acquire));
    completar(acao);
    let vez = { let c = trava(&CARONA); c.levar && !c.acoes.is_empty() };
    if !vez || acao.is_null() || (*acao)[0] == 0 || classe(*((*acao)[0] as *const usize), ".?AVCompoundAction@BE@@").is_none() { return original(este, acao, a3, a4, a5, a6); }
    let nossas = { let mut c = trava(&CARONA); c.levar = false; c.levadas = c.acoes.len(); std::mem::take(&mut c.acoes) };
    // vetor da composta: começo, fim e capacidade. Devolvido antes de alguém liberá-lo.
    let composta = (*acao)[0];
    let lista = (composta + LISTA.load(Ordering::Acquire)) as *mut [usize; 3];
    let seguidas: Vec<usize> = nossas.iter().flat_map(|a| a[..palavras()].iter().copied()).collect();
    // No 2020 a referência que chega é solta lá dentro. Sem mais uma, a composta poderia sumir antes de receber a lista de volta.
    if no_objeto() { contar(composta, PRENDER); }
    let dele = *lista;
    let ini = seguidas.as_ptr() as usize;
    let fim = ini + seguidas.len() * 8;
    *lista = [ini, fim, fim];
    let r = original(este, acao, a3, a4, a5, a6);
    *lista = dele;
    if no_objeto() { contar(composta, SOLTAR); }
    largar(nossas);
    r
}
static LIGAR: Mutex<Option<Result<(), String>>> = Mutex::new(None);

type Pega = unsafe extern "system" fn(*mut c_void, *mut *mut Keyframe, *const c_void) -> *mut *mut Keyframe;

/// Dá para ler `n` bytes aqui? Numa versão com outra forma, o que parece um endereço pode não ser.
unsafe fn legivel(p: usize, n: usize) -> bool {
    use windows_sys::Win32::System::Memory::*;
    if p < 0x10000 { return false; }
    let mut m: MEMORY_BASIC_INFORMATION = std::mem::zeroed();
    VirtualQuery(p as _, &mut m, std::mem::size_of_val(&m)) != 0 && m.State == MEM_COMMIT && m.Protect & (PAGE_NOACCESS | PAGE_GUARD) == 0 && p + n <= m.BaseAddress as usize + m.RegionSize
}
unsafe fn medida(b: usize) -> Option<(usize, usize)> {
    if b == 0 { return None; }
    let pe = b + *((b + 0x3c) as *const u32) as usize;
    Some((b, *((pe + 80) as *const u32) as usize))
}
/// O arquivo do Premiere em que este endereço está. Plugins e o Windows não contam.
unsafe fn modulo(p: usize) -> Option<(usize, usize)> {
    static NOSSOS: Mutex<Vec<(usize, usize)>> = Mutex::new(Vec::new());
    if let Some(m) = trava(&NOSSOS).iter().find(|(b, n)| p >= *b && p < b + n) { return Some(*m); }
    let mut h = std::ptr::null_mut();
    if GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, p as _, &mut h) == 0 { return None; }
    let m = medida(h as usize)?;
    let mut w = [0u16; 1024];
    let n = GetModuleFileNameW(h, w.as_mut_ptr(), 1024) as usize;
    let casa = std::env::current_exe().ok()?;
    if !std::path::PathBuf::from(String::from_utf16_lossy(&w[..n])).parent()?.as_os_str().eq_ignore_ascii_case(casa.parent()?) { return None; }
    trava(&NOSSOS).push(m);
    Some(m)
}

/// Nome da classe pelo RTTI: o que não for do próprio Premiere e do tipo esperado não é tocado.
unsafe fn classe(vt: usize, prefixo: &str) -> Option<String> {
    let (b, n) = modulo(vt)?;
    let dentro = |p: usize, t: usize| p >= b && p + t <= b + n && p % 4 == 0;
    if vt % 8 != 0 || !dentro(vt.checked_sub(8)?, 16) { return None; }
    let col = *((vt - 8) as *const usize);
    if !dentro(col, 24) { return None; }
    let col = std::slice::from_raw_parts(col as *const u32, 6);
    if col[0] != 1 || !dentro(b + col[3] as usize, 256) { return None; }
    let nome = std::slice::from_raw_parts((b + col[3] as usize + 16) as *const u8, 200);
    let nome = &nome[..nome.iter().position(|c| *c == 0)?];
    let nome = std::str::from_utf8(nome).ok()?;
    nome.strip_prefix(prefixo).map(str::to_string)
}

unsafe extern "system" fn pega(este: *mut c_void, saida: *mut *mut Keyframe, tempo: *const c_void) -> *mut *mut Keyframe {
    let original: Pega = std::mem::transmute(ORIGINAL.load(Ordering::Acquire));
    let r = original(este, saida, tempo);
    CHAMADAS.fetch_add(1, Ordering::Relaxed);
    let pedido = std::mem::replace(&mut *trava(&PEDIDO), Pedido::Nada);
    if !saida.is_null() && (*saida).is_null() { SEM_KEYFRAME.fetch_add(1, Ordering::Relaxed); }
    if saida.is_null() || (*saida).is_null() || *saida as usize % 8 != 0 { return r; }
    if let Some(t) = trava(&TIPO).as_mut().filter(|t| t.copia == 0) { t.copia = *saida as usize; }
    if matches!(pedido, Pedido::Nada) { return r; }
    let k = &mut **saida;
    let Some(classe) = classe(k.vt, ".?AV?$Keyframe@") else {
        *RECUSA.lock().unwrap_or_else(|e| e.into_inner()) = format!("vt {:x} modulo {:x?} tempo {} modo {} alcas {:?}", k.vt, modulo(k.vt), k.tempo, k.modo, k.alcas);
        return r;
    };
    let a = k.alcas;
    let cru = if classe.starts_with("_K") { format!("{:016x}", *(k as *const Keyframe as *const u64).add(7)) } else { String::new() };
    let reto = ponto(k, &classe).map_or(0, |p| Caminho::de(p));
    let texto = format!("{{\"tempo\":\"{}\",\"modo\":{},\"extra\":{},\"alcas\":[{:?},{:?},{:?},{:?}],\"cru\":\"{cru}\",\"reto\":{reto},\"classe\":\"{}\"}}", k.tempo, k.modo, k.extra, a[0], a[1], a[2], a[3], classe);
    *trava(&LIDO) = Some(texto);
    if let Pedido::Gravar(novo) = pedido { k.alcas = novo; }
    r
}

unsafe fn ligar() -> Result<(), String> {
    let mut g = LIGAR.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(r) = &*g { return r.clone(); }
    let r = (|| {
        let mut m = std::ptr::null_mut();
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_PIN | GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS, pega as *const () as _, &mut m);
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        // As DLLs se atualizam junto, mas cada uma tem a sua data.
        let datas: Option<Vec<String>> = ["ScriptLayerPPro.dll", "Backend.dll"].iter().map(|d| Exe::abrir(&parte(&exe, d)).map(|e| format!("{:08x}", e.data))).collect();
        let selo = datas.ok_or("executável ilegível")?.join("-");
        let chave = "Software\\ThresholdMods\\Alcas";
        let p = match ler(chave, &selo).and_then(|v| Pontos::lido(&v)) {
            Some(p) => p,
            None => { let p = achar(&exe).ok_or("esta versão do Premiere não é reconhecida")?; gravar(chave, &selo, &p.escrito()); p }
        };
        let onde = |p: &Ponto| p.aqui().ok_or("endereço fora do Premiere".to_string());
        LISTA.store(p.lista, Ordering::Release);
        KEYFRAME.store(p.keyframe, Ordering::Release);
        NO_OBJETO.store(p.conta == Conta::NoObjeto, Ordering::Release);
        let (pg, ap, rz) = (onde(&p.pega)?, onde(&p.aplica)?, onde(&p.raiz)?);
        crate::com_motor(|m| {
            let trio = [(pg, pega as *const () as usize, &ORIGINAL), (ap, aplica as *const () as usize, &APLICA), (rz, raiz as *const () as usize, &RAIZ_ORIGINAL)];
            for (alvo, novo, guarda) in trio {
                match m.preparar(DONO, alvo, novo) { Ok(o) => guarda.store(o, Ordering::Release), Err(e) => { m.soltar(DONO); return Err(e); } }
            }
            if m.aplicar() { Ok(()) } else { m.soltar(DONO); Err("não deu para ligar") }
        }).map_err(|e| e.to_string())
    })();
    *g = Some(r.clone());
    r
}

/// A janela do programa está minimizada? O script roda na mesma thread que a criou. Dona de si, com título e à vista: as outras são painéis soltos.
fn minimizada() -> bool {
    use windows_sys::Win32::{Foundation::{HWND, LPARAM}, UI::WindowsAndMessaging::*};
    static JANELA: AtomicUsize = AtomicUsize::new(0);
    unsafe extern "system" fn ve(h: HWND, l: LPARAM) -> i32 {
        if IsWindowVisible(h) == 0 || !GetWindow(h, GW_OWNER).is_null() || GetWindowTextLengthW(h) == 0 || GetWindowLongW(h, GWL_STYLE) as u32 & WS_MINIMIZEBOX == 0 { return 1; }
        *(l as *mut usize) = h as usize;
        0
    }
    unsafe {
        let mut h = JANELA.load(Ordering::Relaxed);
        if h == 0 || IsWindow(h as HWND) == 0 {
            h = 0;
            EnumThreadWindows(windows_sys::Win32::System::Threading::GetCurrentThreadId(), Some(ve), &mut h as *mut _ as LPARAM);
            JANELA.store(h, Ordering::Relaxed);
        }
        h != 0 && IsIconic(h as HWND) != 0
    }
}
fn atender(t: &str) -> String {
    // Perguntado o tempo todo: antes de qualquer outra coisa.
    if t == "entrar" { unsafe { crate::comecar() }; return "1".into(); }
    if t == "janela" { return if minimizada() { "1" } else { "0" }.into(); }
    let erro = |e: &str| format!("{{\"erro\":\"{}\"}}", e.replace(['"', '\\'], "'"));
    if let Err(e) = unsafe { ligar() } { return erro(&e); }
    let mut p = t.split_whitespace();
    match p.next() {
        Some("ler") => { trava(&LIDO).take(); *trava(&PEDIDO) = Pedido::Ler; "{}".into() }
        Some("gravar") => {
            let v: Vec<f64> = p.filter_map(|x| x.parse().ok()).filter(|x: &f64| x.is_finite()).collect();
            let Ok(v) = <[f64; 4]>::try_from(v) else { return erro("alças inválidas") };
            trava(&LIDO).take();
            *trava(&PEDIDO) = Pedido::Gravar(v);
            "{}".into()
        }
        // mudar <tempo> <tipo> <alças> [cor | auto | reto | vira | dobra]: vale para o próximo setValueAtKey.
        Some("mudar") => {
            let v: Vec<&str> = p.collect();
            let ok = || Some(Muda {
                tempo: v.first()?.parse().ok()?, modo: v.get(1)?.parse().ok().filter(|m| [0, 4, 5].contains(m))?,
                alcas: <[f64; 4]>::try_from(v.get(2..6)?.iter().filter_map(|x| x.parse().ok()).filter(|x: &f64| x.is_finite()).collect::<Vec<_>>()).ok()?,
                caminho: v.get(6).and_then(|c| Caminho::lido(c)),
                cru: match v.get(6) { Some(c) if Caminho::lido(c).is_none() => Some(u64::from_str_radix(c, 16).ok()?), _ => None },
            });
            let Some(m) = ok() else { return erro("keyframe inválido") };
            trava(&LIDO).take();
            *trava(&MUDA) = Some(m);
            "{}".into()
        }
        // arma {<tempo> <tipo> <4 alças> | -<n>}…: na ordem em que a gravação adiciona; -n pula n keyframes.
        Some("arma") => {
            let mut lista = Vec::new();
            while let Some(x) = p.next() {
                if let Some(n) = x.strip_prefix('-') {
                    let Ok(n) = n.parse::<usize>() else { return erro("lista inválida") };
                    if lista.len() + n > 100_000 { return erro("lista grande demais"); }
                    lista.resize(lista.len() + n, None);
                    continue;
                }
                let v: Vec<&str> = std::iter::once(x).chain(p.by_ref().take(5)).collect();
                let um = || {
                    let al: Vec<f64> = v.get(2..6)?.iter().filter_map(|x| x.parse().ok()).filter(|x: &f64| x.is_finite()).collect();
                    Some((v[0].parse().ok()?, v.get(1)?.parse().ok().filter(|m| [0, 4, 5].contains(m))?, <[f64; 4]>::try_from(al).ok()?))
                };
                let Some(k) = um() else { return erro("lista inválida") };
                lista.push(Some(k));
            }
            *trava(&ARMA) = Some(Arma { lista, ..Default::default() });
            "{}".into()
        }
        Some("desarma") => { let a = trava(&ARMA).take().unwrap_or_default(); format!("{{\"n\":{},\"viu\":\"{}\"}}", a.feitas, a.viu.replace(['"', '\\'], "'")) }
        // tipo <tipo>: vale para o próximo setInterpolationTypeAtKey, pedido com 0 ou 1. Com alças, vem junto de um "gravar".
        Some("tipo") => {
            let Some(modo) = p.next().and_then(|x| x.parse().ok()).filter(|m| [0, 4, 5].contains(m)) else { return erro("tipo inválido") };
            *trava(&TIPO) = Some(Tipo { modo, copia: 0, feito: false });
            "{}".into()
        }
        // Entrou? Sempre desarma.
        Some("tipou") => if trava(&TIPO).take().is_some_and(|t| t.feito) { "1" } else { "0" }.into(),
        // Sempre desarma: um pedido que não achou keyframe não pode sobrar para o próximo.
        Some("fim") => { *trava(&PEDIDO) = Pedido::Nada; trava(&MUDA).take(); trava(&TIPO).take(); trava(&LIDO).take().unwrap_or_else(|| "null".into()) }
        // juntar → várias gravações → levar → o script troca o nome do clipe → pronto
        Some("juntar") => { recomecar(); trava(&CARONA).segurar = true; "{}".into() }
        Some("levar") => format!("{}", trava(&CARONA).fechar()),
        Some("pronto") => format!("{}", recomecar()),
        Some("estado") => format!("{{\"chamadas\":{},\"semKeyframe\":{},\"recusa\":\"{}\",\"original\":\"{:x}\"}}", CHAMADAS.load(Ordering::Relaxed), SEM_KEYFRAME.load(Ordering::Relaxed), RECUSA.lock().unwrap_or_else(|e| e.into_inner()), ORIGINAL.load(Ordering::Relaxed)),
        _ => erro("pedido desconhecido"),
    }
}

/// Para os mods: endereço de uma função virtual de uma classe do Premiere, ou nulo.
/// Fica guardado por versão do executável, porque procurar lê o arquivo inteiro.
#[no_mangle]
pub unsafe extern "C" fn thVirtual(nome: *const c_char, desvio: u32, indice: u32) -> *mut c_void {
    std::panic::catch_unwind(|| {
        let nome = CStr::from_ptr(nome).to_str().ok()?;
        // Classe@Parte@@ mora em Parte.dll, quando existe.
        let casa = nome.strip_suffix("@@").and_then(|n| n.rsplit('@').next()).unwrap_or("");
        let p = parte(&std::env::current_exe().ok()?, &format!("{casa}.dll"));
        let mut e = Exe::abrir(&p)?;
        let chave = format!("Software\\ThresholdMods\\Alcas\\{:08x}", e.data);
        let item = format!("{nome}+{desvio}.{indice}");
        let rva = match ler(&chave, &item).and_then(|v| usize::from_str_radix(&v, 16).ok()) {
            Some(r) => r,
            None => { let r = e.virtual_de(nome, Some(desvio), 0, indice as usize)?; gravar(&chave, &item, &format!("{r:x}")); r }
        };
        Ponto::novo(&p, rva)?.aqui().map(|a| a as *mut c_void)
    }).ok().flatten().unwrap_or(std::ptr::null_mut())
}

// Interface do ExternalObject do ExtendScript.
#[repr(C)]
pub struct Dado { valor: *mut c_void, tipo: i32, folga: i32 }
const TEXTO: i32 = 4;

#[no_mangle]
pub extern "C" fn ESGetVersion() -> i32 { 1 }
#[no_mangle]
pub extern "C" fn ESInitialize(_: *const *const Dado, _: i32) -> *const c_char { c"thAlcas_s".as_ptr() }
#[no_mangle]
pub extern "C" fn ESTerminate() {}
#[no_mangle]
pub unsafe extern "C" fn ESFreeMem(p: *mut c_void) { if !p.is_null() { drop(CString::from_raw(p as *mut c_char)); } }
#[no_mangle]
pub unsafe extern "C" fn thAlcas(args: *const Dado, n: i32, volta: *mut Dado) -> i32 {
    std::panic::catch_unwind(|| {
        if n < 1 || args.is_null() || (*args).tipo != TEXTO || (*args).valor.is_null() { return 20; }
        let r = atender(&CStr::from_ptr((*args).valor as *const c_char).to_string_lossy());
        (*volta).valor = CString::new(r).unwrap_or_default().into_raw() as *mut c_void;
        (*volta).tipo = TEXTO;
        0
    }).unwrap_or(20)
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn cheia_nao_leva_metade() {
        let mut c = Carona { segurar: true, ..Default::default() };
        for i in 0..MAXIMO { assert!(c.guardar([i + 8, 0, 0])); }
        assert_eq!(c.fechar(), MAXIMO);
        c.segurar = true;
        assert!(!c.guardar([8, 0, 0]));
        assert_eq!((c.fechar(), c.levar, c.segurar), (0, false, false));
        assert_eq!(Carona::default().fechar(), 0);
    }
    #[test]
    fn sabe_se_esta_minimizada() {
        use windows_sys::Win32::UI::WindowsAndMessaging::*;
        assert_eq!(atender("janela"), "0");
        // Fora da barra de tarefas e já minimizada: não aparece para ninguém.
        unsafe {
            let classe = crate::registro::w("STATIC");
            let h = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, classe.as_ptr(), crate::registro::w("teste").as_ptr(), WS_OVERLAPPEDWINDOW | WS_VISIBLE | WS_MINIMIZE, -9000, -9000, 50, 50, std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null_mut(), std::ptr::null());
            assert!(!h.is_null());
            assert_eq!(atender("janela"), "1");
            DestroyWindow(h);
            assert_eq!(atender("janela"), "0");
        }
    }

    // ---- ações de mentira, com a cara que o Premiere dá às dele

    /// O caminho de um keyframe de Posição, na forma lida nas DLLs do 2020 e do 2024: valor, dois números e quatro tangentes.
    #[test]
    fn caminho_de_um_ponto() {
        const P: &str = "V?$PointT@N@geom@dvacore@@@MF@@";
        let mut m = [0u64; 14];
        m[7] = 0.5f64.to_bits(); m[8] = 0.25f64.to_bits(); m[9] = 5 | 4 << 32; m[10] = (-0.1f64).to_bits(); m[12] = 0.1f64.to_bits();
        let kf = |m: &mut [u64; 14]| m.as_mut_ptr() as *mut Keyframe;
        unsafe {
            assert!(ponto(kf(&mut m), "N@MF@@").is_none() && ponto(kf(&mut m), "_K@MF@@").is_none());
            assert_eq!(Caminho::de(ponto(kf(&mut m), P).unwrap()), 0);
            for (c, n) in [(Caminho::Reto, 1), (Caminho::Vira, 2), (Caminho::Dobra, 3), (Caminho::Auto, 0)] {
                c.por(ponto(kf(&mut m), P).unwrap());
                let p = ponto(kf(&mut m), P).unwrap();
                assert_eq!((Caminho::de(p), p.valor), (n, [0.5, 0.25]), "{c:?}");
                assert!(p.tangentes.iter().all(|t| t.abs() < 1e-9));
            }
            // As tangentes que a pessoa puxou não são nossas.
            m[9] = 5 | 2 << 32; m[10] = 0.3f64.to_bits();
            Caminho::Auto.por(ponto(kf(&mut m), P).unwrap());
            assert_eq!((ponto(kf(&mut m), P).unwrap().tangentes[0], Caminho::de(ponto(kf(&mut m), P).unwrap())), (0.3, 4));
            // Outra forma nesse lugar: não se toca.
            m[9] = 0x7ff6_1234_5678;
            assert!(ponto(kf(&mut m), P).is_none());
        }
        assert_eq!((Caminho::lido("vira"), Caminho::lido("reto"), Caminho::lido("ffff0000ffff8001")), (Some(Caminho::Vira), Some(Caminho::Reto), None));
    }

    /// Uma classe com o nome onde o Premiere o guarda. Mora no próprio programa de teste, como as do Premiere moram nele.
    #[repr(C, align(16))]
    struct Classe { tipo: [usize; 2], nome: [u8; 264], col: [u32; 6], antes: usize, vt: [usize; 8] }
    static mut CLASSES: [Classe; 5] = [const { Classe { tipo: [0; 2], nome: [0; 264], col: [0; 6], antes: 0, vt: [0; 8] } }; 5];
    // Um objeto: a tabela, os usos (é onde o 2020 os conta) e os dados.
    type Objeto = *mut usize;
    unsafe extern "system" fn prende(o: Objeto) -> usize { *o.add(1) += 1; *o.add(1) }
    unsafe extern "system" fn solta(o: Objeto) -> usize { assert!(*o.add(1) > 0, "solta uma vez a mais"); *o.add(1) -= 1; *o.add(1) }
    unsafe fn classe_falsa(i: usize, nome: &str) -> usize {
        let c = &raw mut CLASSES[i];
        let base = GetModuleHandleW(std::ptr::null()) as usize;
        std::ptr::copy_nonoverlapping(nome.as_ptr(), &raw mut (*c).nome as *mut u8, nome.len());
        (*c).col = [1, 0, 0, (&raw const (*c).tipo as usize - base) as u32, 0, 0];
        (*c).antes = &raw const (*c).col as usize;
        (*c).vt[PRENDER] = prende as *const () as usize;
        (*c).vt[SOLTAR] = solta as *const () as usize;
        &raw const (*c).vt as usize
    }
    fn solto<const N: usize>(p: [usize; N]) -> Objeto { Box::into_raw(Box::new(p)) as Objeto }
    static VISTAS: Mutex<Vec<usize>> = Mutex::new(Vec::new());
    static APLICADAS: AtomicUsize = AtomicUsize::new(0);
    static COPIA: AtomicUsize = AtomicUsize::new(0);
    static SOBROU: AtomicUsize = AtomicUsize::new(0);
    // Como o Premiere 2020 faz: solta o que recebeu antes de voltar.
    unsafe extern "system" fn aplica_de_la(quem: *mut c_void, acao: *const Acao, _: usize, _: *mut c_void) -> usize {
        APLICADAS.fetch_add(1, Ordering::Relaxed);
        if no_objeto() { solta(*(acao as *const Objeto)); solta(*(quem as *const Objeto)); }
        0
    }
    unsafe extern "system" fn raiz_de_la(_: *mut c_void, acao: *const Acao, _: usize, _: usize, _: usize, _: usize) -> usize {
        let [ini, fim, _] = *(((*acao)[0] + LISTA.load(Ordering::Relaxed)) as *const [usize; 3]);
        *trava(&VISTAS) = std::slice::from_raw_parts(ini as *const usize, (fim - ini) / 8).to_vec();
        if no_objeto() { SOBROU.store(solta((*acao)[0] as Objeto), Ordering::Relaxed); }
        7
    }
    unsafe extern "system" fn pega_de_la(_: *mut c_void, saida: *mut *mut Keyframe, _: *const c_void) -> *mut *mut Keyframe { *saida = COPIA.load(Ordering::Relaxed) as _; saida }
    unsafe fn keyframe(vt: usize, tempo: i64) -> *mut Keyframe {
        let k = solto([0; 8]) as *mut Keyframe;
        *k = Keyframe { vt, tempo, modo: 1, extra: 0, alcas: [0.0; 4] };
        k
    }
    unsafe fn como(k: *mut Keyframe) -> (i64, i32, [f64; 4]) { ((*k).tempo, (*k).modo, (*k).alcas) }

    /// As duas gerações pelo mesmo caminho: gravar um keyframe, acertar o tipo de outro, juntar tudo num Ctrl+Z e completar uma
    /// gravação que não é do script. No fim, cada referência foi solta uma vez só.
    #[test]
    fn as_duas_geracoes_de_acoes() {
        unsafe {
            let adiciona = classe_falsa(0, ".?AV?$Action@VComponentAddKeyframeAction@BE@@@BE@@");
            let atualiza = classe_falsa(1, ".?AV?$Action@VComponentUpdateKeyframeAction@BE@@@BE@@");
            let composta = classe_falsa(2, ".?AVCompoundAction@BE@@");
            let numero = classe_falsa(3, ".?AV?$Keyframe@M@MF@@");
            let executor = classe_falsa(4, ".?AVExecutor@BE@@");
            APLICA.store(aplica_de_la as *const () as usize, Ordering::Release);
            RAIZ_ORIGINAL.store(raiz_de_la as *const () as usize, Ordering::Release);
            ORIGINAL.store(pega_de_la as *const () as usize, Ordering::Release);
            *trava(&LIGAR) = Some(Ok(()));
            for (de2020, onde, lista) in [(true, 3usize, 2usize), (false, 6, 3)] {
                NO_OBJETO.store(de2020, Ordering::Release);
                KEYFRAME.store(onde, Ordering::Release);
                LISTA.store(lista * 8, Ordering::Release);
                APLICADAS.store(0, Ordering::Relaxed);
                let quem: Objeto = solto([executor, 9]);
                let quem = &raw const quem as *mut c_void;
                let usos_de_quem = || *(*(quem as *const Objeto)).add(1);
                let acao = |vt: usize, k: *mut Keyframe| {
                    let a = solto([vt, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
                    *a.add(onde) = k as usize; *a.add(onde + 1) = solto([0, 1 | 1 << 32]) as usize; *a.add(onde + 2) = (*k).tempo as usize;
                    a
                };
                // No 2020 o que vem depois do ponteiro é lixo, e não pode ser usado.
                let referencia = |a: Objeto| -> Acao { if de2020 { [a as usize, 0xdead, 0xdead] } else { [a as usize, a as usize, solto([0, 1 | 1 << 32]) as usize] } };
                let usos = |r: &Acao| if de2020 { *(r[0] as Objeto).add(1) } else { *(r[2] as *const u32).add(2) as usize };

                // Um keyframe inteiro pelo setValueAtKey, guardado para o Ctrl+Z.
                let k1 = keyframe(numero, 500);
                let a1 = acao(adiciona, k1); let r1 = referencia(a1);
                assert_eq!(atender("juntar"), "{}");
                assert_eq!(atender("mudar 900 5 0.5 0.25 -1 0.75"), "{}");
                assert_eq!(aplica(quem, &r1, 0, std::ptr::null_mut()), 0);
                assert_eq!(como(k1), (900, 5, [0.5, 0.25, -1.0, 0.75]), "2020: {de2020}");
                assert_eq!(*a1.add(onde + 2), 900);
                assert_eq!(atender("fim"), "{}");

                // O tipo de um que já existe: só na ação que grava aquela cópia.
                let (k2, outro) = (keyframe(numero, 700), keyframe(numero, 700));
                let r2 = referencia(acao(atualiza, k2)); let rx = referencia(acao(atualiza, outro));
                COPIA.store(k2 as usize, Ordering::Relaxed);
                let mut saida = std::ptr::null_mut();
                assert!(atender("tipo 6").contains("erro"), "o 6 fecha o Premiere");
                assert_eq!((atender("tipo 5"), atender("gravar 1 2 3 4")), ("{}".into(), "{}".into()));
                pega(std::ptr::null_mut(), &mut saida, std::ptr::null());
                assert_eq!(como(k2), (700, 1, [1.0, 2.0, 3.0, 4.0]));
                tipar(&rx);
                assert_eq!(((*outro).modo, (*k2).modo), (1, 1), "esta ação não grava a cópia do pedido");
                assert_eq!(aplica(quem, &r2, 0, std::ptr::null_mut()), 0);
                assert_eq!(como(k2), (700, 5, [1.0, 2.0, 3.0, 4.0]), "2020: {de2020}");
                assert_eq!((atender("tipou"), atender("tipou")), ("1".into(), "0".into()));
                assert_ne!(atender("fim"), "null");
                // Um pedido que não achou keyframe não sobra para o próximo.
                assert_eq!((atender("tipo 4"), atender("fim")), ("{}".into(), "null".into()));
                (*k2).modo = 1;
                pega(std::ptr::null_mut(), &mut saida, std::ptr::null());
                tipar(&r2);
                assert_eq!((*k2).modo, 1);
                (*k2).modo = 5;

                // Guardadas, e não aplicadas. No 2020 quem as aplicaria é solto por quem é chamado: aqui, nós.
                assert_eq!((APLICADAS.load(Ordering::Relaxed), usos_de_quem()), (0, if de2020 { 7 } else { 9 }));
                assert_eq!((usos(&r1), usos(&r2)), if de2020 { (1, 1) } else { (2, 2) });
                // A troca de nome: a composta leva as nossas e volta a ter as dela.
                assert_eq!(atender("levar"), "2");
                let comp = solto([composta, 1, 0, 0, 0, 0, 0, 0]);
                let dela = [0x111usize, 0x222, 0x333];
                *(comp.add(lista) as *mut [usize; 3]) = dela;
                let rc = referencia(comp);
                assert_eq!(raiz(std::ptr::null_mut(), &rc, 0, 0, 0, 0), 7);
                assert_eq!(*trava(&VISTAS), if de2020 { vec![r1[0], r2[0]] } else { [r1, r2].concat() }, "2020: {de2020}");
                assert_eq!(*(comp.add(lista) as *mut [usize; 3]), dela);
                if de2020 { assert_eq!(SOBROU.load(Ordering::Relaxed), 1, "a composta sumiria antes de receber a lista de volta"); }
                assert_eq!(atender("pronto"), "2");
                assert_eq!((usos(&r1), usos(&r2), usos(&rc)), if de2020 { (0, 0, 0) } else { (1, 1, 1) });

                // Não coube: a ação é engolida, e solta na hora.
                let r3 = referencia(acao(adiciona, keyframe(numero, 1)));
                assert_eq!(atender("juntar"), "{}");
                trava(&CARONA).acoes = vec![[0; 3]; MAXIMO];
                assert_eq!(aplica(quem, &r3, 0, std::ptr::null_mut()), 0);
                assert_eq!((usos(&r3), usos_de_quem()), if de2020 { (0, 6) } else { (1, 9) });
                assert_eq!((atender("levar"), atender("pronto")), ("0".into(), "0".into()));

                // Gravação que não é do script: as alças entram nos keyframes da composta, na ordem.
                let (k4, k5) = (keyframe(numero, 10), keyframe(numero, 20));
                let filhas: Vec<Acao> = [k4, k5].map(|k| referencia(acao(adiciona, k))).to_vec();
                let em_fila: Vec<usize> = if de2020 { filhas.iter().map(|r| r[0]).collect() } else { filhas.concat() };
                let ini = em_fila.as_ptr() as usize;
                let comp = solto([composta, 1, 0, 0, 0, 0, 0, 0]);
                *(comp.add(lista) as *mut [usize; 3]) = [ini, ini + em_fila.len() * 8, ini + em_fila.len() * 8];
                assert_eq!(atender("arma 10 4 0 0 0 0 20 5 1 2 3 4"), "{}");
                assert_eq!(raiz(std::ptr::null_mut(), &referencia(comp), 0, 0, 0, 0), 7);
                assert_eq!(atender("desarma"), "{\"n\":2,\"viu\":\"\"}");
                assert_eq!((como(k4), como(k5)), ((10, 4, [0.0; 4]), (20, 5, [1.0, 2.0, 3.0, 4.0])));
            }
        }
    }
    #[test]
    fn o_que_ficou_guardado_continua_valendo() {
        let p = |a: &str, r| Ponto { arquivo: a.into(), rva: r };
        let antigo = "18417ca0@Adobe Premiere Pro.exe|19544e30@Adobe Premiere Pro.exe|19d1abf0@Adobe Premiere Pro.exe|10";
        let x = Pontos::lido(antigo).unwrap();
        assert_eq!((x.lista, x.conta, x.keyframe), (0x10, Conta::AoLado, 6));
        assert_eq!(x.escrito(), format!("{antigo}|lado|6"));
        assert_eq!(Pontos::lido(&x.escrito()), Some(x));
        // O que o motor 0.3.0 guardou no 25.5.0. Ele não media o lugar do keyframe, e lá é outro: tem de procurar de novo.
        assert_eq!(Pontos::lido("a9df0@ScriptLayerPPro.dll|4f8090@Backend.dll|5155a0@Backend.dll|18"), None);
        let y = Pontos { pega: p("a.dll", 1), aplica: p("b.dll", 2), raiz: p("b.dll", 3), lista: 0x10, conta: Conta::NoObjeto, keyframe: 3 };
        assert_eq!(Pontos::lido(&y.escrito()), Some(y));
        for ruim in ["", "1@a|2@b|3@b", "1@a|2@b|3@b|10|outro|3", "1@a|2@b|3@b|10|objeto|0", "1@a|2@b|3@b|10|objeto|ff"] { assert_eq!(Pontos::lido(ruim), None, "{ruim}"); }
    }
}
