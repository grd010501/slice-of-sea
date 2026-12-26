import * as THREE from 'three';
import { fbm } from '../world/noise';
import { Kit, loft, place } from './kit';
import { matte } from './materials';
import { type Arrival, arriving, scallop } from './tradeboat';

/** 받은 그림의 1px. 키(모자 끝에서 발끝까지 795px)가 약 0.6이 된다 */
const Q = 0.6 / 795;
const { lerp, clamp, smoothstep } = THREE.MathUtils;
type P = [number, number, number];
/** 앞모습 그림의 자리. x는 오른쪽(상인의 왼팔 쪽), y는 위에서 아래로, z는 앞으로 나온 깊이(px) */
const V = (x: number, y: number, z = 0) => new THREE.Vector3((x - 203) * Q, (810 - y) * Q, z * Q);
const xyz = (v: THREE.Vector3): P => [v.x, v.y, v.z];

const VEST = 0x4b6066, SHIRT = 0xe9e4e4, APRON = 0x8db4ba, NAVY = 0x232d45, STRAP = 0x1f2b45, SKIN = 0xf3d8cc, HAIR = 0xd2bb86, CAP = 0x24404a, SCARF = 0xd8646a, BRASS = 0xa8803f, SHOE = 0x3f2a24;

/** 넓적한 타원 단면. 지수가 클수록 네모에 가깝다 */
const oval = (y: number, hw: number, front: number, back: number, n = 56, cx = 203, cz = 0, power = 2.3, bump: (a: number) => number = () => 1) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / power, k = bump(a);
  return V(cx + Math.sign(c) * Math.abs(c) ** e * hw * k, y, cz + Math.sign(s) * Math.abs(s) ** e * (s > 0 ? front : back) * k);
});
/** 표를 부드럽게 잇는다 */
const along = (table: number[][], y: number) => {
  let i = 0;
  while (i < table.length - 2 && y > table[i + 1][0]) i++;
  const a = table[i], b = table[i + 1], k = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), e = k * k * (3 - 2 * k) * 0.5 + k * 0.5;
  return a.map((v, j) => lerp(v, b[j], e));
};
/** 굵기가 변하는 살과 천의 관 */
const limb = (path: THREE.Vector3[], radius: number[], n = 18, rows = 22, fold: (s: number, a: number) => number = () => 1) => {
  const curve = new THREE.CatmullRomCurve3(path), side = new THREE.Vector3(1, 0, 0);
  return loft(Array.from({ length: rows + 1 }, (_, i) => {
    const s = i / rows, p = curve.getPoint(s), g = curve.getTangent(s), k = s * (radius.length - 1), j = Math.min(radius.length - 2, Math.floor(k)), r = lerp(radius[j], radius[j + 1], k - j) * Q;
    const u = side.clone().addScaledVector(g, -side.dot(g)).normalize(), w = g.clone().cross(u);
    return Array.from({ length: n }, (_, m) => { const a = (m / n) * Math.PI * 2, q = r * fold(s, a); return p.clone().addScaledVector(u, Math.cos(a) * q).addScaledVector(w, Math.sin(a) * q); });
  }));
};

// 몸통(조끼)과 앞치마의 표: y, 반폭, 앞 두께, 뒤 두께, 앞뒤 자리
const TRUNK = [[143, 24, 20, 22, -4], [152, 46, 28, 30, -4], [163, 64, 36, 37, -3], [178, 72, 42, 41, -1], [205, 77, 49, 43, 0], [235, 73, 48, 41, 0], [268, 64, 43, 38, 0], [298, 59, 41, 36, 0], [328, 62, 43, 38, 0]];
const SKIRT = [[318, 63, 45, 40, 0], [345, 66, 48, 43, 0], [420, 77, 53, 50, -1], [500, 85, 56, 53, -1], [582, 92, 58, 56, -2]];
/** 몸 위에 붙는 것의 깊이. 앞(1)과 뒤(-1) */
const over = (table: number[][], x: number, y: number, side = 1, out = 0) => {
  const [, hw, front, back, cz] = along(table, y), k = clamp(Math.abs(x - 203) / hw, 0, 0.999);
  return cz + side * ((side > 0 ? front : back) * (1 - k ** 2.3) ** (1 / 2.3) + out);
};

