import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  isGameDay, addDaysToKey, nextGameDay, addGameDays,
  getSessionDate, getRollCallPhase,
  isSamePerson, rosterDocId, rollCallOpenDayLabel, toE164US, toE164, formatE164, buildFlatList,
  calculateSuspensionEnd, offenseDateToMs, renumberStrikes,
} from './helpers.js';

// Reference weekdays: 2026-07-25 Sat, -26 Sun, -27 Mon, -28 Tue, -31 Fri, 08-03 Mon.

describe('date math', () => {
  it('isGameDay: Mon–Fri true, weekends false', () => {
    expect(isGameDay('2026-07-27')).toBe(true);  // Monday
    expect(isGameDay('2026-07-31')).toBe(true);  // Friday
    expect(isGameDay('2026-07-25')).toBe(false); // Saturday
    expect(isGameDay('2026-07-26')).toBe(false); // Sunday
  });

  it('addDaysToKey handles month rollover both directions', () => {
    expect(addDaysToKey('2026-07-27', 1)).toBe('2026-07-28');
    expect(addDaysToKey('2026-07-31', 1)).toBe('2026-08-01');
    expect(addDaysToKey('2026-08-01', -1)).toBe('2026-07-31');
  });

  it('nextGameDay skips the weekend', () => {
    expect(nextGameDay('2026-07-31')).toBe('2026-08-03'); // Fri -> Mon
    expect(nextGameDay('2026-07-27')).toBe('2026-07-28'); // Mon -> Tue
  });

  it('addGameDays advances by game days only', () => {
    expect(addGameDays('2026-07-24', 1)).toBe('2026-07-27'); // Fri -> Mon
    expect(addGameDays('2026-07-24', 2)).toBe('2026-07-28'); // Fri -> Tue
  });
});

describe('roll-call timing (Eastern; July = EDT, UTC-4)', () => {
  afterEach(() => vi.useRealTimers());
  const at = (iso) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };

  it('weekends target Monday as the next game', () => {
    at('2026-07-26T16:00:00Z'); // Sun 12pm ET
    expect(getSessionDate()).toBe('2026-07-27');
    at('2026-07-25T18:00:00Z'); // Sat 2pm ET
    expect(getSessionDate()).toBe('2026-07-27');
  });

  it("Monday's roll call opens Sunday (10am admins, 3pm all) — not before", () => {
    at('2026-07-26T13:00:00Z'); // Sun 9am ET
    expect(getRollCallPhase()).toBe('closed');
    at('2026-07-26T16:00:00Z'); // Sun 12pm ET
    expect(getRollCallPhase()).toBe('admins-only');
    at('2026-07-26T20:00:00Z'); // Sun 4pm ET
    expect(getRollCallPhase()).toBe('open');
  });

  it('Saturday keeps Monday CLOSED (no Friday spring-open regression)', () => {
    at('2026-07-25T18:00:00Z'); // Sat 2pm ET
    expect(getRollCallPhase()).toBe('closed');
  });

  it('the 10am reset moves focus to the next game', () => {
    at('2026-07-27T12:00:00Z'); // Mon 8am ET -> still Monday's game
    expect(getSessionDate()).toBe('2026-07-27');
    at('2026-07-27T15:00:00Z'); // Mon 11am ET -> next game (Tuesday)
    expect(getSessionDate()).toBe('2026-07-28');
  });
});

describe('isSamePerson — the one identity matcher', () => {
  const me = { uid: 'u_1', deviceId: 'dev_A', name: 'William' };

  it('matches on uid regardless of device or name (cross-device, renamed)', () => {
    expect(isSamePerson({ uid: 'u_1', deviceId: 'dev_B', name: 'Will' }, me)).toBe(true);
  });

  it('matches on deviceId when uid is absent (legacy/unverified row)', () => {
    expect(isSamePerson({ deviceId: 'dev_A' }, me)).toBe(true);
  });

  it('matches on name (case-insensitive) as a last resort', () => {
    expect(isSamePerson({ name: 'william' }, { name: 'William' })).toBe(true);
  });

  it('does NOT match a different person (different uid, device, and name)', () => {
    expect(isSamePerson({ uid: 'u_2', deviceId: 'dev_B', name: 'Dave' }, me)).toBe(false);
  });

  it('a different uid does not short-circuit a device/name match', () => {
    // uid differs (no match on uid) but same device → still me.
    expect(isSamePerson({ uid: 'u_2', deviceId: 'dev_A', name: 'Dave' }, me)).toBe(true);
  });

  it('handles null/empty entry safely', () => {
    expect(isSamePerson(null, me)).toBe(false);
    expect(isSamePerson({}, me)).toBe(false);
  });
});

