# V111: Madeireira, Pedreira e Mina em pixel art, no estilo das casinhas e dos prédios V104-V107.
# 2 x 2 tiles cada; nativa 96 x 100 (desenhada em 2x), versões jogador (azul) e rival (vermelho).
import sys, json, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pixel_iso import Iso, INK, STRAW, SHINGLE, TEAMS

ROOT = Path(__file__).resolve().parent.parent / 'sprites' / 'postos'
ROOT.mkdir(parents=True, exist_ok=True)
W, H, AX, AY = 96, 100, 48, 60
WOOD = ('#a8763f', '#7f5530', '#c4925a')
DARKW = ('#7a5332', '#5a3c24', '#94683f')
ROCK = ['#4e4a44', '#6a645a', '#857d70', '#a09684', '#bdb3a0']
GOLD = ['#8a5a12', '#c48a1c', '#f0c23a', '#ffe680']


def ground(g, col, specks):
    g.poly([(.06, .06, 0), (1.94, .06, 0), (1.94, 1.94, 0), (.06, 1.94, 0)], col)
    for _ in range(70): g.dot(g.rng.uniform(.1, 1.9), g.rng.uniform(.1, 1.9), 0, g.rng.choice(specks))


def post(g, x, y, z0, z1, s=.1, cols=WOOD):
    g.block(x, y, x + s, y + s, z0, z1, cols)


def rock(g, x, y, z, r, seed=0, shade=ROCK):
    """pedra irregular: polígono em tela com luz no alto-esquerda"""
    u, v = g.p(x, y, z); rr = g.rng
    pts = []
    for k in range(9):
        a = k / 9 * 6.283 + rr.uniform(-.2, .2); rad = r * rr.uniform(.8, 1.08)
        pts.append((u + math.cos(a) * rad, v + math.sin(a) * rad * .72))
    g.d.polygon(pts, fill=shade[2], outline=INK)
    # luz e sombra
    for _ in range(int(r * r * 1.4)):
        a = rr.random() * 6.283; d = rr.random() ** .7 * r * .8
        px, py = u + math.cos(a) * d, v + math.sin(a) * d * .7
        k = 3 if (math.cos(a) < -.2 and math.sin(a) < .2) else 1 if (math.cos(a) > .3 or math.sin(a) > .4) else 2
        if rr.random() < .45: g.d.point((round(px), round(py)), fill=shade[k])
    g.d.point((round(u - r * .35), round(v - r * .35)), fill=shade[4]); g.d.point((round(u - r * .2), round(v - r * .45)), fill=shade[4])


def log_end(g, side, f, t, z, r=2):
    u, v = g.p(*g.fl(side, f, t, z))
    g.d.ellipse((u - r, v - r, u + r, v + r), fill='#d9b27a', outline='#5e4126'); g.d.point((u, v), fill='#a8834e')


