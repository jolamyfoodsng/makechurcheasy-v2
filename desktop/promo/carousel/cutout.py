import sys
from PIL import Image
from collections import deque
def cut(src,dst,tol=40):
    im=Image.open(src).convert('RGBA'); w,h=im.size; px=im.load()
    ok=lambda p:p[0]>255-tol and p[1]>255-tol and p[2]>255-tol
    seen=bytearray(w*h); q=deque()
    for x in range(w):
        for y in (0,h-1): q.append((x,y))
    for y in range(h):
        for x in (0,w-1): q.append((x,y))
    while q:
        x,y=q.popleft()
        if x<0 or y<0 or x>=w or y>=h or seen[y*w+x]: continue
        seen[y*w+x]=1
        if not ok(px[x,y]): continue
        px[x,y]=(255,255,255,0)
        q.extend(((x+1,y),(x-1,y),(x,y+1),(x,y-1)))
    bb=im.getbbox(); im=im.crop(bb); im.save(dst); print(dst,im.size)
cut(sys.argv[1],sys.argv[2])
