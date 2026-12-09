# Aldeia CC — V138: os 42 ícones da tela redesenhados um por um (64x64, pixel art "hi-bit",
# paleta escura e madura). Uso: python3 testes/gerar-icones-v138.py [--previa caminho.png]
# Gera em sprites/ui/: icones-v138.png (3x3), predios-v138.png (4x4), comandos-v138.png (4x4),
# cadeado-v138.png. Cada célula sai com 128x128 (os pixels de 64 dobrados): o navegador reduz
# com suavização e os "pixels" ficam todos do mesmo tamanho em qualquer tela (sem craquelado).
import math, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from icones_v138_motor import Icone, N
from PIL import Image

ICONES = {}


def icone(nome):
    def reg(f):
        ICONES[nome] = f
        return f
    return reg


# ======================================================================= peças comuns
JANELA = ['#3a1a05', '#7a3e0a', '#c47a1c', '#eba640', '#ffd27a']
BRANCO = ['#ffffff'] * 5


def janela_acesa(i, x0, y0, x1, y1, cruz=True):
    i.ret(x0 - 1.5, y0 - 1.5, x1 + 1.5, y1 + 1.5, 'madeira')
    i.ret(x0, y0, x1, y1, JANELA, fixo=1.0, borda=False, sombra_borda=False)
    if cruz:
        i.linha(((x0 + x1) / 2, y0), ((x0 + x1) / 2, y1 - 1), '#5a3016')
    i.brilho((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) * 1.4, '#ffb347', .45)


def busto(i, cx, cy, roupa='tecido', cabelo='couro', chapeu=None, esc=1.0):
    e = esc
    i.poly([(cx - 10 * e, cy + 20 * e), (cx - 9 * e, cy + 9 * e), (cx - 4 * e, cy + 6 * e), (cx + 4 * e, cy + 6 * e), (cx + 9 * e, cy + 9 * e), (cx + 10 * e, cy + 20 * e)], roupa, contraste=1.2, textura=.08)
    i.ret(cx - 2.5 * e, cy + 2 * e, cx + 2.5 * e, cy + 7 * e, 'pele', nivel=-.12)
    i.elipse(cx, cy - 2 * e, 7 * e, 7.5 * e, 'pele')
    i.poly([(cx - 7.5 * e, cy - 2 * e), (cx - 7 * e, cy - 8 * e), (cx - 2 * e, cy - 10.5 * e), (cx + 4 * e, cy - 10 * e), (cx + 7.5 * e, cy - 6 * e), (cx + 7.5 * e, cy - 2 * e), (cx + 4 * e, cy - 6 * e), (cx - 4 * e, cy - 5.5 * e)], cabelo, textura=.1)
    if chapeu:
        i.poly([(cx - 10 * e, cy - 7 * e), (cx + 10 * e, cy - 7 * e), (cx + 6 * e, cy - 10 * e), (cx + 4 * e, cy - 14 * e), (cx - 4 * e, cy - 14 * e), (cx - 6 * e, cy - 10 * e)], chapeu, textura=.12)
    i.px(cx - 3 * e, cy - 1 * e, '#1a0f0a'); i.px(cx + 2 * e, cy - 1 * e, '#1a0f0a')


def tronco(i, x0, y0, x1, y1, r):
    """um tronco deitado com a ponta cortada à direita (anéis)"""
    i.barra((x0, y0), (x1, y1), r * 2, 'madeira', veios=(1, 0), textura=.06)
    i.elipse(x1, y1, r * .8, r, 'madeira_clara', modo='plano', contraste=.6)
    i.elipse(x1, y1, r * .45, r * .55, 'madeira_clara', nivel=-.2, modo='plano')
    i.px(x1, y1, '#3a2214')


# ======================================================================= ARMAS E COMANDOS
@icone('sword')
def espada():
    i = Icone()
    i.poly([(13, 45), (46, 12), (54, 8), (50, 17), (17, 50)], 'aco', modo='cilindro', eixo=(.707, -.707))
    i.linha((17, 46), (48, 15), '#e9eef3', .5)
    i.linha((20, 46), (47, 19), '#3a4250', .5)                      # sulco (fuller)
    i.barra((8, 38), (26, 56), 5, 'ouro')
    i.elipse(17, 47, 3, 3, 'sangue')                                # gema na guarda
    i.barra((6, 58), (15, 49), 4.6, 'couro')
    for k in range(3):
        i.linha((8 + k * 3, 54 - k * 3), (10 + k * 3, 56 - k * 3), '#1e100a')
    i.elipse(5, 59, 3.4, 3.4, 'ouro')
    return i


@icone('spear')
def lanca():
    i = Icone()
    i.barra((6, 58), (46, 18), 4, 'madeira', veios=(.7, -.7))
    i.barra((14, 50), (17, 47), 5.5, 'couro')                       # empunhadura
    i.poly([(44, 20), (50, 8), (58, 5), (55, 13), (44, 20)], 'aco')  # ponta em folha
    i.poly([(43, 16), (55, 5), (58, 5), (48, 20)], 'aco', modo='cilindro', eixo=(.7, -.7))
    i.linha((46, 17), (56, 7), '#e9eef3', .6)
    i.barra((40, 24), (45, 19), 6, 'ferro')                         # colar
    for k, (x, y) in enumerate(((38, 27), (36, 30), (40, 30))):    # borla vermelha
        i.barra((40, 25), (x - 4, y + 8 + k), 2.5, 'sangue')
    return i


@icone('bow')
def arco():
    i = Icone()
    i.anel(10, 32, 22, 26.5, 'madeira', a0=-1.28, a1=1.28, veios=(0, 1))
    i.barra((16.5, 12), (20, 9), 4, 'couro'); i.barra((16.5, 52), (20, 55), 4, 'couro')
    i.ret(31.5, 28, 37, 36, 'couro')                                # empunhadura
    i.linha((18, 9), (18, 55), '#d8cfb8', .8)                       # corda
    i.barra((14, 32), (58, 32), 2.2, 'madeira_clara', modo='plano')  # flecha
    i.poly([(56, 28.5), (62, 32), (56, 35.5)], 'aco')
    i.poly([(14, 32), (8, 27), (12, 27), (18, 32)], 'sangue'); i.poly([(14, 32), (8, 37), (12, 37), (18, 32)], 'sangue', nivel=-.15)
    return i


