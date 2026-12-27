import { readFile } from 'node:fs/promises';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** `파일?dense`: 4바이트를 글자 다섯 개로 적어 넣는다(core/dense.ts의 bytes로 되돌린다) */
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&>()[]{}@%#~;';
const dense: Plugin = {
  name: 'dense', enforce: 'pre',
  async load(id) {
    if (!id.endsWith('?dense')) return;
    const raw = await readFile(id.slice(0, -6)), pad = (4 - (raw.length % 4)) % 4, data = Buffer.concat([raw, Buffer.alloc(pad)]);
    let text = String(pad);
    for (let i = 0; i < data.length; i += 4) {
      let v = data.readUInt32BE(i), five = '';
      for (let j = 0; j < 5; j++) { five = DIGITS[v % 85] + five; v = Math.floor(v / 85); }
      text += five;
    }
    return `export default ${JSON.stringify(text)}`;
  },
};
/** 셰이더 글 속의 주석과 들여쓰기를 덜어 낸다 */
const lean: Plugin = {
  name: 'lean', apply: 'build', enforce: 'pre',
  transform(code, id) {
    if (!/\/src\/.*\.ts$/.test(id) && !/\/three\/.*\.js$/.test(id)) return;
    return { code: code.replace(/(\/\* glsl \*\/\s*)`([^`]*)`/g, (_, tag: string, text: string) => `${tag}\`${text.replace(/\/\*[^]*?\*\//g, '').replace(/[ \t]*\/\/[^\n]*/g, '').replace(/\n\s+/g, '\n')}\``), map: null };
  },
};

// 빌드 결과를 index.html 한 파일로 묶어 더블클릭으로도 열 수 있게 한다.
export default defineConfig({ base: './', plugins: [dense, lean, viteSingleFile()] });
