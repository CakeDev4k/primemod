//! O motor dos mods: entra no Premiere pelo `carregar.exe`, liga os mods que o
//! painel pediu e acompanha as mudanças sem reiniciar nada.
pub mod alcas;
pub mod ficha;
pub mod gancho;
pub mod lacre;
pub mod queda;
pub mod registro;
pub mod sessao;

use gancho::Motor;
use registro::*;
use ficha::Ficha;
use sessao::Sessao;
use std::collections::BTreeMap;
use std::ffi::{c_char, c_void};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;
use windows_sys::Win32::Foundation::*;
use windows_sys::Win32::System::Diagnostics::Debug::RtlCaptureStackBackTrace;
use windows_sys::Win32::System::Diagnostics::ToolHelp::*;
use windows_sys::Win32::System::LibraryLoader::*;
use windows_sys::Win32::System::Registry::*;
use windows_sys::Win32::System::Threading::*;
use windows_sys::Win32::UI::WindowsAndMessaging::*;

static MOTOR: Mutex<Option<Motor>> = Mutex::new(None);
static OPCOES: Mutex<BTreeMap<usize, BTreeMap<String, String>>> = Mutex::new(BTreeMap::new());
static ENTROU: AtomicBool = AtomicBool::new(false);

fn com_motor<R>(f: impl FnOnce(&mut Motor) -> R) -> R {
    let mut g = MOTOR.lock().unwrap_or_else(|e| e.into_inner());
    f(g.get_or_insert_with(Motor::default))
}

fn pasta_dados() -> PathBuf { PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("ThresholdMods") }

pub fn anotar(t: &str) {
    use std::io::Write;
    let f = pasta_dados().join("log.txt");
    // Um log que cresce para sempre é um defeito: recomeça ao passar de 256 KB.
    let novo = std::fs::metadata(&f).map(|m| m.len() > 262_144).unwrap_or(false);
    if let Ok(mut a) = std::fs::OpenOptions::new().create(true).write(true).append(!novo).truncate(novo).open(f) {
        let s = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        let _ = writeln!(a, "{s} {t}");
    }
}

// ---------------------------------------------------------------- o que o mod enxerga

#[repr(C)]
struct Api {
    ganchar: unsafe extern "C" fn(usize, *mut c_void, *mut c_void, *mut *mut c_void) -> i32,
    aplicar: unsafe extern "C" fn(usize) -> i32,
    inteiro: unsafe extern "C" fn(usize, *const u16) -> i32,
    texto: unsafe extern "C" fn(usize, *const u16) -> *mut u16,
    soltar_texto: unsafe extern "C" fn(*mut u16),
    log: unsafe extern "C" fn(usize, *const u16),
}
static API: Api = Api { ganchar, aplicar, inteiro, texto, soltar_texto, log };

unsafe fn de_w(p: *const u16) -> String {
    if p.is_null() { return String::new(); }
    let mut n = 0;
    while *p.add(n) != 0 { n += 1; }
    String::from_utf16_lossy(std::slice::from_raw_parts(p, n))
}

unsafe extern "C" fn ganchar(dono: usize, alvo: *mut c_void, novo: *mut c_void, orig: *mut *mut c_void) -> i32 {
    let r = std::panic::catch_unwind(|| com_motor(|m| m.preparar(dono, alvo as usize, novo as usize)));
    match r {
        Ok(Ok(t)) => { if !orig.is_null() { *orig = t as _; } 1 }
        Ok(Err(e)) => { anotar(&format!("gancho recusado em {alvo:p}: {e}")); 0 }
        Err(_) => 0,
    }
}
unsafe extern "C" fn aplicar(_: usize) -> i32 { std::panic::catch_unwind(|| com_motor(|m| m.aplicar())).unwrap_or(false) as i32 }

