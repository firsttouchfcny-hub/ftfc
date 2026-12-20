import { expect } from '@playwright/test';

// Fixed "now": Sunday 2026-12-20 4 PM ET -> roll call open for Monday 2026-12-21.
// Matches scripts/seed-emulator.mjs.
export const NOW = new Date('2026-12-20T21:00:00Z');
export const PERSONAS = {
  admin: { uid: 'u-0001', name: 'Alex Admin' },
  player: { uid: 'u-0002', name: 'Pat Player' },
  gear: { uid: 'u-0003', name: 'Gus Gear' },
  suspended: { uid: 'u-0004', name: 'Sam Suspended' },
};

// Start a page as a given persona (or signed out) with the clock fixed.
export async function start(page, persona = null, path = '/') {
  if (!process.env.NO_CLOCK) await page.clock.setFixedTime(NOW);
  if (persona) {
    await page.addInitScript(({ uid, name }) => {
      localStorage.setItem('ftfc_uid', uid);
      localStorage.setItem('ftfc_player_name', name);
      localStorage.setItem('ftfc_device_id', 'dev-' + uid);
    }, persona);
  }
  await page.goto(path);
}

// Findings are attached to the test so the summary can list them even when the run goes on.
export function note(info, severity, text) {
  info.annotations.push({ type: severity, description: text });
}

export async function checkNoHorizontalOverflow(page, info, label) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  if (o.sw > o.cw + 1) note(info, 'overflow', `${label}: page scrolls sideways (${o.sw}px content in ${o.cw}px)`);
  expect.soft(o.sw, `${label}: horizontal overflow`).toBeLessThanOrEqual(o.cw + 1);
}

// Buttons under 44px tall on phones. Regular buttons (.btn without -sm, dialogs, In/Out) fail
// the test; compact .btn-sm / icon buttons are only reported in the summary (the app uses
// them on purpose, so this is a baseline to compare across PRs rather than a hard rule).
export async function checkTapTargets(page, info, label, scope = 'body') {
  if (!info.project.use.isMobile) return;
  const found = await page.evaluate((sel) => {
    const big = []; const compact = [];
    document.querySelectorAll(`${sel} button`).forEach((b) => {
      const r = b.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden' || r.height >= 43.5) return;
      const d = `${(b.innerText || b.getAttribute('aria-label') || b.title || '?').trim().slice(0, 28)} (${Math.round(r.height)}px)`;
      (b.classList.contains('btn-sm') || !b.classList.contains('btn') ? compact : big).push(d);
    });
    return { big: [...new Set(big)], compact: [...new Set(compact)] };
  }, scope);
  if (found.compact.length) note(info, 'tap-target-compact', `${label}: compact buttons under 44px: ${found.compact.join(', ')}`);
  if (found.big.length) note(info, 'tap-target', `${label}: regular buttons under 44px: ${found.big.join(', ')}`);
  expect.soft(found.big, `${label}: regular buttons under 44px`).toEqual([]);
}

export async function shot(page, info, name) {
  await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: false });
}

// Works with BOTH the old browser pop-ups (PR 4-6) and the designed dialogs (PR 7).
// Call watchNativeDialogs(page, answers) once; use dialogButton() to press buttons.
export function watchNativeDialogs(page, state) {
  page.on('dialog', async (d) => {
    state.native.push({ type: d.type(), message: d.message() });
    if (state.nativeAnswer === 'dismiss') await d.dismiss();
    else await d.accept(d.type() === 'prompt' ? (state.promptText || '') : undefined);
  });
}

export const customDialog = (page) => page.locator('.dialog-card');

// Click a button in the designed dialog if one shows up; returns false when a native pop-up handled it.
export async function pressInDialog(page, label, timeout = 2500) {
  const card = customDialog(page);
  try {
    await card.waitFor({ state: 'visible', timeout });
  } catch { return false; }
  await card.getByRole('button', { name: label }).click();
  return true;
}
