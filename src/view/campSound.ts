import Phaser from 'phaser';
import type { EventId } from '../sim/content';
import { gust } from '../view3d/env/forestDecor';
import { makeEffects, toBuffer } from './audio';
import { settings } from './settings';
import { CRACKLES, LOOPS, type Samples, chime, crackles } from './synth';

type LoopId = keyof typeof LOOPS;

/** How loud each thing is on a clear night, and where it's heard: -1 is the left of the screen, 1 the right. */
const MIX: Record<LoopId, { loud: number; pan: number }> = {
  flames: { loud: 0.11, pan: -0.15 },
  spring: { loud: 0.09, pan: -0.6 },
  wind: { loud: 0.055, pan: 0 },
  cricketNear: { loud: 0.035, pan: 0.7 },
  cricketFar: { loud: 0.022, pan: -0.75 },
  cricketLow: { loud: 0.02, pan: 0.3 },
};
const CRACKLE = { loud: 0.3, pan: -0.15 };
const CHIME = { loud: 0.1, pan: 0.55 };

/** What an evening changes: crickets sound far off through mist, and the cold keeps them quiet. */
const TONIGHT: Partial<Record<EventId, Partial<Record<LoopId, number>>>> = {
  mist: { cricketNear: 0.45, cricketFar: 0.3, cricketLow: 0.3, wind: 0.6 },
  coldSnap: { cricketNear: 0, cricketFar: 0, cricketLow: 0, wind: 1.9 },
  campfireNight: { flames: 1.4 },
};

/** Crackles a second from tall flames and from embers. */
const SPITS = { flames: 9, embers: 0.6 };

/** The tubes of the wind chimes, as how far each is from the D they're made as: A, D, F sharp, A, D, F sharp. */
const TUBES = [0.749, 1, 1.26, 1.498, 2, 2.52];

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** Every sound is worked out once, on the first night in the forest. */
const buffers = new Map<string, AudioBuffer>();

/**
 * What the camp sounds like all night: water, crickets, wind in the pines, and above all the fire.
 * You hear how much of it is left without looking, since it's as loud as its flames are tall, and
 * crackles less and less as they sink.
 */
export class CampSound {
  private readonly out: GainNode;
  private readonly loops = new Map<LoopId, GainNode>();
  private readonly sources: AudioBufferSourceNode[] = [];
  private readonly tonight: Partial<Record<LoopId, number>>;
  private heat = 0;
  /** Until the next crackle, and the next tube the wind knocks, counted in what the average wait is. */
  private nextSpit = 1;
  private nextTube = 1;

  constructor(
    scene: Phaser.Scene,
    private readonly ctx: AudioContext,
    event: EventId | undefined,
    /** Whether the wind chimes are up. */
    private readonly chimes: boolean,
  ) {
    this.tonight = (event && TONIGHT[event]) ?? {};
    makeEffects(scene, ctx);
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(ctx.destination);
    for (const id of Object.keys(LOOPS) as LoopId[]) {
      const source = ctx.createBufferSource();
      source.buffer = this.buffer(id, LOOPS[id]);
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(this.pan(MIX[id].pan));
      // Each from somewhere along the way, so no two nights start alike.
      source.start(0, Math.random() * source.buffer.duration);
      this.loops.set(id, gain);
      this.sources.push(source);
    }
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.fadeOut());
  }

  /**
   * Once a frame. `glow` is how bright the fire burns, from 0 to 1 and a little over as a log
   * lands, and `loud` how much of the whole camp to hear.
   */
  update(dt: number, glow: number, loud: number) {
    const { ctx, out } = this;
    // With the page in the background the context stands still, and whatever started now would all sound at once later.
    if (ctx.state !== 'running') return;
    const ease = 1 - Math.exp(-dt * 6);
    out.gain.value += (loud * settings().sfx - out.gain.value) * ease;
    this.heat += (glow - this.heat) * ease;

    const blow = gust(performance.now() / 1000);
    for (const [id, gain] of this.loops) {
      const swell = id === 'flames' ? this.heat ** 1.4 : id === 'wind' ? 0.25 + 1.5 * blow * blow : 1;
      gain.gain.value = MIX[id].loud * (this.tonight[id] ?? 1) * swell;
    }

    this.nextSpit -= dt * (SPITS.embers + (SPITS.flames - SPITS.embers) * this.heat);
    if (this.nextSpit <= 0) {
      this.nextSpit = wait();
      this.spit();
    }
    // Only a good gust gets the tubes to touch.
    if (this.chimes) this.nextTube -= dt * Math.max(0, blow - 0.6) * 6;
    if (this.nextTube <= 0) {
      this.nextTube = wait();
      this.play(this.buffer('chime', chime), { loud: CHIME.loud * (0.35 + 0.65 * Math.random()), rate: pick(TUBES), pan: CHIME.pan });
    }
  }

  /** One crackle. Most are small ones, and a knot goes off now and then while the fire is high. */
  private spit() {
    const { small, pops, each } = CRACKLES;
    const pop = Math.random() < 0.09 * this.heat;
    const i = pop ? small + Math.floor(Math.random() * pops) : Math.floor(Math.random() * small);
    this.play(this.buffer('crackles', crackles), {
      loud: CRACKLE.loud * (pop ? 0.55 : 0.15 + 0.85 * Math.random() ** 2),
      rate: 0.8 + Math.random() * 0.5,
      pan: CRACKLE.pan + (Math.random() - 0.5) * 0.3,
      part: [i * each, each],
    });
  }

  private play(buffer: AudioBuffer, { loud, rate, pan, part }: { loud: number; rate: number; pan: number; part?: [from: number, seconds: number] }) {
    const { ctx } = this;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = loud;
    source.connect(gain).connect(this.pan(pan));
    source.start(0, ...(part ?? []));
  }

  private pan(to: number): StereoPannerNode {
    const node = this.ctx.createStereoPanner();
    node.pan.value = to;
    node.connect(this.out);
    return node;
  }

  private buffer(id: string, make: () => Samples): AudioBuffer {
    const made = buffers.get(id) ?? toBuffer(this.ctx, make());
    buffers.set(id, made);
    return made;
  }

  private fadeOut() {
    const now = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(0, now, 0.15);
    for (const source of this.sources) source.stop(now + 1);
    this.sources[0].onended = () => this.out.disconnect();
  }
}

/** A wait that averages 1, the way things that happen at random are spaced. */
const wait = () => -Math.log(1 - Math.random());
