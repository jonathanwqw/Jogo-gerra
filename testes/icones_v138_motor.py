# Aldeia CC — V138: motor de pixel art para os ícones (64x64, "hi-bit", paleta escura).
# Cada ícone é uma pilha de formas; cada forma tem um material (rampa de 5 tons, escuro -> claro).
# O motor faz o sombreamento (luz do alto à esquerda), o brilho de borda do lado da luz, a sombra
# do lado oposto, o contorno escuro por fora e a linha escura onde uma peça passa na frente da outra.
import math
import numpy as np
from PIL import Image

N = 64
LUZ = np.array([-0.62, -0.78])  # de onde vem a luz (alto, esquerda)


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


M = {  # materiais: 5 tons do mais escuro ao mais claro
    'ferro':   ['#15181e', '#2c323c', '#4c5462', '#7a8494', '#b4bcc8'],
    'aco':     ['#1a1e26', '#3a4250', '#66707f', '#9ea8b6', '#dde3ea'],
    'ouro':    ['#2e1c06', '#5e3f0f', '#97681c', '#c99a35', '#efd27a'],
    'bronze':  ['#2a1408', '#55301a', '#86512a', '#b07a40', '#d8a865'],
    'madeira': ['#1e110a', '#3a2214', '#5c3820', '#80532f', '#a8784a'],
    'madeira_clara': ['#2c1a0e', '#523319', '#7a5127', '#a3733a', '#c99c5c'],
    'couro':   ['#22120c', '#3f2416', '#603922', '#845232', '#a8714a'],
    'sangue':  ['#1f0709', '#410f13', '#6b1a1d', '#952a28', '#bf4a3c'],
    'real':    ['#0b0f20', '#18203f', '#283666', '#3f5490', '#6f84b8'],
    'pedra':   ['#19181a', '#333234', '#535150', '#7a7671', '#a39e95'],
    'pedra_q': ['#1d1a17', '#3a342d', '#5d554a', '#857b6c', '#ada392'],
    'palha':   ['#2f210c', '#5a421a', '#87662a', '#b38e40', '#d8b765'],
    'telha':   ['#220e0c', '#43191a', '#682822', '#8c3b2e', '#ad5640'],
    'verde':   ['#0c170e', '#18301b', '#264a28', '#3b6a37', '#5e8f4c'],
    'arcano':  ['#130a1c', '#2a1440', '#45216a', '#6a3796', '#9b6cc4'],
    'pele':    ['#2e1a10', '#5a3826', '#8a5d42', '#b5835f', '#d8a982'],
    'la':      ['#2c2925', '#57524a', '#89837a', '#bab4a7', '#e3dfd3'],
    'agua':    ['#071119', '#10293a', '#1b4458', '#2a6a7c', '#5296a3'],
    'fogo':    ['#3a0d04', '#7d2407', '#c4500e', '#ee8a22', '#ffd864'],
    'pao':     ['#2e1608', '#5a2e10', '#8c4e1c', '#b8772f', '#dda55c'],
    'vidro':   ['#10141a', '#222a33', '#3b4652', '#66737f', '#a9b6c0'],
    'osso':    ['#2c2820', '#575040', '#857b63', '#b3a88b', '#ddd3b6'],
    'tecido':  ['#1a1612', '#332b23', '#524537', '#76644f', '#9c876b'],
}
CONTORNO = (11, 9, 10)


