import { execSync } from 'node:child_process';
import { expect, type Page, test } from '@playwright/test';
import game from '../../package.json' with { type: 'json' };

const commit = execSync('git rev-parse --short=7 HEAD').toString().trim();

type Hold = 'upright' | 'flat';

/** A phone held still: the page gets motion events 60 times a second. */
async function givePhone(page: Page) {
  await page.addInitScript(() => {
    const state = window as unknown as { hold: string };
    state.hold = 'upright';
    setInterval(() => {
      const [y, z] = state.hold === 'flat' ? [0, 9.81] : [9.5, 2.4];
      dispatchEvent(Object.assign(new Event('devicemotion'), { accelerationIncludingGravity: { x: 0, y, z } }));
    }, 16);
  });
}

const hold = (page: Page, how: Hold) =>
  page.evaluate((h) => {
    (window as unknown as { hold: string }).hold = h;
  }, how);

test('loads without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Spinskate' })).toBeVisible();
  await page.waitForTimeout(1000);
  expect(errors).toEqual([]);
});

test('remembers the spot and the stance', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'SF, hills' }).click();
  await page.getByRole('button', { name: 'Goofy' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'SF, hills' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Goofy' })).toHaveAttribute('aria-pressed', 'true');
});

test('explains that a motion sensor is needed', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('No sensor data');
});

test('starts when laid flat, pauses when stood up, goes back to the menu', async ({ page }) => {
  await givePhone(page);
  await page.goto('./');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByText('Ready')).toBeVisible();
  await hold(page, 'flat');
  await expect(page.locator('#hint')).toContainText('Ollie');
  await expect(page.locator('#big')).toBeHidden({ timeout: 10_000 });
  await hold(page, 'upright');
  await expect(page.getByText('Paused')).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

for (const [width, height] of [
  [390, 844],
  [320, 568],
  [844, 390],
  [568, 300],
])
  test(`the menu fits on ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    for (const button of await page.locator('#menu button').all()) await expect(button).toBeInViewport({ ratio: 1 });
  });

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('the results count up to the score', async ({ page }) => {
  await givePhone(page);
  await page.goto('./#test');
  await page.getByRole('button', { name: 'LA, schoolyard' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await hold(page, 'flat');
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#big')).toBeHidden({ timeout: 10_000 });
  await page.evaluate(() => {
    const { run } = (window as unknown as { spinskate: { app: { run: { x: number; length: number; score: number } } } })
      .spinskate.app;
    run.score = 4321;
    run.x = run.length;
  });
  await expect(page.locator('#end .nums div').first()).toHaveText('4,321points');
  await expect(page.locator('#end .record')).toContainText('new best');
});

test('nothing in the interface moves for people who asked for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.getByRole('button', { name: 'How to play' }).click();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('shows its version', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.locator('#version')).toHaveText(`Version ${game.version} (${commit})`);
  await expect(page.locator('#version')).toBeInViewport({ ratio: 1 });
});

test('a new version waits for the end of the ride', async ({ page }) => {
  await givePhone(page);
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  /* from the second visit on, the worker serves the page */
  await page.reload();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByText('Ready')).toBeVisible();
  let loads = 0;
  page.on('load', () => loads++);
  await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
  await page.waitForTimeout(500);
  expect(loads).toBe(0);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect.poll(() => loads).toBe(1);
});

test('sensitivity is set by hand and remembered', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Sensitivity' }).click();
  await page.getByRole('button', { name: 'Slide: more sensitive' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Sensitivity' }).click();
  await expect(page.getByRole('img', { name: 'Slide: 4 of 5' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Tilt: 3 of 5' })).toBeVisible();
});

test('calibration starts when the phone is flat and can be cancelled', async ({ page }) => {
  await givePhone(page);
  await page.goto('./');
  await page.getByRole('button', { name: 'Sensitivity' }).click();
  await page.getByRole('button', { name: 'Calibrate' }).click();
  await expect(page.getByRole('heading', { name: 'Lay it flat' })).toBeVisible();
  await hold(page, 'flat');
  await expect(page.locator('#tune')).toContainText('0 of 3');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Sensitivity' })).toBeVisible();
});

/** An iPhone-like browser: `answers` are given in order after `delay`, and motion data follows a "granted". */
const askLikeIPhone = (page: Page, answers: string[], delay: number) =>
  page.addInitScript(
    ([given, ms]) => {
      const queue = [...given];
      const requestPermission = async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
        const answer = queue.shift() ?? 'denied';
        if (answer === 'granted')
          setInterval(() => {
            const accelerationIncludingGravity = { x: 0, y: 9.5, z: 2.4 };
            dispatchEvent(Object.assign(new Event('devicemotion'), { accelerationIncludingGravity }));
          }, 16);
        return answer;
      };
      Object.assign(window, { DeviceMotionEvent: { requestPermission }, DeviceOrientationEvent: {} });
    },
    [answers, delay] as const,
  );

test('after a No the sensor can be asked for again', async ({ page }) => {
  await askLikeIPhone(page, ['denied', 'granted'], 500);
  await page.goto('./');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Motion is off');
  await page.getByRole('button', { name: 'Ask again' }).click();
  await expect(page.getByText('Ready')).toBeVisible();
  await expect(page.locator('#nosensor')).toBeHidden();
});

test('says how to unblock the sensor when the browser no longer asks', async ({ page }) => {
  await askLikeIPhone(page, [], 0);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  await page.getByRole('button', { name: 'Sensitivity' }).click();
  await page.getByRole('button', { name: 'Calibrate' }).click();
  await expect(page.getByRole('status')).toContainText('Motion is blocked');
  await page.getByRole('button', { name: 'Ask again' }).click();
  await expect(page.getByRole('button', { name: 'Ask again' })).toBeEnabled();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Sensitivity' })).toBeVisible();
});
