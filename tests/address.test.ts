import { afterEach, describe, expect, it, vi } from 'vitest';
import { newRun } from '../src/view/devStall';

/** The first run of a new player who opens the game at this address, on the live site or in development. */
function firstRun(search: string, site: 'live' | 'development') {
  vi.stubGlobal('location', { search });
  vi.stubEnv('DEV', site === 'development');
  const { place, night } = newRun({ mode: 'classic', difficulty: 'normal', tutorial: true });
  return [place.id, night];
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the address', () => {
  it('starts a run in the forest on the live site, without the tutorial', () => {
    expect(firstRun('?place=forest', 'live')).toEqual(['forest', 1]);
  });

  it('starts every other run with the tutorial in Town Park', () => {
    for (const search of ['', '?place=town', '?place=beach', '?place=toString']) expect(firstRun(search, 'live')).toEqual(['town', 0]);
  });

  it('skips nights in development only', () => {
    expect(firstRun('?place=forest&night=3', 'development')).toEqual(['forest', 3]);
    expect(firstRun('?place=forest&night=3', 'live')).toEqual(['forest', 1]);
  });
});
