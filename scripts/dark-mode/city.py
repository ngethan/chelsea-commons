"""Lines the night city up with the daytime one and cuts it out of its paper.
Run from the top of the repo: city.py pad, paint.sh city, city.py cut."""
import os, sys
import numpy as np
from PIL import Image,ImageFilter
PAGE=22
D='.context/dark-mode/';os.makedirs(D,exist_ok=True)
day=Image.open('public/painted/rise-2752.webp').convert('RGB');W,H=day.size
if sys.argv[1]=='pad':
    o=Image.new('RGB',(2837,H),(255,)*3);o.paste(day);o.save(D+'city-in.png');sys.exit()
N=Image.open(D+'city.jpg').convert('RGB')
S=688;h=round(S*H/W)
def edge(im):
    a=np.asarray(im.convert('L')).astype(float);gx=np.zeros_like(a);gy=np.zeros_like(a);gx[:,1:]=np.abs(np.diff(a,axis=1));gy[1:]=np.abs(np.diff(a,axis=0));g=np.minimum(gx+gy,60);return (g-g.mean())/g.std()
D=edge(day.resize((S,h),Image.Resampling.LANCZOS))
def warp(cw,ch,x,y,size): return N.transform(size,Image.Transform.EXTENT,(x,y,x+cw,y+ch),Image.Resampling.BICUBIC,fillcolor=(PAGE,)*3)
def score(p): return (edge(warp(*p,(S,h)))*D).mean()
p=[2752*3168/2837,1344.,0.,0.];s=score(p)
for st in (24,12,6,3,1.5,.7):
    imp=True
    while imp:
        imp=False
        for k in range(4):
            for d in(-st,st):
                q=p[:];q[k]+=d;v=score(q)
                if v>s+1e-5:p,s,imp=q,v,True
print('fit',[round(v,1) for v in p],'corr',round(s,3))
A=np.asarray(warp(*p,(W,H))).astype(float)
# paper is exactly the page color wherever the day painting is bare and the night one is dark
bare=np.asarray(day).min(2)>=246
near=np.abs(A-PAGE).max(2)
m=np.where(bare,np.clip((34-near)/14,0,1),np.clip((7-near)/4,0,1))
m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.6))).astype(float)[...,None]/255
A=A*(1-m)+PAGE*m
out=Image.fromarray((A+.5).astype('uint8'));os.makedirs('public/mock-dark',exist_ok=True)
sky=np.asarray(out)[:300,:1900];print('sky range',sky.min(),sky.max(),'bottom row',np.asarray(out)[-3:].min(),np.asarray(out)[-3:].max(), 'left/right col max top',np.asarray(out)[:400,:3].max(),np.asarray(out)[:500,-3:].max())
out.crop((round(2080/3840*W),0,round(3712/3840*W),H)).resize((1200,1242),Image.Resampling.LANCZOS).save('public/mock-dark/rise-tall.webp',quality=84,method=6)
for w in(1600,2752):out.resize((w,round(H*w/W)),Image.Resampling.LANCZOS).save(f'public/mock-dark/rise-{w}.webp',quality=84,method=6)
