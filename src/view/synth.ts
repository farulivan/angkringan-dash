import { Rng } from '../sim/rng';

/**
 * The sounds the game makes itself: what a camp in the forest sounds like, worked out sample by
 * sample from a few ringing notes and some filtered noise, so there's nothing to download. Each
 * one draws from its own seed and comes out the same every time. Nothing in here touches the audio
 * API: `audio.ts` plays the effects, and `campSound.ts` what goes on all night.
 */

const TAU = Math.PI * 2;

/** Seconds anything takes to start, so it doesn't click. */
const ATTACK = 0.001;
/** How many samples go by between two looks at how loud a hiss is and at which pitch. */
const LOOK = 32;

/** A sound's samples, and how many of them make a second. */
export interface Samples {
  data: Float32Array;
  rate: number;
}

/** A sound as it's put together: a row of samples, and the parts that get added to it. */
class Take implements Samples {
  readonly data: Float32Array;
  readonly rand: () => number;

  constructor(readonly rate: number, readonly seconds: number, seed: number) {
    this.data = new Float32Array(Math.round(rate * seconds));
    const rng = new Rng(seed);
    this.rand = () => rng.next();
  }

  /** A struck thing ringing: a note that dies away in about `decay` seconds, gliding to `to` Hz on the way. It runs round the end of the take, so a loop has no seam. */
  ring(at: number, freq: number, decay: number, loud: number, to = freq) {
    const { data, rate } = this;
    const n = Math.min(data.length, Math.round(rate * decay * 7));
    const from = Math.round(at * rate);
    const fall = Math.exp(-1 / (decay * rate));
    let left = 1;
    let phase = 0;
    for (let i = 0; i < n; i++) {
      phase += (TAU * (to + (freq - to) * left)) / rate;
      data[(from + i) % data.length] += loud * Math.min(1, i / (ATTACK * rate)) * left * Math.sin(phase);
      left *= fall;
    }
  }

  /**
   * Noise let through around a pitch: a breath, a splash, a flame. `shape` gives how loud and
   * which pitch along the way, from 0 to 1, and `narrow` how close to that pitch it keeps.
   * A `deep` one keeps everything below the pitch as well, which is how something big sounds.
   */
  hiss(at: number, dur: number, narrow: number, shape: (k: number) => [loud: number, freq: number], deep = false) {
    const { data, rate, rand } = this;
    const n = Math.round(dur * rate);
    const from = Math.round(at * rate);
    let [low, band, loud, f] = [0, 0, 0, 0];
    for (let i = 0; i < n && from + i < data.length; i++) {
      if (i % LOOK === 0) {
        const [now, freq] = shape(i / n);
        loud = now * Math.min(1, i / (ATTACK * rate));
        f = 2 * Math.sin((Math.PI * Math.min(freq, rate / 7)) / rate);
      }
      low += f * band;
      band += f * (rand() * 2 - 1 - low - band / narrow);
      data[from + i] += loud * (deep ? low : band);
    }
  }

  /** Dry wood spitting: a few milliseconds of something between a click and a knock. */
  crack(at: number, freq: number, loud: number) {
    this.ring(at, freq, 0.9 / freq + 0.0015, loud, freq * 0.7);
    this.ring(at, freq * 2.3, 0.0016, loud * 0.7);
  }

  /** As loud as `peak` at its loudest. */
  level(peak: number): this {
    const top = this.data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    for (let i = 0; i < this.data.length; i++) this.data[i] *= peak / top;
    return this;
  }

  /** The end faded into the start over `lap` seconds, for noise that has to go round and round. */
  looped(lap: number): Take {
    const out = new Take(this.rate, this.seconds - lap, 1);
    const n = Math.round(lap * this.rate);
    out.data.set(this.data.subarray(0, out.data.length));
    for (let i = 0; i < n; i++) {
      const k = (i / n) * (TAU / 4);
      out.data[i] = out.data[i] * Math.sin(k) + this.data[out.data.length + i] * Math.cos(k);
    }
    return out;
  }
}

