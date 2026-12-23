// Coins, and the Skins screen where they are spent.
import { test, expect, SIZES } from './game.js';

const text = (game, id) => expect(game.page.locator(`#${id}`));
const reopen = async game => { await game.page.reload(); return game.look(); };

test('a new player has no coins and the free Classic skin', async ({ game }) => {
  await game.open();
  expect(await game.look()).toMatchObject({ coins: 0, owned: ['classic'], skin: 'classic' });
});

test('only perfect drops earn a coin, and every screen shows it', async ({ game }) => {
  const { page } = game;
  await game.play();
  await game.drop(0);
  expect((await game.look()).coins).toBe(1);
  await game.drop(20);
  expect((await game.look()).coins).toBe(1);
  await game.drop(4);
  await expect(page.locator('#hud .coin-count')).toHaveText('2');
  await game.lose();
  await text(game, 'overCoins').toHaveText('2');
  await game.wait(450);
  await game.tap('overHome');
  await expect(page.locator('#home .coin-count')).toHaveText('2');
  await game.tap('play');
  expect((await game.look()).coins, 'a new run keeps the coins').toBe(2);
});

test('coins survive quitting a run and closing the app', async ({ game }) => {
  await game.play();
  await game.drop(0);
  expect((await reopen(game)).coins).toBe(1);
  await game.tap('play');
  await game.drop(0);
  await game.tap('pause');
  await game.tap('quit');
  expect((await reopen(game)).coins).toBe(2);
});

test('there are 6 different skins, and only Classic is free', async ({ game }) => {
  await game.open();
  const skins = await game.page.evaluate(() => SKINS.map(({ id, price, colors }) => ({ id, price, colors })));
  expect(skins).toHaveLength(6);
  expect(new Set(skins.map(s => s.id)).size).toBe(6);
  expect(new Set(skins.map(s => s.colors.join())).size).toBe(6);
  expect(skins.filter(s => s.price === 0).map(s => s.id)).toEqual(['classic']);
  for (const s of skins) for (const c of s.colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
});

test('a skin costs its exact price, and changes the blocks', async ({ game }) => {
  await game.open();
  const before = await game.page.evaluate(() => blockColors(1));
  await game.setCoins(19);
  await game.tap('openSkins');
  await game.shows('skins');
  await text(game, 'skinAction').toHaveText('In use');
  await text(game, 'skinAction').toBeDisabled();

  await game.tap('skin-candy');
  await text(game, 'skinAction').toHaveText('1 more coin needed');
  await text(game, 'skinAction').toBeDisabled();
  await game.page.evaluate(() => useSkin());            // even if something gets past the button
  expect(await game.look()).toMatchObject({ coins: 19, owned: ['classic'], skin: 'classic' });

  await game.setCoins(20);
  await text(game, 'skinAction').toHaveText('Unlock for 20 coins');
  expect(await game.look(), 'picking a skin spends nothing').toMatchObject({ coins: 20, skin: 'classic', picked: 'candy' });
  await game.tap('skinAction');
  expect(await game.look()).toMatchObject({ coins: 0, owned: ['classic', 'candy'], skin: 'candy' });
  await text(game, 'skinAction').toHaveText('In use');
  await text(game, 'skinAction').toBeDisabled();
  expect(await game.page.evaluate(() => blockColors(1))).not.toEqual(before);
});

test('an unlocked skin is free to use again, and is remembered', async ({ game }) => {
  await game.open();
  await game.setCoins(50);
  await game.tap('openSkins');
  await game.tap('skin-ocean');
  await game.tap('skinAction');
  await game.tap('skin-classic');
  await text(game, 'skinAction').toHaveText('Use this skin');
  await game.tap('skinAction');
  expect(await game.look()).toMatchObject({ coins: 10, skin: 'classic' });
  await game.tap('skin-ocean');
  await game.tap('skinAction');
  const now = { coins: 10, owned: ['classic', 'ocean'], skin: 'ocean' };
  expect(await game.look()).toMatchObject(now);
  expect(await reopen(game)).toMatchObject(now);
});

test('leaving the screen without confirming changes nothing', async ({ game }) => {
  await game.open();
  await game.setCoins(500);
  await game.tap('openSkins');
  await game.tap('skin-gold');
  await game.tap('skinsBack');
  await game.shows('home');
  expect(await game.look()).toMatchObject({ state: 'home', coins: 500, owned: ['classic'], skin: 'classic' });
  await game.tap('openSkins');
  expect((await game.look()).picked).toBe('classic');
});

test('damaged saved data never breaks the game or gives a free skin', async ({ game }) => {
  await game.open();
  for (const [coins, skins, skin] of [['abc', 'nope,,', 'nope'], ['-5', '', 'gold'], ['', 'classic', '']]) {
    await game.page.evaluate(values => ['stack-coins', 'stack-skins', 'stack-skin']
      .forEach((key, i) => localStorage.setItem(key, values[i])), [coins, skins, skin]);
    expect(await reopen(game)).toMatchObject({ coins: 0, owned: ['classic'], skin: 'classic' });
  }
});

test('players of version 1.0 keep their best score', async ({ game }) => {
  await game.open();
  await game.page.evaluate(() => localStorage.setItem('stack-best', '42'));
  expect(await reopen(game)).toMatchObject({ best: 42, coins: 0, skin: 'classic' });
});

test('the keyboard and the Android back button work on the Skins screen', async ({ game, page }) => {
  await page.addInitScript(() => {
    window.Capacitor = { Plugins: { App: {
      addListener: (name, run) => { window[`on_${name}`] = run; },
      exitApp: () => { window.exited = true; },
    } } };
  });
  await game.open();
  await game.tap('openSkins');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Space');
  await game.shows('skins');
  await page.keyboard.press('Escape');
  await game.shows('home');

  await game.tap('openSkins');
  await page.evaluate(() => window.on_pause());         // going to the background opens nothing
  expect(await game.look()).toMatchObject({ state: 'skins', menuOpen: false });
  await page.evaluate(() => window.on_backButton());
  await game.shows('home');
  expect(await page.evaluate(() => window.exited)).toBeUndefined();
});

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });
    test('the Skins screen fits without scrolling', async ({ game }) => {
      await game.open();
      await game.tap('openSkins');
      expect(await game.page.evaluate(() => $('skins').scrollHeight <= $('skins').clientHeight)).toBe(true);
    });
  });
}

test('the coin counter on Home is clear of the sample tower', async ({ game }) => {
  await game.open();
  await game.setCoins(99999);
  const counter = await game.page.locator('#home .coins').boundingBox();
  const towerTop = await game.page.evaluate(() => { const b = tower.at(-1); return project(b.x - b.w / 2, (b.level + 1) * BLOCK_H, b.z - b.d / 2)[1]; });
  expect(counter.y + counter.height).toBeLessThan(towerTop);
});

test('sideways in a browser, the Skins screen can scroll to its button', async ({ game, page }) => {
  await page.setViewportSize({ width: 640, height: 300 });
  await game.open();
  await game.tap('openSkins');
  await page.locator('#skinAction').scrollIntoViewIfNeeded();
  await expect(page.locator('#skinAction')).toBeInViewport({ ratio: 1 });
});
