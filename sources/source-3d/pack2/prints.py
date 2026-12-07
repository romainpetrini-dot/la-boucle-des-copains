import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
F='../site/fonts/'; BK=F+'HTxwL3I-JCGChYJ8VI-L6OO_au7B45L0_3E.ttf'; EB=F+'HTxwL3I-JCGChYJ8VI-L6OO_au7B47b1_3E.ttf'
L=np.array(Image.open('logo512.png').convert('RGB')).astype(np.float32)
# --- emblème (infini) : fond blanc extérieur rendu transparent
em=L[118:287,90:440]
white=(em.min(2)>232)
lab,_=ndimage.label(white)
border=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
outside=np.isin(lab,list(border))
a=(~outside).astype(np.float32)
def up(rgb,alpha,k):
  im=Image.fromarray(rgb.astype(np.uint8)).resize((rgb.shape[1]*k,rgb.shape[0]*k),Image.BICUBIC)
  al=Image.fromarray((alpha*255).astype(np.uint8)).resize(im.size,Image.BICUBIC).filter(ImageFilter.GaussianBlur(k*.35))
  al=al.point(lambda v: 0 if v<100 else (255 if v>155 else int((v-100)/55*255)))
  im=im.filter(ImageFilter.UnsharpMask(2,80,2)); im.putalpha(al); return im
emb=up(em,a,4)
# --- texte du logo : rendu net par quantification en 2 couleurs (vert foncé / orange)
tx=L[290:400,60:455]
dark=(tx.sum(2)<300)&(tx[...,1]>tx[...,0]-10)
orng=(tx[...,0]>200)&(tx[...,1]<140)&(tx[...,2]<90)
def crisp(mask,k=6):
  m=Image.fromarray((mask*255).astype(np.uint8)).resize((mask.shape[1]*k,mask.shape[0]*k),Image.BICUBIC).filter(ImageFilter.GaussianBlur(k*.5))
  return m.point(lambda v: 0 if v<110 else (255 if v>145 else int((v-110)/35*255)))
def text_logo(top_col,k=6):
  md=crisp(dark,k); mo=crisp(orng,k)
  im=Image.new('RGBA',md.size,(0,0,0,0))
  im.paste(Image.new('RGBA',md.size,top_col),(0,0),md); im.paste(Image.new('RGBA',md.size,(240,96,28,255)),(0,0),mo)
  return im.crop(im.getbbox())
def put(img,lg,cx,top,width):
  l=lg.resize((int(width),int(width*lg.height/lg.width)),Image.LANCZOS); img.alpha_composite(l,(int(cx-l.width/2),int(top))); return l.height
# zone d'impression : x [-.6,.6], y [-.55,.75] -> 1024 x 1110
W,H=1024,1110; ppu=W/1.2
X=lambda x:(x+.6)*ppu; Y=lambda y:(.75-y)*ppu
# avant : logo coeur (côté gauche du porteur = droite de l'image)
fr=Image.new('RGBA',(W,H),(0,0,0,0))
cx=X(.25); t=Y(.53); w=.29*ppu
hh=put(fr,emb,cx,t,w); put(fr,text_logo((255,255,255,255)),cx,t+hh+.012*ppu,w*.98)
fr.save('print-front.png')
# dos (dessiné tel que vu de dos)
bk=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(bk)
cx=X(0); t=Y(.56); w=.84*ppu
hh=put(bk,emb,cx,t,w); y=t+hh+.02*ppu
hh=put(bk,text_logo((255,255,255,255)),cx,y,w*1.0); y+=hh+.035*ppu
f1=ImageFont.truetype(EB,int(.062*ppu)); s='SAINT-GEORGES-D’ESPÉRANCHE'
tw=d.textlength(s,font=f1); d.text((cx-tw/2,y),s,font=f1,fill=(255,255,255,240)); y+=.095*ppu
# badge orange « 1ère édition · 2027 »
fb=ImageFont.truetype(BK,int(.07*ppu)); fs=ImageFont.truetype(BK,int(.04*ppu))
parts=[('1',fb,0),('ÈRE',fs,-.022*ppu),(' ÉDITION · 2027',fb,0)]
tw=sum(d.textlength(p,font=f) for p,f,_ in parts); bh=.1*ppu; pad=.04*ppu; sk=.02*ppu
d.polygon([(cx-tw/2-pad+sk,y),(cx+tw/2+pad+sk,y),(cx+tw/2+pad-sk,y+bh),(cx-tw/2-pad-sk,y+bh)],fill=(240,128,30,255))
xx=cx-tw/2
for p,f,dy in parts:
  d.text((xx,y+bh*.5+dy+.006*ppu),p,font=f,fill=(1,56,30,255),anchor='lm' if dy==0 else 'lm'); xx+=d.textlength(p,font=f)
bk.save('print-back.png')
for n in ('front','back'):
  Image.open(f'print-{n}.png').save(f'../site/pack-print-{n}.webp',quality=90,method=6)
prev=Image.new('RGBA',(W*2,H),(14,74,44,255)); prev.alpha_composite(fr,(0,0)); prev.alpha_composite(bk,(W,0)); prev.convert('RGB').resize((W,H//2)).save('prev-prints.png')