/** Up fast and down slowly, with the top at `peak` of the way. */
const swell = (k: number, peak: number) => (k < peak ? Math.sin(((k / peak) * TAU) / 4) : Math.cos((((k - peak) / (1 - peak)) * TAU) / 4)) ** 2;

/** A slit in a bamboo tube, struck with a stick: hollow, woody and short. */
function drum(): Take {
  const t = new Take(44100, 0.34, 3);
  t.ring(0, 176, 0.05, 0.35);
  for (const [times, decay, loud] of [[1, 0.055, 1], [2.42, 0.026, 0.5], [4.1, 0.011, 0.3]]) t.ring(0, 440 * times, decay, loud);
  t.hiss(0, 0.012, 1.6, (k) => [1 - k, 2400]);
  return t.level(0.92);
}

/** A phone's camera: the shutter opens, and closes again. */
function shutter(): Take {
  const t = new Take(44100, 0.2, 5);
  for (const [at, loud] of [[0, 1], [0.075, 0.75]]) {
    t.hiss(at, 0.016, 1.2, (k) => [loud * (1 - k) ** 2, 4200]);
    t.hiss(at + 0.004, 0.03, 2, (k) => [loud * 0.5 * (1 - k) ** 2, 1700]);
    t.ring(at, 300, 0.008, loud * 0.4, 180);
  }
  t.hiss(0.02, 0.055, 2.5, (k) => [0.12 * swell(k, 0.5), 2900]);
  return t.level(0.85);
}

/** A log lands on the coals: a knock, a breath of flame and a handful of sparks. */
function log(): Take {
  const t = new Take(44100, 1, 11);
  for (const [freq, decay, loud] of [[165, 0.045, 1], [390, 0.028, 0.7], [930, 0.011, 0.45]]) t.ring(0, freq, decay, loud, freq * 0.85);
  t.ring(0.085, 240, 0.03, 0.4, 200);
  t.hiss(0.03, 0.85, 0.8, (k) => [0.55 * swell(k, 0.22), 260 + 620 * swell(k, 0.3)]);
  for (let i = 0; i < 16; i++) t.crack(0.05 + 0.75 * t.rand() ** 1.6, 1500 * 2 ** (t.rand() * 1.7), 0.18 + 0.4 * t.rand() ** 2);
  return t.level(0.9);
}

/** The embers catch again, all at once. */
function relight(): Take {
  const t = new Take(44100, 1.3, 13);
  t.ring(0.05, 74, 0.2, 0.28, 112);
  t.hiss(0, 1.25, 0.7, (k) => [swell(k, 0.18), 180 + 950 * swell(k, 0.26)]);
  for (let i = 0; i < 20; i++) t.crack(0.1 + 0.95 * t.rand() ** 1.4, 1400 * 2 ** (t.rand() * 1.8), 0.12 + 0.3 * t.rand() ** 2);
  return t.level(0.85);
}

/** The last flame goes: one breath out, falling, and a few ticks from the coals. */
function snuff(): Take {
  const t = new Take(44100, 1, 17);
  t.ring(0, 262, 0.17, 0.6, 165);
  t.ring(0, 524, 0.08, 0.12, 330);
  t.hiss(0, 0.6, 0.8, (k) => [0.8 * swell(k, 0.08), 950 * (1 - k) ** 1.5 + 140]);
  for (let i = 0; i < 4; i++) t.crack(0.4 + 0.5 * t.rand(), 1800 * 2 ** t.rand(), 0.07);
  return t.level(0.85);
}

/** The fire wants a log: two plucked notes going down, in the music's key. */
function firelow(): Take {
  const t = new Take(44100, 1.1, 19);
  for (const [at, freq] of [[0, 440], [0.17, 369.99]]) {
    t.ring(at, freq, 0.22, 0.8);
    t.ring(at, freq * 4.07, 0.045, 0.22);
    t.ring(at, freq * 2, 0.11, 0.12);
  }
  return t.level(0.8);
}

