import Phaser from 'phaser';
import { onSettingsChange, settings } from './settings';

/**
 * Background music, generated live with WebAudio: a gentle lo-fi night loop in
 * D major pentatonic. A pad and a kalimba melody always play; bass, shaker and drums
 * fade in with `intensity`, so the music gets busier when the stall does.
 *
 * Everything is scheduled a little ahead on the AudioContext clock, so timing stays
 * tight even when the main thread is busy.
 *
 * The short stings that open and win a night are played on the same voices and in the
 * same key, so they ring over the loop instead of against it.
 */

const BPM = 84;
const STEP = 60 / BPM / 4; // one 16th note
const LOOKAHEAD = 0.15;

type Chord = { pad: number[]; bass: number; tones: number[] };

/** Where a voice plays: straight out, and into the reverb. */
type Bus = { dry: AudioNode; wet: AudioNode };

export type Sting = 'open' | 'win';

/** How loud the stings play against the sound effects' volume. */
const STING_GAIN = 1.3;

const n = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// Voicings around the middle of the keyboard so the pad stays soft on laptop speakers.
const CHORDS: Record<string, Chord> = {
  Dmaj9: { pad: [54, 57, 61, 64], bass: 38, tones: [62, 66, 69, 74, 76] },
  Bm7: { pad: [57, 59, 62, 66], bass: 47, tones: [59, 62, 66, 71, 74] },
  Gmaj7: { pad: [55, 59, 62, 66], bass: 43, tones: [59, 62, 66, 67, 71] },
  A7sus: { pad: [57, 62, 64, 67], bass: 45, tones: [57, 62, 64, 69, 76] },
  Em7: { pad: [55, 59, 62, 64], bass: 40, tones: [59, 62, 64, 67, 71] },
  Fsm7: { pad: [57, 61, 64, 66], bass: 42, tones: [61, 64, 66, 69, 73] },
  A6: { pad: [57, 61, 64, 66], bass: 45, tones: [61, 64, 66, 69, 73] },
};

const SECTION_A = ['Dmaj9', 'Bm7', 'Gmaj7', 'A6', 'Dmaj9', 'Bm7', 'Em7', 'A7sus'];
const SECTION_B = ['Gmaj7', 'Fsm7', 'Em7', 'Dmaj9', 'Gmaj7', 'Fsm7', 'Em7', 'A7sus'];
const FORM = [...SECTION_A, ...SECTION_A, ...SECTION_B, ...SECTION_A];

/** D major pentatonic across the melody range. */
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83];

/** Melody rhythms, in 16th steps within a bar. Sparse ones first. */
const RHYTHMS = [
  [0, 8],
  [0, 6, 12],
  [2, 8, 12],
  [0, 4, 8, 14],
  [0, 3, 6, 10, 12],
  [0, 2, 6, 8, 12, 14],
  [4, 6, 8, 11, 14],
];

export class Music {
  private ctx: AudioContext;
  private master: GainNode;
  private dry: GainNode;
  private wet: GainNode;
  /** The music's own output, under the master volume. */
  private bus: Bus;
  /** The stings' own output, at the sound effects' volume rather than the music's. */
  private fx: GainNode;
  private fxBus: Bus;
  private noise: AudioBuffer;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private bar = 0;
  private target = 0.2;
  private level = 0.2;
  private volume = 0.6;
  private lastNote = 66;
  private barRhythm: number[] = [];
  private playing = false;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // A soft limiter keeps sudden stacks of notes from clipping.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    comp.connect(this.master);

    this.dry = ctx.createGain();
    this.dry.gain.value = 1;
    this.dry.connect(comp);

    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulse(2.6, 2.4);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.32;
    this.wet.connect(reverb);
    reverb.connect(comp);
    this.bus = { dry: this.dry, wet: this.wet };

    this.fx = ctx.createGain();
    this.fx.gain.value = 0;
    this.fx.connect(ctx.destination);
    const fxReverb = ctx.createConvolver();
    fxReverb.buffer = reverb.buffer;
    fxReverb.connect(this.fx);
    const fxWet = ctx.createGain();
    fxWet.gain.value = 0.25;
    fxWet.connect(fxReverb);
    this.fxBus = { dry: this.fx, wet: fxWet };

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Overall loudness, 0..1 (from settings). */
  setVolume(v: number) {
    this.volume = v;
    if (this.playing) this.rampMaster(this.gainFor(v), 0.3);
  }

  /** The stings' loudness, 0..1: the sound effects' volume, since they stand in for sound effects. */
  setEffectsVolume(v: number) {
    this.fx.gain.value = STING_GAIN * v;
  }

  /**
   * A short phrase over the loop. `open` climbs the D major chord and rings it like a bell, as
   * the stall opens for the night; `win` climbs higher and lands on a soft Dmaj9 swell.
   */
  sting(kind: Sting) {
    if (this.ctx.state !== 'running') return;
    this.playSting(kind, this.ctx.currentTime + 0.02);
  }

