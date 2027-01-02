import { toBuffer } from '../audio';
import { type Pluck, string } from '../synth';

/** Where a voice plays: straight out, and into the reverb. */
export type Bus = { dry: GainNode; wet: GainNode };

/** The frequency of a MIDI note. */
export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** A note of a phrase: when it starts and how long it lasts, in seconds from the phrase's start, and the note it flicks down from, if it does. */
export interface Note {
  midi: number;
  at: number;
  long: number;
  from?: number;
}

/** The plucked strings: a zither's ring on with a bit of an edge, and a guitar's are nylon. */
const STRINGS = {
  zither: { bright: 0.75, at: 0.12, hold: 2.6 },
  guitar: { bright: 0.35, at: 0.27, hold: 1.8 },
} satisfies Record<string, Pluck>;
/** Strings are worked out this many notes apart, and played a little faster or slower for the ones in between. */
const APART = 5;

/**
 * The instruments every tune is played on. Each call plays one note, chord or hit at a moment on
 * the AudioContext's clock.
 */
export class Band {
  /** How busy the music is right now, 0 (calm menu) to 1 (packed stall). A tune adds players as it climbs. */
  level = 0.2;
  /** Somebody by the fire has a guitar out. */
  strumming = false;
  private readonly strings = new Map<string, AudioBuffer>();
  /** A bamboo flute's own mix of overtones. */
  private readonly bamboo: PeriodicWave;

  constructor(
    private readonly ctx: BaseAudioContext,
    /** Where everything plays unless it's told otherwise. */
    public bus: Bus,
    private readonly noise: AudioBuffer,
  ) {
    this.bamboo = ctx.createPeriodicWave([0, 0, 0, 0, 0, 0], [0, 1, 0.2, 0.11, 0.035, 0.015]);
  }

