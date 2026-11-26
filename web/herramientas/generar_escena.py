"""Genera web/js/escena_geometria.js: geometria SVG de la escena 3D (perspectiva simetrica).

Uso: python3 web/herramientas/generar_escena.py
Las partes estaticas salen como cadenas SVG; pieza, aletas y cubos se separan en
grupos para que web/js/escena.js los muestre u oculte. Sin texto; los colores son
variables CSS definidas en web/css/escena.css."""
import math,re
D=1500.0; HC=800.0
SCL={'sc':1.0}; BELT_SC=1.45; BOFF=70
def f(n): return f"{n:.1f}"
def alpha(c,p): return f"color-mix(in srgb,{c} {p}%,transparent)"
def V(n): return f"var(--{n})"
def mix(a,b,t): return f"color-mix(in srgb,{b} {t*100:.0f}%,{a})"
# normalized projection
def pn(x,y,z): w=1/(D-y); return (x*w,(HC-z)*w)
PLATE_Y0,PLATE_Y1=150,680
topn=pn(0,330,262)[1]; botn=pn(0,PLATE_Y1,-14)[1]
F=(392-8)/(botn-topn); OY=8-topn*F
def P(x,y,z=0):
    k=SCL['sc']
    if k!=1.0: y=(y-140)*k+140+BOFF; x*=k; z*=k
    a,b=pn(x,y,z); return (a*F,b*F+OY)
HW=min(362*(D-PLATE_Y1)/F,330)  # plate half width so front edge fits
def pts(l): return " ".join(f"{f(a)},{f(b)}" for a,b in l)
def poly(l3,fill,seam=True,hl=False,cls=''):
    l=[P(*p) for p in l3]
    st=f"fill:{fill};"
    if hl: st+=f"stroke:{alpha(V('white'),34)};stroke-width:.7;stroke-linejoin:round;"
    elif seam: st+=f"stroke:{fill};stroke-width:.6;stroke-linejoin:round;"
    c=f' class="{cls}"' if cls else ''
    return f'<polygon{c} points="{pts(l)}" style="{st}"/>'
def box(x0,x1,y0,y1,z0,z1,m):
    top,fr,sd=m; o=''
    if x0>0: o+=poly([(x0,y0,z0),(x0,y1,z0),(x0,y1,z1),(x0,y0,z1)],sd)
    if x1<0: o+=poly([(x1,y0,z0),(x1,y1,z0),(x1,y1,z1),(x1,y0,z1)],sd)
    o+=poly([(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)],fr)
    o+=poly([(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1)],top,hl=True)
    return o
def prism(plan,z0,z1,m):
    top,fr,sd=m; n=len(plan)
    cx=sum(p[0] for p in plan)/n; cy=sum(p[1] for p in plan)/n; o=''
    for i in range(n):
        a=plan[i]; b=plan[(i+1)%n]
        nx,ny=(b[1]-a[1]),-(b[0]-a[0])
        if nx*((a[0]+b[0])/2-cx)+ny*((a[1]+b[1])/2-cy)<0: nx,ny=-nx,-ny
        mx,my=(a[0]+b[0])/2,(a[1]+b[1])/2
        if nx*(0-mx)+ny*(D-my)>0:
            L=math.hypot(nx,ny)
            o+=poly([(a[0],a[1],z0),(b[0],b[1],z0),(b[0],b[1],z1),(a[0],a[1],z1)],fr if abs(ny)/L>abs(nx)/L else sd)
    return o+poly([(x,y,z1) for x,y in plan],top,hl=True)
def rotrect(p,ang,L,T):
    a=math.radians(ang); d=(-math.sin(a),math.cos(a)); n=(d[1],-d[0]); h=T/2
    return [(p[0]-n[0]*h,p[1]-n[1]*h),(p[0]+d[0]*L-n[0]*h,p[1]+d[1]*L-n[1]*h),(p[0]+d[0]*L+n[0]*h,p[1]+d[1]*L+n[1]*h),(p[0]+n[0]*h,p[1]+n[1]*h)]
