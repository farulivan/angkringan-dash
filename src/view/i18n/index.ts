import Phaser from 'phaser';
import { onSettingsChange, settings, updateSettings } from '../settings';
import { en, type Strings } from './en';
import { id } from './id';

/**
 * The game speaks English and Bahasa Indonesia. The player picks one on first launch and can
 * switch in Settings at any time; text built with a function (see `Text`) follows the switch
 * live, so nothing has to be rebuilt.
 */
export type Lang = 'en' | 'id';
export const LANGS: Lang[] = ['id', 'en'];

const TABLES: Record<Lang, Strings> = { en, id };

/** A string, or a function that builds it in the current language. */
export type Text = string | (() => string);

export function resolve(text: Text): string {
  return typeof text === 'function' ? text() : text;
}

/** The language the player chose, or undefined before the first-launch picker. */
export function chosenLang(): Lang | undefined {
  return settings().lang;
}

/** The active language: the player's choice, otherwise the browser's. */
export function lang(): Lang {
  return settings().lang ?? (navigator.language?.toLowerCase().startsWith('id') ? 'id' : 'en');
}

/** The strings in the active language. */
export function t(): Strings {
  return TABLES[lang()];
}

/** The strings in a given language, for the picker that shows both. */
export function stringsFor(l: Lang): Strings {
  return TABLES[l];
}

export function setLang(l: Lang) {
  updateSettings({ lang: l });
}

const listeners = new Set<() => void>();
let current = lang();
document.documentElement.lang = current;
onSettingsChange(() => {
  const next = lang();
  if (next === current) return;
  current = next;
  document.documentElement.lang = next;
  // A listener can rebuild part of the screen and destroy other labels on the way, so one removed
  // during the walk is skipped.
  for (const l of [...listeners]) if (listeners.has(l)) l();
});

/** Run `apply` now and again after every language switch, for as long as `owner` exists. */
export function bindLang(owner: Phaser.GameObjects.GameObject, apply: () => void) {
  apply();
  listeners.add(apply);
  owner.once(Phaser.GameObjects.Events.DESTROY, () => listeners.delete(apply));
}

/** A number in the active language's format: 1,250 and 1.5 in English, 1.250 and 1,5 in Indonesian. */
export function num(n: number, digits = 0): string {
  return n.toLocaleString(lang() === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
