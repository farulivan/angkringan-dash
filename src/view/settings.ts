/** Player settings, persisted in localStorage. Read anywhere, change through `updateSettings`. */
export interface Settings {
  /** Chosen on first launch; until then the game asks. */
  lang?: 'en' | 'id';
  music: number;
  sfx: number;
  shake: boolean;
  hints: boolean;
  /** Volumes to restore when the HUD mute button is pressed again. */
  musicBeforeMute?: number;
  sfxBeforeMute?: number;
}

const KEY = 'angkringandash:settings';
const DEFAULTS: Settings = { music: 0.6, sfx: 0.8, shake: true, hints: true };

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
