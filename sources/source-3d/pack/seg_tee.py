import cv2, numpy as np
im=cv2.imread('/mnt/project-files/visuels/Idee T-shirt.png')
def seg(x0,x1,name):
  c=im[:,x0:x1].copy(); hsv=cv2.cvtColor(c,cv2.COLOR_BGR2HSV).astype(int)
  b,g,r=c[...,0].astype(int),c[...,1].astype(int),c[...,2].astype(int)
  green=(g>r+8)&(g>b+4)&(hsv[...,2]>25)
  m=green.astype(np.uint8)*255
  m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
  m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((25,25),np.uint8))
  n,lab,st,_=cv2.connectedComponentsWithStats(m)
  k=1+np.argmax(st[1:,4]); m=(lab==k).astype(np.uint8)*255
  cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
  cnt=max(cs,key=cv2.contourArea); m2=np.zeros_like(m); cv2.drawContours(m2,[cnt],-1,255,-1)
  m2=cv2.erode(m2,np.ones((3,3),np.uint8))
  rgba=cv2.cvtColor(c,cv2.COLOR_BGR2BGRA); rgba[...,3]=m2
  x,y,w,h=cv2.boundingRect(cnt); rgba=rgba[y:y+h,x:x+w]
  cv2.imwrite(name,rgba); print(name,w,h)
  prev=rgba.copy(); prev[prev[...,3]==0]=(0,0,255,255); cv2.imwrite('prev-'+name,prev)
seg(0,800,'tee-front.png')
seg(760,1536,'tee-back.png')
