/** Player settings, persisted in localStorage. Read anywhere, change through `updateSettings`. */
export interface Settings {
  /** Chosen on first launch; until then the game asks. */
  lang?: 'en' | 'id';
  music: number;
  sfx: number;
  shake: boolean;
  hints: boolean;
  /** Text size: 0 sizes text for the screen, 1 and 2 go larger (`TEXT_SIZES`). */
  textSize: 0 | 1 | 2;
  /** Volumes to restore when the HUD mute button is pressed again. */
  musicBeforeMute?: number;
  sfxBeforeMute?: number;
}

const KEY = 'angkringandash:settings';
const DEFAULTS: Settings = { music: 0.6, sfx: 0.8, shake: true, hints: true, textSize: 0 };

/** How much each Text size step grows text and the UI past what the screen alone asks for. */
export const TEXT_SIZES = [1, 1.2, 1.4] as const;

type Listener = (s: Settings) => void;
const listeners = new Set<Listener>();
let current: Settings = load();

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    // Storage blocked or corrupt: use defaults.
  }
  return { ...DEFAULTS };
}

export function settings(): Readonly<Settings> {
  return current;
}

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode etc. Settings still apply for this session.
  }
  for (const l of listeners) l(current);
}

export function onSettingsChange(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
