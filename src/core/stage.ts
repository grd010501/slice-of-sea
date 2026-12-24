/**
 * 게임 화면. 항상 가로다. 휴대폰을 세로로 들고 있으면(화면 회전을 잠가 둔 경우도) 화면을 90도 돌려 그린다.
 * 화면 크기와 입력 좌표는 window가 아니라 이 가로 화면을 기준으로 쓴다.
 */
const touch = matchMedia('(pointer: coarse)');
export const stage = { w: 0, h: 0, turned: false, touch: touch.matches };

export function measure(): void {
  const { innerWidth: w, innerHeight: h } = window;
  stage.turned = touch.matches && h > w;
  [stage.w, stage.h] = stage.turned ? [h, w] : [w, h];
}
measure();

export function fitCanvas(canvas: HTMLCanvasElement): void {
  canvas.style.transformOrigin = '0 0';
  canvas.style.transform = stage.turned ? `translateX(${stage.h}px) rotate(90deg)` : '';
}

/** 카메라 조작이 돌아간 화면의 크기를 바르게 읽도록 한다 */
export function mountCanvas(canvas: HTMLCanvasElement): void {
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, stage.w, stage.h);
  fitCanvas(canvas);
}

// 다른 어떤 코드보다 먼저 입력 좌표를 가로 화면의 좌표로 바꾼다
for (const name of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel'] as const) {
  window.addEventListener(name, (e) => {
    if ('pointerType' in e && e.pointerType === 'touch') stage.touch = true;
    if (!stage.turned) return;
    const x = e.clientY, y = window.innerWidth - e.clientX;
    for (const [key, value] of [['clientX', x], ['clientY', y], ['pageX', x], ['pageY', y]] as const) Object.defineProperty(e, key, { value });
  }, { capture: true, passive: true });
}
