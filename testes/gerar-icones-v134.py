# V134: ícones da interface desenhados PIXEL A PIXEL (24 x 24), sem degradê.
# Cores chapadas (2-3 tons por material), contorno escuro de 1 pixel feito por código.
# Saídas (sprites/ui/):
#   icones-v134.png   3 x 3 atalhos laterais (mesma ordem de células da V121)
#   predios-v134.png  4 x 4 prédios (mesma ordem da V122)
#   comandos-v134.png 4 x 4 comandos e recursos (mesma ordem da V122)
#   cadeado-v134.png  1 cadeado
from PIL import Image, ImageDraw
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'sprites' / 'ui'
N = 24
INK = (27, 20, 16, 255)
def c(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)
WOOD = [c('6b4325'), c('8a5a32'), c('b07a46')]
STONE = [c('5f5a53'), c('8f8a80'), c('bdb6a8')]
IRON = [c('5c646c'), c('9aa3ab'), c('dfe4e8')]
GOLD = [c('9c6a14'), c('d9a62e'), c('f6dc7a')]
RED = [c('6e1f1c'), c('a8342d'), c('d9584a')]
VIOLET = [c('4e2f73'), c('8350b8'), c('c49af0')]
GREEN = [c('2f5226'), c('4f8a36'), c('8fc256')]
STRAW = [c('9b7330'), c('c99a46'), c('eccb7e')]
SKIN = [c('b98863'), c('e2b48a')]
BLUE = [c('2b4a7e'), c('4a74b8'), c('8fb4e8')]
WHITE = c('f2ead8')


class Ico:
    def __init__(self):
        self.im = Image.new('RGBA', (N, N)); self.d = ImageDraw.Draw(self.im)
    def px(self, x, y, col):
        if 0 <= x < N and 0 <= y < N: self.im.putpixel((x, y), col)
    def rect(self, x0, y0, x1, y1, col): self.d.rectangle((x0, y0, x1, y1), fill=col)
    def line(self, pts, col): self.d.line(pts, fill=col, width=1)
    def poly(self, pts, col): self.d.polygon(pts, fill=col)
    def disc(self, cx, cy, r, col): self.d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=col)
    def box(self, x0, y0, x1, y1, pal):
        """retângulo com luz em cima/esquerda e sombra embaixo/direita"""
        self.rect(x0, y0, x1, y1, pal[1])
        self.line([(x0, y0), (x1, y0)], pal[2]); self.line([(x0, y0), (x0, y1)], pal[2])
        self.line([(x0, y1), (x1, y1)], pal[0]); self.line([(x1, y0), (x1, y1)], pal[0])
    def outline(self):
        a = self.im.load(); filled = {(x, y) for y in range(N) for x in range(N) if a[x, y][3] > 0}
        for (x, y) in filled:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q not in filled and 0 <= q[0] < N and 0 <= q[1] < N: a[q] = INK
        return self


