# Conta quantas vezes a tela do Premiere aparece por cima do gráfico das curvas: python piscar.py <pid> [segundos]
# Só olha: lê os pixels que a janela do painel tem na tela, umas mil vezes por segundo, e diz em quantas o gráfico não era
# o dele. Rode enquanto outra coisa muda os keyframes (arrastar uma alça, ou a prova passar.mjs).
import ctypes as C, sys, time, hashlib
from ctypes import wintypes as W
u, g = C.windll.user32, C.windll.gdi32
u.SetProcessDPIAware(); u.GetDC.restype = g.CreateCompatibleDC.restype = g.CreateDIBSection.restype = g.SelectObject.restype = C.c_void_p
u.GetDC.argtypes = [W.HWND]; g.CreateCompatibleDC.argtypes = [C.c_void_p]; g.SelectObject.argtypes = [C.c_void_p] * 2
g.BitBlt.argtypes = [C.c_void_p, C.c_int, C.c_int, C.c_int, C.c_int, C.c_void_p, C.c_int, C.c_int, W.DWORD]
u.GetParent.restype = W.HWND; u.MapWindowPoints.argtypes = [W.HWND, W.HWND, C.c_void_p, C.c_uint]
pid, tempo = int(sys.argv[1]), float(sys.argv[2]) if len(sys.argv) > 2 else 10
achadas = []
@C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
def ver(h, _):
    n = C.create_unicode_buffer(128); u.GetClassNameW(h, n, 128)
    if n.value.startswith(sys.argv[3] if len(sys.argv) > 3 else 'ThCurvas') and u.IsWindowVisible(h):
        r = W.RECT(); u.GetWindowRect(h, C.byref(r)); achadas.append(((r.right - r.left) * (r.bottom - r.top), h, n.value, r))
    return True
@C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
def topo(h, _):
    p = W.DWORD(); u.GetWindowThreadProcessId(h, C.byref(p))
    if p.value == pid: u.EnumChildWindows(h, ver, 0)
    return True
u.EnumWindows(topo, 0)
if not achadas: sys.exit('o gráfico não está aberto')
achadas.sort(key=lambda x: -x[0]); _, h, nome, r = achadas[0]
pai = u.GetParent(h); u.MapWindowPoints(None, pai, C.byref(r), 2)
LARG, ALT = r.right - r.left, r.bottom - r.top
class B(C.Structure): _fields_ = [('a', W.DWORD), ('w', C.c_long), ('h', C.c_long), ('p', W.WORD), ('b', W.WORD), ('c', W.DWORD), ('s', W.DWORD), ('x', C.c_long), ('y', C.c_long), ('u', W.DWORD), ('i', W.DWORD)]
bi = B(40, LARG, -ALT, 1, 32, 0, 0, 0, 0, 0, 0); pts = C.c_void_p()
o = u.GetDC(pai); d = g.CreateCompatibleDC(o); g.CreateDIBSection.argtypes = [C.c_void_p, C.c_void_p, C.c_uint, C.c_void_p, C.c_void_p, W.DWORD]
g.SelectObject(d, g.CreateDIBSection(d, C.byref(bi), 0, C.byref(pts), None, 0))
fotos, vistos, n, trocas, antes, fim = [], {}, 0, 0, None, time.perf_counter() + tempo
while time.perf_counter() < fim:
    g.BitBlt(d, 0, 0, LARG, ALT, o, r.left, r.top, 0x00CC0020)
    b = C.string_at(pts, LARG * ALT * 4); k = hashlib.md5(b).digest(); n += 1
    if k not in vistos and len(fotos) < 40: fotos.append((time.perf_counter() - fim + tempo, b))
    vistos[k] = vistos.get(k, 0) + 1; trocas += k != antes; antes = k
    time.sleep(.0005)
c = sorted(vistos.values(), reverse=True)
print(f'{nome} {r.right - r.left}x{r.bottom - r.top}: {n} leituras, {len(c)} imagens diferentes do grafico, {trocas - 1} trocas; a mais comum em {100 * c[0] / n:.2f}%')
if len(sys.argv) > 4:  # pasta para as imagens, em BMP
    import struct
    for q, (s, b) in enumerate(fotos):
        open(f'{sys.argv[4]}/piscar-{q:02d}-{s * 1000:.0f}ms.bmp', 'wb').write(b'BM' + struct.pack('<IHHI', 54 + len(b), 0, 0, 54) + struct.pack('<IiiHHIIiiII', 40, LARG, -ALT, 1, 32, 0, len(b), 0, 0, 0, 0) + b)