fn opcao(dono: usize, nome: &str) -> String {
    OPCOES.lock().unwrap_or_else(|e| e.into_inner()).get(&dono).and_then(|o| o.get(nome)).cloned().unwrap_or_default()
}
unsafe extern "C" fn inteiro(dono: usize, nome: *const u16) -> i32 {
    let v = opcao(dono, &de_w(nome));
    match v.trim() { "true" => 1, "false" | "" => 0, t => t.parse::<f64>().map(|x| x as i32).unwrap_or(0) }
}
unsafe extern "C" fn texto(dono: usize, nome: *const u16) -> *mut u16 { Box::into_raw(w(&opcao(dono, &de_w(nome))).into_boxed_slice()) as *mut u16 }
unsafe extern "C" fn soltar_texto(p: *mut u16) {
    if p.is_null() { return; }
    let mut n = 0;
    while *p.add(n) != 0 { n += 1; }
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(p, n + 1)));
}
unsafe extern "C" fn log(dono: usize, t: *const u16) {
    if ler(&format!("{RAIZ}\\Motor"), "Detalhes").as_deref() == Some("1") { anotar(&format!("[{dono}] {}", de_w(t))); }
}

// ---------------------------------------------------------------- os mods

type Fn0 = unsafe extern "C" fn();
type FnInit = unsafe extern "C" fn() -> i32;

/// O que não muda enquanto este Premiere está aberto.
struct Aqui { versao: [u32; 3], sessao: Sessao }

/// De onde o mod vem. No painel: o que acabou de ser montado aqui, só para quem desenvolve. Instalado: com assinatura.
enum Onde { Painel(PathBuf), Instalado(PathBuf) }

impl Onde {
    fn ficha(&self, id: &str) -> Option<Ficha> { match self { Onde::Painel(p) => Ficha::ler(p, id), Onde::Instalado(p) => lacre::ler(p, id) } }
    fn dll(&self, id: &str) -> Option<Vec<u8>> { std::fs::read(match self { Onde::Painel(p) => p.join(format!("{id}.dll")), Onde::Instalado(p) => p.join("mod.dll") }).ok() }
    fn padroes(&self, id: &str, f: &Ficha) -> Option<String> {
        match self {
            Onde::Painel(p) => Some(std::fs::read_to_string(p.join(format!("{id}.padroes"))).unwrap_or_default()),
            Onde::Instalado(p) => String::from_utf8(lacre::arquivo(p, f, "padroes")?).ok(),
        }
    }
}

struct Mod { id: String, versao: String, onde: Onde, padroes: String, dono: usize, base: isize, desistiu: bool, queria: bool, motivo: &'static str, prova: Option<std::time::Instant> }

unsafe fn funcao(base: isize, nome: &str) -> Option<unsafe extern "system" fn() -> isize> {
    let n = format!("{nome}\0");
    GetProcAddress(base as _, n.as_ptr() as *const c_char as *const u8)
}

/// O mesmo mod pelo Windhawk ao mesmo tempo interceptaria tudo duas vezes.
unsafe fn pelo_windhawk(id: &str) -> bool {
    let s = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE, GetCurrentProcessId());
    if s == INVALID_HANDLE_VALUE { return false; }
    let mut e: MODULEENTRY32W = std::mem::zeroed();
    e.dwSize = std::mem::size_of::<MODULEENTRY32W>() as u32;
    let (a, b) = (format!("local@{id}_"), format!("{id}_"));
    let mut tem = Module32FirstW(s, &mut e);
    let mut achou = false;
    while tem != 0 && !achou {
        let n = de_w(e.szModule.as_ptr()).to_lowercase();
        achou = n.starts_with(&a) || n.starts_with(&b);
        tem = Module32NextW(s, &mut e);
    }
    CloseHandle(s);
    achou
}

fn ler_opcoes(padroes: &str, id: &str) -> BTreeMap<String, String> {
    let chave = format!("{RAIZ}\\Config\\{id}\\Opcoes");
    padroes.lines().filter_map(|l| l.split_once('='))
        .map(|(n, v)| (n.to_string(), ler(&chave, n).unwrap_or_else(|| v.to_string()))).collect()
}

