import { describe, expect, it } from 'vitest';
import { en } from '../src/view/i18n/en';
import { id } from '../src/view/i18n/id';

/**
 * Guests come alone as often as in groups, so a review in a guest's own voice is written twice:
 * as "I" for one guest and as "we" for a group. The lines anyone could say use neither.
 */

const WE = { en: /\b(we|we'\w+|us|our)\b/i, id: /\b(kami|kita)\b/i };
const I = { en: /\b(I|I'\w+|me|my)\b/, id: /\b(saya|aku)\b/i };

describe('guest voice', () => {
  for (const [lang, s] of [['en', en], ['id', id]] as const) {
    const { solo, group, dish, ...shared } = s.review;
    it(`${lang}: a guest alone speaks as "I"`, () => {
      for (const line of Object.values(solo).flat()) {
        expect(line).not.toMatch(WE[lang]);
        expect(line).toMatch(I[lang]);
      }
    });
    it(`${lang}: a group speaks as "we"`, () => {
      for (const line of Object.values(group).flat()) {
        expect(line).not.toMatch(I[lang]);
        expect(line).toMatch(WE[lang]);
      }
    });
    it(`${lang}: the lines anyone could say take neither voice`, () => {
      for (const line of [...Object.values(shared).flat(), ...Object.values(dish)]) {
        expect(line).not.toMatch(WE[lang]);
        expect(line).not.toMatch(I[lang]);
      }
    });
  }
});