describe('toE164US — canonical phone parsing', () => {
  it('accepts a 10-digit US number', () => {
    expect(toE164US('9178266710')).toBe('+19178266710');
    expect(toE164US('(917) 826-6710')).toBe('+19178266710');
  });
  it('accepts 11 digits with a leading 1', () => {
    expect(toE164US('19178266710')).toBe('+19178266710');
    expect(toE164US('1 917 826 6710')).toBe('+19178266710');
  });
  it('rejects anything else', () => {
    expect(toE164US('12345')).toBe(null);
    expect(toE164US('')).toBe(null);
    expect(toE164US(null)).toBe(null);
    expect(toE164US('29178266710')).toBe(null); // 11 digits not starting with 1
  });
});

describe('toE164 — international phone parsing', () => {
  it('takes +country input as-is (any country)', () => {
    expect(toE164('+44 7911 123456')).toBe('+447911123456');
    expect(toE164('0044 7911 123456')).toBe('+447911123456');
    expect(toE164('+1 (646) 455-8601')).toBe('+16464558601');
    expect(toE164('+1 646 455 860')).toBe(null); // NANP must be 11 digits
  });
  it('US default keeps the old behavior', () => {
    expect(toE164('6464558601')).toBe('+16464558601');
    expect(toE164('07911 123456')).toBe(null); // UK local without picking UK
  });
  it('uses the picked country code and drops a trunk 0', () => {
    expect(toE164('07911 123456', '44')).toBe('+447911123456');
    expect(toE164('7911 123456', '44')).toBe('+447911123456');
    expect(toE164('44 7911 123456', '44')).toBe('+447911123456');
    expect(toE164('11 98765 4321', '55')).toBe('+5511987654321');
  });
  it('"Other" country requires a +code', () => {
    expect(toE164('7911123456', '')).toBe(null);
    expect(toE164('+33 6 12 34 56 78', '')).toBe('+33612345678');
  });
  it('formatE164 pretty-prints US numbers', () => {
    expect(formatE164('+16464558601')).toBe('+1 (646) 455-8601');
    expect(formatE164('+447911123456')).toBe('+447911123456');
  });
});

describe('rosterDocId — one row per person, by construction', () => {
  it('reuses the id of a row the person already owns', () => {
    expect(rosterDocId({ existingId: 'u_1', uid: 'u_1', deviceId: 'dev_A' })).toBe('u_1');
    // even if the existing row was device-keyed (created before uid resolved)
    expect(rosterDocId({ existingId: 'dev_A', uid: 'u_1', deviceId: 'dev_A' })).toBe('dev_A');
  });

  it('keys a fresh sign-up by the stable uid when known', () => {
    expect(rosterDocId({ uid: 'u_1', deviceId: 'dev_A' })).toBe('u_1');
  });

  it('falls back to deviceId only when no account is resolved', () => {
    expect(rosterDocId({ deviceId: 'dev_A' })).toBe('dev_A');
  });
});

