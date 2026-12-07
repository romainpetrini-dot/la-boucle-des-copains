import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
S=2.5
a=Image.open('tee-front-raw.png').convert('RGBA'); cx=192
left=a.crop((0,0,cx,a.height)); full=Image.new('RGBA',(cx*2,a.height),(0,0,0,0)); full.paste(left,(0,0)); full.paste(left.transpose(Image.FLIP_LEFT_RIGHT),(cx,0))
W,H=int(full.width*S),int(full.height*S); base=full.resize((W,H),Image.LANCZOS)
# léger lissage du bruit d'agrandissement
rgb=base.convert('RGB').filter(ImageFilter.GaussianBlur(0.8)); al=base.split()[3]
base=Image.merge('RGBA',(*rgb.split(),al))
logo=Image.open('logo-dark.png')
def put(img,lg,w,x,y):
  l=lg.resize((int(w),int(w*lg.height/lg.width)),Image.LANCZOS); img.alpha_composite(l,(int(x),int(y))); return l.height
front=base.copy(); put(front,logo,100*S,214*S,124*S)
front.save('../site/pack-tee-front.webp',quality=82)
back=base.copy()
F='../site/fonts/'
import glob
fonts=sorted(glob.glob(F+'HTx*.ttf'))+sorted(glob.glob(F+'rP2*.ttf'))
print(fonts)
EB=F+'HTxwL3I-JCGChYJ8VI-L6OO_au7B47b1_3E.ttf'; BK=F+'HTxwL3I-JCGChYJ8VI-L6OO_au7B45L0_3E.ttf'
d=ImageDraw.Draw(back)
cxp=back.width/2
lh=put(back,logo,215*S,cxp-215*S/2,95*S)
y=95*S+lh+14*S
y+=4*S
f2=ImageFont.truetype(BK,int(26*S)); t2='1RE ÉDITION · 2027'
tw=d.textlength(t2,font=f2); pad=12*S; bh=36*S
d.polygon([(cxp-tw/2-pad+6*S,y),(cxp+tw/2+pad+6*S,y),(cxp+tw/2+pad-6*S,y+bh),(cxp-tw/2-pad-6*S,y+bh)],fill=(240,128,30,255))
d.text((cxp-tw/2,y+5*S),t2,font=f2,fill=(1,56,30,255))
back.save('../site/pack-tee-back.webp',quality=82)
print(front.size)
# médaille
mf=Image.open('medal-front.png').convert('RGBA'); mb=Image.open('medal-back.png').convert('RGBA')
mf.save('../site/pack-medal-front.webp',quality=85)
fa=np.array(mf)[...,3]; mask=Image.fromarray(fa).transpose(Image.FLIP_LEFT_RIGHT)
bb=mb.resize(mf.size,Image.LANCZOS)
silver=Image.new('RGBA',mf.size,(176,176,172,255)); silver.alpha_composite(bb)
silver.putalpha(mask)
silver.save('../site/pack-medal-back.webp',quality=85)