# ---------------------------------------------------------------- MADEIREIRA
def lumber(team):
    g = Iso(W, H, AX, AY, 1111, team)
    ground(g, '#7d7a4c', ['#c9a46a', '#a67d4a', '#e0c48c', '#5f6a3a', '#8b8e54'])
    for _ in range(30): g.dot(g.rng.uniform(.3, 1.8), g.rng.uniform(1.2, 1.9), 0, g.rng.choice(['#e0c48c', '#c9a46a']))  # serragem
    # galpão aberto: paredes do fundo (vistas por dentro), postes e telhado de palha
    x0, x1, y0, y1, h = .2, 1.35, .2, 1.1, 24
    g.poly([(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], '#6e5a3c')         # chão de terra do galpão
    g.planks(False, y0, x0, x1, 0, h, '#8a6340', '#6b4a2b', .12)         # parede do fundo (face +y)
    g.planks(True, x0, y0, y1, 0, h, '#7a5536', '#5e4128', .12)          # parede do fundo (face +x)
    # lenha rachada empilhada encostada na parede do fundo
    for k in range(9):
        t = x0 + .1 + k * .11
        g.block(t, y0 + .04, t + .1, y0 + .3, 0, 6 + (k % 3) * 2, ('#a8763f', '#7f5530', '#d9b27a'))
    for (x, y) in ((x0, y1), (x1, y0), (x1, y1)): post(g, x - .05, y - .05, 0, h + 2)
    g.ln([(x0, y1, h), (x1, y1, h)], DARKW[0], 2); g.ln([(x1, y0, h), (x1, y1, h)], DARKW[0], 2)
    mid = g.roof_x(x0 - .14, x1 + .16, y0 - .14, y1 + .18, h + 2, h + 20, STRAW, 'palha', gable='#c9a476', gable_window=False)
    g.ln([(x1 + .16, mid, h + 2), (x1 + .16, mid, h + 17)], '#62452e', 2)
    # pilha de toras do lado de fora (direita)
    for row, n in ((0, 3), (1, 2), (2, 1)):
        for k in range(n):
            t = .5 + k * .28 + row * .14; z = 3 + row * 5
            g.ln([(1.62, t, z), (1.92, t, z)], '#6e4a2a', 4); g.ln([(1.62, t, z + 1.5), (1.92, t, z + 1.5)], '#8a6238', 1)
            log_end(g, True, 1.92, t, z, 2)
    # lenha rachada empilhada (frente à esquerda)
    for row, n in ((0, 4), (1, 3), (2, 1)):
        for k in range(n):
            x = .3 + k * .14 + row * .07; z = row * 3
            g.block(x, 1.52, x + .12, 1.78, z, z + 3, ('#c4925a', '#8a6238', '#e0b97e'))
            g.dot(x + .06, 1.78, z + 1.5, '#7f5530')
    # toco com machado
    u, v = g.p(1.55, 1.82, 0)
    g.d.rectangle((u - 4, v - 5, u + 3, v), fill='#7a5332', outline=INK); g.d.ellipse((u - 4, v - 7, u + 3, v - 3), fill='#d9b27a', outline=INK)
    g.d.line((u - 1, v - 6, u + 4, v - 13), fill='#6b4a2b'); g.d.polygon([(u + 3, v - 15), (u + 6, v - 13), (u + 4, v - 11)], fill='#c8ccd0', outline=INK)
    g.flagpole(x0 - .05, y1 - .05, h + 2, 14)
    return g.im


# ---------------------------------------------------------------- PEDREIRA
def quarry(team):
    g = Iso(W, H, AX, AY, 2222, team)
    ground(g, '#8a8572', ['#a39a86', '#6e685c', '#c2b8a2', '#7b7465', '#5f6a3a'])
    # rocha bruta (afloramento) no fundo à direita, com marcas de corte
    for (x, y, z, r) in ((1.55, .45, 10, 9), (1.2, .35, 6, 8), (1.75, .85, 5, 8), (1.35, .75, 14, 7), (1.6, .55, 22, 6)):
        rock(g, x, y, z, r)
    for (x, y, z) in ((1.3, .62, 12), (1.6, .78, 9)):
        u, v = g.p(x, y, z); g.d.line((u - 3, v, u + 3, v), fill='#4e4a44'); g.d.line((u - 2, v + 2, u + 2, v + 2), fill='#bdb3a0')
    # galpão de tábuas com telhado escuro (fundo à esquerda)
    x0, x1, y0, y1, h = .18, .95, .18, 1.0, 20
    g.planks(False, y0, x0, x1, 0, h, '#7a5536', '#5e4128', .12)
    g.planks(True, x0, y0, y1, 0, h, '#6b4a2f', '#523822', .12)
    # ferramentas penduradas (picareta, marreta) na parede do fundo
    u, v = g.p(.5, y0, 14); g.d.line((u, v - 6, u, v + 3), fill='#6b4a2b'); g.d.line((u - 3, v - 6, u + 3, v - 5), fill='#9aa1a8')
    u, v = g.p(.75, y0, 14); g.d.line((u, v - 6, u, v + 3), fill='#6b4a2b'); g.d.rectangle((u - 2, v - 8, u + 2, v - 6), fill='#5d6268')
    for (x, y) in ((x0, y1), (x1, y0), (x1, y1)): post(g, x - .05, y - .05, 0, h + 2, .1, DARKW)
    g.roof_x(x0 - .12, x1 + .14, y0 - .12, y1 + .16, h + 2, h + 16, SHINGLE, 'telha', gable='#8a7458', gable_window=False)
    # blocos lapidados empilhados (frente à esquerda)
    for (x, y, z) in ((.22, 1.3, 0), (.52, 1.3, 0), (.22, 1.58, 0), (.52, 1.58, 0), (.37, 1.42, 7)):
        g.block(x, y, x + .26, y + .24, z, z + 7, ('#b5a88e', '#8f846f', '#cdbf a3'.replace(' ', '')))
        g.ln([(x + .02, y + .24, z + 3), (x + .24, y + .24, z + 3)], '#9e927a')
    # bancada do canteiro com um bloco sendo lapidado, marreta e cinzel
    g.block(1.05, 1.3, 1.45, 1.55, 0, 9, ('#8a6340', '#6b4a2b', '#a8784a'))
    for (x, y) in ((1.07, 1.53), (1.42, 1.53)): g.ln([(x, y, 0), (x, y, 9)], '#4f3520', 2)
    g.block(1.13, 1.33, 1.37, 1.52, 9, 16, ('#bcae94', '#968a74', '#d6cab0'))
    for k in range(4): g.dot(1.14 + k * .06, 1.52, 12, '#7d7262')                       # marcas do cinzel
    u, v = g.p(1.4, 1.5, 16); g.d.line((u, v, u + 5, v - 5), fill='#6b4a2b'); g.d.rectangle((u + 4, v - 8, u + 8, v - 5), fill='#5d6268', outline=INK)
    for _ in range(14): g.dot(g.rng.uniform(1.0, 1.6), g.rng.uniform(1.55, 1.75), 0, g.rng.choice(['#c9c0ac', '#ddd5c2']))  # lascas
    # carrinho de mão com pedras
    u, v = g.p(1.65, 1.78, 0)
    g.d.polygon([(u - 7, v - 7), (u + 3, v - 7), (u + 1, v - 2), (u - 6, v - 2)], fill='#7a5332', outline=INK)
    g.d.ellipse((u + 2, v - 4, u + 6, v), fill='#5e4128', outline=INK); g.d.line((u - 7, v - 6, u - 11, v - 3), fill='#5e4128')
    for dx in (-5, -2, 1): g.d.ellipse((u + dx - 1, v - 10, u + dx + 2, v - 7), fill='#a39a86', outline='#4e4a44')
    g.flagpole(x0 - .05, y1 - .05, h + 2, 14)
    return g.im


# ---------------------------------------------------------------- MINA
def mine(team):
    g = Iso(W, H, AX, AY, 3333, team)
    ground(g, '#7a7560', ['#8a8470', '#5f5a4c', '#a39a86', '#5f6a3a', '#c48a1c'])
    # encosta de pedra (fundo), com grama no alto
    for (x, y, z, r) in ((.45, .35, 6, 10), (1.0, .3, 8, 11), (1.55, .4, 6, 10), (1.7, .85, 4, 9), (.3, .8, 4, 8),
                         (.7, .45, 20, 10), (1.3, .45, 22, 10), (1.0, .55, 34, 9), (.55, .6, 30, 7), (1.5, .6, 30, 7)):
        rock(g, x, y, z, r)
    for (x, y, z) in ((1.0, .5, 42), (.6, .55, 36), (1.45, .55, 36)):
        u, v = g.p(x, y, z)
        for k in range(5): g.d.line((u - 3 + k, v, u - 3 + k + g.rng.choice((-1, 0, 1)), v - 2), fill=g.rng.choice(['#59763b', '#84914d']))
    # boca do túnel, escorada com madeira (face da frente, y = 1.05)
    f, a, b, h = 1.05, .62, 1.18, 22
    g.face(False, f, a - .06, b + .06, 0, h + 4, '#5a5448', INK)
    g.face(False, f, a, b, 0, h, '#120d09')                                   # escuro do túnel
    g.face(False, f, a + .06, b - .06, 0, h - 4, '#1e1610')
    post(g, a - .06, f - .02, 0, h + 3, .1, DARKW); post(g, b - .04, f - .02, 0, h + 3, .1, DARKW)
    g.block(a - .12, f - .04, b + .12, f + .1, h, h + 4, DARKW)               # viga de cima
    # trilhos saindo do túnel
    for k in range(7):
        t = f + .08 + k * .13; g.ln([(a + .08, t, 0), (b - .08, t, 0)], '#6b4a2b', 2)
    for xx in (a + .15, b - .15): g.ln([(xx, f + .02, 1), (xx, 1.95, 1)], '#8a8f94')
    # vagonete cheio de ouro
    cx, cy = (a + b) / 2, 1.5
    g.block(cx - .2, cy - .12, cx + .2, cy + .14, 3, 11, ('#8a6340', '#6b4a2b', '#4a3220'))
    for z in (5, 9): g.ln([(cx - .2, cy + .14, z), (cx + .2, cy + .14, z), (cx + .2, cy - .12, z)], '#8a8f94')
    for dx in (-.12, .12):
        u, v = g.p(cx + dx, cy + .14, 2); g.d.ellipse((u - 2, v - 2, u + 2, v + 2), fill='#2f3236', outline=INK)
    for _ in range(22):
        u, v = g.p(cx + g.rng.uniform(-.17, .17), cy + g.rng.uniform(-.09, .11), 12 + g.rng.uniform(0, 3))
        g.d.point((u, v), fill=g.rng.choice(GOLD[1:]))
    # monte de pepitas e picareta (frente à direita)
    u, v = g.p(1.6, 1.62, 0)
    g.d.polygon([(u - 7, v), (u - 3, v - 5), (u + 3, v - 6), (u + 7, v)], fill=GOLD[1], outline=GOLD[0])
    for _ in range(9): g.d.point((u + g.rng.randint(-5, 5), v - g.rng.randint(1, 5)), fill=g.rng.choice(GOLD[2:]))
    u, v = g.p(1.35, 1.85, 0); g.d.line((u - 6, v - 1, u + 4, v - 6), fill='#6b4a2b'); g.d.line((u + 1, v - 9, u + 6, v - 3), fill='#9aa1a8')
    # lanterna num poste
    post(g, 1.42, 1.08, 0, 26, .08, DARKW)
    u, v = g.p(1.46, 1.12, 26); g.d.line((u, v, u + 4, v), fill='#5a3c24')
    g.d.rectangle((u + 3, v + 1, u + 6, v + 5), fill='#ffd27a', outline=INK)
    # escoras de madeira na encosta
    for (x, y) in ((.3, 1.0), (1.85, 1.0)): post(g, x, y, 0, 12, .08, DARKW)
    g.flagpole(1.0, .55, 46, 12)
    return g.im


if __name__ == '__main__':
    for name, fn in (('madeireira', lumber), ('pedreira', quarry), ('mina', mine)):
        for team in TEAMS:
            fn(team).save(ROOT / (name + '-v111' + ('-rival' if team == 'rival' else '') + '.png'), optimize=True)
    print(json.dumps({'W': W, 'H': H, 'AX': AX, 'AY': AY}))
