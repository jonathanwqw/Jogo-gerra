# V143: ícones de bússola (pixel art 16x16, ampliados 4x): missão, ataque, secundária.
from PIL import Image
from pathlib import Path
root=Path(__file__).resolve().parent.parent
OUT=(31,23,18,255)
def hexa(h):h=h.lstrip('#');return tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
CORES={'missao':('#f08a24','#ffc06a','#a8520f'),'ataque':('#d33a2c','#ff7a63','#7d1a14'),'secundaria':('#e9c44a','#fff0a0','#9a7a1c')}
GLIFOS={
'missao':["......","..##..","..##..","..##..","..##..","......","..##.."],
'ataque':["#......#",".#....#.","..#..#..","...##...","...##...","..#..#..","##....##","#......#"],
'secundaria':[".####.","#....#","....#.","...#..","......","...#.."],
}
def icone(nome):
    base,luz,sombra=[hexa(c) for c in CORES[nome]];im=Image.new('RGBA',(16,16));p=im.load()
    for y in range(16):
        for x in range(16):
            d=((x-7.5)**2+(y-7.5)**2)**.5
            if d<=7.6:p[x,y]=OUT
            if d<=6.4:p[x,y]=base if (x+y)>13 or d>5.6 else luz
            if 5.6<d<=6.4 and x+y>16:p[x,y]=sombra
    g=GLIFOS[nome];h=len(g);oy=(16-h)//2;ox=(16-len(g[0]))//2
    for j,row in enumerate(g):
        for i,c in enumerate(row):
            if c=='#':p[ox+i,oy+j]=hexa('#fff8e8');p[ox+i+1 if i+1<len(row) and row[i+1]!='#' else ox+i,oy+j+1] if False else None
    # sombra do glifo
    for j,row in enumerate(g):
        for i,c in enumerate(row):
            if c=='#' and p[ox+i+1,oy+j+1]!=hexa('#fff8e8'):p[ox+i+1,oy+j+1]=sombra
    return im.resize((64,64),Image.NEAREST)
sheet=Image.new('RGBA',(192,64))
for i,n in enumerate(['missao','ataque','secundaria']):sheet.alpha_composite(icone(n),(i*64,0))
sheet.save(root/'sprites/ui/bussolas-v143.png',optimize=True)
print('bussolas-v143.png: missão, ataque, secundária')
