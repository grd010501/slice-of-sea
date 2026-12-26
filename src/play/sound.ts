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
  // 바다 소리만 지나는 막. 물속에서는 높은 소리를 걸러 먹먹하게 한다
  const lid = filter('lowpass', 18000, 0.2);
  lid.connect(master);
  const sea = gain(0.1);
  source(0, 0.8).connect(filter('lowpass', 420)).connect(sea).connect(lid);

  // 해변으로 밀려왔다 쓸려 나가는 물결
  const shore = gain(1.1);
  shore.connect(lid);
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
  crickets.connect(lid);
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

  const sweep = (from: number, to: number, volume: number, length: number, at: number) => {
    const o = ctx.createOscillator(), g = gain(0);
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + length);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.02 + length * 0.2, 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + length + 0.05);
  };
  const puff = (from: number, to: number, volume: number, length: number) => {
    const now = ctx.currentTime, s = ctx.createBufferSource(), f = filter('lowpass', from, 0.8), g = gain(volume);
    s.buffer = noise;
    f.frequency.setValueAtTime(from, now);
    f.frequency.exponentialRampToValueAtTime(to, now + length);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    s.connect(f).connect(g).connect(master);
    s.start(now, Math.random() * 7);
    s.stop(now + length + 0.05);
  };

  const SCALE = [0, 2, 4, 7, 9]; // 5음계라 어떤 순서로 울려도 어울린다
  const note = (i: number) => 392 * 2 ** ((SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12);

  return {
    master, lid, sea, shore, crickets, wash,
    /** 이어서 수확할수록 음이 올라간다 */
    chime(step: number): void {
      const now = ctx.currentTime;
      bell(note(step % 10), now, 0.16);
      bell(note((step % 10) + 2), now + 0.11, 0.1);
    },
    /** 작살 쏘는 소리: 짧은 바람 */
    shot(): void { puff(2600, 500, 0.5, 0.2); },
    /** 작살이 꽂히는 소리 */
    thud(last: boolean): void {
      const now = ctx.currentTime;
      sweep(last ? 210 : 280, 60, 0.4, 0.16, now);
      puff(900, 200, 0.5, 0.16);
      if (last) sweep(300, 620, 0.12, 0.22, now + 0.1);
    },
    /** 덤벼들기 전의 낮은 울림 */
    growl(): void {
      const now = ctx.currentTime;
      sweep(70, 120, 0.45, 0.9, now);
      sweep(105, 175, 0.25, 0.9, now);
    },
    bump(): void {
      sweep(120, 38, 0.8, 0.4, ctx.currentTime);
      puff(700, 120, 1.0, 0.9);
    },
    /** 깨갱: 짧게 두 번 솟았다 떨어지는 소리. 몸집이 클수록 낮다 */
    yelp(size: number): void {
      const now = ctx.currentTime, k = Math.min(1.25, Math.max(0.45, 1.5 / Math.sqrt(size)));
      for (const [at, high, volume] of [[0, 1, 0.2], [0.2, 0.82, 0.13]]) {
        sweep(560 * k * high, 1180 * k * high, volume, 0.08, now + at);
        sweep(1180 * k * high, 430 * k * high, volume, 0.2, now + at + 0.06);
      }
    },
    /** 정신을 잃을 때: 느리게 가라앉는 소리 */
    faint(): void {
      const now = ctx.currentTime;
      [6, 4, 2, 0].forEach((n, i) => bell(note(n) / 2, now + 0.25 + i * 0.5, 0.1 - i * 0.015));
      sweep(150, 42, 0.3, 2.4, now);
    },
    /** 조리하는 소리: 지글거림과 보글거림 */
    sizzle(seconds: number): void {
      const now = ctx.currentTime, s = ctx.createBufferSource(), f = filter('highpass', 3400, 0.7), g = gain(0);
      s.buffer = noise;
      g.gain.setValueAtTime(0.0001, now);
      for (let t = 0.05; t < seconds; t += 0.06) g.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.09, now + t); // 기름이 튀듯 들쭉날쭉하게
      g.gain.linearRampToValueAtTime(0.0001, now + seconds);
      s.connect(f).connect(g).connect(master);
      s.start(now, Math.random() * 5);
      s.stop(now + seconds + 0.05);
      for (let t = 0.2; t < seconds; t += 0.13 + Math.random() * 0.12) { const base = 170 + Math.random() * 130; sweep(base, base * 1.9, 0.07, 0.07, now + t); }
    },
    /** 도마에 칼이 닿는 소리 */
    chop(): void { sweep(520, 150, 0.22, 0.06, ctx.currentTime); puff(2400, 700, 0.35, 0.07); },
    /** 물로 씻는 소리 */
    rinse(): void { puff(5200, 900, 0.45, 0.55); },
    /** 양념: 가루는 사각사각, 물은 쪼르르, 덩어리는 톡톡 */
    pour(fall: 'powder' | 'liquid' | 'chunk'): void {
      const now = ctx.currentTime;
      for (let i = 0; i < (fall === 'chunk' ? 4 : 7); i++) {
        const at = now + 0.22 + i * (fall === 'chunk' ? 0.13 : 0.085), base = 380 + Math.random() * 240;
        if (fall === 'liquid') { sweep(base, base * 1.8, 0.06, 0.08, at); continue; }
        if (fall === 'chunk') { sweep(300 + Math.random() * 80, 130, 0.13, 0.07, at); continue; }
        const s = ctx.createBufferSource(), f = filter('highpass', 5200, 0.6), g = gain(0);
        s.buffer = noise;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(0.22, at + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
        s.connect(f).connect(g).connect(master);
        s.start(at, Math.random() * 7);
        s.stop(at + 0.1);
      }
    },
    /** 국자로 젓는 소리 */
    stir(): void { puff(1300, 420, 0.16, 0.26); },
    /** 과정마다의 손맛 */
    craft(kind: string): void {
      const now = ctx.currentTime, k = 0.9 + Math.random() * 0.2;
      if (kind === 'scale') { puff(6200 * k, 2600, 0.34, 0.12); puff(4800, 2200, 0.22, 0.1); }
      else if (kind === 'scrub') { puff(3000 * k, 1100, 0.3, 0.2); sweep(420, 760, 0.04, 0.08, now + 0.05); }
      else if (kind === 'soak') { puff(1500 * k, 420, 0.32, 0.34); sweep(380 * k, 820, 0.07, 0.09, now + 0.08); }
      else if (kind === 'dredge') puff(3600 * k, 1500, 0.2, 0.2);
      else if (kind === 'drain') { puff(4600 * k, 2600, 0.2, 0.16); sweep(300, 560, 0.05, 0.06, now + 0.06); }
      else if (kind === 'fillet') puff(2600 * k, 1500, 0.16, 0.16);
      else if (kind === 'shuck') { sweep(1500, 420, 0.22, 0.05, now); puff(3800, 900, 0.42, 0.07); sweep(260, 120, 0.2, 0.12, now + 0.05); }
      else if (kind === 'squeeze') { puff(2300, 700, 0.32, 0.26); for (let i = 0; i < 4; i++) sweep(620 + 90 * i, 1200, 0.05, 0.06, now + 0.08 + i * 0.05); }
      else if (kind === 'pound') { sweep(190 * k, 52, 0.6, 0.16, now); puff(900, 200, 0.36, 0.09); }
      else if (kind === 'knead') { sweep(150 * k, 70, 0.34, 0.16, now); puff(700, 260, 0.22, 0.18); }
      else if (kind === 'toss') { puff(5200, 2400, 0.34, 0.4); sweep(700, 300, 0.12, 0.06, now); }
      else if (kind === 'bones') sweep(900 * k, 1900, 0.12, 0.06, now);
      else if (kind === 'skim') { sweep(480 * k, 1100, 0.1, 0.09, now); puff(1500, 500, 0.12, 0.14); }
      else if (kind === 'turn') { puff(5600, 3200, 0.3, 0.3); sweep(360, 180, 0.16, 0.07, now + 0.2); }
      else if (kind === 'baste') { puff(5200 * k, 3400, 0.15, 0.2); sweep(520 * k, 940, 0.05, 0.07, now); }
      else if (kind === 'sauce') puff(1500 * k, 600, 0.2, 0.18);
      else if (kind === 'torch') puff(1900 * k, 1300, 0.26, 0.24);
      else if (kind === 'simmer') sweep(170 * k, 330, 0.08, 0.08, now);
    },
    /** 과정 하나를 마쳤을 때. 잘했으면 한 음 더 */
    step(good: boolean): void { const now = ctx.currentTime; bell(note(good ? 5 : 3), now, 0.09); if (good) bell(note(7), now + 0.09, 0.08); },
    /** 찬장이나 냉장고 문을 연다 */
    door(open: boolean): void { sweep(open ? 170 : 210, open ? 240 : 90, 0.12, 0.16, ctx.currentTime); puff(open ? 900 : 600, open ? 300 : 180, 0.3, open ? 0.28 : 0.14); },
    /** 돌바닥을 딛는 부드러운 발소리 */
    footstep(): void { sweep(150 + Math.random() * 30, 62, 0.07, 0.07, ctx.currentTime); puff(900 + Math.random() * 300, 260, 0.05, 0.07); },
    /** 물건에 마우스를 올렸을 때의 작은 달그락 소리 */
    tick(): void { sweep(1250, 900, 0.035, 0.035, ctx.currentTime); },
    /** 물건을 집어 든다 */
    take(): void { sweep(620, 1040, 0.09, 0.09, ctx.currentTime); puff(1900, 700, 0.14, 0.08); },
    /** 펑 하고 연기가 피어오르는 소리 */
    poof(): void { sweep(210, 42, 0.5, 0.24, ctx.currentTime); puff(1500, 160, 0.9, 0.2); puff(700, 240, 0.32, 0.9); },
    /** 요리 완성 */
    dish(first: boolean): void {
      const now = ctx.currentTime;
      (first ? [2, 4, 5, 7] : [4, 7]).forEach((n, i) => bell(note(n), now + 0.22 + i * 0.11, 0.14));
    },
    /** 새 주문이 들어왔을 때의 종소리 */
    order(): void { const now = ctx.currentTime; bell(note(11), now, 0.13); bell(note(9), now + 0.16, 0.13); },
    /** 상인의 배가 들어왔을 때의 뱃종 소리 */
    berth(): void { const now = ctx.currentTime; [0, 0.24, 0.95, 1.19].forEach((at) => { bell(note(7), now + at, 0.1); bell(note(14), now + at, 0.03); }); },
    /** 동전 소리 */
    coins(): void { const now = ctx.currentTime; [10, 13, 12, 15].forEach((n, i) => bell(note(n), now + i * 0.065, 0.075)); },
    /** 잠들 때의 자장가 */
    lull(): void { const now = ctx.currentTime; [7, 5, 6, 4, 2, 0].forEach((n, i) => bell(note(n) / 2, now + 0.2 + i * 0.42, 0.11 - i * 0.012)); },
    /** 물에 들어가거나 나올 때의 물살 */
    plunge(): void {
      const now = ctx.currentTime, s = ctx.createBufferSource(), f = filter('lowpass', 2600, 0.6), g = gain(0);
      s.buffer = noise;
      f.frequency.setValueAtTime(3200, now);
      f.frequency.exponentialRampToValueAtTime(260, now + 1.6);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.8, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
      s.connect(f).connect(g).connect(master);
      s.start(now, Math.random() * 5);
      s.stop(now + 2.3);
    },
    drop(volume = 1): void {
      const now = ctx.currentTime, o = ctx.createOscillator(), g = gain(0);
      const base = 420 + Math.random() * 220;
      o.frequency.setValueAtTime(base, now);
      o.frequency.exponentialRampToValueAtTime(base * 2.3, now + 0.09);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.13 * volume, now + 0.01);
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
  private level = 0.8;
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

  /** 소리 크기 0~1 */
  setVolume(level: number): void {
    this.level = level;
    this.fade();
  }

  private fade(): void {
    if (this.ctx) this.graph!.master.gain.setTargetAtTime(document.hidden ? 0 : 1.5 * this.level, this.ctx.currentTime, 0.12);
  }

  chime(step: number): void { this.graph?.chime(step); }
  plunge(): void { this.graph?.plunge(); }
  shot(): void { this.graph?.shot(); }
  thud(last: boolean): void { this.graph?.thud(last); }
  growl(): void { this.graph?.growl(); }
  yelp(size: number): void { this.graph?.yelp(size); }
  faint(): void { this.graph?.faint(); }
  sizzle(seconds: number): void { this.graph?.sizzle(seconds); }
  poof(): void { this.graph?.poof(); }
  door(open: boolean): void { this.graph?.door(open); }
  tick(): void { this.graph?.tick(); }
  footstep(): void { this.graph?.footstep(); }
  take(): void { this.graph?.take(); }
  dish(first: boolean): void { this.graph?.dish(first); }
  order(): void { this.graph?.order(); }
  berth(): void { this.graph?.berth(); }
  coins(): void { this.graph?.coins(); }
  lull(): void { this.graph?.lull(); }
  chop(): void { this.graph?.chop(); }
  rinse(): void { this.graph?.rinse(); }
  pour(fall: 'powder' | 'liquid' | 'chunk'): void { this.graph?.pour(fall); }
  stir(): void { this.graph?.stir(); }
  craft(kind: string): void { this.graph?.craft(kind); }
  step(good: boolean): void { this.graph?.step(good); }
  bump(): void { this.graph?.bump(); }
  drop(): void { this.graph?.drop(); }

  /** wave: 파도 세기 0~1, night: 밤의 정도 0~1 */
  update(wave: number, night: number, diving: boolean, indoors: boolean): void {
    if (!this.ctx || !this.graph || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, g = this.graph;
    g.lid.frequency.setTargetAtTime(diving ? 420 : indoors ? 1100 : 18000, now, 0.35);
    if (diving && Math.random() < 0.006) g.drop(0.25); // 이따금 올라오는 공기 방울
    g.sea.gain.setTargetAtTime((diving ? 0.14 : 0) + 0.05 + 0.13 * wave, now, 0.6);
    g.shore.gain.setTargetAtTime(0.75 + 0.75 * wave, now, 0.6);
    g.crickets.gain.setTargetAtTime(diving ? 0 : 0.014 * night, now, 0.8);
    if (now > this.next) {
      g.wash(now + 0.05, Math.min(1, wave * (0.6 + Math.random() * 0.7)));
      this.next = now + 4.6 + Math.random() * 2.6 - wave * 1.6;
    }
  }
}
