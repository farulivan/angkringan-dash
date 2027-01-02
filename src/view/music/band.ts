/** Where a voice plays: straight out, and into the reverb. */
export type Bus = { dry: GainNode; wet: GainNode };

/** The frequency of a MIDI note. */
export const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/**
 * The instruments every tune is played on. Each call plays one note, chord or hit at a moment on
 * the AudioContext's clock.
 */
export class Band {
  /** How busy the music is right now, 0 (calm menu) to 1 (packed stall). A tune adds players as it climbs. */
  level = 0.2;

  constructor(
    private readonly ctx: BaseAudioContext,
    /** Where everything plays unless it's told otherwise. */
    public bus: Bus,
    private readonly noise: AudioBuffer,
  ) {}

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
