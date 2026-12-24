import * as THREE from 'three';
import { stage } from '../core/stage';
import type { Unit } from '../dive/life';
import { type createCodex } from './codex';
import { FACTS } from './facts';
import { Plate, SERIF } from './plate';

const BUTTON = 46;
const PAD = 148;

/** 바닷물이 화면을 채우고 비우며 장면을 바꾼다. */
function createCurtain() {
  const uniforms = { uLevel: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 }, uAspect: { value: 1 }, uNight: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uLevel, uAlpha, uTime, uAspect, uNight;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9583.13); }
      void main() {
        float x = vUv.x * uAspect;
        float line = uLevel * 1.24 - 0.12 + 0.028 * sin(x * 5.0 + uTime * 5.0) + 0.018 * sin(x * 11.0 - uTime * 7.0);
        float body = smoothstep(0.004, -0.004, vUv.y - line);
        vec3 c = mix(vec3(0.05, 0.42, 0.5), vec3(0.32, 0.8, 0.82), vUv.y);
        c = mix(c, c * vec3(0.12, 0.22, 0.4), uNight);
        c += 0.35 * smoothstep(0.05, 0.0, line - vUv.y) * mix(1.0, 0.4, uNight);
        for (int k = 0; k < 2; k++) { // 솟는 공기 방울
          vec2 g = vec2(x, vUv.y - uTime * (0.55 + 0.25 * float(k))) * (9.0 + 7.0 * float(k)), i = floor(g);
          vec2 o = vec2(hash(i), hash(i + 5.1)) * 0.6 + 0.2;
          float r = 0.06 + 0.13 * hash(i + 9.7), d = length(fract(g) - o);
          c += 0.22 * step(0.55, hash(i + 2.2)) * smoothstep(r, r * 0.6, d) * smoothstep(r * 0.2, r, d);
        }
        gl_FragColor = vec4(c, body * uAlpha);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  }));
  mesh.renderOrder = 10;
  mesh.visible = false;
  let phase: 'idle' | 'cover' | 'wait' | 'reveal' = 'idle', t = 0, down = true, swap = (): Promise<void> | void => {};
  const ease = (x: number) => x * x * (3 - 2 * x);
  return {
    mesh, uniforms,
    get busy() { return phase !== 'idle'; },
    /** 물이 화면을 다 가리고 다음 장면을 준비하는 중 */
    get waiting() { return phase === 'wait'; },
    /** diving: 물이 차오르며 들어간다. 아니면 물이 빠지며 나온다. */
    start(diving: boolean, change: () => Promise<void> | void): void {
      [phase, t, down, swap] = ['cover', 0, diving, change];
    },
    update(dt: number, night: number): void {
      if (phase === 'idle') return;
      uniforms.uTime.value += dt;
      uniforms.uNight.value = night;
      t += dt;
      const k = ease(Math.min(t / 1.0, 1));
      if (phase === 'wait') return;
      const covering = phase === 'cover';
      uniforms.uLevel.value = down ? (covering ? k : 1) : (covering ? 1 : 1 - k);
      uniforms.uAlpha.value = down ? (covering ? 1 : 1 - k) : (covering ? k : 1);
      mesh.visible = true;
      if (t < 1.12) return; // 완전히 가린 화면이 한 번은 그려진 뒤 바꾼다
      if (covering) {
        const show = () => { phase = 'reveal'; t = 0; };
        const work = swap();
        if (work) { phase = 'wait'; void work.then(show); } else show();
      } else { phase = 'idle'; mesh.visible = false; }
    },
  };
}

/** 부딪히거나 쏘였을 때 화면 가장자리가 잠시 흐려진다 */
function createDaze() {
  const uniforms = { uPower: { value: 0 }, uTime: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uPower, uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float d = length(p) + 0.05 * sin(atan(p.y, p.x) * 7.0 + uTime * 5.0);
        gl_FragColor = vec4(0.02, 0.12, 0.2, smoothstep(1.35 - uPower * 0.75, 1.5, d) * uPower);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  }));
  mesh.visible = false;
  return { mesh, uniforms };
}

