// 1) GLB의 점을 합쳐 줄이고 구울 때 쓸 원본을 적어 둔다: node low.mjs <in.glb> <삼각형 수>
import { NodeIO } from '@gltf-transform/core'; import { MeshoptSimplifier as S } from 'meshoptimizer'; import fs from 'fs';
await S.ready; const [,, file, want] = process.argv;
const d = await new NodeIO().read(file), prim = d.getRoot().listMeshes()[0].listPrimitives()[0];
const P = new Float32Array(prim.getAttribute('POSITION').getArray()), N = new Float32Array(prim.getAttribute('NORMAL').getArray()), U = new Float32Array(prim.getAttribute('TEXCOORD_0').getArray()), I = new Uint32Array(prim.getIndices().getArray());
const w = (n, a) => fs.writeFileSync(n, Buffer.from(a.buffer, a.byteOffset, a.byteLength)); w('hP.bin', P); w('hN.bin', N); w('hU.bin', U); w('hI.bin', I);
const m = d.getRoot().listMaterials()[0]; fs.writeFileSync('tex0.img', m.getBaseColorTexture().getImage()); fs.writeFileSync('tex2.img', m.getNormalTexture().getImage());
const key = new Map(), re = new Uint32Array(P.length / 3), wp = [], wn = [];
for (let i = 0; i < re.length; i++) { const k = P[i*3]+','+P[i*3+1]+','+P[i*3+2]; let j = key.get(k); if (j === undefined) { j = key.size; key.set(k, j); wp.push(P[i*3], P[i*3+1], P[i*3+2]); wn.push(0,0,0); } re[i] = j; for (let c = 0; c < 3; c++) wn[j*3+c] += N[i*3+c]; }
for (let j = 0; j < wn.length; j += 3) { const l = Math.hypot(wn[j], wn[j+1], wn[j+2]) || 1; wn[j] /= l; wn[j+1] /= l; wn[j+2] /= l; }
const Q = new Float32Array(wp), M = new Float32Array(wn), F = [];
for (let t = 0; t < I.length; t += 3) { const a = re[I[t]], b = re[I[t+1]], c = re[I[t+2]]; if (a !== b && b !== c && a !== c) F.push(a, b, c); }
const [low, err] = S.simplifyWithAttributes(new Uint32Array(F), Q, 3, M, 3, [0.3, 0.3, 0.3], null, want * 3, 0.1, []);
console.log('삼각형', low.length / 3, '오차', err); w('lP.bin', Q); w('lN.bin', M); w('l0.bin', new Uint32Array(low));
