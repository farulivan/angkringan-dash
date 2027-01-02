import { type Band, hz } from './band';
import type { Tune } from '.';

const BPM = 84;
const STEP = 60 / BPM / 4;

type Chord = { pad: number[]; bass: number; tones: number[] };

// Voicings around the middle of the keyboard so the pad stays soft on laptop speakers.
const CHORDS: Record<string, Chord> = {
  Dmaj9: { pad: [54, 57, 61, 64], bass: 38, tones: [62, 66, 69, 74, 76] },
  Bm7: { pad: [57, 59, 62, 66], bass: 47, tones: [59, 62, 66, 71, 74] },
  Gmaj7: { pad: [55, 59, 62, 66], bass: 43, tones: [59, 62, 66, 67, 71] },
  A7sus: { pad: [57, 62, 64, 67], bass: 45, tones: [57, 62, 64, 69, 76] },
  Em7: { pad: [55, 59, 62, 64], bass: 40, tones: [59, 62, 64, 67, 71] },
  Fsm7: { pad: [57, 61, 64, 66], bass: 42, tones: [61, 64, 66, 69, 73] },
  A6: { pad: [57, 61, 64, 66], bass: 45, tones: [61, 64, 66, 69, 73] },
};

const SECTION_A = ['Dmaj9', 'Bm7', 'Gmaj7', 'A6', 'Dmaj9', 'Bm7', 'Em7', 'A7sus'];
const SECTION_B = ['Gmaj7', 'Fsm7', 'Em7', 'Dmaj9', 'Gmaj7', 'Fsm7', 'Em7', 'A7sus'];
const FORM = [...SECTION_A, ...SECTION_A, ...SECTION_B, ...SECTION_A];

/** D major pentatonic across the melody range. */
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83];

/** Melody rhythms, in 16th steps within a bar. Sparse ones first. */
const RHYTHMS = [
  [0, 8],
  [0, 6, 12],
  [2, 8, 12],
  [0, 4, 8, 14],
  [0, 3, 6, 10, 12],
  [0, 2, 6, 8, 12, 14],
  [4, 6, 8, 11, 14],
];

/**
 * Town Park: a gentle lo-fi night loop in D major pentatonic. A pad and a kalimba melody always
 * play, and no two rounds of the melody are the same. Bass, shaker and drums join as the stall
 * gets busier.
 */
export class TownTune implements Tune {
  readonly bpm = BPM;
  readonly swing: Tune['swing'] = [1.08, 0.92];
  readonly bars = FORM.length;
  private lastNote = 66;
  private barRhythm: number[] = [];

  play(band: Band, bar: number, step: number, t: number) {
    const chord = CHORDS[FORM[bar]];
    const L = band.level;
    if (step === 0) {
      band.pad(chord.pad, t, STEP * 16);
      this.barRhythm = pickRhythm(L, bar);
    }

    // Melody.
    if (this.barRhythm.includes(step)) this.melodyNote(band, chord, t, step);

    // Bass from low-mid intensity.
    if (L > 0.22 && (step === 0 || step === 10 || (L > 0.6 && step === 6))) {
      band.bass(hz(chord.bass), t, step === 0 ? 0.9 : 0.6, STEP * (step === 0 ? 5 : 3));
    }
    // Shaker on 8ths.
    if (L > 0.3 && step % 2 === 0) band.shaker(t, (step % 4 === 2 ? 0.9 : 0.5) * Math.min(1, (L - 0.3) * 2.5));
    // Kick and rim when busy.
    if (L > 0.55) {
      const k = Math.min(1, (L - 0.55) * 3);
      if (step === 0 || step === 8 || (step === 11 && bar % 2 === 1)) band.kick(t, 0.8 * k);
      if (step === 4 || step === 12) band.rim(t, 0.7 * k);
    }
    // Wood block pickup into the next bar.
    if (L > 0.4 && step === 14 && bar % 4 === 3) band.block(t, 0.6, STEP * 2);
  }

  private melodyNote(band: Band, chord: Chord, t: number, step: number) {
    // Prefer chord tones near the last note, moving mostly by small steps.
    const downbeat = step % 4 === 0;
    const pool = downbeat ? chord.tones.filter((m) => SCALE.includes(m)) : SCALE;
    const candidates = (pool.length ? pool : SCALE)
      .map((m) => ({ m, d: Math.abs(m - this.lastNote) }))
      .filter((c) => c.d <= 7)
      .sort((a, b) => a.d - b.d);
    const choice = candidates.length
      ? candidates[Math.min(candidates.length - 1, Math.floor(Math.random() * Math.min(3, candidates.length)))].m
      : 69;
    // Drift back toward the middle of the range.
    this.lastNote = choice > 79 && Math.random() < 0.5 ? choice - 12 : choice < 64 && Math.random() < 0.5 ? choice + 12 : choice;
    band.pluck(hz(this.lastNote), t, downbeat ? 0.85 : 0.65);
  }
}

/** A bar's rhythm: fuller as it gets busier, and every fourth bar mostly rests. */
function pickRhythm(level: number, bar: number): number[] {
  const breathe = bar % 4 === 3;
  if (breathe && Math.random() < 0.6) return Math.random() < 0.5 ? [0] : [];
  if (level < 0.25 && Math.random() < 0.35) return [];
  const max = Math.min(RHYTHMS.length - 1, Math.round(1 + level * 5));
  const min = level > 0.5 ? 2 : 0;
  return RHYTHMS[min + Math.floor(Math.random() * (max - min + 1))];
}
