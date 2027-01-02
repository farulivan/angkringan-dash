import { type Band, type Note, hz } from './band';
import type { Tune } from '.';

const BPM = 70;
const STEP = 60 / BPM / 4;

/** `strings` is what the zither picks from, low to high, and `guitar` the chord as it's strummed. */
type Chord = { pad: number[]; bass: number; strings: number[]; guitar: number[] };

const CHORDS = {
  D: { pad: [50, 57, 61, 66], bass: 38, strings: [50, 57, 62, 66, 69, 73], guitar: [50, 57, 62, 66] },
  G: { pad: [55, 59, 62, 66], bass: 43, strings: [55, 62, 66, 67, 69, 74], guitar: [43, 50, 55, 59, 62, 67] },
  Fsm: { pad: [54, 57, 61, 64], bass: 42, strings: [54, 61, 64, 66, 69, 73], guitar: [42, 49, 54, 57, 61, 66] },
  A: { pad: [57, 61, 64, 67], bass: 45, strings: [57, 61, 64, 67, 69, 73], guitar: [45, 52, 57, 61, 64] },
  Bm: { pad: [59, 62, 66, 69], bass: 47, strings: [59, 62, 66, 69, 71, 74], guitar: [47, 54, 59, 62, 66] },
  Em: { pad: [55, 59, 62, 64], bass: 40, strings: [52, 59, 62, 64, 67, 74], guitar: [40, 47, 52, 55, 59, 64] },
} satisfies Record<string, Chord>;

const FORM = (['D', 'G', 'Fsm', 'A', 'D', 'G', 'Bm', 'A', 'G', 'Fsm', 'Em', 'A', 'D', 'G', 'A', 'D'] as const).map((name) => CHORDS[name]);

/** The flute's scale: D, F sharp, G, A and C sharp, as near as a piano's notes come to a gamelan's pelog. */
const SCALE = [69, 73, 74, 78, 79, 81, 85, 86, 90];

/** A flute phrase over two bars, as notes: the 16th it starts on, its pitch, and how many 16ths it lasts. */
type Phrase = [step: number, midi: number, steps: number][];

/** What the flute can play over each pair of bars. They're written to follow one another in any combination. */
const CALL: Phrase[] = [
  [[0, 81, 6], [6, 79, 2], [8, 78, 7], [16, 79, 3], [19, 78, 1], [20, 74, 9]],
  [[0, 74, 4], [4, 78, 4], [8, 81, 7], [16, 86, 3], [19, 85, 1], [20, 81, 3], [23, 79, 1], [24, 78, 6]],
  [[2, 78, 2], [4, 79, 2], [6, 81, 9], [16, 79, 2], [18, 81, 2], [20, 79, 2], [22, 78, 2], [24, 74, 6]],
  [[4, 81, 2], [6, 85, 2], [8, 86, 7], [16, 86, 2], [18, 81, 2], [20, 79, 10]],
];
const TURN: Phrase[] = [
  [[0, 78, 6], [6, 79, 2], [8, 81, 6], [16, 79, 2], [18, 78, 2], [20, 73, 10]],
  [[0, 81, 3], [3, 79, 1], [4, 78, 4], [8, 73, 7], [18, 78, 2], [20, 79, 2], [22, 81, 8]],
  [[4, 85, 4], [8, 81, 2], [10, 78, 5], [16, 79, 4], [20, 78, 2], [22, 79, 2], [24, 81, 6]],
];
const RISE: Phrase[] = [
  [[0, 78, 4], [4, 81, 4], [8, 86, 7], [16, 85, 3], [19, 86, 1], [20, 81, 10]],
  [[0, 86, 6], [6, 85, 2], [8, 81, 4], [12, 78, 3], [16, 79, 4], [20, 78, 2], [22, 74, 2], [24, 73, 6]],
  [[2, 74, 2], [4, 78, 2], [6, 81, 2], [8, 86, 7], [16, 85, 2], [18, 86, 2], [20, 85, 2], [22, 81, 9]],
];
const HIGH: Phrase[] = [
  [[0, 86, 4], [4, 85, 2], [6, 86, 2], [8, 81, 7], [16, 78, 5], [21, 79, 1], [22, 81, 8]],
  [[0, 79, 2], [2, 81, 2], [4, 86, 11], [16, 85, 4], [20, 81, 2], [22, 79, 2], [24, 78, 6]],
  [[4, 81, 2], [6, 85, 2], [8, 86, 7], [16, 85, 3], [19, 81, 1], [20, 78, 10]],
];
const BACK: Phrase[] = [
  [[0, 79, 4], [4, 78, 2], [6, 79, 2], [8, 74, 7], [16, 73, 2], [18, 74, 2], [20, 78, 2], [22, 79, 2], [24, 81, 7]],
  [[0, 74, 6], [6, 78, 2], [8, 79, 7], [18, 78, 2], [20, 74, 2], [22, 73, 9]],
  [[2, 79, 2], [4, 81, 2], [6, 79, 2], [8, 78, 2], [10, 74, 5], [16, 73, 4], [20, 69, 11]],
];
const HOME: Phrase[] = [
  [[0, 79, 4], [4, 78, 2], [6, 74, 2], [8, 73, 7], [16, 74, 14]],
  [[0, 81, 4], [4, 79, 2], [6, 78, 2], [8, 73, 4], [12, 79, 3], [16, 78, 3], [19, 79, 1], [20, 74, 10]],
  [[0, 81, 3], [3, 85, 1], [4, 86, 3], [7, 85, 1], [8, 81, 7], [16, 79, 2], [18, 78, 2], [20, 74, 10]],
];
const SONG = [CALL, TURN, CALL, RISE, HIGH, BACK, CALL, HOME];

