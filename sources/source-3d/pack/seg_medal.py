import cv2, numpy as np
im=cv2.imread('/mnt/project-files/visuels/Earnd planche pack v5 provisoire.jpg')
H,W=im.shape[:2]; print(W,H)
def seg(x0,x1,y0,y1,name):
  c=im[y0:y1,x0:x1].copy()
  g=cv2.cvtColor(c,cv2.COLOR_BGR2GRAY)
  hsv=cv2.cvtColor(c,cv2.COLOR_BGR2HSV)
  m=((g>95)|((hsv[...,1]>90)&(hsv[...,2]>70))).astype(np.uint8)*255
  m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))
  # largest component, fill holes
  n,lab,st,_=cv2.connectedComponentsWithStats(m)
  k=1+np.argmax(st[1:,4]); m=(lab==k).astype(np.uint8)*255
  cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
  cnt=max(cs,key=cv2.contourArea); m2=np.zeros_like(m); cv2.drawContours(m2,[cnt],-1,255,-1)
  m2=cv2.erode(m2,np.ones((3,3),np.uint8))
  rgba=cv2.cvtColor(c,cv2.COLOR_BGR2BGRA); rgba[...,3]=m2
  x,y,w,h=cv2.boundingRect(cnt); rgba=rgba[y:y+h,x:x+w]
  cv2.imwrite(name,rgba); print(name,w,h)
  prev=rgba.copy(); prev[prev[...,3]==0]=(0,0,255,255); cv2.imwrite('prev-'+name,prev)
seg(110,640,368,1300,'medal-front.png')
seg(700,1235,368,1300,'medal-back.png')
