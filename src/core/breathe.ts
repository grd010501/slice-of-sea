let last = 0, slice = 10;
/** 긴 준비 작업 사이에 숨을 돌려 화면이 멈추지 않게 한다. 한 번에 약 10ms씩만 일한다. */
export async function breathe(): Promise<void> {
  if (performance.now() - last < slice) return;
  await new Promise((done) => setTimeout(done, 0));
  last = performance.now();
}
/** 화면이 가려져 있을 때 하는 일은 한 번에 더 오래 한다. 화면이 느린 기기에서 기다리는 시간이 몇 배로 늘지 않는다 */
export async function hurry<T>(work: () => Promise<T>): Promise<T> {
  slice = 60;
  try { return await work(); } finally { slice = 10; }
}
