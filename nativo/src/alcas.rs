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

use crate::registro::{gravar, ler};
use iced_x86::{Decoder, DecoderOptions, Instruction, Mnemonic, OpKind, Register};
use std::ffi::{c_char, c_void, CStr, CString};
use std::io::{Read, Seek, SeekFrom};
use std::sync::atomic::{AtomicUsize, Ordering};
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
    fn ler(&mut self, rva: usize, n: usize) -> Option<Vec<u8>> {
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

        let b = self.ler(metodo, 0x400)?;
        let ins: Vec<Instruction> = Decoder::with_ip(64, &b, metodo as u64, DecoderOptions::NONE).into_iter().collect();
        // mov rax,[rsp+N] ; mov [rax+10h],reg32 = o tipo novo entrando na cópia
        let j = ins.windows(2).position(|w| w[0].mnemonic() == Mnemonic::Mov && w[0].op0_register() == Register::RAX && w[0].memory_base() == Register::RSP && w[0].op1_kind() == OpKind::Memory
            && w[1].mnemonic() == Mnemonic::Mov && w[1].op0_kind() == OpKind::Memory && w[1].memory_base() == Register::RAX && w[1].memory_displacement64() == 0x10 && w[1].op1_register().is_gpr32())?;
        let vaga = ins[j].memory_displacement64();
        let k = ins[..j].iter().position(|x| x.mnemonic() == Mnemonic::Lea && x.op0_register() == Register::RDX && x.memory_base() == Register::RSP && x.memory_displacement64() == vaga)?;
        let c = ins[k..(k + 4).min(j)].iter().find(|x| x.is_call_near())?;
        // call r10 (monta a ação) e, logo depois, quem a aplica no parâmetro:
        // lea r9 ; movzx r8d ; lea rdx ; lea rcx ; call
        let ap = ins[j..].windows(5).position(|w| w[0].mnemonic() == Mnemonic::Lea && w[0].op0_register() == Register::R9
            && w[1].mnemonic() == Mnemonic::Movzx && w[1].op0_register() == Register::R8D
            && matches!(w[2].mnemonic(), Mnemonic::Lea | Mnemonic::Mov) && w[2].op0_register() == Register::RDX
            && matches!(w[3].mnemonic(), Mnemonic::Lea | Mnemonic::Mov) && w[3].op0_register() == Register::RCX && (w[4].is_call_near() || w[4].is_call_near_indirect()))?;
        let f = &ins[j + ap + 4];
        let f = if f.is_call_near() { Chamada::Daqui(f.near_branch64() as usize) } else if f.is_ip_rel_memory_operand() { Chamada::Vaga(f.ip_rel_memory_address() as usize) } else { return None };
        Some((c.near_branch64() as usize, f))
    }
}
enum Chamada { Daqui(usize), Vaga(usize) }

/// Onde fica a lista dentro da ação composta: a função que percorre as ações lê o fim e o começo dela, vizinhos.
fn lista_da_composta(e: &mut Exe) -> Option<usize> {
    let f = e.virtual_de("CompoundAction@BE@@", None, 4, 2)?;
    let b = e.ler(f, 96)?;
    let ins: Vec<Instruction> = Decoder::with_ip(64, &b, f as u64, DecoderOptions::NONE).into_iter().collect();
    let campo = |i: &Instruction| (i.mnemonic() == Mnemonic::Mov && i.op0_register().is_gpr64() && i.op1_kind() == OpKind::Memory && i.memory_base() != Register::RSP && !i.is_ip_rel_memory_operand()).then(|| (i.memory_base(), i.memory_displacement64() as usize));
    ins.windows(2).find_map(|w| { let (a, b) = (campo(&w[0])?, campo(&w[1])?); (a.0 == b.0 && a.1 == b.1 + 8 && (8..0x80).contains(&b.1)).then_some(b.1) })
}

/// O arquivo do Premiere em que uma parte mora: a DLL dela ou, nas versões de um arquivo só, o próprio programa.
pub fn parte(exe: &std::path::Path, dll: &str) -> std::path::PathBuf { let d = exe.with_file_name(dll); if d.is_file() { d } else { exe.to_path_buf() } }

