# preset.py <pid> <botao, 0 em diante> <ms ate pegar a agulha> [ms arrastando] [altura da regua]   |   preset.py <pid> abrir|fechar  (diz se mexeu)
# Clica numa curva pronta do grafico aberto e, logo depois, arrasta a agulha, tudo por mensagens: o mouse da pessoa nao se mexe.
import ctypes as C, sys, time
from ctypes import wintypes as W
u = C.windll.user32; u.SetProcessDPIAware(); H = W.HWND
u.PostMessageW.argtypes = [H, C.c_uint, C.c_void_p, C.c_void_p]; u.EnumChildWindows.argtypes = [H, C.c_void_p, C.c_void_p]
pid, acao = int(sys.argv[1]), sys.argv[2]; dura = float(sys.argv[4]) if len(sys.argv) > 4 else 500
achou, botao = [], []
F = C.WINFUNCTYPE(W.BOOL, H, W.LPARAM)
def filho(h, _):
    n = C.create_unicode_buffer(64); u.GetClassNameW(h, n, 64)
    if u.IsWindowVisible(h): (achou if n.value.startswith('ThCurvas-') else botao if n.value.startswith('ThCurvasBotao-') else []).append(h)
    return True
def topo(h, _):
    p = W.DWORD(); u.GetWindowThreadProcessId(h, C.byref(p))
    if p.value == pid: u.EnumChildWindows(h, C.cast(cf, C.c_void_p), None)
    return True
cf, ct = F(filho), F(topo); u.EnumWindows(ct, 0)
if acao in ('abrir', 'fechar'):
    if bool(achou) != (acao == 'abrir'):
        if not botao: sys.exit('o botao do grafico nao esta a vista: ponha o Controles de efeitos na frente')
        u.PostMessageW(botao[0], 0x201, 1, (9 << 16) | 11); u.PostMessageW(botao[0], 0x202, 0, (9 << 16) | 11); time.sleep(1.2); print('mexeu')
    sys.exit()
if not achou: sys.exit('o grafico esta fechado')
qual, espera = int(acao), float(sys.argv[3]); regua = int(sys.argv[5]) if len(sys.argv) > 5 else 44
h = achou[0]; r = W.RECT(); u.GetClientRect(h, C.byref(r))
def manda(m, x, y, w=0): u.PostMessageW(h, m, w, (int(y) << 16) | int(x))
# A fila de curvas, como medir() em mod.cpp: cabem de 34 em 34 e dividem a largura. Painel estreito mostra poucas, e a roda traz as outras.
util = r.right - 52; n = max(1, min(10, util // 34)); cada = min((util - 6) // n, 60); rola = max(0, qual - n + 1)
x, y = 24 + cada * (qual - rola + .5), r.bottom - 15
t = W.POINT(int(x), int(y)); u.ClientToScreen(h, C.byref(t)); onde = ((t.y & 0xffff) << 16) | (t.x & 0xffff)
for passos, lado in ((12, 120), (rola, -120)):
    for _ in range(passos): u.PostMessageW(h, 0x20A, (lado & 0xffff) << 16, onde)
time.sleep(.15)
manda(0x200, x, y); manda(0x201, x, y, 1); manda(0x202, x, y)
time.sleep(espera / 1000); fim = time.time() + dura / 1000; i = 0
# O botao de verdade esta solto, e o mod larga a agulha quando percebe: pega de novo, sem parar.
while time.time() < fim:
    i += 1; manda(0x201, 60 + i % 40, regua, 1); manda(0x200, 61 + i % 40, regua, 1); time.sleep(.01)
if dura: manda(0x202, 60, regua)
