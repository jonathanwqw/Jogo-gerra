# Ferramentas comuns da pixel art isométrica dos prédios (estilo das casinhas V60,
# Centro V104 e Quartel V105): projeção 16 x 8 px por tile, altura z/2, contorno escuro.
from PIL import Image, ImageDraw
import random

INK = '#33281f'
STRAW = ['#8c5d31', '#a9773b', '#c2934d', '#dbad62', '#e8c279']
SHINGLE = ['#3e3a36', '#4d4740', '#5b544b', '#6a6156', '#7d7365']
STONE = ('#a39a84', '#7d7666', '#c2b7a2')
PLINTH = ('#8b8068', '#66634f', '#b4a386')
PLASTER = ('#e0c6a0', '#b39a78', '#ebd6ad')
TEAMS = {'jogador': ('#2f4f8f', '#5f86cf', '#e9d48a'), 'rival': ('#8f2f2a', '#cf5f55', '#f0d08a')}


class Iso:
    def __init__(self, W, H, AX, AY, seed, team='jogador'):
        self.W, self.H, self.AX, self.AY = W, H, AX, AY
        self.im = Image.new('RGBA', (W, H)); self.d = ImageDraw.Draw(self.im)
        self.rng = random.Random(seed)
        self.flag, self.flag2, self.gold = TEAMS[team]

    # ---------- base ----------
    def p(self, x, y, z=0): return (round(self.AX + (x - y) * 16), round(self.AY + (x + y) * 8 - z / 2))
    def poly(self, pts, col, outline=None): self.d.polygon([self.p(*q) for q in pts], fill=col, outline=outline)
    def ln(self, pts, col, w=1): self.d.line([self.p(*q) for q in pts], fill=col, width=w)
    def dot(self, x, y, z, col): u, v = self.p(x, y, z); self.d.point((u, v), fill=col)
    @staticmethod
    def fl(side, f, t, z): return (f, t, z) if side else (t, f, z)
    def face(self, side, f, a, b, z0, z1, c, edge=None):
        fl = self.fl; self.poly([fl(side, f, a, z0), fl(side, f, b, z0), fl(side, f, b, z1), fl(side, f, a, z1)], c, edge)
    def block(self, x, y, X, Y, z, Z, colors):
        self.poly([(x, Y, z), (X, Y, z), (X, Y, Z), (x, Y, Z)], colors[0], INK)
        self.poly([(X, y, z), (X, Y, z), (X, Y, Z), (X, y, Z)], colors[1], INK)
        self.poly([(x, y, Z), (X, y, Z), (X, Y, Z), (x, Y, Z)], colors[2], INK)

    # ---------- chão ----------
    def ground(self, n, yard=None, yard_col='#9a8156'):
        self.poly([(.06, .06, 0), (n - .06, .06, 0), (n - .06, n - .06, 0), (.06, n - .06, 0)], '#646749')
        for _ in range(int(14 * n)):
            self.dot(self.rng.uniform(.08, n - .08), self.rng.uniform(.08, n - .08), 0, self.rng.choice(['#8b8e54', '#4e5834', '#6e6445']))
        if yard:
            x, y, X, Y = yard
            self.poly([(x, y, 0), (X, y, 0), (X, Y, 0), (x, Y, 0)], yard_col)
            for _ in range(int(40 * (X - x) * (Y - y))):
                self.dot(self.rng.uniform(x + .05, X - .05), self.rng.uniform(y + .05, Y - .05), 0, self.rng.choice(['#7d6847', '#b39a6a', '#8a7450', '#a58c5f']))

    # ---------- paredes ----------
    def stones(self, side, f, a, b, z0, z1, mortar='#5d574c'):
        rows = max(1, int((z1 - z0) / 5)); fl = self.fl
        for r in range(rows):
            z = z0 + 1 + r * (z1 - z0) / rows
            self.ln([fl(side, f, a + .02, z), fl(side, f, b - .02, z)], mortar)
            t = a + .05 + (.1 if r % 2 else 0)
            while t < b - .05:
                self.ln([fl(side, f, t, z), fl(side, f, t, z + (z1 - z0) / rows - 1)], mortar); t += .2
            for _ in range(4):
                self.dot(*fl(side, f, self.rng.uniform(a + .05, b - .05), z + 2), self.rng.choice(['#b8ad97', '#7b7465', '#a39a86']))
    def corners(self, side, f, ts, z0, n=3):
        for t in ts:
            for k in range(n):
                z = z0 + 2 + k * 8; self.face(side, f, t, t + .14, z, z + 5, '#b5ab95' if k % 2 else '#958c78', INK)
    def timber(self, side, f, a, b, z0, z1, posts):
        fl = self.fl
        for off in posts: self.ln([fl(side, f, off, z0), fl(side, f, off, z1)], '#62452e', 2)
        for z in (z0 + 1, z1 - 1): self.ln([fl(side, f, a, z), fl(side, f, b, z)], '#725035', 2)
        for i in range(len(posts) - 1):
            a_, b_ = posts[i] + .04, posts[i + 1] - .04
            if i % 2 == 0: self.ln([fl(side, f, a_, z0 + 2), fl(side, f, b_, z1 - 2)], '#805b3b')
            else: self.ln([fl(side, f, a_, z1 - 2), fl(side, f, b_, z0 + 2)], '#805b3b')
        for _ in range(int(14 * (b - a))):
            self.dot(*fl(side, f, self.rng.uniform(a + .05, b - .05), self.rng.uniform(z0 + 3, z1 - 3)), self.rng.choice(['#d2b893', '#efdcb6', '#c9ae88']))
    def planks(self, side, f, a, b, z0, z1, col='#8a6340', line='#6b4a2b', step=.1):
        fl = self.fl; self.face(side, f, a, b, z0, z1, col, INK); t = a + step
        while t < b - .01: self.ln([fl(side, f, t, z0 + 1), fl(side, f, t, z1 - 1)], line); t += step
    def window(self, side, f, a, width, z0, h):
        fl = self.fl
        self.face(side, f, a - .05, a + width + .05, z0 - 2, z0 + h + 2, '#68472e', INK)
        self.face(side, f, a, a + width, z0, z0 + h, '#383b31', '#a58c61')
        self.ln([fl(side, f, a + width / 2, z0), fl(side, f, a + width / 2, z0 + h)], '#a58c61')
        self.ln([fl(side, f, a - .06, z0 - 3), fl(side, f, a + width + .06, z0 - 3)], '#4c3524', 2)
    def door(self, side, f, a, b, z0, h, frame='#5c5649', wood='#7c5431'):
        fl = self.fl
        self.face(side, f, a - .07, b + .07, z0, z0 + h + 2, frame, INK)
        self.face(side, f, a, b, z0, z0 + h, wood, INK); t = a + .1
        while t < b: self.ln([fl(side, f, t, z0 + 1), fl(side, f, t, z0 + h - 1)], '#5e3e22'); t += .1
        for z in (z0 + 3, z0 + h - 4): self.ln([fl(side, f, a + .02, z), fl(side, f, b - .02, z)], '#3f3a33', 2)

    # ---------- telhados (cumeeira ao longo de x; oitão no lado direito) ----------
    def roof_x(self, x, X, y, Y, eave, peak, colors=STRAW, kind='palha', gable='#e4cba2', gable_window=True):
        mid = (y + Y) / 2; p = self.p
        self.poly([(x, y, eave), (X, y, eave), (X, mid, peak), (x, mid, peak)], '#8d6a39' if kind == 'palha' else colors[0], INK)
        rface = [(x, mid, peak), (X, mid, peak), (X, Y, eave), (x, Y, eave)]
        self.poly(rface, colors[2], INK)
        def rp(t, s): return p(x + (X - x) * s, mid + (Y - mid) * t, peak + (eave - peak) * t)
        if kind == 'palha': self.thatch(rface, rp, colors)
        else: self.shingles(rface, rp, colors)
        self.ln([(x, mid, peak), (X, mid, peak)], colors[4], 2)
        self.ln([(x, Y, eave), (X, Y, eave)], colors[0], 2)
        self.poly([(X, y, eave), (X, Y, eave), (X, mid, peak)], gable, INK)
        self.ln([(X, mid, eave), (X, mid, peak - 3)], '#62452e', 2)
        if gable_window: self.window(True, X, mid - .16, .32, eave + 6, 8)
        self.ln([(X, y, eave), (X, mid, peak), (X, Y, eave)], '#573923', 2)
        return mid
    def thatch(self, facepts, rp, colors=STRAW, rows=6, strands=56):
        W, H, rng = self.W, self.H, self.rng
        mask = Image.new('1', (W, H)); ImageDraw.Draw(mask).polygon([self.p(*q) for q in facepts], fill=1)
        tex = Image.new('RGBA', (W, H)); td = ImageDraw.Draw(tex)
        for row in range(rows):
            t0 = row / rows; t1 = (row + 1) / rows
            td.polygon([rp(t0, 0), rp(t1, 0), rp(t1, 1), rp(t0, 1)], fill=colors[2 + (row % 2)])
            for i in range(strands):
                s = (i + rng.random() * .8) / strands; end = min(1, t1 + rng.uniform(-.015, .08)); start = t0 + rng.uniform(0, .045)
                td.line([rp(start, s), rp(end, min(1, s + rng.uniform(-.015, .015)))], fill=rng.choice(colors), width=1)
                if rng.random() < .5: td.point(rp(start, s), fill=colors[4])
            if row: td.line([rp(t0, 0), rp(t0, 1)], fill=colors[0], width=1)
        self.im.paste(tex, (0, 0), Image.composite(tex.getchannel('A'), Image.new('L', (W, H)), mask))
        for i in range(30):
            u, v = rp(1, (i + .5) / 30); self.d.point((u, v + 1 + rng.randrange(2)), fill=colors[1])
    def shingles(self, facepts, rp, colors=SHINGLE, rows=7):
        W, H, rng = self.W, self.H, self.rng
        mask = Image.new('1', (W, H)); ImageDraw.Draw(mask).polygon([self.p(*q) for q in facepts], fill=1)
        tex = Image.new('RGBA', (W, H)); td = ImageDraw.Draw(tex)
        for row in range(rows):
            t0 = row / rows; t1 = (row + 1) / rows
            td.polygon([rp(t0, 0), rp(t1, 0), rp(t1, 1), rp(t0, 1)], fill=colors[2 + (row % 2)])
            n = 14; off = .5 / n if row % 2 else 0
            for i in range(n + 1):
                s = min(1, i / n + off)
                td.line([rp(t0, s), rp(t1, s)], fill=colors[0])
                if rng.random() < .35:
                    s2 = min(1, s + .5 / n); td.line([rp(t0 + .2 / rows, s2), rp(t1 - .2 / rows, s2)], fill=rng.choice(colors[1:4]))
            td.line([rp(t1, 0), rp(t1, 1)], fill=colors[0])
            for _ in range(8): td.point(rp(rng.uniform(t0, t1), rng.random()), fill=colors[4])
        self.im.paste(tex, (0, 0), Image.composite(tex.getchannel('A'), Image.new('L', (W, H)), mask))
    def chimney(self, cx, cy, cb, ct, w=.26, cols=('#918675', '#6d685b', '#c2b7a2')):
        self.block(cx, cy, cx + w, cy + w, cb, ct, cols)
        for z in range(int(cb) + 4, int(ct), 5): self.ln([(cx, cy + w, z), (cx + w, cy + w, z), (cx + w, cy, z)], '#625c51')
        self.block(cx - .03, cy - .03, cx + w + .03, cy + w + .03, ct - 1, ct + 2, ('#a49783', '#736b60', '#b9b09d'))
        self.poly([(cx + .03, cy + .03, ct + 2), (cx + w - .03, cy + .03, ct + 2), (cx + w - .03, cy + w - .03, ct + 2), (cx + .03, cy + w - .03, ct + 2)], '#3d3934')

    # ---------- detalhes ----------
    def flagpole(self, x, y, z, h=18):
        u, v = self.p(x, y, z); d = self.d
        d.line((u, v, u, v - h), fill='#3b2a1c'); d.point((u, v - h - 1), fill=self.gold)
        d.polygon([(u + 1, v - h), (u + 12, v - h + 3), (u + 1, v - h + 6)], fill=self.flag, outline=INK)
        d.line((u + 2, v - h + 3, u + 7, v - h + 3), fill=self.flag2)
    def shield(self, side, f, t, z, big=False):
        u, v = self.p(*self.fl(side, f, t, z)); r = 3 if big else 2; d = self.d
        d.polygon([(u - r, v - r - 1), (u + r, v - r - 1), (u + r, v + 1), (u, v + r + 2), (u - r, v + 1)], fill=self.flag, outline=INK)
        d.line((u, v - r, u, v + r), fill=self.gold if big else self.flag2); d.line((u - r + 1, v - 1, u + r - 1, v - 1), fill=self.gold if big else self.flag2)
    def banner(self, side, f, a, b, z0, z1):
        fl = self.fl; m = (a + b) / 2
        self.face(side, f, a, b, z0, z1, self.flag, INK); self.face(side, f, a + .05, b - .05, z0 + 2, z1 - 2, self.flag2)
        self.poly([fl(side, f, a, z0), fl(side, f, m, z0 - 5), fl(side, f, b, z0)], self.flag, INK)
    def torch(self, side, f, t, z):
        u, v = self.p(*self.fl(side, f, t, z)); d = self.d
        d.line((u, v, u, v - 3), fill='#4a3322'); d.point((u, v - 4), fill='#ffcf63'); d.point((u, v - 5), fill='#ff8a3a')
    def barrel(self, x, y):
        u, v = self.p(x, y, 0); d = self.d
        d.rectangle((u - 3, v - 7, u + 3, v - 1), fill='#765333', outline=INK); d.ellipse((u - 3, v - 9, u + 3, v - 5), fill='#aa8450', outline=INK)
        d.line((u - 3, v - 4, u + 3, v - 4), fill='#50524a')
    def crate(self, x, y, s=.2):
        self.block(x, y, x + s, y + s, 0, 7, ('#a77c4a', '#7c5833', '#c69a5e')); self.ln([(x, y + s, 0), (x + s, y + s, 7)], '#6a4a2b')
    def fence_y(self, y, a, b, step=.22, h=6):   # cerca ao longo de x, na linha y
        t = a
        while t <= b + 1e-6: self.ln([(t, y, 0), (t, y, h)], '#6f5232'); t += step
        self.ln([(a, y, h - 1), (b, y, h - 1)], '#8c6a42'); self.ln([(a, y, h - 4), (b, y, h - 4)], '#8c6a42')
    def fence_x(self, x, a, b, step=.22, h=6):   # cerca ao longo de y, na linha x
        t = a
        while t <= b + 1e-6: self.ln([(x, t, 0), (x, t, h)], '#6f5232'); t += step
        self.ln([(x, a, h - 1), (x, b, h - 1)], '#8c6a42'); self.ln([(x, a, h - 4), (x, b, h - 4)], '#8c6a42')
