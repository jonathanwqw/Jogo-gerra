# V107: Torre dos arqueiros em pixel art no estilo das casinhas / Centro / Quartel.
# Mesmo modelo aprovado na V71 (torre de vigia de madeira): sapatas de pedra, quatro
# pilares com travas em X, plataforma de tábuas com parapeito, escada encostada e
# estandartes da equipe. A plataforma fica na altura do arqueiro (z = 86), que o jogo
# desenha por cima, animado. 2 x 2 tiles; nativa 96 x 96, desenhada em 2x.
import sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pixel_iso import Iso, INK, TEAMS

ROOT = Path(__file__).resolve().parent.parent / 'sprites' / 'torre'
W, H, AX, AY = 96, 96, 48, 56
FLOOR = 86                       # topo da plataforma (onde o arqueiro pisa)
WOOD = ('#b0773f', '#8a5a2e', '#c98d4f')
DARK = ('#8a5a2e', '#6b4322', '#a36a36')
RAIL = 100


def create(team):
    g = Iso(W, H, AX, AY, 7171, team)
    a, b, s = .24, 1.56, .2                 # pilares: cantos a..b, espessura s
    # chão
    g.poly([(.1, .1, 0), (1.9, .1, 0), (1.9, 1.9, 0), (.1, 1.9, 0)], '#646749')
    for _ in range(26): g.dot(g.rng.uniform(.12, 1.88), g.rng.uniform(.12, 1.88), 0, g.rng.choice(['#8b8e54', '#4e5834', '#6e6445', '#9a9a7c']))
    def footing(x, y):
        g.block(x - .07, y - .07, x + s + .07, y + s + .07, 0, 9, ('#a39a84', '#7d7666', '#c2b7a2'))
        g.ln([(x - .07, y + s + .07, 4), (x + s + .07, y + s + .07, 4), (x + s + .07, y - .07, 4)], '#6b665a')
    def post(x, y):
        g.block(x, y, x + s, y + s, 9, FLOOR - 5, WOOD)
        for z in range(14, FLOOR - 8, 9): g.dot(x + s, y + s / 2, z, '#7a4c26')       # veios
    def tuft(x, y):
        u, v = g.p(x, y)
        for k in range(4): g.d.line((u - 2 + k, v, u - 2 + k + g.rng.choice((-1, 0, 1)), v - 2 - g.rng.randrange(2)), fill=g.rng.choice(['#59763b', '#84914d', '#36502c']))
    # trás primeiro (x + y crescente)
    for (x, y) in ((a, a), (b, a), (a, b)): footing(x, y); post(x, y)
    # travas em X nas faces de trás (vistas por entre os pilares)
    for z0, z1 in ((12, 48), (48, FLOOR - 6)):
        g.ln([(a + s, a + s / 2, z0), (b, a + s / 2, z1)], '#7a4c26', 2); g.ln([(a + s, a + s / 2, z1), (b, a + s / 2, z0)], '#7a4c26', 2)
        g.ln([(a + s / 2, a + s, z0), (a + s / 2, b, z1)], '#7a4c26', 2); g.ln([(a + s / 2, a + s, z1), (a + s / 2, b, z0)], '#7a4c26', 2)
    footing(b, b); post(b, b)
    # travas em X e vigas nas faces da frente
    F = b + s
    for z0, z1 in ((12, 48), (48, FLOOR - 6)):
        g.ln([(a + s, F - .02, z0), (b, F - .02, z1)], DARK[0], 2); g.ln([(a + s, F - .02, z1), (b, F - .02, z0)], DARK[0], 2)
        g.ln([(F - .02, a + s, z0), (F - .02, b, z1)], DARK[0], 2); g.ln([(F - .02, a + s, z1), (F - .02, b, z0)], DARK[0], 2)
    for z in (48, 12):
        g.block(a, F - .08, F, F, z - 2, z + 2, DARK); g.block(F - .08, a, F, F, z - 2, z + 2, DARK)
        for t in (a + .1, F - .1): g.dot(t, F, z, '#3b2a1c')                      # cravos
    # vigas sob a plataforma e a plataforma de tábuas
    g.block(.14, .14, 1.86, 1.86, FLOOR - 6, FLOOR - 3, DARK)
    g.block(.06, .06, 1.94, 1.94, FLOOR - 3, FLOOR, WOOD)
    for k in range(1, 9):
        t = .06 + k * .21
        g.ln([(t, .1, FLOOR), (t, 1.9, FLOOR)], '#a06b37')
        g.ln([(t, 1.94, FLOOR - 3), (t, 1.94, FLOOR)], '#8a5a2e')
    # mãos-francesas (escoras) sob a borda da plataforma
    for t in (a + .1, F - .12):
        g.ln([(t, F, FLOOR - 16), (t, 1.94, FLOOR - 4)], DARK[0], 2); g.ln([(F, t, FLOOR - 16), (1.94, t, FLOOR - 4)], DARK[0], 2)
    # parapeito: de trás
    def rail_back():
        for t in (.1, .6, 1.1, 1.6):
            g.block(t, .08, t + .1, .18, FLOOR, RAIL, WOOD); g.block(.08, t, .18, t + .1, FLOOR, RAIL, WOOD)
        g.block(.06, .06, 1.94, .16, RAIL - 2, RAIL + 1, WOOD); g.block(.06, .06, .16, 1.94, RAIL - 2, RAIL + 1, WOOD)
        g.ln([(.1, .12, FLOOR + 6), (1.9, .12, FLOOR + 6)], '#8a5a2e'); g.ln([(.12, .1, FLOOR + 6), (.12, 1.9, FLOOR + 6)], '#8a5a2e')
    rail_back()
    # parapeito: da frente (barras e corrimão), com pilaretes nos cantos
    for t in (.3, .55, .8, 1.05, 1.3, 1.55):
        g.ln([(t, 1.9, FLOOR), (t, 1.9, RAIL - 2)], '#8a5a2e', 2); g.ln([(1.9, t, FLOOR), (1.9, t, RAIL - 2)], '#8a5a2e', 2)
    g.block(.06, 1.84, 1.94, 1.94, RAIL - 2, RAIL + 1, WOOD); g.block(1.84, .06, 1.94, 1.94, RAIL - 2, RAIL + 1, WOOD)
    for (x, y) in ((.04, 1.8), (1.8, .04), (1.8, 1.8)):
        g.block(x, y, x + .16, y + .16, FLOOR, RAIL + 5, WOOD)
        g.block(x - .02, y - .02, x + .18, y + .18, RAIL + 5, RAIL + 7, DARK)
    # estandartes da equipe pendurados da borda da plataforma
    def pennant(side, t):
        f = 1.95
        g.face(side, f, t - .12, t + .12, FLOOR - 22, FLOOR - 3, g.flag, INK)
        g.face(side, f, t - .08, t + .08, FLOOR - 19, FLOOR - 5, g.flag2)
        g.poly([g.fl(side, f, t - .12, FLOOR - 22), g.fl(side, f, t, FLOOR - 27), g.fl(side, f, t + .12, FLOOR - 22)], g.flag, INK)
        g.dot(*g.fl(side, f, t, FLOOR - 12), g.gold)
    pennant(False, .3); pennant(True, .45); pennant(True, 1.55)
    # estandarte grande com o brasão (frente esquerda, ao centro)
    g.face(False, 1.96, 1.1, 1.48, FLOOR - 26, FLOOR - 3, g.flag, INK)
    g.face(False, 1.96, 1.14, 1.44, FLOOR - 23, FLOOR - 5, g.flag2)
    g.poly([(1.1, 1.96, FLOOR - 26), (1.29, 1.96, FLOOR - 32), (1.48, 1.96, FLOOR - 26)], g.flag, INK)
    u, v = g.p(1.29, 1.96, FLOOR - 14)
    g.d.line((u - 3, v - 3, u + 3, v + 3), fill=g.gold); g.d.line((u - 3, v + 3, u + 3, v - 3), fill=g.gold)  # flechas cruzadas
    g.d.point((u - 3, v - 4), fill='#e9e4d8'); g.d.point((u + 3, v - 4), fill='#e9e4d8')
    # escada encostada (frente esquerda)
    x0, x1 = .56, .82
    for x in (x0, x1): g.ln([(x, 2.12, 0), (x, 1.96, FLOOR)], '#c98d4f', 2)
    for k in range(1, 12):
        z = k * FLOOR / 12; yy = 2.12 - .16 * k / 12
        g.ln([(x0, yy, z), (x1, yy, z)], '#8a5a2e')
    for x, y in ((.18, 1.95), (1.92, .4), (.5, 1.98), (1.95, 1.2)): tuft(x, y)
    for x, y in ((.12, 1.6), (1.6, 1.98)): g.dot(x, y, 0, '#9a9488')
    return g.im


if __name__ == '__main__':
    for team in TEAMS:
        create(team).save(ROOT / ('torre-v107' + ('-rival' if team == 'rival' else '') + '.png'), optimize=True)
    print(json.dumps({'W': W, 'H': H, 'AX': AX, 'AY': AY, 'FLOOR': FLOOR}))
