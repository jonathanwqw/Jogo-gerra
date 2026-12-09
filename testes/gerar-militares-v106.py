# V106: Cavalariça e Fundição em pixel art no estilo das casinhas / Centro V104 / Quartel V105.
# 3 x 3 tiles cada; prédio atrás e pátio na frente. Nativa 112 x 120, desenhada em 2x.
# Cavalariça: baias com portas meia-altura e cavalos espiando, palheiro com feno e roldana,
#   ferradura sobre a porta, piquete com cavalo, bebedouro, fardos de feno e sela na cerca.
# Fundição: pedra e enxaimel escurecido, telhado de telhas escuras, FORNALHA de pedra com
#   boca em brasa e chaminé fumegando, bigorna no toco, BOMBARDA na carreta, pirâmide de
#   balas, monte de carvão e tina de têmpera.
import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pixel_iso import Iso, INK, STRAW, SHINGLE, STONE, PLINTH, PLASTER, TEAMS

ROOT = Path(__file__).resolve().parent.parent / 'sprites'
W, H, AX, AY = 112, 120, 56, 66
BX, BXX, BY, BYY = .32, 2.72, .30, 1.78


HORSE = [  # desenhado pixel a pixel, virado para a esquerda (cabeça à esquerda)
    "   MM             ",
    "  HHMM            ",
    " HHHHMM           ",
    "HeHHHHMM          ",
    "HHH  HHMBBBBBBB   ",
    "NN    HBBBBBBBBBT ",
    "      BBBBBBBBBB T",
    "       BBBBBBBB  T",
    "       L L   L L  ",
    "       L L   L L  ",
    "       K K   K K  ",
]


def horse(g, x, y, coat='#8a5228', dark='#3f2614'):
    u, v = g.p(x, y); col = {'H': coat, 'B': coat, 'L': coat, 'M': dark, 'T': dark, 'N': '#4a2c16', 'e': '#1a120b', 'K': '#2a1e14'}
    h = len(HORSE); w = max(len(r) for r in HORSE); ox, oy = u - w // 2, v - h
    filled = {(i, j) for j, row in enumerate(HORSE) for i, ch in enumerate(row) if ch != ' '}
    for (i, j) in filled:  # contorno escuro, como nos outros sprites
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (i + di, j + dj) not in filled: g.d.point((ox + i + di, oy + j + dj), fill=INK)
    for j, row in enumerate(HORSE):
        for i, ch in enumerate(row):
            if ch != ' ': g.d.point((ox + i, oy + j), fill=col[ch])
    g.d.line((ox + 8, oy + 5, ox + 14, oy + 5), fill='#a86a38')  # brilho no lombo