@icone('javelin')
def dardo():
    i = Icone()
    for a, b in (((8, 52), (52, 14)), ((14, 58), (58, 20))):
        i.barra(a, b, 3.2, 'madeira_clara', veios=(.75, -.65))
        ax, ay = b
        i.poly([(ax - 3, ay + 1), (ax + 5, ay - 7), (ax + 1, ay + 3)], 'aco')
        i.poly([(a[0] - 2, a[1] + 1), (a[0] - 6, a[1] + 1), (a[0] + 3, a[1] - 6), (a[0] + 4, a[1] - 3)], 'sangue')
    i.barra((22, 43), (27, 39), 4.5, 'couro'); i.barra((28, 49), (33, 45), 4.5, 'couro')
    return i


@icone('horse')
def cavalo():
    i = Icone()
    PELO = ['#170c07', '#331a0e', '#552d17', '#7a4423', '#9a5e35']
    i.poly([(36, 3), (40, 12), (47, 17), (54, 28), (58, 44), (58, 60), (30, 60), (30, 50), (24, 46), (16, 47), (10, 45), (6, 40), (7, 34), (15, 23), (25, 13), (31, 10)], PELO, contraste=1.25, textura=.05)
    i.poly([(6, 40), (7, 34), (12, 30), (17, 34), (17, 46), (10, 45)], ['#0e0705', '#1f100a', '#33190f', '#462516', '#5c321e'])      # focinho
    i.poly([(35, 6), (40, 12), (47, 17), (54, 28), (58, 44), (58, 60), (52, 60), (51, 44), (46, 30), (38, 20), (32, 12)], ['#07050a', '#130c0a', '#21160f', '#302014', '#40301c'], textura=.18)  # crina
    i.poly([(29, 11), (31, 2), (35, 9)], PELO, nivel=.1)                                                            # orelha
    i.linha((30, 33), (26, 42), '#1f100a', .7); i.linha((26, 42), (22, 46), '#1f100a', .5)                          # queixada
    i.elipse(25, 21, 2.4, 1.8, BRANCO, fixo=0., borda=False, sombra_borda=False)
    i.px(25, 21, '#0b0705'); i.px(24, 21, '#0b0705'); i.px(26, 20, '#e8d8c0')
    i.px(9, 38, '#000000'); i.px(10, 38, '#000000')
    i.barra((12, 31), (30, 23), 2.2, 'couro'); i.barra((15, 42), (30, 23), 2.2, 'couro')                            # cabeçada
    i.barra((28, 14), (31, 30), 2.2, 'couro')
    i.elipse(30, 24, 2, 2, 'ouro')
    i.barra((16, 40), (40, 56), 1.6, 'couro', nivel=-.1)                                                             # rédea
    return i


@icone('shield')
def escudo():
    i = Icone()
    i.poly([(8, 8), (32, 4), (56, 8), (56, 30), (50, 46), (32, 60), (14, 46), (8, 30)], 'ferro', contraste=1.1)
    i.poly([(12, 11), (32, 8), (52, 11), (52, 30), (47, 43), (32, 55), (17, 43), (12, 30)], 'real', contraste=1.3, textura=.05)
    i.poly([(32, 8), (52, 11), (52, 30), (47, 43), (32, 55)], 'sangue', contraste=1.3, textura=.05)
    i.poly([(28, 14), (36, 14), (36, 26), (46, 26), (46, 32), (36, 32), (36, 50), (32, 53), (28, 50), (28, 32), (18, 32), (18, 26), (28, 26)], 'ouro', contraste=1.1)
    for x, y in ((11, 10), (53, 10), (32, 5), (10, 30), (54, 30)):
        i.px(x, y, '#dde3ea')
    return i


@icone('potion')
def pocao():
    i = Icone()
    i.ret(26, 4, 38, 10, 'madeira_clara')                                       # rolha
    i.ret(25, 10, 39, 13, 'couro')
    i.ret(27, 13, 37, 22, 'vidro', modo='cilindro', eixo=(1, 0))
    i.elipse(32, 40, 20, 19, 'vidro', textura=.0)
    i.elipse(32, 43, 17.5, 15, ['#1c0612', '#4a0f2c', '#86183f', '#c42f52', '#ff7a7a'], modo='esfera', contraste=1.2)
    i.elipse(32, 30, 15, 3, ['#4a0f2c', '#86183f', '#c42f52', '#e8566a', '#ff9a9a'], modo='plano')
    i.brilho(32, 44, 22, '#ff3a5a', .35)
    i.barra((20, 32), (22, 46), 2.2, ['#ffffff'] * 5, modo='plano', borda=False, sombra_borda=False)
    for x, y in ((38, 48), (28, 52), (42, 40)):
        i.px(x, y, '#ffc0c0')
    i.barra((27, 15), (37, 15), 1.2, 'ouro')
    return i


@icone('knight')
def cavaleiro():
    i = Icone()
    i.poly([(14, 22), (18, 12), (28, 8), (36, 8), (46, 12), (50, 22), (50, 50), (46, 56), (18, 56), (14, 50)], 'aco', modo='cilindro', eixo=(0, 1), contraste=1.2)
    i.ret(14, 27, 50, 31, 'ferro')                                   # fenda da viseira
    i.ret(16, 28, 48, 30, ['#000000', '#05060a', '#0a0c10', '#0a0c10', '#0a0c10'], fixo=.3, borda=False, sombra_borda=False)
    i.ret(30, 31, 34, 52, 'ferro', modo='cilindro', eixo=(0, 1))     # reforço
    for y in range(36, 50, 4):
        for x in (22, 26, 38, 42):
            i.px(x, y, '#0a0c10')
    i.ret(14, 50, 50, 56, 'ouro')
    for x in (17, 47):
        i.px(x, 53, '#efd27a')
    i.poly([(30, 9), (34, 9), (40, 2), (46, 1), (44, 6), (36, 12)], 'sangue', textura=.1)   # pluma
    i.poly([(30, 9), (26, 3), (22, 3), (28, 11)], 'sangue', nivel=-.15)
    return i


