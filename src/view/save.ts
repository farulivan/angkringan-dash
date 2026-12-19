import { Run, type RunMode, type RunSave } from '../sim/run';

/** Records and the run in progress, in localStorage. All reads survive corrupt or blocked storage. */

const BEST_KEY = 'angkringandash:best';
const RUN_KEY = 'angkringandash:run';
const SEEN_KEY = 'angkringandash:seen';

export interface Best {
  /** Classic: most nights cleared, then most stars, then most coins. */
  nights: number;
  stars: number;
  coins: number;
  /** Highest endless night reached (1-based). */
  endless: number;
  /** Classic runs won. Unlocks nothing yet, but it's nice to know. */
  wins: number;
}

const EMPTY: Best = { nights: 0, stars: 0, coins: 0, endless: 0, wins: 0 };

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the game still works, it just won't remember.
  }
}

export function loadBest(): Best {
  return { ...EMPTY, ...read<Partial<Best>>(BEST_KEY) };
}

/** Records a finished run. Returns which records it beat. */
export function recordRun(run: Run, won: boolean): { best: boolean } {
  const best = loadBest();
  let improved = false;
  if (run.mode === 'endless') {
    const reached = run.nightsCleared;
    if (reached > best.endless) {
      best.endless = reached;
      improved = true;
    }
  } else {
    const nights = run.nightsCleared;
    const better =
      nights > best.nights ||
      (nights === best.nights && run.totalStars > best.stars) ||
      (nights === best.nights && run.totalStars === best.stars && run.totalCoins > best.coins);
    if (better) {
      best.nights = nights;
      best.stars = run.totalStars;
      best.coins = run.totalCoins;
      improved = true;
    }
    if (won) best.wins++;
  }
  write(BEST_KEY, best);
  return { best: improved };
}

export function saveRun(run: Run) {
  write(RUN_KEY, run.toSave());
}

export function clearRun() {
  write(RUN_KEY, null);
}

export function loadRun(): Run | null {
  const save = read<RunSave>(RUN_KEY);
  if (!save) return null;
  try {
    return Run.fromSave(save);
  } catch {
    return null;
  }
}

export function savedRunSummary(): { mode: RunMode; night: number; pickPerk: boolean } | null {
  const save = read<RunSave>(RUN_KEY);
  if (!save || (save.v !== 2 && save.v !== 3)) return null;
  return { mode: save.mode, night: save.night, pickPerk: !!save.results?.[save.night]?.passed };
}

/** One-time flags, e.g. whether the tutorial coach has been completed. */
export function seen(flag: string): boolean {
  return (read<string[]>(SEEN_KEY) ?? []).includes(flag);
}

export function markSeen(flag: string) {
  const flags = new Set(read<string[]>(SEEN_KEY) ?? []);
  flags.add(flag);
  write(SEEN_KEY, [...flags]);
}
