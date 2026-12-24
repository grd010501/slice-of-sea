let last = 0;
/** 긴 준비 작업 사이에 숨을 돌려 화면이 멈추지 않게 한다. 한 번에 약 10ms씩만 일한다. */
export async function breathe(): Promise<void> {
  if (performance.now() - last < 10) return;
  await new Promise((done) => setTimeout(done, 0));
  last = performance.now();
}
