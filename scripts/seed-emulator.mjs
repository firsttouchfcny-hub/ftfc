// Seeds the LOCAL Firestore emulator with a realistic roster. Never touches live
// data: refuses to run unless FIRESTORE_EMULATOR_HOST is set (npm run emulator:seed
// sets it). Game date matches the fixed clock used by the e2e tests
// (Sunday 2026-12-20 4 PM ET -> roll call open for Monday 2026-12-21).
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Refusing to seed: FIRESTORE_EMULATOR_HOST is not set.');
  process.exit(1);
}
const PROJECT = 'demo-ftfc';
export const GAME = '2026-12-21';
const NOW = Date.parse('2026-12-20T21:00:00Z');
const DAY = 86400000;

// Wipe the emulator first so the seed is repeatable.
await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });

initializeApp({ projectId: PROJECT });
const db = getFirestore();

const acct = (uid, name, extra = {}) => ({
  uid, name, phone: `+1917555${uid.slice(-4).replace(/\D/g, '0').padStart(4, '0')}`, phoneVerified: true,
  isAdmin: false, suspendedUntil: null, suspensionType: null, createdAt: NOW - 60 * DAY, ...extra,
});

// Test personas (the e2e tests "sign in" as these via localStorage).
export const PERSONAS = {
  admin:     { uid: 'u-0001', name: 'Alex Admin' },
  player:    { uid: 'u-0002', name: 'Pat Player' },
  gear:      { uid: 'u-0003', name: 'Gus Gear' },
  suspended: { uid: 'u-0004', name: 'Sam Suspended' },
};

const accounts = [
  acct('u-0001', 'Alex Admin', { isAdmin: true }),
  acct('u-0005', 'Bea Boss', { isAdmin: true }),
  acct('u-0002', 'Pat Player'),
  acct('u-0003', 'Gus Gear'),
  acct('u-0004', 'Sam Suspended', { suspendedUntil: NOW + 10 * DAY, suspensionType: 'strike' }),
  acct('u-0006', 'Una Unverified', { phone: null, phoneVerified: false }),
  ...['Luis Vega', 'Maya Chen', 'Omar Haddad', 'Priya Nair', 'Tomás Ruiz', 'Zoe Klein',
      'Dmitri Volkov', 'Ines Costa', 'Kofi Mensah', 'Lena Fischer', 'Noah Park', 'Rafa Alves']
    .map((n, i) => acct(`u-01${String(i).padStart(2, '0')}`, n)),
];
for (const a of accounts) await db.doc(`accounts/${a.uid}`).set(a);

// Today's session + roster (Alex has a +1; Gus is signed up and is bringing gear).
await db.doc(`sessions/${GAME}`).set({ date: GAME, isOpen: true });
const signed = ['u-0001', 'u-0005', 'u-0003', 'u-0100', 'u-0101', 'u-0102', 'u-0103', 'u-0104',
                'u-0105', 'u-0106', 'u-0107', 'u-0108', 'u-0109', 'u-0110', 'u-0111'];
let t = NOW - 6 * 3600e3;
for (const uid of signed) {
  const a = accounts.find((x) => x.uid === uid);
  const plus = uid === 'u-0001' ? 1 : uid === 'u-0102' ? 2 : 0;
  t += 120e3;
  await db.doc(`sessions/${GAME}/players/${uid}`).set({
    name: a.name, uid, deviceId: `dev-${uid}`, isAdmin: a.isAdmin, plusOnes: plus,
    plusOnesAt: Array.from({ length: plus }, () => t), signedUp: true, signedUpAt: t,
  });
}

// Gear: Gus HOLDS goal-1 and brings it back on game day (blocks Gus dropping out);
// Pat has committed to take balls home after the game.
await db.doc('gear/ledger').set({
  commitments: [
    { id: 'c-1', type: 'goal', setId: 'goal-1', takerName: 'Gus Gear', takerDeviceId: null, takerUid: 'u-0003',
      takerIsAdmin: false, takeDate: '2026-12-18', returnDate: GAME, held: true, status: 'committed',
      returnedOnTime: null, gearOnly: false, createdAt: NOW - 3 * DAY, source: 'admin' },
    { id: 'c-2', type: 'balls', setId: 'balls-1', takerName: 'Maya Chen', takerDeviceId: null, takerUid: 'u-0101',
      takerIsAdmin: false, takeDate: '2026-12-18', returnDate: GAME, held: true, status: 'committed',
      returnedOnTime: null, gearOnly: false, createdAt: NOW - 3 * DAY, source: 'admin' },
    { id: 'c-3', type: 'bibs', setId: 'bibs-1', takerName: 'Pat Player', takerDeviceId: null, takerUid: 'u-0002',
      takerIsAdmin: false, takeDate: GAME, returnDate: '2026-12-22', held: false, status: 'committed',
      returnedOnTime: null, gearOnly: true, createdAt: NOW - DAY, source: 'player' },
  ],
});

// An open invite and a used one; a strike for the suspended player.
await db.doc('invites/TESTINV1').set({ code: 'TESTINV1', forName: 'Newcomer Nick', createdBy: 'Alex Admin',
  createdAt: NOW - DAY, expiresAt: NOW + 6 * DAY, canceled: false, usedAt: null, usedByUid: null, usedByName: null, usedPhone: null });
await db.doc('invites/USEDINV2').set({ code: 'USEDINV2', forName: 'Old Olga', createdBy: 'Bea Boss',
  createdAt: NOW - 5 * DAY, expiresAt: NOW + 2 * DAY, canceled: false, usedAt: NOW - 4 * DAY, usedByUid: 'u-0006', usedByName: 'Una Unverified', usedPhone: null });
await db.doc('strikes/s-1').set({ playerId: 'u-0004', uid: 'u-0004', name: 'Sam Suspended', year: 2026, strikeNumber: 1,
  reason: 'late drop', offenseDate: '2026-12-10', suspendedUntil: NOW + 10 * DAY, undone: false, createdAt: NOW - 10 * DAY });

console.log(`Seeded ${accounts.length} accounts, ${signed.length} players on ${GAME}, gear, invites, strike.`);
