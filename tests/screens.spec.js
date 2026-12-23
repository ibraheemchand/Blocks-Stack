// Every button, pausing, and the keyboard.
import { test, expect, SIZES } from './game.js';

test('the whole way through: play, pause, resume, restart, quit, lose, play again, home', async ({ game }) => {
  const { page } = game;
  await game.open();
  await game.shows('home');
  await expect(page.locator('#homeNote')).toHaveText('Tap to drop each block on the tower');

  await game.tap('play');
  await game.shows('hud');
  await game.drop(0);
  await expect(page.locator('#score')).toHaveText('1');

  await game.tap('pause');
  await expect(page.locator('#menuTitle')).toHaveText('Paused');
  await expect(page.locator('#resume')).toHaveText('Resume');
  await game.is('paused');

  await game.tap('resume');
  await expect(page.locator('#menu')).toBeHidden();
  await game.is('play');
  expect(await game.look()).toMatchObject({ score: 1, menuOpen: false });

  await game.tap('pause');
  await game.tap('restart');
  await expect(page.locator('#menu')).toBeHidden();
  await game.shows('hud');
  expect(await game.look()).toMatchObject({ state: 'play', score: 0, combo: 0, tower: [{ level: 0 }] });

  await game.tap('pause');
  await game.tap('quit');
  await expect(page.locator('#menu')).toBeHidden();
  await game.shows('home');
  expect(await game.look()).toMatchObject({ state: 'home', score: 0, current: null });

  await game.tap('play');
  await game.lose();
  await game.shows('over');
  await game.wait(450);
  await game.tap('again');
  await game.shows('hud');
  expect(await game.look()).toMatchObject({ state: 'play', score: 0 });

  await game.lose();
  await game.wait(450);
  await game.tap('overHome');
  await game.shows('home');
  await game.is('home');
});

test('Settings opens from Home without the game buttons, and Done closes it', async ({ game }) => {
  await game.open();
  await game.tap('settings');
  await expect(game.page.locator('#menuTitle')).toHaveText('Settings');
  await expect(game.page.locator('#resume')).toHaveText('Done');
  await expect(game.page.locator('#restart')).toBeHidden();
  await expect(game.page.locator('#quit')).toBeHidden();
  await game.tap('resume');
  await expect(game.page.locator('#menu')).toBeHidden();
  await game.shows('home');
  await game.is('home');
});

test('nothing moves while paused, and nothing jumps after resuming', async ({ game }) => {
  await game.play();
  await game.drop(20);                       // a falling piece
  await game.drop(0);                        // and a white ring
  await game.wait(100);
  await game.tap('pause');
  const before = await game.look();
  expect(before.pieces).toHaveLength(1);
  expect(before.rings).toHaveLength(1);

  await game.wait(5000);
  expect(await game.look()).toEqual(before);
  await game.tapAt(5, 635);                  // beside the panel
  expect(await game.look()).toEqual(before);

  await game.tap('resume');
  await game.is('play');
  await game.wait(16);
  const { axis } = before.current;
  const moved = (await game.look()).current[axis] - before.current[axis];
  expect(moved).toBeGreaterThan(0);
  expect(moved).toBeLessThan(137 * 0.034);   // one frame
});

