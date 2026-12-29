// 3) 게임이 읽는 파일로 묶는다: node pack.mjs <id> <나갈 폴더>  → <id>.bin, <id>.webp, <id>-normal.webp
import { MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp'; import fs from 'fs'; import zlib from 'zlib';
await MeshoptEncoder.ready; const [,, id, dir, deep = '1'] = process.argv, R = f => { const b = fs.readFileSync(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
let P = new Float32Array(R('oP.bin')), N = new Float32Array(R('oN.bin')), U = new Float32Array(R('oU.bin')), I = new Uint32Array(R('oI.bin')); const n = P.length / 3;
{ const [re, k] = MeshoptEncoder.reorderMesh(I, true, true); if (k !== n || n > 65535) throw Error('점 수가 맞지 않는다 ' + n); const mv = (A, c) => { const B = new Float32Array(A.length); for (let i = 0; i < n; i++) for (let j = 0; j < c; j++) B[re[i]*c+j] = A[i*c+j]; return B; }; P = mv(P, 3); N = mv(N, 3); U = mv(U, 2); }
// 눈: 앞쪽의 아주 어두운 점들. 익으면 하얘지는 자리다
const { data, info } = await sharp('bB.png').removeAlpha().raw().toBuffer({ resolveWithObject: true }), eye = new Uint8Array(n);
const min = [0,1,2].map(c => { let m = 1e9; for (let i = c; i < P.length; i += 3) m = Math.min(m, P[i]); return m; }), max = [0,1,2].map(c => { let m = -1e9; for (let i = c; i < P.length; i += 3) m = Math.max(m, P[i]); return m; }), size = Math.max(...[0,1,2].map(c => max[c] - min[c]));
const dark = []; for (let i = 0; i < n; i++) { const x = Math.min(info.width - 1, U[i*2] * info.width | 0), y = Math.min(info.height - 1, U[i*2+1] * info.height | 0), k = (y * info.width + x) * 3; if (Math.max(data[k], data[k+1], data[k+2]) < 60 && P[i*3+2] > max[2] - (max[2] - min[2]) * 0.22) dark.push(i); }
const eyes = [-1, 1].map(side => { const list = dark.filter(i => Math.sign(P[i*3]) === side), c = [0,1,2].map(a => list.reduce((s, i) => s + P[i*3+a], 0) / list.length); return { c, r: Math.max(...list.map(i => Math.hypot(P[i*3+1] - c[1], P[i*3+2] - c[2]))), n: list.length }; });
console.log('눈', eyes.map(e => `${e.n}점 ${e.c.map(v => v.toFixed(3))} r=${e.r.toFixed(4)}`).join(' | '));
for (const e of eyes) for (let i = 0; i < n; i++) if (Math.hypot(P[i*3] - e.c[0], P[i*3+1] - e.c[1], P[i*3+2] - e.c[2]) < e.r * 0.85) eye[i] = 1;
const parts = []; const plane = (count, step, off, get, wide) => { let last = 0; const lo = Buffer.alloc(count), hi = Buffer.alloc(count); for (let i = 0; i < count; i++) { const v = get(i * step + off), bits = wide ? 16 : 8, m = (1 << bits) - 1; let d = (v - last) & m; last = v; d = ((d << 1) ^ -(d >> (bits - 1))) & m; lo[i] = d & 255; hi[i] = d >> 8; } parts.push(lo); if (wide) parts.push(hi); };
const u16 = v => Math.round(Math.min(1, Math.max(0, v)) * 65535);
for (let c = 0; c < 3; c++) plane(n, 3, c, i => u16((P[i] - min[c]) / size), true);
for (let c = 0; c < 3; c++) plane(n, 3, c, i => Math.round(N[i] * 127) & 255, false);
for (let c = 0; c < 2; c++) plane(n, 2, c, i => u16(U[i]), true);
plane(n, 1, 0, i => eye[i], false);
plane(I.length, 1, 0, i => I[i], true);
const head = Buffer.from(JSON.stringify({ n, count: I.length, min, size })), len = Buffer.alloc(4); len.writeUInt32LE(head.length);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(`${dir}/${id}.bin`, zlib.deflateSync(Buffer.concat([len, head, ...parts]), { level: 9 }));
// 게임의 밝은 빛에서 바래지 않게 색을 깊게 한다(deep: 감마)
const toned = Buffer.from(data.map(v => Math.round((v / 255) ** +deep * 255)));
await sharp(toned, { raw: info }).webp({ quality: 86, effort: 6, smartSubsample: true }).toFile(`${dir}/${id}.webp`); await sharp('bN.png').webp({ quality: 82, effort: 6, smartSubsample: true }).toFile(`${dir}/${id}-normal.webp`);
for (const f of ['.bin', '.webp', '-normal.webp']) console.log(id + f, fs.statSync(`${dir}/${id}${f}`).size); console.log(n, '점', I.length / 3, '삼각형');