/** 얼굴을 그린다: 청록 눈, 옅은 눈썹, 콧날, 엷은 미소, 볼의 홍조. 가로 64px, 세로 96px 자리를 8배로 */
function drawFace(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'), k = 8, c = canvas.getContext('2d')!;
  canvas.width = 64 * k; canvas.height = 96 * k;
  c.scale(k, k);
  c.fillStyle = '#f6e0d6'; c.fillRect(0, 0, 64, 96);
  const blush = (x: number, y: number, r: number, color: string) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(240,160,150,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
  blush(17, 62, 9, 'rgba(236,150,140,0.42)'); blush(47, 62, 9, 'rgba(236,150,140,0.42)');
  blush(32, 88, 16, 'rgba(214,160,146,0.35)');
  for (const s of [-1, 1]) {
    const x = 32 + s * 12.2, y = 53;
    c.save(); c.translate(x, y); c.scale(s, 1);
    blush(1, 1, 8.5, 'rgba(226,120,112,0.38)');
    c.beginPath(); c.moveTo(-6.2, 1.6); c.quadraticCurveTo(-1.5, -4.2, 6.6, -0.6); c.quadraticCurveTo(2, 3.6, -6.2, 1.6); c.fillStyle = '#fffafa'; c.fill();
    c.save(); c.clip();
    c.beginPath(); c.arc(0, -0.4, 3.3, 0, 7); c.fillStyle = '#3f8f93'; c.fill();
    c.beginPath(); c.arc(0, 0.7, 2.1, 0, 7); c.fillStyle = '#7cc9c4'; c.fill();
    c.beginPath(); c.arc(0, -0.7, 1.4, 0, 7); c.fillStyle = '#17353c'; c.fill();
    c.beginPath(); c.arc(-1.2 * s, -1.6, 0.8, 0, 7); c.fillStyle = '#ffffff'; c.fill();
    c.restore();
    c.strokeStyle = '#6d4038'; c.lineCap = 'round'; c.lineWidth = 1.25;
    c.beginPath(); c.moveTo(-6.4, 1.5); c.quadraticCurveTo(-1.5, -4.4, 7.4, -1.2); c.stroke();
    c.strokeStyle = 'rgba(196,110,100,0.75)'; c.lineWidth = 0.55;
    c.beginPath(); c.moveTo(-5.4, -2.2); c.quadraticCurveTo(-0.5, -6.2, 6.8, -3.2); c.stroke(); // 쌍꺼풀
    c.beginPath(); c.moveTo(-3, 2.7); c.quadraticCurveTo(2, 3.4, 6, 0.4); c.stroke();
    c.strokeStyle = '#b8965c'; c.lineWidth = 1.7;
    c.beginPath(); c.moveTo(-6.8, -7.4); c.quadraticCurveTo(1, -11.4, 9, -7.2); c.stroke(); // 눈썹
    c.restore();
  }
  c.strokeStyle = 'rgba(196,122,106,0.55)'; c.lineWidth = 0.7; c.lineCap = 'round';
  c.beginPath(); c.moveTo(30.6, 56); c.quadraticCurveTo(29.6, 63, 28.9, 66.4); c.stroke();
  c.beginPath(); c.moveTo(28.6, 68.4); c.quadraticCurveTo(32, 70.6, 35, 68.2); c.stroke();
  c.beginPath(); c.moveTo(24.4, 76); c.quadraticCurveTo(28.5, 74.6, 32, 75.6); c.quadraticCurveTo(35.5, 74.6, 40.4, 75.4); c.quadraticCurveTo(35, 81, 32, 80.8); c.quadraticCurveTo(28, 80.6, 24.4, 76); c.fillStyle = '#e2877f'; c.fill();
  c.strokeStyle = '#a4504a'; c.lineWidth = 0.75;
  c.beginPath(); c.moveTo(22.8, 75.2); c.quadraticCurveTo(28, 78.4, 32, 77.4); c.quadraticCurveTo(37, 78.2, 42, 74.2); c.stroke(); // 한쪽이 조금 더 올라간 미소
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** 상인(받은 그림대로): 금발에 청록 베레모, 회청색 조끼와 산호빛 스카프, 하늘빛 앞치마, 조개 단추가 달린 남색 가방 */
export function createMerchant(show: Arrival) {
  const c = new THREE.Color(), white = new THREE.Color(SHIRT), cool = new THREE.Color(0xb9b7c4);
  const cloth = new Kit(81), hide = new Kit(82), skull = new Kit(83), locks = new Kit(84);
  const crease = (base: number, dark: number, k = 1) => { const a = new THREE.Color(base), b = new THREE.Color(dark); return (p: THREE.Vector3) => c.copy(a).lerp(b, clamp((fbm(p.x * 26 + p.y * 7 + 3, p.y * 11 - p.x * 9 + p.z * 13) - 0.44) * 2.6, 0, 1) * 0.55 * k); };
  const band = (points: THREE.Vector3[], width: number, thick: number, color: number, kit = hide, normal?: (p: THREE.Vector3) => THREE.Vector3) => { // 몸에 붙는 띠
    const curve = new THREE.CatmullRomCurve3(points), n = points.length * 5;
    kit.add(loft(Array.from({ length: n + 1 }, (_, i) => {
      const p = curve.getPoint(i / n), g = curve.getTangent(i / n), out = normal ? normal(p) : new THREE.Vector3(p.x * 0.6, 0, p.z).normalize(), u = g.clone().cross(out).normalize(), o = u.clone().cross(g).normalize().multiplyScalar(thick * Q);
      return ([[-1, 0], [-0.94, 1], [0.94, 1], [1, 0]] as const).map(([a, b]) => p.clone().addScaledVector(u, (a * width * Q) / 2).addScaledVector(o, b));
    }), true), color);
  };

  // ── 다리와 구두
  for (const s of [-1, 1]) {
    const hip = V(203 + s * 36, 540, 0), knee = V(203 + s * 47, 650, 4), foot = V(203 + s * 54, 757, 0);
    cloth.add(limb([hip, knee, foot], [33, 28.5, 25.5, 24, 24.5], 24, 24, (t, a) => 1 + 0.03 * Math.sin(a * 2 + t * 9) + (t > 0.9 ? 0.05 * Math.sin((t - 0.9) * 60) : 0)), crease(NAVY, 0x131a2c));
    const turn = place(xyz(V(203 + s * 54, 810, 0)), [0, s * 0.32, 0]);
    const sole = (y: number, k: number, long: number) => Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2, z = Math.sin(a), w = 21 * (1 - 0.16 * Math.max(0, -z)) * (z > 0 ? 1 - 0.18 * z * z : 1); return new THREE.Vector3(Math.cos(a) * w * k * Q, y * Q, (z * 50 * long + 20) * Q); });
    hide.add(loft([sole(0, 0.02, 0.02), sole(0, 1.05, 1.03), sole(7, 1.05, 1.03), sole(7, 0.98, 0.98)]), 0x241815, turn);
    const high = (z: number) => 50 - 26 * smoothstep(z, 2, 58); // 발등에서 코로 낮아진다
    hide.add(loft(Array.from({ length: 9 }, (_, k) => { const v = k / 8, r = Math.cos(v * Math.PI * 0.5) ** 0.45; return sole(0, 0.98 * Math.max(r, 0.03), 0.98 * Math.max(r, 0.03)).map((p) => p.setY((7 + (high(p.z / Q) - 7) * Math.sin(v * Math.PI * 0.5)) * Q)); })), SHOE, turn);
    for (let i = 0; i < 3; i++) hide.add(new THREE.TorusGeometry(8 * Q, 1.3 * Q, 5, 10, Math.PI), 0x1f1512, turn.clone().multiply(place([0, (41 - i * 4.4) * Q, (15 + i * 9) * Q], [0.5, 0, 0], [1, 0.45, 1])));
  }

  // ── 앞치마: 아래로 갈수록 주름이 깊어진다
  const fold = (a: number, v: number) => 1 + v * (0.028 * Math.sin(a * 5 + 1.2) + 0.02 * Math.sin(a * 9 + v * 2.4) + 0.014 * Math.sin(a * 14 + 2));
  const skirt = Array.from({ length: 34 }, (_, i) => { const v = i / 33, y = lerp(318, 580, v), [, hw, f, b, cz] = along(SKIRT, y); return oval(y + 3 * v * Math.sin(v * 3), hw, f, b, 96, 203, cz, 2.3, (a) => fold(a, v)); });
  cloth.add(loft(skirt), crease(APRON, 0x6f979f, 0.75));
  const front = (x: number, y: number, out = 0) => { const v = (y - 318) / 262, hw = along(SKIRT, y)[1], a = Math.acos(clamp((x - 203) / hw, -1, 1)); return V(x, y, over(SKIRT, x, y, 1, out) * fold(a, v)); };
  cloth.add(loft([[317, 1.5], [319, 4.5], [330, 5.5], [342, 4.5], [345, 1]].map(([y, o]) => { const [, hw, f, b, cz] = along(SKIRT, y); return oval(y + 0, hw + o, f + o, b + o, 72, 203, cz); })), crease(0x97bcc1, 0x769da4, 0.8)); // 허리띠
  band([front(263, 350, 2), front(270, 420, 2), front(277, 500, 2), front(283, 578, 2)], 4, 1.4, 0x7ba2aa, cloth); // 겹쳐 여민 자락
  // 주머니와 나무 손잡이 칼
  cloth.add(loft(Array.from({ length: 9 }, (_, i) => Array.from({ length: 7 }, (_, j) => front(lerp(120, 158, j / 6) + (i > 7 ? (j < 1 ? 4 : j > 5 ? -4 : 0) : 0), lerp(392, 462, i / 8), i === 8 || j === 0 || j === 6 ? 0 : 4))), false), crease(0x95bbc1, 0x7aa1a8, 0.7));
  band([front(120, 393, 3), front(139, 393, 4.5), front(158, 393, 3)], 5, 1.5, 0x9fc3c8, cloth);
  const knife = front(138, 378, 8);
  hide.add(new THREE.CapsuleGeometry(7.5 * Q, 40 * Q, 6, 14), 0x4c2f22, place(xyz(knife), [-0.08, 0, 0.12], [1, 1, 0.55]));
  hide.add(new THREE.SphereGeometry(2.8 * Q, 8, 6), 0xb9a890, place([knife.x - 2.6 * Q, knife.y + 19 * Q, knife.z + 3.6 * Q]));
  // 옆으로 묶은 매듭과 드리운 두 자락
  const knot = front(240, 334, 7);
  cloth.add(new THREE.SphereGeometry(9.5 * Q, 14, 10), 0x93b9bf, place(xyz(knot), [0, 0.4, 0.3], [1, 1.1, 0.7]));
  for (const s of [-1, 1]) cloth.add(new THREE.SphereGeometry(8 * Q, 12, 8), 0x8fb5bb, place([knot.x + s * 12 * Q, knot.y + 1 * Q, knot.z - 1.5 * Q], [0, 0.4, s * 0.25], [1.5, 0.8, 0.5]));
  band([front(238, 342, 6), front(236, 390, 9), front(233, 450, 7), front(236, 508, 8)], 15, 2, 0x94bac0, cloth);
  band([front(244, 342, 7), front(248, 385, 11), front(253, 430, 9), front(252, 484, 9)], 14, 2, 0x9cc0c5, cloth);

  // ── 조끼, 셔츠 앞, 깃, 스카프
  const trunk = Array.from({ length: 40 }, (_, i) => { const v = i / 39, y = lerp(143, 328, v), [, hw, f, b, cz] = along(TRUNK, y), ring = oval(y, hw, f, b, 72, 203, cz); if (v > 0.9) for (const p of ring) if (p.z > 0) p.y -= 9 * Q * ((v - 0.9) / 0.1) * Math.exp(-(((Math.abs(p.x) - 14 * Q) / (12 * Q)) ** 2)); return ring; });
  cloth.add(loft(trunk), crease(VEST, 0x34474d, 0.8));
  const chest = (x: number, y: number, out = 0) => V(x, y, over(TRUNK, x, y, 1, out)), behind = (x: number, y: number, out = 0) => V(x, y, over(TRUNK, x, y, -1, out));
  const vee = (y: number) => 30 * (1 - ((y - 143) / 93) ** 1.15); // 파인 목의 반폭
  cloth.add(loft(Array.from({ length: 22 }, (_, i) => { const y = lerp(143, 235.5, i / 21); return Array.from({ length: 13 }, (_, j) => chest(203 + (j / 6 - 1) * Math.max(0.4, vee(y)), y, 1.8)); }), false), (p) => c.copy(white).lerp(cool, clamp((fbm(p.x * 60, p.y * 24 + 5) - 0.45) * 2, 0, 0.5)));
  for (const s of [-1, 1]) band(Array.from({ length: 8 }, (_, i) => { const y = lerp(145, 237, i / 7); return chest(203 + s * (vee(y) + 1), y, 1); }), 4.5, 1.8, 0x556a70, cloth);
  band([chest(203, 236, 0.6), chest(203, 262, 0.6), chest(203, 292, 0.6), chest(203, 318, 0.6)], 1.4, 0.8, 0x33414b, cloth); // 여민 선
  for (let i = 0; i < 5; i++) hide.add(new THREE.SphereGeometry(3.9 * Q, 12, 8), BRASS, place(xyz(chest(207, 246 + i * 15.5, 2)), [0, 0, 0], [1, 1, 0.55]));
  for (const [x, y, w, a] of [[248, 204, 34, 0.08], [161, 288, 36, 0.05], [246, 288, 36, -0.05]] as const) band([-0.5, 0, 0.5].map((k) => chest(x + k * w, y - Math.sin(a) * k * w, 0.6)), 6, 1.8, 0x556a70, cloth);
  band([behind(170, 291, 0.6), behind(203, 291, 1), behind(236, 291, 0.6)], 9, 1.8, 0x556a70, cloth); // 등의 조임끈
  hide.add(new THREE.TorusGeometry(6 * Q, 1.3 * Q, 5, 4), BRASS, place(xyz(behind(203, 291, 3)), [0, 0, Math.PI / 4]));
  const neckline = (y: number, r: number, k = 0) => Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * Math.PI * 2, f = Math.max(0, Math.sin(a)); return V(203 + Math.cos(a) * r, y + 10 * f + k * f * f, Math.sin(a) * r * 0.95 - 3); });
  cloth.add(loft([neckline(150, 27), neckline(134, 23.5), neckline(122, 22), neckline(121, 23.5), neckline(133, 27, 2), neckline(144, 31, 3)]), SHIRT);
  for (const s of [-1, 1]) cloth.add(loft([[0, 131, 24, 26], [0.5, 144, 23, 31], [1, 158, 26, 27]].map(([, y, a, b], i) => [V(203 + s * (i === 2 ? a : 9 + i * 5), y, 30 + i * 6), V(203 + s * b, y - 3, 17 + i * 9)]), false), SHIRT); // 깃
  cloth.add(new THREE.TorusGeometry(23.5 * Q, 4.6 * Q, 8, 30), SCARF, place(xyz(V(203, 140, 1)), [Math.PI / 2 + 0.44, 0, 0], [0.96, 1.12, 1.2]));
  cloth.add(new THREE.SphereGeometry(8 * Q, 14, 10), 0xde6f73, place(xyz(V(203, 147, 34)), [0, 0, 0], [1, 1.1, 0.75]));
  for (const s of [-1, 1]) cloth.add(loft(Array.from({ length: 10 }, (_, i) => { const t = i / 9, y = lerp(149, 188, t), x = 203 + s * (3 + 15 * t ** 0.8), w = 9.5 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)) ** 0.8; return [-1, 0, 1].map((k) => { const X = x + k * w; return V(X, y + Math.abs(k) * -2, over(TRUNK, X, y, 1, 5 + 3 * (1 - Math.abs(k)) + 3 * (1 - t))); }); }), false), crease(SCARF, 0xb94a55, 0.9));

  // ── 가방과 어깨끈, 조개 단추
  const slope = (t: number) => ({ x: lerp(152, 266, t), y: lerp(154, 318, t) });
  const strapFront = Array.from({ length: 11 }, (_, i) => { const { x, y } = slope(i / 10); return chest(x, y, 2.5); }), strapBack = Array.from({ length: 11 }, (_, i) => { const { x, y } = slope(1 - i / 10); return behind(x, y, 2.5); });
  band([...strapBack, V(150, 146, -4), ...strapFront, V(274, 326, 22)], 13.5, 2.2, STRAP, hide, (p) => new THREE.Vector3(p.x * 0.4, Math.max(0, p.y - V(0, 172).y) * 4, p.z).normalize());
  band([V(273, 325, -14), strapBack[0]], 13, 2.2, STRAP);
  const buckle = chest(202, 226, 6);
  hide.add(new THREE.TorusGeometry(11 * Q, 1.7 * Q, 6, 4), BRASS, place(xyz(buckle), [0, 0, Math.PI / 4 + 0.6], [1, 1, 1]));
  const { geo, paint } = scallop(21 * Q, 0xe8dccb);
  cloth.add(geo, paint, place([V(160, 0).x, V(0, 176).y, over(TRUNK, 160, 170, 1, 5) * Q], [-0.1, -0.35, 0.55]));
  const bag = V(284, 348, 4), box = (w: number, h: number, d: number, at: P, color: number, r = 3) => {
    const shape = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r;
    shape.moveTo(-a, -b); shape.lineTo(a, -b); shape.lineTo(a, b); shape.lineTo(-a, b); shape.lineTo(-a, -b);
    hide.add(new THREE.ExtrudeGeometry(shape, { depth: d - r * 2, bevelSize: r, bevelThickness: r, bevelSegments: 3 }), color, new THREE.Matrix4().makeTranslation(bag.x, bag.y, bag.z).multiply(place([0, 0, 0], [0, Math.PI / 2 - 0.25, -0.05])).multiply(new THREE.Matrix4().makeTranslation(at[0] * Q, at[1] * Q, at[2] * Q - (d / 2 - r) * Q)).scale(new THREE.Vector3(Q, Q, Q)));
  };
  box(50, 62, 26, [0, 0, 0], 0x202c47); // 가방은 왼쪽 허리에 붙어 옆을 본다
  box(52, 36, 8, [0, 15, 13], 0x263453);
  box(10, 13, 6, [0, 0, 17], BRASS, 1.6);
  for (const z of [-14, 22]) hide.add(new THREE.TorusGeometry(5.5 * Q, 1.4 * Q, 6, 14), BRASS, place(xyz(V(277, 320, z)), [0, 1.2, 0]));

  // ── 목과 머리
  hide.add(limb([V(203, 152, -6), V(203, 128, -4), V(203, 98, 0)], [19, 17.5, 18.5], 20, 8), SKIN);
  const HEAD = [[20, 5, 5, 6], [26, 17, 15, 19], [38, 25, 21, 27], [52, 28, 24, 31], [66, 28.3, 25, 32], [80, 26.6, 25.5, 29], [90, 23.5, 25, 22], [99, 18, 24, 12], [106, 12, 22, 2], [111, 6.5, 19, -6], [113, 1, 14, -8]];
  const face = loft(Array.from({ length: 44 }, (_, i) => { const y = lerp(20, 113, i / 43), [, hw, f, b] = along(HEAD, y); return oval(y, hw, f, b, 56, 203, 0, 2.1, () => 1).map((p) => { // 콧날과 눈자리, 입술의 굴곡
    const x = p.x / Q, up = p.z > 0 ? 1 : 0, nose = Math.exp(-((x / 3.6) ** 2)) * (7 * Math.exp(-(((y - 87) / 5) ** 2)) + 3.6 * Math.exp(-(((y - 77) / 9) ** 2))), eye = -2.6 * Math.exp(-(((Math.abs(x) - 11) / 7) ** 2) - ((y - 72) / 6) ** 2), lips = 1.6 * Math.exp(-((x / 8) ** 2) - ((y - 96) / 4) ** 2);
    p.z += up * (nose + eye + lips) * Q;
    return p;
  }); }));
  skull.add(face, 0xffffff);
  for (const s of [-1, 1]) {
    hide.add(new THREE.SphereGeometry(7 * Q, 12, 10), 0xefc9bb, place(xyz(V(203 + s * 28.5, 77, -3)), [0, s * 0.5, s * -0.12], [0.45, 1.35, 0.85]));
    hide.add(new THREE.TorusGeometry(5.6 * Q, 1.3 * Q, 5, 14), 0xe9b9aa, place(xyz(V(203 + s * 31, 76, -1)), [0, s * 1.1, 0], [0.8, 1.35, 1]));
  }
  // ── 머리카락: 끝이 뾰족한 가닥을 겹친다. 앞머리는 오른쪽 가르마에서 갈라져 내린다
  locks.add(loft(Array.from({ length: 18 }, (_, i) => { const y = lerp(20, 92, i / 17), [, hw, f, b] = along(HEAD, y); return oval(y, hw + 4, y < 48 ? f + 3 : -4, b + 5, 40, 203, 0, 2.1); })), 0xbda56f);
  const pale = new THREE.Color(0xe6d5a6), deep = new THREE.Color(0xa88d58);
  const lock = (points: THREE.Vector3[], width: number, tone = 0) => {
    const curve = new THREE.CatmullRomCurve3(points), n = 12, mid = V(203, 62, -4);
    const tint = c.clone().set(HAIR).lerp(tone > 0 ? pale : deep, Math.abs(tone));
    locks.add(loft(Array.from({ length: n + 1 }, (_, i) => {
      const s = i / n, p = curve.getPoint(s), g = curve.getTangent(s), out = p.clone().sub(mid).normalize(), u = g.clone().cross(out).normalize(), o = u.clone().cross(g).normalize(), w = width * Q * (s < 0.3 ? lerp(0.55, 1, s / 0.3) : Math.max(0.03, 1 - ((s - 0.3) / 0.7) ** 1.6));
      return Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * Math.PI * 2; return p.clone().addScaledVector(u, Math.cos(a) * w).addScaledVector(o, Math.sin(a) * w * 0.42); });
    })), tint);
  };
  const rnd = locks.rnd, part = 211;
  for (let i = 0; i < 13; i++) { // 앞머리: 왼쪽(그림)으로 길게 쓸어내린다
    const k = i / 12, x = lerp(part - 2, 173, k), end = lerp(199, 170, k ** 0.7);
    lock([V(part - 1 - 3 * k, 32, 21), V(lerp(part - 3, x - 2, 0.75), 38 + 2 * k, 30 - 10 * k), V(lerp(x, end, 0.6), 54 + 3 * k, 31 - 16 * k ** 1.5), V(end + (rnd() - 0.5) * 3, 58 + 9 * k + 13 * k * k + rnd() * 5, 30 - 23 * k ** 1.4)], 4.6 + rnd() * 1.2, (rnd() - 0.45) * 1.1);
  }
  for (let i = 0; i < 9; i++) {
    const k = i / 8, end = lerp(219, 237, k ** 0.8);
    lock([V(part + 1 + 3 * k, 32, 21), V(lerp(part + 3, end, 0.55), 37 + 3 * k, 29 - 9 * k), V(end - 1, 51 + 4 * k, 27 - 16 * k ** 1.5), V(end + 1 + (rnd() - 0.5) * 3, 62 + 13 * k + rnd() * 4, 25 - 21 * k ** 1.4)], 4.4 + rnd() * 1.2, (rnd() - 0.45) * 1.1);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { // 옆머리. 끝이 밖으로 뻗친다
    const z = 10 - i * 4.4, x = 203 + s * 29, low = 92 + rnd() * 14 + i * 2;
    lock([V(203 + s * 24, 38, z * 0.8), V(x + s * 3, 56, z), V(x + s * (3 + rnd() * 2), lerp(56, low, 0.65), z - 2), V(x + s * (3 + rnd() * 9), low, z - 5)], 4.4 + rnd(), (rnd() - 0.5) * 1.1);
  }
  for (let i = 0; i < 24; i++) { // 뒷머리는 목덜미까지
    const a = Math.PI * (1.06 + 0.88 * (i / 23)), r = 33 + (i % 2) * 2, x = Math.cos(a), z = Math.sin(a), low = 106 + rnd() * 22;
    lock([V(203 + x * 24, 40, z * 26), V(203 + x * r, 60, z * r), V(203 + x * (r - 3), 86, z * (r - 1) - 1), V(203 + x * (r - 9 + rnd() * 9), low, z * (r - 6 + rnd() * 6) - 2)], 4.8 + rnd(), (rnd() - 0.5) * 1.1);
  }
  // ── 베레모: 여덟 폭, 앞으로 살짝 나온 챙, 옆으로 기울여 쓴다
  const hat = new Kit(85), tilt = new THREE.Matrix4().makeTranslation(...xyz(V(202, 40, -3))).multiply(place([0, 0, 0], [-0.16, 0, 0.13]));
  hat.add(loft(Array.from({ length: 20 }, (_, i) => {
    const v = i / 19, y = v < 0.3 ? lerp(-5, 3, v / 0.3) : 3 + 21 * Math.sin(((v - 0.3) / 0.7) * Math.PI * 0.5), r = v < 0.3 ? lerp(33, 43.5, Math.sin((v / 0.3) * Math.PI * 0.5)) : 43.5 * Math.cos(((v - 0.3) / 0.7) * Math.PI * 0.5) ** 0.62;
    return Array.from({ length: 64 }, (_, k) => { const a = (k / 64) * Math.PI * 2, seam = 1 - 0.022 * Math.exp(-((Math.abs(((a / Math.PI) * 4 + 0.5) % 1 - 0.5) / 0.09) ** 2)); return new THREE.Vector3(Math.cos(a) * Math.max(r, 0.3) * seam * Q, (y - 2.5 * Math.max(0, Math.sin(a)) * v) * Q, Math.sin(a) * Math.max(r, 0.3) * 1.05 * seam * Q); });
  })), crease(CAP, 0x142a33), tilt);
  hat.add(new THREE.CylinderGeometry(34 * Q, 33 * Q, 9 * Q, 40, 1, true), 0x1c343d, tilt.clone().multiply(place([0, -5 * Q, 0], [0, 0, 0], [1, 1, 1.03])));
  hat.add(new THREE.SphereGeometry(3 * Q, 10, 6), CAP, tilt.clone().multiply(place([0, 24 * Q, 0], [0, 0, 0], [1, 0.6, 1])));
  hat.add(loft(Array.from({ length: 21 }, (_, i) => { const a = lerp(0.42, Math.PI - 0.42, i / 20), bend = Math.sin(((a - 0.42) / (Math.PI - 0.84)) * Math.PI) ** 0.6; return [[33, -4], [33 + 9 * bend, -6.5], [33 + 16 * bend, -10.5], [33 + 15 * bend, -12], [33 + 8 * bend, -8.5], [33, -6]].map(([r, y]) => new THREE.Vector3(Math.cos(a) * r * Q, (y - 1) * Q, Math.sin(a) * r * 1.04 * Q)); })), 0x1f3a44, tilt);

  // ── 팔: 어깨와 팔꿈치에서 굽는다. 오른팔로 손을 흔든다
  const arm = (s: number) => {
    const sleeve = new Kit(86 + s), bare = new Kit(88 + s), X = (x: number) => 203 + s * x, S = V(X(66), 176, -2), E = V(X(93), 290, 0);
    const wrinkle = (t: number, a: number) => 1 + 0.045 * Math.sin(t * 13 + a * 2) * smoothstep(t, 0.2, 0.7) + 0.03 * Math.sin(t * 24 - a * 3) * t;
    sleeve.add(limb([V(X(28), 152, -4), V(X(58), 168, -3), V(X(78), 188, -2), V(X(87), 235, -2), V(X(93), 283, 0)], [12, 23, 27, 27.5, 27, 27, 28, 28.5], 28, 34, wrinkle), (p) => c.copy(white).lerp(cool, clamp((fbm(p.x * 34 + 9, p.y * 20 + p.z * 22) - 0.42) * 2.4, 0, 0.75)));
    sleeve.add(loft([[272, 27], [270, 30], [277, 31.5], [290, 32], [303, 30.5], [306, 28], [302, 24]].map(([y, r]) => { const k = (y - 283) / 120; return oval(y + 0, r, r, r, 28, X(93 + 8 * k), 1, 2, (a) => 1 + 0.025 * Math.sin(a * 5 + y * 0.2)).map((p) => p.setY(p.y - s * ((p.x - V(X(93), 0).x)) * 0.14)); })), (p) => c.copy(white).lerp(cool, clamp((fbm(p.x * 50, p.y * 40 + p.z * 30) - 0.45) * 2, 0, 0.6)));
    const wrist = V(X(113), 405, 10);
    bare.add(limb([V(X(94), 292, 1), V(X(103), 340, 3), wrist], [20, 20.5, 17.5, 13.5, 12], 20, 14), SKIN);
    const palm = [wrist, V(X(117), 424, 13), V(X(116), 440, 15)];
    bare.add(limb(palm, [12, 14.5, 14, 12], 14, 8, (_, a) => 1 - 0.36 * Math.abs(Math.cos(a))), SKIN); // 손등은 옆으로 납작하다
    for (let i = 0; i < 4; i++) { const z = 24 - i * 7.2, l = [22, 26, 24, 18][i]; bare.add(limb([V(X(116), 436, z), V(X(114), 436 + l * 0.55, z + 1), V(X(108 - i * 0.6), 436 + l * 1.15, z)], [4.1, 3.7, 2.4], 8, 7), SKIN); }
    bare.add(limb([V(X(111), 417, 22), V(X(107), 432, 29), V(X(104), 446, 29)], [5, 4.6, 2.8], 8, 7), SKIN);
    const shoulder = new THREE.Group(), elbow = new THREE.Group(), shift = (m: THREE.Mesh, o: THREE.Vector3) => { m.geometry.translate(-o.x, -o.y, -o.z); return m; };
    shoulder.position.copy(S);
    elbow.position.copy(E).sub(S);
    shoulder.add(arriving(shift(sleeve.mesh(matte(THREE.DoubleSide, 0.9)), S), show), elbow);
    elbow.add(arriving(shift(bare.mesh(matte(THREE.FrontSide, 0.6)), E), show));
    return { shoulder, elbow };
  };
  const right = arm(-1), left = arm(1);

  // 머리에 달린 것은 목을 중심으로 함께 움직인다
  const head = new THREE.Group(), pivot = V(203, 112, -4), skin = matte(THREE.FrontSide, 0.62), group = new THREE.Group(), body = new THREE.Group();
  const front2 = skull.mesh(skin), pos = front2.geometry.attributes.position, uv = front2.geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, clamp((pos.getX(i) / Q + 32) / 64, 0, 1), clamp(1 - (810 - pos.getY(i) / Q - 20) / 96, 0, 1)); // 그림을 앞에서 비추듯 입힌다
  skin.map = drawFace();
  for (const mesh of [front2, locks.mesh(matte(THREE.DoubleSide, 0.55)), hat.mesh(matte(THREE.DoubleSide, 0.38, 0.05))]) { mesh.geometry.translate(-pivot.x, -pivot.y, -pivot.z); head.add(arriving(mesh, show)); }
  head.position.copy(pivot);
  body.add(arriving(cloth.mesh(matte(THREE.DoubleSide, 0.88)), show), arriving(hide.mesh(matte(THREE.DoubleSide, 0.42, 0.06)), show), head, right.shoulder, left.shoulder);
  group.add(body);
  return {
    group,
    /** wave는 손을 흔드는 정도 0~1 */
    update(time: number, wave: number): void {
      const breath = Math.sin(time * 1.7), k = wave * wave * (3 - 2 * wave);
      body.scale.set(1, 1 + 0.003 * breath, 1 + 0.006 * breath);
      body.rotation.z = 0.012 * Math.sin(time * 0.8);
      head.rotation.set(0.03 * Math.sin(time * 0.9 + 1), 0.16 * Math.sin(time * 0.47), 0.05 * Math.sin(time * 0.63) - 0.08 * k);
      right.shoulder.rotation.set(-0.3 * k, 0, 0.02 * breath - 0.95 * k);
      right.elbow.rotation.set(0, 0, (-1.85 + 0.32 * Math.sin(time * 7)) * k);
      left.shoulder.rotation.set(0.03 * Math.sin(time * 0.8 + 2), 0, -0.02 * breath);
    },
  };
}
