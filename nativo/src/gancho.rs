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
use windows_sys::Win32::System::LibraryLoader::*;
use windows_sys::Win32::System::Memory::*;
use windows_sys::Win32::System::Threading::*;

const SALTO: usize = 5;
// O Premiere 2020 ocupa quase todos os 4 GB de baixo, onde ficam as DLLs dele: sobram uns poucos buracos de 64 KB. Por isso o
// bloco é bem aproveitado: 480 ganchos, com os ponteiros na última página.
const VAGA: usize = 128;
const BLOCO: usize = 0x10000;
const DADOS: usize = 0xF000;
const VAGAS: usize = DADOS / VAGA;
const _: () = assert!(DADOS + VAGAS * 8 <= BLOCO);

// vagas: quantas cabem; os ponteiros ficam logo depois de todas elas.
struct Bloco { base: usize, usadas: usize, vagas: usize, dados: usize }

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
pub struct Motor {
    blocos: Vec<Bloco>,
    ganchos: Vec<Gancho>,
    sem_buraco: bool, // só os testes ligam: faz de conta que a memória perto acabou
}

fn salto_para(de: usize, para: usize) -> [u8; SALTO] {
    let d = (para as i64 - (de as i64 + SALTO as i64)) as i32;
    let b = d.to_le_bytes();
    [0xE9, b[0], b[1], b[2], b[3]]
}

/// Troca para onde o salto vai. Na sobra de uma DLL a página é só de execução, e por um instante passa a aceitar escrita.
unsafe fn apontar(ponteiro: usize, para: usize) {
    let mut velho = 0;
    let abriu = VirtualProtect(ponteiro as _, 8, PAGE_EXECUTE_READWRITE, &mut velho) != 0;
    (*(ponteiro as *const AtomicU64)).store(para as u64, Ordering::SeqCst);
    let mut lixo = 0;
    if abriu { VirtualProtect(ponteiro as _, 8, velho, &mut lixo); }
}

/// O fim da área de código de uma DLL: o arquivo termina antes da página, e o que sobra dela é zero e ninguém usa.
unsafe fn sobra(modulo: usize) -> Option<Bloco> {
    let ler = |a: usize| *(a as *const u32);
    let pe = modulo + ler(modulo + 0x3C) as usize;
    if *(modulo as *const u16) != 0x5A4D || ler(pe) != 0x4550 { return None; }
    let n = *((pe + 6) as *const u16) as usize;
    let secoes = pe + 24 + *((pe + 20) as *const u16) as usize;
    for i in 0..n {
        let o = secoes + i * 40;
        let (tam, rva, marcas) = (ler(o + 8) as usize, ler(o + 12) as usize, ler(o + 36));
        // Executável, e que não se escreve: as outras o próprio programa pode estar usando até o fim.
        if marcas & 0x2000_0000 == 0 || marcas & 0x8000_0000 != 0 { continue; }
        let base = (modulo + rva + tam + 15) & !15;
        let fim = (modulo + rva + tam + 0xFFF) & !0xFFF;
        let vagas = fim.saturating_sub(base) / (VAGA + 8);
        if vagas == 0 || legivel(base).is_none_or(|r| r < fim - base) { continue; }
        if std::slice::from_raw_parts(base as *const u8, fim - base).iter().any(|b| *b != 0) { continue; }
        return Some(Bloco { base, usadas: 0, vagas, dados: base + vagas * VAGA });
    }
    None
}