class Icone:
    def __init__(self):
        self.ids = np.zeros((N, N), np.int32)          # dono de cada pixel (0 = vazio)
        self.cor = np.zeros((N, N, 4), np.float64)       # RGBA final
        self.formas = [None]
        self.decal = []                                  # traços por cima (sem contorno)
        self.brilhos = []                                # luz (soma), depois de tudo

    # ---------- máscaras ----------
    @staticmethod
    def _amostras():
        o = (np.arange(3) + .5) / 3
        return o

    def _mascara(self, dentro):
        # cobertura por 3x3 amostras; o pixel entra com >= 5/9 (bordas limpas, sem serrilhado sujo)
        ys, xs = np.mgrid[0:N, 0:N]
        cont = np.zeros((N, N))
        for oy in self._amostras():
            for ox in self._amostras():
                cont += dentro(xs + ox, ys + oy)
        return cont >= 5

    def poly(self, pts, mat, **kw):
        pts = np.array(pts, float)

        def dentro(x, y):
            res = np.zeros(x.shape, bool)
            j = len(pts) - 1
            for i in range(len(pts)):
                xi, yi = pts[i]
                xj, yj = pts[j]
                cond = ((yi > y) != (yj > y)) & (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi)
                res ^= cond
                j = i
            return res
        return self._forma(self._mascara(dentro), mat, pts.mean(0), **kw)

    def elipse(self, cx, cy, rx, ry, mat, ang=0, **kw):
        c, s = math.cos(ang), math.sin(ang)

        def dentro(x, y):
            dx, dy = x - cx, y - cy
            u, v = dx * c + dy * s, -dx * s + dy * c
            return (u / rx) ** 2 + (v / ry) ** 2 <= 1
        kw.setdefault('modo', 'esfera')
        return self._forma(self._mascara(dentro), mat, (cx, cy), raio=(rx, ry), **kw)

    def ret(self, x0, y0, x1, y1, mat, **kw):
        return self.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], mat, **kw)

    def barra(self, p0, p1, larg, mat, **kw):
        (x0, y0), (x1, y1) = p0, p1
        dx, dy = x1 - x0, y1 - y0
        l = math.hypot(dx, dy) or 1
        nx, ny = -dy / l * larg / 2, dx / l * larg / 2
        kw.setdefault('modo', 'cilindro')
        kw.setdefault('eixo', (dx / l, dy / l))
        return self.poly([(x0 + nx, y0 + ny), (x1 + nx, y1 + ny), (x1 - nx, y1 - ny), (x0 - nx, y0 - ny)], mat, **kw)

    def anel(self, cx, cy, r0, r1, mat, a0=0, a1=2 * math.pi, **kw):
        def dentro(x, y):
            d = np.hypot(x - cx, y - cy)
            a = np.mod(np.arctan2(y - cy, x - cx) - a0, 2 * math.pi)
            return (d >= r0) & (d <= r1) & (a <= np.mod(a1 - a0, 2 * math.pi) + (1e-9 if a1 - a0 < 2 * math.pi else 7))
        kw.setdefault('modo', 'cilindro_r')
        return self._forma(self._mascara(dentro), mat, (cx, cy), raio=(r0, r1), **kw)

    # ---------- sombreamento ----------
    def _forma(self, mask, mat, centro, modo='plano', eixo=None, raio=None, nivel=0.0, contraste=1.0,
               recorte=None, borda=True, sombra_borda=True, fixo=None, textura=0.0, veios=None):
        if recorte is not None:
            mask &= recorte
        if not mask.any():
            return None
        rampa = [hexrgb(c) for c in M[mat]] if isinstance(mat, str) else [hexrgb(c) for c in mat]
        fid = len(self.formas)
        ys, xs = np.nonzero(mask)
        px, py = xs + .5, ys + .5
        if modo == 'esfera':
            rx, ry = raio
            u, v = (px - centro[0]) / rx, (py - centro[1]) / ry
            val = .48 + .45 * (u * LUZ[0] + v * LUZ[1])          # mais claro no alto/esquerda
            r2 = u * u + v * v
            val += .18 * (1 - r2)
        elif modo == 'cilindro':
            ex, ey = eixo
            nx_, ny_ = -ey, ex
            if nx_ * LUZ[0] + ny_ * LUZ[1] < 0:
                nx_, ny_ = -nx_, -ny_
            d = (px - centro[0]) * nx_ + (py - centro[1]) * ny_
            dm = max(1e-6, np.abs(d).max())
            t = d / dm
            val = .5 + .38 * t - .18 * t * t
        elif modo == 'cilindro_r':
            r0, r1 = raio
            d = np.hypot(px - centro[0], py - centro[1])
            t = (d - r0) / max(1e-6, r1 - r0) * 2 - 1
            ang = np.arctan2(py - centro[1], px - centro[0])
            val = .5 - .18 * t + .25 * (np.cos(ang) * LUZ[0] + np.sin(ang) * LUZ[1])
        else:  # plano: degradê suave ao longo da luz
            proj = px * LUZ[0] + py * LUZ[1]
            mn, mx = proj.min(), proj.max()
            t = (proj - mn) / max(1e-6, mx - mn)
            val = .38 + .3 * t
        val = (val - .5) * contraste + .5 + nivel
        # brilho do lado da luz, sombra do outro (borda da própria peça)
        Lx, Ly = int(round(LUZ[0] * 1.3)), int(round(LUZ[1] * 1.3))
        def fora(dx, dy):
            xx, yy = xs + dx, ys + dy
            ok = (xx >= 0) & (xx < N) & (yy >= 0) & (yy < N)
            r = np.ones(len(xs), bool)
            r[ok] = ~mask[yy[ok], xx[ok]]
            return r
        if borda:
            lado_luz = fora(Lx, 0) | fora(0, Ly)
            val = val + .2 * lado_luz
        if sombra_borda:
            lado_sombra = fora(-Lx, 0) | fora(0, -Ly)
            val = val - .16 * lado_sombra
        if textura:   # granulado em blocos de 2 px (pedra, palha, madeira), sem chiado
            h = np.sin((xs // 2) * 12.9898 + (ys // 2) * 78.233 + fid * 3.1) * 43758.5453
            val = val + (h - np.floor(h) - .5) * textura
        if veios is not None:   # veios ao longo de um eixo (madeira)
            ex, ey = veios
            d = (px * -ey + py * ex)
            val = val + .12 * np.sin(d * 1.7 + np.sin(d * .37) * 2)
        if fixo is not None:
            val = np.full(len(xs), fixo, float)
        idx = np.clip(np.round(val * 4 - .1).astype(int), 1, 4)
        cores = np.array(rampa)[idx]
        self.ids[ys, xs] = fid
        self.cor[ys, xs, :3] = cores
        self.cor[ys, xs, 3] = 255
        self.formas.append({'rampa': rampa, 'mask': mask})
        return fid

    # ---------- traços e brilhos ----------
    def px(self, x, y, cor, a=1.0):
        self.decal.append((int(x), int(y), hexrgb(cor) if isinstance(cor, str) else cor, a))

    def linha(self, p0, p1, cor, a=1.0):
        (x0, y0), (x1, y1) = p0, p1
        n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for i in range(n + 1):
            t = i / max(1, n)
            self.px(round(x0 + (x1 - x0) * t - .5 + .5), round(y0 + (y1 - y0) * t - .5 + .5), cor, a)

    def brilho(self, cx, cy, r, cor, forca=.6):
        self.brilhos.append((cx, cy, r, hexrgb(cor), forca))

    # ---------- acabamento ----------
    def render(self, sombra=True):
        ids = self.ids
        out = self.cor.copy()
        # linha escura onde a peça da frente encontra uma de trás (lado de baixo/direita e lados)
        for fid in range(1, len(self.formas)):
            f = self.formas[fid]
            mine = ids == fid
            if not mine.any():
                continue
            esc = np.array(f['rampa'][0], float)
            viz = np.zeros((N, N), bool)
            for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
                sh = np.zeros((N, N), np.int32)
                ys0, ys1 = max(0, dy), N + min(0, dy)
                xs0, xs1 = max(0, dx), N + min(0, dx)
                sh[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx] = ids[ys0:ys1, xs0:xs1]
                viz |= (sh > 0) & (sh < fid)
            sel = mine & viz
            out[sel, :3] = out[sel, :3] * .35 + esc * .65
        # traços
        for x, y, c, a in self.decal:
            if 0 <= x < N and 0 <= y < N:
                if out[y, x, 3] == 0:
                    out[y, x, :3] = c
                    out[y, x, 3] = 255 * a
                else:
                    out[y, x, :3] = out[y, x, :3] * (1 - a) + np.array(c) * a
        sil = out[:, :, 3] > 0
        # contorno externo de 1 pixel
        cont = np.zeros((N, N), bool)
        for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            sh = np.zeros((N, N), bool)
            ys0, ys1 = max(0, dy), N + min(0, dy)
            xs0, xs1 = max(0, dx), N + min(0, dx)
            sh[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx] = sil[ys0:ys1, xs0:xs1]
            cont |= sh
        cont &= ~sil
        out[cont, :3] = CONTORNO
        out[cont, 3] = 255
        # sombra projetada suave (embaixo/direita)
        if sombra:
            sil2 = out[:, :, 3] > 0
            sh = np.zeros((N, N), bool)
            sh[2:, 1:] = sil2[:-2, :-1]
            sh &= ~sil2
            out[sh, :3] = (0, 0, 0)
            out[sh, 3] = 110
        # luzes (lampião, fogo, gemas): somadas, também fora da silhueta
        ys, xs = np.mgrid[0:N, 0:N]
        for cx, cy, r, c, f in self.brilhos:
            d = np.hypot(xs + .5 - cx, ys + .5 - cy) / r
            k = np.clip(1 - d, 0, 1) ** 2 * f
            k = np.round(k * 4) / 4  # em degraus (pixel art)
            has = out[:, :, 3] > 0
            out[:, :, :3] = np.where(has[..., None], np.minimum(255, out[:, :, :3] + np.array(c) * k[..., None] * .55), out[:, :, :3])
            novo = (~has) & (k > 0)
            out[novo, :3] = c
            out[novo, 3] = np.minimum(255, k[novo] * 255 * .55)
        return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')