impl Mod {
    /// Esta versão dele foi desligada à distância, e a pessoa não insistiu nela. Com a versão consertada, a insistência não vale mais.
    fn barrado(&self, versao: &str, aqui: &Aqui) -> bool {
        ler(&format!("{RAIZ}\\{}", self.id), "Barrado").is_some_and(|r| ficha::barrada(&r, versao, aqui.versao)) && ler(&format!("{RAIZ}\\Config\\{}", self.id), "MesmoBarrado").as_deref() != Some(versao)
    }
    unsafe fn ligar(&mut self, aqui: &Aqui) -> &'static str {
        if SAINDO.load(Ordering::SeqCst) { return "desligado"; } // o Premiere está fechando
        if pelo_windhawk(&self.id) { return "windhawk"; }
        let Some(ficha) = self.onde.ficha(&self.id) else { return "arquivo" };
        let (aceita, daqui) = (ficha.aceita(aqui.versao), ficha::escrita(aqui.versao));
        if !aceita && ficha.firme { return "versao"; }
        if self.barrado(&ficha.versao, aqui) { return "barrado"; }
        // As versões em que o painel conferiu e não achou uma parte de que o mod precisa (js/conferencia.js).
        let falta = ler(&format!("{RAIZ}\\{}", self.id), "Falta").is_some_and(|f| f.split(';').any(|v| v == daqui));
        // A pessoa pode insistir, e vale só para esta versão do Premiere.
        if (falta || !aceita) && ler(&format!("{RAIZ}\\Config\\{}", self.id), "Mesmo") != Some(daqui) { return if falta { "falta" } else { "testar" }; }
        // Conferido na memória e gravado dela: o que entra é exatamente o que foi conferido.
        let Some(dll) = self.onde.dll(&self.id) else { return "arquivo" };
        if ficha::sha256(&dll).as_deref() != Some(&ficha.sha256) { return "arquivo"; }
        let Some(padroes) = self.onde.padroes(&self.id, &ficha) else { return "arquivo" };
        self.padroes = padroes;
        self.versao = ficha.versao.clone();
        self.desistiu = true;
        // Uma cópia nova a cada vez: o mod espera a memória dele zerada, e o
        // arquivo de origem fica livre para ser atualizado.
        let exec = pasta_dados().join("exec");
        let _ = std::fs::create_dir_all(&exec);
        static N: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(1);
        self.dono = N.fetch_add(1, Ordering::SeqCst);
        let copia = exec.join(format!("{}-{}-{}.dll", self.id, GetCurrentProcessId(), self.dono));
        if let Err(e) = std::fs::write(&copia, &dll) { anotar(&format!("{}: {e}", self.id)); return "erro"; }
        let base = LoadLibraryW(w(&copia.to_string_lossy()).as_ptr()) as isize;
        if base == 0 { anotar(&format!("{}: LoadLibrary {}", self.id, GetLastError())); return "erro"; }
        let (Some(con), Some(init)) = (funcao(base, "Th_Conectar"), funcao(base, "Wh_ModInit")) else { return "erro" };
        OPCOES.lock().unwrap_or_else(|e| e.into_inner()).insert(self.dono, ler_opcoes(&self.padroes, &self.id));
        aqui.sessao.entrou(&self.id, &ficha.versao); // antes de ele rodar: a queda pode ser já aqui
        let con: unsafe extern "C" fn(*const Api, usize) = std::mem::transmute(con);
        con(&API, self.dono);
        let init: FnInit = std::mem::transmute(init);
        // Mod sem trava própria: a queda logo depois de ele entrar é anotada aqui.
        let sem_trava = funcao(base, "Th_SemTrava").is_some();
        let chave = format!("{RAIZ}\\{}", self.id);
        // Na lista da saída antes do "carregando": procurar as funções do Premiere leva até meio segundo, e fechar nesse meio não é queda.
        let na_saida: &'static [u16] = Box::leak(w(&chave).into_boxed_slice());
        NO_AR.lock().unwrap_or_else(|e| e.into_inner()).push(na_saida);
        if sem_trava && !SAINDO.load(Ordering::SeqCst) { gravar(&chave, "Estado", "carregando"); }
        if init() == 0 {
            NO_AR.lock().unwrap_or_else(|e| e.into_inner()).retain(|c| *c != na_saida);
            if sem_trava { gravar(&chave, "Estado", "recusado"); }
            com_motor(|m| m.soltar(self.dono));
            aqui.sessao.saiu(&self.id);
            anotar(&format!("{}: o mod recusou carregar", self.id));
            return "recusado";
        }
        com_motor(|m| m.aplicar());
        self.base = base;
        if sem_trava { self.prova = Some(std::time::Instant::now()); }
        if let Some(f) = funcao(base, "Wh_ModAfterInit") { std::mem::transmute::<_, Fn0>(f)(); }
        anotar(&format!("{}: ligado", self.id));
        "ligado"
    }

    unsafe fn desligar(&mut self, aqui: &Aqui) {
        if let Some(f) = funcao(self.base, "Wh_ModBeforeUninit") { std::mem::transmute::<_, Fn0>(f)(); }
        com_motor(|m| m.soltar(self.dono));
        if let Some(f) = funcao(self.base, "Wh_ModUninit") { std::mem::transmute::<_, Fn0>(f)(); }
        // A DLL fica na memória de propósito: uma thread pode estar no meio de
        // uma função dela, e tirá-la derrubaria o Premiere.
        self.base = 0;
        let chave = w(&format!("{RAIZ}\\{}", self.id));
        NO_AR.lock().unwrap_or_else(|e| e.into_inner()).retain(|c| **c != chave[..]);
        aqui.sessao.saiu(&self.id);
        if self.prova.take().is_some() { gravar(&format!("{RAIZ}\\{}", self.id), "Estado", "desligado"); }
        anotar(&format!("{}: desligado", self.id));
    }
}

