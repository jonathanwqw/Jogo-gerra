from pathlib import Path
from PIL import Image,ImageDraw
import runpy
root=Path(__file__).resolve().parent.parent
base=runpy.run_path(str(root/'testes/gerar-retratos-v112.py'))
p=root/'sprites/historia/retratos.png'
old=Image.open(p).convert('RGBA').crop((0,0,224,32))
new=Image.new('RGBA',(320,32));new.alpha_composite(old,(0,0))
for i,name in enumerate(['gnomo','artesao','neta']):
 im,d=base['base'](('#25302a','#415144','#38483b'))
 if name!='neta':
  base['body'](d,('#527354','#354b35') if name=='gnomo' else ('#987345','#5c462e'))
  base['head'](d,base['OLD'],y=17,w=7,h=7)
  d.polygon([(7,12),(15,2),(18,4),(24,12)],fill='#789b58' if name=='gnomo' else '#ba7a45',outline='#30271d')
  d.polygon([(9,21),(23,21),(21,28),(16,31),(11,28)],fill='#d9d7c6',outline='#8a887a')
  d.ellipse((14,18,18,21),fill='#d49b79')
  base['eyes'](d,16,17)
  if name=='artesao':d.line((24,30,28,22),fill='#b6bac0',width=2)
 else:
  base['body'](d,('#637ba1','#425576'))
  d.ellipse((7,3,25,29),fill='#694832',outline='#30271d')
  base['head'](d,base['SKIN'],y=15,w=6,h=8)
  d.polygon([(9,9),(14,3),(23,8),(22,13),(18,7),(11,12)],fill='#694832')
  base['eyes'](d,16,15,col='#476246')
  d.line((14,20,18,20),fill='#9c634e')
 new.alpha_composite(im,((7+i)*32,0))
new.save(p,optimize=True)
print('10 retratos; 7 originais preservados.')
