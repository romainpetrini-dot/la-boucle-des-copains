import numpy as np, cv2, json
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage
F='../site/fonts/'; BK=F+'HTxwL3I-JCGChYJ8VI-L6OO_au7B45L0_3E.ttf'; EB=F+'HTxwL3I-JCGChYJ8VI-L6OO_au7B47b1_3E.ttf'
src=Image.open('../pack/medal-front.png').convert('RGBA')
A=np.array(src); A[:52,...,3]=0          # on retire les deux tiges coupées (remplacées par une vraie bélière 3D)
A=A[46:]                                  # recadrage
h0,w0=A.shape[:2]
m=(A[...,3]>127).astype(np.uint8)
m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
# contour simplifié (coordonnées normalisées 0..1, y vers le haut)
cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); c=max(cs,key=cv2.contourArea)
ap=cv2.approxPolyDP(c,1.1,True)[:,0,:].astype(float)
pts=[[round(x/w0,4),round(1-y/h0,4)] for x,y in ap]
json.dump({'aspect':h0/w0,'pts':pts},open('medal-shape.json','w'))
print('contour',len(pts),'aspect',h0/w0)
K=1.5; W,H=int(w0*K),int(h0*K)
mask=Image.fromarray(m*255).resize((W,H),Image.BICUBIC).filter(ImageFilter.GaussianBlur(1)).point(lambda v:0 if v<100 else 255)
# --- recto : l'art d'origine agrandi et renforcé
fr=Image.fromarray(A).convert('RGB').resize((W,H),Image.LANCZOS).filter(ImageFilter.UnsharpMask(2.2,90,2))
# l'alpha déborde un peu : on prolonge les couleurs du bord
fr=fr.convert('RGBA'); fr.putalpha(255); fr.save('../site/pack-medal-front.webp',quality=86,method=6)
lum=np.array(fr.convert('L')).astype(np.float32)/255
def normal_map(hgt,strength):
  hgt=hgt.astype(np.float32)
  gx=cv2.Sobel(hgt,cv2.CV_32F,1,0,ksize=3); gy=cv2.Sobel(hgt,cv2.CV_32F,0,1,ksize=3)
  n=np.dstack([-gx*strength,gy*strength,np.ones_like(hgt)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
  return Image.fromarray(((n*.5+.5)*255).astype(np.uint8))
mk=np.array(mask).astype(np.float32)/255
# relief recto : hautes lumières = matière en relief, traits sombres = creux ; bord intérieur arrondi
hp=cv2.GaussianBlur(lum,(0,0),1.2)-cv2.GaussianBlur(lum,(0,0),10)
edge=np.clip(ndimage.distance_transform_edt(mk)/14,0,1)
hgt=hp*1.0+edge*.5
normal_map(cv2.GaussianBlur(hgt,(0,0),1.0),5).resize((W*2//3,H*2//3),Image.LANCZOS).save('../site/pack-medal-fn.webp',quality=80)
# --- verso, dessiné tel que vu de dos (silhouette miroir), puis retourné pour le stockage
mb=np.fliplr(mk)
rng=np.random.default_rng(3)
noise=rng.normal(0,1,(H,W)).astype(np.float32)
brush=cv2.GaussianBlur(noise,(0,0),sigmaX=18,sigmaY=.6)        # brossage horizontal
base=178+brush*22+np.linspace(10,-14,H)[:,None]
dist=ndimage.distance_transform_edt(mb)
rim=((dist>9)&(dist<15)).astype(np.float32)                     # filet du bord surélevé
rimf=cv2.GaussianBlur(rim,(0,0),1.2)
col=np.dstack([base,base,base*1.01]).clip(0,255)
col=col*(1-.35*rimf[...,None])
bk=Image.fromarray(col.astype(np.uint8)).convert('RGBA'); d=ImageDraw.Draw(bk)
cx=W/2
# emblème émaillé
L=np.array(Image.open('logo512.png').convert('RGB')).astype(np.float32)
em=L[118:287,90:440]; white=em.min(2)>232
lab,_=ndimage.label(white); border=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
ea=(~np.isin(lab,list(border))).astype(np.float32)
emb=Image.fromarray(em.astype(np.uint8)).resize((em.shape[1]*3,em.shape[0]*3),Image.BICUBIC).filter(ImageFilter.UnsharpMask(2,70,2))
ema=Image.fromarray((ea*255).astype(np.uint8)).resize(emb.size,Image.BICUBIC).filter(ImageFilter.GaussianBlur(1)).point(lambda v:0 if v<110 else 255)
emb.putalpha(ema)
ew=int(W*.70); emb=emb.resize((ew,int(ew*emb.height/emb.width)),Image.LANCZOS)
ey=int(H*.20); bk.alpha_composite(emb,(int(cx-ew/2),ey))
ink=(58,60,62,255); txtmask=Image.new('L',(W,H),0); dm=ImageDraw.Draw(txtmask)
def line(s,y,size,font=EB,sup=None):
  f=ImageFont.truetype(font,int(size))
  if sup:
    fs=ImageFont.truetype(font,int(size*.55)); a,b,c=sup
    tw=d.textlength(a,font=f)+d.textlength(b,font=fs)+d.textlength(c,font=f); x=cx-tw/2
    for s2,ff,dy in ((a,f,0),(b,fs,-size*.02),(c,f,0)):
      for dd in (d,dm): dd.text((x,y+dy),s2,font=ff,fill=ink if dd is d else 255)
      x+=d.textlength(s2,font=ff)
    return
  tw=d.textlength(s,font=f)
  for dd in (d,dm): dd.text((cx-tw/2,y),s,font=f,fill=ink if dd is d else 255)
s=W*.108
line('SAINT-GEORGES-',H*.44,s); line('D’ESPÉRANCHE',H*.44+s*1.05,s)
line(None,H*.612,s*1.12,sup=('1','ÈRE',' ÉDITION')); line('2027',H*.612+s*1.15,s*1.12)
line('BACKYARD',H*.795,s); line('12 H - 6 KM',H*.795+s*1.05,s)
bk.putalpha(Image.fromarray((mb*255).astype(np.uint8)))
bkf=bk.transpose(Image.FLIP_LEFT_RIGHT); bkf.putalpha(255)
bkf.save('../site/pack-medal-back.webp',quality=86,method=6)
# relief verso : texte gravé, emblème légèrement en relief, filet du bord
tm=np.array(txtmask).astype(np.float32)/255
emm=np.zeros((H,W),np.float32); emm[ey:ey+emb.height,int(cx-ew/2):int(cx-ew/2)+ew]=np.array(emb.split()[3])/255
hb=edge_b=np.clip(dist/14,0,1)*.5+rimf*.6-cv2.GaussianBlur(tm,(0,0),1.2)*.6+cv2.GaussianBlur(emm,(0,0),2)*.35+brush*.01
nb=normal_map(cv2.GaussianBlur(hb,(0,0),.8),5).transpose(Image.FLIP_LEFT_RIGHT)
# après miroir horizontal la composante x de la normale s'inverse
nba=np.array(nb).astype(np.int16); nba[...,0]=255-nba[...,0]; Image.fromarray(nba.astype(np.uint8)).resize((W*2//3,H*2//3),Image.LANCZOS).save('../site/pack-medal-bn.webp',quality=80)
prev=Image.new('RGB',(W*2+10,H),(40,50,60)); prev.paste(fr.convert('RGB'),(0,0),mask); prev.paste(bk.convert('RGB'),(W+10,0),Image.fromarray((mb*255).astype(np.uint8)))
prev.resize((prev.width//2,prev.height//2)).save('prev-medal.png')
print(W,H)