/// Os mods que estão no Premiere, pela chave de cada um no registro: o que a saída precisa, já pronto.
/// O texto de cada uma fica na memória para sempre (uns 80 bytes por mod ligado): quem está saindo o lê sem segurar a trava.
static NO_AR: Mutex<Vec<&'static [u16]>> = Mutex::new(Vec::new());
/// O Premiere está se encerrando: nenhum mod começa mais.
static SAINDO: AtomicBool = AtomicBool::new(false);

/// Fechar o Premiere logo depois de abrir não é queda: sem isto, quem o abrisse e fechasse em menos de 20 s acharia todos os mods no modo
/// seguro. Numa queda, ou encerrado à força, o Windows não passa por aqui, e o "carregando" fica para a próxima abertura.
/// As outras threads já podem ter morrido: nada de esperar uma trava para sempre, nem de pedir memória.
/// Ou o contrário: duas pedem para encerrar juntas, e a que chega ao fim primeiro mata a outra. Por isso a trava só cobre a cópia da lista, e
/// cada uma marca todos os mods. Com a trava segura até o fim, a segunda desistia e matava o programa com a lista pela metade: em 31/12/2026
/// doze mods voltaram no modo seguro sem queda nenhuma.
unsafe fn saida_normal() {
    SAINDO.store(true, Ordering::SeqCst);
    let (mut l, mut n) = ([&[] as &[u16]; 64], 0);
    for _ in 0..50 {
        if let Ok(v) = NO_AR.try_lock() { n = v.len().min(l.len()); l[..n].copy_from_slice(&v[..n]); break; }
        Sleep(1);
    }
    const NOME: [u16; 7] = [b'E' as u16, b's' as u16, b't' as u16, b'a' as u16, b'd' as u16, b'o' as u16, 0];
    const CARREGANDO: [u16; 10] = [b'c' as u16, b'a' as u16, b'r' as u16, b'r' as u16, b'e' as u16, b'g' as u16, b'a' as u16, b'n' as u16, b'd' as u16, b'o' as u16];
    const LIGADO: [u16; 7] = [b'l' as u16, b'i' as u16, b'g' as u16, b'a' as u16, b'd' as u16, b'o' as u16, 0];
    for chave in &l[..n] {
        let mut b = [0u16; 16];
        let mut t = 32u32;
        if RegGetValueW(HKEY_CURRENT_USER, chave.as_ptr(), NOME.as_ptr(), RRF_RT_REG_SZ, std::ptr::null_mut(), b.as_mut_ptr() as _, &mut t) == 0 && b.starts_with(&CARREGANDO) {
            RegSetKeyValueW(HKEY_CURRENT_USER, chave.as_ptr(), NOME.as_ptr(), REG_SZ, LIGADO.as_ptr() as _, 14);
        }
    }
}
/// O Premiere, ao fechar, se encerra com TerminateProcess e código 0, com a janela ainda na tela, e o Windows não avisa as DLLs. Quem cai
/// também pode terminar assim, mas de dentro do tratamento do erro: aí o "carregando" fica.
static ENCERRAR: AtomicUsize = AtomicUsize::new(0);
unsafe fn num_erro() -> bool {
    let Some(f) = GetProcAddress(GetModuleHandleW(w("ntdll.dll").as_ptr()), c"KiUserExceptionDispatcher".as_ptr() as _) else { return true };
    let mut q = [std::ptr::null_mut::<c_void>(); 62];
    let n = RtlCaptureStackBackTrace(0, 62, q.as_mut_ptr(), std::ptr::null_mut()) as usize;
    q[..n].iter().any(|a| (*a as usize).wrapping_sub(f as usize) < 0x200)
}
unsafe extern "system" fn encerrar(p: HANDLE, codigo: u32) -> i32 {
    if codigo == 0 && GetProcessId(p) == GetCurrentProcessId() { let _ = std::panic::catch_unwind(|| if !num_erro() { saida_normal(); }); }
    std::mem::transmute::<usize, unsafe extern "system" fn(HANDLE, u32) -> i32>(ENCERRAR.load(Ordering::SeqCst))(p, codigo)
}
unsafe fn vigiar_saida() {
    let k = GetModuleHandleW(w("kernelbase.dll").as_ptr());
    let Some(alvo) = GetProcAddress(k, c"TerminateProcess".as_ptr() as _) else { return };
    com_motor(|m| if let Ok(o) = m.preparar(0, alvo as usize, encerrar as *const () as usize) { ENCERRAR.store(o, Ordering::SeqCst); m.aplicar(); });
}
#[cfg(not(test))]
#[no_mangle]
unsafe extern "system" fn DllMain(_: HMODULE, motivo: u32, fim: *mut c_void) -> i32 {
    // 0 com "fim": o processo está saindo por conta própria.
    if motivo == 0 && !fim.is_null() { saida_normal(); }
    1
}

