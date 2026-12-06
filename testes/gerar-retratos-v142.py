# V142: os gnomos saíram da história. As casas 7 e 8 da tira de retratos viram
# o Comandante (vila vizinha, casaco azul, chapéu branco) e o Artesão humano.
from PIL import Image
from pathlib import Path
import runpy
root=Path(__file__).resolve().parent.parent
arq=root/'sprites/historia/retratos.png'
out=Image.open(arq).convert('RGBA')
h=runpy.run_path(str(root/'testes/gerar-retratos-v112.py'))
OUT=h['OUT']
# Comandante
im,d=h['base'](('#1d2a3a','#2c4460','#283d57'))
h['body'](d,('#3d6a9e','#284c78'),'#e6e2d6')
d.line((8,26,13,23),fill='#e6c35a');d.line((24,26,19,23),fill='#e6c35a')      # dragonas
for y in (26,28,30):d.point((16,y),fill='#e6c35a')                          # botões
x,y=h['head'](d,h['SKIN'])
d.polygon([(9,9),(23,9),(23,12),(9,12)],fill='#2b2018')                      # cabelo
d.polygon([(6,10),(10,4),(22,4),(26,10)],fill='#e6e2d6',outline=OUT)        # bicorne branco
d.line((7,9,25,9),fill='#a9a397');d.point((16,6),fill='#c4413a')
h['eyes'](d,x,y+1);d.line((x-4,y+4,x+4,y+4),fill='#3a2a20')                 # bigode
d.line((x-1,y+6,x+1,y+6),fill='#9c5a40')
out.alpha_composite(im,(7*32,0))
# Artesão humano
im,d=h['base'](('#2c2418','#4a3a24','#433420'))
h['body'](d,('#8a5a32','#5e3c1f'))
d.polygon([(11,24),(21,24),(22,31),(10,31)],fill='#c99a5a',outline=OUT)     # avental
x,y=h['head'](d,h['OLD'])
d.polygon([(9,10),(16,6),(23,10),(22,12),(10,12)],fill='#7a5a3a')
d.rectangle((8,8,24,10),fill='#b0392f',outline=OUT)                          # lenço vermelho
h['eyes'](d,x,y+1,old=True)
d.polygon([(10,y+4),(22,y+4),(19,y+9),(13,y+9)],fill='#8a6a4a')             # barba curta
d.line((x-2,y+5,x+2,y+5),fill='#5a3a20')
out.alpha_composite(im,(8*32,0))
out.save(arq,optimize=True)
print('retratos 7 e 8 trocados: comandante e artesão humano.')