/** A mug filling up: the note of the air left in it climbs. */
function pour(): Take {
  const t = new Take(44100, 0.42, 23);
  t.hiss(0, 0.4, 5, (k) => [0.5 * swell(k, 0.25), 480 + 900 * k * k]);
  t.hiss(0, 0.4, 1, (k) => [0.1 * swell(k, 0.25), 3400]);
  for (let i = 0; i < 18; i++) {
    const k = t.rand();
    const freq = (560 + 900 * k * k) * (0.85 + t.rand() * 0.5);
    t.ring(0.02 + 0.33 * k, freq, 0.009 + 0.008 * t.rand(), 0.12 + 0.3 * t.rand() ** 2, freq * 1.25);
  }
  return t.level(0.7);
}

/** A length of cloth thrown round somebody. */
function cloth(): Take {
  const t = new Take(44100, 0.34, 29);
  t.hiss(0, 0.2, 1.3, (k) => [0.7 * swell(k, 0.35), 520 + 800 * swell(k, 0.4)]);
  t.hiss(0.12, 0.2, 1.1, (k) => [swell(k, 0.18), 900 - 450 * k]);
  return t.level(0.6);
}

/** Effects that are made here, next to the recorded ones in `public/assets/sfx`. */
export const EFFECTS = { drum, shutter, log, relight, snuff, firelow, pour, cloth } satisfies Record<string, () => Samples>;

// ---------------------------------------------------------------------------
// What goes on all night, in loops
// ---------------------------------------------------------------------------

/** Water running off a bamboo spout into a basin: hundreds of small bubbles, and a little spray. */
function spring(): Take {
  const t = new Take(22050, 6, 31);
  for (let i = 0; i < 520; i++) {
    const freq = 430 * 2 ** (t.rand() * 2.5);
    t.ring(t.rand() * t.seconds, freq, 0.003 + (6 * t.rand()) / freq, 0.05 + 0.6 * t.rand() ** 4, freq * (1.05 + 0.2 * t.rand()));
  }
  const spray = new Take(22050, 6.5, 37);
  spray.hiss(0, 6.5, 0.8, () => [0.05, 2700]);
  spray.looped(0.5).data.forEach((v, i) => (t.data[i] += v));
  return t.level(0.6);
}

/** The flames' own voice, under the crackling: low noise that leans in and out. */
function flames(): Take {
  const t = new Take(22050, 5.5, 41);
  const gusts = Array.from({ length: 48 }, () => 0.35 + 0.65 * t.rand());
  t.hiss(0, 5.5, 0.7, (k) => {
    const at = k * (gusts.length - 1);
    const i = Math.min(gusts.length - 2, Math.floor(at));
    const lean = gusts[i] + (gusts[i + 1] - gusts[i]) * (0.5 - 0.5 * Math.cos((at - i) * Math.PI));
    return [lean, 170 + 380 * lean];
  }, true);
  return t.looped(0.5).level(0.7);
}

/** Wind in the pine needles. How hard it blows is up to whoever plays it. */
function wind(): Take {
  const t = new Take(22050, 7, 43);
  t.hiss(0, 7, 0.8, () => [1, 520], true);
  t.hiss(0, 7, 1, () => [0.16, 1500]);
  return t.looped(1).level(0.6);
}

/** One cricket's night: `chirps` in `seconds`, each of a few pulses, now and then leaving one out. */
function cricket(seed: number, seconds: number, chirps: number, freq: number, pulses: number, gap: number): Take {
  const t = new Take(22050, seconds, seed);
  const LONG = 0.015;
  for (let c = 0; c < chirps; c++) {
    if (t.rand() < 0.16) continue;
    const start = ((c + 0.1 + 0.08 * t.rand()) / chirps) * seconds;
    for (let p = 0; p < pulses; p++) {
      const from = Math.round((start + p * gap) * t.rate);
      for (let i = 0; i < LONG * t.rate; i++) {
        const k = i / (LONG * t.rate);
        t.data[from + i] += Math.sin(k * Math.PI) ** 2 * (0.7 + 0.3 * (p / pulses)) * Math.sin((TAU * freq * (1 - 0.02 * k) * i) / t.rate);
      }
    }
  }
  return t.level(0.5);
}

