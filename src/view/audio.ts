import Phaser from 'phaser';
import { settings } from './settings';

export const SFX_KEYS = [
  'click', 'hover', 'seat', 'error', 'cheer', 'pop', 'coins', 'order', 'pickup',
  'ding', 'serve', 'clear', 'wash', 'storm', 'gong',
  'jingle_start', 'jingle_win', 'jingle_lose',
] as const;

export type SfxKey = (typeof SFX_KEYS)[number];

const VOLUME: Partial<Record<SfxKey, number>> = {
  hover: 0.22,
  click: 0.5,
  coins: 0.6,
  ding: 0.45,
  gong: 0.45,
  storm: 0.5,
  wash: 0.4,
  jingle_start: 0.5,
  jingle_win: 0.55,
  jingle_lose: 0.55,
};

/** Small random pitch drift so repeated sounds don't feel robotic. */
const VARY: Partial<Record<SfxKey, number>> = { pop: 0.06, click: 0.04, coins: 0.05, seat: 0.05, serve: 0.04, order: 0.04, clear: 0.05 };

export function sfx(scene: Phaser.Scene, key: SfxKey, opts: { rate?: number; volume?: number } = {}) {
  const master = settings().sfx;
  if (master <= 0 || !scene.cache.audio.exists(key)) return;
  const vary = VARY[key] ?? 0;
  scene.sound.play(key, {
    volume: (opts.volume ?? 1) * (VOLUME[key] ?? 0.55) * master,
    rate: (opts.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary),
  });
}
