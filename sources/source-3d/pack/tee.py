import cv2, numpy as np
im=cv2.imread('ref2.png')
c=im[40:545,545:945].copy()
b,g,r=[c[...,i].astype(int) for i in range(3)]
green=((g>b+6)&(g>r+4))|((r>150)&(g>60)&(b<90))  # vert ou orange (liserés)
m=green.astype(np.uint8)*255
m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8))
n,lab,st,_=cv2.connectedComponentsWithStats(m); k=1+np.argmax(st[1:,4]); m=(lab==k).astype(np.uint8)*255
cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); cnt=max(cs,key=cv2.contourArea)
m2=np.zeros_like(m); cv2.drawContours(m2,[cnt],-1,255,-1)
x,y,w,h=cv2.boundingRect(cnt); print('bbox',x,y,w,h)
rgba=cv2.cvtColor(c,cv2.COLOR_BGR2BGRA); rgba[...,3]=m2
rgba=rgba[y:y+h,x:x+w]
cv2.imwrite('tee-front-raw.png',rgba)
prev=rgba.copy(); prev[prev[...,3]<128]=(0,0,255,255); cv2.imwrite('prev-tee.png',prev)
