import * as THREE from 'three';
import book from '../assets/recipe-book.svg?raw';
import { BOOKS, BOOKS_PER_VISIT } from './economy';
import type { Game } from './save';

/** 책이 있어야 만들 수 있는 요리들의 이름. 책 한 권에 요리 하나다 */
export const TITLES = Object.keys(BOOKS);
export const isBook = (name: string): boolean => name in BOOKS;
export const learnedAll = (g: Game): boolean => TITLES.every((name) => g.books.has(name));

/** 상인이 온 날의 책을 정한다. 아직 사지 않은 책에서 똑같은 확률로 고르고, 같은 방문에는 다시 고르지 않는다 */
export function stockBooks(g: Game, day: number, random = Math.random): void {
  if (g.shelfDay === day) return;
  const left = TITLES.filter((name) => !g.books.has(name));
  g.shelf = [];
  while (left.length && g.shelf.length < BOOKS_PER_VISIT) g.shelf.push(left.splice(Math.floor(random() * left.length), 1)[0]);
  g.shelfDay = day;
}

/** 책 그림의 보랏빛. 조개는 늘 금색이고(사용자 요구) 금장식, 책장, 책갈피의 색도 바꾸지 않는다 */
const VIOLET = /#(A582C4|8A66AB|6F4D90|4C3268|77559A|573A75|6A4A8C|432B60|3C2656|C6A9DF|3A2454)/g;
/** 표지의 색: [색상, 채도의 배율, 밝기의 배율]. 처음 것은 받은 그림 그대로의 보라 */
const COVERS: [number, number, number][] = [[0.752, 1, 1], [0.505, 1.25, 0.88], [0.6, 1.35, 0.92], [0.41, 0.85, 0.85], [0.955, 1.25, 0.98], [0.065, 1.1, 0.86]];
/** 사용자가 준 책 그림. 벡터라 어떤 크기로 그려도 또렷하다. 크기를 적어 두어야 모든 브라우저가 캔버스에 그린다 */
const covers = COVERS.map(([hue, rich, light], i) => {
  const ink = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 }, image = new Image();
  const dyed = i ? book.replace(VIOLET, (hex) => { ink.set(hex).getHSL(hsl, THREE.SRGBColorSpace); return `#${ink.setHSL(hue, Math.min(1, hsl.s * rich), hsl.l * light, THREE.SRGBColorSpace).getHexString()}`; }) : book;
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(dyed.replace('<svg ', '<svg width="960" height="1260" '))}`;
  return image;
});
/** 그림을 다 읽으면 알린다 */
export const loadBook = (ready: () => void): void => void Promise.all(covers.map((c) => c.decode())).then(ready, (error) => console.error('레시피북 그림을 읽지 못했습니다', error));
/** 레시피북. 책마다 표지의 색이 다르고 음식 사진은 보이지 않는다 */
export function drawBook(c: CanvasRenderingContext2D, dish: string, x: number, y: number, h: number): void {
  const cover = covers[TITLES.indexOf(dish) % covers.length];
  if (!cover.complete || !cover.naturalWidth) return;
  c.save();
  c.shadowColor = 'rgba(50,40,30,0.3)'; c.shadowBlur = h * 0.05; c.shadowOffsetY = h * 0.02;
  c.drawImage(cover, x, y, (h * 960) / 1260, h);
  c.restore();
}
