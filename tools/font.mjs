// 메모먼트 꾹꾹체를 받아 둔다. 글꼴 파일은 재배포할 수 없어 저장소에 올리지 않는다.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const to = new URL('../src/assets/kkukkuk.woff2', import.meta.url);
const from = 'https://raw.githubusercontent.com/projectnoonnu/2508-2/main/memomentKkukKkuk.woff2'; // 눈누 웹폰트 저장소
const sum = '370dd70908db4669df361afb31e64f2016ac809c9d4afab1527a81336c2ef0ab';

if (!existsSync(to)) {
  const reply = await fetch(from);
  if (!reply.ok) throw new Error(`글꼴을 받지 못했습니다 (${reply.status})`);
  const data = Buffer.from(await reply.arrayBuffer());
  if (createHash('sha256').update(data).digest('hex') !== sum) throw new Error('글꼴 파일이 바뀌었습니다. 확인한 뒤 sum을 고쳐 주세요');
  mkdirSync(new URL('.', to), { recursive: true });
  writeFileSync(to, data);
  console.log('메모먼트 꾹꾹체를 받았습니다');
}
