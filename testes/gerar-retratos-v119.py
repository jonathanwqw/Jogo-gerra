from PIL import Image,ImageDraw
from pathlib import Path
import runpy
root=Path(__file__).resolve().parent.parent
old=Image.open(root/'sprites/historia/retratos.png').convert('RGBA').crop((0,0,320,32))
out=Image.new('RGBA',(384,32));out.alpha_composite(old,(0,0))
helpers=runpy.run_path(str(root/'testes/gerar-retratos-v112.py'))
for i,name in enumerate(['bruxa','fada']):
 im,d=helpers['base'](('#292333','#4e3b57','#44324b') if name=='bruxa' else ('#203a39','#365e56','#30534f'))
 if name=='bruxa':
  helpers['body'](d,('#684773','#3c2947'))
  helpers['head'](d,('#d5b28e','#aa816c','#e4c7a5'),y=17,w=6,h=8)
  d.polygon([(6,13),(13,0),(18,4),(23,13)],fill='#4a2f56',outline='#221d27')
  d.line((4,13,27,13),fill='#9980a1',width=2);helpers['eyes'](d,16,17,col='#4f8038')
  d.line((14,22,19,21),fill='#8f4b61')
 else:
  d.ellipse((3,16,14,30),fill='#a3d6d5');d.ellipse((18,16,29,30),fill='#adc7e3')
  helpers['body'](d,('#8cb99a','#5e8d7b'))
  helpers['head'](d,helpers['SKIN'],y=14,w=6,h=7)
  d.polygon([(9,9),(14,4),(23,8),(22,12),(17,8),(10,11)],fill='#d8d6b7')
  helpers['eyes'](d,16,14,col='#547e72');d.line((14,19,18,19),fill='#b27976')
  for x,y in [(4,7),(27,10),(6,20),(25,4)]:d.point((x,y),fill='#e4edb4')
 out.alpha_composite(im,((10+i)*32,0))
out.save(root/'sprites/historia/retratos.png',optimize=True)
print('12 retratos, 10 anteriores preservados.')
