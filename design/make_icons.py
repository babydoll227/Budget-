# Generates the app icons. Run: python3 design/make_icons.py  (needs Pillow)
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import math, os
OUT=os.path.join(os.path.dirname(__file__),'..','public')
TOP=(52,170,255); BOT=(64,72,226)   # sky blue -> indigo, iOS-like vertical gradient

def gradient(S):
    g=Image.new('RGB',(S,S))
    px=g.load()
    for y in range(S):
        for x in range(S):
            t=min(1,max(0,(y*0.85+x*0.15)/S))
            px[x,y]=tuple(int(TOP[i]+(BOT[i]-TOP[i])*t) for i in range(3))
    return g

def glyph(S, scale):
    """Three-segment allocation ring + a centred dot: 'where your money goes'."""
    L=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(L)
    cx=cy=S/2; R=S*0.30*scale; w=S*0.085*scale
    box=[cx-R,cy-R,cx+R,cy+R]
    gap=13  # visible gap in degrees between segments
    rc=R-w/2; cap=math.degrees((w/2)/rc)
    segs=[(-90, 130, 255), (130, 215, 205), (215, 270, 150)]
    for a0,a1,al in segs:
        a0=a0+gap/2+cap; a1=a1-gap/2-cap
        # stamp discs along the centre line -> perfectly round-capped stroke
        lay=Image.new('L',(S,S),0); ld=ImageDraw.Draw(lay)
        steps=int(abs(a1-a0)*rc*math.pi/180/1.5)+2
        for i in range(steps+1):
            a=math.radians(a0+(a1-a0)*i/steps); x=cx+rc*math.cos(a); y=cy+rc*math.sin(a)
            ld.ellipse([x-w/2,y-w/2,x+w/2,y+w/2],fill=al)
        L=Image.alpha_composite(L,Image.merge('RGBA',(lay.point(lambda v:255),)*3+(lay,)))
    d=ImageDraw.Draw(L)
    r2=S*0.075*scale
    d.ellipse([cx-r2,cy-r2,cx+r2,cy+r2],fill=(255,255,255,255))
    return L

def squircle_mask(S, n=5.0, pad=0):
    m=Image.new('L',(S,S),0); px=m.load(); a=S/2-pad
    for y in range(S):
        for x in range(S):
            u=abs((x+0.5-S/2)/a); v=abs((y+0.5-S/2)/a)
            if u**n+v**n<=1: px[x,y]=255
    return m

def make(size, kind):
    SS=4; S=size*SS
    bg=gradient(S).convert('RGBA')
    # soft top sheen
    sheen=Image.new('RGBA',(S,S),(255,255,255,0)); ImageDraw.Draw(sheen).ellipse([-S*0.3,-S*0.75,S*1.3,S*0.45],fill=(255,255,255,0))
    bg=Image.alpha_composite(bg,sheen)
    scale={'any':1.0,'apple':1.0,'maskable':0.78}[kind]
    gl=glyph(S,scale)
    shadow=gl.split()[3].filter(ImageFilter.GaussianBlur(S*0.012))
    sh=Image.new('RGBA',(S,S),(20,20,80,0)); sh.putalpha(shadow.point(lambda v:int(v*0.35)))
    bg=Image.alpha_composite(bg,sh); bg=Image.alpha_composite(bg,gl)
    if kind=='any':   # rounded squircle with transparent corners for desktop/launcher 'any' icons
        mask=squircle_mask(S,5.0,pad=int(S*0.02))
        out=Image.new('RGBA',(S,S),(0,0,0,0)); out.paste(bg,(0,0),mask); bg=out
    else:
        bg=bg.convert('RGB')   # full-bleed, opaque: the OS applies its own mask
    return bg.resize((size,size),Image.LANCZOS)

make(192,'any').save(f'{OUT}/icon-192.png')
make(512,'any').save(f'{OUT}/icon-512.png')
make(192,'maskable').save(f'{OUT}/icon-maskable-192.png')
make(512,'maskable').save(f'{OUT}/icon-maskable-512.png')
make(180,'apple').save(f'{OUT}/apple-touch-icon.png')
make(1024,'apple').save(os.path.join(os.path.dirname(__file__),'app-store-icon-1024.png'))
print('ok')
