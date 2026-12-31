import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, initializeAuth, browserLocalPersistence, connectAuthEmulator } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim(),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim(),
};

console.log('[FTFC] Firebase config loaded:', {
  projectId: firebaseConfig.projectId,
  authDomain: firebaseConfig.authDomain,
  apiKeyPresent: !!firebaseConfig.apiKey,
  appIdPresent: !!firebaseConfig.appId,
});

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

// Dev-only: point the app at the local Firebase emulators (see firebase.json and
// scripts/seed-emulator.mjs). Requires BOTH a dev server (import.meta.env.DEV is
// statically false in `vite build`, so the emulator code is stripped from
// production bundles) AND VITE_USE_EMULATOR=true. Never set that flag in Vercel.
const USE_EMULATOR = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATOR === 'true';

// In emulator mode, skip getAuth's redirect-sign-in iframe (it loads from the fake
// project's authDomain / apis.google.com and stalls Firestore's auth-token wait).
export const auth = USE_EMULATOR
  ? initializeAuth(app, { persistence: browserLocalPersistence })
  : getAuth(app);

if (USE_EMULATOR) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  console.warn('[FTFC] Using LOCAL Firebase emulators (Firestore 8080, Auth 9099)');
}
