# V108: peças dos BOSQUES em pixel art (estilo das casinhas / prédios V104-V107).
# Cada árvore do bosque tem 3 estados de desgaste (cheia, desbastada, rala) e o toco.
# Espécies: carvalho verde, carvalho escuro, pinheiro, pinheiro azulado, carvalho de outono.
# Saída: sprites/floresta/pecas.png — grade de células 44 x 60 (nativa, desenhada em 2x);
# linha = espécie, coluna = estado (0 cheia, 1 desbastada, 2 rala); última linha: tocos.
# Âncora de cada célula: (22, 52) = centro do tile no chão.
from PIL import Image, ImageDraw
from pathlib import Path
import random, math, json

ROOT = Path(__file__).resolve().parent.parent / 'sprites' / 'floresta'
ROOT.mkdir(parents=True, exist_ok=True)
CW, CH, AX, AY = 44, 60, 22, 52
OUT = '#0a1a07'
TRUNK = ('#6b4a2b', '#4a3220', '#8a6340')
SPECIES = [  # cores tiradas das árvores soltas do jogo, para os bosques combinarem com elas
    ('carvalho', ['#13310b', '#214812', '#326219', '#477d1f', '#659a2b', '#92b947']),
    ('carvalho-escuro', ['#0f2a0c', '#1b3f13', '#2a5619', '#3c6e22', '#558a2c', '#7aa83e']),
    ('pinheiro', ['#0a240c', '#0d2e0f', '#164221', '#235926', '#3b752d', '#5a8f3e']),
    ('pinheiro-azul', ['#10261f', '#173a2c', '#1f4d39', '#2a6146', '#3c7856', '#5c9670']),
    ('outono', ['#4a2a14', '#7a3e14', '#b0601c', '#d98226', '#eea53a', '#f7cb5c']),
]