  /** The sting's notes, from time `t`. */
  private playSting(kind: Sting, t: number) {
    const b = this.fxBus;
    if (kind === 'open') {
      [62, 66, 69, 74].forEach((m, i) => this.pluck(n(m), t + i * 0.1, 0.6 + i * 0.1, b));
      for (const m of [74, 78, 81]) this.bell(n(m), t + 0.42, 0.45, b);
    } else {
      [69, 74, 78, 81].forEach((m, i) => this.pluck(n(m), t + i * 0.11, 0.65 + i * 0.1, b));
      this.pad([62, 66, 69, 73, 76], t + 0.4, 1.3, b);
      this.bell(n(86), t + 0.44, 0.55, b);
    }
  }

  /** How busy the music is, 0 (calm menu) to 1 (packed stall). Eases over a few bars. */
  setIntensity(v: number) {
    this.target = Math.max(0, Math.min(1, v));
  }

  start() {
    if (this.playing) return;
    this.playing = true;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.rampMaster(this.gainFor(this.volume), 1.5);
    this.timer = window.setInterval(() => this.schedule(), 30);
  }

  stop(fade = 0.8) {
    if (!this.playing) return;
    this.playing = false;
    this.rampMaster(0, fade);
    const t = this.timer;
    this.timer = null;
    window.setTimeout(() => {
      if (t !== null) window.clearInterval(t);
    }, fade * 1000 + 50);
  }

  private gainFor(v: number) {
    return 0.95 * v * v;
  }

