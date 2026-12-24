/** 모든 소리를 코드로 만든다. 잔잔한 파도, 밤 풀벌레, 물방울, 조개 종소리 */

function noiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate, n = Math.floor(rate * seconds), fade = Math.floor(rate * 0.5);
  const buffer = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(n + fade);
    let a = 0, b = 0, c = 0;
    for (let i = 0; i < raw.length; i++) { // 분홍 잡음: 빗소리처럼 거칠지 않다
      const w = Math.random() * 2 - 1;
      a = 0.997 * a + 0.099 * w * 0.3;
      b = 0.963 * b + 0.2965 * w * 0.3;
      c = 0.57 * c + 1.0526 * w * 0.3;
      raw[i] = (a + b + c + 0.0555 * w) * 0.45;
    }
    const out = buffer.getChannelData(ch);
    for (let i = 0; i < n; i++) { // 끝을 앞과 겹쳐 반복 이음매를 없앤다
      const k = Math.min(i / fade, 1);
      out[i] = raw[i] * Math.sqrt(k) + (i < fade ? raw[n + i] * Math.sqrt(1 - k) : 0);
    }
  }
  return buffer;
}

/** 소리 그래프. 검사할 때 OfflineAudioContext로도 만들 수 있다. */
export function buildSound(ctx: BaseAudioContext) {
  const master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  master.connect(limiter).connect(ctx.destination);
  const noise = noiseBuffer(ctx, 9);
  const source = (offset: number, rate = 1) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(0, offset);
    return s;
  };
  const filter = (type: BiquadFilterType, frequency: number, q = 0.5) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    return f;
  };
  const gain = (value: number) => {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  };

  // 먼바다: 낮게 깔리는 소리
  const sea = gain(0.1);
  source(0, 0.8).connect(filter('lowpass', 420)).connect(sea).connect(master);

  // 해변으로 밀려왔다 쓸려 나가는 물결
  const shore = gain(1.1);
  shore.connect(master);
  const wash = (at: number, size: number) => {
    const rise = 1.6 + Math.random() * 1.2, fall = 3.2 + Math.random() * 2;
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = filter('lowpass', 300, 0.3), high = filter('highpass', 160), g = gain(0), pan = ctx.createStereoPanner();
    f.frequency.setValueAtTime(350, at);
    f.frequency.exponentialRampToValueAtTime(1500 + 1900 * size, at + rise);
    f.frequency.exponentialRampToValueAtTime(500, at + rise + fall);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.32 + 0.4 * size, at + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, at + rise + fall);
    pan.pan.setValueAtTime(Math.random() * 1.2 - 0.6, at);
    pan.pan.linearRampToValueAtTime(Math.random() * 1.2 - 0.6, at + rise + fall);
    s.connect(high).connect(f).connect(g).connect(pan).connect(shore);
    s.start(at, Math.random() * 8);
    s.stop(at + rise + fall + 0.1);
  };

  // 밤 풀벌레: 아주 작게
  const crickets = gain(0);
  crickets.connect(master);
  for (const [frequency, chirp, rest, side] of [[4150, 17, 0.55, -0.5], [4620, 21, 0.38, 0.6]]) {
    const tone = ctx.createOscillator(), trill = ctx.createOscillator(), phrase = ctx.createOscillator();
    tone.frequency.value = frequency;
    trill.frequency.value = chirp;
    phrase.frequency.value = rest;
    const a = gain(0.5), b = gain(0.5), da = gain(0.5), db = gain(0.5), pan = ctx.createStereoPanner();
    pan.pan.value = side;
    trill.connect(da).connect(a.gain);
    phrase.connect(db).connect(b.gain);
    tone.connect(a).connect(b).connect(pan).connect(crickets);
    for (const o of [tone, trill, phrase]) o.start();
  }

  // 종소리에 쓰는 잔향
  const room = ctx.createConvolver();
  const tail = ctx.createBuffer(2, ctx.sampleRate * 2.2, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = tail.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.5;
  }
  room.buffer = tail;
  room.connect(gain(0.3)).connect(master);

  const bell = (frequency: number, at: number, volume: number) => {
    for (const [ratio, level, length] of [[1, 1, 1.6], [2.01, 0.35, 0.9], [3.98, 0.12, 0.4]]) {
      const o = ctx.createOscillator(), g = gain(0);
      o.frequency.value = frequency * ratio;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(volume * level, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + length);
      o.connect(g);
      g.connect(master);
      g.connect(room);
      o.start(at);
      o.stop(at + length + 0.05);
    }
  };

  const SCALE = [0, 2, 4, 7, 9]; // 5음계라 어떤 순서로 울려도 어울린다
  const note = (i: number) => 392 * 2 ** ((SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12);

  return {
    master, sea, shore, crickets, wash,
    chime(found: number, total: number): void {
      const now = ctx.currentTime;
      bell(note(found - 1), now, 0.16);
      bell(note(found + 1), now + 0.11, 0.1);
      if (found === total) for (let i = 0; i < 8; i++) bell(note(i + 3), now + 0.7 + i * 0.13, 0.11);
    },
    drop(): void {
      const now = ctx.currentTime, o = ctx.createOscillator(), g = gain(0);
      const base = 420 + Math.random() * 220;
      o.frequency.setValueAtTime(base, now);
      o.frequency.exponentialRampToValueAtTime(base * 2.3, now + 0.09);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.13, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      o.connect(g);
      g.connect(master);
      g.connect(room);
      o.start(now);
      o.stop(now + 0.2);
    },
  };
}

/** 첫 클릭이나 키 입력 뒤에 소리를 켠다 (브라우저가 그 전에는 막는다). */
export class Sound {
  on = true;
  private ctx: AudioContext | null = null;
  private graph: ReturnType<typeof buildSound> | null = null;
  private next = 0;

  wake(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.graph = buildSound(this.ctx);
      this.next = this.ctx.currentTime + 0.3;
      this.fade();
      document.addEventListener('visibilitychange', () => this.fade());
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  toggle(): void {
    this.on = !this.on;
    this.wake();
    this.fade();
  }

  private fade(): void {
    if (this.ctx) this.graph!.master.gain.setTargetAtTime(this.on && !document.hidden ? 1.2 : 0, this.ctx.currentTime, 0.5);
  }

  chime(found: number, total: number): void { this.graph?.chime(found, total); }
  drop(): void { this.graph?.drop(); }

  /** wave: 파도 세기 0~1, night: 밤의 정도 0~1 */
  update(wave: number, night: number): void {
    if (!this.ctx || !this.graph || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, g = this.graph;
    g.sea.gain.setTargetAtTime(0.05 + 0.13 * wave, now, 0.6);
    g.shore.gain.setTargetAtTime(0.75 + 0.75 * wave, now, 0.6);
    g.crickets.gain.setTargetAtTime(0.014 * night, now, 0.8);
    if (now > this.next) {
      g.wash(now + 0.05, Math.min(1, wave * (0.6 + Math.random() * 0.7)));
      this.next = now + 4.6 + Math.random() * 2.6 - wave * 1.6;
    }
  }
}
