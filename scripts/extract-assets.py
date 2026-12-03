import os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
import sys
SRC=sys.argv[1] if len(sys.argv)>1 else 'assets-src'; OUT='public/images'
for d in 'mascot worlds backgrounds icons achievements decorations'.split(): os.makedirs(f'{OUT}/{d}',exist_ok=True)
def comps(im, dil=3, min_area=900):
    a=np.array(im)[:,:,3]>40
    lab,n=ndi.label(ndi.binary_dilation(a,iterations=dil))
    res=[]
    for i,s in enumerate(ndi.find_objects(lab),1):
        mask=(lab[s]==i)&a[s]
        if mask.sum()<min_area: continue
        res.append((s,mask))
    return res
def save(im,mask,s,path,pad=4):
    c=np.array(im.crop((s[1].start,s[0].start,s[1].stop,s[0].stop)))
    keep=ndi.binary_dilation(mask,iterations=3)
    c[:,:,3]=np.where(keep,c[:,:,3],0)
    out=Image.fromarray(c); out=out.crop(out.getbbox())
    out=ImageOps_pad(out,pad); out.save(path.replace('.png','.webp'),'WEBP',quality=92,method=6); print(path.replace('.png','.webp'),out.size)
def ImageOps_pad(im,p):
    n=Image.new('RGBA',(im.width+2*p,im.height+2*p),(0,0,0,0)); n.paste(im,(p,p)); return n
def main_only(name,dest):
    im=Image.open(f'{SRC}/{name}.png').convert('RGBA'); cs=comps(im)
    s,m=max(cs,key=lambda c:c[1].sum()); save(im,m,s,f'{OUT}/{dest}.png')
for n in 'main happy thinking celebrating curious'.split(): main_only(f'mascot-{n}',f'mascot/{n}')
for n in 'arithmetic fractions equations geometry'.split(): main_only(f'island-{n}',f'worlds/{n}')
# achievement sheet (named game-icons.png) -> 10 icons, row-major
im=Image.open(f'{SRC}/game-icons.png').convert('RGBA')
cs=[c for c in comps(im,dil=2,min_area=1500) if c[0][1].start>30]  # drop left island sliver
cs.sort(key=lambda c:(round((c[0][0].start+c[0][0].stop)/2/100),c[0][1].start))
names=['medal-gold','medal-silver','medal-bronze','trophy','crown','chest','gem-purple','gem-blue','gem-yellow','book-sigma']
print(len(cs),'icon comps')
for (s,m),n in zip(cs,names): save(im,m,s,f'{OUT}/achievements/{n}.png')
# decorations strip
im=Image.open(f'{SRC}/game-decorations.png').convert('RGBA')
cs=[c for c in comps(im,dil=4,min_area=1500) if c[0][0].stop>60]  # drop top progress-bar sliver
cs.sort(key=lambda c:(c[0][1].start))
print(len(cs),'deco comps',[ (c[0][1].start,c[0][1].stop,c[0][0].start,c[0][0].stop) for c in cs])
im.save('/tmp/deco_rgba.png')
# map background
bg=Image.open(f'{SRC}/world-map.png').convert('RGBA'); a=np.array(bg)[:,:,3]>40
lab,n=ndi.label(a); s=ndi.find_objects(lab)[np.argmax(ndi.sum(a,lab,range(1,n+1)))]
bg.crop((s[1].start,s[0].start,s[1].stop,s[0].stop)).save(f'{OUT}/backgrounds/world-map.webp','WEBP',quality=92)
print('map',(s[1].stop-s[1].start,s[0].stop-s[0].start))
im=Image.open('/tmp/deco_rgba.png')
dn=['cloud-large','bush-flowers','rocks','cloud-small','bush','grass','signpost','banner','lantern-crystal','card-correct','card-wrong','card-trophy']
for (s,m),n in zip(cs,dn):
    if n.startswith('card'): 
        c=im.crop((s[1].start,s[0].start,s[1].stop,s[0].stop)); c.save(f'{OUT}/decorations/{n}.webp','WEBP',quality=92)
    else: save(im,m,s,f'{OUT}/decorations/{n}.png')