describe('buildFlatList — roster ordering + gear roles + +1 expansion', () => {
  const P = (name, over = {}) => ({ id: name, name, signedUpAt: 0, plusOnes: 0, ...over });
  const names = (list) => list.map((p) => p.name);

  it('returns [] for empty/null input', () => {
    expect(buildFlatList([])).toEqual([]);
    expect(buildFlatList(null)).toEqual([]);
  });

  it('orders groups: gear bringers → takers → admin/priority → Friday-priority → rest', () => {
    const players = [
      P('rest',   { signedUpAt: 5 }),
      P('bring',  { signedUpAt: 10 }),
      P('take',   { signedUpAt: 3 }),
      P('admin',  { signedUpAt: 20, isAdmin: true }),
      P('friday', { signedUpAt: 1 }),
    ];
    const opts = {
      gearRoles: { bring: { bring: ['goal'], take: [] }, take: { bring: [], take: ['bibs'] } },
      gearPriorityNames: new Set(['friday']),
    };
    expect(names(buildFlatList(players, opts))).toEqual(['bring', 'take', 'admin', 'friday', 'rest']);
  });

  it('within a gear group, orders by type goal → balls → bibs (not signup time)', () => {
    const players = [
      P('bibsGuy',  { signedUpAt: 1 }),
      P('goalGuy',  { signedUpAt: 2 }),
      P('ballsGuy', { signedUpAt: 3 }),
    ];
    const gearRoles = {
      bibsguy:  { bring: ['bibs'],  take: [] },
      goalguy:  { bring: ['goal'],  take: [] },
      ballsguy: { bring: ['balls'], take: [] },
    };
    expect(names(buildFlatList(players, { gearRoles }))).toEqual(['goalGuy', 'ballsGuy', 'bibsGuy']);
  });

  it('breaks ties within a group by signup time (earliest first)', () => {
    const players = [P('later', { signedUpAt: 20 }), P('earlier', { signedUpAt: 10 })];
    expect(names(buildFlatList(players))).toEqual(['earlier', 'later']);
  });

  it('matches gear roles by NAME when a row has no uid (legacy fallback)', () => {
    const players = [P('rest', { signedUpAt: 1 }), P('Escobar', { signedUpAt: 2 })];
    const gearRoles = { escobar: { bring: ['goal'], take: [] } };
    expect(names(buildFlatList(players, { gearRoles }))).toEqual(['Escobar', 'rest']);
  });

  it('matches gear roles by UID first — a renamed row still ranks as a bringer', () => {
    const players = [
      P('rest',    { uid: 'u_rest', signedUpAt: 1 }),
      P('Escobar', { uid: 'u_1',    signedUpAt: 2 }), // renamed since the commitment
    ];
    // role keyed by uid (commitment stored the OLD name) — no 'escobar' name key
    const gearRoles = { u_1: { bring: ['goal'], take: [] } };
    expect(names(buildFlatList(players, { gearRoles }))).toEqual(['Escobar', 'rest']);
  });

  it('expands +1s into non-main entries right after their host (legacy: no add-times)', () => {
    const flat = buildFlatList([P('Host', { plusOnes: 2, signedUpAt: 1 })]);
    expect(flat.map((p) => p.name)).toEqual(['Host', 'Host +1', 'Host +2']);
    expect(flat.map((p) => p.isMainEntry)).toEqual([true, false, false]);
    expect(flat[1].parentId).toBe('Host');
  });

  it('a +1 taken AT signup stays right next to its host', () => {
    const players = [
      { id: 'a', name: 'Jeremy', signedUpAt: 10, plusOnes: 1, plusOnesAt: [10] },
      { id: 'b', name: 'Bob', signedUpAt: 20 },
    ];
    expect(names(buildFlatList(players))).toEqual(['Jeremy', 'Jeremy +1', 'Bob']);
  });

  it('a +1 added AFTER signup falls to the back of the line by its add-time', () => {
    const players = [
      { id: 'a', name: 'Jeremy', signedUpAt: 10, plusOnes: 1, plusOnesAt: [999] }, // added late
      { id: 'b', name: 'Bob', signedUpAt: 20 },
      { id: 'c', name: 'Cara', signedUpAt: 30 },
    ];
    // Jeremy keeps his spot; his guest lands after everyone who signed up before 999
    expect(names(buildFlatList(players))).toEqual(['Jeremy', 'Bob', 'Cara', 'Jeremy +1']);
  });
});

describe('rollCallOpenDayLabel — names the day roll call opens', () => {
  afterEach(() => vi.useRealTimers());
  const at = (iso) => { vi.useFakeTimers(); vi.setSystemTime(new Date(iso)); };
  // December = EST (UTC-5). 2026-12-11 Fri, -12 Sat, -13 Sun, -14 Mon.
  it('weekend before a Monday game says Sunday / tomorrow / today', () => {
    at('2026-12-11T18:00:00Z'); expect(rollCallOpenDayLabel()).toBe('Sunday');   // Fri 1 PM
    at('2026-12-12T19:00:00Z'); expect(rollCallOpenDayLabel()).toBe('tomorrow'); // Sat 2 PM
    at('2026-12-13T13:00:00Z'); expect(rollCallOpenDayLabel()).toBe('today');    // Sun 8 AM
  });
  it('a weekday afternoon is today (opens at 3 PM for tomorrow\'s game)', () => {
    at('2026-12-14T17:00:00Z'); expect(rollCallOpenDayLabel()).toBe('today');    // Mon noon
  });
});

