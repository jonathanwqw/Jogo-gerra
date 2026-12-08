import json, os
from PIL import Image
px = lambda n: Image.open(f'px/{n}.png')
VOO = [px(f'voo-{i}') for i in range(6)]; CUS = [px(f'cuspir-{i}') for i in range(7)]
BOLA = [px(f'bola-{i}') for i in range(4)]; EXP = [px(f'explode-{i}') for i in range(4)]; EXPG = [e.resize((48, 48), Image.NEAREST) for e in EXP]
# ---- folha de sprites (nativa): linha 1 voo, linha 2 cuspir, linha 3 bola + explosão
W, H = 78, 64
folha = Image.new('RGBA', (W * 7, H * 2 + 24), (0, 0, 0, 0)); rects = {'voo': [], 'cuspir': [], 'bola': [], 'explode': []}
for i, f in enumerate(VOO): folha.alpha_composite(f, (i * W, 0)); rects['voo'].append([i * W, 0, W, H])
for i, f in enumerate(CUS): folha.alpha_composite(f, (i * W, H)); rects['cuspir'].append([i * W, H, W, H])
for i, f in enumerate(BOLA): folha.alpha_composite(f, (i * 24, 2 * H + 4)); rects['bola'].append([i * 24, 2 * H + 4, 24, 16])
for i, f in enumerate(EXP): folha.alpha_composite(f, (96 + i * 24, 2 * H)); rects['explode'].append([96 + i * 24, 2 * H, 24, 24])
folha.save('dragao-v169.png'); json.dump({'arquivo': 'dragao-v169.png', 'escala': 2, 'olha': 'direita', 'boca': [70, 30], 'fps': {'voo': 10, 'cuspir': 12, 'bola': 12, 'explode': 14}, 'quadros': rects}, open('dragao-v169.json', 'w'), indent=1)
folha.resize((folha.width * 4, folha.height * 4), Image.NEAREST).save('dragao-folha-x4.png')
# ---- GIF: voa, cospe, a bola voa e explode (fundo de grama do jogo)
S = 4; CW, CH = 230, 84
grama = Image.new('RGBA', (CW, CH), (96, 128, 70, 255))
import random; random.seed(3)
for _ in range(260):
    x, y = random.randrange(CW), random.randrange(CH); c = random.choice([(110, 146, 78), (84, 114, 62), (122, 156, 84)])
    grama.putpixel((x, y), c + (255,))
quadros = []
def q(dragao, extra=None, dy=0):
    im = grama.copy(); sombra = Image.new('RGBA', (40, 6), (0, 0, 0, 0))
    from PIL import ImageDraw; ImageDraw.Draw(sombra).ellipse((0, 0, 39, 5), fill=(0, 0, 0, 70)); im.alpha_composite(sombra, (14, 74))
    im.alpha_composite(dragao, (0, 4 + dy))
    if extra: extra(im)
    quadros.append(im.resize((CW * S, CH * S), Image.NEAREST))
for _ in range(2):
    for i, f in enumerate(VOO): q(f, dy=[0, 1, 1, 1, 0, 0][i])
for i, f in enumerate(CUS[:4]): q(f)
# a bola sai na boca e voa; o dragão termina o cuspe e volta a bater as asas
bx = 66
for k in range(14):
    d = CUS[4 + k] if 4 + k < 7 else VOO[(k - 3) % 6]
    x = bx + k * 11
    def ex(im, x=x, k=k):
        if x < 196: im.alpha_composite(BOLA[k % 4], (x, 30))
        else:
            e = min(3, (x - 196) // 11); im.alpha_composite(EXPG[e], (188, 14))
    q(d, ex)
for k in range(4): q(VOO[(k + 11) % 6], lambda im, k=k: im.alpha_composite(EXPG[min(3, 2 + k // 2)], (188, 14)) if k < 2 else None)
for i, f in enumerate(VOO): q(f)
quadros[0].save('dragao-animacao.gif', save_all=True, append_images=quadros[1:], duration=90, loop=0, disposal=2)
print('ok', len(quadros), 'quadros')
