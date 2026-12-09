# V105: Quartel em pixel art no MESMO estilo do Centro V104 e das casinhas
# (mesma projeção 16 x 8 px por tile, altura z/2, contorno, palha, enxaimel e pedra).
# 3 x 3 tiles: o prédio fica atrás e, na frente, o pátio de treino.
# Detalhes de quartel: portão largo com ferragens, espadas cruzadas e escudo sobre o portão,
# seteiras no térreo, escudos da equipe na parede, tochas, estandarte, mastro com flâmula,
# boneco de treino de palha, suporte de lanças, alvo de arco e flecha, cerca do pátio.
# Saída nativa 112 x 120 (desenhada em 2x no jogo), jogador (azul) e rival (vermelho).
from PIL import Image, ImageDraw
from pathlib import Path
import random, json
ROOT = Path(__file__).resolve().parent.parent / 'sprites' / 'quartel'
ROOT.mkdir(parents=True, exist_ok=True)
W, H = 112, 120
AX, AY = 56, 66
INK = '#33281f'
TEAMS = {'jogador': ('#2f4f8f', '#5f86cf', '#e9d48a'), 'rival': ('#8f2f2a', '#cf5f55', '#f0d08a')}
STRAW = ['#8c5d31', '#a9773b', '#c2934d', '#dbad62', '#e8c279']

# prédio (cumeeira ao longo de x: o oitão fica no lado direito)
BX, BXX, BY, BYY = .32, 2.72, .30, 1.78
Z0, Z1, Z2, Z3 = 5, 30, 33, 54
EAVE, PEAK = Z3 + 2, Z3 + 30


