# V112: retratos dos personagens da Jornada (pixel art 32 x 32, ampliados na caixa de diálogo).
# Saída: sprites/historia/retratos.png — uma tira, na ordem de RETRATOS.
from PIL import Image, ImageDraw
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent.parent / 'sprites' / 'historia'
ROOT.mkdir(parents=True, exist_ok=True)
S = 32
OUT = '#1f1712'
RETRATOS = ['governante', 'conselheiro', 'soldado', 'aldeao', 'senhora', 'morador', 'voss']
SKIN = ('#e9b98f', '#c98f66', '#f5d2ad')
OLD = ('#dcae86', '#b78560', '#efcaa5')


def base(bg):
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, S - 1, S - 1), fill=bg[0]); d.rectangle((1, 1, S - 2, S - 2), fill=bg[1])
    for y in range(2, S - 2, 3): d.line((2, y, S - 3, y), fill=bg[2])            # textura do fundo
    return im, d


def head(d, skin, x=16, y=14, w=7, h=8):
    d.ellipse((x - w, y - h, x + w, y + h), fill=skin[0], outline=OUT)
    d.line((x + w - 2, y - h + 3, x + w - 2, y + h - 3), fill=skin[1])           # sombra lateral
    d.point((x - w + 2, y - h + 3), fill=skin[2])
    return x, y


def eyes(d, x, y, col='#2a1d14', old=False):
    d.point((x - 3, y), fill=col); d.point((x + 3, y), fill=col)
    if old: d.point((x - 4, y - 1), fill='#9c6e4e'); d.point((x + 4, y - 1), fill='#9c6e4e')


def body(d, c, trim=None):
    d.polygon([(4, 31), (8, 23), (24, 23), (28, 31)], fill=c[0], outline=OUT)
    d.line((16, 23, 16, 31), fill=c[1])
    if trim: d.line((8, 24, 24, 24), fill=trim)


def governante():
    im, d = base(('#3a2a1a', '#5a4022', '#523a1f'))
    body(d, ('#2f4f8f', '#1f3566'), '#e9d48a')
    d.polygon([(6, 31), (8, 25), (11, 31)], fill='#8a2a24'); d.polygon([(26, 31), (24, 25), (21, 31)], fill='#8a2a24')  # manto
    x, y = head(d, SKIN)
    d.polygon([(9, 8), (23, 8), (23, 12), (9, 12)], fill='#5a3a20')               # cabelo
    d.polygon([(9, 7), (11, 3), (13, 6), (16, 2), (19, 6), (21, 3), (23, 7)], fill='#e9c44a', outline=OUT)  # coroa
    d.point((16, 4), fill='#c43a3a')
    eyes(d, x, y + 1); d.line((x - 2, y + 5, x + 2, y + 5), fill='#9c5a40')
    d.line((x - 5, y + 6, x + 5, y + 6), fill='#5a3a20')                          # barba curta
    return im


def conselheiro():
    im, d = base(('#2a2a3a', '#3c3c52', '#36364a'))
    body(d, ('#5a3f6e', '#3f2b4e'), '#c9b48a')
    x, y = head(d, OLD)
    d.polygon([(9, 9), (16, 5), (23, 9), (22, 11), (10, 11)], fill='#d8d8d0')     # cabelo branco
    eyes(d, x, y + 1, old=True)
    d.polygon([(10, y + 4), (22, y + 4), (19, 28), (16, 30), (13, 28)], fill='#e8e8e0', outline='#9a9a92')  # barba longa
    d.line((x - 2, y + 4, x + 2, y + 4), fill='#9c6e4e')
    return im


def soldado():
    im, d = base(('#2a2a24', '#45453a', '#3d3d33'))
    body(d, ('#7d8288', '#5d6268'), '#2f4f8f')
    d.line((8, 26, 24, 26), fill='#9aa1a8')
    x, y = head(d, SKIN, y=15)
    d.polygon([(8, 12), (9, 6), (16, 3), (23, 6), (24, 12)], fill='#9aa1a8', outline=OUT)   # elmo
    d.line((16, 3, 16, 12), fill='#c3c8cc'); d.line((9, 12, 23, 12), fill='#5d6268')
    d.line((16, 12, 16, 17), fill='#7d8288')                                       # protetor do nariz
    eyes(d, x, y + 1); d.line((x - 2, y + 5, x + 2, y + 5), fill='#9c5a40')
    return im


