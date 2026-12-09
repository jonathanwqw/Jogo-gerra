# V134: árvores da Ilha da Enseada — maiores, mais coloridas e vibrantes (pixel art).
# Tipos: carvalho, pinheiro, outono, cerejeira florida e palmeira; 2 variações de cada.
# Saída: sprites/ilha/arvores-v134.png — células 48 x 64 (nativa, desenhada em 2x no jogo),
# âncora (24, 58) = pé da árvore no centro do tile. Ordem: tipo*2 + variação.
from PIL import Image, ImageDraw
from pathlib import Path
import random, math, json

ROOT = Path(__file__).resolve().parent.parent / 'sprites' / 'ilha'
ROOT.mkdir(parents=True, exist_ok=True)
CW, CH, AX, AY = 48, 64, 24, 58
OUT = '#14210e'
TRUNK = ('#6e4320', '#4a2c14', '#9a6030')
PAL = {
    'carvalho': ['#1f5a1c', '#2e7d26', '#3fa52f', '#5cc93a', '#8ee34d', '#c8f56a'],
    'pinheiro': ['#0f4a3a', '#16634b', '#1f8a5c', '#2bb16f', '#55d68a', '#a6f0b4'],
    'outono':   ['#7a2a10', '#b0401a', '#e0621f', '#ff8f2e', '#ffbf47', '#ffe57a'],
    'cerejeira': ['#8a2a5a', '#c04a86', '#e874ad', '#ff9bc8', '#ffc4e0', '#fff0f7'],
    'palmeira': ['#1d5a22', '#2a8030', '#3fae3c', '#62d24a', '#9ff060', '#dfff9a'],
}


