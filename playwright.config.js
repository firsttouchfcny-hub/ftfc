import { defineConfig, devices } from '@playwright/test';

// Run: PR=pr7 npx playwright test           (all devices)
//      PR=pr7 npx playwright test --project=iphone
// Needs: `npm run emulators` + `npm run emulator:seed` running (see scripts/run-pr.sh).
// Recordings land in recordings/<PR>-<device>/.
const PR = process.env.PR || 'local';
const OUT = process.env.RECORDINGS_DIR || 'recordings';
const rec = (device) => ({ outputDir: `${OUT}/${PR}-${device}` });
// Dev server settings (self-contained so this file works on any PR branch).
const EMU_ENV = { VITE_USE_EMULATOR: 'true', VITE_FIREBASE_API_KEY: 'demo-key', VITE_FIREBASE_AUTH_DOMAIN: 'demo-ftfc.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'demo-ftfc', VITE_FIREBASE_APP_ID: '1:1:web:1' };

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  workers: 1,
  fullyParallel: false,
  reporter: [['list'], ['json', { outputFile: `${OUT}/${PR}-report.json` }]],
  use: { baseURL: 'http://127.0.0.1:5188', video: 'on', screenshot: 'on', trace: 'off' },
  projects: [
    { name: 'iphone', ...rec('iphone'), use: { ...devices['iPhone 15'] } },                 // WebKit, touch, safe areas
    { name: 'pixel', ...rec('pixel'), use: { ...devices['Pixel 7'] } },                      // Chromium Android
    { name: 'desktop', ...rec('desktop'), use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    { command: 'npx vite --port 5188 --strictPort', env: EMU_ENV, url: 'http://127.0.0.1:5188', reuseExistingServer: true, timeout: 60_000 },
    // No Firebase settings at all -> app can't start -> exercises the crash screen.
    { command: 'npx vite --port 5189 --strictPort', url: 'http://127.0.0.1:5189', reuseExistingServer: true, timeout: 60_000,
      env: { VITE_FIREBASE_API_KEY: '', VITE_FIREBASE_PROJECT_ID: '', VITE_USE_EMULATOR: '' } },
  ],
});