def hull(p):
    p=sorted(set(p))
    def cr(o,a,b): return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    lo=[]
    for q in p:
        while len(lo)>1 and cr(lo[-2],lo[-1],q)<=0: lo.pop()
        lo.append(q)
    up=[]
    for q in reversed(p):
        while len(up)>1 and cr(up[-2],up[-1],q)<=0: up.pop()
        up.append(q)
    return lo[:-1]+up[:-1]
STEEL_M=(V('steel-l'),V('steel'),mix(V('navy'),V('steel'),.35))
NAVY_M=(V('steel'),V('navy'),V('navy-d'))
DARK_M=(V('navy-l'),V('navy-2'),V('navy-d'))
SLATE_M=(V('slate-xl'),V('slate-l'),V('slate'))
PAPER_M=(V('paper-xl'),V('paper-m'),V('paper-s'))
SIG_M=(V('signal-l'),V('signal'),V('signal-d'))
OK_M=(V('ok-l'),V('ok'),V('ok-d'))
Z0=38
BW=150; BY0,BY1=550,665; BXC={'A':-235,'R':0,'B':235}; NCUBOS=15
CUBE={'A':PAPER_M,'R':SLATE_M,'B':PAPER_M}
def circ(cx,cy,z,r,n=40): return [(cx+r*math.cos(2*math.pi*i/n),cy+r*math.sin(2*math.pi*i/n),z) for i in range(n)]

def bin_(k):
    """Devuelve (atras, cubos, delante); cubos en orden de pintado, cada uno con su indice de llenado."""
    xc=BXC[k]; x0,x1=xc-BW/2,xc+BW/2; T=8
    atras=box(x0,x1,BY0,BY1,0,6,DARK_M)
    atras+=box(x0,x1,BY0,BY0+T,6,52,NAVY_M)
    walls=[('L',x0,x0+T),('R',x1-T,x1)]
    walls.sort(key=lambda w:-abs((w[1]+w[2])/2))   # pared lejana primero
    ys0,ys1=BY0+T,BY1-T
    atras+=box(walls[0][1],walls[0][2],ys0,ys1,6,52,NAVY_M)
    cs=[]; rem=NCUBOS; layer=0; row=0; idx=0
    while rem>0:
        take=min(rem,9); i=0
        while i<take:
            r=min(3,take-i); xs={3:[-34,0,34],2:[-17,17],1:[0]}[r]
            for dx in xs: cs.append((xc+dx,BY0+T+19+row*38,6+layer*30,idx)); idx+=1
            i+=r; row+=1
        rem-=take; layer+=1; row=0
    cs.sort(key=lambda c:(c[2],c[1],-abs(c[0])))
    cubos=[(i,box(cx-14,cx+14,cy-14,cy+14,cz,cz+28,CUBE[k])) for cx,cy,cz,i in cs]
    delante=box(walls[1][1],walls[1][2],ys0,ys1,6,52,NAVY_M)
    delante+=box(x0,x1,BY1-T,BY1,6,52,NAVY_M)
    return atras,cubos,delante

VW,VH=740,400
CY=215        # centro del lector sobre la banda
CYC=255       # centro de la pieza al llegar a la compuerta
Z0=38

def sensores(sy,BO):
    o=''
    for s in (-1,1):
        a,b=sorted((s*(BO+2),s*(BO+16))); o+=box(a,b,sy-11,sy+11,Z0,Z0+24,SLATE_M)
        ea,eb=sorted((s*(BO-2),s*(BO+2)))
        for ey in (-5,5): o+=box(ea,eb,sy+ey-3,sy+ey+3,Z0+8,Z0+16,DARK_M)
    return o

