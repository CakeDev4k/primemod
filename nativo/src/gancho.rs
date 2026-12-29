//! Interceptação de funções dentro do Premiere.
//!
//! Desligar um gancho nunca reescreve código: o salto passa por um ponteiro, e
//! desligar é apontá-lo para a função original. É uma escrita só, sem pausar
//! ninguém e sem janela em que uma thread fique no meio.

use iced_x86::{BlockEncoder, BlockEncoderOptions, Decoder, DecoderOptions, FlowControl, Instruction, InstructionBlock};
use std::sync::atomic::{AtomicU64, Ordering};
use windows_sys::Win32::Foundation::*;
use windows_sys::Win32::System::Diagnostics::Debug::*;
use windows_sys::Win32::System::Diagnostics::ToolHelp::*;
use windows_sys::Win32::System::Memory::*;
use windows_sys::Win32::System::Threading::*;

const SALTO: usize = 5;
const VAGA: usize = 192;
const BLOCO: usize = 0x10000;
const DADOS: usize = 0x8000; // código na metade de baixo, ponteiros na de cima
const VAGAS: usize = DADOS / VAGA;

struct Bloco { base: usize, usadas: usize }

pub struct Gancho {
    dono: usize,
    alvo: usize,
    novo: usize,
    ponteiro: usize,
    rele: usize,
    trampolim: usize,
    tamanho: usize,
    mapa: Vec<(usize, usize)>, // onde cada instrução movida foi parar
    aplicado: bool,
}

#[derive(Default)]
pub struct Motor { blocos: Vec<Bloco>, ganchos: Vec<Gancho> }

fn salto_para(de: usize, para: usize) -> [u8; SALTO] {
    let d = (para as i64 - (de as i64 + SALTO as i64)) as i32;
    let b = d.to_le_bytes();
    [0xE9, b[0], b[1], b[2], b[3]]
}

fn perto(a: usize, b: usize) -> bool { (a as i64 - b as i64).unsigned_abs() < 0x7000_0000 }

unsafe fn legivel(alvo: usize) -> Option<usize> {
    let mut m: MEMORY_BASIC_INFORMATION = std::mem::zeroed();
    if VirtualQuery(alvo as _, &mut m, std::mem::size_of_val(&m)) == 0 || m.State != MEM_COMMIT { return None; }
    let exec = PAGE_EXECUTE_READ | PAGE_EXECUTE_READWRITE | PAGE_EXECUTE_WRITECOPY;
    if m.Protect & exec == 0 || m.Protect & PAGE_GUARD != 0 { return None; }
    Some(m.BaseAddress as usize + m.RegionSize - alvo)
}

impl Motor {
    unsafe fn vaga(&mut self, alvo: usize) -> Option<(usize, usize)> {
        let i = match self.blocos.iter().position(|b| b.usadas < VAGAS && perto(b.base, alvo) && perto(b.base + BLOCO, alvo)) {
            Some(i) => i,
            None => {
                let mut achado = 0usize;
                let centro = alvo & !(BLOCO - 1);
                'busca: for passo in 1..0x6000usize {
                    for a in [centro.checked_sub(passo * BLOCO), centro.checked_add(passo * BLOCO)].into_iter().flatten() {
                        if a < BLOCO { continue; }
                        let p = VirtualAlloc(a as _, BLOCO, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE) as usize;
                        if p != 0 { achado = p; break 'busca; }
                    }
                }
                if achado == 0 { return None; }
                let mut velho = 0;
                VirtualProtect(achado as _, DADOS, PAGE_EXECUTE_READ, &mut velho);
                self.blocos.push(Bloco { base: achado, usadas: 0 });
                self.blocos.len() - 1
            }
        };
        let b = &mut self.blocos[i];
        let n = b.usadas;
        b.usadas += 1;
        Some((b.base + n * VAGA, b.base + DADOS + n * 8))
    }

    /// Prepara o desvio; nada muda no alvo até `aplicar`. Devolve o endereço da original.
    pub unsafe fn preparar(&mut self, dono: usize, alvo: usize, novo: usize) -> Result<usize, &'static str> {
        if self.ganchos.iter().any(|g| g.dono == dono && g.alvo == alvo && g.novo == novo && g.ativo()) {
            return Err("alvo repetido");
        }
        let max = legivel(alvo).ok_or("alvo não é código")?;
        let bytes = std::slice::from_raw_parts(alvo as *const u8, max.min(64));
        let mut dec = Decoder::with_ip(64, bytes, alvo as u64, DecoderOptions::NONE);
        let mut movidas: Vec<Instruction> = Vec::new();
        let mut n = 0;
        let mut acabou = false;
        while n < SALTO {
            if acabou {
                // Função menor que o salto: só cabe se o que sobra for enchimento.
                if bytes[n..SALTO].iter().all(|b| matches!(b, 0xCC | 0x90)) { break; }
                return Err("função curta demais");
            }
            let ins = dec.decode();
            if ins.is_invalid() { return Err("instrução desconhecida"); }
            n += ins.len();
            acabou = matches!(ins.flow_control(), FlowControl::Return | FlowControl::UnconditionalBranch | FlowControl::IndirectBranch | FlowControl::Interrupt | FlowControl::Exception);
            movidas.push(ins);
        }
        let n = n.max(SALTO);
        Self::ninguem_salta_para_dentro(alvo, n)?;