/// Os três pontos de que precisamos. Qualquer dúvida devolve nada.
pub fn achar(exe: &std::path::Path) -> Option<Pontos> {
    let (script, fundo) = (parte(exe, "ScriptLayerPPro.dll"), parte(exe, "Backend.dll"));
    let mut s = Exe::abrir(&script)?;
    let (pega, aplica) = s.metodo()?;
    let aplica = match aplica {
        Chamada::Daqui(r) => Ponto::novo(&script, r)?,
        Chamada::Vaga(v) => {
            let (dll, nome) = s.importado(v)?;
            if !nome.contains("ExecuteActionWithoutUndo@BE@@") { return None; }
            let p = exe.with_file_name(dll);
            Ponto::novo(&p, Exe::abrir(&p)?.exportado(&nome)?)?
        }
    };
    let mut f = Exe::abrir(&fundo)?;
    let raiz = f.virtual_de("Executor@BE@@", None, 14, 1)?;
    Some(Pontos { pega: Ponto::novo(&script, pega)?, aplica, raiz: Ponto::novo(&fundo, raiz)?, lista: lista_da_composta(&mut f)? })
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
pub struct Pontos { pub pega: Ponto, pub aplica: Ponto, pub raiz: Ponto, pub lista: usize }
impl Pontos {
    fn escrito(&self) -> String { [&self.pega, &self.aplica, &self.raiz].map(|p| format!("{:x}@{}", p.rva, p.arquivo)).join("|") + &format!("|{:x}", self.lista) }
    fn lido(t: &str) -> Option<Pontos> {
        let [a, b, c, l] = t.split('|').collect::<Vec<_>>()[..] else { return None };
        let um = |p: &str| { let (r, a) = p.split_once('@')?; Some(Ponto { arquivo: a.to_string(), rva: usize::from_str_radix(r, 16).ok()? }) };
        Some(Pontos { pega: um(a)?, aplica: um(b)?, raiz: um(c)?, lista: usize::from_str_radix(l, 16).ok()? })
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
/// Onde a ação composta guarda a lista: +0x10 no 2026 e no 2027, +0x18 no 2024.
static LISTA: AtomicUsize = AtomicUsize::new(0);

// ---- desfazer
//
// Mudança de propriedade por script não entra no Ctrl+Z do Premiere: ela é
// aplicada direto no parâmetro. Trocar o nome do clipe entra. Então seguramos as
// nossas ações em vez de aplicá-las e, quando o script pede um nome novo,
// trocamos o conteúdo dessa ação composta pelo nosso. O nome não muda, e tudo
// vira um Ctrl+Z só.

/// Referência contada a uma ação: interface, objeto e contador (o do MSVC).
type Acao = [usize; 3];
#[derive(Default)]
struct Carona { segurar: bool, levar: bool, acoes: Vec<Acao>, levadas: usize }
static CARONA: Mutex<Carona> = Mutex::new(Carona { segurar: false, levar: false, acoes: Vec::new(), levadas: 0 });

unsafe fn contador(a: &Acao, desvio: usize) -> &std::sync::atomic::AtomicI32 { &*((a[2] + desvio) as *const std::sync::atomic::AtomicI32) }
unsafe fn largar(acoes: Vec<Acao>) {
    for a in acoes {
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
struct Muda { tempo: i64, modo: i32, alcas: [f64; 4], cru: Option<u64> }
static MUDA: Mutex<Option<Muda>> = Mutex::new(None);

unsafe fn mudar(acao: *const Acao) {
    if acao.is_null() || (*acao)[0] == 0 || (*acao)[0] % 8 != 0 || trava(&MUDA).is_none() { return; }
    let a = (*acao)[0] as *mut usize;
    if classe(*a, ".?AV?$Action@VComponentAddKeyframeAction@BE@@").is_none() { return; }
    let Some(m) = trava(&MUDA).take() else { return };
    let (k, dono) = (*a.add(6) as *mut Keyframe, *a.add(7));
    if k as usize % 8 != 0 || dono % 8 != 0 || !legivel(k as usize, 64) || !legivel(dono, 16) { return; }
    let Some(tipo) = classe((*k).vt, ".?AV?$Keyframe@") else { return };
    // Só mexe se a forma for a esperada e se a cópia for só da ação e do script que a criou.
    if (*k).tempo as usize != *a.add(8) || contador(&[0, 0, dono], 8).load(Ordering::Acquire) > 3 { return; }
    if m.cru.is_some() != tipo.starts_with("_K") { return; }
    (*k).tempo = m.tempo;
    *a.add(8) = m.tempo as usize;
    (*k).modo = m.modo;
    (*k).alcas = m.alcas;
    if let Some(c) = m.cru { *(k as *mut u64).add(7) = c; }
    *trava(&LIDO) = Some("{}".into());
}

type Aplica = unsafe extern "system" fn(*mut c_void, *const Acao, usize, *mut c_void) -> usize;
unsafe extern "system" fn aplica(quem: *mut c_void, acao: *const Acao, avisa: usize, ctx: *mut c_void) -> usize {
    let original: Aplica = std::mem::transmute(APLICA.load(Ordering::Acquire));
    mudar(acao);
    {
        let mut c = trava(&CARONA);
        if c.segurar && c.acoes.len() < 4096 && !acao.is_null() && (*acao)[0] != 0 && (*acao)[2] != 0
            && classe(*((*acao)[0] as *const usize), ".?AV?$Action@VComponent").is_some() {
            contador(&*acao, 8).fetch_add(1, Ordering::AcqRel);
            c.acoes.push(*acao);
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
        let tam = std::mem::size_of::<Acao>();
        if ini == 0 || fim < ini || (fim - ini) % tam != 0 || (fim - ini) / tam > 200_000 { return; }
        for i in 0..(fim - ini) / tam { colher(&*((ini + i * tam) as *const Acao), fundo + 1, ks, viu); }
        return;
    }
    if viu.len() < 600 { let n = classe(*a, ".?AV").unwrap_or_else(|| "?".into()); if !viu.contains(&n) { viu.push_str(&n); viu.push(' '); } }
}
unsafe fn completar(acao: *const Acao) {
    let mut g = trava(&ARMA);
    let Some(arma) = g.as_mut() else { return };
    if arma.feitas > 0 || acao.is_null() { return; }
    let mut ks = Vec::new();
    colher(&*acao, 0, &mut ks, &mut arma.viu);
    if ks.is_empty() { return; }
    if ks.len() != arma.lista.len() { arma.viu.push_str(&format!("[{} keyframes] ", ks.len())); return; }
    let mut faz = Vec::new();
    for (a, l) in ks.iter().zip(&arma.lista) {
        let Some((t, modo, al)) = l else { continue };
        let k = *a.add(6) as *mut Keyframe;
        if k as usize % 8 != 0 || !legivel(k as usize, 64) || classe((*k).vt, ".?AV?$Keyframe@").is_none() || (*k).tempo != *t || *a.add(8) != *t as usize { arma.viu.push_str("[forma] "); return; }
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
    let mut nossas = { let mut c = trava(&CARONA); c.levar = false; c.levadas = c.acoes.len(); std::mem::take(&mut c.acoes) };
    // vetor da composta: começo, fim e capacidade. Devolvido antes de alguém liberá-lo.
    let lista = ((*acao)[0] + LISTA.load(Ordering::Acquire)) as *mut [usize; 3];
    let dele = *lista;
    let ini = nossas.as_mut_ptr() as usize;
    let fim = ini + nossas.len() * std::mem::size_of::<Acao>();
    *lista = [ini, fim, fim];
    let r = original(este, acao, a3, a4, a5, a6);
    *lista = dele;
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
    if matches!(pedido, Pedido::Nada) || saida.is_null() || (*saida).is_null() || *saida as usize % 8 != 0 { return r; }
    let k = &mut **saida;
    let Some(classe) = classe(k.vt, ".?AV?$Keyframe@") else {
        *RECUSA.lock().unwrap_or_else(|e| e.into_inner()) = format!("vt {:x} modulo {:x?} tempo {} modo {} alcas {:?}", k.vt, modulo(k.vt), k.tempo, k.modo, k.alcas);
        return r;
    };
    let a = k.alcas;
    let cru = if classe.starts_with("_K") { format!("{:016x}", *(k as *const Keyframe as *const u64).add(7)) } else { String::new() };
    let texto = format!("{{\"tempo\":\"{}\",\"modo\":{},\"extra\":{},\"alcas\":[{:?},{:?},{:?},{:?}],\"cru\":\"{cru}\",\"classe\":\"{}\"}}", k.tempo, k.modo, k.extra, a[0], a[1], a[2], a[3], classe);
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

fn atender(t: &str) -> String {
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
        // mudar <tempo> <tipo> <alças> [cor]: vale para o próximo setValueAtKey.
        Some("mudar") => {
            let v: Vec<&str> = p.collect();
            let ok = || Some(Muda {
                tempo: v.first()?.parse().ok()?, modo: v.get(1)?.parse().ok().filter(|m| [0, 4, 5].contains(m))?,
                alcas: <[f64; 4]>::try_from(v.get(2..6)?.iter().filter_map(|x| x.parse().ok()).filter(|x: &f64| x.is_finite()).collect::<Vec<_>>()).ok()?,
                cru: match v.get(6) { Some(c) => Some(u64::from_str_radix(c, 16).ok()?), None => None },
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
        // Sempre desarma: um pedido que não achou keyframe não pode sobrar para o próximo.
        Some("fim") => { *trava(&PEDIDO) = Pedido::Nada; trava(&MUDA).take(); trava(&LIDO).take().unwrap_or_else(|| "null".into()) }
        // juntar → várias gravações → levar → o script troca o nome do clipe → pronto
        Some("juntar") => { recomecar(); trava(&CARONA).segurar = true; "{}".into() }
        Some("levar") => { let mut c = trava(&CARONA); c.segurar = false; c.levar = !c.acoes.is_empty(); format!("{}", c.acoes.len()) }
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