def aldeao():
    im, d = base(('#2f3a24', '#4a5a36', '#43512f'))
    body(d, ('#8a6a42', '#6b5030'), '#c9a46a')
    x, y = head(d, SKIN)
    d.polygon([(8, 10), (16, 4), (24, 10), (22, 9), (10, 9)], fill='#b0884a', outline=OUT)  # chapéu de palha
    d.line((6, 10, 26, 10), fill='#8a6a3a')
    eyes(d, x, y + 1); d.line((x - 2, y + 5, x + 2, y + 5), fill='#9c5a40')
    d.point((x - 4, y + 3), fill='#d98f7a'); d.point((x + 4, y + 3), fill='#d98f7a')   # bochechas
    return im


def senhora():
    im, d = base(('#1e2a22', '#2c3d31', '#27362b'))
    body(d, ('#3d3550', '#2a2438'), '#7a6a9a')
    x, y = head(d, OLD, y=15, w=6, h=7)
    d.polygon([(7, 14), (8, 7), (16, 3), (24, 7), (25, 14), (22, 22), (10, 22)], fill='#4a3d5e', outline=OUT)   # lenço/capuz
    d.ellipse((x - 6, y - 6, x + 6, y + 7), fill=OLD[0], outline=OUT)
    d.line((x + 4, y - 3, x + 4, y + 4), fill=OLD[1])
    d.line((x - 5, y - 5, x + 5, y - 5), fill='#bdbdbd')                           # cabelo grisalho
    eyes(d, x, y, col='#3a6a4a', old=True)
    d.line((x - 1, y + 1, x - 1, y + 3), fill=OLD[1])                              # nariz
    d.line((x - 2, y + 4, x + 2, y + 4), fill='#8a5a46')
    for px, py in ((6, 27), (25, 26), (24, 29)): d.point((px, py), fill='#9fe0b0')  # brilho das poções
    return im


def morador():
    im, d = base(('#3a2620', '#57382c', '#4e3227'))
    body(d, ('#6e6a52', '#55523e'))
    d.line((9, 27, 19, 24), fill='#c43a3a')                                         # rasgo/sangue
    x, y = head(d, SKIN)
    d.polygon([(9, 9), (23, 9), (23, 12), (9, 12)], fill='#3a2a1a')
    d.rectangle((9, 7, 23, 9), fill='#e8e0cc', outline='#9a9280'); d.point((20, 8), fill='#c43a3a')   # atadura
    eyes(d, x, y + 1); d.line((x - 2, y + 5, x + 2, y + 4), fill='#9c5a40')
    d.point((x + 5, y + 2), fill='#9c6e4e')
    return im


def voss():
    im, d = base(('#2a1010', '#4a1c18', '#3f1714'))
    d.polygon([(2, 31), (6, 22), (26, 22), (30, 31)], fill='#8f2f2a', outline=OUT)     # manto vermelho
    d.polygon([(7, 31), (10, 23), (22, 23), (25, 31)], fill='#2e2b2e', outline=OUT)    # armadura escura
    d.line((16, 23, 16, 31), fill='#4a464a'); d.line((10, 25, 22, 25), fill='#6a646a')
    d.polygon([(13, 26), (19, 26), (16, 30)], fill='#c43a3a')                          # emblema
    x, y = head(d, ('#d9a57e', '#b07e5c', '#e8bf9c'))
    d.polygon([(8, 12), (9, 6), (16, 3), (23, 6), (24, 12), (22, 10), (10, 10)], fill='#1c1a1c', outline=OUT)  # cabelo preto
    d.line((x - 5, y - 2, x - 1, y - 1), fill='#1c1a1c'); d.line((x + 1, y - 1, x + 5, y - 2), fill='#1c1a1c')   # sobrancelhas duras
    eyes(d, x, y + 1, col='#1a1010')
    d.line((x + 3, y - 3, x + 5, y + 3), fill='#9c4a3a')                               # cicatriz
    d.line((x - 2, y + 5, x + 2, y + 5), fill='#7a3a2a')
    d.line((x - 5, y + 6, x - 3, y + 8), fill='#1c1a1c'); d.line((x + 5, y + 6, x + 3, y + 8), fill='#1c1a1c')   # barba rala
    return im


if __name__ == '__main__':
    fns = dict(governante=governante, conselheiro=conselheiro, soldado=soldado, aldeao=aldeao, senhora=senhora, morador=morador, voss=voss)
    strip = Image.new('RGBA', (S * len(RETRATOS), S))
    for i, n in enumerate(RETRATOS): strip.alpha_composite(fns[n](), (i * S, 0))
    strip.save(ROOT / 'retratos.png', optimize=True)
    print(json.dumps({'tamanho': S, 'ordem': RETRATOS}))
