# T-shirt photo (devant / dos) à partir de la capture de Romain : moitié gauche en miroir, impressions nettes posées dans le tissu
import numpy as np, cv2
from PIL import Image, ImageFilter
a=np.array(Image.open('../pack/tee-front-raw.png').convert('RGBA')); cx=192
left=a[:,:cx]; full=np.concatenate([left,left[:,::-1]],1)
K=2.5; H0,W0=full.shape[:2]; W,H=int(W0*K),int(H0*K)
rgb=cv2.resize(full[...,:3],(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32)
al=cv2.resize(full[...,3],(W,H),interpolation=cv2.INTER_CUBIC)
al=cv2.GaussianBlur(al,(0,0),1.0); al=np.clip((al.astype(np.float32)-110)*255/40,0,255)
rng=np.random.default_rng(7)
def grain(img):  # redonne le grain du jersey perdu à l'agrandissement
  g=rng.normal(0,1,img.shape[:2]).astype(np.float32); g=cv2.GaussianBlur(g,(0,0),.7)
  return np.clip(img*(1+.05*g[...,None]),0,255)
def lum(img): return (img@np.array([.299,.587,.114],np.float32))
def ink(base,prt,x,y,w):  # impression qui suit le tissu (plis, ombres, grain)
  p=prt.crop(prt.getbbox()); p=p.resize((int(w),int(w*p.height/p.width)),Image.LANCZOS)
  P=np.array(p).astype(np.float32); ph,pw=P.shape[:2]; x=int(x-pw/2); y=int(y)
  reg=base[y:y+ph,x:x+pw]; L=lum(reg); ref=cv2.GaussianBlur(L,(0,0),25)+1
  shade=np.clip((cv2.GaussianBlur(L,(0,0),1.5)/ref),.6,1.25)**.9
  col=P[...,:3]*shade[...,None]; aa=P[...,3:4]/255*.96
  base[y:y+ph,x:x+pw]=reg*(1-aa)+col*aa
front=grain(rgb.copy())
pf=Image.open('print-front.png'); pb=Image.open('print-back.png')
# logo coeur : à la place de celui de la photo (côté gauche du porteur)
ink(front,pf,W*.655,H*.30,W*.22)
# dos : encolure refermée (tissu recopié plus bas) + col côtelé redessiné
back=rgb.copy()
ny0,ny1=int(H*0.0),int(H*.235); nx0,nx1=int(W*.27),int(W*.73)
patch=back[ny0+int(H*.24):ny1+int(H*.24),nx0:nx1].copy()
m=np.zeros((H,W),np.float32)
cv2.ellipse(m,(W//2,int(H*.035)),(int(W*.225),int(H*.165)),0,0,180,1,-1)
m[:int(H*.035),int(W*.285):int(W*.715)]=1
mi=(cv2.dilate(m,np.ones((9,9)))>0).astype(np.uint8)
sm=cv2.resize(back.clip(0,255).astype(np.uint8),(W//4,H//4),interpolation=cv2.INTER_AREA); msm=cv2.resize(mi,(W//4,H//4),interpolation=cv2.INTER_NEAREST)
inp=cv2.resize(cv2.inpaint(sm,msm,9,cv2.INPAINT_TELEA),(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32)
mf=cv2.GaussianBlur(mi.astype(np.float32),(0,0),6)[...,None]
back=back*(1-mf)+inp*mf
# col vu de dos : bande côtelée légèrement courbe + liseré orange
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
u=(xx-W/2)/(W*.235); curve=H*.03+H*.018*u**2
band=(np.abs(u)<1)&(yy>curve)&(yy<curve+H*.026)
bandf=cv2.GaussianBlur(band.astype(np.float32),(0,0),1.2)
rib=.82+.18*np.abs(np.sin(xx*.9))
back=back*(1-bandf[...,None]*(1-rib[...,None])*.6)
line=np.exp(-((yy-(curve+H*.0045))/(H*.0028))**2)*(np.abs(u)<1.02)
back=back*(1-line[...,None]*.9)+np.array([226,96,28],np.float32)*line[...,None]*.9
# bord supérieur du col : silhouette nette et régulière
alb=al.copy(); au=np.abs(u); top=curve-H*.004+H*.035*np.clip((au-.8)/.25,0,1)**2; inn=au<1.08
rowc=np.clip((curve+H*.035).astype(int),0,H-1)
fill=back[rowc,np.arange(W)[None,:].repeat(H,0)]
up=(inn&(yy<curve+H*.0015))[...,None]
back=np.where(up,fill*.92,back)
edge=np.clip((yy-top)/1.5+.5,0,1)*255
alb[inn]=np.maximum(np.where(yy[inn]>top[inn]+2,255,0),edge[inn]) if False else edge[inn]
back=grain(back)
ink(back,pb,W*.5,H*.21,W*.56)
for name,img,A in (('front',front,al),('back',back,alb)):
  out=np.dstack([img.clip(0,255).astype(np.uint8),A.astype(np.uint8)])
  Image.fromarray(out,'RGBA').save(f'../site/pack-tee-{name}.webp',quality=88,method=6)
prev=Image.new('RGB',(W*2,H),(1,21,12))
for i,n in enumerate(('front','back')): im=Image.open(f'../site/pack-tee-{n}.webp'); prev.paste(im,(i*W,0),im)
prev.resize((W*2//3,H//3)).save('prev-tee.png'); print(W,H)
