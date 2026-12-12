import Phaser from 'phaser';
import { DEPTH } from './theme';
import { visible } from './size';
import { onResize } from './screen';

/**
 * Event weather drawn over the 3D stall: rain streaks on a drizzly night and fireworks over the
 * shopfronts on New Year's Eve. Both are screen-space particles on Phaser's layer.
 */

/** Drizzle: rain streaks and a cooler tint. */
export function addRain(scene: Phaser.Scene) {
  const v = visible();
  scene.add
    .particles(0, v.top - 40, 'raindrop', {
      x: { min: v.left - 200, max: v.right },
      speedY: { min: 900, max: 1200 },
      speedX: { min: 140, max: 200 },
      rotate: -9,
      lifespan: 1300,
      alpha: { start: 0.55, end: 0.25 },
      scale: { min: 0.7, max: 1.2 },
      frequency: 14,
    })
    .setDepth(DEPTH.weather);
  const tint = scene.add.rectangle(0, 0, 1, 1, 0x5070b0, 0.08).setOrigin(0).setDepth(DEPTH.weather);
  const fill = () => {
    const e = visible();
    tint.setPosition(e.left, e.top).setSize(e.right - e.left, e.bottom - e.top);
  };
  fill();
  onResize(scene, fill, tint);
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
  }).setDepth(DEPTH.weather);
  const colors = [0xff7eb6, 0x7bdff2, 0xffd166, 0x9cff8a, 0xff8a5a];
  const fire = () => {
    const v = visible();
    const x = v.left + 120 + Math.random() * (v.right - v.left - 240);
    const y = v.top + 60 + Math.random() * 180;
    burst.setParticleTint(colors[Math.floor(Math.random() * colors.length)]);
    burst.explode(46, x, y);
    scene.time.delayedCall(2200 + Math.random() * 3200, fire);
  };
  scene.time.delayedCall(1200, fire);
}