def stable(team):
    g = Iso(W, H, AX, AY, 6060, team)
    Z0, Z1, Z2, Z3 = 5, 28, 31, 42
    EAVE, PEAK = Z3 + 2, Z3 + 30
    g.ground(3, (.2, 1.9, 2.85, 2.88), '#8f8a52')
    # ---- prédio: base de pedra, baias de madeira ----
    g.block(BX - .06, BY - .06, BXX + .06, BYY + .06, 0, Z0, PLINTH)
    g.block(BX, BY, BXX, BYY, Z0, Z1, ('#94683f', '#6f4c2d', '#b0814f'))
    for side, f, a, b in ((False, BYY, BX, BXX), (True, BXX, BY, BYY)):
        t = a + .09
        while t < b - .02: g.ln([g.fl(side, f, t, Z0 + 1), g.fl(side, f, t, Z1 - 1)], '#7a5332'); t += .09
        for off in ([BX, 1.12, 1.92, BXX] if not side else [BY, (BY + BYY) / 2, BYY]): g.ln([g.fl(side, f, off, Z0), g.fl(side, f, off, Z1)], '#4f3520', 2)
        g.ln([g.fl(side, f, a, Z1 - 1), g.fl(side, f, b, Z1 - 1)], '#5c3e25', 2)
    # três baias com porta meia-altura e cavalo espiando
    coats = ['#9a5e30', '#6b4528', '#c9a066']
    for i, (a, b) in enumerate(((.5, .95), (1.3, 1.75), (2.1, 2.55))):
        g.face(False, BYY, a, b, Z0, Z0 + 20, '#3a2a1c', INK)          # vão escuro
        g.planks(False, BYY, a, b, Z0, Z0 + 10, '#a67a48', '#7d5733', .09)  # meia porta
        g.ln([(a, BYY, Z0 + 2), (b, BYY, Z0 + 9)], '#6b4a2b')
        u, v = g.p((a + b) / 2, BYY, Z0 + 15); c = coats[i]
        g.d.rectangle((u - 3, v - 4, u + 2, v + 4), fill=c, outline=INK)                  # cabeça
        g.d.line((u - 3, v - 5, u - 2, v - 7), fill=INK); g.d.line((u + 1, v - 5, u + 2, v - 7), fill=INK)  # orelhas
        g.d.point((u - 2, v - 1), fill='#1a120b'); g.d.point((u + 1, v - 1), fill='#1a120b')
        g.d.line((u - 2, v + 3, u + 1, v + 3), fill='#2a1e14')                              # focinho
        if i == 1: g.d.line((u - 1, v - 3, u - 1, v + 2), fill='#efe3c8')                    # mancha branca
    # ferradura sobre a baia do meio
    u, v = g.p(1.52, BYY, Z1 - 4); g.d.arc((u - 3, v - 3, u + 3, v + 3), 200, 340, fill='#c9cdd1', width=2)
    g.torch(False, BYY, 1.15, Z0 + 14); g.torch(False, BYY, 1.95, Z0 + 14)
    # janelas do lado direito
    g.window(True, BXX, .62, .3, Z0 + 9, 8); g.window(True, BXX, 1.3, .3, Z0 + 9, 8)
    # ---- palheiro em enxaimel ----
    ua, uxx, uy, uyy = BX - .06, BXX + .06, BY - .06, BYY + .06
    g.block(ua - .02, uy - .02, uxx + .02, uyy + .02, Z1, Z2, ('#6e4d31', '#553b26', '#8a6340'))
    g.block(ua, uy, uxx, uyy, Z2, Z3, PLASTER)
    g.timber(False, uyy, ua, uxx, Z2, Z3, (ua, .9, 1.5, 2.1, uxx))
    g.timber(True, uxx, uy, uyy, Z2, Z3, (uy, (uy + uyy) / 2, uyy))
    g.banner(False, uyy + .02, 1.36, 1.68, Z2 - 3, Z3 - 1)
    mid = g.roof_x(ua - .14, uxx + .16, uy - .14, uyy + .16, EAVE, PEAK, STRAW, 'palha', gable_window=False)
    # porta do palheiro no oitão, com feno saindo e a roldana
    X = uxx + .16
    g.face(True, X, mid - .22, mid + .22, EAVE + 2, EAVE + 16, '#2a1e14', INK)
    for k in range(9): g.dot(X, mid - .2 + k * .05, EAVE + 2 + g.rng.randrange(4), g.rng.choice(STRAW[2:]))
    u, v = g.p(X + .25, mid, PEAK - 6); u0, v0 = g.p(X, mid, PEAK - 6)
    g.d.line((u0, v0, u, v), fill='#4f3520', width=2); g.d.line((u, v, u, v + 12), fill='#c9b48a'); g.d.ellipse((u - 1, v - 1, u + 1, v + 1), fill='#3f3a33')
    g.flagpole(BX + .2, mid, PEAK, 16)
    # ---- piquete ----
    g.fence_y(2.86, .22, 2.72); g.fence_x(2.86, 1.95, 2.86)
    horse(g, 1.62, 2.55)
    # bebedouro
    g.block(2.2, 2.02, 2.72, 2.2, 0, 4, ('#7c5833', '#5e4228', '#9c7244'))
    g.poly([(2.24, 2.05, 4), (2.68, 2.05, 4), (2.68, 2.17, 4), (2.24, 2.17, 4)], '#5f8db0')
    # fardos de feno
    for (x, y, z) in ((.35, 1.98, 0), (.62, 1.98, 0), (.48, 1.98, 5)):
        g.block(x, y, x + .26, y + .2, z, z + 5, ('#d8b45e', '#b48f43', '#e8c97a'))
        g.ln([(x + .13, y + .2, z), (x + .13, y + .2, z + 5)], '#9c7a35')
    # sela sobre a cerca
    u, v = g.p(2.3, 2.86, 6); g.d.polygon([(u - 3, v - 1), (u + 3, v - 1), (u + 2, v + 3), (u - 2, v + 3)], fill='#6b3c1f', outline=INK)
    return g.im


