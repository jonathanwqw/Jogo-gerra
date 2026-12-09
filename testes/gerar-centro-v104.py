# V104: Centro (casa principal) em pixel art no MESMO estilo das casinhas (gerar-casas-v60.py):
# mesma projeção (16 x 8 px por tile, altura z/2), mesmo contorno, palha, enxaimel e janelas.
# Maior (4 x 4 tiles) e com DOIS ANDARES: térreo de pedra, andar de cima em enxaimel
# avançando sobre o térreo, telhado de palha com água lateral, chaminé, sineira e bandeira.
# Saída nativa 160 x 140 (desenhada em 2x no jogo), versões jogador (azul) e rival (vermelha).
from PIL import Image, ImageDraw
from pathlib import Path
import random, json
ROOT = Path(__file__).resolve().parent.parent / 'sprites' / 'centro'
W, H = 160, 140
AX, AY = 80, 68           # tile (0,0) do centro neste ponto da imagem
INK = '#33281f'
TEAMS = {'jogador': ('#2f4f8f', '#5f86cf', '#e9d48a'), 'rival': ('#8f2f2a', '#cf5f55', '#f0d08a')}

# geometria (também usada pelo jogo para as luzes das janelas à noite)
A, B = .42, 3.58              # paredes do térreo
UA, UB = .30, 3.70            # andar de cima (avança sobre o térreo)
Z0, Z1, Z2, Z3 = 6, 38, 42, 74  # base, topo do térreo, viga, topo do andar
EAVE, PEAK = Z3 + 3, Z3 + 50


