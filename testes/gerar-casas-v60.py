from PIL import Image, ImageDraw
from pathlib import Path
import random, math
ROOT=Path(__file__).resolve().parent.parent/'sprites'/'casas'
ROOT.mkdir(parents=True,exist_ok=True)
W,H=96,96; AX,AY=48,52
INK='#33281f'

def create(level):
    rng=random.Random(1600+level)
    im=Image.new('RGBA',(W,H)); d=ImageDraw.Draw(im)
    def p(x,y,z=0):return (round(AX+(x-y)*16),round(AY+(x+y)*8-z/2))
    def poly(points,col,outline=None):d.polygon([p(*q) for q in points],fill=col,outline=outline)
    def ln(points,col,w=1):d.line([p(*q) for q in points],fill=col,width=w)
    def rectface(side,f,a,b,z0,z1,c,edge=None):
        pts=[(f,a,z0),(f,b,z0),(f,b,z1),(f,a,z1)] if side else [(a,f,z0),(b,f,z0),(b,f,z1),(a,f,z1)]
        poly(pts,c,edge)
    def block(x,y,X,Y,z,Z,colors):
        poly([(x,Y,z),(X,Y,z),(X,Y,Z),(x,Y,Z)],colors[0],INK)
        poly([(X,y,z),(X,Y,z),(X,Y,Z),(X,y,Z)],colors[1],INK)
        poly([(x,y,Z),(X,y,Z),(X,Y,Z),(x,Y,Z)],colors[2],INK)
    def plank(side,f,a,b,z0,z1,color):
        rectface(side,f,a,b,z0,z1,color,INK)
        for t in [a+.1,a+.2,a+.3,a+.4]:
            if t<b:ln([(f,t,z0+1),(f,t,z1-1)] if side else [(t,f,z0+1),(t,f,z1-1)],'#936b43')
    def window(side,f,a,width,z0,h):
        rectface(side,f,a-.055,a+width+.055,z0-2,z0+h+2,'#68472e',INK)
        rectface(side,f,a,a+width,z0,z0+h,'#383b31','#a58c61')
        mid=a+width/2
        ln([(f,mid,z0),(f,mid,z0+h)] if side else [(mid,f,z0),(mid,f,z0+h)],'#a58c61')
        ln([(f,a,z0+h/2),(f,a+width,z0+h/2)] if side else [(a,f,z0+h/2),(a+width,f,z0+h/2)],'#796748')
    def plant(x,y,flowers=False):
        for j in range(5):
            xx,yy=p(x+rng.uniform(-.09,.09),y+rng.uniform(-.09,.09),rng.uniform(0,6));d.line((xx,yy+3,xx,yy),fill=rng.choice(['#36502c','#59763b','#84914d']))
            if flowers and j%2==0:d.point((xx,yy),fill=rng.choice(['#d6a4bb','#bcb5df','#e1c47a']))
    def barrel(x,y):
        u,v=p(x,y,0);d.rectangle((u-3,v-7,u+3,v-1),fill='#765333',outline=INK);d.ellipse((u-3,v-9,u+3,v-5),fill='#aa8450',outline=INK);d.line((u-3,v-4,u+3,v-4),fill='#50524a');d.line((u-2,v-1,u+2,v-1),fill='#414137')
    def roof(x,y,X,Y,eave,peak,old=False):
        mid=(x+X)/2
        # far slope, gable, near slope
        poly([(x,y,eave),(x,Y,eave),(mid,Y,peak),(mid,y,peak)],'#8d6a39',INK)
        poly([(x,Y,eave),(X,Y,eave),(mid,Y,peak)],'#b09768' if old else '#d4b483',INK)
        ln([(x,Y,eave),(mid,Y,peak),(X,Y,eave)],'#573923',2)
        ln([(mid,Y,eave),(mid,Y,peak)],'#63452b',2)
        # rasterized textured straw: projected bands on the visible roof, clipped by mask
        face=[(mid,y,peak),(X,y,eave),(X,Y,eave),(mid,Y,peak)]
        colors= ['#75603b','#8b7147','#a18853','#b69b61','#c3a96b'] if old else ['#8c5d31','#a9773b','#c2934d','#dbad62','#e8c279']
        poly(face,colors[2],INK)
        mask=Image.new('1',(W,H));ImageDraw.Draw(mask).polygon([p(*q) for q in face],fill=1)
        tex=Image.new('RGBA',(W,H)); td=ImageDraw.Draw(tex)
        def rp(t,s):return p(mid+(X-mid)*t,y+(Y-y)*s,peak+(eave-peak)*t)
        rows=5 if level<3 else 6
        for row in range(rows):
            t0=row/rows;t1=(row+1)/rows
            td.polygon([rp(t0,0),rp(t1,0),rp(t1,1),rp(t0,1)],fill=colors[2+(row%2)])
            for i in range(31):
                s=(i+rng.random()*.8)/31;end=min(1,t1+rng.uniform(-.015,.08));start=t0+rng.uniform(0,.045)
                td.line([rp(start,s),rp(end,min(1,s+rng.uniform(-.023,.023)))],fill=rng.choice(colors),width=1)
                if rng.random()<.55:td.point(rp(start,s),fill=colors[4])
            if row:td.line([rp(t0,0),rp(t0,1)],fill=colors[0],width=1)
        im.paste(tex,(0,0),Image.composite(tex.getchannel('A'),Image.new('L',(W,H)),mask))
        ln([(mid,y,peak),(mid,Y,peak)],colors[4],2)
        ln([(X,y,eave),(X,Y,eave)],colors[0],2)
        for i in range(22):
            s=(i+.5)/22;u,v=rp(1,s);d.point((u,v+1+rng.randrange(2)),fill=colors[1])
        if old:
            for t,s in [(.38,.22),(.66,.65),(.19,.8)]:
                u,v=rp(t,s)
                for j in range(8):d.point((u+rng.randrange(-2,3),v+rng.randrange(-1,3)),fill=rng.choice(['#4d6139','#657747','#3e4b2c']))
            for s in [.26,.76]:ln([(mid,y+(Y-y)*s,peak+2),(X-.15,y+(Y-y)*s,eave+5)],'#5f492d',2)
    # ground: contained in existing 2 x 2 tile area
    poly([(.08,.08,0),(1.92,.08,0),(1.92,1.92,0),(.08,1.92,0)],'#646749')
    poly([(.44,1.42,0),(1.12,1.42,0),(1.32,1.96,0),(.4,1.96,0)],'#a08759')
    for i in range(23):
        x,y=rng.uniform(.08,1.92),rng.uniform(.08,1.92);u,v=p(x,y);d.point((u,v),fill=rng.choice(['#8b8e54','#4e5834','#b6a77c','#6e6445']))
    z0=3 if level==1 else 5; wall=[23,30,38,46][level-1]; peak=wall+[21,25,27,30][level-1]
    a=.23;b=1.77
    if level>=3:a=.18;b=1.81
    block(a-.05,a-.05,b+.04,b+.04,0,z0,('#8b8068','#66634f','#b4a386'))
    colors=('#9b8866','#756750','#ad9771') if level==1 else ('#d1b589','#a48762','#e0c79a') if level==2 else ('#e0c6a0','#b39a78','#ebd6ad') if level==3 else ('#ead8b2','#c5ad85','#f0dbb7')
    block(a,a,b,b,z0,wall,colors)
    # half timbered framing, cross braces, plaster texture
    for side in [False,True]:
        for off in [a,(a+b)/2,b]:
            if level==1 and off==(a+b)/2: off+=.08
            ln([(b,off,z0),(b,off,wall)] if side else [(off,b,z0),(off,b,wall)],'#62452e',2)
        for z in [z0+1,wall-1]+([wall*.59] if level>=3 else []):
            ln([(b,a,z),(b,b,z)] if side else [(a,b,z),(b,b,z)],'#725035',2)
        for left,right in [(a+.05,(a+b)/2-.05),((a+b)/2+.05,b-.05)]:
            zz=wall-3 if level<3 else wall*.59-2
            ln([(b,left,z0+2),(b,right,zz)] if side else [(left,b,z0+2),(right,b,zz)],'#805b3b' if level!=1 else '#5d4a35')
    # door and window coordinates used by nighttime renderer
    door=.98 if level>=2 else .92
    plank(False,b,door,door+.38,z0, min(wall-3,z0+17),'#725034' if level==1 else '#976b43')
    u,v=p(door+.29,b,z0+8);d.point((u,v),fill='#d4b274')
    front=(.35 if level>=3 else .39, .36, 14 if level>=3 else 10, 10 if level>=3 else 8)
    side=(.49 if level>=3 else .51,.38, 21 if level>=3 else 12, 10 if level>=3 else 8)
    window(False,b,*front);window(True,b,*side)
    if level==4:window(True,b,1.15,.38,21,10)
    roof(a-.13,a-.13,b+.13,b+.12,wall+2,peak,level==1)
    if level==4:
        # Cross gable: the second volume is visible on the long side, below the main ridge.
        x,X,y,Y=1.10,1.92,1.02,1.75; mid=(y+Y)/2; e=wall+3; pk=wall+20
        poly([(X,y,e),(X,Y,e),(X,mid,pk)],'#dac49e',INK)
        ln([(X,y,e),(X,mid,pk),(X,Y,e)],'#66482d',2)
        ln([(X,mid,e),(X,mid,pk)],'#795639',1)
        poly([(x,y,e+5),(X,y,e),(X,mid,pk),(x,mid,pk+2)],'#af7d40',INK)
        poly([(x,Y,e+5),(X,Y,e),(X,mid,pk),(x,mid,pk+2)],'#d3a458',INK)
        for j in range(9):
            t=(j+.5)/9; xx=x+(X-x)*t
            ln([(xx,mid,pk+(1-t)*2),(xx,Y,e+(1-t)*5)],rng.choice(['#e6bc71','#a5753b','#bb8d4e']))
        ln([(x,mid,pk+2),(X,mid,pk)],'#e8c279',2)
    if level>=2:
        # stone chimney rising beyond roof, masonry
        x,y=1.18,.47;bottom=peak-12;top=peak+7
        block(x,y,x+.24,y+.25,bottom,top,('#918675','#6d685b','#c2b7a2'))
        for z in [bottom+5,bottom+11,bottom+16]:ln([(x,y+.25,z),(x+.24,y+.25,z),(x+.24,y,z)],'#625c51')
        block(x-.035,y-.035,x+.275,y+.285,top-1,top+2,('#a49783','#736b60','#b9b09d'))
        poly([(x+.025,y+.025,top+2),(x+.21,y+.025,top+2),(x+.21,y+.22,top+2),(x+.025,y+.22,top+2)],'#3d3934')
    # ground details kept near front, never create an extra footprint
    if level==1:
        for i in range(5):ln([(1.48+i*.06,1.84,1),(1.48+i*.06,1.84,6)],'#776146')
        plant(.19,1.82)
    if level>=2:
        barrel(1.79,1.68);plant(.23,1.83,level>=3)
        if level==3:
            # Low timber awning along the side; no fishing or water props.
            poly([(1.76,.98,13),(1.76,1.63,13),(1.99,1.63,9),(1.99,.98,9)],'#946c43',INK)
            for j in range(5):ln([(1.76,1+j*.14,13),(1.99,1+j*.14,9)],'#bf965d')
            for y in [1.02,1.61]:ln([(1.96,y,0),(1.96,y,9)],'#5c422d',2)
        if level>=3:
            # sheltered wood bench, planters and little steps
            block(.12,1.81,.62,1.96,0,3,('#87603b','#60452e','#b28a53'))
            for j in range(4):plant(.16+j*.12,1.88,True)
            block(.96,1.79,1.36,1.95,0,2,('#9e8b6c','#76684f','#bfae86'))
        if level==4:
            # stone garden border and a small side gable, premium silhouette
            for i in range(5):
                y=.32+i*.28;block(1.88,y,1.98,y+.22,0,3,('#a99f88','#827966','#c9bea0'))
            # small projecting roof over the entry, no change to footprint
            poly([(.87,1.77,23),(1.46,1.77,23),(1.46,1.99,17),(.87,1.99,17)],'#bc8c48',INK)
            for j in range(5):ln([(.91+j*.11,1.77,23),(.91+j*.11,1.99,17)],'#8b6035')
    return im

if __name__=='__main__':
    for n in range(1,5):create(n).save(ROOT/f'casa-{n}.png',optimize=True)