def estatica_atras():
    p='esc'
    o=''
    pl=[(-HW,PLATE_Y0),(HW,PLATE_Y0),(HW,PLATE_Y1),(-HW,PLATE_Y1)]
    o+=prism(pl,-14,0,(V('paper-l'),V('paper-s'),V('paper-d')))
    o+=f'<polygon points="{pts([P(x,y,0) for x,y in pl])}" style="fill:url(#{p}-gnd)"/>'
    def sh(x0,x1,y0,y1,op=.22,dy=14):
        return f'<polygon points="{pts([P(x0,y0+dy,0),P(x1,y0+dy,0),P(x1,y1+dy,0),P(x0,y1+dy,0)])}" style="fill:var(--shadow);opacity:{op}" filter="url(#{p}-blur)"/>'
    BH=78; YB0=140; YB1=335
    for k in ('A','R','B'): o+=sh(BXC[k]-BW/2,BXC[k]+BW/2,BY0,BY1,.22)
    SCL['sc']=BELT_SC
    o+=sh(-BH-12,BH+12,YB0,YB1,.26)
    for ly in (165,240,310):
        for sx in (-1,1):
            a,b=sorted((sx*(BH-4),sx*(BH+4))); o+=box(a,b,ly-6,ly+6,0,24,SLATE_M)
    BO=BH+9
    o+=box(-BO,BO,YB0,YB1,24,Z0,NAVY_M)
    o+=box(-BO,-BH,YB0,YB1,Z0,Z0+8,SLATE_M)+box(BH,BO,YB0,YB1,Z0,Z0+8,SLATE_M)
    o+=box(-BH,BH,YB0,YB1,Z0-1,Z0,STEEL_M)
    o+=poly([(-BH,YB0,Z0),(BH,YB0,Z0),(BH,YB1,Z0),(-BH,YB1,Z0)],mix(V('steel'),V('navy'),.25),seam=False)
    PITCH=40; NG=6
    for k in range(NG):
        g=f'<g class="{p}-tg {p}-tg{k}" style="animation-delay:{k*1.2/NG:.2f}s">'
        j=-1
        while True:
            y=j*PITCH+k*PITCH/NG; j+=1
            if y+5>YB1: break
            if y<YB0: continue
            g+=poly([(-BH,y,Z0),(BH,y,Z0),(BH,y+5,Z0),(-BH,y+5,Z0)],mix(V('steel'),V('steel-l'),.6),seam=False)
        o+=g+'</g>'
    o+=poly([(-BH,CY-36,Z0),(BH,CY-36,Z0),(BH,CY+36,Z0),(-BH,CY+36,Z0)],f"url(#{p}-patch)",seam=False)
    gl=[P(*q) for q in circ(0,CY,Z0,150)]
    o+=f'<polygon class="{p}-halo" points="{pts(gl)}" style="fill:url(#{p}-glow)"/>'
    for i,r in enumerate((34,50,66)):
        o+=f'<polygon class="{p}-ring {p}-r{i}" points="{pts([P(*q) for q in circ(0,CY,Z0,r)])}" fill="none" style="stroke:var(--signal);stroke-width:2.6"/>'
    o+=sensores(160,BO)
    AY0,AY1=CY-15,CY+15; AX0,AX1=BO+6,BO+26
    for s in (-1,1):
        a,b=sorted((s*AX0,s*AX1)); o+=box(a,b,AY0,AY1,0,176,STEEL_M)
    return o,(BO,AX1,AY0,AY1)

def pieza(cy):
    return box(-32,32,cy-26,cy+26,Z0,Z0+48,SIG_M)

def cono():
    cone=hull([P(-26,CY-4,128),P(26,CY-4,128),P(-26,CY+4,128),P(26,CY+4,128),P(-32,CY-24,Z0+48),P(32,CY-24,Z0+48),P(-32,CY+24,Z0+48),P(32,CY+24,Z0+48)])
    return f'<polygon points="{pts(cone)}" style="fill:url(#esc-cone)"/>'

def arco(BO,AX1,AY0,AY1):
    o=sensores(300,BO)+box(-AX1,AX1,AY0,AY1,152,176,STEEL_M)
    o+=box(-38,38,CY-8,CY+8,130,152,NAVY_M)+'<g class="esc-cabeza">'+box(-30,30,CY-6,CY+6,123,130,SIG_M)+'</g>'
    o+=box(-6,6,AY0,AY1,176,184,OK_M)
    return o