# ------------------------------------------------------------------ peças comuns
def roof(o, x0, x1, ybase, peak, pal):
    for y in range(peak, ybase + 1):
        k = (y - peak); o.line([(max(x0, (x0 + x1) // 2 - k), y), (min(x1, (x0 + x1 + 1) // 2 + k), y)], pal[1] if y % 2 else pal[2])
    o.line([((x0 + x1) // 2, peak), ((x0 + x1) // 2, peak)], pal[2])

def house_shape(o, wall=STRAW, roofp=RED, door=WOOD):
    o.box(5, 12, 18, 20, [c('a88a5e'), c('d4b787'), c('ecd5a8')])
    roof(o, 3, 20, 12, 4, roofp)
    o.rect(10, 15, 13, 20, door[0]); o.px(12, 17, GOLD[2])
    o.rect(15, 14, 16, 15, BLUE[2]); o.rect(7, 14, 8, 15, BLUE[2])

def sword(o, x0, y0, x1, y1, blade=IRON, hilt=GOLD):
    o.line([(x0, y0), (x1, y1)], blade[2]); o.line([(x0 + 1, y0), (x1, y1 - 1)], blade[1])
    o.line([(x1 - 3, y1 + 1), (x1 + 1, y1 - 3)], hilt[1]); o.px(x1 + 1, y1 + 1, WOOD[1]); o.px(x1 + 2, y1 + 2, hilt[2])

def villager(o, x, y, coat, hat=STRAW):
    o.rect(x - 2, y - 7, x + 2, y - 4, SKIN[1]); o.px(x - 1, y - 6, INK); o.px(x + 1, y - 6, INK)
    o.rect(x - 3, y - 9, x + 3, y - 8, hat[1]); o.rect(x - 2, y - 10, x + 2, y - 10, hat[2])
    o.rect(x - 3, y - 3, x + 3, y + 2, coat[1]); o.line([(x - 3, y - 3), (x - 3, y + 2)], coat[2])
    o.rect(x - 2, y + 3, x - 1, y + 4, WOOD[0]); o.rect(x + 1, y + 3, x + 2, y + 4, WOOD[0])


# ------------------------------------------------------------------ atalhos (V121: 9 células)
def i_coroa():
    o = Ico(); o.rect(4, 11, 19, 17, GOLD[1]); o.line([(4, 17), (19, 17)], GOLD[0])
    for x, h in ((4, 5), (8, 8), (12, 4), (16, 8), (19, 5)): o.rect(x - 1 if x > 4 else x, h, x if x < 19 else x, 11, GOLD[1]); o.px(x, h, GOLD[2])
    o.line([(5, 12), (18, 12)], GOLD[2]); o.px(8, 14, RED[2]); o.px(12, 14, BLUE[2]); o.px(16, 14, RED[2]); o.rect(11, 13, 12, 15, GREEN[2])
    return o.outline()

def i_pocao():
    o = Ico(); o.rect(10, 3, 13, 4, WOOD[1]); o.rect(10, 5, 13, 8, c('c9d6db'))
    o.disc(11, 15, 6, c('c9d6db')); o.disc(11, 15, 5, VIOLET[1])
    o.rect(6, 15, 17, 20, VIOLET[1]); o.line([(7, 13), (16, 13)], VIOLET[2])
    o.px(8, 16, VIOLET[2]); o.px(14, 18, VIOLET[0]); o.px(15, 17, VIOLET[0]); o.px(9, 11, WHITE); o.px(8, 12, WHITE)
    o.px(12, 9, c('9fb2b8')); return o.outline()

def i_centro():
    o = Ico(); o.box(4, 11, 19, 20, STONE)
    for x in (4, 8, 12, 16): o.rect(x, 9, x + 2, 10, STONE[1])
    o.box(9, 5, 14, 11, STONE); o.rect(9, 4, 14, 4, STONE[2])
    o.rect(10, 15, 13, 20, WOOD[0]); o.line([(10, 15), (13, 15)], WOOD[2])
    o.px(11, 7, INK); o.px(12, 7, INK); o.line([(14, 1), (14, 4)], WOOD[0]); o.rect(15, 1, 18, 3, BLUE[1]); o.px(15, 1, BLUE[2])
    o.rect(6, 13, 7, 14, INK); o.rect(16, 13, 17, 14, INK)
    return o.outline()

def i_ocioso():
    o = Ico(); villager(o, 10, 15, BLUE)
    for (x, y, s) in ((15, 4, 3), (18, 8, 2)):
        o.line([(x, y), (x + s, y)], WHITE); o.line([(x + s, y), (x, y + s)], WHITE); o.line([(x, y + s), (x + s, y + s)], WHITE)
    return o.outline()

def i_todos():
    o = Ico(); villager(o, 6, 14, GREEN); villager(o, 17, 14, RED); villager(o, 12, 17, BLUE); return o.outline()

def i_marcar():
    o = Ico()
    for x in range(3, 20, 3): o.rect(x, 3, x + 1, 3, WHITE); o.rect(x, 20, x + 1, 20, WHITE)
    for y in range(3, 21, 3): o.rect(3, y, 3, y + 1, WHITE); o.rect(20, y, 20, y + 1, WHITE)
    o.poly([(10, 9), (10, 19), (13, 16), (16, 21), (17, 20), (14, 15), (18, 15)], GOLD[1]); o.line([(10, 9), (10, 18)], GOLD[2])
    return o.outline()

def i_trabalhadores():
    o = Ico()
    o.line([(6, 19), (15, 10)], WOOD[1]); o.line([(7, 19), (16, 10)], WOOD[0]); o.line([(6, 18), (15, 9)], WOOD[2])
    o.poly([(12, 4), (19, 11), (21, 9), (14, 2)], IRON[1]); o.line([(14, 2), (21, 9)], IRON[2]); o.line([(12, 4), (19, 11)], IRON[0])
    o.rect(4, 19, 6, 21, WOOD[0]); return o.outline()

def i_tropas():
    o = Ico(); sword(o, 3, 3, 15, 15);
    o.line([(20, 3), (8, 15)], IRON[2]); o.line([(19, 3), (8, 14)], IRON[1]); o.line([(4, 15), (8, 19)], GOLD[1]); o.px(3, 20, WOOD[1]); o.px(2, 21, GOLD[2])
    o.poly([(8, 12), (16, 12), (16, 17), (12, 21), (8, 17)], RED[1]); o.line([(8, 12), (16, 12)], RED[2]); o.line([(12, 12), (12, 20)], GOLD[2]); o.line([(9, 15), (15, 15)], GOLD[2])
    return o.outline()

def i_seta():
    o = Ico(); o.poly([(8, 4), (17, 12), (8, 20), (8, 16), (12, 12), (8, 8)], GOLD[1]); o.line([(8, 4), (16, 12)], GOLD[2]); return o.outline()


# ------------------------------------------------------------------ prédios (V122: 16)
def p_casa(): o = Ico(); house_shape(o); return o.outline()
def p_madeireira():
    o = Ico()
    for (y, x0) in ((18, 3), (18, 10), (14, 6)): o.box(x0, y - 3, x0 + 9, y, WOOD); o.disc(x0 + 9, y - 2, 1, STRAW[2])
    o.line([(15, 4), (12, 12)], WOOD[0]); o.poly([(14, 3), (19, 5), (18, 9), (15, 6)], IRON[1]); o.line([(14, 3), (19, 5)], IRON[2])
    return o.outline()
def p_pedreira():
    o = Ico(); o.box(3, 13, 11, 20, STONE); o.box(11, 15, 19, 20, STONE); o.box(7, 8, 15, 13, STONE)
    o.line([(14, 4), (20, 10)], WOOD[1]); o.poly([(16, 2), (21, 3), (19, 4)], IRON[1]); o.poly([(12, 7), (13, 2), (14, 5)], IRON[2])
    return o.outline()
def p_mina():
    o = Ico(); o.poly([(2, 20), (8, 6), (16, 6), (22, 20)], STONE[1]); o.line([(8, 6), (2, 20)], STONE[2])
    o.rect(8, 11, 15, 20, c('120d09')); o.rect(7, 10, 16, 11, WOOD[1]); o.rect(7, 11, 8, 20, WOOD[1]); o.rect(15, 11, 16, 20, WOOD[0])
    o.box(9, 16, 14, 19, IRON); o.px(10, 15, GOLD[2]); o.px(12, 15, GOLD[1]); o.px(13, 15, GOLD[2]); o.px(11, 14, GOLD[2])
    return o.outline()
def p_torre():
    o = Ico(); o.rect(8, 8, 15, 20, WOOD[1]); o.line([(8, 8), (15, 20)], WOOD[0]); o.line([(15, 8), (8, 20)], WOOD[0])
    o.rect(7, 8, 8, 21, WOOD[2]); o.rect(15, 8, 16, 21, WOOD[0])
    o.box(5, 5, 18, 8, WOOD); for_x = [6, 9, 12, 15]
    for x in for_x: o.rect(x, 3, x + 1, 4, WOOD[1])
    o.line([(11, 0), (11, 3)], WOOD[0]); o.rect(12, 0, 14, 1, RED[1]); return o.outline()
def p_quartel():
    o = Ico(); o.box(3, 11, 20, 20, STONE); roof(o, 2, 21, 11, 4, [WOOD[0], WOOD[1], WOOD[2]])
    o.rect(9, 14, 14, 20, WOOD[0]); o.line([(11, 14), (11, 20)], INK)
    o.poly([(16, 13), (19, 13), (19, 16), (17.5, 18), (16, 16)], RED[1]); o.px(17, 14, GOLD[2]); return o.outline()
def p_cavalarica():
    o = Ico()
    o.d.arc((4, 3, 19, 21), 0, 180, fill=IRON[1], width=4)              # ferradura: U grosso
    o.rect(4, 5, 7, 12, IRON[1]); o.rect(16, 5, 19, 12, IRON[1])
    o.d.arc((4, 3, 19, 21), 20, 160, fill=IRON[2], width=1)
    o.line([(4, 5), (4, 12)], IRON[2]); o.line([(19, 5), (19, 12)], IRON[0])
    for (x, y) in ((5, 8), (18, 8), (6, 15), (17, 15), (11, 19)): o.px(x, y, INK)
    o.rect(3, 3, 8, 4, IRON[1]); o.rect(15, 3, 20, 4, IRON[1])
    return o.outline()
def p_fundicao():
    o = Ico(); o.poly([(4, 10), (20, 10), (17, 13), (7, 13)], IRON[1]); o.line([(4, 10), (20, 10)], IRON[2])
    o.rect(9, 13, 15, 17, IRON[0]); o.rect(6, 17, 18, 20, IRON[1]); o.line([(6, 17), (18, 17)], IRON[2])
    o.disc(6, 5, 2, RED[2]); o.px(6, 5, GOLD[2]); o.disc(11, 4, 1, GOLD[1]); o.px(15, 6, RED[2])
    return o.outline()
def p_moinho():
    o = Ico(); o.poly([(8, 21), (10, 9), (14, 9), (16, 21)], STONE[1]); o.line([(10, 9), (8, 21)], STONE[2])
    roof(o, 9, 15, 9, 6, RED); o.rect(11, 17, 13, 21, WOOD[0])
    for (a, b) in (((12, 9), (4, 1)), ((12, 9), (20, 1)), ((12, 9), (4, 17)), ((12, 9), (20, 17))): o.line([a, b], WOOD[1])
    for (x, y) in ((5, 2), (19, 2), (5, 16), (19, 16)): o.rect(x - 1, y - 1, x + 1, y + 1, STRAW[2])
    o.disc(12, 9, 1, WOOD[0]); return o.outline()
def p_trigo():
    o = Ico()
    for x in (6, 11, 16):
        o.line([(x, 21), (x + 1, 8)], GREEN[1])
        for k in range(4): o.rect(x - 1 + (k % 2) * 2, 4 + k * 2, x + (k % 2) * 2, 5 + k * 2, STRAW[1 + k % 2])
        o.px(x + 1, 3, STRAW[2])
    o.line([(9, 14), (12, 12)], GREEN[2]); return o.outline()
def p_cais():
    o = Ico(); o.poly([(3, 13), (21, 13), (18, 18), (6, 18)], WOOD[1]); o.line([(3, 13), (21, 13)], WOOD[2])
    o.line([(12, 2), (12, 13)], WOOD[0]); o.poly([(13, 3), (20, 11), (13, 11)], WHITE); o.poly([(11, 5), (6, 11), (11, 11)], c('d8ccb0'))
    for x in range(2, 22, 4): o.line([(x, 21), (x + 2, 20)], BLUE[2]); o.line([(x + 2, 20), (x + 4, 21)], BLUE[1])
    return o.outline()
def p_curral():
    o = Ico()
    for x in (3, 9, 15, 20): o.rect(x, 13, x + 1, 21, WOOD[1])
    o.rect(3, 15, 21, 16, WOOD[2]); o.rect(3, 19, 21, 19, WOOD[0])
    o.disc(12, 8, 4, WHITE); o.disc(9, 7, 2, WHITE); o.disc(15, 7, 2, WHITE); o.rect(16, 7, 18, 9, c('3b3330')); o.px(17, 8, WHITE)
    o.rect(9, 11, 9, 13, c('3b3330')); o.rect(14, 11, 14, 13, c('3b3330')); return o.outline()
def p_palicada():
    o = Ico()
    for i, x in enumerate(range(3, 21, 4)):
        top = 5 + (i % 2) * 2; o.rect(x, top + 2, x + 2, 21, WOOD[1]); o.px(x + 1, top, WOOD[2]); o.rect(x, top + 1, x + 2, top + 1, WOOD[2]); o.line([(x, top + 2), (x, 21)], WOOD[2])
    o.rect(3, 12, 21, 13, WOOD[0]); return o.outline()
def p_muralha():
    o = Ico(); o.box(2, 9, 21, 21, STONE)
    for y in (12, 15, 18):
        o.line([(3, y), (20, y)], STONE[0])
        for x in range(4 + (y % 2) * 3, 20, 6): o.line([(x, y - 2), (x, y)], STONE[0])
    for x in (2, 8, 14, 19): o.rect(x, 6, x + 2, 8, STONE[1]); o.px(x, 6, STONE[2])
    return o.outline()
def p_santuario():
    o = Ico(); o.rect(5, 12, 18, 20, c('4a3d5e')); o.line([(5, 12), (5, 20)], c('6b5a85'))
    o.poly([(3, 12), (11, 2), (20, 12)], VIOLET[0]); o.line([(3, 12), (11, 2)], VIOLET[1]); o.px(11, 2, GOLD[2])
    o.rect(10, 15, 13, 20, INK); o.rect(7, 14, 8, 15, GREEN[2]); o.rect(15, 14, 16, 15, GREEN[2])
    o.disc(19, 19, 2, IRON[0]); o.px(19, 16, GREEN[2]); o.px(18, 15, GREEN[1]); return o.outline()
def p_centro():
    o = Ico(); o.box(3, 12, 20, 21, STONE); roof(o, 2, 21, 12, 5, RED)
    o.box(9, 7, 14, 12, c_pal('b9a17a')); o.rect(10, 16, 13, 21, WOOD[0]); o.px(12, 18, GOLD[2])
    o.rect(5, 14, 6, 16, BLUE[2]); o.rect(17, 14, 18, 16, BLUE[2]); o.line([(11, 1), (11, 5)], WOOD[0]); o.rect(12, 1, 15, 3, BLUE[1])
    return o.outline()
def c_pal(h): base = c(h); return [tuple(max(0, v - 40) for v in base[:3]) + (255,), base, tuple(min(255, v + 35) for v in base[:3]) + (255,)]


# ------------------------------------------------------------------ comandos e recursos (V122: 16)
def k_espada(): o = Ico(); sword(o, 3, 3, 16, 16); return o.outline()
def k_lanca():
    o = Ico(); o.line([(4, 20), (17, 7)], WOOD[1]); o.line([(5, 20), (18, 7)], WOOD[0])
    o.poly([(16, 6), (21, 2), (19, 8)], IRON[1]); o.line([(17, 6), (21, 2)], IRON[2]); o.rect(15, 8, 16, 9, RED[1]); return o.outline()
def k_arco():
    o = Ico()
    for t in range(18):
        import math
        a = -1.25 + t / 17 * 2.5; x = int(round(8 + 8 * math.cos(a))); y = int(round(12 + 9 * math.sin(a)))
        o.rect(x, y, x + 1, y, WOOD[1 if t % 3 else 2])
    o.line([(10, 3), (10, 21)], WHITE); o.line([(4, 12), (20, 12)], WOOD[0]); o.poly([(19, 10), (22, 12), (19, 14)], IRON[1])
    o.rect(3, 11, 4, 13, RED[1]); return o.outline()
def k_dardo():
    o = Ico(); o.line([(3, 19), (16, 8)], WOOD[1]); o.poly([(15, 6), (20, 4), (18, 9)], IRON[1])
    o.line([(6, 21), (19, 10)], WOOD[0]); o.poly([(18, 9), (22, 7), (21, 11)], IRON[2]); o.rect(3, 18, 4, 20, RED[1]); return o.outline()
def k_cavalo():
    o = Ico(); o.poly([(6, 21), (8, 12), (11, 6), (16, 4), (20, 9), (18, 11), (14, 10), (13, 14), (15, 21)], WOOD[1])
    o.line([(11, 6), (8, 12)], WOOD[2]); o.poly([(9, 6), (12, 3), (12, 7)], WOOD[0]); o.px(15, 6, INK)
    o.poly([(8, 9), (10, 5), (11, 8), (9, 13)], c('3a2414')); o.px(19, 9, INK); return o.outline()
def k_cavaleiro():
    o = Ico(); o.poly([(5, 21), (5, 9), (8, 4), (16, 4), (19, 9), (19, 21)], IRON[1]); o.line([(8, 4), (5, 9)], IRON[2]); o.line([(5, 9), (5, 21)], IRON[2])
    o.rect(6, 11, 18, 12, INK); o.rect(11, 13, 13, 18, INK); o.line([(12, 4), (12, 9)], IRON[2])
    o.poly([(12, 1), (16, 0), (14, 4)], RED[1]); o.rect(5, 19, 19, 21, GOLD[1]); return o.outline()
def k_canhao():
    o = Ico(); o.poly([(3, 9), (16, 5), (18, 11), (5, 15)], IRON[0]); o.line([(3, 9), (16, 5)], IRON[1]); o.disc(17, 8, 3, IRON[0]); o.disc(17, 8, 1, INK)
    o.disc(8, 17, 4, WOOD[1]); o.disc(8, 17, 1, WOOD[0]); o.rect(9, 14, 20, 16, WOOD[0]); o.disc(21, 20, 1, IRON[0]); o.disc(18, 21, 1, IRON[0]); return o.outline()
def k_catapulta():
    o = Ico(); o.rect(3, 16, 20, 18, WOOD[1]); o.disc(6, 19, 2, WOOD[0]); o.disc(17, 19, 2, WOOD[0])
    o.line([(8, 15), (12, 8)], WOOD[1]); o.line([(15, 15), (12, 8)], WOOD[0]); o.line([(10, 13), (19, 3)], WOOD[2])
    o.poly([(17, 1), (21, 2), (20, 5), (17, 4)], WOOD[0]); o.disc(19, 3, 1, STONE[1]); return o.outline()
def k_parar():
    o = Ico(); o.poly([(8, 2), (15, 2), (21, 8), (21, 15), (15, 21), (8, 21), (2, 15), (2, 8)], RED[1])
    o.line([(8, 2), (15, 2)], RED[2]); o.line([(2, 8), (8, 2)], RED[2]); o.rect(6, 10, 17, 13, WHITE); return o.outline()
def k_martelo():
    o = Ico(); o.line([(5, 20), (14, 11)], WOOD[1]); o.line([(6, 20), (15, 11)], WOOD[0])
    o.poly([(10, 7), (17, 14), (21, 10), (14, 3)], IRON[1]); o.line([(14, 3), (21, 10)], IRON[2]); o.line([(10, 7), (17, 14)], IRON[0]); return o.outline()
def k_escudo():
    o = Ico(); o.poly([(4, 3), (19, 3), (19, 12), (11.5, 21), (4, 12)], BLUE[1]); o.line([(4, 3), (19, 3)], BLUE[2]); o.line([(4, 3), (4, 12)], BLUE[2])
    o.rect(11, 3, 12, 19, GOLD[1]); o.rect(4, 9, 19, 10, GOLD[1]); o.px(11, 9, GOLD[2]); return o.outline()
def k_bandeira():
    o = Ico(); o.line([(5, 1), (5, 22)], WOOD[0]); o.line([(6, 1), (6, 22)], WOOD[1])
    o.poly([(7, 3), (20, 4), (17, 8), (20, 12), (7, 12)], RED[1]); o.line([(7, 3), (20, 4)], RED[2]); o.px(12, 7, GOLD[2]); o.px(11, 8, GOLD[2]); o.px(13, 8, GOLD[2])
    o.rect(4, 0, 7, 0, GOLD[1]); return o.outline()
def k_comida():
    o = Ico(); o.poly([(3, 15), (6, 10), (16, 9), (21, 13), (19, 17), (5, 18)], STRAW[1]); o.line([(6, 10), (16, 9)], STRAW[2])
    for x in (8, 12, 16): o.line([(x, 11), (x - 1, 14)], STRAW[0])
    o.disc(16, 5, 2, RED[1]); o.disc(19, 6, 2, RED[1]); o.px(15, 4, RED[2]); o.line([(17, 2), (18, 3)], GREEN[1]); return o.outline()
def k_madeira():
    o = Ico()
    for (x, y) in ((3, 15), (12, 15), (7, 9)):
        o.box(x, y, x + 9, y + 4, WOOD); o.disc(x + 9, y + 2, 2, STRAW[2]); o.px(x + 9, y + 2, WOOD[1])
    return o.outline()
def k_pedra():
    o = Ico()
    def rock(pts, face):
        o.poly(pts, STONE[1]); o.poly(face, STONE[2])
    rock([(2, 20), (3, 14), (8, 11), (12, 14), (12, 20)], [(3, 14), (8, 11), (9, 14), (4, 16)])
    rock([(11, 20), (12, 13), (17, 10), (21, 14), (21, 20)], [(12, 13), (17, 10), (17, 13), (13, 15)])
    rock([(6, 12), (8, 6), (13, 4), (16, 8), (14, 12)], [(8, 6), (13, 4), (12, 7), (9, 8)])
    for (x, y) in ((9, 18), (18, 18), (13, 10)): o.px(x, y, STONE[0])
    o.line([(3, 20), (20, 20)], STONE[0]); return o.outline()
def k_ouro():
    o = Ico()
    for (x, y) in ((7, 17), (15, 17), (11, 12)):
        o.disc(x, y, 4, GOLD[1]); o.disc(x, y, 2, GOLD[0]); o.px(x - 2, y - 2, GOLD[2]); o.px(x - 1, y - 3, GOLD[2])
    o.px(19, 5, WHITE); o.px(18, 4, GOLD[2]); o.px(20, 4, GOLD[2]); return o.outline()


def cadeado():
    o = Ico(); o.rect(6, 4, 7, 11, IRON[1]); o.rect(16, 4, 17, 11, IRON[0]); o.rect(7, 2, 16, 3, IRON[2])
    o.box(4, 11, 19, 21, GOLD); o.rect(11, 14, 12, 16, INK); o.rect(11, 17, 11, 19, INK); return o.outline()


def atlas(icons, cols):
    rows = (len(icons) + cols - 1) // cols
    out = Image.new('RGBA', (cols * N, rows * N))
    for i, ic in enumerate(icons): out.alpha_composite(ic.im, ((i % cols) * N, (i // cols) * N))
    return out


if __name__ == '__main__':
    atalhos = [i_coroa(), i_pocao(), i_centro(), i_ocioso(), i_todos(), i_marcar(), i_trabalhadores(), i_tropas(), i_seta()]
    predios = [p_casa(), p_madeireira(), p_pedreira(), p_mina(), p_torre(), p_quartel(), p_cavalarica(), p_fundicao(),
               p_moinho(), p_trigo(), p_cais(), p_curral(), p_palicada(), p_muralha(), p_santuario(), p_centro()]
    comandos = [k_espada(), k_lanca(), k_arco(), k_dardo(), k_cavalo(), k_cavaleiro(), k_canhao(), k_catapulta(),
                k_parar(), k_martelo(), k_escudo(), k_bandeira(), k_comida(), k_madeira(), k_pedra(), k_ouro()]
    atlas(atalhos, 3).save(ROOT / 'icones-v134.png', optimize=True)
    atlas(predios, 4).save(ROOT / 'predios-v134.png', optimize=True)
    atlas(comandos, 4).save(ROOT / 'comandos-v134.png', optimize=True)
    cadeado().im.save(ROOT / 'cadeado-v134.png', optimize=True)
    print('ok')