/// As DLLs carregadas: primeiro a do alvo, depois as da pasta do programa. Só essas, porque um plugin pode ser descarregado
/// e levar o gancho de outra junto.
unsafe fn modulos(alvo: usize) -> Vec<usize> {
    let s = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE, GetCurrentProcessId());
    if s == INVALID_HANDLE_VALUE { return Vec::new(); }
    let mut e: MODULEENTRY32W = std::mem::zeroed();
    e.dwSize = std::mem::size_of::<MODULEENTRY32W>() as u32;
    let texto = |t: &[u16]| String::from_utf16_lossy(&t[..t.iter().position(|c| *c == 0).unwrap_or(t.len())]).to_lowercase();
    let (mut dele, mut casa, mut pasta) = (Vec::new(), Vec::new(), None);
    let mut tem = Module32FirstW(s, &mut e);
    while tem != 0 {
        let (base, onde) = (e.modBaseAddr as usize, texto(&e.szExePath));
        let dir = onde.rfind('\\').map(|i| onde[..i].to_string());
        if pasta.is_none() { pasta = dir.clone(); } // o primeiro é o próprio programa
        if (base..base + e.modBaseSize as usize).contains(&alvo) { dele.push(base); } else if dir == pasta { casa.push(base); }
        tem = Module32NextW(s, &mut e);
    }
    CloseHandle(s);
    dele.extend(casa);
    dele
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
        let livre = |b: &Bloco| b.usadas < b.vagas && perto(b.base, alvo) && perto(b.dados + b.vagas * 8, alvo);
        let i = match self.blocos.iter().position(livre) {
            Some(i) => i,
            None => {
                self.blocos.push(self.bloco_novo(alvo).or_else(|| self.bloco_na_sobra(alvo))?);
                self.blocos.len() - 1
            }
        };
        let b = &mut self.blocos[i];
        let n = b.usadas;
        b.usadas += 1;
        Some((b.base + n * VAGA, b.dados + n * 8))
    }

    unsafe fn bloco_novo(&self, alvo: usize) -> Option<Bloco> {
        if self.sem_buraco { return None; }
        let centro = alvo & !(BLOCO - 1);
        for passo in 1..0x7000usize {
            for a in [centro.checked_sub(passo * BLOCO), centro.checked_add(passo * BLOCO)].into_iter().flatten() {
                if a < BLOCO { continue; }
                let p = VirtualAlloc(a as _, BLOCO, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE) as usize;
                if p == 0 { continue; }
                let mut velho = 0;
                VirtualProtect(p as _, DADOS, PAGE_EXECUTE_READ, &mut velho);
                return Some(Bloco { base: p, usadas: 0, vagas: VAGAS, dados: p + DADOS });
            }
        }
        None
    }

    /// Na hora em que os mods entram, o Premiere 2020 às vezes não tem buraco nenhum perto das DLLs dele.
    unsafe fn bloco_na_sobra(&self, alvo: usize) -> Option<Bloco> {
        modulos(alvo).into_iter().filter(|m| perto(*m, alvo)).find_map(|m| {
            let b = sobra(m)?;
            // As que já servem de bloco estão cheias, ou teriam sido escolhidas.
            if self.blocos.iter().any(|x| x.base == b.base) || !perto(b.dados + b.vagas * 8, alvo) { return None; }
            // Presa até o Premiere fechar.
            let mut fica = std::ptr::null_mut();
            (GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, m as _, &mut fica) != 0).then_some(b)
        })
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
        apontar(ponteiro, trampolim);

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
            apontar(g.ponteiro, g.novo);
            g.aplicado = true;
        }
        for (t, p) in threads.iter().zip(paradas.iter()) { if *p { ResumeThread(*t); } }
        for t in threads { CloseHandle(t); }
        // De trás para a frente: duas funções na mesma página, e a primeira guardou a proteção de verdade.
        for (k, &i) in pend.iter().enumerate().rev() {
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
            apontar(g.ponteiro, g.trampolim);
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

#[cfg(test)]
mod testes {
    use super::*;
    // Como no Premiere 2020, onde só há uns poucos buracos perto das DLLs: centenas de ganchos têm de caber num bloco só.
    #[test]
    fn centenas_de_ganchos_num_bloco() {
        unsafe extern "system" fn novo() -> u32 { 7 }
        unsafe {
            // 300 funções de mentira: mov eax, i ; nop×6 ; ret
            let p = VirtualAlloc(std::ptr::null(), 0x4000, MEM_RESERVE | MEM_COMMIT, PAGE_EXECUTE_READWRITE) as usize;
            for i in 0..300u32 { let f = (p + 32 * i as usize) as *mut u8; let mut c = [0x90u8; 32]; c[0] = 0xB8; c[1..5].copy_from_slice(&i.to_le_bytes()); c[11] = 0xC3; std::ptr::copy_nonoverlapping(c.as_ptr(), f, 32); }
            let mut m = Motor::default();
            for i in 0..300u32 {
                let original = m.preparar(1, p + 32 * i as usize, novo as *const () as usize).unwrap();
                let f: extern "system" fn() -> u32 = std::mem::transmute(original);
                assert_eq!(f(), i);
            }
            assert_eq!(m.blocos.len(), 1);
        }
    }
    // Sem buraco nenhum, o gancho mora no fim da área de código das DLLs, e continua ligando e desligando.
    #[test]
    fn sem_memoria_perto_usa_a_sobra_das_dlls() {
        unsafe extern "system" fn nossa() -> u32 { 4242 }
        unsafe {
            let k = LoadLibraryA(c"version.dll".as_ptr() as _) as usize;
            let bs = modulos(k + 0x1000);
            assert_eq!(bs[0], k, "a DLL do alvo vem primeiro");
            let b = sobra(k).expect("version.dll tem sobra");
            assert_eq!((b.dados + b.vagas * 8 - 1) & !0xFFF, b.base & !0xFFF, "não passa da página");
            let alvo = GetProcAddress(k as _, c"GetFileVersionInfoSizeW".as_ptr() as _).unwrap() as usize;
            let f: extern "system" fn(*const u16, *mut u32) -> u32 = std::mem::transmute(alvo);
            let nome: Vec<u16> = "kernel32.dll\0".encode_utf16().collect();
            let antes = f(nome.as_ptr(), std::ptr::null_mut());
            assert!(antes > 0);
            let mut m = Motor { sem_buraco: true, ..Default::default() };
            let original = m.preparar(1, alvo, nossa as *const () as usize).unwrap();
            assert_eq!(m.blocos[0].base, b.base);
            assert!(m.aplicar());
            assert_eq!(f(nome.as_ptr(), std::ptr::null_mut()), 4242);
            let o: extern "system" fn(*const u16, *mut u32) -> u32 = std::mem::transmute(original);
            assert_eq!(o(nome.as_ptr(), std::ptr::null_mut()), antes);
            m.soltar(1);
            assert_eq!(f(nome.as_ptr(), std::ptr::null_mut()), antes);
            // A página volta a ser só de execução.
            let mut i: MEMORY_BASIC_INFORMATION = std::mem::zeroed();
            VirtualQuery(b.base as _, &mut i, std::mem::size_of_val(&i));
            assert_eq!(i.Protect, PAGE_EXECUTE_READ);
            // Cheia, ela não é escolhida de novo.
            m.blocos[0].usadas = m.blocos[0].vagas;
            if let Some(o) = m.bloco_na_sobra(alvo) { assert_ne!(o.base, b.base); }
        }
    }
}
