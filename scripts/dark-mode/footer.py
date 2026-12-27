"""Cuts the night footer into the layers the scene moves. Run from the top of the
repo: footer.py pad, paint.sh layers, footer.py layers, paint.sh river,
footer.py river. The bridge from the layers step is only a guide for the river."""
import os, sys
import numpy as np
from PIL import Image,ImageFilter,ImageDraw
PG=22;O='public/mock-dark/footer/';os.makedirs(O,exist_ok=True);N='.context/dark-mode/';os.makedirs(N,exist_ok=True);step=sys.argv[1]
def edge(im):
    a=np.asarray(im.convert('L')).astype(float);gx=np.zeros_like(a);gy=np.zeros_like(a);gx[:,1:]=np.abs(np.diff(a,axis=1));gy[1:]=np.abs(np.diff(a,axis=0));g=np.minimum(gx+gy,60);return (g-g.mean())/g.std()
def fit(src,pad,box):
    "register the generated image to the padded input, then cut the original frame out"
    W,H=pad.size;S=800;h=round(S*H/W);D=edge(pad.resize((S,h),Image.Resampling.LANCZOS))
    w=lambda p,size:src.transform(size,Image.Transform.EXTENT,(p[2],p[3],p[2]+p[0],p[3]+p[1]),Image.Resampling.BICUBIC,fillcolor=(PG,)*3)
    sc=lambda p:(edge(w(p,(S,h)))*D).mean()
    p=[float(src.width),float(src.height),0.,0.];s=sc(p)
    for st in(16,8,4,2,1):
        imp=True
        while imp:
            imp=False
            for k in range(4):
                for d in(-st,st):
                    q=p[:];q[k]+=d;v=sc(q)
                    if v>s+1e-5:p,s,imp=q,v,True
    print('fit',[round(v) for v in p],src.size,'corr',round(s,3));return w(p,pad.size).crop(box)
def cut(im,flood):
    a=np.asarray(im).astype(float);d=np.abs(a-PG).max(2)
    al=np.clip((d-5)/22,0,1)
    if flood: # only the sky is see-through, not dark paint inside the buildings
        f=Image.fromarray((d>9).astype('uint8')*255).convert('L');ImageDraw.floodfill(f,(im.width//2,4),128)
        sky=Image.fromarray((np.asarray(f)==128).astype('uint8')*255).filter(ImageFilter.MaxFilter(5));al=np.where(np.asarray(sky)>0,al,1)
    al=al[...,None];c=np.where(al>0,(a-PG*(1-al))/np.maximum(al,.02),PG)
    return Image.fromarray(np.concatenate([np.clip(c,0,255),al*255],2).round().astype('uint8'),'RGBA')
def put(im,name,ws):
    for w in ws: im.resize((w,round(im.height*w/im.width)),Image.Resampling.LANCZOS).save(f'{O}{name}-{w}.webp',quality=84,method=6)
o=lambda p:Image.open(N+p).convert('RGB')
def pad(im,size,at,name):
    o=Image.new('RGB',size,(PG,)*3);o.paste(im.convert('RGB'),at);o.save(N+name)
flat=lambda i:(lambda g:(g.alpha_composite(i),g.convert('RGB'))[1])(Image.new('RGBA',i.size,(PG,)*3+(255,)))
day=lambda n:flat(Image.open('public/footer/'+n+'.webp').convert('RGBA'))
if step=='pad':
    pad(day('wide-front-2752'),(2752,1548),(0,106),'wide-front-in.png')
    pad(day('wide-bridge-2752'),(2752,1179),(0,255),'wide-bridge-in.png')
    pad(day('tall-front-1300'),(1528,1146),(114,0),'tall-front-in.png')
if step=='layers':
    f=cut(fit(o('wide-front.jpg'),o('wide-front-in.png'),(0,106,2752,1442)),True);put(f,'wide-front',(1600,2752))
    b=cut(fit(o('wide-bridge.jpg'),o('wide-bridge-in.png'),(0,255,2752,923)),False);put(b,'wide-bridge',(1600,2752))
    t=cut(fit(o('tall-front.jpg'),o('tall-front-in.png'),(114,0,1414,1146)),True);put(t,'tall-front',(1300,))
    # the phone's bridge is a crop of the wide one: find it
    tb=Image.open('public/footer/tall-bridge-1300.webp').convert('RGBA');wb=Image.open('public/footer/wide-bridge-2752.webp').convert('RGBA')
    T=flat(tb);WB=flat(wb);S=650;h=round(S*T.height/T.width);D=edge(T.resize((S,h)).filter(ImageFilter.GaussianBlur(1)))
    best=None
    ww=lambda im,p,size:im.transform(size,Image.Transform.EXTENT,(p[1],p[2],p[1]+p[0],p[2]+p[0]*T.height/T.width),Image.Resampling.BICUBIC)
    sc=lambda p:(edge(ww(WB,p,(S,h)).filter(ImageFilter.GaussianBlur(1)))*D).mean()
    for cw in range(1700,2752,75):
        for x in range(-200,700,50):
            for y in range(-50,300,40):
                v=sc((cw,x,y))
                if best is None or v>best[0]:best=(v,[cw,x,y])
    s,p=best
    for st in(24,12,6,3,1):
        imp=True
        while imp:
            imp=False
            for k in range(3):
                for d in(-st,st):
                    q=p[:];q[k]+=d;v=sc(q)
                    if v>s+1e-5:p,s,imp=q,v,True
    print('tall bridge',p,round(s,3))
    put(ww(b,p,(1300,305)),'tall-bridge',(1300,))
    def comp(n,size,rise,frame,at):
        w=size[0];o=Image.new('RGBA',size,(PG,)*3+(255,));o.alpha_composite(Image.open(O+f'{n}-bridge-{w}.webp').convert('RGBA'),(0,0),(0,rise))
        o.alpha_composite(Image.open(O+f'{n}-front-{w}.webp').convert('RGBA'));pad(o,frame,at,n+'-river-in.png')
    comp('wide',(2752,1336),0,(2752,1548),(0,106));comp('tall',(1300,1146),33,(1528,1146),(114,0))
if step=='river':
    w=cut(fit(o('wide-river.jpg'),o('wide-river-in.png'),(0,106,2752,1442)),False);put(w,'wide-bridge',(1600,2752))
    t=fit(o('tall-river.jpg'),o('tall-river-in.png'),(114,0,1414,1146));R=33
    tb=Image.open(O+'tall-bridge-1300.webp').convert('RGBA');g=Image.new('RGBA',(1300,1146+R),(PG,)*3+(255,));g.alpha_composite(tb,(0,0),(0,0,1300,R+6));top=g.convert('RGB')
    full=top.copy();full.paste(t,(0,R))
    # a short blend where the two paintings meet
    for k in range(6):
        y=R+k;full.paste(Image.blend(top.crop((0,y,1300,y+1)),t.crop((0,k,1300,k+1)),(k+1)/7),(0,y))
    cut(full,False).save(O+'tall-bridge-1300.webp',quality=84,method=6)