def foundry(team):
    g = Iso(W, H, AX, AY, 7070, team)
    Z0, Z1, Z2, Z3 = 5, 30, 33, 50
    EAVE, PEAK = Z3 + 2, Z3 + 26
    g.ground(3, (.2, 1.9, 2.85, 2.88), '#7d7360')
    # fuligem no chão do pátio
    for _ in range(30): g.dot(g.rng.uniform(.3, 2.8), g.rng.uniform(1.95, 2.85), 0, g.rng.choice(['#4a4640', '#5c564d', '#3a3632']))
    # ---- térreo de pedra ----
    bxx = 2.15
    g.block(BX - .06, BY - .06, bxx + .06, BYY + .06, 0, Z0, PLINTH)
    g.block(BX, BY, bxx, BYY, Z0, Z1, ('#958c78', '#716a5b', '#b5ab95'))
    g.stones(False, BYY, BX, bxx, Z0, Z1); g.stones(True, bxx, BY, BYY, Z0, Z1)
    g.corners(False, BYY, (BX,), Z0)
    g.door(False, BYY, .95, 1.6, Z0, 15, wood='#5e4128')
    g.window(False, BYY, .5, .26, Z0 + 10, 8)
    # escudo da equipe e martelos cruzados sobre a porta
    u, v = g.p(1.27, BYY, Z0 + 21)
    g.d.line((u - 5, v - 4, u + 5, v + 4), fill='#4a3322'); g.d.line((u - 5, v + 4, u + 5, v - 4), fill='#4a3322')
    g.d.rectangle((u - 6, v - 5, u - 4, v - 3), fill='#8a8f94'); g.d.rectangle((u + 4, v - 5, u + 6, v - 3), fill='#8a8f94')
    g.shield(False, BYY, 1.27, Z0 + 21, big=True)
    # ---- andar em enxaimel escurecido ----
    ua, uxx, uy, uyy = BX - .06, bxx + .06, BY - .06, BYY + .06
    SOOT = ('#b9a789', '#93836a', '#c9b796')
    g.block(ua - .02, uy - .02, uxx + .02, uyy + .02, Z1, Z2, ('#5a4029', '#45311f', '#6e4d31'))
    g.block(ua, uy, uxx, uyy, Z2, Z3, SOOT)
    g.timber(False, uyy, ua, uxx, Z2, Z3, (ua, .85, 1.4, uxx))
    g.timber(True, uxx, uy, uyy, Z2, Z3, (uy, (uy + uyy) / 2, uyy))
    g.window(False, uyy, 1.5, .26, Z2 + 6, 8)
    mid = g.roof_x(ua - .14, uxx + .16, uy - .14, uyy + .16, EAVE, PEAK, SHINGLE, 'telha', gable='#b9a789', gable_window=True)
    g.flagpole(BX + .25, mid, PEAK, 16)
    # ---- fornalha de pedra (à direita) ----
    fx, fX, fy, fY = 2.2, 2.8, .55, 1.95
    g.block(fx, fy, fX, fY, 0, 40, ('#8f8574', '#6b6457', '#5f594e'))
    g.stones(False, fY, fx, fX, 2, 40, '#4f4a42'); g.stones(True, fX, fy, fY, 2, 40, '#4f4a42')
    g.block(fx - .04, fy - .04, fX + .04, fY + .04, 40, 44, ('#a49783', '#736b60', '#6d665a'))
    # boca da fornalha em brasa (lado direito)
    m = (fy + fY) / 2
    g.face(True, fX, m - .3, m + .3, 3, 20, '#4f4a42', INK)
    g.face(True, fX, m - .24, m + .24, 4, 16, '#ff9a2e')
    g.face(True, fX, m - .16, m + .16, 4, 11, '#ffd35a')
    g.poly([(fX, m - .3, 20), (fX, m + .3, 20), (fX, m, 26)], '#4f4a42', INK)
    for k in range(6): g.dot(fX, m - .2 + k * .08, 5 + g.rng.randrange(3), '#fff2b0')
    # chaminé alta e fumaça
    g.chimney(2.35, .85, 40, PEAK + 18, w=.34, cols=('#7f7666', '#5f594e', '#9e9584'))
    u, v = g.p(2.52, 1.02, PEAK + 20)
    for k, (dx, dy, r, c) in enumerate(((0, -3, 3, '#9a958e'), (3, -8, 4, '#b4afa7'), (7, -14, 4, '#c9c5bd'), (10, -19, 3, '#dcd8d0'))):
        g.d.ellipse((u + dx - r, v + dy - r, u + dx + r, v + dy + r), fill=c)
    # ---- pátio ----
    # bombarda na carreta
    u, v = g.p(.62, 2.6)
    g.d.polygon([(u - 9, v - 3), (u + 6, v - 7), (u + 7, v - 4), (u - 8, v)], fill='#6e4d31', outline=INK)   # carreta
    g.d.line((u - 9, v - 8, u + 7, v - 13), fill='#2c2f33', width=5)                                       # cano
    g.d.line((u - 9, v - 9, u + 7, v - 14), fill='#555b62')
    for t in (-5, 0, 5): g.d.line((u + t, v - 12 - t * .3, u + t, v - 7 - t * .3), fill='#7a8087')
    g.d.ellipse((u + 6, v - 16, u + 10, v - 11), fill='#1b1d20', outline=INK)
    for wx in (-5, 3):
        g.d.ellipse((u + wx - 3, v - 5, u + wx + 3, v + 1), fill='#8a6340', outline=INK); g.d.point((u + wx, v - 2), fill='#3b2a1c')
    # pirâmide de balas
    u, v = g.p(1.5, 2.66)
    for (dx, dy) in ((-3, 0), (0, 0), (3, 0), (-1.5, -2.5), (1.5, -2.5), (0, -5)):
        g.d.ellipse((u + dx - 2, v + dy - 3, u + dx + 2, v + dy + 1), fill='#2f3236', outline='#16181a'); g.d.point((u + dx - 1, v + dy - 2), fill='#6d737a')
    # bigorna no toco
    u, v = g.p(2.3, 2.38)
    g.d.rectangle((u - 3, v - 6, u + 3, v), fill='#7a5332', outline=INK)
    g.d.polygon([(u - 5, v - 10), (u + 4, v - 10), (u + 6, v - 9), (u + 3, v - 7), (u - 3, v - 7)], fill='#4d5359', outline=INK)
    g.d.line((u - 4, v - 10, u + 4, v - 10), fill='#9aa1a8')
    # monte de carvão e tina de têmpera
    u, v = g.p(1.9, 2.18); g.d.polygon([(u - 6, v), (u - 2, v - 5), (u + 3, v - 4), (u + 6, v)], fill='#26231f', outline='#141210')
    for _ in range(5): g.d.point((u + g.rng.randrange(-4, 4), v - g.rng.randrange(1, 4)), fill='#4a4640')
    g.barrel(2.62, 2.7); u, v = g.p(2.62, 2.7, 0); g.d.ellipse((u - 2, v - 8, u + 2, v - 6), fill='#5f8db0')
    g.fence_y(2.86, .22, .9); g.fence_y(2.86, 1.95, 2.72)
    return g.im


if __name__ == '__main__':
    for name, fn in (('cavalarica', stable), ('fundicao', foundry)):
        (ROOT / name).mkdir(parents=True, exist_ok=True)
        for team in TEAMS:
            fn(team).save(ROOT / name / (name + '-v106' + ('-rival' if team == 'rival' else '') + '.png'), optimize=True)
    print(json.dumps({'W': W, 'H': H, 'AX': AX, 'AY': AY}))
