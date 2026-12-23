import { test, expect } from '@playwright/test';
import {
  PERSONAS, start, note, checkNoHorizontalOverflow, checkTapTargets, shot,
  watchNativeDialogs, customDialog,
} from './helpers.js';

// One script, unchanged on every PR branch. Seed first: npm run emulator:seed.
// Soft assertions + annotations so one problem never hides the rest of the run.

let state;
test.beforeEach(async ({ page }) => {
  state = { native: [], nativeAnswer: 'accept', promptText: '' };
  watchNativeDialogs(page, state);
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
});

// Re-seed before each test so tests that change data don't affect each other.
test.beforeEach(async () => {
  const { execSync } = await import('node:child_process');
  execSync('node scripts/seed-emulator.mjs', { stdio: 'ignore', env: { ...process.env, FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080' } });
});

async function dialogInfo(page) {
  const c = customDialog(page);
  return (await c.isVisible().catch(() => false)) ? 'designed' : (state.native.length ? 'browser-popup' : 'none');
}

test('01 crash screen when the app cannot start', async ({ page, baseURL }, info) => {
  await page.goto(baseURL.replace('5188', '5189'));
  await page.waitForTimeout(1500);
  await shot(page, info, 'crash');
  const crash = page.locator('.crash-screen, [role=alert]');
  const present = await crash.first().isVisible().catch(() => false);
  if (!present) note(info, 'bug', 'no crash screen: page is blank/other (expected on branches before PR 4)');
  expect.soft(present, 'crash screen visible').toBe(true);
  if (present) {
    await checkNoHorizontalOverflow(page, info, 'crash');
    await checkTapTargets(page, info, 'crash');
  }
});

test('02 signed out + onboarding', async ({ page }, info) => {
  await start(page, null);
  await expect(page.getByText('Verify your phone')).toBeVisible();
  await shot(page, info, 'signed-out-verify');
  await checkNoHorizontalOverflow(page, info, 'signed-out-verify');
  await checkTapTargets(page, info, 'signed-out-verify');
  const fs = await page.locator('input.form-input').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  if (info.project.use.isMobile && fs < 16) note(info, 'ios-zoom', `name field font ${fs}px (<16px makes iOS Safari zoom on focus)`);
  expect.soft(info.project.use.isMobile ? fs : 16).toBeGreaterThanOrEqual(16);
  // Empty-ish name -> inline error
  await page.locator('input[type=tel], input.form-input').first().fill('12');
  await page.getByRole('button', { name: /Send code/ }).click();
  await shot(page, info, 'welcome-error');
  // Invite link route
  await start(page, null, '/?invite=TESTINV1');
  await shot(page, info, 'invite-link');
  await checkNoHorizontalOverflow(page, info, 'invite landing');
});

test('03 signed-in roster, badges', async ({ page }, info) => {
  await start(page, PERSONAS.player);
  await expect(page.getByText('Signed in as')).toBeVisible();
  await expect(page.getByText('Luis Vega')).toBeVisible();
  await shot(page, info, 'roster');
  await checkNoHorizontalOverflow(page, info, 'roster');
  await checkTapTargets(page, info, 'roster');
  await page.screenshot({ path: info.outputPath('roster-full.png'), fullPage: true });
  // suspended persona sees the banner
  await start(page, PERSONAS.suspended);
  await expect(page.locator('.suspension-banner')).toBeVisible();
  await shot(page, info, 'suspended');
});

test('04 In, +1 stepper, Out confirm', async ({ page }, info) => {
  await start(page, PERSONAS.player);
  await page.getByRole('button', { name: 'In', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Out' })).toBeVisible();
  await shot(page, info, 'signed-in');
  const plus = page.locator('.plus-stepper');
  await plus.locator('button').nth(1).click();
  await expect(plus).toContainText('+1 guest');
  const w1 = await plus.locator('.plus-stepper-count').boundingBox();
  await plus.locator('button').nth(1).click();
  await expect(plus).toContainText('+2 guests');
  const w2 = await plus.locator('.plus-stepper-count').boundingBox();
  if (w1 && w2 && Math.abs(w1.x - w2.x) > 0.5) note(info, 'layout-shift', `+1 stepper count moves sideways when it changes (x ${w1.x}→${w2.x})`);
  await shot(page, info, 'plus-two');
  await checkTapTargets(page, info, 'signed-in');
  await checkNoHorizontalOverflow(page, info, 'signed-in');
  await page.getByRole('button', { name: 'Out' }).click();
  await page.waitForTimeout(600);
  note(info, 'info', `Out confirm shown as: ${await dialogInfo(page)}`);
  await shot(page, info, 'out-confirm');
  if (await customDialog(page).isVisible().catch(() => false)) {
    const txt = await customDialog(page).innerText();
    note(info, 'info', `Out dialog text: ${txt.replace(/\n+/g, ' | ')}`);
    const focused = await page.evaluate(() => document.activeElement?.innerText);
    note(info, 'info', `Out dialog initial focus: ${focused}`);
    await checkTapTargets(page, info, 'out dialog', '.dialog-card');
    await customDialog(page).getByRole('button', { name: /cancel|stay|keep|no/i }).first().click();
  } else if (state.native.length) {
    note(info, 'info', `native: ${state.native.at(-1).message}`);
  }
});

test('05 admin panel, reset list, invites', async ({ page }, info) => {
  await start(page, PERSONAS.admin);
  await page.getByRole('button', { name: /Admin Panel/ }).click();
  await page.waitForTimeout(800);
  await shot(page, info, 'admin-panel');
  await checkNoHorizontalOverflow(page, info, 'admin panel');
  await checkTapTargets(page, info, 'admin panel');
  const issue = page.getByRole('button', { name: /Issue Strike/i }).first();
  if (await issue.count()) {
    await issue.scrollIntoViewIfNeeded();
    const bg = await issue.evaluate((e) => getComputedStyle(e).backgroundColor);
    note(info, 'info', `Issue Strikes button background: ${bg}`);
    await shot(page, info, 'issue-strikes');
  }
  // invite copy fallback (deny clipboard so the fallback shows)
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); });
  const copy = page.locator('.admin-player-row').getByRole('button', { name: 'Copy', exact: true }).first();
  await copy.scrollIntoViewIfNeeded();
  await shot(page, info, 'invites');
  await copy.click();
  await page.waitForTimeout(600);
  note(info, 'info', `invite copy fallback shown as: ${await dialogInfo(page)}`);
  await shot(page, info, 'invite-copy-fallback');
  if (await customDialog(page).isVisible().catch(() => false)) {
    await checkTapTargets(page, info, 'copy dialog', '.dialog-card');
    await customDialog(page).getByRole('button').last().click();
  }
  // Reset list
  const reset = page.getByRole('button', { name: /Reset List/i });
  await reset.scrollIntoViewIfNeeded();
  await reset.click();
  await page.waitForTimeout(600);
  note(info, 'info', `Reset list confirm shown as: ${await dialogInfo(page)}`);
  await shot(page, info, 'reset-confirm');
  if (await customDialog(page).isVisible().catch(() => false)) {
    const focused = await page.evaluate(() => document.activeElement?.innerText);
    note(info, 'info', `Reset dialog initial focus: ${focused}`);
    await customDialog(page).getByRole('button', { name: /cancel/i }).click();
  } else {
    // native pop-up was auto-accepted and the list reset; seed is restored before the next test
    note(info, 'info', `native confirm: ${state.native.at(-1)?.message}`);
  }
});

test('06 gear panel, notices, reassign prompt + keyboard', async ({ page }, info) => {
  // Gus holds the goal and must bring it today -> dropping out is blocked.
  await start(page, PERSONAS.gear);
  await expect(page.getByText(/Gear for/)).toBeVisible();
  await shot(page, info, 'gear-panel-player');
  await checkNoHorizontalOverflow(page, info, 'gear panel');
  await page.getByRole('button', { name: 'Out' }).click().catch(() => {});
  await page.waitForTimeout(800);
  note(info, 'info', `gear-block notice shown as: ${await dialogInfo(page)}${state.native.length ? ' — ' + state.native.at(-1).message : ''}`);
  await shot(page, info, 'gear-block-notice');
  if (await customDialog(page).isVisible().catch(() => false)) {
    await checkTapTargets(page, info, 'gear notice', '.dialog-card');
    await customDialog(page).getByRole('button').last().click();
  }

  // Admin: gear admin -> reassign (text field) and cancel (✕) a commitment.
  await start(page, PERSONAS.admin);
  await page.getByRole('button', { name: /Gear admin/ }).click();
  await page.waitForTimeout(600);
  await shot(page, info, 'gear-admin');
  await checkTapTargets(page, info, 'gear admin');
  const cancelX = page.getByRole('button', { name: '✕' });
  note(info, 'info', `✕ buttons visible on gear admin: ${await cancelX.count()} (held gear should not show one on PR 7+)`);
  const reassign = page.getByRole('button', { name: /Reassign/i }).first();
  if (await reassign.count()) {
    state.promptText = 'Pat Player';
    await reassign.scrollIntoViewIfNeeded();
    await reassign.click();
    await page.waitForTimeout(700);
    note(info, 'info', `reassign prompt shown as: ${await dialogInfo(page)}`);
    await shot(page, info, 'reassign-prompt');
    if (await customDialog(page).isVisible().catch(() => false)) {
      const input = customDialog(page).locator('input');
      await input.click();
      await page.waitForTimeout(500);
      // Keyboard check: the field and the dialog buttons must be inside the visible viewport.
      const m = await page.evaluate(() => {
        const vv = window.visualViewport;
        const r = document.querySelector('.dialog-card input').getBoundingClientRect();
        const b = document.querySelector('.dialog-card .btn-primary')?.getBoundingClientRect();
        return { vvBottom: vv.offsetTop + vv.height, inputBottom: r.bottom, btnBottom: b?.bottom ?? 0, innerH: innerHeight };
      });
      note(info, 'info', `keyboard check: visual viewport bottom ${Math.round(m.vvBottom)}, field bottom ${Math.round(m.inputBottom)}, button bottom ${Math.round(m.btnBottom)}, window ${m.innerH} (WebKit/Chromium emulation has no real on-screen keyboard — verify in iOS Simulator)`);
      expect.soft(m.inputBottom).toBeLessThanOrEqual(m.vvBottom + 1);
      await input.fill('Pat Player');
      await shot(page, info, 'reassign-typed');
      await customDialog(page).getByRole('button', { name: /cancel/i }).click();
    }
  }
});