def create(team):
    rng = random.Random(4242)
    flag, flag2, gold = TEAMS[team]
    im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im)
    def p(x, y, z=0): return (round(AX + (x - y) * 16), round(AY + (x + y) * 8 - z / 2))
    def poly(points, col, outline=None): d.polygon([p(*q) for q in points], fill=col, outline=outline)
    def ln(points, col, w=1): d.line([p(*q) for q in points], fill=col, width=w)
    def face(side, f, a, b, z0, z1, c, edge=None):
        pts = [(f, a, z0), (f, b, z0), (f, b, z1), (f, a, z1)] if side else [(a, f, z0), (b, f, z0), (b, f, z1), (a, f, z1)]
        poly(pts, c, edge)
    def fl(side, f, t, z): return (f, t, z) if side else (t, f, z)
    def block(x, y, X, Y, z, Z, colors):
        poly([(x, Y, z), (X, Y, z), (X, Y, Z), (x, Y, Z)], colors[0], INK)
        poly([(X, y, z), (X, Y, z), (X, Y, Z), (X, y, Z)], colors[1], INK)
        poly([(x, y, Z), (X, y, Z), (X, Y, Z), (x, Y, Z)], colors[2], INK)
    def window(side, f, a, width, z0, h, shutters=False):
        face(side, f, a - .055, a + width + .055, z0 - 2, z0 + h + 2, '#68472e', INK)
        face(side, f, a, a + width, z0, z0 + h, '#383b31', '#a58c61')
        mid = a + width / 2
        ln([fl(side, f, mid, z0), fl(side, f, mid, z0 + h)], '#a58c61')
        ln([fl(side, f, a, z0 + h / 2), fl(side, f, a + width, z0 + h / 2)], '#796748')
        if shutters:
            face(side, f, a - .14, a - .06, z0 - 1, z0 + h + 1, '#7d5a37', INK)
            face(side, f, a + width + .06, a + width + .14, z0 - 1, z0 + h + 1, '#7d5a37', INK)
        # peitoril
        ln([fl(side, f, a - .07, z0 - 3), fl(side, f, a + width + .07, z0 - 3)], '#4c3524', 2)
    def plant(x, y, flowers=False):
        for j in range(6):
            xx, yy = p(x + rng.uniform(-.1, .1), y + rng.uniform(-.1, .1), rng.uniform(0, 6))
            d.line((xx, yy + 3, xx, yy), fill=rng.choice(['#36502c', '#59763b', '#84914d']))
            if flowers and j % 2 == 0: d.point((xx, yy), fill=rng.choice(['#d6a4bb', '#bcb5df', '#e1c47a']))
    def barrel(x, y):
        u, v = p(x, y, 0)
        d.rectangle((u - 3, v - 7, u + 3, v - 1), fill='#765333', outline=INK); d.ellipse((u - 3, v - 9, u + 3, v - 5), fill='#aa8450', outline=INK)
        d.line((u - 3, v - 4, u + 3, v - 4), fill='#50524a'); d.line((u - 2, v - 1, u + 2, v - 1), fill='#414137')
    def crate(x, y):
        block(x, y, x + .22, y + .22, 0, 7, ('#a77c4a', '#7c5833', '#c69a5e'))
        ln([(x, y + .22, 0), (x + .22, y + .22, 7)], '#6a4a2b')
    def stones(side, f, a, b, z0, z1):
        # fiadas de pedra com juntas desencontradas
        rows = int((z1 - z0) / 5)
        for r in range(rows):
            z = z0 + 1 + r * (z1 - z0) / rows
            ln([fl(side, f, a + .02, z), fl(side, f, b - .02, z)], '#5d574c')
            off = .11 if r % 2 else 0
            t = a + .05 + off
            while t < b - .05:
                ln([fl(side, f, t, z), fl(side, f, t, z + (z1 - z0) / rows - 1)], '#5d574c'); t += .22
            for _ in range(5):
                t = rng.uniform(a + .05, b - .05); u, v = p(*fl(side, f, t, z + 2))
                d.point((u, v), fill=rng.choice(['#b8ad97', '#7b7465', '#a39a86']))
    def thatch(facepts, rp, colors, rows=8, strands=60):
        mask = Image.new('1', (W, H)); ImageDraw.Draw(mask).polygon([p(*q) for q in facepts], fill=1)
        tex = Image.new('RGBA', (W, H)); td = ImageDraw.Draw(tex)
        for row in range(rows):
            t0 = row / rows; t1 = (row + 1) / rows
            td.polygon([rp(t0, 0), rp(t1, 0), rp(t1, 1), rp(t0, 1)], fill=colors[2 + (row % 2)])
            for i in range(strands):
                s = (i + rng.random() * .8) / strands; end = min(1, t1 + rng.uniform(-.015, .08)); start = t0 + rng.uniform(0, .045)
                td.line([rp(start, s), rp(end, min(1, s + rng.uniform(-.015, .015)))], fill=rng.choice(colors), width=1)
                if rng.random() < .5: td.point(rp(start, s), fill=colors[4])
            if row: td.line([rp(t0, 0), rp(t0, 1)], fill=colors[0], width=1)
        im.paste(tex, (0, 0), Image.composite(tex.getchannel('A'), Image.new('L', (W, H)), mask))

    STRAW = ['#8c5d31', '#a9773b', '#c2934d', '#dbad62', '#e8c279']

    # ---------- chão: dentro do 4 x 4 ----------
    poly([(.08, .08, 0), (3.92, .08, 0), (3.92, 3.92, 0), (.08, 3.92, 0)], '#646749')
    # calçada de pedra até a porta (lado esquerdo, y = 4)
    poly([(1.35, 3.55, 0), (2.65, 3.55, 0), (2.9, 3.98, 0), (1.1, 3.98, 0)], '#9b9078')
    for i in range(26):
        x, y = rng.uniform(1.2, 2.8), rng.uniform(3.6, 3.95); u, v = p(x, y)
        d.point((u, v), fill=rng.choice(['#7a7262', '#b7ad94', '#6a6455']))
    for i in range(50):
        x, y = rng.uniform(.08, 3.92), rng.uniform(.08, 3.92); u, v = p(x, y)
        d.point((u, v), fill=rng.choice(['#8b8e54', '#4e5834', '#b6a77c', '#6e6445']))

    # ---------- térreo de pedra ----------
    block(A - .08, A - .08, B + .08, B + .08, 0, Z0, ('#8b8068', '#66634f', '#b4a386'))
    block(A, A, B, B, Z0, Z1, ('#a39a84', '#7d7666', '#c2b7a2'))
    stones(False, B, A, B, Z0, Z1); stones(True, B, A, B, Z0, Z1)
    # cantos de pedra maiores
    for side in (False, True):
        for t in (A, B - .16):
            for k in range(4):
                z = Z0 + 2 + k * 8
                face(side, B, t, t + .16, z, z + 5, '#b5ab95' if k % 2 else '#958c78', INK)
    # porta dupla em arco, no lado esquerdo
    da, db = 1.6, 2.4
    face(False, B, da - .08, db + .08, Z0, Z0 + 26, '#5c5649', INK)  # moldura de pedra
    face(False, B, da, db, Z0, Z0 + 22, '#8a5e36', INK)
    for t in [da + .1, da + .2, da + .3, (da + db) / 2, (da + db) / 2 + .1, (da + db) / 2 + .2, (da + db) / 2 + .3]:
        ln([(t, B, Z0 + 1), (t, B, Z0 + 21)], '#6b4628')
    ln([((da + db) / 2, B, Z0), ((da + db) / 2, B, Z0 + 22)], INK)
    for z in (Z0 + 6, Z0 + 16): ln([(da + .03, B, z), (db - .03, B, z)], '#3f3a33', 2)  # ferragens
    poly([(da - .04, B, Z0 + 22), (db + .04, B, Z0 + 22), ((da + db) / 2, B, Z0 + 29)], '#7d7666', INK)  # arco
    u, v = p((da + db) / 2 - .06, B, Z0 + 10); d.point((u, v), fill='#e0c27a'); u, v = p((da + db) / 2 + .1, B, Z0 + 10); d.point((u, v), fill='#e0c27a')
    # degraus
    block(da - .15, B + .02, db + .15, B + .22, 0, Z0, ('#a49a83', '#7d7565', '#c4b9a1'))
    block(da - .05, B + .02, db + .05, B + .14, Z0, Z0 + 2, ('#b0a68f', '#857d6c', '#cfc4ac'))
    # janelas do térreo
    window(False, B, .75, .42, Z0 + 10, 12, True)
    window(False, B, 2.88, .42, Z0 + 10, 12, True)
    window(True, B, .85, .42, Z0 + 10, 12, True)
    window(True, B, 2.65, .42, Z0 + 10, 12, True)
    # lanternas ao lado da porta
    for t in (da - .22, db + .14):
        u, v = p(t, B, Z0 + 20)
        d.rectangle((u - 1, v - 4, u + 2, v), fill='#ffd27a', outline=INK); d.point((u, v - 6), fill=INK)

    # ---------- viga entre os andares (avança) ----------
    block(UA - .02, UA - .02, UB + .02, UB + .02, Z1, Z2, ('#6e4d31', '#553b26', '#8a6340'))
    for side in (False, True):
        t = A + .1
        while t < B:
            u, v = p(*fl(side, UB + .02, t, Z1)); d.point((u, v + 1), fill='#3b2a1c'); t += .3

    # ---------- andar de cima: enxaimel ----------
    PL = ('#e0c6a0', '#b39a78', '#ebd6ad')
    block(UA, UA, UB, UB, Z2, Z3, PL)
    for side in (False, True):
        posts = [UA, UA + .85, 1.5, 2.5, UB - .85, UB]
        for off in posts: ln([fl(side, UB, off, Z2), fl(side, UB, off, Z3)], '#62452e', 2)
        for z in (Z2 + 1, Z3 - 1): ln([fl(side, UB, UA, z), fl(side, UB, UB, z)], '#725035', 2)
        # cruzes de Santo André nos painéis das pontas, diagonais no meio
        for a_, b_ in ((UA + .05, UA + .8), (UB - .8, UB - .05)):
            ln([fl(side, UB, a_, Z2 + 2), fl(side, UB, b_, Z3 - 2)], '#805b3b')
            ln([fl(side, UB, a_, Z3 - 2), fl(side, UB, b_, Z2 + 2)], '#805b3b')
        for a_, b_ in ((1.55, 2.45),):
            ln([fl(side, UB, a_, Z2 + 2), fl(side, UB, a_ + .3, Z2 + 12)], '#805b3b')
            ln([fl(side, UB, b_, Z2 + 2), fl(side, UB, b_ - .3, Z2 + 12)], '#805b3b')
        # reboco com textura
        for _ in range(40):
            t = rng.uniform(UA + .05, UB - .05); z = rng.uniform(Z2 + 3, Z3 - 3); u, v = p(*fl(side, UB, t, z))
            d.point((u, v), fill=rng.choice(['#d2b893', '#efdcb6', '#c9ae88']))
        # janelas do andar
        for t in (UA + .87, 2.55): window(side, UB, t, .36, Z2 + 13, 11)
    # floreiras sob as janelas de cima
    for side in (False, True):
        for t in (UA + .87, 2.55):
            face(side, UB + .03, t - .04, t + .40, Z2 + 8, Z2 + 11, '#7a5533', INK)
            for k in range(4):
                u, v = p(*fl(side, UB + .03, t + .02 + k * .1, Z2 + 12))
                d.point((u, v), fill=rng.choice(['#59763b', '#d6a4bb', '#e1c47a', '#84914d']))
    # estandarte da equipe pendurado na fachada (lado esquerdo, entre as janelas)
    face(False, UB + .03, 1.78, 2.22, Z2 + 2, Z3 - 4, flag, INK)
    face(False, UB + .03, 1.84, 2.16, Z2 + 4, Z3 - 6, flag2)
    poly([(1.78, UB + .03, Z2 + 2), (2.0, UB + .03, Z2 - 3), (2.22, UB + .03, Z2 + 2)], flag, INK)
    u, v = p(2.0, UB + .03, Z2 + 17); d.point((u, v), fill=gold); d.point((u - 1, v + 1), fill=gold); d.point((u + 1, v + 1), fill=gold); d.point((u, v + 2), fill=gold)

    # ---------- telhado principal de palha (cumeeira ao longo de y) ----------
    x, y, X, Y = UA - .18, UA - .18, UB + .18, UB + .16
    mid = (x + X) / 2
    poly([(x, y, EAVE), (x, Y, EAVE), (mid, Y, PEAK), (mid, y, PEAK)], '#8d6a39', INK)
    # empena (oitão) em enxaimel, como nas casinhas grandes
    poly([(x, Y, EAVE), (X, Y, EAVE), (mid, Y, PEAK)], '#e4cba2', INK)
    ln([(mid, Y - .02, EAVE), (mid, Y - .02, PEAK - 3)], '#62452e', 2)
    ln([(x + .5, Y - .02, EAVE), (mid, Y - .02, EAVE + 26)], '#805b3b'); ln([(X - .5, Y - .02, EAVE), (mid, Y - .02, EAVE + 26)], '#805b3b')
    ln([(x + .6, Y - .02, EAVE + 14), (X - .6, Y - .02, EAVE + 14)], '#725035', 2)
    window(False, Y - .02, mid - .2, .4, EAVE + 21, 11)
    ln([(x, Y, EAVE), (mid, Y, PEAK), (X, Y, EAVE)], '#573923', 2)
    rface = [(mid, y, PEAK), (X, y, EAVE), (X, Y, EAVE), (mid, Y, PEAK)]
    poly(rface, STRAW[2], INK)
    def rp(t, s): return p(mid + (X - mid) * t, y + (Y - y) * s, PEAK + (EAVE - PEAK) * t)
    thatch(rface, rp, STRAW, rows=8, strands=70)
    ln([(mid, y, PEAK), (mid, Y, PEAK)], STRAW[4], 2)
    ln([(X, y, EAVE), (X, Y, EAVE)], STRAW[0], 2)
    for i in range(40):
        s = (i + .5) / 40; u, v = rp(1, s); d.point((u, v + 1 + rng.randrange(2)), fill=STRAW[1])

    # ---------- chaminé (atrás) ----------
    cx, cy = 2.55, .62; cb, ct = PEAK - 22, PEAK + 12
    block(cx, cy, cx + .34, cy + .34, cb, ct, ('#918675', '#6d685b', '#c2b7a2'))
    for z in range(cb + 5, ct, 6): ln([(cx, cy + .34, z), (cx + .34, cy + .34, z), (cx + .34, cy, z)], '#625c51')
    block(cx - .04, cy - .04, cx + .38, cy + .38, ct - 1, ct + 2, ('#a49783', '#736b60', '#b9b09d'))
    poly([(cx + .03, cy + .03, ct + 2), (cx + .31, cy + .03, ct + 2), (cx + .31, cy + .31, ct + 2), (cx + .03, cy + .31, ct + 2)], '#3d3934')

    # ---------- água lateral (lado direito) com janela de sótão ----------
    gx, GX, gy, GY = 2.2, UB + .26, 1.25, 2.75; gm = (gy + GY) / 2; ge = EAVE + 2; gp = EAVE + 30
    poly([(gx, gy, ge + 8), (GX, gy, ge), (GX, gm, gp), (gx, gm, gp + 3)], '#af7d40', INK)
    gface = [(gx, GY, ge + 8), (GX, GY, ge), (GX, gm, gp), (gx, gm, gp + 3)]
    poly(gface, '#d3a458', INK)
    def gp_(t, s):
        # t: da cumeeira (0) ao beiral (1); s: de trás (gx, 0) para a frente (GX, 1)
        xx = gx + (GX - gx) * s; top = gp + 3 - 3 * s; low = ge + 8 - 8 * s
        return p(xx, gm + (GY - gm) * t, top + (low - top) * t)
    thatch(gface, gp_, STRAW, rows=4, strands=30)
    ln([(gx, gm, gp + 3), (GX, gm, gp)], STRAW[4], 2)
    ln([(gx, GY, ge + 8), (GX, GY, ge)], STRAW[0], 2)
    poly([(GX, gy, ge), (GX, GY, ge), (GX, gm, gp)], '#e4cba2', INK)
    ln([(GX, gm, ge), (GX, gm, gp - 4)], '#795639')
    ln([(GX, gy + .3, ge), (GX, gm, ge + 18)], '#805b3b'); ln([(GX, GY - .3, ge), (GX, gm, ge + 18)], '#805b3b')
    window(True, GX, gm - .2, .4, ge + 5, 10)
    ln([(GX, gy, ge), (GX, gm, gp), (GX, GY, ge)], '#66482d', 2)

    # ---------- sineira na cumeeira, com bandeira ----------
    bx, by = mid - .2, 1.55; bz = PEAK - 6
    block(bx, by, bx + .4, by + .4, bz, bz + 14, ('#7c5833', '#5e4228', '#a77c4a'))
    face(False, by + .4, bx + .08, bx + .32, bz + 3, bz + 12, '#2b241c')
    face(True, bx + .4, by + .08, by + .32, bz + 3, bz + 12, '#2b241c')
    u, v = p(bx + .2, by + .4, bz + 8); d.rectangle((u - 2, v - 2, u + 2, v + 2), fill='#d9b04c', outline=INK); d.point((u, v + 3), fill=INK)
    # telhadinho pontudo
    tz = bz + 14; top = tz + 16
    poly([(bx - .06, by + .46, tz), (bx + .46, by + .46, tz), (bx + .2, by + .2, top)], '#c2934d', INK)
    poly([(bx + .46, by - .06, tz), (bx + .46, by + .46, tz), (bx + .2, by + .2, top)], '#8c5d31', INK)
    # mastro e bandeira da equipe
    u, v = p(bx + .2, by + .2, top); d.line((u, v, u, v - 14), fill='#3b2a1c')
    d.polygon([(u + 1, v - 14), (u + 10, v - 12), (u + 7, v - 10), (u + 10, v - 8), (u + 1, v - 8)], fill=flag, outline=INK)
    d.line((u + 2, v - 12, u + 6, v - 12), fill=flag2)
    d.point((u, v - 15), fill=gold)

    # ---------- detalhes no chão, sem sair do 4 x 4 ----------
    barrel(3.72, 3.35); barrel(3.82, 3.05); crate(3.55, 2.55)
    plant(.55, 3.82, True); plant(.95, 3.85, True); plant(3.0, 3.86, True)
    block(.25, 3.72, .9, 3.9, 0, 3, ('#87603b', '#60452e', '#b28a53'))  # banco
    for i in range(6): ln([(3.88, .4 + i * .28, 0), (3.88, .4 + i * .28, 6)], '#776146')  # cerca
    ln([(3.88, .4, 5), (3.88, 1.8, 5)], '#8c7150')
    return im


def windows():
    """Janelas em coordenadas do centro (0..4), para as luzes à noite: lado esquerdo (y=B/UB) e direito (x=B/UB)."""
    out = []
    for side in (False, True):
        for a, f, z, w, h in ((.75 if not side else .85, B, Z0 + 16, .42, 12), (2.88 if not side else 2.65, B, Z0 + 16, .42, 12),
                              (UA + .87, UB, Z2 + 18, .36, 11), (2.55, UB, Z2 + 18, .36, 11)):
            out.append({'x': f if side else a, 'y': a if side else f, 'z': z, 'width': w, 'height': h, 'side': side})
    return out


if __name__ == '__main__':
    for team in TEAMS:
        create(team).save(ROOT / ('centro-v104' + ('-rival' if team == 'rival' else '') + '.png'), optimize=True)
    print(json.dumps({'W': W, 'H': H, 'AX': AX, 'AY': AY, 'janelas': windows()}))
