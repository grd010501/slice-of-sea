import { NodeIO } from '@gltf-transform/core'; import { MeshoptSimplifier as S } from 'meshoptimizer'; import fs from 'fs';
await S.ready; const [,,who,headN,handN,bodyN]=process.argv; // merchant: 머리, 손, 나머지. manager: 머리, 데스크 위로 보이는 몸, 가려지는 아래
const PART={ merchant:(x,y)=>y>1.5?0:(y<0.98&&y>0.7&&x>0.235)?1:2, manager:(x,y)=>y>1.38?0:y>0.92?1:2 }[who];
 const d=await new NodeIO().read('in.glb'); const p=d.getRoot().listMeshes()[0].listPrimitives()[0];
const P=p.getAttribute('POSITION').getArray(),U=p.getAttribute('TEXCOORD_0').getArray(),N=p.getAttribute('NORMAL').getArray(),I=new Uint32Array(p.getIndices().getArray());
const w=(n,a)=>fs.writeFileSync(n,Buffer.from(a.buffer,a.byteOffset,a.byteLength)); w('hP.bin',new Float32Array(P)); w('hU.bin',new Float32Array(U)); w('hN.bin',new Float32Array(N)); w('hI.bin',I);
const key=new Map(), re=new Uint32Array(P.length/3), wp=[], wn=[]; for(let i=0;i<re.length;i++){ const k=P[i*3]+','+P[i*3+1]+','+P[i*3+2]; let j=key.get(k); if(j===undefined){ j=key.size; key.set(k,j); wp.push(P[i*3],P[i*3+1],P[i*3+2]); wn.push(0,0,0); } re[i]=j; for(let c=0;c<3;c++) wn[j*3+c]+=N[i*3+c]; }
for(let j=0;j<wn.length;j+=3){ const l=Math.hypot(wn[j],wn[j+1],wn[j+2])||1; wn[j]/=l;wn[j+1]/=l;wn[j+2]/=l; }
const Q=new Float32Array(wp), M=new Float32Array(wn), parts=[[],[],[]]; for(let t=0;t<I.length;t+=3){ const a=re[I[t]],b=re[I[t+1]],c=re[I[t+2]]; if(a===b||b===c||a===c) continue; const y=(Q[a*3+1]+Q[b*3+1]+Q[c*3+1])/3,x=Math.abs(Q[a*3]+Q[b*3]+Q[c*3])/3; parts[PART(x,y)].push(a,b,c); }
const all=[]; [headN,handN,bodyN].forEach((c,k)=>{ const [r,e]=S.simplifyWithAttributes(new Uint32Array(parts[k]),Q,3,M,3,[0.3,0.3,0.3],null,c*3,0.1,['LockBorder']); console.log(k,r.length/3,e); all.push(new Uint32Array(r)); w('l'+k+'.bin',all[k]); }); w('lP.bin',Q); w('lN.bin',M);