@icone('cannon')
def canhao():
    i = Icone()
    i.poly([(8, 30), (46, 14), (52, 22), (14, 40)], 'bronze', modo='cilindro', eixo=(.92, -.38), contraste=1.2)
    i.elipse(49, 18, 4.5, 6.5, 'bronze', ang=-.38, modo='plano')
    i.elipse(49.5, 18, 2.4, 3.8, ['#000000'] * 5, ang=-.38, borda=False, sombra_borda=False)
    for t in (.25, .55):
        x, y = 8 + 38 * t, 30 - 16 * t
        i.barra((x - 1, y - 2), (x + 3, y + 9), 3, 'bronze', nivel=.12)
    i.elipse(8, 35, 4, 5, 'bronze')
    i.poly([(10, 40), (40, 32), (46, 46), (14, 52)], 'madeira', veios=(1, -.25), textura=.05)   # carreta
    i.elipse(22, 50, 9, 9, 'madeira')
    i.anel(22, 50, 6.5, 9, 'ferro')
    for k in range(6):
        a = k * math.pi / 3
        i.linha((22, 50), (22 + 6 * math.cos(a), 50 + 6 * math.sin(a)), '#3a2214')
    i.elipse(22, 50, 2, 2, 'ferro')
    for x, y in ((50, 54), (55, 54), (52.5, 50)):                     # balas
        i.elipse(x, y, 3, 3, 'ferro')
    return i


@icone('catapult')
def catapulta():
    i = Icone()
    i.barra((6, 52), (58, 52), 5, 'madeira', veios=(1, 0))
    i.barra((14, 52), (30, 26), 4, 'madeira'); i.barra((44, 52), (30, 26), 4, 'madeira')
    i.barra((30, 26), (30, 52), 3.5, 'madeira', nivel=-.1)
    i.barra((10, 44), (52, 14), 3.6, 'madeira_clara', veios=(.8, -.6))   # braço
    i.elipse(51, 13, 7, 4, 'couro', modo='plano')                          # concha
    i.elipse(51, 9.5, 4.3, 4.3, 'pedra', textura=.15)                      # pedra
    i.barra((28, 32), (32, 32), 6, 'ferro')
    i.elipse(30, 29, 2.5, 2.5, 'ferro')
    i.ret(6, 38, 15, 47, 'pedra', textura=.15)                             # contrapeso
    for x in (12, 48):
        i.elipse(x, 54, 6, 6, 'madeira'); i.anel(x, 54, 4.2, 6, 'ferro'); i.elipse(x, 54, 1.6, 1.6, 'ferro')
    return i


@icone('stop')
def parar():
    i = Icone()
    pts = [(32 + 25 * math.cos(math.pi / 8 + k * math.pi / 4), 32 + 25 * math.sin(math.pi / 8 + k * math.pi / 4)) for k in range(8)]
    i.poly(pts, 'ferro', contraste=.8)
    pts2 = [(32 + 21 * math.cos(math.pi / 8 + k * math.pi / 4), 32 + 21 * math.sin(math.pi / 8 + k * math.pi / 4)) for k in range(8)]
    i.poly(pts2, 'sangue', contraste=1.3)
    i.ret(17, 28, 47, 36, 'osso', modo='cilindro', eixo=(1, 0))
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8
        i.px(32 + 23 * math.cos(a), 32 + 23 * math.sin(a), '#b4bcc8')
    return i


@icone('hammer')
def martelo():
    i = Icone()
    i.barra((10, 56), (40, 24), 4.6, 'madeira', veios=(.7, -.7))
    i.barra((12, 54), (20, 46), 5.6, 'couro')
    i.poly([(28, 16), (44, 4), (58, 18), (44, 30)], 'ferro', contraste=1.1)
    i.poly([(28, 16), (44, 4), (47, 7), (31, 19)], 'aco', nivel=.12)
    i.poly([(44, 30), (58, 18), (60, 21), (47, 33)], 'ferro', nivel=-.2)
    i.barra((34, 22), (40, 28), 6, 'ferro', nivel=-.1)
    for x, y in ((36, 15), (46, 24)):
        i.px(x, y, '#dde3ea')
    return i


@icone('flag')
def bandeira():
    i = Icone()
    i.barra((14, 60), (14, 6), 3.6, 'madeira', veios=(0, 1))
    i.elipse(14, 5, 3, 3, 'ouro')
    i.poly([(16, 9), (34, 11), (52, 8), (58, 12), (50, 20), (57, 30), (40, 30), (26, 33), (16, 31)], 'sangue', contraste=1.3, textura=.05)
    i.poly([(16, 9), (34, 11), (52, 8), (50, 11), (34, 14), (16, 12)], 'sangue', nivel=.15)
    i.poly([(28, 15), (34, 13), (40, 15), (40, 22), (34, 28), (28, 22)], 'ouro')     # brasão
    i.poly([(31, 17), (37, 17), (37, 21), (34, 24), (31, 21)], 'real')
    i.linha((16, 33), (40, 31), '#1f0709', .6)
    return i


# ======================================================================= RECURSOS
@icone('comida')
def comida():
    i = Icone()
    i.elipse(28, 40, 22, 12, 'pao', modo='esfera', textura=.05)
    i.elipse(28, 37, 20, 8, 'pao', nivel=.12, modo='plano')
    for x in (16, 25, 34):
        i.barra((x, 34), (x + 6, 40), 2.2, 'pao', nivel=-.3, modo='plano')
    i.elipse(48, 22, 9, 9, 'sangue')                                    # maçã
    i.barra((48, 14), (50, 9), 2, 'madeira')
    i.poly([(50, 11), (57, 8), (54, 14)], 'verde')
    i.px(45, 18, '#e8a090')
    i.elipse(16, 22, 7, 5, ['#2b1008', '#5a2412', '#8a3c22', '#b05a38', '#d08060'], ang=-.5)   # coxa
    i.barra((10, 16), (16, 22), 3, 'osso'); i.elipse(9, 15, 2.4, 2.4, 'osso')
    return i