        let (codigo, ponteiro) = self.vaga(alvo).ok_or("sem memória perto do alvo")?;
        let rele = codigo;
        let trampolim = codigo + 16;
        let r = BlockEncoder::encode(64, InstructionBlock::new(&movidas, trampolim as u64),
            BlockEncoderOptions::RETURN_NEW_INSTRUCTION_OFFSETS | BlockEncoderOptions::DONT_FIX_BRANCHES)
            .or_else(|_| BlockEncoder::encode(64, InstructionBlock::new(&movidas, trampolim as u64), BlockEncoderOptions::RETURN_NEW_INSTRUCTION_OFFSETS))
            .map_err(|_| "não deu para mover o começo da função")?;
        let mut corpo = r.code_buffer;
        if !acabou {
            corpo.extend_from_slice(&[0xFF, 0x25, 0, 0, 0, 0]);
            corpo.extend_from_slice(&((alvo + n) as u64).to_le_bytes());
        }
        if corpo.len() > VAGA - 16 { return Err("começo de função grande demais"); }
        let mapa = movidas.iter().zip(&r.new_instruction_offsets).filter(|(_, d)| **d != u32::MAX)
            .map(|(i, d)| (i.ip() as usize, trampolim + *d as usize)).collect();

        let mut velho = 0;
        if VirtualProtect(codigo as _, VAGA, PAGE_EXECUTE_READWRITE, &mut velho) == 0 { return Err("sem permissão de escrita"); }
        let d = (ponteiro as i64 - (rele as i64 + 6)) as i32;
        let mut salto = [0xFF, 0x25, 0, 0, 0, 0];
        salto[2..].copy_from_slice(&d.to_le_bytes());
        std::ptr::copy_nonoverlapping(salto.as_ptr(), rele as *mut u8, 6);
        std::ptr::copy_nonoverlapping(corpo.as_ptr(), trampolim as *mut u8, corpo.len());
        VirtualProtect(codigo as _, VAGA, PAGE_EXECUTE_READ, &mut velho);
        FlushInstructionCache(GetCurrentProcess(), codigo as _, VAGA);
        (*(ponteiro as *const AtomicU64)).store(trampolim as u64, Ordering::SeqCst);

