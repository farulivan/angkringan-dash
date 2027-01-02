import { describe, expect, it } from 'vitest';
import { EFFECTS, LOOPS, chime, crackles } from '../src/view/synth';

const loudest = (data: Float32Array) => data.reduce((top, v) => Math.max(top, Math.abs(v)), 0);

describe('the sounds the game makes itself', () => {
  it.each(Object.entries({ ...EFFECTS, ...LOOPS, crackles, chime }))('makes %s loud enough to hear, short of clipping, and the same every time', (_, make) => {
    const { data } = make();
    expect(data.every(Number.isFinite)).toBe(true);
    expect(loudest(data)).toBeGreaterThan(0.4);
    expect(loudest(data)).toBeLessThanOrEqual(1);
    expect(make().data).toEqual(data);
  });

  it.each(Object.entries(EFFECTS))('starts and ends %s in silence, so it never clicks', (_, make) => {
    const { data } = make();
    expect(Math.abs(data[0])).toBeLessThan(0.01);
    expect(loudest(data.subarray(-64))).toBeLessThan(0.01);
  });

  it.each(Object.entries(LOOPS))('runs the end of %s on into its start', (_, make) => {
    const { data } = make();
    const steps = data.map((v, i) => Math.abs(v - data[(i || data.length) - 1]));
    const usual = steps.reduce((sum, v) => sum + v, 0) / steps.length;
    // The step over the seam is the first one. Anywhere in the noise a step can be a few times the usual.
    expect(steps[0]).toBeLessThan(usual * 5);
  });
});
