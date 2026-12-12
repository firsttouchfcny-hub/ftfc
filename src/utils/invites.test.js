import { describe, it, expect } from 'vitest';
import { inviteStatus, newInviteCode, normalizeInviteCode } from './invites.js';

describe('invites', () => {
  const now = 1_800_000_000_000;
  it('status: valid / used / canceled / expired / missing', () => {
    expect(inviteStatus(null, now)).toBe('missing');
    expect(inviteStatus({ expiresAt: now + 1 }, now)).toBe('valid');
    expect(inviteStatus({ expiresAt: now + 1, usedAt: now - 5 }, now)).toBe('used');
    expect(inviteStatus({ expiresAt: now + 1, canceled: true }, now)).toBe('canceled');
    expect(inviteStatus({ expiresAt: now }, now)).toBe('expired');
  });
  it('used wins over expired (shows who joined)', () => {
    expect(inviteStatus({ expiresAt: now - 10, usedAt: now - 20 }, now)).toBe('used');
  });
  it('codes are 8 readable chars, no 0/O/1/I/L', () => {
    for (let i = 0; i < 50; i++) expect(newInviteCode()).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
  });
  it('normalizes pasted codes', () => {
    expect(normalizeInviteCode(' k7q2-x9pm ')).toBe('K7Q2X9PM');
    expect(normalizeInviteCode(null)).toBe('');
  });
});
