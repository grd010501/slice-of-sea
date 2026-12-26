// 로비의 모양을 빛 계산기(bake.cpp)가 읽을 파일로 내보낸다. 실행 방법은 CLAUDE.md의 '리조트 로비'
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildPlan } from '../../src/lobby/plan';

const b = buildPlan(), tris: number[] = [], texels: number[] = [], lights: number[] = [];
for (const p of b.parts) {
  if (!p.blocks) continue;
  const g = p.geo, pos = g.attributes.position, col = g.attributes.color, at = g.index ?? new THREE.BufferAttribute(new Uint32Array(g.attributes.position.count).map((_, i) => i), 1), ref = g.attributes.light ?? g.attributes.point, mapped = p.chart >= 0;
  for (let i = 0; i < at.count; i += 3) {
    const v = [at.getX(i), at.getX(i + 1), at.getX(i + 2)];
    for (const k of v) tris.push(pos.getX(k), pos.getY(k), pos.getZ(k));
    tris.push(mapped ? 0 : 1);
    for (const k of v) tris.push(ref.getX(k), mapped ? ref.getY(k) : 0);
    const c = p.bake ?? new THREE.Color(col.getX(v[0]), col.getY(v[0]), col.getZ(v[0]));
    tris.push(c.r, c.g, c.b, p.skin === 'leaf' ? 1 : 0);
  }
}
for (const c of b.charts) for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
  // 모서리에 딱 붙어 재면 벽 사이로 바깥빛이 샌다
  const u = Math.min(c.w - 1.35, Math.max(0.35, x)) / (c.w - 1), v = Math.min(c.h - 1.35, Math.max(0.35, y)) / (c.h - 1), n = new THREE.Vector3(...c.normal(u, v)).normalize();
  texels.push(c.x + x, c.y + y, ...c.at(u, v), n.x, n.y, n.z, c.out ? 1 : 0);
}
for (const l of b.lights) {
  if (l.kind === 'strip') lights.push(0, ...l.a, ...l.b, ...l.dir, ...l.color, 0, 0);
  else if (l.kind === 'spot') lights.push(1, ...l.at, ...l.dir, Math.cos(l.inner), Math.cos(l.outer), l.size, ...l.color, 0, 0);
  else lights.push(2, ...l.at, l.size, 0, 0, 0, 0, 0, ...l.color, 0, 0);
}
const head = new Float32Array([tris.length / 20, texels.length / 9, b.points.length / 7, lights.length / 15]);
writeFileSync(process.argv[2], Buffer.concat([head, new Float32Array(tris), new Float32Array(texels), new Float32Array(b.points), new Float32Array(lights)].map((a) => Buffer.from(a.buffer))));
console.log('삼각형', head[0], '빛 칸', head[1], '점', head[2], '등', head[3], '전체 삼각형', b.merged().map((m) => `${m.skin}${m.mapped ? '+' : ''}${m.out ? '*' : ''} ${m.geo.index!.count / 3} (${m.geo.attributes.position.count})`).join(', '));
