import kkukkuk from '../assets/kkukkuk.woff2?dense';
import zenmaru from '../assets/zenmaru-part.woff2?dense';
import { bytes } from './dense';

/**
 * 메모먼트 꾹꾹체를 원본 그대로 게임에 넣어 어느 기기에서나 같은 글씨로 보이게 한다.
 * 꾹꾹체에 없는 일본어는 같은 이름 아래 Zen Maru Gothic(사용자가 고른 글꼴)의 쓰는 글자만 담아 보탠다(tools/japanese.py).
 */
export async function loadFont(): Promise<void> {
  try {
    const main = new FontFace('Kkukkuk', bytes(kkukkuk), { weight: '100 900' });
    const more = new FontFace('Kkukkuk', bytes(zenmaru), { weight: '100 900', unicodeRange: 'U+2D, U+3000-30FF, U+4E00-9FFF, U+FF00-FFEF' });
    for (const face of await Promise.all([main.load(), more.load()])) document.fonts.add(face);
  } catch (error) {
    console.warn('글꼴을 읽지 못해 기기의 글꼴을 씁니다', error);
  }
}
