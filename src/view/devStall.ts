import { BARE_STALL, FULL_STALL, MID_STALL, type StallBuild } from '../sim/stall';

/**
 * The stall to show. In development, `?stall=bare`, `mid` or `full` in the address shows that
 * stall instead of the run's, so each stage can be framed the same way for screenshots.
 */
export function shownStall(build: StallBuild): StallBuild {
  if (!import.meta.env.DEV) return build;
  const pick = new URLSearchParams(location.search).get('stall');
  return pick === 'bare' ? BARE_STALL : pick === 'mid' ? MID_STALL : pick === 'full' ? FULL_STALL : build;
}
