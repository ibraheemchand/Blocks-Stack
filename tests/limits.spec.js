// Phones where something is missing: storage, vibration, sound, or a new web engine.
import { test, expect } from './game.js';

async function fullGame(game) {
  await game.open();
  await game.tap('settings');
  await game.tap('sound');
  await game.tap('vibration');
  await expect(game.page.locator('#sound')).toHaveAttribute('aria-checked', 'false');
  await expect(game.page.locator('#vibration')).toHaveAttribute('aria-checked', 'false');
  await game.tap('sound');
  await game.tap('vibration');
  await game.tap('resume');
  await game.tap('play');
  const from = (await game.look()).current.x;
  await game.wait(160);
  expect((await game.look()).current.x, 'the block keeps moving').toBeGreaterThan(from + 15);
  await game.drop(0);
  await game.drop(20);
  await game.tap('pause');
  await game.tap('resume');
  await game.is('play');
  await game.lose();
  await expect(game.page.locator('#overTitle')).toHaveText('New best!');
  await game.wait(450);
  await game.tap('overHome');
  await expect(game.page.locator('#homeNote')).toHaveText('Best 2');
  await game.tap('play');
  expect(await game.look()).toMatchObject({ state: 'play', score: 0, best: 2 });
}

test('the game works when storage is blocked', async ({ game, page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Storage is blocked', 'SecurityError'); },
  }));
  await fullGame(game);
  expect(await page.evaluate(() => { try { return !!localStorage; } catch { return 'blocked'; } })).toBe('blocked');
});

test('the game works when storage is full', async ({ game, page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Storage is full', 'QuotaExceededError'); };
  });
  await fullGame(game);
});

test('the game works without vibration and sound', async ({ game, page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'vibrate', { value: undefined });
    window.AudioContext = window.webkitAudioContext = undefined;
  });
  await fullGame(game);
});

test('the game does not freeze on an old web engine without roundRect', async ({ game, page }) => {
  await page.addInitScript(() => { delete CanvasRenderingContext2D.prototype.roundRect; });
  await fullGame(game);
});
