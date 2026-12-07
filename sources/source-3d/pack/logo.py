import cv2, numpy as np
from PIL import Image
im=np.array(Image.open('../site/logo-512.webp').convert('RGB'))
h,w=im.shape[:2]; cut=289
nonwhite=(im.min(axis=2)<215).astype(np.uint8)*255
top=nonwhite[:cut].copy()
top=cv2.morphologyEx(top,cv2.MORPH_CLOSE,np.ones((13,13),np.uint8))
cs,_=cv2.findContours(top,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
filled=np.zeros_like(top); cv2.drawContours(filled,cs,-1,255,-1)
alpha=np.zeros((h,w),np.uint8); alpha[:cut]=np.maximum(cv2.erode(filled,np.ones((9,9),np.uint8)),nonwhite[:cut])
alpha[cut:]=cv2.dilate(nonwhite[cut:],np.ones((2,2),np.uint8))
alpha=cv2.GaussianBlur(alpha,(3,3),0)
rgb=im.copy(); g=rgb.astype(int)
dark=(g[...,1]>g[...,0]+10)&(g.sum(axis=2)<360)
rows=np.arange(h)[:,None]
rgb[dark&(rows>=cut)]=(255,255,255)
ys,xs=np.where(alpha>20)
out=np.dstack([rgb,alpha]); o=Image.fromarray(out).crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1)); o.save('logo-dark.png'); print(o.size)
prev=Image.new('RGB',o.size,(1,56,30)); prev.paste(o,(0,0),o); prev.save('prev-logo.png')
