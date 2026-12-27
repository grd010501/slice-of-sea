/** vite.config.ts의 dense와 같은 글자표. 따옴표, 역슬래시, $, <처럼 코드 속에서 길어지는 글자는 뺐다 */
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&>()[]{}@%#~;';

/** `파일?dense`로 읽은 글을 바이트로 되돌린다. base64보다 8% 짧아 한 파일로 묶은 게임이 가벼워진다 */
export function bytes(text: string): Uint8Array<ArrayBuffer> {
  const at = new Uint8Array(128);
  for (let i = 0; i < 85; i++) at[DIGITS.charCodeAt(i)] = i;
  const n = (text.length - 1) / 5, words = new DataView(new ArrayBuffer(n * 4));
  for (let i = 0, k = 1; i < n; i++, k += 5) {
    let v = 0;
    for (let j = 0; j < 5; j++) v = v * 85 + at[text.charCodeAt(k + j)];
    words.setUint32(i * 4, v);
  }
  return new Uint8Array(words.buffer, 0, n * 4 - Number(text[0])); // 첫 글자는 끝에 채운 0의 수
}