/** 바다로 나갈 준비를 하는 동안: 가운데 Loading과 도는 물방울, 그 아래 바다 이야기 */
function createLoader() {
  const group = new THREE.Group(), ring = new Plate(76, 76), title = new Plate(220, 44), fact = new Plate(560, 60);
  for (const { mesh } of [ring, title, fact]) { mesh.renderOrder = 12; group.add(mesh); }
  group.visible = false;
  const halo = (c: CanvasRenderingContext2D) => { c.shadowColor = 'rgba(6,62,78,0.75)'; c.shadowBlur = 9; }; // 밝은 물 위에서도 읽히게
  ring.draw((c) => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      c.beginPath();
      c.arc(38 + Math.cos(a) * 27, 38 + Math.sin(a) * 27, 2 + i * 0.36, 0, 7);
      c.fillStyle = `rgba(255,255,255,${0.12 + i * 0.095})`;
      c.fill();
    }
  });
  title.draw((c) => {
    c.font = `600 25px ${SERIF}`;
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    halo(c);
    c.fillText('Loading…', 110, 30);
  });
  let index = Math.floor(Math.random() * FACTS.length), t = 0, alpha = 0;
  const write = () => fact.draw((c) => {
    c.font = `500 15px ${SERIF}`;
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    halo(c);
    const lines = [''];
    for (const word of FACTS[index].split(' ')) {
      const longer = `${lines[lines.length - 1]} ${word}`.trim();
      if (c.measureText(longer).width > fact.w - 16) lines.push(word); else lines[lines.length - 1] = longer;
    }
    lines.forEach((line, i) => c.fillText(line, fact.w / 2, 22 + i * 24));
  });
  return {
    group,
    layout(w: number, h: number): void {
      ring.mesh.position.set(w / 2, h / 2 + 44, 0);
      title.mesh.position.set(w / 2, h / 2 - 22, 0);
      fact.resize(Math.min(560, w - 32), 60);
      fact.mesh.position.set(w / 2, h / 2 - 84, 0);
      write();
    },
    update(dt: number, on: boolean): void {
      if (on && !group.visible) { index = (index + 1 + Math.floor(Math.random() * (FACTS.length - 1))) % FACTS.length; t = 0; write(); }
      alpha += ((on ? 1 : 0) - alpha) * (1 - Math.exp(-dt * 8));
      group.visible = on || alpha > 0.02;
      if (!group.visible) return;
      t += dt;
      if (on && t > 5) { index = (index + 1) % FACTS.length; t = 0; write(); }
      ring.mesh.rotation.z -= dt * 4.2;
      for (const { mesh } of [ring, title, fact]) mesh.material.opacity = alpha;
    },
  };
}

interface Actions { nextDay: () => void; sound: () => void; sail: () => void; home: () => void; codex: () => void }
export interface HudState {
  night: number; day: number; hour: string; sound: boolean; diving: boolean; fresh: boolean;
  dock: THREE.Vector3; view: THREE.PerspectiveCamera; wounded: Unit[]; attacker: Unit | null;
}