# Aletas: pivote a +-24, largo 56. Tres poses por aleta (centro, A, B); el navegador
# muestra una y las otras se desvanecen.
POSES={'centro':{-1:34,1:-34},'A':{-1:62,1:34},'B':{-1:-34,1:-62}}
def aleta(px_,ang):
    o=prism(rotrect((px_,320),ang,56,2.2),Z0,Z0+26,PAPER_M)
    o+=box(px_-9,px_+9,311,329,Z0+26,Z0+36,NAVY_M)+box(px_-3.5,px_+3.5,316,324,Z0+36,Z0+41,SLATE_M)
    return o

def defs():
    p='esc'
    o=f'<filter id="{p}-blur" x="-30%" y="-40%" width="160%" height="190%"><feGaussianBlur stdDeviation="7"/></filter>'
    o+=f'<radialGradient id="{p}-gnd" cx=".5" cy=".55" r=".75"><stop offset="0" style="stop-color:var(--white);stop-opacity:.6"/><stop offset="1" style="stop-color:var(--white);stop-opacity:0"/></radialGradient>'
    o+=f'<radialGradient id="{p}-glow"><stop offset="0" style="stop-color:var(--signal);stop-opacity:.6"/><stop offset=".55" style="stop-color:var(--signal);stop-opacity:.16"/><stop offset="1" style="stop-color:var(--signal);stop-opacity:0"/></radialGradient>'
    o+=f'<linearGradient id="{p}-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--signal);stop-opacity:.7"/><stop offset="1" style="stop-color:var(--signal);stop-opacity:.12"/></linearGradient>'
    o+=f'<linearGradient id="{p}-patch" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:var(--signal);stop-opacity:0"/><stop offset=".5" style="stop-color:var(--signal);stop-opacity:.42"/><stop offset="1" style="stop-color:var(--signal);stop-opacity:0"/></linearGradient>'
    return o

def generar():
    atras,(BO,AX1,AY0,AY1)=estatica_atras()
    SCL['sc']=BELT_SC
    g={'viewBox':f"{-VW//2} 0 {VW} {VH}",'defs':defs(),'atras':atras,
       'piezaLector':pieza(CY),'piezaCompuerta':pieza(CYC),'cono':cono(),'arco':arco(BO,AX1,AY0,AY1),
       'aletas':{pose:''.join(aleta(px_,POSES[pose][s]) for px_,s in ((-24,-1),(24,1))) for pose in POSES}}
    SCL['sc']=1.0
    g['bins']={k:dict(zip(('atras','cubos','delante'),bin_(k))) for k in ('A','B','R')}
    return g

def js(g):
    import json
    j=lambda x:json.dumps(x,ensure_ascii=False)
    o='// Generado por web/herramientas/generar_escena.py; no editar a mano.\n'
    o+=f'export const VIEWBOX = {j(g["viewBox"])};\nexport const DEFS = {j(g["defs"])};\nexport const ATRAS = {j(g["atras"])};\n'
    o+=f'export const PIEZA_LECTOR = {j(g["piezaLector"])};\nexport const PIEZA_COMPUERTA = {j(g["piezaCompuerta"])};\n'
    o+=f'export const CONO = {j(g["cono"])};\nexport const ARCO = {j(g["arco"])};\n'
    o+=f'export const ALETAS = {j(g["aletas"])};\n'
    # contenedores en el orden de pintado original: A, B, R
    bins={k:{'atras':v['atras'],'cubos':[[i,s] for i,s in v['cubos']],'delante':v['delante']} for k,v in g['bins'].items()}
    o+=f'export const CONTENEDORES = {j(bins)};\nexport const ORDEN_CONTENEDORES = ["A", "B", "R"];\n'
    return o

if __name__=='__main__':
    import os
    destino=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','js','escena_geometria.js')
    s=js(generar())
    open(destino,'w',encoding='utf-8').write(s)
    print(f'{destino}: {len(s)} bytes')