/** What goes on all night. The end of each runs on into its start. */
export const LOOPS = {
  spring,
  flames,
  wind,
  // Three crickets at paces that never fall in step for long.
  cricketNear: () => cricket(47, 7.4, 11, 4650, 3, 0.034),
  cricketFar: () => cricket(53, 9.1, 10, 4120, 4, 0.031),
  cricketLow: () => cricket(59, 11.3, 9, 3480, 7, 0.027),
} satisfies Record<string, () => Samples>;

/** How many crackles are in a row of them, the little ones first and then the knots that go off with a pop, and how many seconds each has. */
export const CRACKLES = { small: 10, pops: 4, each: 0.09 };

/** A row of crackles, to play one at a time in any order. */
export function crackles(): Samples {
  const { small, pops, each } = CRACKLES;
  const t = new Take(44100, each * (small + pops), 61);
  for (let i = 0; i < small + pops; i++) {
    const at = (i + 0.02) * each;
    if (i < small) {
      t.crack(at, 1500 * 2 ** (t.rand() * 1.9), 0.35 + 0.3 * t.rand());
      // Some spit twice.
      if (t.rand() < 0.5) t.crack(at + 0.012 + 0.03 * t.rand(), 2200 * 2 ** (t.rand() * 1.3), 0.2);
    } else {
      t.ring(at, 420 * 2 ** (t.rand() * 0.9), 0.014, 0.8, 300);
      t.crack(at, 1900 * 2 ** t.rand(), 0.7);
    }
  }
  return t.level(0.9);
}

/** How a string is plucked: `bright` is how much edge it has, `at` how far along it the finger is, and `hold` how many seconds it rings. */
export interface Pluck {
  bright: number;
  at: number;
  hold: number;
}

/**
 * A plucked string, by Karplus and Strong's method: the shape the finger pulls it into goes round
 * a loop one swing of the string long, and loses a little off its top every time round.
 */
export function string(freq: number, { bright, at, hold }: Pluck): Samples {
  const rate = 44100;
  const soft = 0.5 - 0.35 * bright;
  const loop = Math.round(rate / freq - soft);
  const t = new Take(rate, hold, 71);
  const { data, rand } = t;
  for (let n = 1; n < Math.min(40, loop / 4); n++) {
    const loud = Math.sin(n * Math.PI * at) / n ** (2.1 - bright);
    for (let i = 0; i < loop; i++) data[i] += loud * Math.sin((TAU * n * i) / loop);
  }
  for (let i = 0; i < loop; i++) data[i] += 0.1 * bright * (rand() * 2 - 1);
  const keep = 10 ** ((-3 * loop) / (rate * hold));
  for (let i = loop; i < data.length; i++) data[i] = keep * ((1 - soft) * data[i - loop] + soft * (data[i - loop - 1] ?? 0));
  // The loop is a whole number of samples, so the rate they're played at puts the string in tune.
  return { data: t.level(0.8).data, rate: freq * (loop + soft) };
}

/** One tube of a bamboo wind chime, knocked: a D, with a wooden bar's overtones. */
export function chime(): Samples {
  const t = new Take(44100, 0.7, 7);
  for (const [times, decay, loud] of [[1, 0.13, 1], [2.76, 0.045, 0.32], [5.4, 0.014, 0.18]]) t.ring(0, 587.33 * times, decay, loud);
  t.hiss(0, 0.008, 1.5, (k) => [0.5 * (1 - k), 2600]);
  return t.level(0.8);
}
