import portrait from '../assets/manager.webp';
import { stage } from '../core/stage';
import { Plate } from './plate';
import { framed, tone, write } from './skin';

/** 매니저가 건네는 말. when이 있으면 그때만 한다 */
const LINES: { say: [string, string?]; when?: (m: Moment) => boolean }[] = [
  { say: ['어서 오세요.', '오늘은 무엇을 도와드릴까요?'] },
  { say: ['오늘 조식은 어떤 메뉴로 준비할까요?', '손님들이 벌써 기대하고 계세요.'] },
  { say: ['바다에서 막 건져 온 재료는', '향부터 다르더라고요.'] },
  { say: ['로비 화분에 물을 주었더니', '잎이 한결 싱그러워졌어요.'] },
  { say: ['너무 무리하지는 마세요.', '잘 쉬는 것도 중요한 업무랍니다.'] },
  { say: ['상인의 배는 일주일에 한 번 들어와요.', '양념은 넉넉히 준비해 두시면 좋아요.'] },
  { say: ['따뜻한 한 접시가 여행의 기억을', '오래 남긴다고 생각해요.'] },
  { say: ['데스크는 제가 지키고 있을게요.', '요리에만 집중하셔도 됩니다.'] },
  { say: ['좋은 아침이에요!', '창가에 햇살이 가득 들어왔어요.'], when: (m) => m.hour === '아침' },
  { say: ['점심 햇살에 바다가 반짝이네요.', '잠깐 창밖을 보고 가세요.'], when: (m) => m.hour === '점심' },
  { say: ['노을이 로비까지 물들었어요.', '하루 중에 제가 제일 좋아하는 시간이에요.'], when: (m) => m.hour === '저녁' },
  { say: ['늦은 시간까지 고생 많으셨어요.', '오늘 밤은 파도 소리가 참 잔잔하네요.'], when: (m) => m.hour === '밤' },
  { say: ['지난번 요리, 손님들 사이에서', '아직도 이야기가 나온답니다.'], when: (m) => m.served },
];
export interface Moment { hour: string; served: boolean }
export type Choice = 'cook' | 'stock' | 'close';

const W = 660, BOX = 132, H = BOX + 12 + 54;
const CHOICES: { id: Choice; label: string; x: number; w: number }[] = [
  { id: 'cook', label: '요리하기', x: 60, w: 188 }, { id: 'stock', label: '재고관리', x: 260, w: 188 }, { id: 'close', label: '닫기', x: 460, w: 140 },
];

/** 매니저를 눌렀을 때: 아래쪽에 매니저의 한마디와, 그 밑에 요리하기·재고관리·닫기 버튼 */
export function createTalk() {
  const plate = new Plate(W, H), face = new Image(), { mesh } = plate;
  mesh.visible = false;
  mesh.renderOrder = 4;
  face.src = portrait;
  let open = false, dark = false, show = 0, small = 1, hot: Choice | null = null, held: Choice | null = null, say: string[] = [], typed = 0, last = -1, key = '';
  void face.decode().then(() => { key = ''; }, () => undefined);
  const draw = () => {
    const t = tone(dark);
    let left = Math.floor(typed);
    plate.draw((c) => {
      framed(c, 1, 1, W - 2, BOX - 2, 26, t, 8);
      const x = 22, y = 20, s = BOX - 40;
      c.save();
      c.beginPath(); c.roundRect(x, y, s, s, 16); c.clip();
      const g = c.createLinearGradient(0, y, 0, y + s);
      g.addColorStop(0, dark ? '#4a4568' : '#f6e2c6'); g.addColorStop(1, dark ? '#2f3558' : '#d9b48a');
      c.fillStyle = g; c.fillRect(x, y, s, s);
      if (face.complete && face.naturalWidth) { c.imageSmoothingQuality = 'high'; c.drawImage(face, x - 1, y + 3, s + 2, ((s + 2) * face.naturalHeight) / face.naturalWidth); }
      c.restore();
      write(c, '매니저', x + s + 22, 44, 17, t.accent);
      say.forEach((line, i) => { write(c, line.slice(0, Math.max(0, left)), x + s + 22, 74 + i * 27, 19, t.ink); left -= line.length; });
      for (const { id, label, x: bx, w } of CHOICES) {
        const by = BOX + 12, main = id !== 'close';
        c.save();
        c.shadowColor = 'rgba(30,20,12,0.3)'; c.shadowBlur = 8;
        c.beginPath(); c.roundRect(bx + 4, by + 3, w - 8, 46, 23);
        c.fillStyle = main ? (dark ? '#2f7f95' : '#1f7f8c') : t.paper; c.fill();
        c.restore();
        if (id === hot || id === held) { c.beginPath(); c.roundRect(bx + 4, by + 3, w - 8, 46, 23); c.fillStyle = id === held ? 'rgba(0,0,0,0.14)' : main ? 'rgba(255,255,255,0.18)' : 'rgba(128,110,80,0.16)'; c.fill(); }
        write(c, label, bx + w / 2, by + 32, 18, main ? '#ffffff' : t.ink, 'center');
      }
    });
  };
  const local = (x: number, y: number) => [(x - mesh.position.x) / small + W / 2, (y - (stage.h - mesh.position.y)) / small + H / 2];
  const at = (x: number, y: number): Choice | null => { const [u, v] = local(x, y); return CHOICES.find((b) => u >= b.x && u <= b.x + b.w && v >= BOX + 6 && v <= H + 6)?.id ?? null; };
  const speak = (...lines: string[]) => { say = lines; typed = 0; };
  return {
    mesh,
    get open() { return open; },
    /** 말을 건다. 바로 앞에 한 말은 되풀이하지 않는다 */
    start(m: Moment): void {
      const pool = LINES.map((line, i) => ({ line, i })).filter(({ line, i }) => i !== last && (!line.when || line.when(m)));
      const { line, i } = pool[Math.floor(Math.random() * pool.length)];
      last = i;
      open = true;
      hot = held = null;
      speak(...line.say.filter((s) => s !== undefined));
    },
    speak,
    close(): void { open = false; },
    contains(x: number, y: number): boolean { const [u, v] = local(x, y); return open && ((u >= 0 && u <= W && v >= 0 && v <= BOX) || !!at(x, y)); },
    hover(x: number, y: number): void { hot = at(x, y); },
    hold(x: number, y: number): void { held = at(x, y); },
    release(): void { held = null; },
    /** 누른 버튼. 글씨가 나오는 중에 상자를 누르면 한 번에 다 보여 준다 */
    press(x: number, y: number): Choice | null { const on = at(x, y); if (!on) typed = 99; return on; },
    layout(w: number, h: number): void {
      small = Math.min(1, (w - 32) / W, (h * 0.42) / H);
      mesh.position.set(w / 2, (h < 600 ? 8 : 22) + (H / 2) * small, 0);
    },
    update(dt: number, night: boolean): void {
      show += ((open ? 1 : 0) - show) * (1 - Math.exp(-dt * 14));
      mesh.visible = open || show > 0.02;
      if (!mesh.visible) return;
      if (open) typed = Math.min(99, typed + dt * 34);
      dark = night;
      const long = say.reduce((sum, line) => sum + line.length, 0), now = [dark, hot, held, Math.min(long, Math.floor(typed)), say[0]].join();
      if (now !== key) { key = now; draw(); }
      mesh.material.opacity = show;
      mesh.scale.setScalar(small * (0.95 + 0.05 * show));
    },
  };
}
