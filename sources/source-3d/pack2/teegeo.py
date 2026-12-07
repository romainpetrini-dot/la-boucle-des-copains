# T-shirt "ghost mannequin" : volume plein -> coque -> marching cubes -> plis -> décimation -> binaire compact
import numpy as np, struct, sys
from scipy import ndimage
from skimage import measure
import fast_simplification as fs
h=0.0085
xs=np.arange(-1.12,1.12,h); ys=np.arange(-1.06,1.0,h); zs=np.arange(-.36,.36,h)
X,Y,Z=np.meshgrid(xs,ys,zs,indexing='ij')
# torse : section super-ellipse, largeur/profondeur selon la hauteur
def lerp(a,b,t): return a+(b-a)*np.clip(t,0,1)
w=np.where(Y<0.0, lerp(.60,.575,(Y+1.0)/1.0), lerp(.575,.6,(Y-0.0)/.45))
w=np.where(Y>.45, lerp(.6,.56,(Y-.45)/.35), w)
d=np.where(Y<.3, lerp(.17,.20,(Y+1)/1.3), lerp(.20,.16,(Y-.3)/.55))
zc=np.where(Y>.2, -.015*(Y-.2)/.6, 0)   # léger recul des épaules
p=2.4
sec=(np.abs(X)/w)**p+(np.abs(Z-zc)/d)**p
ax=np.abs(X)
nx,nz,ny0=.165,.135,.80
def drop(x,z):   # encolure arrondie, plus basse devant
  r=np.sqrt((x/.165)**2+((z-.025)/.135)**2); s=np.clip(((z-.025)/.135)/np.maximum(r,1e-3),0,1)
  return .095*s**1.5*np.exp(-(np.maximum(r-1,0)/.7)**2)
top=.82-.27*np.clip((ax-.14)/.44,0,1)**1.1-drop(X,Z)   # ligne d'épaule
torso=(sec<1)&(Y>-1.0)&(Y<top)
# manches : cylindres coniques aplatis
def sleeve(sx):
  A=np.array([.40*sx,.52,0.]); B=np.array([.98*sx,.12,0.])
  ab=B-A; L=np.linalg.norm(ab); u=ab/L
  P=np.stack([X-A[0],Y-A[1],Z-A[2]],-1)
  t=(P@u)/L
  perp=P-(t[...,None]*L)*u
  # repère : z (profondeur) et v dans le plan xy perpendiculaire à l'axe
  v=np.array([-u[1],u[0],0.]) if sx>0 else np.array([u[1],-u[0],0.])
  pv=perp@v; pz=perp[...,2]
  r=lerp(.24,.165,t)
  e=(pv/r)**2+(pz/(r*.78))**2
  return (e<1)&(t>-0.1)&(t<1.0), t, e
sR,tR,eR=sleeve(1); sL,tL,eL=sleeve(-1)
# col côtelé : anneau autour de l'encolure
nx,nz,ny0=.165,.135,.80
nr=np.sqrt((X/nx)**2+((Z-.025)/nz)**2)
solid=torso|sR|sL
# volume lissé (fusion douce), puis coque de 2 voxels
f=ndimage.gaussian_filter(solid.astype(np.float32),2.2)
inside=f>.5
inner=ndimage.binary_erosion(inside,iterations=3)
shell=inside&~inner
# ouvertures : encolure, bas, bout des manches
neck_hole=(nr<1)&(Y>top-.07)
shell&=~neck_hole
shell&=~(Y<-.985)
shell&=~((tR>.975)&(eR<2.2)); shell&=~((tL>.975)&(eL<2.2))
# bord de col : petit boudin
# col côtelé : boudin qui suit l'encolure
from scipy.spatial import cKDTree
ph=np.linspace(0,2*np.pi,400,endpoint=False); cx_=nx*1.02*np.cos(ph); cz_=.025+nz*1.02*np.sin(ph)
cy_=.82-.27*np.clip((np.abs(cx_)-.14)/.44,0,1)**1.1-drop(cx_,cz_)-.012
tree=cKDTree(np.stack([cx_,cy_,cz_],1))
near=(np.abs(X)<.3)&(Y>.55)&(np.abs(Z)<.3)
dd,_=tree.query(np.stack([X[near],Y[near],Z[near]],1))
ribm=np.zeros_like(shell); ribm[near]=dd<.024
shell|=ribm
F=ndimage.gaussian_filter(shell.astype(np.float32),1.0)
verts,faces,_,_=measure.marching_cubes(F,.5,spacing=(h,h,h))
verts+=np.array([xs[0],ys[0],zs[0]])
print('mc',len(verts),len(faces))
# lissage de Taubin (supprime l'effet d'escalier sans faire fondre le volume)
import scipy.sparse as sp
nv_=len(verts); e=np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]]); e=np.concatenate([e,e[:,::-1]])
Adj=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(nv_,nv_)).tocsr(); Adj.data[:]=1
deg=np.asarray(Adj.sum(1)).ravel(); Wm=sp.diags(1/np.maximum(deg,1))@Adj
for _ in range(12):
  for lam in (.5,-.53): verts=verts+lam*(Wm@verts-verts)
# plis : déplacement doux le long de la normale approchée (gradient)
fs_=ndimage.gaussian_filter(solid.astype(np.float32),3.0)
gx,gy,gz=np.gradient(fs_)
from scipy.ndimage import map_coordinates
idx=((verts-np.array([xs[0],ys[0],zs[0]]))/h).T
n=-np.stack([map_coordinates(g,idx,order=1) for g in (gx,gy,gz)],1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
x,y,z=verts.T
fold=(.007*np.sin(14*(x*.7+y*.7))*np.exp(-((np.abs(x)-.45)**2+(y-.35)**2)/.05)  # plis d'aisselle
     +.0015*np.sin(7*x+5*y)+.0012*np.sin(11*y-6*x))
# pas de plis sur le col
fold*=np.clip((.66-y)/.1,0,1)
verts=verts+n*fold[:,None]
v2,f2=fs.simplify(verts.astype(np.float32),faces.astype(np.int32),target_reduction=1-int(sys.argv[1])/len(faces))
print('dec',len(v2),len(f2))
mn=v2.min(0); mx=v2.max(0); sc=(mx-mn)/65535
q=np.round((v2-mn)/sc).astype(np.uint16)
with open(sys.argv[2],'wb') as o:
  o.write(struct.pack('<II',len(v2),len(f2))); o.write(struct.pack('<6f',*mn,*sc)); o.write(q.tobytes()); o.write(f2[:,[0,2,1]].astype(np.uint16 if len(v2)<65536 else np.uint32).tobytes())
# face extérieure (1) ou intérieure (0) de la coque, recalculée après décimation
idx=((v2-np.array([xs[0],ys[0],zs[0]]))/h).T
n=-np.stack([map_coordinates(g,idx,order=1) for g in (gx,gy,gz)],1); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
probe=((v2+n*2*h-np.array([xs[0],ys[0],zs[0]]))/h).T
fin=ndimage.gaussian_filter(inside.astype(np.float32),1.0)
outer=(map_coordinates(fin,probe,order=1)<.5).astype(np.uint8)
print('outer',outer.mean())
with open(sys.argv[2],'ab') as o: o.write(outer.tobytes())
