// Shared helpers. Every test gets a `game` that opens index.html on a phone-sized screen.
//
// Nothing depends on lucky timing: the page has a fake clock that only moves when a test calls
// game.wait(), and game.lineUp() puts the sliding block at an exact place before a real tap.
import { test as base, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export { expect };
export const SIZES = [{ width: 360, height: 640 }, { width: 412, height: 915 }];

// GAME_FILE can point to another copy of the game, to check that the tests notice broken rules
const GAME_URL = pathToFileURL(resolve(process.env.GAME_FILE || 'index.html')).href;

export const test = base.extend({
  game: async ({ page }, use) => {
    const problems = [];
    page.on('console', m => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
    page.on('pageerror', e => problems.push(`error: ${e.message}`));
    page.on('request', r => { if (r.url() !== GAME_URL) problems.push(`loads ${r.url()}`); });

    await page.addInitScript(() => {
      window.clicks = 0;
      addEventListener('click', () => window.clicks++, true);
    });
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(1000);

    await use(new Game(page));
    expect(problems, 'no errors, and nothing loaded from the internet').toEqual([]);
  },
});

class Game {
  constructor(page) { this.page = page; }

  open() { return this.page.goto(GAME_URL); }
  wait(ms) { return this.page.clock.runFor(ms); }

  // ---- Real taps on real screen positions ----
  async tapAt(x, y) {
    const before = await this.page.evaluate(() => window.clicks);
    await this.page.touchscreen.tap(x, y);
    // The browser sends "click" last. After it, the game has seen the whole tap
    await this.page.waitForFunction(n => window.clicks > n, before, { polling: 20 });
  }
  async box(id) {
    const box = await this.page.locator(`#${id}`).boundingBox();
    expect(box, `#${id} is on the screen`).not.toBeNull();
    return box;
  }
  async tap(id) {
    const b = await this.box(id);
    await this.tapAt(b.x + b.width / 2, b.y + b.height / 2);
  }
  tapTower() {                // an empty place in the middle, away from all buttons
    const { width, height } = this.page.viewportSize();
    return this.tapAt(width / 2, height * 0.6);
  }

  // ---- Playing ----
  async play() {
    await this.open();
    await this.tap('play');
    await this.is('play');
  }
  // Puts the sliding block `offset` away from the centre of the block below
  lineUp(offset) {
    return this.page.evaluate(o => { current[current.axis] = tower.at(-1)[current.axis] + o; }, offset);
  }
  async drop(offset = 0) {
    await this.lineUp(offset);
    await this.tapTower();
    return this.look();
  }
  async lose() {
    const now = await this.drop(130);
    expect(now.state).toBe('over');
    return now;
  }
  // Starts again on a first block of another size
  resize(w, d) {
    return this.page.evaluate(([w, d]) => { reset(); Object.assign(tower[0], { w, d }); spawn(); }, [w, d]);
  }
  setCoins(n) { return this.page.evaluate(n => { coins = n; save('stack-coins', n); render(); }, n); }
  setScore(n) { return this.page.evaluate(n => { score = n; render(); }, n); }

  // ---- Looking ----
  look() {
    return this.page.evaluate(() => structuredClone({
      state, score, combo, perfects, best, tower, current, pieces, rings, camera, zoom, menuOpen: menu.open,
      coins, owned, skin: skin.id, picked: picked.id,
      top: tower.at(-1),
    }));
  }
  // The browser reports a closed panel a moment later, so this waits for the change
  is(state) { return expect.poll(async () => (await this.look()).state).toBe(state); }
  async shows(id) {
    await expect(this.page.locator('main > .screen:visible')).toHaveCount(1);
    await expect(this.page.locator(`#${id}`)).toBeVisible();
  }
  saved(key) { return this.page.evaluate(k => localStorage.getItem(k), key); }
}
