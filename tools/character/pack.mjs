// 줄이고 구운 모델을 게임이 읽는 파일로 묶는다: node pack.mjs <이름> <merchant|manager> → <이름>.bin, <이름>.webp, <이름>-normal.webp
import { MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs'; import zlib from 'zlib';
await MeshoptEncoder.ready; const name=process.argv[2], who=process.argv[3], R=f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length);};
let P=new Float32Array(R('oP.bin')),N=new Float32Array(R('oN.bin')),U=new Float32Array(R('oU.bin')),I=new Uint32Array(R('oI.bin')); const n=P.length/3;
{ const [re,k]=MeshoptEncoder.reorderMesh(I,true,true); if(k!==n) throw Error('쓰지 않는 점이 있다'); const mv=(A,c)=>{const B=new Float32Array(A.length); for(let i=0;i<n;i++) for(let j=0;j<c;j++) B[re[i]*c+j]=A[i*c+j]; return B;}; P=mv(P,3);N=mv(N,3);U=mv(U,2); }
// 뼈: 이름, 부모, 자리(m)
const K=.0022642, W=(x,y,z=0)=>[(x-203)*K,(810-y)*K,z]; const BONES=who==='manager'?[['body',-1,[0,0,0]],['head',0,[0,1.41,-.015]]]:[['body',-1,[0,0,0]],['head',0,[0,1.545,-.02]],['armR',0,W(112,168,-.02)],['elbowR',2,W(93,292,-.015)],['wristR',3,W(80,398,.01)],['armL',0,W(294,168,-.02)],['elbowL',5,W(313,292,-.015)],['wristL',6,W(326,398,.01)]];
const lerp=(a,b,t)=>a+(b-a)*t, ss=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);}, table=(T,y)=>{ if(y<=T[0][0]) return T[0][1]; for(let i=1;i<T.length;i++) if(y<=T[i][0]) return lerp(T[i-1][1],T[i][1],(y-T[i-1][0])/(T[i][0]-T[i-1][0])); return T[T.length-1][1]; };
const EDGE={R:[[140,120],[240,127],[262,129],[320,121],[400,104],[480,102]],L:[[140,286],[240,279],[262,277],[312,290],[325,299],[385,299],[400,303],[480,304]]};
const J=new Uint8Array(n*4), Wt=new Float32Array(n*4);
for(let i=0;i<n;i++){ const x=P[i*3]/K+203,y=810-P[i*3+1]/K; let j=[0,0,0,0],w=[1,0,0,0];
  if(who==='manager'){ const h=ss(P[i*3+1],1.365,1.445); J.set([0,1,0,0],i*4); Wt.set([1-h,h,0,0],i*4); continue; } // 고개만 돌린다. 긴 머리는 어깨 위까지만 따라 움직인다
  if(y<125){ const h=1-ss(y,106,124); j=[0,1,0,0]; w=[1-h,h,0,0]; }
  else if(y<500) for(const s of ['R','L']){ const e=table(EDGE[s],y), d=s==='R'?e-x:x-e, soft=y<245?22:lerp(22,3,Math.min(1,(y-245)/25)); const a=ss(d,y<245?-10:-1.5,soft); if(a>0){ const r=s==='R'?2:5, el=ss(y,276,306), wr=ss(y,330,400); j=[0,r,r+1,r+2]; w=[1-a,a*(1-el),a*el*(1-wr),a*el*wr]; } }
  J.set(j,i*4); Wt.set(w,i*4); }

const min=[0,1,2].map(c=>{let m=1e9;for(let i=c;i<P.length;i+=3)m=Math.min(m,P[i]);return m;}), size=Math.max(...[0,1,2].map(c=>{let m=-1e9;for(let i=c;i<P.length;i+=3)m=Math.max(m,P[i]);return m-min[c];}));
const parts=[]; const plane=(count,step,off,get,wide)=>{ let last=0; const lo=Buffer.alloc(count),hi=Buffer.alloc(count); for(let i=0;i<count;i++){ const v=get(i*step+off), bits=wide?16:8, m=(1<<bits)-1; let d=(v-last)&m; last=v; d=((d<<1)^-(d>>(bits-1)))&m; lo[i]=d&255; hi[i]=d>>8; } parts.push(lo); if(wide) parts.push(hi); };
const u16=v=>Math.round(Math.min(1,Math.max(0,v))*65535);
for(let c=0;c<3;c++) plane(n,3,c,i=>u16((P[i]-min[c])/size)&0xfffc,true);
for(let c=0;c<3;c++) plane(n,3,c,i=>Math.round(N[i]*127)&255,false);
for(let c=0;c<2;c++) plane(n,2,c,i=>u16(U[i])&0xfff8,true);
for(let c=0;c<4;c++) plane(n,4,c,i=>J[i],false);
const W8=new Uint8Array(n*4); for(let i=0;i<n;i++){ let r=255; for(let c=1;c<4;c++){ const v=Math.round(Wt[i*4+c]*255); W8[i*4+c]=v; r-=v; } if(r<0){ W8[i*4+W8.subarray(i*4,i*4+4).indexOf(Math.max(...W8.subarray(i*4,i*4+4)))]+=r; r=0; } W8[i*4]=r; }
for(let c=0;c<4;c++) plane(n,4,c,i=>W8[i],false);
plane(I.length,1,0,i=>I[i],true);
const head=Buffer.from(JSON.stringify({n,count:I.length,min,size,bones:BONES})), len=Buffer.alloc(4); len.writeUInt32LE(head.length);
fs.writeFileSync(name+'.bin',zlib.deflateSync(Buffer.concat([len,head,...parts]),{level:9}));
await sharp('bB.png').webp({quality:who==='manager'?88:86,effort:6,smartSubsample:true}).toFile(name+'.webp'); await sharp('bN.png').resize(1024,1024).webp({quality:84,effort:6,smartSubsample:true}).toFile(name+'-normal.webp');
for(const f of ['.bin','.webp','-normal.webp']) console.log(name+f,fs.statSync(name+f).size); console.log(n,'점',I.length/3,'삼각형');
