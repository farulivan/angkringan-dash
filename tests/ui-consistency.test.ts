import { describe, expect, it } from 'vitest';

/**
 * The UI kit keeps the game's screens consistent: every colour comes from `PAL`/`TXT`/`FX` in
 * theme.ts, and every piece of text goes through `label()`/`title()`. Screens that carry their
 * own colour literals or fonts drift apart, so this test fails when one does.
 */

const SOURCES = import.meta.glob('../src/view/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const CHECKED = /^\.\.\/src\/view\/(scenes\/[^/]+|hud|menu|menuTabs|fx|campfire|report|road|review)\.ts$/;
const FILES = Object.keys(SOURCES)
  .filter((f) => CHECKED.test(f))
  .map((f) => f.replace('../src/view/', ''));

const COLOUR = /#[0-9a-fA-F]{6}\b|0x[0-9a-fA-F]{6}\b/g;
const FONT = /fontFamily|fontSize\s*:/g;

/** Source without comments, so a comment can still mention a colour. */
function code(file: string) {
  return SOURCES[`../src/view/${file}`]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('UI kit consistency', () => {
  for (const file of FILES) {
    it(`${file} takes its colours from the palette`, () => {
      expect(code(file).match(COLOUR) ?? []).toEqual([]);
    });
    it(`${file} takes its type from label() and title()`, () => {
      expect(code(file).match(FONT) ?? []).toEqual([]);
    });
  }

  it('checks the screens it should', () => {
    expect(FILES).toContain('hud.ts');
    expect(FILES).toContain('report.ts');
    expect(FILES).toContain('scenes/ShiftScene.ts');
  });
});
