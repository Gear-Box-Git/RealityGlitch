/** Low-level WebAudio helpers. Works with live and offline contexts alike. */
export type Ctx = BaseAudioContext;
const LEAD_IN = 0.003;

let noiseCache: { ctx: Ctx; buf: AudioBuffer } | null = null;
export function noiseBuffer(ctx: Ctx): AudioBuffer {
  if (noiseCache?.ctx === ctx) return noiseCache.buf;
  const n = Math.floor(ctx.sampleRate * 2.7), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let s = 0x2f6e2b1;
  for (let i = 0; i < n; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; d[i] = s / 2147483648; }
  noiseCache = { ctx, buf };
  return buf;
}
/** A dark, decaying stereo tail. */
export function impulse(ctx: Ctx, seconds: number, tone: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let s = 7919 * (c + 3), lp = 0, dc = 0;
    for (let i = 0; i < n; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      const u = i / n, k = tone * (1 - u * 0.8);
      lp += (s / 2147483648 - lp) * k;
      dc += (lp - dc) * 0.02;
      d[i] = (lp - dc) * (1 - u) ** 3 * Math.min(1, i / (ctx.sampleRate * 0.012));
    }
  }
  return buf;
}

/** Plucks and hits: straight up, exponential down, exactly zero at the end. */
export function decay(p: AudioParam, t: number, peak: number, d: number, attack = LEAD_IN): void {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.exponentialRampToValueAtTime(peak * 0.001, t + attack + d);
  p.linearRampToValueAtTime(0, t + attack + d + 0.004);
}
/** Held sounds: up, stay, away. */
export function hold(p: AudioParam, t: number, peak: number, attack: number, len: number, release: number): void {
  const top = Math.max(t + attack, t + len);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.setValueAtTime(peak, top);
  p.exponentialRampToValueAtTime(peak * 0.001, top + release);
  p.linearRampToValueAtTime(0, top + release + 0.004);
}
/** Glide through [seconds, value] points. */
export function sweep(p: AudioParam, t: number, pts: [number, number][]): void {
  pts.forEach(([dt, v], i) => (i ? p.exponentialRampToValueAtTime(v, t + dt) : p.setValueAtTime(v, t + dt)));
}

/** One sound: a small graph that takes itself apart when its last source ends. */
export class Patch {
  readonly out: GainNode;
  private nodes: AudioNode[] = [];
  private sources: AudioScheduledSourceNode[] = [];
  private running = 0;
  private killed = false;
  constructor(readonly ctx: Ctx, dest: AudioNode, readonly t: number, private readonly onEnd?: (p: Patch) => void) {
    this.out = this.gain(1, dest);
  }
  private keep<T extends AudioNode>(n: T, dest: AudioNode | AudioParam): T {
    n.connect(dest as AudioNode);
    this.nodes.push(n);
    return n;
  }
  gain(v = 0, dest: AudioNode | AudioParam = this.out): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return this.keep(g, dest);
  }
  pan(x: number, dest: AudioNode = this.out): StereoPannerNode {
    const p = this.ctx.createStereoPanner();
    p.pan.value = x;
    return this.keep(p, dest);
  }
  filter(type: BiquadFilterType, f: number, q: number, dest: AudioNode = this.out): BiquadFilterNode {
    const b = this.ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.Q.value = q;
    return this.keep(b, dest);
  }
  private run<T extends AudioScheduledSourceNode>(s: T, dest: AudioNode | AudioParam, t: number, len: number): T {
    this.keep(s, dest);
    this.sources.push(s);
    this.running++;
    s.onended = () => { if (--this.running <= 0) this.dispose(); };
    if (len < Infinity) s.stop(t + len);
    return s;
  }
  osc(type: OscillatorType, f: number, dest: AudioNode | AudioParam, len: number, detune = 0, at = 0): OscillatorNode {
    const o = this.ctx.createOscillator(), t = this.t + at;
    o.type = type; o.frequency.value = f; o.detune.value = detune;
    o.start(t);
    return this.run(o, dest, t, len);
  }
  noise(dest: AudioNode, len: number, at = 0, rate = 1): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource(), t = this.t + at;
    s.buffer = noiseBuffer(this.ctx); s.loop = true; s.playbackRate.value = rate;
    s.start(t, (t * 0.7919) % 2.5);
    return this.run(s, dest, t, len);
  }
  /** Fade out quickly, then stop. Safe at any time. */
  kill(now: number, fade = 0.03): void {
    if (this.killed) return;
    this.killed = true;
    const g = this.out.gain;
    g.setValueAtTime(1, now);
    g.linearRampToValueAtTime(0, now + fade);
    for (const s of this.sources) try { s.stop(now + fade + 0.01); } catch { /* already over */ }
  }
  private dispose(): void {
    for (const n of this.nodes) n.disconnect();
    for (const s of this.sources) s.onended = null;
    this.nodes = []; this.sources = [];
    this.onEnd?.(this);
  }
}