@icone('madeira')
def madeira():
    i = Icone()
    tronco(i, 8, 48, 50, 48, 6.5)
    tronco(i, 14, 34, 56, 34, 6.5)
    tronco(i, 4, 20, 40, 22, 6)
    i.poly([(46, 12), (52, 6), (55, 9), (49, 15)], 'aco')                 # machadinha cravada
    i.barra((44, 14), (36, 24), 2.5, 'madeira_clara')
    return i


@icone('pedra')
def pedra():
    i = Icone()
    i.poly([(6, 52), (10, 36), (22, 26), (34, 30), (40, 44), (36, 56), (12, 58)], 'pedra', textura=.18, contraste=1.2)
    i.poly([(30, 54), (36, 34), (48, 22), (58, 30), (60, 50), (52, 58)], 'pedra', textura=.18, nivel=.06)
    i.poly([(18, 30), (26, 12), (38, 8), (46, 20), (40, 30), (28, 32)], 'pedra', textura=.18, nivel=.1)
    i.linha((24, 16), (30, 26), '#19181a', .6); i.linha((44, 36), (50, 46), '#19181a', .6)
    i.linha((14, 40), (20, 46), '#19181a', .5)
    return i


@icone('ouro')
def ouro():
    i = Icone()
    for x, y, r in ((18, 48, 10), (40, 50, 10), (29, 36, 10), (50, 34, 7), (12, 30, 6)):
        i.elipse(x, y, r, r * .62, 'ouro', modo='esfera')
        i.elipse(x, y - r * .1, r * .62, r * .36, 'ouro', nivel=-.12, modo='plano')
        i.px(x - r * .3, y - r * .3, '#fff2b8')
    i.poly([(40, 12), (46, 8), (52, 14), (48, 22), (40, 20)], 'ouro', textura=.1)   # pepita
    for x, y in ((24, 18), (56, 22), (8, 42)):
        i.px(x, y, '#fff2b8'); i.px(x - 1, y, '#efd27a', .6); i.px(x + 1, y, '#efd27a', .6); i.px(x, y - 1, '#efd27a', .6); i.px(x, y + 1, '#efd27a', .6)
    return i


@icone('padlock')
def cadeado():
    i = Icone()
    i.anel(32, 26, 10, 15, 'aco', a0=math.pi, a1=2 * math.pi)
    i.ret(17, 26, 22, 34, 'aco', modo='cilindro', eixo=(0, 1)); i.ret(42, 26, 47, 34, 'aco', modo='cilindro', eixo=(0, 1))
    i.ret(10, 30, 54, 58, 'ouro', contraste=1.1, textura=.04)
    i.ret(10, 30, 54, 34, 'ouro', nivel=.12)
    i.elipse(32, 42, 4.5, 4.5, ['#000000', '#0a0603', '#140b05', '#140b05', '#140b05'], fixo=.4, borda=False, sombra_borda=False)
    i.poly([(30, 44), (34, 44), (35, 52), (29, 52)], ['#000000', '#0a0603', '#140b05', '#140b05', '#140b05'], fixo=.4, borda=False, sombra_borda=False)
    for x, y in ((14, 38), (50, 38), (14, 54), (50, 54)):
        i.px(x, y, '#fff2b8')
    return i


# ======================================================================= PRÉDIOS
def chao(i, x0=4, x1=60, y=54):
    i.poly([(x0, y + 2), (x1, y + 2), (x1 - 3, y + 7), (x0 + 3, y + 7)], 'verde', textura=.15)


@icone('house')
def casa():
    i = Icone()
    chao(i)
    i.ret(41, 8, 48, 22, 'pedra', textura=.15)                           # chaminé atrás
    i.ret(12, 30, 52, 56, 'tecido', nivel=.06, textura=.06)
    for x in (12, 30.5, 49.5):
        i.ret(x, 30, x + 2.5, 56, 'madeira')
    i.ret(12, 41, 52, 43.5, 'madeira')
    i.barra((14, 41), (28, 31), 2, 'madeira'); i.barra((36, 31), (48, 41), 2, 'madeira')
    i.poly([(4, 34), (32, 9), (60, 34), (55, 36), (32, 16), (9, 36)], 'palha', textura=.14, contraste=1.2)
    for k in range(7):
        i.linha((9 + k * 4, 34 - k * 3.6), (8 + k * 4 + 3, 36 - k * 3.6 + 1), '#2f210c', .35)
        i.linha((55 - k * 4, 34 - k * 3.6), (56 - k * 4 - 3, 36 - k * 3.6 + 1), '#2f210c', .35)
    i.ret(17, 45, 26, 56, 'madeira', veios=(0, 1))
    i.px(24, 50, '#c99a35')
    janela_acesa(i, 37, 46, 45, 52)
    i.px(44, 5, '#5d554a', .7); i.px(46, 3, '#5d554a', .5); i.px(43, 2, '#5d554a', .35)
    return i


@icone('lumbercamp')
def serraria():
    i = Icone()
    chao(i)
    tronco(i, 6, 50, 40, 50, 5.5)
    tronco(i, 10, 40, 44, 40, 5.5)
    tronco(i, 6, 30, 30, 31, 5)
    i.elipse(48, 50, 10, 5.5, 'madeira', modo='plano')                   # toco
    i.ret(38, 44, 58, 50, 'madeira', veios=(0, 1))
    i.elipse(48, 44, 10, 4, 'madeira_clara', modo='plano', contraste=.6)
    i.anel(48, 44, 3, 4, 'madeira', nivel=-.1)
    i.barra((46, 42), (38, 16), 3.2, 'madeira_clara', veios=(-.3, -1))     # machado no toco
    i.poly([(34, 12), (44, 8), (48, 18), (40, 22)], 'aco')
    i.linha((35, 13), (40, 21), '#dde3ea', .7)
    return i


