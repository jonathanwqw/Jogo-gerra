# Tela inicial (V171): transforma as camadas em pixel art (tamanho nativo, paleta curta por camada).
# Uso: python3 testes/gerar-menu-v171-pixel.py <pasta-alta> <pasta-saida>
import os, sys, numpy as np
from PIL import Image, ImageEnhance
ALTA, SAIDA = sys.argv[1], sys.argv[2]
os.makedirs(SAIDA, exist_ok=True)
TAM = {'ceu': (480, 270), 'nuvens': (480, 90), 'montanhas': (480, 150), 'fortaleza': (480, 170), 'aldeia': (480, 130), 'frente': (480, 70), 'logo': (200, 64)}
CORES = {'ceu': 28, 'nuvens': 10, 'montanhas': 12, 'fortaleza': 20, 'aldeia': 24, 'frente': 8, 'logo': 16}
for nome, (w, h) in TAM.items():
    im = Image.open(os.path.join(ALTA, nome + '.png')).convert('RGBA').resize((w, h), Image.BOX)
    a = np.array(im).astype(float); alpha = a[..., 3]
    f = np.where(alpha > 0, 255 / np.maximum(alpha, 1), 1)[..., None]
    rgb = np.clip(a[..., :3] * np.minimum(f, 2.5), 0, 255).astype('uint8')
    img = ImageEnhance.Color(Image.fromarray(rgb)).enhance(1.08)
    q = np.array(img.quantize(colors=CORES[nome], method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB'))
    out = np.zeros((h, w, 4), 'uint8'); out[..., :3] = q
    # nuvens e logo guardam um pouco de transparência em degraus; o resto é recorte seco
    if nome == 'nuvens': out[..., 3] = np.where(alpha > 40, np.round(alpha / 64) * 64, 0).clip(0, 255)
    else: out[..., 3] = np.where(alpha > 110, 255, 0)
    if nome == 'logo':   # contorno de 1 px
        m = out[..., 3] > 0; viz = np.zeros_like(m)
        viz[1:] |= m[:-1]; viz[:-1] |= m[1:]; viz[:, 1:] |= m[:, :-1]; viz[:, :-1] |= m[:, 1:]
        out[viz & ~m] = (26, 14, 6, 255)
    Image.fromarray(out, 'RGBA').save(os.path.join(SAIDA, nome + '-v171.png'))
print('ok', len(TAM))
