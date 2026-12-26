import numpy as np, xatlas, open3d as o3d, sys, time
from PIL import Image
S=int(sys.argv[1]); WHO=sys.argv[2]; R=lambda f,t,k: np.fromfile(f,t).reshape(-1,k)
hP,hU,hN,hI=R('hP.bin','f4',3),R('hU.bin','f4',2),R('hN.bin','f4',3),R('hI.bin','u4',3); lP,lN=R('lP.bin','f4',3),R('lN.bin','f4',3)
at=xatlas.Atlas(); meshes=[]
for k,sc in enumerate({'merchant':[2.3,1.3,1.0],'manager':[2.2,1.35,0.6]}[WHO]):
    F=R(f'l{k}.bin','u4',3); u,inv=np.unique(F,return_inverse=True); F=inv.reshape(-1,3).astype('u4'); meshes.append((lP[u],lN[u])); at.add_mesh(lP[u]*sc,F,lN[u])
co=xatlas.ChartOptions(); co.max_iterations=3; co.normal_deviation_weight=1.5
po=xatlas.PackOptions(); po.padding=5; po.resolution=S; po.bilinear=True; po.create_image=False; po.bruteForce=False
t=time.time(); at.generate(co,po); print('atlas',at.width,at.height,at.chart_count,at.utilization,time.time()-t)
V=[];N=[];UV=[];F=[];o=0
for k,(P,n) in enumerate(meshes):
    m,f,uv=at[k]; V.append(P[m]);N.append(n[m]);UV.append(uv);F.append(f+o);o+=len(m)
V=np.concatenate(V);N=np.concatenate(N);UV=np.concatenate(UV);F=np.concatenate(F).astype('i8'); print('verts',len(V),'tris',len(F))
# 면마다 칸을 채운다
W=S; tri=np.full((W,W),-1,'i4'); bar=np.zeros((W,W,2),'f4'); px=UV*W
for i,(a,b,c) in enumerate(px[F]):
    x0,y0=np.floor(np.minimum(np.minimum(a,b),c)-1).astype(int).clip(0); x1,y1=np.ceil(np.maximum(np.maximum(a,b),c)+1).astype(int).clip(0,W)
    if x1<=x0 or y1<=y0: continue
    X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5); d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
    if abs(d)<1e-9: continue
    u=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; v=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; m=(u>=-1e-4)&(v>=-1e-4)&(u+v<=1.0001)
    tri[y0:y1,x0:x1][m]=i; bar[y0:y1,x0:x1][m]=np.stack([u,v],-1)[m]
