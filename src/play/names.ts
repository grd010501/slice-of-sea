import * as THREE from 'three';
import { TAU, V, clamp, lerp } from '../food/clay';
import { FONT } from './plate';
import { language, tr } from './words';

/**
 * 재료에 적힌 이름. 병에는 종이 라벨, 그릇에는 앞으로 기울여 두른 종이 이름표(위에서 봐도 읽힌다), 봉투와 종이팩에는 찍은 글씨, 면 다발에는 띠와 꼬리표로 적는다.
 * 모두 그림 한 장에 모아 두고, 물건의 겉면을 따라 휜 얇은 판에 입힌다.
 */
interface Tag {
  /** 줄마다 한 칸. 세로쓰기는 글자마다 나눈다 */
  text: string; down?: boolean;
  /** 판의 가로세로 비율을 정하는 크기 */
  w: number; h: number; ink: string;
  /** 종이의 색과 위아래 띠의 색. 없으면 글씨만 있다 */
  paper?: string; band?: string; hole?: boolean;
}
const CREAM = '#f8efdc', INK = '#3a2617';
const TAGS: Record<string, Tag> = {
  소금: { text: '소금', w: 0.3, h: 0.17, ink: INK, paper: CREAM, band: '#6f9db0' }, 후추: { text: '후추', w: 0.3, h: 0.17, ink: INK, paper: CREAM, band: '#5a4a3c' }, 설탕: { text: '설탕', w: 0.35, h: 0.2, ink: INK, paper: CREAM, band: '#d99a8c' },
  고춧가루: { text: '고춧가루', w: 0.44, h: 0.13, ink: INK, paper: CREAM, band: '#b3261a' }, 카레가루: { text: '카레가루', w: 0.44, h: 0.13, ink: INK, paper: CREAM, band: '#b8761c' }, 강황: { text: '강황', w: 0.23, h: 0.1, ink: INK, paper: CREAM, band: '#e09a10' }, 빵가루: { text: '빵가루', w: 0.37, h: 0.13, ink: INK, paper: CREAM, band: '#c89a5c' }, 참깨: { text: '참깨', w: 0.29, h: 0.13, ink: INK, paper: CREAM, band: '#b08a4c' }, 쌀: { text: '쌀', w: 0.22, h: 0.13, ink: INK, paper: CREAM, band: '#8a9a7c' },
  밀가루: { text: '밀가루', w: 0.52, h: 0.24, ink: '#54301a' }, 파스타면: { text: '파스타면', down: true, w: 0.17, h: 0.58, ink: INK, paper: CREAM, band: '#c98a2c', hole: true }, 국수: { text: '국수', w: 0.34, h: 0.17, ink: '#4a2a16' },
  간장: { text: '간장', down: true, w: 0.3, h: 0.54, ink: INK, paper: CREAM, band: '#b3261a' }, 식초: { text: '식초', down: true, w: 0.28, h: 0.54, ink: INK, paper: CREAM, band: '#4a8a3a' }, 식용유: { text: '식용유', w: 0.5, h: 0.27, ink: INK, paper: CREAM, band: '#dc9a18' },
  올리브유: { text: '올리브유', down: true, w: 0.24, h: 0.74, ink: INK, paper: CREAM, band: '#5c6426' }, 참기름: { text: '참기름', down: true, w: 0.23, h: 0.42, ink: INK, paper: CREAM, band: '#a8742c' }, 맛술: { text: '맛술', down: true, w: 0.25, h: 0.44, ink: INK, paper: CREAM, band: '#2f5486' }, 화이트와인: { text: '화이트\n와인', w: 0.42, h: 0.4, ink: INK, paper: CREAM, band: '#b0923c' },
  우유: { text: '우유', w: 0.42, h: 0.26, ink: '#2d5f9e' }, 생크림: { text: '생크림', w: 0.42, h: 0.2, ink: '#9a4a14' }, 콩물: { text: '콩물', w: 0.42, h: 0.26, ink: '#7a4a1e' }, 코코넛밀크: { text: '코코넛\n밀크', w: 0.44, h: 0.32, ink: '#246a4c' }, 마요네즈: { text: '마요네즈', w: 0.44, h: 0.17, ink: '#b8231a' },
};

/** 그림 속 자리: 왼쪽, 위, 폭, 높이(픽셀) */
const WIDE = 2048, LONG = 440, GAP = 8, spots: Record<string, [number, number, number, number]> = {};
let TALL = 0;
{ // 키가 큰 것부터 줄을 채운다
  let x = 0, y = 0, row = 0;
  const size = (t: Tag) => { const k = LONG / Math.max(t.w, t.h); return [Math.round(t.w * k), Math.round(t.h * k)]; };
  for (const name of Object.keys(TAGS).sort((a, b) => size(TAGS[b])[1] - size(TAGS[a])[1])) {
    const [w, h] = size(TAGS[name]);
    if (x + w + GAP > WIDE) { x = 0; y += row + GAP; row = 0; }
    spots[name] = [x, y, w, h]; x += w + GAP; row = Math.max(row, h);
  }
  TALL = y + row;
}