for (const size of SIZES) {
  test.describe(`${size.width}x${size.height}`, () => {
    test.use({ viewport: size });

    test('tapping a button never also drops a block', async ({ game }) => {
      // The middle of the button and a place near each corner
      const places = [[0.5, 0.5], [0.08, 0.15], [0.92, 0.15], [0.08, 0.85], [0.92, 0.85]];
      const press = async (id, [fx, fy]) => {
        const b = await game.box(id);
        await game.tapAt(b.x + b.width * fx, b.y + b.height * fy);
      };
      const fresh = { state: 'play', score: 0, tower: [{ level: 0 }], pieces: [], current: { level: 1, x: -145 } };
      await game.open();
      for (const place of places) {
        await press('settings', place);
        for (const id of ['sound', 'vibration', 'resume']) await press(id, place);
        await expect(game.page.locator('#menu')).toBeHidden();
        await press('play', place);
        expect(await game.look()).toMatchObject(fresh);

        await game.drop(0);
        await game.lineUp(20);               // a drop here would change the tower
        const before = await game.look();
        const same = { score: 1, tower: before.tower, pieces: [], current: before.current };
        await press('pause', place);
        expect(await game.look()).toMatchObject({ ...same, state: 'paused', menuOpen: true });
        for (const id of ['sound', 'vibration', 'resume']) {
          await press(id, place);
          expect(await game.look()).toMatchObject(same);
        }
        await game.is('play');
        expect(await game.look()).toMatchObject(same);

        await press('pause', place);
        await press('restart', place);
        expect(await game.look()).toMatchObject(fresh);
        await game.lose();
        await game.wait(450);
        await press('again', place);
        expect(await game.look()).toMatchObject(fresh);
        await game.lose();
        await game.wait(450);
        await press('overHome', place);
        const home = await game.look();
        expect(home).toMatchObject({ state: 'home', score: 0, current: null, pieces: [] });
        expect(home.tower).toHaveLength(6);  // the sample tower
        await press('play', place);
        await press('pause', place);
        await press('quit', place);
        expect(await game.look()).toMatchObject({ state: 'home', score: 0, tower: home.tower });
      }
    });

    test('a tap anywhere away from the Pause button drops exactly one block', async ({ game }) => {
      await game.play();
      const { width, height } = size;
      const pause = await game.box('pause'), number = await game.box('score');
      const places = [
        [3, height / 2], [width - 3, height / 2], [width / 2, height - 3], [width / 2, 3],
        [number.x + number.width / 2, number.y + number.height / 2], [pause.x - 30, pause.y + 20],
      ];
      for (const [i, [x, y]] of places.entries()) {
        await game.lineUp(0);
        await game.tapAt(x, y);
        expect(await game.look(), `tap at ${x},${y}`).toMatchObject({ state: 'play', score: i + 1 });
      }
    });

    for (const [id, name, next] of [['again', 'Play again', 'play'], ['overHome', 'Home', 'home']]) {
      test(`${name} ignores taps for 450 ms after losing`, async ({ game }) => {
        await game.play();
        await game.lose();
        const lost = await game.look();
        await game.tap(id);
        expect(await game.look()).toEqual(lost);
        await game.wait(449);
        await game.tap(id);
        expect((await game.look()).state).toBe('over');
        await game.shows('over');
        await game.wait(1);
        await game.tap(id);
        expect((await game.look()).state).toBe(next);
      });

      test(`a losing tap exactly where ${name} appears does nothing more`, async ({ game }) => {
        await game.play();
        await game.lose();
        const b = await game.box(id);
        await game.wait(450);
        await game.tap('again');
        await game.lineUp(130);
        await game.tapAt(b.x + b.width / 2, b.y + b.height / 2);
        expect((await game.look()).state).toBe('over');
      });
    }
  });
}

test('Space and Enter start and drop, and Escape pauses and resumes', async ({ game }) => {
  const { keyboard } = game.page;
  await game.open();
  await keyboard.press('Space');
  expect(await game.look()).toMatchObject({ state: 'play', score: 0 });
  for (const [i, key] of ['Space', 'Enter'].entries()) {
    await game.lineUp(0);
    await keyboard.press(key);
    expect((await game.look()).score).toBe(i + 1);
  }
  await keyboard.press('Escape');
  await game.is('paused');
  await keyboard.press('Escape');
  await game.is('play');
  expect(await game.look()).toMatchObject({ score: 2, menuOpen: false });

  await game.lineUp(130);
  await keyboard.press('Space');
  await game.wait(449);
  await keyboard.press('Space');
  expect((await game.look()).state).toBe('over');
  await game.wait(1);
  await keyboard.press('Space');
  expect(await game.look()).toMatchObject({ state: 'play', score: 0 });
});

for (const key of ['Space', 'Enter']) {
  test(`${key} drops a block after using the Pause and Resume buttons`, async ({ game }) => {
    await game.play();
    await game.tap('pause');
    await game.tap('resume');
    await game.is('play');
    await game.lineUp(0);
    await game.page.keyboard.press(key);
    expect(await game.look()).toMatchObject({ state: 'play', score: 1, menuOpen: false });
  });

  test(`${key} in the moment the pause panel closes does not lose the run`, async ({ game }) => {
    await game.play();
    await game.drop(0);
    await game.drop(20);
    await game.page.keyboard.press('Escape');
    await game.is('paused');
    const before = await game.look();
    // One step, so the key arrives after the panel closes but before the browser reports it
    await game.page.evaluate(async code => {
      const closed = new Promise(done => menu.addEventListener('close', done, { once: true }));
      document.getElementById('resume').click();
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
      await closed;
    }, key);
    expect(await game.look()).toEqual({ ...before, state: 'play', menuOpen: false });
  });
}