        self.ganchos.push(Gancho { dono, alvo, novo, ponteiro, rele, trampolim, tamanho: n, mapa, aplicado: false });
        Ok(trampolim)
    }

    /// Um laço que volta para os bytes trocados cairia no meio do salto.
    unsafe fn ninguem_salta_para_dentro(alvo: usize, n: usize) -> Result<(), &'static str> {
        let mut base = 0usize;
        let f = RtlLookupFunctionEntry(alvo as _, &mut base as *mut usize as _, std::ptr::null_mut());
        let mut fim = alvo + 256;
        if !f.is_null() {
            let f = &*(f as *const [u32; 3]);
            if base + f[0] as usize == alvo { fim = base + f[1] as usize; }
        }
        let tam = (fim - alvo).min(legivel(alvo).unwrap_or(0)).min(0x8000);
        let sem_tabela = f.is_null();
        let bytes = std::slice::from_raw_parts(alvo as *const u8, tam);
        let mut dec = Decoder::with_ip(64, bytes, alvo as u64, DecoderOptions::NONE);
        while dec.can_decode() {
            let i = dec.decode();
            if i.is_invalid() { break; }
            if matches!(i.flow_control(), FlowControl::ConditionalBranch | FlowControl::UnconditionalBranch) {
                let d = i.near_branch_target() as usize;
                if d > alvo && d < alvo + n { return Err("a função salta para o próprio começo"); }
            }
            // Função folha não tem tabela: o fim é o primeiro retorno.
            if sem_tabela && matches!(i.flow_control(), FlowControl::Return | FlowControl::IndirectBranch) { break; }
        }
        Ok(())
    }

    /// Grava os saltos pendentes com as outras threads paradas.
    pub unsafe fn aplicar(&mut self) -> bool {
        // Com as threads paradas nada aqui pode alocar: uma delas pode estar segurando o heap.
        let pend: Vec<usize> = (0..self.ganchos.len()).filter(|&i| !self.ganchos[i].aplicado).collect();
        if pend.is_empty() { return true; }
        let mut velhos = vec![0u32; pend.len()];
        let mut ok = true;
        for (k, &i) in pend.iter().enumerate() {
            let g = &self.ganchos[i];
            if legivel(g.alvo).is_none() || VirtualProtect(g.alvo as _, g.tamanho, PAGE_EXECUTE_READWRITE, &mut velhos[k]) == 0 {
                velhos[k] = 0;
                ok = false;
            }
        }
        let threads = outras_threads();
        let mut paradas = vec![false; threads.len()];
        #[repr(align(16))]
        struct Ctx(CONTEXT);
        let mut ctx: Box<Ctx> = Box::new(std::mem::zeroed());
        for (t, p) in threads.iter().zip(paradas.iter_mut()) { *p = SuspendThread(*t) != u32::MAX; }
        for (t, p) in threads.iter().zip(paradas.iter()) {
            if !*p { continue; }
            ctx.0.ContextFlags = CONTEXT_CONTROL_AMD64;
            if GetThreadContext(*t, &mut ctx.0) == 0 { continue; }
            let rip = ctx.0.Rip as usize;
            for (k, &i) in pend.iter().enumerate() {
                let g = &self.ganchos[i];
                if velhos[k] == 0 || rip <= g.alvo || rip >= g.alvo + g.tamanho { continue; }
                if let Some(m) = g.mapa.iter().find(|m| m.0 == rip) {
                    ctx.0.Rip = m.1 as u64;
                    SetThreadContext(*t, &ctx.0);
                }
            }
        }
        for (k, &i) in pend.iter().enumerate() {
            if velhos[k] == 0 { continue; }
            let g = &mut self.ganchos[i];
            let s = salto_para(g.alvo, g.rele);
            std::ptr::copy_nonoverlapping(s.as_ptr(), g.alvo as *mut u8, SALTO);
            FlushInstructionCache(GetCurrentProcess(), g.alvo as _, g.tamanho);
            (*(g.ponteiro as *const AtomicU64)).store(g.novo as u64, Ordering::SeqCst);
            g.aplicado = true;
        }
        for (t, p) in threads.iter().zip(paradas.iter()) { if *p { ResumeThread(*t); } }
        for t in threads { CloseHandle(t); }
        for (k, &i) in pend.iter().enumerate() {
            let g = &self.ganchos[i];
            let mut lixo = 0;
            if velhos[k] != 0 { VirtualProtect(g.alvo as _, g.tamanho, velhos[k], &mut lixo); }
        }
        self.ganchos.retain(|g| g.aplicado);
        ok
    }

    /// Desliga tudo de um mod. O salto fica, apontando para a original.
    pub unsafe fn soltar(&mut self, dono: usize) {
        for g in self.ganchos.iter().filter(|g| g.dono == dono) {
            (*(g.ponteiro as *const AtomicU64)).store(g.trampolim as u64, Ordering::SeqCst);
        }
        self.ganchos.retain(|g| g.dono != dono);
    }
}

impl Gancho {
    /// O módulo do alvo pode ter saído e outro entrado no mesmo endereço.
    unsafe fn ativo(&self) -> bool {
        !self.aplicado || (legivel(self.alvo).is_some() && *(self.alvo as *const [u8; SALTO]) == salto_para(self.alvo, self.rele))
    }
}

unsafe fn outras_threads() -> Vec<HANDLE> {
    let mut v = Vec::with_capacity(512);
    let s = CreateToolhelp32Snapshot(TH32CS_SNAPTHREAD, 0);
    if s == INVALID_HANDLE_VALUE { return v; }
    let (pid, eu) = (GetCurrentProcessId(), GetCurrentThreadId());
    let mut e: THREADENTRY32 = std::mem::zeroed();
    e.dwSize = std::mem::size_of::<THREADENTRY32>() as u32;
    let mut tem = Thread32First(s, &mut e);
    while tem != 0 {
        if e.th32OwnerProcessID == pid && e.th32ThreadID != eu {
            let t = OpenThread(THREAD_SUSPEND_RESUME | THREAD_GET_CONTEXT | THREAD_SET_CONTEXT, 0, e.th32ThreadID);
            if !t.is_null() { v.push(t); }
        }
        tem = Thread32Next(s, &mut e);
    }
    CloseHandle(s);
    v
}