  private env(t: number, peak: number, attack: number, decay: number, out: AudioNode): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(out);
    return g;
  }

  pad(notes: number[], t: number, dur: number, bus: Bus = this.bus) {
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
        o.frequency.value = hz(m);
        o.detune.value = detune;
        const og = this.ctx.createGain();
        og.gain.value = gain;
        o.connect(og).connect(filter);
        o.start(t);
        o.stop(t + dur + 1.5);
      }
    }
  }

  pluck(freq: number, t: number, vel: number, bus: Bus = this.bus) {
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

  bell(freq: number, t: number, vel: number, bus: Bus = this.bus) {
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

  bass(freq: number, t: number, vel: number, dur: number) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.34 * vel, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.17 * vel, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    f.connect(g).connect(this.bus.dry);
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
    const g = this.env(t, peak, 0.002, decay, this.bus.dry);
    src.connect(f).connect(g);
    src.start(t, Math.random() * 0.5);
    src.stop(t + decay + 0.05);
  }

  shaker(t: number, vel: number) {
    this.noiseHit(t, 0.06 * vel, 0.05, 'highpass', 7000);
  }

  rim(t: number, vel: number) {
    this.noiseHit(t, 0.12 * vel, 0.07, 'bandpass', 1900, 1.4);
  }

  kick(t: number, vel: number) {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    const g = this.env(t, 0.46 * vel, 0.004, 0.26, this.bus.dry);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.32);
  }

  string(kind: keyof typeof STRINGS, midi: number, t: number, vel: number, long = 2) {
    const near = Math.round(midi / APART) * APART;
    const id = kind + near;
    const buffer = this.strings.get(id) ?? toBuffer(this.ctx, string(hz(near), STRINGS[kind]));
    this.strings.set(id, buffer);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = hz(midi) / hz(near);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16 * vel, t);
    g.gain.setTargetAtTime(0, t + long, 0.08);
    src.connect(g);
    g.connect(this.bus.dry);
    g.connect(this.bus.wet);
    src.start(t);
    src.stop(t + long + 0.5);
  }

  /** A guitar chord brushed down across the strings, or up over the top ones. */
  strum(chord: number[], t: number, vel: number, up = false) {
    const strings = up ? chord.slice(-3).reverse() : chord;
    strings.forEach((m, i) => this.string('guitar', m, t + i * 0.014, vel * (0.85 + Math.random() * 0.3), 1.2));
  }

  /**
   * A bamboo flute playing a whole phrase in one breath. It slides from each note to the next, and
   * the long ones swell and begin to tremble.
   */
  flute(phrase: Note[], t: number, vel: number) {
    const { ctx, bus } = this;
    const loud = 0.042 * vel;
    const tone = ctx.createOscillator();
    tone.setPeriodicWave(this.bamboo);
    const amp = ctx.createGain();
    amp.gain.value = 0;
    tone.connect(amp);
    // The breath over the mouth hole, heard most as a note starts.
    const air = ctx.createBufferSource();
    air.buffer = this.noise;
    air.loop = true;
    const mouth = ctx.createBiquadFilter();
    mouth.type = 'bandpass';
    mouth.Q.value = 1.6;
    const breath = ctx.createGain();
    breath.gain.value = 0;
    air.connect(mouth).connect(breath);
    const tremble = ctx.createOscillator();
    tremble.frequency.value = 5.1;
    const depth = ctx.createGain();
    depth.gain.value = 0;
    tremble.connect(depth).connect(tone.detune);
    for (const part of [amp, breath]) {
      part.connect(bus.dry);
      part.connect(bus.wet);
    }

    let rested = true;
    tone.frequency.setValueAtTime(hz(phrase[0].midi) * 0.96, t);
    phrase.forEach(({ midi, at, long, from }, i) => {
      const s = t + at;
      const e = s + long;
      const next = phrase[i + 1];
      const last = !next || next.at > at + long + 0.05;
      if (from) tone.frequency.setTargetAtTime(hz(from), s, 0.006);
      tone.frequency.setTargetAtTime(hz(midi), s + (from ? 0.07 : 0), rested ? 0.03 : 0.013);
      mouth.frequency.setTargetAtTime(hz(midi) * 1.5, s, 0.02);
      // Tongued after a rest. Inside a breath the note only dips for a moment.
      if (!rested) amp.gain.setTargetAtTime(loud * 0.6, s - 0.02, 0.012);
      amp.gain.setTargetAtTime(loud * 0.85, rested ? s : s + 0.02, 0.035);
      breath.gain.setTargetAtTime(loud * (rested ? 1.1 : 0.6), s, 0.015);
      breath.gain.setTargetAtTime(loud * 0.28, s + 0.07, 0.05);
      if (long > 0.7) {
        amp.gain.setTargetAtTime(loud, s + 0.25, 0.2);
        amp.gain.setTargetAtTime(loud * 0.7, s + long * 0.6, 0.3);
        depth.gain.setTargetAtTime(20, s + 0.35, 0.25);
        depth.gain.setTargetAtTime(0, e - 0.03, 0.03);
      }
      if (last) {
        amp.gain.setTargetAtTime(0, e - 0.08, 0.07);
        breath.gain.setTargetAtTime(0, e - 0.08, 0.05);
      }
      rested = last;
    });
    const end = t + phrase[phrase.length - 1].at + phrase[phrase.length - 1].long + 0.6;
    for (const src of [tone, air, tremble]) {
      src.start(t);
      src.stop(end);
    }
  }

  /** A big gong a long way off: low, and beating slowly against itself. */
  gong(t: number, vel: number) {
    for (const [f, peak, decay] of [[73.4, 0.2, 5], [74.5, 0.13, 5], [147.6, 0.1, 3], [196, 0.035, 1.8], [221.5, 0.04, 1.4], [298, 0.018, 0.8]] as const) {
      const g = this.env(t, peak * vel, 0.03, decay, this.bus.dry);
      g.connect(this.bus.wet);
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(g);
      o.start(t);
      o.stop(t + decay + 0.1);
    }
  }

  /** A hand drum: the hum of its large skin, or a slap on the small one. */
  hand(t: number, vel: number, slap = false) {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(slap ? 430 : 148, t);
    o.frequency.exponentialRampToValueAtTime(slap ? 360 : 92, t + 0.06);
    const g = this.env(t, (slap ? 0.07 : 0.3) * vel, 0.003, slap ? 0.07 : 0.3, this.bus.dry);
    g.connect(this.bus.wet);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.4);
    if (slap) this.noiseHit(t, 0.08 * vel, 0.035, 'bandpass', 1500, 1);
    else this.noiseHit(t, 0.03 * vel, 0.02, 'bandpass', 700, 1);
  }

  /** Two knocks on a wood block, the second one `gap` seconds later and a little lower. */
  block(t: number, vel: number, gap: number) {
    for (const [f, a] of [[880, 0.07], [1320, 0.03]] as const) {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = this.env(t, a * vel, 0.002, 0.08, this.bus.dry);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.12);
      const g2 = this.env(t + gap, a * vel * 0.7, 0.002, 0.08, this.bus.dry);
      const o2 = this.ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = f * 0.84;
      o2.connect(g2);
      o2.start(t + gap);
      o2.stop(t + gap + 0.12);
    }
  }
}
