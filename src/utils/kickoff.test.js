import { describe, it, expect, vi, afterEach } from 'vitest';
import { kickoffState } from './kickoff.js';

// December = EST (UTC-5). 2026-12-13 is a Sunday (roll call for Monday's game).
const at = (iso) => vi.setSystemTime(new Date(iso));

describe('kickoffState — 2:59:45 PM ET GIF window', () => {
  afterEach(() => vi.useRealTimers());

  it('counts down from 2:59:45 on a roll-call day', () => {
    vi.useFakeTimers();
    at('2026-12-13T19:59:44Z'); expect(kickoffState()).toBe(null);
    at('2026-12-13T19:59:45Z'); expect(kickoffState()).toEqual({ secsLeft: 15 });
    at('2026-12-13T19:59:59Z'); expect(kickoffState()).toEqual({ secsLeft: 1 });
  });
  it('shows OPEN from 3 PM until 6 PM ET, then hides', () => {
    vi.useFakeTimers();
    at('2026-12-13T20:00:00Z'); expect(kickoffState()).toEqual({ secsLeft: 0 });
    at('2026-12-13T22:59:59Z'); expect(kickoffState()).toEqual({ secsLeft: 0 });
    at('2026-12-13T23:00:00Z'); expect(kickoffState()).toBe(null);
  });
  it('does not show on non-roll-call days (Friday, Saturday)', () => {
    vi.useFakeTimers();
    at('2026-12-11T19:59:50Z'); expect(kickoffState()).toBe(null); // Fri
    at('2026-12-12T20:30:00Z'); expect(kickoffState()).toBe(null); // Sat
  });
});