/** 게임 화면 안에 그리는 표시와 버튼. HTML을 쓰지 않는다. ⑤단계에서 전체 화면 구성으로 넓힌다. */
export function createHud(actions: Actions, codex: ReturnType<typeof createCodex>) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  const skip = new Plate(BUTTON, BUTTON), speaker = new Plate(BUTTON, BUTTON), clock = new Plate(118, BUTTON);
  const sail = new Plate(168, 48), home = new Plate(168, 48), book = new Plate(112, 48), alert = new Plate(40, 40);
  const curtain = createCurtain(), daze = createDaze(), loader = createLoader();
  const pad = new Plate(PAD, PAD), steer = new THREE.Vector2();
  let padKey = '';
  scene.add(daze.mesh, clock.mesh, skip.mesh, speaker.mesh, sail.mesh, home.mesh, book.mesh, alert.mesh, pad.mesh, codex.mesh, curtain.mesh, loader.group);
  sail.mesh.visible = home.mesh.visible = alert.mesh.visible = false;
  const buttons = [
    { plate: skip, act: actions.nextDay }, { plate: speaker, act: actions.sound },
    { plate: sail, act: actions.sail }, { plate: home, act: actions.home }, { plate: book, act: actions.codex },
  ];
  // 맞힌 생물의 남은 기운
  const bars = Array.from({ length: 6 }, () => {
    const make = (color: number, opacity: number) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, toneMapped: false }));
    const back = make(0x0f2a38, 0.55), front = make(0xffd27a, 1);
    scene.add(back, front);
    return { back, front };
  });
  alert.draw((c) => {
    c.beginPath(); c.arc(20, 20, 17, 0, 7); c.fillStyle = '#e8573a'; c.fill();
    c.fillStyle = '#fff';
    c.beginPath(); c.roundRect(17.6, 9, 4.8, 13, 2.4); c.fill();
    c.beginPath(); c.arc(20, 27.5, 2.8, 0, 7); c.fill();
  });
  let key = '', pop = 0, asked = false, grow = 0, clockTime = 0, power = 0;

  const layout = () => {
    const w = stage.w, h = stage.h;
    camera.right = w;
    camera.top = h;
    camera.updateProjectionMatrix();
    skip.mesh.position.set(w - 48, 48, 0);
    speaker.mesh.position.set(w - 48 - BUTTON - 10, 48, 0);
    clock.mesh.position.set(w - 25 - clock.w / 2, 48 + BUTTON + 6, 0);
    book.mesh.position.set(24 + book.w / 2, 48, 0);
    home.mesh.position.set(24 + home.w / 2, h - 46, 0);
    for (const { mesh } of [curtain, daze]) {
      mesh.position.set(w / 2, h / 2, 0);
      mesh.scale.set(w, h, 1);
    }
    curtain.uniforms.uAspect.value = w / h;
    pad.mesh.position.set(20 + PAD / 2, 48 + 24 + 8 + PAD / 2, 0);
    loader.layout(w, h);
    codex.layout();
  };
  layout();

  const paint = (dark: boolean, s: HudState) => {
    const ink = dark ? '#eef0ff' : '#4a4038', pane = dark ? 'rgba(52,64,104,0.82)' : 'rgba(255,253,248,0.88)';
    const line = dark ? 'rgba(200,212,255,0.3)' : 'rgba(90,76,60,0.18)';
    const pill = (plate: Plate, text: string, fill: string, color: string, shift = 0) => plate.draw((c) => {
      c.beginPath();
      c.roundRect(2, 2, plate.w - 4, plate.h - 4, plate.h / 2 - 2);
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = line;
      c.stroke();
      c.fillStyle = color;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `600 17px ${SERIF}`;
      c.fillText(text, plate.w / 2 + shift, plate.h / 2 + 1);
      if (!shift) return;
      c.strokeStyle = color; // 펼친 책
      c.lineWidth = 1.7;
      c.lineJoin = 'round';
      c.translate(33, plate.h / 2);
      for (const x of [-1, 1]) { c.beginPath(); c.moveTo(0, -6); c.quadraticCurveTo(x * 5, -9.5, x * 11, -7); c.lineTo(x * 11, 6); c.quadraticCurveTo(x * 5, 3.5, 0, 7); c.closePath(); c.stroke(); }
      if (s.fresh) { c.beginPath(); c.arc(12, -10, 5, 0, 7); c.fillStyle = '#e8573a'; c.fill(); } // 새로 해금된 것이 있다
    });
    pill(sail, '바다로 나가기', dark ? '#2f7f95' : '#1f7f8c', '#ffffff');
    pill(home, '섬으로 돌아가기', pane, ink);
    pill(book, '도감', pane, ink, 17);
    const disc = (c: CanvasRenderingContext2D) => {
      c.beginPath();
      c.arc(BUTTON / 2, BUTTON / 2, BUTTON / 2 - 2, 0, 7);
      c.fillStyle = pane;
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = line;
      c.stroke();
      c.translate(BUTTON / 2, BUTTON / 2);
      c.strokeStyle = c.fillStyle = ink;
      c.lineWidth = 1.7;
      c.lineCap = c.lineJoin = 'round';
    };
    skip.draw((c) => { // 다음 날: 떠오르는 해
      disc(c);
      c.beginPath(); c.moveTo(-11, 7); c.lineTo(11, 7); c.stroke();
      c.beginPath(); c.arc(0, 7, 5.6, Math.PI, 0); c.stroke();
      for (const a of [-2.6, -2.05, -1.09, -0.54]) { c.beginPath(); c.moveTo(Math.cos(a) * 8.4, 7 + Math.sin(a) * 8.4); c.lineTo(Math.cos(a) * 11, 7 + Math.sin(a) * 11); c.stroke(); }
      c.beginPath(); c.moveTo(0, -2.5); c.lineTo(0, -11); c.moveTo(-3.6, -7.6); c.lineTo(0, -11.2); c.lineTo(3.6, -7.6); c.stroke();
    });
    clock.draw((c) => {
      c.font = `600 15px ${SERIF}`;
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      c.fillStyle = s.diving || dark ? '#ffffff' : ink;
      if (s.diving || dark) { c.shadowColor = 'rgba(10,40,60,0.6)'; c.shadowBlur = 6; }
      c.fillText(`${s.day}일째 ${s.hour}`, clock.w - 4, BUTTON / 2);
      c.shadowBlur = 0;
    });
    speaker.draw((c) => {
      disc(c);
      c.beginPath();
      for (const [x, y] of [[-9, -3], [-5.5, -3], [-1, -7], [-1, 7], [-5.5, 3], [-9, 3]]) c.lineTo(x, y);
      c.closePath();
      c.stroke();
      if (s.sound) for (const r of [4.5, 8.5]) {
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
  };

  /** 터치 화면의 방향키. 누르고 있는 쪽이 밝아진다 */
  const paintPad = () => pad.draw((c) => {
    c.translate(PAD / 2, PAD / 2);
    c.lineJoin = 'round';
    for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const on = steer.x * x - steer.y * y > 0.35;
      c.save();
      c.rotate(Math.atan2(x, -y));
      c.beginPath();
      c.roundRect(-23, -72, 46, 50, 14);
      c.fillStyle = on ? 'rgba(255,255,255,0.92)' : 'rgba(255,253,248,0.5)';
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = 'rgba(30,70,84,0.28)';
      c.stroke();
      c.beginPath();
      c.moveTo(0, -57); c.lineTo(10, -41); c.lineTo(-10, -41);
      c.closePath();
      c.fillStyle = c.strokeStyle = on ? '#1f7f8c' : 'rgba(40,72,84,0.85)';
      c.lineWidth = 3;
      c.fill();
      c.stroke();
      c.restore();
    }
  });

  const at = (x: number, y: number) => buttons.find(({ plate: { mesh, w, h } }) => mesh.visible
    && Math.abs(x - mesh.position.x) < w / 2 + 3 && Math.abs(stage.h - y - mesh.position.y) < h / 2 + 3);
  const p = new THREE.Vector3();
  const { clamp } = THREE.MathUtils;

  return {
    layout, curtain,
    over: (x: number, y: number) => curtain.busy || codex.open || !!at(x, y),
    /** 버튼을 눌렀으면 true. 장면을 바꾸거나 도감을 보는 동안에는 바다를 누를 수 없다. */
    press(x: number, y: number): boolean {
      if (curtain.busy) return true;
      if (codex.open) { codex.press(x, y); return true; }
      const b = at(x, y);
      b?.act();
      return !!b;
    },
    /** 방향키가 가리키는 쪽 (x 오른쪽, y 앞) */
    steer,
    /** 손가락이 방향키 위에 있으면 true */
    onPad: (x: number, y: number) => pad.mesh.visible && !codex.open && !curtain.busy
      && Math.abs(x - pad.mesh.position.x) < PAD / 2 + 6 && Math.abs(stage.h - y - pad.mesh.position.y) < PAD / 2 + 4,
    /** 누른 채 미끄러지면 방향이 따라 바뀐다. 대각선도 된다 */
    pushPad(x: number, y: number): void {
      const dx = x - pad.mesh.position.x, dy = stage.h - y - pad.mesh.position.y;
      if (Math.hypot(dx, dy) < 12) return void steer.set(0, 0);
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
      steer.set(Math.cos(a), Math.sin(a));
    },
    /** 선착장 위에 '바다로 나가기' 버튼을 띄우거나 감춘다 */
    ask(open: boolean): void { asked = open; },
    /** 도감 버튼이 살짝 튄다 */
    pop(): void { pop = 1; },
    daze(amount: number): void { power = amount; },
    update(dt: number, s: HudState): void {
      const dark = s.night > 0.5, next = [dark, s.day, s.hour, s.sound, s.diving, s.fresh].join();
      if (next !== key) paint(dark, s);
      key = next;
      clockTime += dt;
      curtain.update(dt, s.night);
      loader.update(dt, curtain.waiting);
      home.mesh.visible = s.diving;
      pad.mesh.visible = s.diving && stage.touch;
      const aim = `${steer.x.toFixed(1)},${steer.y.toFixed(1)}`;
      if (pad.mesh.visible && aim !== padKey) { padKey = aim; paintPad(); }
      pop *= Math.exp(-dt * 7);
      book.mesh.scale.setScalar(1 + 0.12 * pop);
      power = Math.max(0, power - dt * 0.75);
      daze.mesh.visible = power > 0.01;
      daze.uniforms.uPower.value = Math.min(1, power);
      daze.uniforms.uTime.value = clockTime;

      const w = stage.w, h = stage.h;
      const project = (at: THREE.Vector3) => p.copy(at).project(s.view).set((p.x + 1) / 2 * w, (p.y + 1) / 2 * h, p.z);
      bars.forEach(({ back, front }, i) => {
        const u = s.wounded[i];
        back.visible = front.visible = !!u && project(u.pos).z < 1;
        if (!back.visible) return;
        const scale = (s.view.projectionMatrix.elements[5] * h) / 2 / s.view.position.distanceTo(u.pos);
        const long = 34 + u.s.hp * 5, y = Math.min(p.y + u.size * 0.26 * scale + 14, h - 20), k = u.hp / u.s.hp;
        back.position.set(p.x, y, 0);
        back.scale.set(long + 4, 9, 1);
        front.position.set(p.x - (long * (1 - k)) / 2, y, 0);
        front.scale.set(long * k, 5, 1);
      });
      alert.mesh.visible = !!s.attacker;
      if (s.attacker) {
        const front = project(s.attacker.pos).z < 1;
        alert.mesh.position.set(front ? clamp(p.x, 30, w - 30) : w - clamp(p.x, 30, w - 30), front ? clamp(p.y + 46, 110, h - 90) : 120, 0);
        alert.mesh.scale.setScalar(1 + 0.16 * Math.sin(clockTime * 16));
      }

      grow += ((asked && !s.diving ? 1 : 0) - grow) * (1 - Math.exp(-dt * 14));
      sail.mesh.visible = grow > 0.02;
      sail.mesh.scale.setScalar(grow);
      sail.mesh.material.opacity = grow;
      if (!s.diving) project(s.dock);
      sail.mesh.position.set(clamp(p.x, sail.w / 2 + 12, w - sail.w / 2 - 12), clamp(p.y + 44, 90, h - 40), 0);
    },
    render(renderer: THREE.WebGLRenderer): void {
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = true;
    },
  };
}