@icone('quarry')
def pedreira():
    i = Icone()
    chao(i)
    i.poly([(4, 56), (8, 34), (20, 26), (30, 30), (32, 56)], 'pedra', textura=.18)
    i.ret(26, 38, 46, 54, 'pedra_q', textura=.1, nivel=.08)                  # bloco cortado
    i.poly([(26, 38), (32, 32), (52, 32), (46, 38)], 'pedra_q', nivel=.2, textura=.08)
    i.poly([(46, 38), (52, 32), (52, 48), (46, 54)], 'pedra_q', nivel=-.15, textura=.08)
    i.ret(44, 50, 60, 57, 'pedra_q', textura=.1)
    i.barra((14, 26), (34, 8), 3, 'madeira_clara')                         # picareta
    i.anel(32, 16, 9, 12, 'ferro', a0=-2.6, a1=-.6, modo='cilindro_r')
    return i


@icone('mine')
def mina():
    i = Icone()
    i.poly([(2, 58), (6, 30), (18, 14), (34, 8), (50, 14), (60, 32), (62, 58)], 'pedra', textura=.2, contraste=1.1)
    i.poly([(18, 58), (18, 30), (46, 30), (46, 58)], ['#000000', '#07080a', '#0d0f12', '#14171b', '#1c1f24'], modo='plano', borda=False)
    i.barra((19, 58), (19, 28), 4.5, 'madeira', veios=(0, 1)); i.barra((45, 58), (45, 28), 4.5, 'madeira', veios=(0, 1))
    i.barra((14, 28), (50, 28), 5, 'madeira', veios=(1, 0))
    i.barra((32, 30), (32, 33), 1, 'ferro')
    i.ret(29, 33, 35, 40, 'ferro')                                          # lampião
    i.ret(30.5, 34.5, 33.5, 38.5, JANELA, fixo=1.0, borda=False, sombra_borda=False)
    i.brilho(32, 37, 14, '#ffb347', .6)
    i.poly([(24, 58), (28, 50), (40, 50), (42, 58)], 'ferro', nivel=-.1)    # carrinho
    i.elipse(33, 49, 6, 2.5, 'ouro', modo='plano')
    for x, y in ((10, 40), (54, 44), (14, 22)):
        i.px(x, y, '#efd27a'); i.px(x + 1, y + 1, '#c99a35')
    return i


