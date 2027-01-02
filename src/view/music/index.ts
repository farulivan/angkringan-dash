import type Phaser from 'phaser';
import type { PlaceId } from '../../sim/places';
import { audioContext } from '../audio';
import { onSettingsChange, settings } from '../settings';
import { Band, type Bus, hz } from './band';
import { ForestTune } from './forest';
import { TownTune } from './town';

/**
 * Background music, generated live with WebAudio. Each place has a tune of its own, and a tune
 * gets busier with `intensity`, as the stall does.
 *
 * Everything is scheduled a little ahead on the AudioContext clock, so timing stays
 * tight even when the main thread is busy.
 *
 * The short stings that open and win a night are played on the same voices and in the
 * same key, so they ring over the tune instead of against it.
 */

/** A place's music: 16 steps to a bar, and after `bars` of them it starts over. */
export interface Tune {
  bpm: number;
  /** How long the first and the second of every two 16ths last, where 1 is exactly their share. */
  swing: [first: number, second: number];
  bars: number;
  /** Play whatever falls on one step, at time `t`. */
  play(band: Band, bar: number, step: number, t: number): void;
}

const TUNES: Record<PlaceId, () => Tune> = {
  town: () => new TownTune(),
  forest: () => new ForestTune(),
};

const LOOKAHEAD = 0.15;

export type Sting = 'open' | 'win';

/** How loud the stings play against the sound effects' volume. */
const STING_GAIN = 1.3;

export class Music {
  private ctx: AudioContext;
  private master: GainNode;
  private limiter: DynamicsCompressorNode;
  private reverb: ConvolverNode;
  private band: Band;
  /** The stings' own output, at the sound effects' volume rather than the music's. */
  private fx: GainNode;
  private fxBus: Bus;
  private place: PlaceId = 'town';
  private tune: Tune = TUNES.town();
  private nextTime = 0;
  private step = 0;
  private bar = 0;
  private target = 0.2;
  private volume = 0.6;
  private playing = false;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // A soft limiter keeps sudden stacks of notes from clipping.
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -14;
    this.limiter.knee.value = 12;
    this.limiter.ratio.value = 4;
    this.limiter.attack.value = 0.01;
    this.limiter.release.value = 0.25;
    this.limiter.connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.6, 2.4);
    this.reverb.connect(this.limiter);

    this.fx = ctx.createGain();
    this.fx.gain.value = 0;
    this.fx.connect(ctx.destination);
    const fxReverb = ctx.createConvolver();
    fxReverb.buffer = this.reverb.buffer;
    fxReverb.connect(this.fx);
    const fxWet = ctx.createGain();
    fxWet.gain.value = 0.25;
    fxWet.connect(fxReverb);
    this.fxBus = { dry: this.fx, wet: fxWet };

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.band = new Band(ctx, this.lane(), noise);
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
   * A short phrase over the tune. `open` climbs the D major chord and rings it like a bell, as
   * the stall opens for the night; `win` climbs higher and lands on a soft Dmaj9 swell.
   */
  sting(kind: Sting) {
    if (this.ctx.state !== 'running') return;
    this.playSting(kind, this.ctx.currentTime + 0.02);
  }

  /** The sting's notes, from time `t`. */
  private playSting(kind: Sting, t: number) {
    const { band, fxBus: b } = this;
    if (kind === 'open') {
      [62, 66, 69, 74].forEach((m, i) => band.pluck(hz(m), t + i * 0.1, 0.6 + i * 0.1, b));
      for (const m of [74, 78, 81]) band.bell(hz(m), t + 0.42, 0.45, b);
    } else {
      [69, 74, 78, 81].forEach((m, i) => band.pluck(hz(m), t + i * 0.11, 0.65 + i * 0.1, b));
      band.pad([62, 66, 69, 73, 76], t + 0.4, 1.3, b);
      band.bell(hz(86), t + 0.44, 0.55, b);
    }
  }

  /** How busy the music is, 0 (calm menu) to 1 (packed stall). Eases over a few bars. */
  setIntensity(v: number) {
    this.target = Math.max(0, Math.min(1, v));
  }

  /** Somebody by the fire plays along on a guitar, or stops. */
  strum(on: boolean) {
    this.band.strumming = on;
  }

  /** Play a place's tune, with no guitar yet. While another one plays, that one fades out and this one starts from the top. */
  play(place: PlaceId) {
    this.strum(false);
    if (place !== this.place) this.turnTo(place);
    if (this.playing) return;
    this.playing = true;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.rampMaster(this.gainFor(this.volume), 1.5);
    window.setInterval(() => this.schedule(), 30);
  }

  private turnTo(place: PlaceId) {
    const now = this.ctx.currentTime;
    const { dry, wet } = this.band.bus;
    for (const { gain } of [dry, wet]) gain.setTargetAtTime(0, now, 0.25);
    this.band.bus = this.lane();
    this.place = place;
    this.tune = TUNES[place]();
    this.step = this.bar = 0;
    this.nextTime = now + 0.7;
  }

  /** A tune's own way out, so it can fade while the next one comes in. */
  private lane(): Bus {
    const [dry, wet] = [this.ctx.createGain(), this.ctx.createGain()];
    dry.connect(this.limiter);
    wet.gain.value = 0.32;
    wet.connect(this.reverb);
    return { dry, wet };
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
    const { ctx, band, tune } = this;
    if (ctx.state !== 'running') {
      this.nextTime = ctx.currentTime + 0.1;
      return;
    }
    // After a stall (background tab), skip ahead instead of playing a burst of old notes.
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      if (this.step === 0) band.level += (this.target - band.level) * 0.5;
      tune.play(band, this.bar, this.step, this.nextTime);
      this.nextTime += (60 / tune.bpm / 4) * tune.swing[this.step % 2];
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar = (this.bar + 1) % tune.bars;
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
  const ctx = audioContext(scene);
  if (!ctx) return null;
  instance = new Music(ctx);
  instance.setVolume(settings().music);
  instance.setEffectsVolume(settings().sfx);
  onSettingsChange((s) => {
    instance?.setVolume(s.music);
    instance?.setEffectsVolume(s.sfx);
  });
  return instance;
}