yy,xx=np.nonzero(tri>=0); T=F[tri[yy,xx]]; B=bar[yy,xx]; w=np.stack([1-B.sum(1),B[:,0],B[:,1]],1)[:,:,None]
pt=(V[T]*w).sum(1).astype('f4'); nn=(N[T]*w).sum(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9; print('texels',len(pt),time.time()-t)
sc=o3d.t.geometry.RaycastingScene(); sc.add_triangles(o3d.core.Tensor(hP),o3d.core.Tensor(hI)); q=sc.compute_closest_points(o3d.core.Tensor(pt)); ids=q['primitive_ids'].numpy(); uv=q['primitive_uvs'].numpy(); print('closest',time.time()-t, 'dist',np.linalg.norm(q['points'].numpy()-pt,axis=1).max())
# 뒤집힌 안쪽 면에 붙은 칸은 법선 방향으로 다시 찾는다
hw=np.stack([1-uv.sum(1),uv[:,0],uv[:,1]],1)[:,:,None]; hn=(hN[hI[ids]]*hw).sum(1); bad=np.nonzero((hn*nn).sum(1)<0.0)[0]; print('bad',len(bad))
rays=np.concatenate([pt[bad]+nn[bad]*.004,-nn[bad]],1).astype('f4'); h=sc.cast_rays(o3d.core.Tensor(rays)); ok=(h['t_hit'].numpy()<.008); ids[bad[ok]]=h['primitive_ids'].numpy()[ok]; uv[bad[ok]]=h['primitive_uvs'].numpy()[ok]
hw=np.stack([1-uv.sum(1),uv[:,0],uv[:,1]],1)[:,:,None]; hT=hI[ids]; st=(hU[hT]*hw).sum(1); hn=(hN[hT]*hw).sum(1); hn/=np.linalg.norm(hn,axis=1,keepdims=True)+1e-9
def samp(im,st):
    a=im.astype('f4'); H=a.shape[0]; x=(st[:,0]%1)*H-.5; y=(st[:,1]%1)*H-.5; x0=np.floor(x).astype(int);y0=np.floor(y).astype(int); fx=(x-x0)[:,None];fy=(y-y0)[:,None]; g=lambda i,j:a[(y0+j)%H,(x0+i)%H]
    return (g(0,0)*(1-fx)+g(1,0)*fx)*(1-fy)+(g(0,1)*(1-fx)+g(1,1)*fx)*fy
Image.MAX_IMAGE_PIXELS=None
base=np.asarray(Image.open('tex0.jpg').convert('RGB')); nm=np.asarray(Image.open('tex2.png').convert('RGB')); mr=np.asarray(Image.open('tex1.png').convert('RGB'))
print('mr mean',mr.reshape(-1,3).mean(0))
col=samp(base,st)
# 상인만: 가방 위에 잘못 칠해진 흰 얼룩을 가방 색으로 덮는다
if WHO=='merchant':
    X,Y,Z=pt.T; pale=np.ptp(col,axis=1)<45; lit=col.min(1)
    spot=pale&(((X>.125)&(X<.19)&(Y>1.1)&(Y<1.135)&(Z>-.11)&(Z<.03)&(nn[:,1]>.4)&(lit>75))|((X>.06)&(X<.2)&(Y>1.115)&(Y<1.26)&(Z>-.13)&(Z<-.1)&(nn[:,2]>.4)&(lit>75))|((X>.13)&(X<.2)&(Y>1.085)&(Y<1.14)&(Z>.03)&(col[:,0]>=col[:,2]-4)&(lit>95)))
    print('spot',spot.sum()); col[spot]=[31,41,66]
tn=samp(nm,st)/127.5-1
def frame(P0,P1,P2,s0,s1,s2,N): # three.js의 getTangentFrame과 같다 (v는 위로)
    q0,q1=P1-P0,P2-P0; a,b=s1-s0,s2-s0; det=(a[:,0]*b[:,1]-b[:,0]*a[:,1]); s=np.where(det<0,-1.,1.)[:,None]
    T=(q0*b[:,1:]-q1*a[:,1:])*s; Bi=(q1*a[:,:1]-q0*b[:,:1])*s; T-=N*(T*N).sum(1,keepdims=True); Bi-=N*(Bi*N).sum(1,keepdims=True); return T/(np.linalg.norm(T,axis=1,keepdims=True)+1e-12),Bi/(np.linalg.norm(Bi,axis=1,keepdims=True)+1e-12)
fl=np.array([1,-1]); hs=hU[hT]*fl; ht,hb=frame(hP[hT[:,0]],hP[hT[:,1]],hP[hT[:,2]],hs[:,0],hs[:,1],hs[:,2],hn); wn=ht*tn[:,:1]+hb*tn[:,1:2]+hn*tn[:,2:]; wn/=np.linalg.norm(wn,axis=1,keepdims=True)
ls=UV[T]*fl; lt,lb=frame(V[T[:,0]],V[T[:,1]],V[T[:,2]],ls[:,0],ls[:,1],ls[:,2],nn); out=np.stack([(wn*lt).sum(1),(wn*lb).sum(1),np.maximum((wn*nn).sum(1),.15)],1); out/=np.linalg.norm(out,axis=1,keepdims=True)
from numpy import roll
def fill(v,d):
    im=np.zeros((W,W,3),'f4'); im[:]=d; im[yy,xx]=v; m=tri>=0
    for _ in range(14):
        ac=np.zeros_like(im);n=np.zeros((W,W,1),'f4')
        for s in((0,1),(0,-1),(1,0),(-1,0),(1,1),(-1,-1),(1,-1),(-1,1)): k=roll(m,s,(0,1))[:,:,None]; ac+=roll(im,s,(0,1))*k; n+=k
        g=(~m)&(n[:,:,0]>0); im[g]=(ac/np.maximum(n,1))[g]; m=m|g
    return Image.fromarray(im.round().clip(0,255).astype('u1'))
fill(col,col.mean(0)).save('bB.png'); fill(out*127.5+127.5,[128,128,255]).save('bN.png')
V.astype('f4').tofile('oP.bin');N.astype('f4').tofile('oN.bin');UV.astype('f4').tofile('oU.bin');F.astype('u4').tofile('oI.bin'); print('done',time.time()-t)