fn estado(id: &str) -> String { ler(&format!("{RAIZ}\\{id}"), "Estado").unwrap_or_default() }

/// Devolve se algum mod entrou ou saiu.
unsafe fn sincronizar(lista: &mut [Mod], aqui: &Aqui) -> bool {
    let mut mudou = false;
    for m in lista.iter_mut() {
        let antes = m.base != 0;
        let quer = ler(&format!("{RAIZ}\\Config\\{}", m.id), "Ligado").as_deref() == Some("1");
        let chave = format!("{RAIZ}\\{}", m.id);
        if quer && !m.queria {
            // Ligado agora, por alguém: sai do modo seguro.
            gravar(&chave, "Estado", "desligado");
            m.desistiu = false;
        }
        m.queria = quer;
        if m.base != 0 && !quer { m.desligar(aqui); m.motivo = "desligado"; }
        else if m.base == 0 && !quer { m.motivo = "desligado"; }
        else if m.base == 0 {
            let e = estado(&m.id);
            if e == "desligado" { m.desistiu = m.desistiu && m.motivo != "seguro"; }
            if e == "seguro" { m.motivo = "seguro"; }
            else if !m.desistiu {
                let r = m.ligar(aqui);
                if r != m.motivo && matches!(r, "testar" | "falta" | "versao" | "arquivo" | "barrado") { anotar(&format!("{}: não entrou ({r})", m.id)); }
                m.motivo = r;
                if m.motivo == "recusado" && estado(&m.id) == "versao" { m.motivo = "versao"; }
            }
        } else if m.barrado(&m.versao, aqui) {
            // O aviso chegou com ele no ar. Sai como se a pessoa o desligasse, e volta sozinho quando o aviso cair.
            m.desligar(aqui);
            (m.motivo, m.desistiu) = ("barrado", false);
        } else {
            let novas = ler_opcoes(&m.padroes, &m.id);
            let mudou = { let mut o = OPCOES.lock().unwrap_or_else(|e| e.into_inner()); o.insert(m.dono, novas.clone()).as_ref() != Some(&novas) };
            if mudou { if let Some(f) = funcao(m.base, "Wh_ModSettingsChanged") { std::mem::transmute::<_, Fn0>(f)(); } }
        }
        gravar(&chave, "Motor", m.motivo);
        gravar(&chave, "Pid", &GetCurrentProcessId().to_string());
        mudou |= antes != (m.base != 0);
    }
    mudou
}

