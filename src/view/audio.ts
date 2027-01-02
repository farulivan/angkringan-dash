import Phaser from 'phaser';
import { settings } from './settings';
import { EFFECTS, type Samples } from './synth';

export const SFX_KEYS = [
  'click', 'hover', 'seat', 'error', 'cheer', 'pop', 'coins', 'order', 'pickup',
  'ding', 'serve', 'clear', 'wash', 'storm', 'jingle_lose',
] as const;

/** A recording, loaded with the game, or an effect the game makes itself. */
export type SfxKey = (typeof SFX_KEYS)[number] | keyof typeof EFFECTS;

const VOLUME: Partial<Record<SfxKey, number>> = {
  hover: 0.22,
  click: 0.5,
  coins: 0.6,
  ding: 0.45,
  storm: 0.5,
  wash: 0.4,
  jingle_lose: 0.55,
  drum: 0.38,
  shutter: 0.7,
  relight: 0.5,
  snuff: 0.42,
  firelow: 0.45,
  pour: 0.22,
  cloth: 0.45,
};

/** Small random pitch drift so repeated sounds don't feel robotic. */
const VARY: Partial<Record<SfxKey, number>> = { pop: 0.06, click: 0.04, coins: 0.05, seat: 0.05, serve: 0.04, order: 0.04, clear: 0.05, log: 0.05, pour: 0.08, cloth: 0.08 };

export function sfx(scene: Phaser.Scene, key: SfxKey, opts: { rate?: number; volume?: number } = {}) {
  const master = settings().sfx;
  if (master <= 0 || !scene.cache.audio.exists(key)) return;
  const vary = VARY[key] ?? 0;
  scene.sound.play(key, {
    volume: (opts.volume ?? 1) * (VOLUME[key] ?? 0.55) * master,
    rate: (opts.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary),
  });
}

/** Phaser's own AudioContext, which the first click anywhere unlocks. Null where there's no WebAudio. */
export function audioContext(scene: Phaser.Scene): AudioContext | null {
  const ctx = (scene.sound as Phaser.Sound.WebAudioSoundManager).context as AudioContext | undefined;
  return ctx && typeof ctx.createOscillator === 'function' ? ctx : null;
}

export function toBuffer(ctx: BaseAudioContext, { data, rate }: Samples): AudioBuffer {
  const buffer = ctx.createBuffer(1, data.length, rate);
  buffer.getChannelData(0).set(data);
  return buffer;
}

/** Work out the effects that aren't recordings, so `sfx` has them from here on. Once does for the whole game. */
export function makeEffects(scene: Phaser.Scene, ctx: AudioContext) {
  const ready = scene.cache.audio;
  for (const [key, make] of Object.entries(EFFECTS)) if (!ready.exists(key)) ready.add(key, toBuffer(ctx, make()));
}
