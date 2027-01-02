import * as THREE from 'three';
import { seeded } from '../../view/art';
import { G, Kit, paintGradient, xform } from '../geom';
import { PAL } from '../materials';
import { IJUK, bamboo } from './camp';
import { buildFlames } from './flames';
import { stone } from './forest';
import { lightPool } from './ground';
import { buildMotes } from './motes';

/** One torch: where it stands, in metres, and whether it's tied to a post there instead of wedged in with stones. */
export interface TorchSpot {
  x: number;
  z: number;
  tied?: boolean;
}

export interface Torches {
  /** The poles, which never move. */
  poles: THREE.Group;
  /** The flames and their light. */
  fire: THREE.Group;
  /** `now` in seconds. */
  update(now: number): void;
}

/** A culm over head height, its top joint cut open to hold the oil and the wick. */
const POLE = { h: 1.46, r: 0.027, cup: 0.2 };
/** The flame, next to a campfire's. */
const FLAME = { size: 0.46, tall: 0.86, wide: 0.19 };
const GLOW = { color: '#ffb877', r: 1.6, strength: 0.5 };

/** Bamboo torches (obor), lit for a festive night. */
export function buildTorches(spots: readonly TorchSpot[]): Torches {
  const k = new Kit();
  const rand = seeded(37);
  const wicks = spots.map(({ x, z, tied }) => {
    // Pushed into the ground by hand, so they don't stand quite straight.
    const [lx, lz] = tied ? [0, 0] : [(rand() - 0.5) * 0.1, (rand() - 0.5) * 0.1];
    const up = (h: number) => new THREE.Vector3(x + lx * (h / POLE.h), h, z + lz * (h / POLE.h));
    const neck = up(POLE.h - POLE.cup);
    bamboo(k, up(-0.05), neck, POLE.r);
    const r = POLE.r;
    const cup = G.lathe([[r * 1.04, 0], [r * 1.32, 0.02], [r * 1.3, POLE.cup * 0.6], [r * 1.42, POLE.cup], [r * 1.1, POLE.cup], [r * 1.0, POLE.cup - 0.03]], 16);
    // Scorched round the mouth.
    k.addPainted('toy', paintGradient(cup, PAL.bamboo, PAL.woodDeep, POLE.cup * 0.45, POLE.cup * 0.92), { x: neck.x, y: neck.y, z: neck.z });
    k.add('toy', G.cyl(r * 1.4, r * 1.4, 0.02, 14), PAL.bambooDark, { x: neck.x, y: neck.y + 0.02, z: neck.z });
    const top = up(POLE.h);
    k.add('matte', G.ball(r * 1.2, 12, 8), PAL.soot, { x: top.x, y: top.y, z: top.z, sy: 0.7 });
    k.add('glow', G.ball(r * 0.9, 10, 7), PAL.ember, { x: top.x, y: top.y + 0.012, z: top.z, sy: 0.7 }, 1.3);
    if (tied) {
      for (const h of [0.55, 0.94]) k.add('cloth', xform(G.torus(0.06, 0.012, Math.PI * 2, 6, 16), { rx: Math.PI / 2, sx: 1.5 }), IJUK, { x: x + 0.05, y: h, z });
    } else {
      for (let i = 0; i < 3; i++) {
        const a = rand() + (i / 3) * Math.PI * 2;
        stone(k, rand, x + Math.sin(a) * 0.085, z + Math.cos(a) * 0.085, 0.13 + rand() * 0.05, 0.08 + rand() * 0.03, 0.4);
      }
    }
    return top;
  });
  const { mesh, uniforms } = buildFlames(wicks.map((at) => ({ at: at.clone().setY(at.y - 0.012), size: FLAME.size, ahead: rand() * 50 })));
  uniforms.tall.value = FLAME.tall;
  uniforms.wide.value = FLAME.wide;
  const halos = buildMotes(wicks.map((at) => ({ at: at.clone().setY(at.y + 0.14), size: 1.9, color: '#ff9d58', bright: 0.42, phase: rand() * 6, pace: 7 })));
  const fire = new THREE.Group();
  fire.add(mesh, halos.object);
  const color = new THREE.Color(GLOW.color);
  const pools = wicks.map(({ x, z }, i) => {
    const pool = lightPool(GLOW.color, GLOW.r, GLOW.strength);
    pool.position.set(x, pool.position.y, z);
    fire.add(pool);
    return { light: (pool.material as THREE.MeshBasicMaterial).color, own: i * 2.4 };
  });
  return {
    poles: k.build(),
    fire,
    update(now) {
      uniforms.time.value = now % 1000;
      halos.update(now);
      for (const { light, own } of pools) light.copy(color).multiplyScalar(GLOW.strength * (1 + 0.07 * Math.sin(now * 7.1 + own) + 0.05 * Math.sin(now * 12.3 + own * 2)));
    },
  };
}