  private rampMaster(to: number, seconds: number) {
    const g = this.master.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + seconds);
  }

  private impulse(seconds: number, decay: number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  private schedule() {
    if (this.ctx.state !== 'running') {
      this.nextTime = this.ctx.currentTime + 0.1;
      return;
    }
    // After a stall (background tab), skip ahead instead of playing a burst of old notes.
    if (this.nextTime < this.ctx.currentTime - 0.2) this.nextTime = this.ctx.currentTime + 0.05;
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += STEP * (this.step % 2 === 0 ? 1.08 : 0.92); // light swing
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar = (this.bar + 1) % FORM.length;
    }
  }

  private playStep(step: number, t: number) {
    const chord = CHORDS[FORM[this.bar]];
    if (step === 0) {
      this.level += (this.target - this.level) * 0.5;
      this.pad(chord.pad, t);
      this.barRhythm = this.pickRhythm();
    }
    const L = this.level;

    // Melody.
    if (this.barRhythm.includes(step)) this.melodyNote(chord, t, step);

    // Bass from low-mid intensity.
    if (L > 0.22 && (step === 0 || step === 10 || (L > 0.6 && step === 6))) {
      this.bass(n(chord.bass), t, step === 0 ? 0.9 : 0.6, STEP * (step === 0 ? 5 : 3));
    }
    // Shaker on 8ths.
    if (L > 0.3 && step % 2 === 0) this.shaker(t, (step % 4 === 2 ? 0.9 : 0.5) * Math.min(1, (L - 0.3) * 2.5));
    // Kick and rim when busy.
    if (L > 0.55) {
      const k = Math.min(1, (L - 0.55) * 3);
      if (step === 0 || step === 8 || (step === 11 && this.bar % 2 === 1)) this.kick(t, 0.8 * k);
      if (step === 4 || step === 12) this.rim(t, 0.7 * k);
    }
    // Wood block pickup into the next bar.
    if (L > 0.4 && step === 14 && this.bar % 4 === 3) this.block(t, 0.6);
  }

  private pickRhythm(): number[] {
    const L = this.level;
    const breathe = this.bar % 4 === 3;
    if (breathe && Math.random() < 0.6) return Math.random() < 0.5 ? [0] : [];
    if (L < 0.25 && Math.random() < 0.35) return [];
    const max = Math.min(RHYTHMS.length - 1, Math.round(1 + L * 5));
    const min = L > 0.5 ? 2 : 0;
    return RHYTHMS[min + Math.floor(Math.random() * (max - min + 1))];
  }

  private melodyNote(chord: Chord, t: number, step: number) {
    // Prefer chord tones near the last note, moving mostly by small steps.
    const downbeat = step % 4 === 0;
    const pool = downbeat ? chord.tones.filter((m) => SCALE.includes(m)) : SCALE;
    const candidates = (pool.length ? pool : SCALE)
      .map((m) => ({ m, d: Math.abs(m - this.lastNote) }))
      .filter((c) => c.d <= 7)
      .sort((a, b) => a.d - b.d);
    const choice = candidates.length
      ? candidates[Math.min(candidates.length - 1, Math.floor(Math.random() * Math.min(3, candidates.length)))].m
      : 69;
    // Drift back toward the middle of the range.
    this.lastNote = choice > 79 && Math.random() < 0.5 ? choice - 12 : choice < 64 && Math.random() < 0.5 ? choice + 12 : choice;
    this.pluck(n(this.lastNote), t, downbeat ? 0.85 : 0.65);
  }

  // ---------------------------------------------------------------------------
  // Voices
  // ---------------------------------------------------------------------------

  private env(t: number, peak: number, attack: number, decay: number, out: AudioNode): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(out);
    return g;
  }

  private pad(notes: number[], t: number, dur = STEP * 16, bus: Bus = this.bus) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900 + this.level * 500;
    filter.Q.value = 0.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.036, t + 0.9);
    g.gain.setValueAtTime(0.036, t + dur - 0.2);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.4);
    filter.connect(g);
    g.connect(bus.dry);
    g.connect(bus.wet);
    for (const m of notes) {
      for (const [type, detune, gain] of [['triangle', -6, 1], ['sawtooth', 7, 0.35]] as const) {
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.value = n(m);
        o.detune.value = detune;
        const og = this.ctx.createGain();
        og.gain.value = gain;
        o.connect(og).connect(filter);
        o.start(t);
        o.stop(t + dur + 1.5);
      }
    }
  }

  private pluck(freq: number, t: number, vel: number, bus: Bus = this.bus) {
    // Kalimba-ish: a sine with a quick, bright attack partial.
    const body = this.env(t, 0.2 * vel, 0.004, 1.1, bus.dry);
    body.connect(bus.wet);
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    o.connect(body);
    const tine = this.env(t, 0.06 * vel, 0.002, 0.18, bus.dry);
    const o2 = this.ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 4.07;
    o2.connect(tine);
    o.start(t);
    o2.start(t);
    o.stop(t + 1.3);
    o2.stop(t + 0.3);
  }

  private bell(freq: number, t: number, vel: number, bus: Bus) {
    // A small struck bar: the note, and two quieter overtones at a bell's stretched ratios that
    // die away first, so it rings bright and settles round.
    for (const [ratio, peak, decay] of [[1, 0.16, 1.6], [2.76, 0.05, 0.5], [5.4, 0.025, 0.22]] as const) {
      const g = this.env(t, peak * vel, 0.003, decay, bus.dry);
      g.connect(bus.wet);
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * ratio;
      o.connect(g);
      o.start(t);
      o.stop(t + decay + 0.1);
    }
  }

  private bass(freq: number, t: number, vel: number, dur: number) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.34 * vel, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.17 * vel, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    f.connect(g).connect(this.dry);
    const o = this.ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq;
    o.connect(f);
    o.start(t);
    o.stop(t + dur + 0.2);
  }

  private noiseHit(t: number, peak: number, decay: number, type: BiquadFilterType, freq: number, q = 0.8) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.env(t, peak, 0.002, decay, this.dry);
    src.connect(f).connect(g);
    src.start(t, Math.random() * 0.5);
    src.stop(t + decay + 0.05);
  }

  private shaker(t: number, vel: number) {
    this.noiseHit(t, 0.06 * vel, 0.05, 'highpass', 7000);
  }

  private rim(t: number, vel: number) {
    this.noiseHit(t, 0.12 * vel, 0.07, 'bandpass', 1900, 1.4);
  }

  private kick(t: number, vel: number) {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    const g = this.env(t, 0.46 * vel, 0.004, 0.26, this.dry);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.32);
  }

  private block(t: number, vel: number) {
    for (const [f, a] of [[880, 0.07], [1320, 0.03]] as const) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = this.env(t, a * vel, 0.002, 0.08, this.dry);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.12);
      const g2 = this.env(t + STEP * 2, a * vel * 0.7, 0.002, 0.08, this.dry);
      const o2 = this.ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = f * 0.84;
      o2.connect(g2);
      o2.start(t + STEP * 2);
      o2.stop(t + STEP * 2 + 0.12);
    }
  }
}

// ---------------------------------------------------------------------------
// One shared player for the whole game, on Phaser's own AudioContext so it unlocks
// on the same first click as the sound effects.
// ---------------------------------------------------------------------------

let instance: Music | null = null;

export function music(scene: Phaser.Scene): Music | null {
  if (instance) return instance;
  const ctx = (scene.sound as Phaser.Sound.WebAudioSoundManager).context as AudioContext | undefined;
  if (!ctx || typeof ctx.createOscillator !== 'function') return null;
  instance = new Music(ctx);
  instance.setVolume(settings().music);
  instance.setEffectsVolume(settings().sfx);
  onSettingsChange((s) => {
    instance?.setVolume(s.music);
    instance?.setEffectsVolume(s.sfx);
  });
  return instance;
}