/** 200픽셀 글자에서 획을 깎는 폭 */
const THIN = 5;
const draw = (c: CanvasRenderingContext2D, t: Tag, w: number, h: number) => {
  const edge = Math.min(w, h), spin = !!t.down && language() === 'en'; // 영어는 글자를 쌓지 않고 옆으로 눕혀 쓴다
  let [top, side] = [0.02 * edge, 0.02 * edge];
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  if (t.paper) {
    c.fillStyle = t.paper; c.beginPath(); c.roundRect(1, 1, w - 2, h - 2, edge * 0.07); c.fill();
    c.save(); c.clip();
    for (let k = 0; k < 420; k++) { c.fillStyle = `rgba(120,84,44,${0.05 * Math.abs(Math.sin(k * 7.3))})`; c.fillRect((k * 97.3) % w, (k * 61.7) % h, 5, 1.6); } // 종이의 섬유
    const bar = edge * 0.09;
    c.fillStyle = t.band!; c.fillRect(0, 0, w, bar); c.fillRect(0, h - bar, w, bar);
    c.restore();
    top = bar + edge * 0.09; side = edge * 0.07;
    if (t.hole) { c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(w / 2, edge * 0.24, edge * 0.075, 0, 7); c.fill(); c.restore(); }
  }
  const from = t.hole ? edge * 0.42 : top, full = [w - side * 2, h - from - top], [room, tall] = spin ? [full[1], full[0]] : full;
  // 글씨는 따로 쓴 뒤 가장자리를 깎아 획을 가늘게 하고 옮긴다
  const pen = document.createElement('canvas'), o = pen.getContext('2d')!;
  pen.width = w; pen.height = h;
  o.lineJoin = 'round'; o.fillStyle = t.ink;
  // 줄마다 실제로 칠해지는 크기를 재서 칸에 꽉 맞춘다. 글자 크기는 모든 줄이 같다
  c.font = o.font = `400 200px ${FONT}`;
  const wide = (m: TextMetrics) => m.actualBoundingBoxRight + m.actualBoundingBoxLeft, high = (m: TextMetrics) => m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const fits = (lines: string[]) => {
    const seen = lines.map((s) => c.measureText(s)), cell = tall / lines.length;
    return { lines, seen, cell, k: Math.min(...seen.map((m) => Math.min(room / (wide(m) + 12), (cell * (lines.length > 1 ? 0.9 : 0.96)) / (high(m) + 12)))) };
  };
  // 한 줄과 두 줄 가운데 크게 쓸 수 있는 쪽
  const said = tr(t.text.replace('\n', '')), ways = language() === 'ko' ? [t.text.split('\n')] : [[said], ...(said.includes(' ') ? [said.split(' ')] : t.text.includes('\n') ? [[said.slice(0, -3), said.slice(-3)]] : [])];
  const { lines, seen, cell, k } = t.down && !spin ? fits([...said]) : ways.map(fits).reduce((a, b) => (b.k > a.k ? b : a));
  lines.forEach((s, i) => {
    const m = seen[i];
    const x = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    o.save(); o.translate(w / 2, from + full[1] / 2); if (spin) o.rotate(Math.PI / 2);
    o.translate(0, cell * (i + 0.5) - tall / 2); o.scale(k, k); if (t.down && s === 'ー') o.rotate(Math.PI / 2);
    o.fillText(s, x, y); o.globalCompositeOperation = 'destination-out'; o.lineWidth = THIN; o.strokeText(s, x, y);
    o.restore();
  });
  c.drawImage(pen, 0, 0);
};

const paint = (c: CanvasRenderingContext2D) => {
  c.clearRect(0, 0, WIDE, TALL);
  for (const [name, [x, y, w, h]] of Object.entries(spots)) { c.save(); c.translate(x, y); draw(c, TAGS[name], w, h); c.restore(); }
};
let sheet: THREE.MeshStandardMaterial | null = null;
/** 언어를 바꾸면 이름을 다시 적는다 */
export const relabel = (): void => { if (!sheet) return; paint((sheet.map!.image as HTMLCanvasElement).getContext('2d')!); sheet.map!.needsUpdate = true; };
/** 이름을 모두 그린 재질. 글꼴을 다 읽은 뒤 처음 쓸 때 그린다 */
export const nameSheet = (): THREE.MeshStandardMaterial => {
  if (sheet) return sheet;
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
  canvas.width = WIDE; canvas.height = TALL;
  paint(c);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; map.premultiplyAlpha = true;
  return (sheet = new THREE.MeshStandardMaterial({ map, roughness: 0.7, transparent: true, premultipliedAlpha: true, depthWrite: false, envMapIntensity: 0.7 }));
};

type Spread = (x: number, y: number) => THREE.Vector3;
/** 이름을 적은 얇은 판. at은 가운데가 (0, 0)인 판 위의 자리를 겉면의 자리로 옮긴다 */
export const written = (name: string, at: Spread, nu = 24, nv = 10): THREE.BufferGeometry => {
  const t = TAGS[name], [x, y, w, h] = spots[name], p: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, q = at((u - 0.5) * t.w, (v - 0.5) * t.h);
    p.push(q.x, q.y, q.z); uv.push((x + u * w) / WIDE, 1 - (y + (1 - v) * h) / TALL);
    if (i < nu && j < nv) { const a = i * (nv + 1) + j, b = a + nv + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
};
/** 돌려 만든 그릇이나 병의 앞면. outer는 [반지름, 높이]의 바깥 선, y는 이름의 가운데 높이다 */
export const round = (outer: number[][], y: number, turn = 0, out = 0.004): Spread => {
  const R = (h: number) => { const i = clamp(outer.findIndex((q) => q[1] >= h), 1, outer.length - 1), [a, b] = [outer[i - 1], outer[i]]; return lerp(a[0], b[0], clamp((h - a[1]) / Math.max(1e-6, b[1] - a[1]), 0, 1)); }, mid = R(y);
  return (dx, dy) => { const r = R(y + dy) + out, a = clamp(dx / mid, -TAU / 4, TAU / 4) + turn; return V(Math.sin(a) * r, y + dy, Math.cos(a) * r); };
};
/** 판판한 면 */
export const flat = (m: THREE.Matrix4): Spread => (x, y) => V(x, y, 0).applyMatrix4(m);