describe('backdated strikes', () => {
  afterEach(() => vi.useRealTimers());
  const DAY = 86400000;
  const t = (iso) => new Date(iso).getTime();

  it('bans run from the offense date, not the day it was entered', () => {
    expect(calculateSuspensionEnd(1, t('2026-12-01T17:00:00Z'))).toBe(t('2026-12-01T17:00:00Z') + 7 * DAY);
    expect(calculateSuspensionEnd(5, t('2026-03-01T17:00:00Z'))).toBe(new Date(2026, 11, 31, 23, 59, 59).getTime());
  });

  it('today keeps the exact time; a past day is midday ET', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-12T20:00:00Z'));
    const now = Date.now();
    expect(offenseDateToMs('2026-12-12', now)).toBe(now);
    expect(offenseDateToMs('', now)).toBe(now);
    expect(offenseDateToMs('2026-12-03', now)).toBe(t('2026-12-03T17:00:00Z'));
  });

  it('numbers by offense date, so a backdated strike slots in before later ones', () => {
    const now = t('2026-12-12T20:00:00Z');
    const { updates, suspendedUntil } = renumberStrikes([
      { id: 'b', offenseAt: t('2026-12-10T17:00:00Z'), issuedAt: t('2026-12-10T17:00:00Z') },
      { id: 'a', offenseAt: t('2026-11-01T17:00:00Z'), issuedAt: t('2026-12-12T19:00:00Z') }, // backdated
    ], now);
    expect(updates.map((u) => [u.id, u.strikeNumber])).toEqual([['a', 1], ['b', 2]]);
    // #1 (Nov 1, 1 week) is already served; #2 (Dec 10, 2 weeks) is the live ban.
    expect(updates[0].suspendedUntil).toBeLessThan(now);
    expect(suspendedUntil).toBe(t('2026-12-10T17:00:00Z') + 14 * DAY);
  });

  it('an already-served strike still counts but leaves no active ban', () => {
    const now = t('2026-12-12T20:00:00Z');
    const r = renumberStrikes([{ id: 'x', issuedAt: t('2026-10-01T17:00:00Z') }], now); // legacy: no offenseAt
    expect(r.updates[0].strikeNumber).toBe(1);
    expect(r.suspendedUntil).toBeNull();
    expect(renumberStrikes([], now).suspendedUntil).toBeNull();
  });

  it('a 5th strike is the rest of the year, but at least 8 weeks', () => {
    const yearEnd = new Date(2026, 11, 31, 23, 59, 59).getTime();
    expect(calculateSuspensionEnd(5, t('2026-10-01T17:00:00Z'))).toBe(yearEnd);
    const dec = t('2026-12-10T17:00:00Z');
    expect(calculateSuspensionEnd(5, dec)).toBe(dec + 56 * DAY);
    expect(calculateSuspensionEnd(6, dec)).toBe(dec + 56 * DAY);
  });

  // The new-year cases: strikes reset Jan 1, but a running ban does not.
  const dec = { id: 'dec', year: 2026, offenseAt: t('2026-12-20T17:00:00Z'), suspendedUntil: t('2027-01-20T17:00:00Z') };
  const jan = { id: 'jan', year: 2027, offenseAt: t('2027-01-05T17:00:00Z') };
  const jan6 = t('2027-01-06T17:00:00Z');

  it('a first strike in January does not shorten a longer ban from December', () => {
    const r = renumberStrikes([jan], jan6, [dec]);
    expect(r.updates).toEqual([{ id: 'jan', strikeNumber: 1, suspendedUntil: t('2027-01-12T17:00:00Z') }]);
    expect(r.suspendedUntil).toBe(dec.suspendedUntil);
  });

  it('undoing the January strike leaves the December ban running', () => {
    expect(renumberStrikes([], jan6, [dec]).suspendedUntil).toBe(dec.suspendedUntil);
  });

  it('the later ban wins when it is the new one, and finished old bans are ignored', () => {
    const old = { ...dec, suspendedUntil: t('2027-01-03T17:00:00Z') };
    expect(renumberStrikes([jan], jan6, [old]).suspendedUntil).toBe(t('2027-01-12T17:00:00Z'));
    expect(renumberStrikes([], jan6, [old]).suspendedUntil).toBeNull();
    expect(renumberStrikes([], jan6, [{ id: 'x', year: 2025 }]).suspendedUntil).toBeNull();
  });
});
