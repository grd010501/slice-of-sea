import * as THREE from 'three';
import { SHELL_COUNT } from './shells';

const SERIF = '"Nanum Myeongjo", "Noto Serif KR", "Apple SD Gothic Neo", serif';
const BUTTON = 46;

/** 캔버스에 그린 그림을 화면 크기 그대로 붙이는 판 */
class Plate {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private ctx: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;

  constructor(readonly w: number, readonly h: number) {
    const canvas = document.createElement('canvas');
    canvas.width = w * 2;
    canvas.height = h * 2;
    this.ctx = canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
    );
  }

  draw(paint: (c: CanvasRenderingContext2D) => void): void {
    const c = this.ctx;
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    paint(c);
    this.texture.needsUpdate = true;
  }
}

function shellIcon(c: CanvasRenderingContext2D, x: number, y: number, r: number, filled: boolean, ink: string): void {
  c.beginPath();
  c.moveTo(x, y + r * 0.8);
  c.arc(x, y, r, Math.PI * 0.86, Math.PI * 0.14);
  c.closePath();
  c.fillStyle = filled ? '#ef8570' : 'rgba(128,128,140,0.16)';
  c.strokeStyle = filled ? '#c9604e' : ink;
  c.globalAlpha = filled ? 1 : 0.45;
  c.fill();
  c.lineWidth = 1;
  c.stroke();
  c.globalAlpha = 1;
  if (!filled) return;
  c.strokeStyle = 'rgba(255,240,228,0.9)';
  for (const a of [-0.55, 0, 0.55]) {
    c.beginPath();
    c.moveTo(x, y + r * 0.6);
    c.lineTo(x + Math.sin(a) * r * 0.78, y - Math.cos(a) * r * 0.78);
    c.stroke();
  }
}

/** 게임 화면 안에 그리는 표시와 버튼. HTML을 쓰지 않는다. ⑤단계에서 전체 화면 구성으로 넓힌다. */
export function createHud(actions: { night: () => void; sound: () => void }) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  const counter = new Plate(330, 74), moon = new Plate(BUTTON, BUTTON), speaker = new Plate(BUTTON, BUTTON);
  scene.add(counter.mesh, moon.mesh, speaker.mesh);
  counter.mesh.material.opacity = 0;
  const buttons = [
    { plate: moon, act: actions.night }, { plate: speaker, act: actions.sound },
  ];
  let found = 0, show = 0, key = '';

  const layout = () => {
    const w = window.innerWidth, h = window.innerHeight;
    camera.right = w;
    camera.top = h;
    camera.updateProjectionMatrix();
    counter.mesh.position.set(Math.round(w / 2), h - 62, 0);
    counter.mesh.scale.setScalar(Math.min(1, (w - 24) / counter.w));
    moon.mesh.position.set(w - 48, 48, 0);
    speaker.mesh.position.set(w - 48 - BUTTON - 10, 48, 0);
  };
  layout();

  const paint = (dark: boolean, night: boolean, sound: boolean) => {
    const ink = dark ? '#eef0ff' : '#4a4038', pane = dark ? 'rgba(52,64,104,0.82)' : 'rgba(255,253,248,0.86)';
    const disc = (c: CanvasRenderingContext2D) => {
      c.beginPath();
      c.arc(BUTTON / 2, BUTTON / 2, BUTTON / 2 - 2, 0, 7);
      c.fillStyle = pane;
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = dark ? 'rgba(200,212,255,0.3)' : 'rgba(90,76,60,0.18)';
      c.stroke();
      c.translate(BUTTON / 2, BUTTON / 2);
      c.strokeStyle = c.fillStyle = ink;
      c.lineWidth = 1.7;
      c.lineCap = c.lineJoin = 'round';
    };
    moon.draw((c) => {
      disc(c);
      if (night) { // 누르면 낮: 해
        c.beginPath();
        c.arc(0, 0, 4.6, 0, 7);
        c.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          c.beginPath();
          c.moveTo(Math.cos(a) * 7.8, Math.sin(a) * 7.8);
          c.lineTo(Math.cos(a) * 10.4, Math.sin(a) * 10.4);
          c.stroke();
        }
      } else { // 누르면 밤: 초승달
        c.beginPath();
        c.arc(0, 0, 8.6, 0.155, 4.557);
        c.arc(4.2, -4.2, 7, 3.803, 0.909, true);
        c.closePath();
        c.stroke();
      }
    });
    speaker.draw((c) => {
      disc(c);
      c.beginPath();
      for (const [x, y] of [[-9, -3], [-5.5, -3], [-1, -7], [-1, 7], [-5.5, 3], [-9, 3]]) c.lineTo(x, y);
      c.closePath();
      c.stroke();
      if (sound) for (const r of [4.5, 8.5]) {
        c.beginPath();
        c.arc(1, 0, r, -0.75, 0.75);
        c.stroke();
      } else {
        c.beginPath();
        c.moveTo(3.5, -3); c.lineTo(9.5, 3);
        c.moveTo(9.5, -3); c.lineTo(3.5, 3);
        c.stroke();
      }
    });
    counter.draw((c) => {
      c.beginPath();
      c.roundRect(1, 1, counter.w - 2, counter.h - 2, 20);
      c.fillStyle = pane;
      c.fill();
      c.fillStyle = ink;
      c.textAlign = 'center';
      c.font = `600 16px ${SERIF}`;
      c.fillText(found === SHELL_COUNT ? '조개를 모두 모았어요' : `조개 ${found} / ${SHELL_COUNT}`, counter.w / 2, 28);
      for (let i = 0; i < SHELL_COUNT; i++) shellIcon(c, 33 + i * 24, 51, 8, i < found, ink);
    });
  };

  const at = (x: number, y: number) => buttons.find(({ plate: { mesh } }) =>
    Math.hypot(x - mesh.position.x, window.innerHeight - y - mesh.position.y) < BUTTON / 2 + 3);

  return {
    layout,
    over: (x: number, y: number) => !!at(x, y),
    /** 버튼을 눌렀으면 true */
    press(x: number, y: number): boolean {
      const b = at(x, y);
      b?.act();
      return !!b;
    },
    shells(n: number): void {
      found = n;
      show = n === SHELL_COUNT ? 7 : 3.5;
      key = '';
    },
    update(dt: number, night: boolean, darkness: number, sound: boolean): void {
      const next = [darkness > 0.5, night, sound].join();
      if (next !== key) paint(darkness > 0.5, night, sound);
      key = next;
      show = Math.max(0, show - dt);
      const m = counter.mesh.material;
      m.opacity += ((show > 0 ? 1 : 0) - m.opacity) * (1 - Math.exp(-dt * 7));
      counter.mesh.visible = m.opacity > 0.01;
    },
    render(renderer: THREE.WebGLRenderer): void {
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = true;
    },
  };
}
