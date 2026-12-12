// Invite-only access. A brand-new person (a phone number we don't already know)
// can join only with a single-use invite link an admin created:
//   firsttouchfc.org/?invite=K7Q2X9PM
// Existing members are recognized by their verified number and never need one.
// Stored at invites/<code>.
import { db } from '../firebase/config';
import {
  doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where, runTransaction,
} from 'firebase/firestore';

export const INVITE_TTL_DAYS = 7;
const INVITE_KEY = 'ftfc_invite'; // the code this device arrived with
// No 0/O/1/I/L — easy to read aloud or retype.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function newInviteCode(len = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function normalizeInviteCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// 'valid' | 'used' | 'canceled' | 'expired' | 'missing'
export function inviteStatus(invite, now = Date.now()) {
  if (!invite) return 'missing';
  if (invite.usedAt) return 'used';
  if (invite.canceled) return 'canceled';
  if (invite.expiresAt && invite.expiresAt <= now) return 'expired';
  return 'valid';
}

export function inviteLink(code, origin = window.location.origin) {
  return `${origin}/?invite=${code}`;
}

// ── This device's invite (captured from the URL on first open) ──────────────

// Call once on app load: if the URL has ?invite=CODE, remember it on this device
// (so it survives the phone-verify step and reloads) and tidy the address bar.
export function captureInviteFromUrl() {
  const url = new URL(window.location.href);
  const code = normalizeInviteCode(url.searchParams.get('invite'));
  if (!code) return;
  localStorage.setItem(INVITE_KEY, code);
  url.searchParams.delete('invite');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

export function getStoredInvite() {
  return localStorage.getItem(INVITE_KEY) || null;
}

export function clearStoredInvite() {
  localStorage.removeItem(INVITE_KEY);
}

// ── Firestore ───────────────────────────────────────────────────────────────

const inviteRef = (code) => doc(db, 'invites', code);

export async function fetchInvite(code) {
  if (!code) return null;
  const snap = await getDoc(inviteRef(code));
  return snap.exists() ? { code: snap.id, ...snap.data() } : null;
}

export async function createInvite({ forName = '', createdBy = 'admin' } = {}) {
  const code = newInviteCode();
  const now = Date.now();
  const invite = {
    code,
    forName: forName.trim() || null,
    createdBy,
    createdAt: now,
    expiresAt: now + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000,
    canceled: false,
    usedAt: null, usedByUid: null, usedByName: null, usedPhone: null,
  };
  await setDoc(inviteRef(code), invite);
  return invite;
}

export async function cancelInvite(code) {
  await updateDoc(inviteRef(code), { canceled: true, canceledAt: Date.now() });
}

// Use up an invite, atomically — two people racing for the same link can't
// both get in. Throws Error with .status ('used' | 'expired' | ...) if invalid.
export async function redeemInvite(code, { uid, name, phone }) {
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(inviteRef(code));
    const invite = snap.exists() ? snap.data() : null;
    const status = inviteStatus(invite);
    if (status !== 'valid') {
      const err = new Error(`Invite ${status}`);
      err.status = status;
      throw err;
    }
    tx.update(inviteRef(code), {
      usedAt: Date.now(), usedByUid: uid, usedByName: name, usedPhone: phone,
    });
    return { code, createdBy: invite.createdBy };
  });
}

// Admin list: everything from the last 30 days, newest first.
export async function listRecentInvites() {
  const since = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const snap = await getDocs(query(collection(db, 'invites'), where('createdAt', '>=', since)));
  return snap.docs
    .map((d) => ({ code: d.id, ...d.data() }))
    .sort((a, b) => b.createdAt - a.createdAt);
}