/** The orders the zither runs over a chord's strings in, an 8th each. */
const PICKING = [
  [0, 2, 3, 4, 5, 4, 3, 2],
  [0, 3, 2, 4, 3, 5, 4, 3],
  [0, 2, 4, 3, 5, 3, 4, 2],
];
/** A campfire strum, in 16ths: down, down, up, up, down, up. */
const STRUM: Record<number, [vel: number, up?: boolean]> = { 0: [0.45], 4: [0.3], 6: [0.24, true], 10: [0.26, true], 12: [0.34], 14: [0.24, true] };

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/**
 * The Pine Forest: slower than the town, with a bamboo flute over a zither. The flute has a few
 * ways to play each part of its song and picks one every time round, and a kalimba answers where
 * it rests. A gong marks every fourth bar. Bass, shaker and a hand drum join as the stall gets
 * busier, and a guitar while somebody sings by the fire.
 */
export class ForestTune implements Tune {
  readonly bpm = BPM;
  readonly swing: Tune['swing'] = [1.04, 0.96];
  readonly bars = FORM.length;
  private picking = PICKING[0];
  /** Whether the flute has these two bars, and what it played in them last time round. */
  private fluting = false;
  private readonly played: (Phrase | undefined)[] = [];
  private answer: number[] = [];
  private lastNote = 81;

  play(band: Band, bar: number, step: number, t: number) {
    const chord = FORM[bar];
    const L = band.level;
    if (step === 0) {
      band.pad(chord.pad, t, STEP * 16);
      this.picking = pick(PICKING);
      if (bar % 4 === 0) band.gong(t, 0.5);
      if (bar % 2 === 0) this.lead(band, bar / 2, t);
      // The kalimba fills in where the flute rests, or after its phrase has come to an end.
      this.answer = this.fluting ? (bar % 2 && Math.random() < 0.45 ? [10, 12, 14] : []) : pick([[0, 6, 8], [4, 6, 8, 14], [0, 3, 6, 12], [2, 8]]);
    }

    if (step % 2 === 0) this.pickString(band, chord, t, step);
    if (this.answer.includes(step)) this.reply(band, chord, t, step);

    if (L > 0.22 && (step === 0 || step === 10)) band.bass(hz(chord.bass), t, step === 0 ? 0.8 : 0.45, STEP * (step === 0 ? 6 : 3));
    if (L > 0.3 && step % 2 === 0) band.shaker(t, (step % 4 === 2 ? 0.75 : 0.35) * Math.min(1, (L - 0.3) * 2.5));
    if (L > 0.55) {
      const k = Math.min(1, (L - 0.55) * 3);
      if (step === 0 || step === 7 || step === 10) band.hand(t, (step === 0 ? 0.85 : 0.55) * k);
      if (step === 4 || step === 12 || (step === 14 && bar % 2 === 1)) band.hand(t, (step === 14 ? 0.5 : 0.8) * k, true);
    }
    const strum = band.strumming && STRUM[step];
    if (strum) band.strum(chord.guitar, t, ...strum);
  }

  /** Every two bars: one of the phrases that go there, other than last time's. In a quiet stall the flute often sits them out. */
  private lead(band: Band, part: number, t: number) {
    this.fluting = Math.random() < (band.level < 0.25 ? 0.5 : 0.8);
    if (!this.fluting) return;
    const phrase = pick(SONG[part].filter((p) => p !== this.played[part]));
    this.played[part] = phrase;
    const notes = phrase.map(([step, midi, steps]): Note => {
      const above = SCALE[SCALE.indexOf(midi) + 1];
      return { midi, at: step * STEP, long: steps * STEP, from: steps >= 4 && above && Math.random() < 0.35 ? above : undefined };
    });
    band.flute(notes, t, 1);
  }

  private pickString(band: Band, { strings }: Chord, t: number, step: number) {
    const i = step / 2;
    // Quiet nights leave out some of the notes between the beats.
    if (i % 2 === 1 && Math.random() > 0.35 + band.level * 1.6) return;
    band.string('zither', strings[this.picking[i]], t, (i === 0 ? 0.9 : i % 2 ? 0.5 : 0.65) * (0.9 + Math.random() * 0.2));
  }

  /** A note of the kalimba's: near its last one, and out of the chord on a beat. */
  private reply(band: Band, { strings }: Chord, t: number, step: number) {
    const fits = (m: number) => step % 4 !== 0 || strings.some((s) => (m - s) % 12 === 0);
    const near = SCALE.filter((m) => m !== this.lastNote && Math.abs(m - this.lastNote) <= 7 && fits(m));
    this.lastNote = near.length ? pick(near) : 81;
    band.pluck(hz(this.lastNote), t, this.fluting ? 0.3 : 0.45);
  }
}