def blob(d, rng, circles, pal, extra=None):
    mask = Image.new('L', (CW, CH)); md = ImageDraw.Draw(mask)
    for cx, cy, r in circles: md.ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    px = mask.load()
    top = min(c[1] - c[2] for c in circles); bot = max(c[1] + c[2] for c in circles)
    left = min(c[0] - c[2] for c in circles); right = max(c[0] + c[2] for c in circles)
    pts = []
    for y in range(CH):
        for x in range(CW):
            if px[x, y] < 128: continue
            if any(not (0 <= x + dx < CW and 0 <= y + dy < CH) or px[x + dx, y + dy] < 128 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                d.point((x, y), fill=OUT); continue
            t = ((y - top) / max(1, bot - top)) * .6 + ((x - left) / max(1, right - left)) * .4
            local = 1.0
            for cx, cy, r in circles:
                dd = math.hypot(x - cx, y - cy) / r
                if dd < 1: local = min(local, dd * .55 + ((y - cy) / r) * .45 + .25)
            k = 4.7 - t * 3.0 - local * 1.3 + rng.uniform(-.45, .45)
            k = max(1, min(5, int(round(k)))); pts.append((x, y, k)); d.point((x, y), fill=pal[k])
    for _ in range(int(len(pts) * .07)):
        x, y, k = rng.choice(pts)
        if k >= 3: d.point((x, y), fill=pal[min(5, k + 1)])
    return pts


def trunk(d, h, w=5, lean=0):
    for i in range(h):
        y = AY - i; off = round(lean * (i / max(1, h)) ** 1.5); x0 = AX - w // 2 + off
        d.line((x0, y, x0 + w - 1, y), fill=TRUNK[0]); d.point((x0, y), fill=TRUNK[2]); d.point((x0 + w - 1, y), fill=TRUNK[1])
        d.point((x0 - 1, y), fill=OUT); d.point((x0 + w, y), fill=OUT)
    d.line((AX - w // 2 - 2, AY, AX + w // 2 + 2, AY), fill=TRUNK[1])


def carvalho(v):
    rng = random.Random(10 + v); im = Image.new('RGBA', (CW, CH)); d = ImageDraw.Draw(im)
    trunk(d, 22, 5)
    s = 1 if v == 0 else .9
    blob(d, rng, [(24, 26, 15 * s), (12, 31, 10 * s), (36, 31, 10 * s), (17, 18, 10 * s), (31, 17, 10 * s), (24, 36, 10 * s)], PAL['carvalho'])
    for _ in range(5):  # frutinhas vermelhas
        x, y = rng.randint(12, 36), rng.randint(16, 38)
        if im.getpixel((x, y))[3] and im.getpixel((x, y))[:3] != (20, 33, 14): d.point((x, y), fill='#ff4a3a'); d.point((x + 1, y), fill='#ff8a6a')
    return im


def pinheiro(v):
    rng = random.Random(20 + v); im = Image.new('RGBA', (CW, CH)); d = ImageDraw.Draw(im); pal = PAL['pinheiro']
    trunk(d, 14, 4)
    tiers = [(6, 10), (13, 14), (21, 17), (30, 20)] if v == 0 else [(8, 9), (15, 13), (24, 16), (33, 19)]
    for i, (top, half) in enumerate(tiers):
        bottom = top + 14
        pts = [(AX, top), (AX + half, bottom), (AX - half, bottom)]
        d.polygon(pts, fill=pal[3], outline=OUT)
        for y in range(top + 1, bottom):
            w = int(half * (y - top) / 14)
            for x in range(AX + 1, AX + w): d.point((x, y), fill=pal[2] if rng.random() < .8 else pal[1])
            for x in range(AX - w + 1, AX):
                if rng.random() < .25: d.point((x, y), fill=pal[4])
        for x in range(AX - half + 1, AX + half, 2): d.point((x, bottom), fill=pal[1]); d.point((x + 1, bottom + 1), fill=OUT)
        d.point((AX, top), fill=pal[5])
    for _ in range(4):  # pinhas
        x, y = rng.randint(14, 34), rng.randint(20, 44)
        if im.getpixel((x, y))[3] and im.getpixel((x, y))[:3] != (20, 33, 14): d.point((x, y), fill='#8a5a2a'); d.point((x, y + 1), fill='#5a3a18')
    return im


def outono(v):
    rng = random.Random(30 + v); im = Image.new('RGBA', (CW, CH)); d = ImageDraw.Draw(im)
    trunk(d, 22, 5)
    blob(d, rng, [(24, 25, 14), (13, 30, 10), (35, 29, 10), (20, 17, 10), (30, 18, 9), (24, 35, 9)] if v == 0 else
         [(23, 24, 13), (14, 31, 10), (34, 31, 11), (24, 15, 10), (24, 36, 9)], PAL['outono'])
    for _ in range(6): d.point((rng.randint(10, 38), rng.randint(46, 58)), fill=rng.choice(['#ff8f2e', '#ffbf47', '#e0621f']))  # folhas no chão
    return im


def cerejeira(v):
    rng = random.Random(40 + v); im = Image.new('RGBA', (CW, CH)); d = ImageDraw.Draw(im)
    trunk(d, 24, 4, lean=3 if v else -3)
    pts = blob(d, rng, [(24, 24, 13), (14, 28, 9), (34, 27, 9), (20, 16, 9), (30, 17, 8)] if v == 0 else
               [(25, 23, 12), (15, 27, 9), (34, 29, 9), (24, 14, 9), (25, 33, 8)], PAL['cerejeira'])
    for _ in range(14):
        x, y, k = rng.choice(pts)
        if k >= 2: d.point((x, y), fill='#ffffff')
    for _ in range(8): d.point((rng.randint(10, 38), rng.randint(48, 58)), fill=rng.choice(['#ff9bc8', '#ffc4e0']))  # pétalas no chão
    return im


def palmeira(v):
    rng = random.Random(50 + v); im = Image.new('RGBA', (CW, CH)); d = ImageDraw.Draw(im); pal = PAL['palmeira']
    lean = 4 if v == 0 else -4; h = 36
    for i in range(h):  # tronco curvo em anéis
        y = AY - i; off = round(lean * (i / h) ** 1.6); x0 = AX - 2 + off
        d.line((x0, y, x0 + 3, y), fill=TRUNK[2] if i % 4 == 0 else TRUNK[0]); d.point((x0 + 3, y), fill=TRUNK[1])
    tx, ty = AX + lean + 1, AY - h
    fronds = [(-172, 18), (-140, 17), (-108, 13), (-72, 13), (-40, 17), (-8, 18), (196, 14), (-22, 11)]
    for ang, L in fronds:
        a = math.radians(ang); pts = []
        for k in range(L):
            x = tx + math.cos(a) * k; y = ty + math.sin(a) * k * .75 + k * k * .05   # cai na ponta
            pts.append((x, y))
        for i in range(1, len(pts)):                       # nervura
            d.line([pts[i - 1], pts[i]], fill=pal[2], width=2 if i < L * .6 else 1)
        for i in range(2, len(pts), 2):                    # folíolos pendendo
            x, y = pts[i]; w = 3 if i < L * .7 else 2
            d.line([(x, y), (x - w * .4, y + w)], fill=pal[3]); d.line([(x, y), (x + w * .4, y + w)], fill=pal[4] if i % 4 == 0 else pal[3])
    for dx, dy in ((-2, 2), (2, 2), (0, 4)): d.ellipse((tx + dx - 2, ty + dy - 1, tx + dx + 1, ty + dy + 2), fill='#8a5420')  # cocos
    a = im.load(); filled = {(x, y) for y in range(CH) for x in range(CW) if a[x, y][3] > 0}
    for (x, y) in list(filled):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = (x + dx, y + dy)
            if q not in filled and 0 <= q[0] < CW and 0 <= q[1] < CH: a[q] = (20, 33, 14, 255)
    return im


if __name__ == '__main__':
    tipos = [carvalho, pinheiro, outono, cerejeira, palmeira]
    atlas = Image.new('RGBA', (CW * 2, CH * len(tipos)))
    for t, fn in enumerate(tipos):
        for v in range(2): atlas.alpha_composite(fn(v), (v * CW, t * CH))
    atlas.save(ROOT / 'arvores-v134.png', optimize=True)
    print(json.dumps({'cell': [CW, CH], 'anchor': [AX, AY], 'tipos': [f.__name__ for f in tipos], 'variacoes': 2}))
