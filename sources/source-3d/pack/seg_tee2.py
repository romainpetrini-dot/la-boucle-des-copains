import cv2, numpy as np
im=cv2.imread('/mnt/project-files/visuels/Idee T-shirt.png')
H,W=im.shape[:2]
def seg(rect,name,clipx=None):
  mask=np.zeros((H,W),np.uint8); bg=np.zeros((1,65),np.float64); fg=np.zeros((1,65),np.float64)
  cv2.grabCut(im,mask,rect,bg,fg,6,cv2.GC_INIT_WITH_RECT)
  m=np.where((mask==1)|(mask==3),255,0).astype(np.uint8)
  if clipx: m[:,clipx[0]:clipx[1]]=0
  m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((7,7),np.uint8))
  n,lab,st,_=cv2.connectedComponentsWithStats(m); k=1+np.argmax(st[1:,4]); m=(lab==k).astype(np.uint8)*255
  cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); cnt=max(cs,key=cv2.contourArea)
  m2=np.zeros_like(m); cv2.drawContours(m2,[cnt],-1,255,-1); m2=cv2.GaussianBlur(m2,(3,3),0)
  rgba=cv2.cvtColor(im,cv2.COLOR_BGR2BGRA); rgba[...,3]=m2
  x,y,w,h=cv2.boundingRect(cnt); rgba=rgba[y:y+h,x:x+w]; cv2.imwrite(name,rgba); print(name,x,y,w,h)
  prev=rgba.copy(); prev[prev[...,3]<128]=(0,0,255,255); cv2.imwrite('prev-'+name,prev)
seg((10,30,800,975),'tee-front.png',(790,W))
seg((775,30,755,975),'tee-back.png',(0,778))