/// Os da pasta do painel vêm primeiro: quem desenvolve vê o que montou, e não o instalado.
fn achar(painel: &std::path::Path, instalados: &std::path::Path) -> Vec<Mod> {
    let mut lista: Vec<Mod> = vec![];
    let mut por = |id: String, onde: Onde| {
        let certo = id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
        if certo && !lista.iter().any(|m| m.id == id) { lista.push(Mod { id, versao: String::new(), onde, padroes: String::new(), dono: 0, base: 0, desistiu: false, queria: true, motivo: "", prova: None }); }
    };
    let nomes = |p: &std::path::Path| std::fs::read_dir(p).map(|d| d.flatten().map(|f| f.file_name().to_string_lossy().into_owned()).collect::<Vec<_>>()).unwrap_or_default();
    for n in nomes(painel) { if let Some(id) = n.strip_suffix(".dll") { por(id.into(), Onde::Painel(painel.into())); } }
    for n in nomes(instalados) { let p = instalados.join(&n); if p.join("lacre.txt").is_file() { por(n, Onde::Instalado(p)); } }
    lista
}

unsafe extern "system" fn principal(_: *mut c_void) -> u32 {
    let _ = std::panic::catch_unwind(|| {
        let mods = PathBuf::from(ler(&format!("{RAIZ}\\Motor"), "Pasta").unwrap_or_default()).join("mods");
        // Sobras de outras vezes; as que ainda estão em uso o Windows não deixa apagar.
        if let Ok(d) = std::fs::read_dir(pasta_dados().join("exec")) { for f in d.flatten() { let _ = std::fs::remove_file(f.path()); } }
        let mut lista = achar(&mods, &pasta_dados().join("instalados"));
        // Curvas e Aninhar seguem as cores do Tema, que pode estar num lugar ou no outro.
        let cores = std::iter::once(mods.join("paletas.js")).chain(lista.iter().filter_map(|m| match &m.onde { Onde::Instalado(p) => Some(p.join("paletas.js")), _ => None })).find(|f| f.is_file());
        gravar(&format!("{RAIZ}\\Motor"), "Paletas", &cores.unwrap_or_default().to_string_lossy());
        let (outro, caiu) = (outro_abrindo(), ultimo_caiu());
        for m in &lista {
            // O Premiere fechou logo depois de um mod entrar, da outra vez.
            let (e, chave) = (estado(&m.id), format!("{RAIZ}\\{}", m.id));
            let duvida = ler(&chave, "Duvida").as_deref() == Some("1");
            // O Windhawk põe os dele mais cedo, e "carregando" então é desta abertura, não uma queda.
            // E, com outro Premiere aberto agora há pouco, é dele.
            if e == "carregando" && !outro && !pelo_windhawk(&m.id) {
                // Com queda anotada, por nós ou pelo Windows (js/quedas.js põe a dúvida), o mod espera alguém religar. Sem nenhuma, o mais comum é
                // a pessoa ter fechado: ele volta, e só na segunda vez seguida fica de fora. Uma vez só bastava, e em 31/12/2026 seis mods
                // sumiram de um 2024 que só foi fechado e aberto de novo.
                let fora = duvida || caiu;
                gravar(&chave, "Estado", if fora { "seguro" } else { "desligado" });
                gravar(&chave, "Duvida", if fora { "0" } else { "1" });
            } else if duvida && e != "carregando" { gravar(&chave, "Duvida", "0"); }
            // Sem isto, o aviso falaria de uma queda antiga.
            if e == "carregando" { gravar(&chave, "Motivo", ""); }
        }
        let versao = ficha::versao_daqui();
        gravar(&format!("{RAIZ}\\Motor"), "Premiere", &ficha::escrita(versao));
        let aqui = Aqui { versao, sessao: Sessao::abrir(&pasta_dados(), &ficha::escrita(versao)) };
        let mut chave: HKEY = std::ptr::null_mut();
        if RegCreateKeyExW(HKEY_CURRENT_USER, w(&format!("{RAIZ}\\Config")).as_ptr(), 0, std::ptr::null(), 0, KEY_NOTIFY | KEY_READ, std::ptr::null(), &mut chave, std::ptr::null_mut()) != 0 { return; }
        let ev = CreateEventW(std::ptr::null(), 0, 0, std::ptr::null());
        gravar(&format!("{RAIZ}\\Motor"), "Pid", &GetCurrentProcessId().to_string());
        gravar(&format!("{RAIZ}\\Motor"), "Versao", env!("CARGO_PKG_VERSION"));
        vigiar_saida();
        if let Some(f) = aqui.sessao.arquivo() { queda::vigiar(f); }
        let mut primeira = true;
        loop {
            // O aviso é pedido antes de ler: mudança no meio do caminho não se perde.
            if RegNotifyChangeKeyValue(chave, 1, REG_NOTIFY_CHANGE_NAME | REG_NOTIFY_CHANGE_LAST_SET, ev, 1) != 0 { return; }
            // O agente para os relógios de quem saiu e começa os de quem entrou. Na abertura ele já leu o registro.
            if sincronizar(&mut lista, &aqui) && !primeira { let _ = std::fs::write(pasta_dados().join("pedidos").join(format!("mudou-{}-0", GetCurrentProcessId())), ""); }
            primeira = false;
            while lista.iter().any(|m| m.prova.is_some()) {
                if WaitForSingleObject(ev, 1000) == WAIT_OBJECT_0 { SetEvent(ev); break; }
                for m in lista.iter_mut() {
                    if m.prova.is_some_and(|t| t.elapsed().as_secs() >= 20) { m.prova = None; gravar(&format!("{RAIZ}\\{}", m.id), "Estado", "ligado"); }
                }
            }
            WaitForSingleObject(ev, INFINITE);
            Sleep(40); // arrastar um controle grava várias vezes seguidas
        }
    });
    0
}