def blob(d, rng, circles, pal, density=1.0, holes=0):
    """copa: união de círculos com luz do alto-esquerda, contorno escuro e textura de folhas."""
    mask = Image.new('L', (CW, CH)); md = ImageDraw.Draw(mask)
    for cx, cy, r in circles: md.ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    for _ in range(holes):  # falhas na copa (desgaste)
        cx, cy, r = rng.choice(circles); a = rng.random() * 6.28; rr = r * rng.uniform(.3, .8)
        hx, hy = cx + math.cos(a) * rr, cy + math.sin(a) * rr; s = rng.randint(2, 4)
        md.ellipse((hx - s, hy - s, hx + s, hy + s), fill=0)
    px = mask.load(); top = min(c[1] - c[2] for c in circles); bot = max(c[1] + c[2] for c in circles)
    left = min(c[0] - c[2] for c in circles); right = max(c[0] + c[2] for c in circles)
    pts = []
    for y in range(CH):
        for x in range(CW):
            if px[x, y] < 128: continue
            edge = any(not (0 <= x + dx < CW and 0 <= y + dy < CH) or px[x + dx, y + dy] < 128 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            if edge: d.point((x, y), fill=OUT); continue
            # luz: alto-esquerda claro, baixo-direita escuro
            t = ((y - top) / max(1, bot - top)) * .65 + ((x - left) / max(1, right - left)) * .35
            # sombra própria de cada "bola" de folhas
            local = 1.0
            for cx, cy, r in circles:
                dd = math.hypot(x - cx, y - cy) / r
                if dd < 1: local = min(local, dd * .6 + ((y - cy) / r) * .4 + .3)
            v = 4.4 - t * 3.2 - local * 1.2 + rng.uniform(-.55, .55)
            pts.append((x, y, max(1, min(5, int(round(v))))))
    for x, y, k in pts: d.point((x, y), fill=pal[k])
    # tufos claros (textura de folhas)
    for _ in range(int(len(pts) * .06 * density)):
        x, y, k = rng.choice(pts)
        if k >= 3: d.point((x, y), fill=pal[min(5, k + 1)])
    # sombra inferior da copa
    for x, y, k in pts:
        if (x, y + 1) not in {(a, b) for a, b, _ in pts[:0]} and px[x, min(CH - 1, y + 2)] < 128 and rng.random() < .7:
            d.point((x, y), fill=pal[1])


def trunk(d, h, w=4, lean=0):
    x0 = AX - w // 2
    for i in range(h):
        y = AY - i; off = round(lean * i / max(1, h))
        d.line((x0 + off, y, x0 + off + w - 1, y), fill=TRUNK[0])
        d.point((x0 + off + w - 1, y), fill=TRUNK[1]); d.point((x0 + off, y), fill=TRUNK[2])
    d.line((x0 - 1, AY, x0 + w, AY), fill=TRUNK[1])  # raízes
    d.point((x0 - 2, AY), fill=TRUNK[1]); d.point((x0 + w + 1, AY), fill=TRUNK[1])


def branches(d, rng, ends):
    for (x, y) in ends: d.line((AX, AY - 16, x, y), fill=TRUNK[1])


def oak(state, pal, seed):
    rng = random.Random(seed)
    im = Image.new('RGBA', (CW, CH)); d = ImageDraw.Draw(im)
    if state == 0:
        trunk(d, 18, 4)
        blob(d, rng, [(22, 24, 12), (13, 30, 8), (31, 30, 8), (17, 18, 8), (27, 17, 8), (22, 33, 8)], pal)
    elif state == 1:
        trunk(d, 20, 4)
        branches(d, rng, [(11, 30), (33, 29), (16, 26), (28, 26)])
        blob(d, rng, [(22, 22, 8), (15, 25, 6), (29, 24, 6), (22, 16, 6)], pal, .8)
    else:
        trunk(d, 22, 3)
        branches(d, rng, [(11, 24), (33, 22), (19, 12), (27, 14), (15, 18)])
        for cx, cy in ((12, 24), (31, 22), (21, 15)):
            blob(d, rng, [(cx, cy, 4), (cx + 2, cy + 2, 3)], pal, .6)
    return im


def pine(state, pal, seed):
    rng = random.Random(seed)
    im = Image.new('RGBA', (CW, CH)); d = ImageDraw.Draw(im)
    tiers = {0: [(8, 11), (15, 13), (23, 15), (31, 17)], 1: [(13, 9), (20, 11), (28, 13)], 2: [(22, 6), (30, 8)]}[state]
    trunk(d, 14 if state < 2 else 22, 3 if state < 2 else 2)
    base = AY - (8 if state < 2 else 16)
    for i, (top, half) in enumerate(tiers):
        bottom = base - (len(tiers) - 1 - i) * (7 if state == 0 else 8)
        apex = bottom - (bottom - (top + 4)) if i == 0 else bottom - 13
        pts = [(AX, apex), (AX + half, bottom), (AX - half, bottom)]
        d.polygon(pts, fill=pal[3], outline=OUT)
        # lado direito na sombra, borda de baixo serrilhada, brilhos à esquerda
        for y in range(apex + 1, bottom):
            frac = (y - apex) / max(1, bottom - apex); w = int(half * frac)
            for x in range(AX + 1, AX + w): d.point((x, y), fill=pal[2] if rng.random() < .85 else pal[1])
            for x in range(AX - w + 1, AX):
                if rng.random() < .18: d.point((x, y), fill=pal[4])
        for x in range(AX - half + 1, AX + half, 2): d.point((x, bottom), fill=pal[1]); d.point((x + 1, bottom + 1), fill=OUT if rng.random() < .5 else pal[1])
        d.point((AX, apex), fill=pal[5])
        if state == 1 and rng.random() < .8:  # galhos falhados
            hx = AX + rng.choice((-1, 1)) * rng.randint(2, max(3, half - 3)); hy = bottom - rng.randint(2, 5)
            d.point((hx, hy), fill=TRUNK[1]); d.point((hx + 1, hy), fill=TRUNK[1])
    return im


def stump(v):
    rng = random.Random(900 + v)
    im = Image.new('RGBA', (CW, CH)); d = ImageDraw.Draw(im)
    d.ellipse((AX - 6, AY - 3, AX + 6, AY + 2), fill='#3b4a2a')                       # sombra
    d.rectangle((AX - 4, AY - 6, AX + 3, AY), fill=TRUNK[0], outline=OUT)
    d.ellipse((AX - 4, AY - 8, AX + 3, AY - 4), fill='#c9a46a', outline=OUT)
    d.point((AX - 1, AY - 6), fill='#8a6340'); d.point((AX, AY - 6), fill='#a67d4a')
    for _ in range(5 + v * 2):  # lascas e serragem
        d.point((AX + rng.randint(-9, 9), AY + rng.randint(-1, 3)), fill=rng.choice(['#c9a46a', '#a67d4a', '#e0c48c']))
    if v: d.line((AX + 4, AY - 1, AX + 9, AY - 3), fill=TRUNK[0]); d.point((AX + 9, AY - 4), fill='#3d5e2e')
    return im


if __name__ == '__main__':
    rows = len(SPECIES) + 1
    atlas = Image.new('RGBA', (CW * 3, CH * rows))
    for r, (name, pal) in enumerate(SPECIES):
        for s in range(3):
            piece = pine(s, pal, r * 10 + s) if name.startswith('pinheiro') else oak(s, pal, r * 10 + s)
            atlas.alpha_composite(piece, (s * CW, r * CH))
    for v in range(2): atlas.alpha_composite(stump(v), (v * CW, len(SPECIES) * CH))
    atlas.save(ROOT / 'pecas.png', optimize=True)
    print(json.dumps({'cell': [CW, CH], 'anchor': [AX, AY], 'especies': [n for n, _ in SPECIES], 'tocos': 2}))
