# Pixel art com PALETA ÚNICA para todos os quadros (sem tremer de cor entre quadros).
import sys, os, numpy as np
from PIL import Image, ImageEnhance
CONT = (26, 20, 16, 255)
def preparar(src, w, h):
    im = Image.open(src).convert('RGBA').resize((w, h), Image.BOX)
    a = np.array(im).astype(float); alpha = a[..., 3]
    f = np.where(alpha > 0, 255 / np.maximum(alpha, 1), 1)[..., None]
    rgb = np.clip(a[..., :3] * np.minimum(f, 2.2), 0, 255).astype('uint8')
    img = ImageEnhance.Contrast(ImageEnhance.Color(Image.fromarray(rgb)).enhance(1.12)).enhance(1.06)
    return np.array(img), alpha > 100
def contorno(rgb, mask, pal, sombra=True):
    h, w = mask.shape
    q = np.array(Image.fromarray(rgb).quantize(palette=pal, dither=Image.Dither.NONE).convert('RGB'))
    out = np.zeros((h, w, 4), 'uint8'); out[..., :3] = q; out[..., 3] = np.where(mask, 255, 0)
    viz = np.zeros_like(mask); viz[1:] |= mask[:-1]; viz[:-1] |= mask[1:]; viz[:, 1:] |= mask[:, :-1]; viz[:, :-1] |= mask[:, 1:]
    borda = viz & ~mask; out[borda] = CONT
    return out
if __name__ == '__main__':
    pasta, saida = 'alta', 'px'; os.makedirs(saida, exist_ok=True)
    tam = {'voo': (78, 64), 'cuspir': (78, 64), 'bola': (24, 16), 'explode': (24, 24)}
    arqs = sorted(os.listdir(pasta)); prep = {}
    for f in arqs: prep[f] = preparar(os.path.join(pasta, f), *tam[f.split('-')[0]])
    # paleta única: junta os pixels visíveis de todos os quadros
    amostra = np.concatenate([r[m] for r, m in prep.values()])[None]
    base = Image.fromarray(amostra.astype('uint8')).quantize(colors=28, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    cores = [tuple(base.getpalette()[i*3:i*3+3]) for i in range(28)]
    # cores que não podem se perder: olho, boca e o fogo
    fixas = ['#1b2a14', '#ffffff', '#6a1810', '#fffbe8', '#ffe066', '#ffb43a', '#ff8a1a', '#e2401a', '#8a1a0a', '#cfc6b8', '#9a9286']
    cores += [tuple(int(c[i:i+2], 16) for i in (1, 3, 5)) for c in fixas]
    pal = Image.new('P', (1, 1)); flat = [v for c in cores for v in c]; pal.putpalette(flat + [0] * (768 - len(flat)))
    for f, (r, m) in prep.items(): Image.fromarray(contorno(r, m, pal), 'RGBA').save(os.path.join(saida, f))
    print('ok', len(prep))