@icone('tower')
def torre():
    i = Icone()
    chao(i, 12, 52)
    i.poly([(18, 56), (20, 20), (44, 20), (46, 56)], 'pedra', textura=.15, contraste=1.1)
    for y in range(26, 56, 6):
        i.linha((20, y), (44, y), '#2a292b', .45)
        for x in range(22 + (y // 6 % 2) * 4, 44, 8):
            i.linha((x, y), (x, y + 5), '#2a292b', .35)
    i.ret(14, 14, 50, 22, 'pedra', textura=.1, nivel=.08)
    for x in (14, 23, 32, 41):
        i.ret(x, 8, x + 6, 15, 'pedra', textura=.1, nivel=.08)
    i.ret(28.5, 30, 35.5, 40, ['#000000', '#05060a', '#0a0c10', '#0a0c10', '#0a0c10'], fixo=.3, borda=False, sombra_borda=False)  # seteira
    i.ret(27, 46, 37, 56, 'madeira', veios=(0, 1))
    i.barra((46, 4), (46, 22), 2, 'madeira')
    i.poly([(47, 4), (60, 7), (56, 10), (60, 13), (47, 13)], 'sangue')
    return i


@icone('barracks')
def quartel():
    i = Icone()
    chao(i)
    i.ret(8, 30, 56, 56, 'pedra', textura=.15)
    i.poly([(4, 32), (14, 16), (50, 16), (60, 32)], 'telha', textura=.08, contraste=1.2)
    for x in range(8, 58, 6):
        i.linha((x, 31), (x + 6 * ((x - 32) / 26), 18), '#220e0c', .4)
    i.ret(26, 40, 38, 56, 'madeira', veios=(0, 1))
    i.anel(32, 40, 0, 6, 'madeira', a0=math.pi, a1=2 * math.pi)
    # escudo com lanças cruzadas por cima da porta
    i.barra((10, 46), (24, 30), 2, 'madeira_clara'); i.barra((54, 46), (40, 30), 2, 'madeira_clara')
    i.poly([(22, 28), (25, 25), (24, 30)], 'aco'); i.poly([(42, 28), (39, 25), (40, 30)], 'aco')
    janela_acesa(i, 12, 38, 18, 44); janela_acesa(i, 46, 38, 52, 44)
    i.poly([(27, 20), (37, 20), (37, 27), (32, 31), (27, 27)], 'real')
    i.poly([(30.5, 21), (33.5, 21), (33.5, 28), (30.5, 28)], 'ouro')
    return i


@icone('stable')
def estabulo():
    i = Icone()
    chao(i)
    i.ret(8, 30, 56, 56, 'madeira', veios=(1, 0), textura=.06)
    for y in range(34, 56, 5):
        i.linha((8, y), (56, y), '#1e110a', .5)
    i.poly([(4, 32), (32, 12), (60, 32)], 'palha', textura=.14)
    i.ret(20, 38, 44, 56, 'madeira', nivel=-.12)
    i.barra((20, 38), (44, 56), 2, 'madeira_clara'); i.barra((44, 38), (20, 56), 2, 'madeira_clara')
    i.anel(32, 25, 4, 7.5, 'ferro', a0=-math.pi * .15, a1=math.pi * 1.15)    # ferradura no oitão
    for a in (.1, .9, 1.7, 2.5):
        i.px(32 + 5.8 * math.cos(a), 25 + 5.8 * math.sin(a), '#b4bcc8')
    return i


@icone('foundry')
def fundicao():
    i = Icone()
    i.poly([(8, 30), (56, 30), (52, 36), (40, 38), (40, 46), (48, 54), (16, 54), (24, 46), (24, 38), (12, 36)], 'ferro', contraste=1.2)
    i.poly([(8, 30), (56, 30), (54, 33), (10, 33)], 'aco', nivel=.1)
    i.poly([(56, 30), (62, 31), (56, 35)], 'ferro')
    i.ret(14, 54, 50, 59, 'madeira', veios=(1, 0))
    i.elipse(30, 26, 11, 4.5, 'fogo', fixo=.8, borda=False)                   # metal em brasa
    i.elipse(30, 25.5, 7, 2.5, 'fogo', fixo=1.0, borda=False)
    i.brilho(30, 26, 18, '#ff8a2a', .65)
    i.barra((34, 22), (52, 6), 3.4, 'madeira')                               # martelo levantado
    i.poly([(46, 4), (56, 0), (60, 8), (50, 12)], 'ferro')
    for x, y in ((18, 16), (24, 12), (40, 14), (14, 22), (44, 20)):          # fagulhas
        i.px(x, y, '#ffd864'); i.px(x + 1, y + 1, '#ee8a22', .7)
    return i


@icone('windmill')
def moinho():
    i = Icone()
    chao(i, 12, 52)
    i.poly([(20, 56), (24, 26), (40, 26), (44, 56)], 'tecido', textura=.08, nivel=.05)
    i.poly([(20, 28), (32, 16), (44, 28)], 'telha', textura=.08)
    i.ret(28, 44, 36, 56, 'madeira', veios=(0, 1))
    janela_acesa(i, 29, 32, 35, 37)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        x1, y1 = 32 + 26 * math.cos(a), 22 + 26 * math.sin(a)
        i.barra((32, 22), (x1, y1), 2.2, 'madeira')
        px_, py_ = -math.sin(a), math.cos(a)
        mx, my = 32 + 11 * math.cos(a), 22 + 11 * math.sin(a)
        i.poly([(mx, my), (x1, y1), (x1 + px_ * 6, y1 + py_ * 6), (mx + px_ * 6, my + py_ * 6)], 'osso', textura=.05)
        for t in (.45, .65, .85):
            i.linha((32 + 26 * t * math.cos(a), 22 + 26 * t * math.sin(a)), (32 + 26 * t * math.cos(a) + px_ * 6, 22 + 26 * t * math.sin(a) + py_ * 6), '#5a5040', .6)
    i.elipse(32, 22, 3, 3, 'ferro')
    return i


@icone('wheat')
def trigo():
    i = Icone()
    for k, ang in enumerate((-.45, -.22, 0, .22, .45)):
        x0, y0 = 32, 50
        x1, y1 = 32 + math.sin(ang) * 40, 50 - math.cos(ang) * 40
        i.barra((x0, y0), (x1, y1), 1.6, 'palha', nivel=-.1)
        for t in range(6):
            tt = .62 + t * .07
            cx, cy = x0 + (x1 - x0) * tt, y0 + (y1 - y0) * tt
            i.elipse(cx - 2 * math.cos(ang), cy - 2 * math.sin(ang) * 0, 2, 3.2, 'palha', ang=ang - .5)
            i.elipse(cx + 2 * math.cos(ang), cy, 2, 3.2, 'palha', ang=ang + .5, nivel=-.08)
    i.barra((22, 40), (42, 40), 4.2, 'couro')                                 # amarrado
    i.barra((28, 58), (32, 46), 1.8, 'palha'); i.barra((36, 58), (32, 46), 1.8, 'palha')
    return i


@icone('boat')
def barco():
    i = Icone()
    i.poly([(4, 52), (60, 52), (60, 58), (4, 58)], 'agua', textura=.1)
    i.poly([(6, 40), (58, 36), (52, 50), (14, 52)], 'madeira', veios=(1, -.07), contraste=1.2)
    i.poly([(6, 40), (58, 36), (57, 39), (8, 43)], 'ouro', nivel=-.1)
    for x in (18, 28, 38, 48):
        i.px(x, 45 - (x - 18) * .07, '#0b0705'); i.px(x + 1, 45 - (x - 18) * .07, '#0b0705')
    i.barra((24, 40), (24, 6), 2.6, 'madeira'); i.barra((42, 38), (42, 12), 2.2, 'madeira')
    i.poly([(14, 10), (34, 9), (36, 34), (12, 34)], 'osso', textura=.04, contraste=1.1)
    i.poly([(34, 15), (50, 14), (51, 33), (34, 33)], 'osso', textura=.04, nivel=-.06)
    i.poly([(24, 5), (34, 3), (24, 8)], 'real'); i.poly([(42, 11), (49, 9), (42, 14)], 'real')
    i.linha((5, 41), (24, 8), '#3a2a1c', .7); i.linha((58, 37), (42, 13), '#3a2a1c', .7)
    i.linha((8, 55), (16, 55), '#5296a3', .8); i.linha((36, 56), (46, 56), '#5296a3', .8)
    return i


@icone('sheep')
def ovelha():
    i = Icone()
    chao(i)
    for x in (20, 26, 40, 46):
        i.barra((x, 44), (x, 56), 3, ['#0c0a09', '#1a1614', '#2a2420', '#3a332d', '#4a423a'])
    for x, y, r in ((22, 34, 10), (32, 30, 11), (42, 34, 10), (30, 40, 11), (44, 41, 8), (20, 42, 8)):
        i.elipse(x, y, r, r * .85, 'la', textura=.12)
    i.elipse(10, 32, 6.5, 7.5, ['#0e0b0a', '#1e1915', '#2e2620', '#40362e', '#54483d'])   # cabeça escura
    i.elipse(13, 26, 3, 2, 'la', nivel=-.05)
    i.px(8, 31, '#d8c8a0')
    i.elipse(6, 28, 2.5, 1.5, ['#1e1915'] * 5, ang=-.5)
    return i


@icone('palisade')
def palicada():
    i = Icone()
    chao(i)
    for k, x in enumerate(range(6, 58, 9)):
        top = 10 + (k % 2) * 6
        i.poly([(x, 56), (x, top + 6), (x + 4, top), (x + 8, top + 6), (x + 8, 56)], 'madeira', veios=(0, 1), textura=.05, modo='cilindro', eixo=(0, 1))
        i.px(x + 4, top + 1, '#a8784a')
    i.barra((4, 30), (60, 30), 3.5, 'couro'); i.barra((4, 44), (60, 44), 3.5, 'couro')
    return i


@icone('wall')
def muralha():
    i = Icone()
    chao(i)
    i.ret(4, 24, 60, 56, 'pedra', textura=.12)
    for x in (4, 18, 32, 46):
        i.ret(x, 14, x + 10, 25, 'pedra', textura=.12, nivel=.08)
    for y in range(29, 56, 6):
        i.linha((4, y), (60, y), '#19181a', .55)
        for x in range(4 + (y // 6 % 2) * 6, 60, 12):
            i.linha((x, y), (x, y + 5), '#19181a', .5)
    i.ret(26, 42, 38, 56, ['#000000', '#05060a', '#0a0c10', '#0a0c10', '#0a0c10'], fixo=.3, borda=False, sombra_borda=False)
    i.anel(32, 42, 0, 6, ['#000000', '#05060a', '#0a0c10', '#0a0c10', '#0a0c10'], a0=math.pi, a1=2 * math.pi, fixo=.3, borda=False, sombra_borda=False)
    for y in (44, 48, 52):
        i.linha((27, y), (37, y), '#3a3d44', .9)
    return i


@icone('sanctuary')
def santuario():
    i = Icone()
    chao(i)
    i.ret(14, 32, 50, 56, 'pedra', textura=.12, nivel=-.05)
    i.poly([(8, 34), (32, 4), (56, 34)], 'arcano', textura=.08, contraste=1.2)
    i.poly([(32, 4), (56, 34), (50, 34), (32, 12)], 'arcano', nivel=-.15)
    i.ret(26, 40, 38, 56, ['#000000', '#05030a', '#0b0614', '#0b0614', '#0b0614'], fixo=.3, borda=False, sombra_borda=False)
    i.anel(32, 40, 0, 6, ['#000000', '#05030a', '#0b0614', '#0b0614', '#0b0614'], a0=math.pi, a1=2 * math.pi, fixo=.3, borda=False, sombra_borda=False)
    i.elipse(32, 22, 4, 4, ['#3a1a50', '#7a3cc0', '#b07aff', '#d8b8ff', '#f4ecff'], fixo=.9, borda=False)   # runa acesa
    i.brilho(32, 22, 12, '#b07aff', .7)
    i.brilho(32, 48, 10, '#9b6cc4', .45)
    i.ret(14, 30, 18, 56, 'pedra', nivel=.1); i.ret(46, 30, 50, 56, 'pedra', nivel=-.05)
    i.px(32, 2, '#d8b8ff')
    return i


@icone('hall')
def centro():
    i = Icone()
    chao(i, 2, 62)
    i.ret(6, 30, 58, 56, 'pedra', textura=.12)
    i.poly([(2, 32), (12, 18), (52, 18), (62, 32)], 'telha', textura=.08, contraste=1.2)
    i.ret(22, 10, 42, 30, 'pedra', textura=.12, nivel=.06)                   # torre central
    i.poly([(19, 12), (32, 0), (45, 12)], 'telha', textura=.08)
    i.barra((32, 0), (32, -4), 1.6, 'madeira')
    janela_acesa(i, 29, 16, 35, 23)
    i.ret(26, 42, 38, 56, 'madeira', veios=(0, 1))
    i.anel(32, 42, 0, 6, 'madeira', a0=math.pi, a1=2 * math.pi)
    i.ret(25.5, 36, 38.5, 39, 'ouro')
    janela_acesa(i, 11, 38, 17, 45); janela_acesa(i, 47, 38, 53, 45)
    i.poly([(4, 30), (9, 26), (9, 36), (4, 40)], 'real'); i.poly([(60, 30), (55, 26), (55, 36), (60, 40)], 'real')   # estandartes
    return i


# ======================================================================= ATALHOS DA TELA
@icone('crown')
def coroa():
    i = Icone()
    i.poly([(8, 46), (8, 22), (18, 34), (25, 16), (32, 30), (39, 16), (46, 34), (56, 22), (56, 46)], 'ouro', contraste=1.2, textura=.04)
    i.ret(8, 44, 56, 54, 'ouro', modo='cilindro', eixo=(1, 0))
    for x, mat in ((20, 'sangue'), (32, 'real'), (44, 'sangue')):
        i.elipse(x, 49, 3, 3, mat)
    for x, y in ((8, 20), (25, 14), (39, 14), (56, 20)):
        i.elipse(x, y, 2.5, 2.5, 'osso')
    i.elipse(32, 38, 3, 4, 'verde', nivel=.1)
    return i


@icone('castle')
def castelo():
    i = Icone()
    chao(i, 2, 62)
    i.ret(14, 26, 50, 56, 'pedra', textura=.12)
    for x in (14, 22, 30, 38, 46):
        i.ret(x, 21, x + 4, 27, 'pedra', textura=.1)
    for x0 in (4, 46):
        i.ret(x0, 18, x0 + 14, 56, 'pedra', textura=.12, nivel=.06)
        for k in range(3):
            i.ret(x0 + k * 5, 13, x0 + k * 5 + 3.5, 19, 'pedra', nivel=.1)
        i.ret(x0 + 5, 28, x0 + 9, 36, ['#000000', '#05060a', '#0a0c10', '#0a0c10', '#0a0c10'], fixo=.3, borda=False, sombra_borda=False)
    i.ret(26, 40, 38, 56, 'madeira', veios=(0, 1))
    i.anel(32, 40, 0, 6, 'madeira', a0=math.pi, a1=2 * math.pi)
    for y in (44, 48, 52):
        i.linha((27, y), (37, y), '#1e110a', .8)
    i.barra((32, 26), (32, 6), 2, 'madeira')
    i.poly([(33, 6), (46, 9), (42, 12), (46, 15), (33, 15)], 'real')
    return i


@icone('idle')
def ocioso():
    i = Icone()
    busto(i, 24, 34, roupa='real', cabelo='couro', chapeu='palha', esc=1.25)
    for (x, y, s) in ((44, 18, 1.0), (52, 10, .75), (57, 4, .55)):        # "z z z"
        w = 8 * s
        i.poly([(x - w / 2, y - w / 2), (x + w / 2, y - w / 2), (x + w / 2, y - w / 2 + 1.6), (x - w / 2 + 2.2, y + w / 2 - 1.6), (x + w / 2, y + w / 2 - 1.6), (x + w / 2, y + w / 2), (x - w / 2, y + w / 2), (x - w / 2, y + w / 2 - 1.6), (x + w / 2 - 2.2, y - w / 2 + 1.6), (x - w / 2, y - w / 2 + 1.6)], 'osso', fixo=.9, borda=False, sombra_borda=False)
    return i


@icone('villagers')
def aldeoes():
    i = Icone()
    busto(i, 14, 30, roupa='verde', cabelo='couro', esc=.95)
    busto(i, 50, 30, roupa='sangue', cabelo=['#120c08', '#24170e', '#3a2616', '#4e3420', '#64442a'], esc=.95)
    busto(i, 32, 36, roupa='real', cabelo='palha', chapeu='palha', esc=1.15)
    return i


@icone('mark')
def marcar():
    i = Icone()
    for k in range(0, 44, 7):
        for (a, b) in (((8 + k, 8), (12 + k, 8)), ((8 + k, 48), (12 + k, 48)), ((8, 8 + k), (8, 12 + k)), ((48, 8 + k), (48, 12 + k))):
            i.barra(a, b, 2.6, 'osso', modo='plano')
    for x, y in ((8, 8), (48, 8), (8, 48), (48, 48)):
        i.ret(x - 2.5, y - 2.5, x + 2.5, y + 2.5, 'ouro')
    i.poly([(30, 28), (30, 58), (37, 51), (42, 61), (47, 58), (42, 49), (51, 48)], 'ouro', contraste=1.2)   # cursor
    return i


@icone('workers')
def trabalhadores():
    i = Icone()
    i.barra((10, 54), (46, 14), 3.6, 'madeira', veios=(.7, -.7))          # machado
    i.poly([(40, 6), (54, 10), (56, 22), (46, 22)], 'aco')
    i.linha((42, 8), (52, 20), '#dde3ea', .5)
    i.barra((54, 54), (18, 14), 3.6, 'madeira_clara', veios=(-.7, -.7))   # martelo
    i.poly([(10, 10), (22, 4), (28, 14), (16, 20)], 'ferro')
    i.poly([(10, 10), (22, 4), (23, 6), (11, 12)], 'aco', nivel=.1)
    return i


@icone('troops')
def tropas():
    i = Icone()
    for (p0, p1, g0, g1, c0) in (((12, 52), (52, 6), (8, 42), (22, 56), (6, 58)), ((52, 52), (12, 6), (42, 56), (56, 42), (58, 58))):
        i.barra(p0, p1, 4.2, 'aco')
        i.barra(g0, g1, 4, 'ouro')
        i.barra(p0, c0, 4, 'couro')
    i.poly([(16, 20), (48, 20), (48, 38), (42, 48), (32, 56), (22, 48), (16, 38)], 'ferro', contraste=1.1)
    i.poly([(19, 23), (45, 23), (45, 37.5), (39.5, 46), (32, 52), (24.5, 46), (19, 37.5)], 'sangue', contraste=1.3)
    i.poly([(30, 23), (34, 23), (34, 51), (32, 52), (30, 51)], 'ouro')
    i.poly([(19, 31), (45, 31), (45, 35), (19, 35)], 'ouro')
    return i


@icone('chevron')
def seta():
    i = Icone()
    i.poly([(16, 6), (30, 6), (52, 32), (30, 58), (16, 58), (38, 32)], 'ouro', contraste=1.25, textura=.03)
    i.poly([(16, 6), (30, 6), (52, 32), (48, 32), (28, 9), (20, 9)], 'ouro', nivel=.12)
    i.px(46, 32, '#fff2b8')
    return i


ATLAS = {
    'icones-v138.png': (3, ['crown', 'potion', 'castle', 'idle', 'villagers', 'mark', 'workers', 'troops', 'chevron']),
    'predios-v138.png': (4, ["house", "lumbercamp", "quarry", "mine", "tower", "barracks", "stable", "foundry", "windmill", "wheat", "boat", "sheep", "palisade", "wall", "sanctuary", "hall"]),
    'comandos-v138.png': (4, ["sword", "spear", "bow", "javelin", "horse", "knight", "cannon", "catapult", "stop", "hammer", "shield", "flag", "comida", "madeira", "pedra", "ouro"]),
    'cadeado-v138.png': (1, ['padlock']),
}
CEL = 128


def exportar(destino):
    for arq, (col, nomes) in ATLAS.items():
        lin = math.ceil(len(nomes) / col)
        im = Image.new('RGBA', (CEL * col, CEL * lin), (0, 0, 0, 0))
        for k, n in enumerate(nomes):
            c = ICONES[n]().render().resize((CEL, CEL), Image.NEAREST)
            im.paste(c, ((k % col) * CEL, (k // col) * CEL))
        im.save(os.path.join(destino, arq), optimize=True)
        print(arq, im.size)


if __name__ == '__main__':
    if sys.argv[1:] == ['--exportar']:
        exportar(os.path.join(os.path.dirname(__file__), '..', 'sprites', 'ui'))
        sys.exit()
    nomes = sys.argv[1:] or list(ICONES)
    cel = 64 * 4
    sheet = Image.new('RGBA', (cel * min(6, len(nomes)) , cel * math.ceil(len(nomes) / 6)), (30, 26, 22, 255))
    for k, n in enumerate(nomes):
        im = ICONES[n]().render().resize((cel, cel), Image.NEAREST)
        sheet.paste(im, ((k % 6) * cel, (k // 6) * cel), im)
    sheet.save('/tmp/claude-0/s/002773658570/scratchpad/previa-icones.png')
    print('ok', len(nomes))