def create(team):
    rng = random.Random(5150)
    flag, flag2, gold = TEAMS[team]
    im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im)
    def p(x, y, z=0): return (round(AX + (x - y) * 16), round(AY + (x + y) * 8 - z / 2))
    def poly(points, col, outline=None): d.polygon([p(*q) for q in points], fill=col, outline=outline)
    def ln(points, col, w=1): d.line([p(*q) for q in points], fill=col, width=w)
    def fl(side, f, t, z): return (f, t, z) if side else (t, f, z)
    def face(side, f, a, b, z0, z1, c, edge=None):
        poly([fl(side, f, a, z0), fl(side, f, b, z0), fl(side, f, b, z1), fl(side, f, a, z1)], c, edge)
    def block(x, y, X, Y, z, Z, colors):
        poly([(x, Y, z), (X, Y, z), (X, Y, Z), (x, Y, Z)], colors[0], INK)
        poly([(X, y, z), (X, Y, z), (X, Y, Z), (X, y, Z)], colors[1], INK)
        poly([(x, y, Z), (X, y, Z), (X, Y, Z), (x, Y, Z)], colors[2], INK)
    def window(side, f, a, width, z0, h):
        face(side, f, a - .05, a + width + .05, z0 - 2, z0 + h + 2, '#68472e', INK)
        face(side, f, a, a + width, z0, z0 + h, '#383b31', '#a58c61')
        ln([fl(side, f, a + width / 2, z0), fl(side, f, a + width / 2, z0 + h)], '#a58c61')
        ln([fl(side, f, a - .06, z0 - 3), fl(side, f, a + width + .06, z0 - 3)], '#4c3524', 2)
    def slit(side, f, t, z0):
        face(side, f, t - .05, t + .05, z0 - 1, z0 + 9, '#7d7666', INK)
        face(side, f, t - .015, t + .015, z0, z0 + 8, '#1f1b16')
    def stones(side, f, a, b, z0, z1):
        rows = int((z1 - z0) / 5)
        for r in range(rows):
            z = z0 + 1 + r * (z1 - z0) / rows
            ln([fl(side, f, a + .02, z), fl(side, f, b - .02, z)], '#5d574c')
            t = a + .05 + (.1 if r % 2 else 0)
            while t < b - .05:
                ln([fl(side, f, t, z), fl(side, f, t, z + (z1 - z0) / rows - 1)], '#5d574c'); t += .2
            for _ in range(4):
                u, v = p(*fl(side, f, rng.uniform(a + .05, b - .05), z + 2)); d.point((u, v), fill=rng.choice(['#b8ad97', '#7b7465', '#a39a86']))
    def thatch(facepts, rp, rows=6, strands=46):
        mask = Image.new('1', (W, H)); ImageDraw.Draw(mask).polygon([p(*q) for q in facepts], fill=1)
        tex = Image.new('RGBA', (W, H)); td = ImageDraw.Draw(tex)
        for row in range(rows):
            t0 = row / rows; t1 = (row + 1) / rows
            td.polygon([rp(t0, 0), rp(t1, 0), rp(t1, 1), rp(t0, 1)], fill=STRAW[2 + (row % 2)])
            for i in range(strands):
                s = (i + rng.random() * .8) / strands; end = min(1, t1 + rng.uniform(-.015, .08)); start = t0 + rng.uniform(0, .045)
                td.line([rp(start, s), rp(end, min(1, s + rng.uniform(-.015, .015)))], fill=rng.choice(STRAW), width=1)
                if rng.random() < .5: td.point(rp(start, s), fill=STRAW[4])
            if row: td.line([rp(t0, 0), rp(t0, 1)], fill=STRAW[0], width=1)
        im.paste(tex, (0, 0), Image.composite(tex.getchannel('A'), Image.new('L', (W, H)), mask))
    def shield(side, f, t, z, big=False):
        u, v = p(*fl(side, f, t, z)); r = 3 if big else 2
        d.polygon([(u - r, v - r - 1), (u + r, v - r - 1), (u + r, v + 1), (u, v + r + 2), (u - r, v + 1)], fill=flag, outline=INK)
        d.line((u, v - r, u, v + r), fill=gold if big else flag2); d.line((u - r + 1, v - 1, u + r - 1, v - 1), fill=gold if big else flag2)
    def torch(side, f, t, z):
        u, v = p(*fl(side, f, t, z)); d.line((u, v, u, v - 3), fill='#4a3322'); d.point((u, v - 4), fill='#ffcf63'); d.point((u, v - 5), fill='#ff8a3a')

    # ---------- chão: terra batida no pátio, grama atrás ----------
    poly([(.06, .06, 0), (2.94, .06, 0), (2.94, 2.94, 0), (.06, 2.94, 0)], '#646749')
    poly([(.2, 1.9, 0), (2.85, 1.9, 0), (2.85, 2.88, 0), (.2, 2.88, 0)], '#9a8156')
    for _ in range(60):
        u, v = p(rng.uniform(.25, 2.8), rng.uniform(1.95, 2.85)); d.point((u, v), fill=rng.choice(['#7d6847', '#b39a6a', '#8a7450', '#a58c5f']))
    for _ in range(30):
        u, v = p(rng.uniform(.08, 2.92), rng.uniform(.08, 1.85)); d.point((u, v), fill=rng.choice(['#8b8e54', '#4e5834', '#6e6445']))

    # ---------- térreo de pedra ----------
    block(BX - .06, BY - .06, BXX + .06, BYY + .06, 0, Z0, ('#8b8068', '#66634f', '#b4a386'))
    block(BX, BY, BXX, BYY, Z0, Z1, ('#a39a84', '#7d7666', '#c2b7a2'))
    stones(False, BYY, BX, BXX, Z0, Z1); stones(True, BXX, BY, BYY, Z0, Z1)
    for side, f, ts in ((False, BYY, (BX, BXX - .14)), (True, BXX, (BY, BYY - .14))):
        for t in ts:
            for k in range(3):
                z = Z0 + 2 + k * 8; face(side, f, t, t + .14, z, z + 5, '#b5ab95' if k % 2 else '#958c78', INK)
    # portão largo (lado esquerdo), tábuas e ferragens
    ga, gb = 1.08, 1.92
    face(False, BYY, ga - .07, gb + .07, Z0, Z0 + 16, '#5c5649', INK)
    face(False, BYY, ga, gb, Z0, Z0 + 14, '#7c5431', INK)
    t = ga + .1
    while t < gb: ln([(t, BYY, Z0 + 1), (t, BYY, Z0 + 13)], '#5e3e22'); t += .1
    ln([((ga + gb) / 2, BYY, Z0), ((ga + gb) / 2, BYY, Z0 + 14)], INK)
    for z in (Z0 + 3, Z0 + 10): ln([(ga + .02, BYY, z), (gb - .02, BYY, z)], '#3f3a33', 2)
    for t in (ga + .08, gb - .08):
        for z in (Z0 + 3, Z0 + 10): u, v = p(t, BYY, z); d.point((u, v), fill='#9a958a')
    # espadas cruzadas e escudo sobre o portão
    mz = Z0 + 20; mu, mv = p((ga + gb) / 2, BYY, mz)
    d.line((mu - 5, mv - 4, mu + 5, mv + 4), fill='#d7d9dc'); d.line((mu - 5, mv + 4, mu + 5, mv - 4), fill='#d7d9dc')
    d.point((mu - 4, mv + 4), fill='#6b4a2b'); d.point((mu + 4, mv + 4), fill='#6b4a2b')
    shield(False, BYY, (ga + gb) / 2, mz, big=True)
    # seteiras, escudos e tochas no térreo
    for t in (.62, 2.35): slit(False, BYY, t, Z0 + 8)
    for t in (.75, 1.3): slit(True, BXX, t, Z0 + 8)
    shield(False, BYY, .9, Z0 + 18); shield(False, BYY, 2.12, Z0 + 18)
    torch(False, BYY, ga - .14, Z0 + 12); torch(False, BYY, gb + .14, Z0 + 12)

    # ---------- viga e andar de cima em enxaimel ----------
    ua, uxx, uy, uyy = BX - .08, BXX + .08, BY - .08, BYY + .08
    block(ua - .02, uy - .02, uxx + .02, uyy + .02, Z1, Z2, ('#6e4d31', '#553b26', '#8a6340'))
    block(ua, uy, uxx, uyy, Z2, Z3, ('#e0c6a0', '#b39a78', '#ebd6ad'))
    for side, f, a, b, posts in ((False, uyy, ua, uxx, (ua, .95, 1.5, 2.05, uxx)), (True, uxx, uy, uyy, (uy, (uy + uyy) / 2, uyy))):
        for off in posts: ln([fl(side, f, off, Z2), fl(side, f, off, Z3)], '#62452e', 2)
        for z in (Z2 + 1, Z3 - 1): ln([fl(side, f, a, z), fl(side, f, b, z)], '#725035', 2)
        for i in range(len(posts) - 1):
            a_, b_ = posts[i] + .04, posts[i + 1] - .04
            if i % 2 == 0: ln([fl(side, f, a_, Z2 + 2), fl(side, f, b_, Z3 - 2)], '#805b3b')
            else: ln([fl(side, f, a_, Z3 - 2), fl(side, f, b_, Z2 + 2)], '#805b3b')
        for _ in range(26):
            u, v = p(*fl(side, f, rng.uniform(a + .05, b - .05), rng.uniform(Z2 + 3, Z3 - 3))); d.point((u, v), fill=rng.choice(['#d2b893', '#efdcb6', '#c9ae88']))
    window(False, uyy, .52, .3, Z2 + 8, 9); window(False, uyy, 2.22, .3, Z2 + 8, 9)
    window(True, uxx, .72, .3, Z2 + 8, 9)
    # estandarte comprido entre as janelas de cima (lado esquerdo)
    face(False, uyy + .02, 1.3, 1.7, Z2 - 6, Z3 - 2, flag, INK)
    face(False, uyy + .02, 1.35, 1.65, Z2 - 4, Z3 - 4, flag2)
    poly([(1.3, uyy + .02, Z2 - 6), (1.5, uyy + .02, Z2 - 11), (1.7, uyy + .02, Z2 - 6)], flag, INK)
    u, v = p(1.5, uyy + .02, Z2 + 9); d.line((u - 2, v - 2, u + 2, v + 2), fill=gold); d.line((u - 2, v + 2, u + 2, v - 2), fill=gold)

    # ---------- telhado de palha, cumeeira ao longo de x ----------
    x, X, y, Y = ua - .14, uxx + .16, uy - .14, uyy + .16
    mid = (y + Y) / 2
    poly([(x, y, EAVE), (X, y, EAVE), (X, mid, PEAK), (x, mid, PEAK)], '#8d6a39', INK)  # água de trás
    rface = [(x, mid, PEAK), (X, mid, PEAK), (X, Y, EAVE), (x, Y, EAVE)]
    poly(rface, STRAW[2], INK)
    def rp(t, s): return p(x + (X - x) * s, mid + (Y - mid) * t, PEAK + (EAVE - PEAK) * t)
    thatch(rface, rp, rows=6, strands=56)
    ln([(x, mid, PEAK), (X, mid, PEAK)], STRAW[4], 2)
    ln([(x, Y, EAVE), (X, Y, EAVE)], STRAW[0], 2)
    for i in range(30):
        u, v = rp(1, (i + .5) / 30); d.point((u, v + 1 + rng.randrange(2)), fill=STRAW[1])
    # oitão do lado direito, em enxaimel, com janelinha
    poly([(X, y, EAVE), (X, Y, EAVE), (X, mid, PEAK)], '#e4cba2', INK)
    ln([(X, mid, EAVE), (X, mid, PEAK - 3)], '#62452e', 2)
    ln([(X, y + .3, EAVE), (X, mid, EAVE + 16)], '#805b3b'); ln([(X, Y - .3, EAVE), (X, mid, EAVE + 16)], '#805b3b')
    window(True, X, mid - .16, .32, EAVE + 6, 8)
    ln([(X, y, EAVE), (X, mid, PEAK), (X, Y, EAVE)], '#573923', 2)
    # mastro com flâmula na ponta da cumeeira
    u, v = p(X - .1, mid, PEAK); d.line((u, v, u, v - 18), fill='#3b2a1c'); d.point((u, v - 19), fill=gold)
    d.polygon([(u + 1, v - 18), (u + 12, v - 15), (u + 1, v - 12)], fill=flag, outline=INK)
    d.line((u + 2, v - 15, u + 7, v - 15), fill=flag2)
    # chaminé de pedra (fumaça do refeitório)
    cx, cy = .7, .62; cb, ct = PEAK - 14, PEAK + 9
    block(cx, cy, cx + .26, cy + .26, cb, ct, ('#918675', '#6d685b', '#c2b7a2'))
    for z in range(cb + 4, ct, 5): ln([(cx, cy + .26, z), (cx + .26, cy + .26, z), (cx + .26, cy, z)], '#625c51')
    block(cx - .03, cy - .03, cx + .29, cy + .29, ct - 1, ct + 2, ('#a49783', '#736b60', '#b9b09d'))
    poly([(cx + .03, cy + .03, ct + 2), (cx + .23, cy + .03, ct + 2), (cx + .23, cy + .23, ct + 2), (cx + .03, cy + .23, ct + 2)], '#3d3934')

    # ---------- pátio de treino ----------
    # cerca baixa na borda do pátio
    for i in range(12):
        t = .25 + i * .22; ln([(t, 2.86, 0), (t, 2.86, 6)], '#6f5232')
    ln([(.22, 2.86, 5), (1.0, 2.86, 5)], '#8c6a42'); ln([(1.75, 2.86, 5), (2.72, 2.86, 5)], '#8c6a42')
    for i in range(4):
        t = 2.0 + i * .26; ln([(2.86, t, 0), (2.86, t, 6)], '#6f5232')
    ln([(2.86, 1.95, 5), (2.86, 2.86, 5)], '#8c6a42')
    # boneco de treino de palha
    u, v = p(.42, 2.62)
    d.line((u, v, u, v - 16), fill='#5e3e22', width=2)
    d.line((u - 6, v - 11, u + 6, v - 11), fill='#5e3e22', width=2)
    d.ellipse((u - 4, v - 14, u + 4, v - 4), fill='#d7b56b', outline=INK)
    d.line((u - 3, v - 9, u + 3, v - 9), fill='#9c7a3e'); d.line((u - 3, v - 6, u + 3, v - 6), fill='#9c7a3e')
    d.ellipse((u - 3, v - 20, u + 3, v - 14), fill='#e2c27c', outline=INK)
    d.point((u - 1, v - 17), fill=INK); d.point((u + 1, v - 17), fill=INK)
    d.line((u - 3, v - 21, u + 3, v - 21), fill='#7b5b3a')
    # suporte de lanças com escudo
    ra, rb, ry = .62, 1.02, 2.12
    for t in (ra, rb): ln([(t, ry, 0), (t, ry, 14)], '#5e3e22', 2)
    ln([(ra, ry, 12), (rb, ry, 12)], '#6e4d31', 2)
    for k in range(3):
        t = ra + .1 + k * .12; ln([(t, ry + .08, 0), (t - .04, ry, 22)], '#8a6340')
        u, v = p(t - .04, ry, 22); d.point((u, v - 1), fill='#dfe3e6'); d.point((u, v - 2), fill='#c3c8cc')
    shield(False, ry + .1, ra + .05, 6)
    # alvo de arco e flecha
    u, v = p(2.62, 2.42)
    d.line((u - 4, v, u - 1, v - 12), fill='#5e3e22'); d.line((u + 4, v, u + 1, v - 12), fill='#5e3e22')
    d.ellipse((u - 6, v - 18, u + 6, v - 6), fill='#efe3c2', outline=INK)
    d.ellipse((u - 4, v - 16, u + 4, v - 8), fill='#b8392f'); d.ellipse((u - 2, v - 14, u + 2, v - 10), fill='#efe3c2'); d.point((u, v - 12), fill='#b8392f')
    d.line((u + 1, v - 13, u + 6, v - 16), fill='#4a3322'); d.point((u + 6, v - 17), fill='#e9e4d8')
    d.line((u - 2, v - 10, u - 7, v - 7), fill='#4a3322'); d.point((u - 7, v - 8), fill='#e9e4d8')
    # barril e caixotes encostados
    u, v = p(2.78, 2.0)
    d.rectangle((u - 3, v - 7, u + 3, v - 1), fill='#765333', outline=INK); d.ellipse((u - 3, v - 9, u + 3, v - 5), fill='#aa8450', outline=INK)
    block(.3, 1.92, .52, 2.12, 0, 7, ('#a77c4a', '#7c5833', '#c69a5e'))
    return im


if __name__ == '__main__':
    for team in TEAMS:
        create(team).save(ROOT / ('quartel-v105' + ('-rival' if team == 'rival' else '') + '.png'), optimize=True)
    print(json.dumps({'W': W, 'H': H, 'AX': AX, 'AY': AY, 'EAVE': EAVE, 'PEAK': PEAK}))
