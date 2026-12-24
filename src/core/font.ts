/// <reference types="vite/client" />
import data from '../assets/kkukkuk.woff2?inline';

/** 메모먼트 꾹꾹체를 원본 그대로 게임에 넣어 어느 기기에서나 같은 글씨로 보이게 한다. */
export async function loadFont(): Promise<void> {
  try {
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    document.fonts.add(await new FontFace('Kkukkuk', bytes, { weight: '100 900' }).load());
  } catch (error) {
    console.warn('글꼴을 읽지 못해 기기의 글꼴을 씁니다', error);
  }
}