/// O último Premiere em que o motor entrou continua aberto, e sem ter caído: o "carregando" que está no registro é dele, e não de uma queda.
/// Um que caiu pode seguir aberto atrás do aviso do Windows; esse já tem a queda escrita no diário da sessão.
unsafe fn outro_abrindo() -> bool {
    let Some(pid) = ultimo_pid() else { return false };
    let ev = OpenEventW(SYNCHRONIZATION_SYNCHRONIZE, 0, w(&nome_evento(pid)).as_ptr());
    if ev.is_null() { return false; }
    CloseHandle(ev);
    let d = diarios(pid);
    !d.is_empty() && d.iter().all(|t| t.as_ref().is_some_and(|t| !diz_queda(t)))
}
/// O último Premiere em que o motor entrou deixou a queda anotada. O agente costuma ler e apagar o diário antes; isto é para quando o motor
/// entra primeiro (carregar.exe).
fn ultimo_caiu() -> bool { ultimo_pid().is_some_and(|p| diarios(p).iter().flatten().any(|t| diz_queda(t))) }
fn ultimo_pid() -> Option<u32> { ler(&format!("{RAIZ}\\Motor"), "Pid")?.parse().ok() }
fn diz_queda(t: &str) -> bool { t.lines().any(|l| l.starts_with("caiu\t")) }
/// None: o diário existe, mas não deu para ler.
fn diarios(pid: u32) -> Vec<Option<String>> {
    let (comeco, d) = (format!("{pid}-"), std::fs::read_dir(pasta_dados().join("sessoes")));
    d.into_iter().flatten().flatten().filter(|f| f.file_name().to_string_lossy().starts_with(&comeco))
        .map(|f| std::fs::read(f.path()).ok().map(|b| String::from_utf8_lossy(&b).into_owned())).collect()
}
fn nome_evento(pid: u32) -> String { format!("Local\\ThresholdMods-motor-{pid}") }

/// Começa uma vez só, venha do script do Premiere (alcas.rs, "entrar") ou do gancho do Windows.
pub(crate) unsafe fn comecar() {
    if !ENTROU.swap(true, Ordering::SeqCst) {
        let mut eu: HMODULE = std::ptr::null_mut();
        // Presa: quem a pôs aqui sai logo, e a DLL não pode sair junto.
        GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN, th_entrada as *const () as _, &mut eu);
        CreateEventW(std::ptr::null(), 1, 1, w(&nome_evento(GetCurrentProcessId())).as_ptr());
        let t = CreateThread(std::ptr::null(), 0, Some(principal), std::ptr::null(), 0, std::ptr::null_mut());
        if !t.is_null() { CloseHandle(t); }
    }
}

/// A reserva: chamado pelo Windows dentro do Premiere, na primeira mensagem depois do `carregar.exe`.
#[no_mangle]
pub unsafe extern "system" fn th_entrada(codigo: i32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    comecar();
    CallNextHookEx(std::ptr::null_mut(), codigo, wp, lp)
}
