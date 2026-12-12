import Phaser from 'phaser';
import { DEPTH, H, W } from './theme';

/**
 * Event weather drawn over the 3D stall: rain streaks on a drizzly night and fireworks over the
 * shopfronts on New Year's Eve. Both are screen-space particles on Phaser's layer.
 */

/** Drizzle: rain streaks and a cooler tint. */
export function addRain(scene: Phaser.Scene) {
  scene.add
    .particles(0, -40, 'raindrop', {
      x: { min: -200, max: W },
      speedY: { min: 900, max: 1200 },
      speedX: { min: 140, max: 200 },
      rotate: -9,
      lifespan: 1300,
      alpha: { start: 0.55, end: 0.25 },
      scale: { min: 0.7, max: 1.2 },
      frequency: 14,
    })
    .setDepth(DEPTH.weather);
  scene.add.rectangle(W / 2, H / 2, W, H, 0x5070b0, 0.08).setDepth(DEPTH.weather);
}

/** New Year's Eve: fireworks bursting over the skyline now and then. */
export function addFireworks(scene: Phaser.Scene) {
  const burst = scene.add.particles(0, 0, 'spark', {
    speed: { min: 90, max: 260 },
    lifespan: { min: 900, max: 1500 },
    gravityY: 70,
    scale: { start: 0.9, end: 0 },
    alpha: { start: 1, end: 0 },
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
  }).setDepth(DEPTH.lights - 1);
  const colors = [0xff7eb6, 0x7bdff2, 0xffd166, 0x9cff8a, 0xff8a5a];
  const fire = () => {
    const x = 120 + Math.random() * (W - 240);
    const y = 60 + Math.random() * 180;
    burst.setParticleTint(colors[Math.floor(Math.random() * colors.length)]);
    burst.explode(46, x, y);
    scene.time.delayedCall(2200 + Math.random() * 3200, fire);
  };
  scene.time.delayedCall(1200, fire);
}
