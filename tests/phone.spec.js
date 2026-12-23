// Things the Android app adds: back button, background, vibration, sound, status bar, saved settings.
import { test, expect } from './game.js';

// A pretend phone. It writes down what the game asks for in window.phone
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const phone = window.phone = { listeners: {}, exits: 0, bars: [], buzzes: [], tones: 0, audio: 'none' };
    window.Capacitor = { Plugins: {
      App: {
        addListener: (name, run) => { (phone.listeners[name] ||= []).push(run); },
        exitApp: () => { phone.exits++; },
      },
      SystemBars: { setStyle: ({ style }) => { phone.bars.push(style); } },
    } };
    Object.defineProperty(navigator, 'vibrate', { value: ms => { phone.buzzes.push(ms); return true; } });
    window.AudioContext = class {
      currentTime = 0;
      get state() { return phone.audio; }
      constructor() { phone.audio = 'running'; }
      resume() { phone.audio = 'running'; return Promise.resolve(); }
      suspend() { phone.audio = 'suspended'; return Promise.resolve(); }
      createOscillator() {
        phone.tones++;
        return { frequency: {}, connect: to => to, start() {}, stop() {} };
      }
      createGain() {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: to => to };
      }
    };
    phone.send = name => {
      if (!phone.listeners[name]) throw new Error(`The game does not listen to "${name}"`);
      for (const run of phone.listeners[name]) run({ canGoBack: false });
    };
    phone.hide = (hidden = true) => {
      Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
      Object.defineProperty(document, 'visibilityState', { value: hidden ? 'hidden' : 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    phone.leave = how => how === 'pause' ? phone.send('pause') : phone.hide();
  });
});

const phone = game => game.page.evaluate(() => {
  const { exits, bars, buzzes, tones, audio } = window.phone;
  return { exits, bars, buzzes, tones, audio };
});
const back = game => game.page.evaluate(() => window.phone.send('backButton'));

async function staysPaused(game) {
  const before = await game.look();
  expect(before).toMatchObject({ state: 'paused', menuOpen: true });
  await expect(game.page.locator('#menuTitle')).toHaveText('Paused');
  await expect(game.page.locator('#restart')).toBeVisible();
  await game.wait(5000);
  expect(await game.look()).toEqual(before);
}

// ---- Back button ----
test('back pauses while playing, and resumes from the pause panel', async ({ game }) => {
  await game.play();
  await game.drop(0);
  await back(game);
  await staysPaused(game);
  await back(game);
  await game.is('play');
  expect(await game.look()).toMatchObject({ score: 1, menuOpen: false });
  expect((await phone(game)).exits).toBe(0);
});

test('back closes Settings and stays on Home, and leaves the app from Home', async ({ game }) => {
  await game.open();
  await game.tap('settings');
  await back(game);
  await expect(game.page.locator('#menu')).toBeHidden();
  await game.shows('home');
  await game.is('home');
  expect((await phone(game)).exits).toBe(0);
  await back(game);
  expect((await phone(game)).exits).toBe(1);
});

test('back goes Home from game over, and does not leave the app', async ({ game }) => {
  await game.play();
  await game.lose();
  await back(game);
  await game.shows('home');
  await game.is('home');
  expect((await phone(game)).exits).toBe(0);
});

test('a second quick back press does not lose the run', async ({ game }) => {
  await game.play();
  await game.drop(0);
  await back(game);
  await game.page.evaluate(async () => {
    const closed = new Promise(done => menu.addEventListener('close', done, { once: true }));
    window.phone.send('backButton');
    window.phone.send('backButton');
    await closed;
  });
  const now = await game.look();
  expect(now.score).toBe(1);
  expect(now.menuOpen, 'the panel is open exactly when the game is paused').toBe(now.state === 'paused');
  expect((await phone(game)).exits).toBe(0);
});

// ---- Leaving the app ----
for (const how of ['pause', 'visibilitychange']) {
  test.describe(`leaving the app (${how})`, () => {
    const leave = game => game.page.evaluate(h => window.phone.leave(h), how);

    test('pauses the game and stops sound', async ({ game }) => {
      await game.play();
      await game.drop(0);
      expect((await phone(game)).audio).toBe('running');
      await leave(game);
      await staysPaused(game);
      expect((await phone(game)).audio).toBe('suspended');
      // Coming back does not start the game by itself, and sound works again
      await game.page.evaluate(() => window.phone.hide(false));
      await staysPaused(game);
      await game.tap('resume');
      await game.is('play');
      await game.drop(0);
      expect((await phone(game)).audio).toBe('running');
    });

    test('changes nothing on Home, in Settings, when paused, or after losing', async ({ game }) => {
      const unchanged = async () => {
        const before = await game.look();
        await leave(game);
        expect(await game.look()).toEqual(before);
      };
      await game.open();
      await unchanged();
      await game.tap('settings');
      await unchanged();
      await game.tap('resume');
      await game.tap('play');
      await game.tap('pause');
      await unchanged();
      await game.tap('resume');
      await game.is('play');
      await game.lose();
      await unchanged();
    });

    for (const button of ['resume', 'restart']) {
      test(`right after ${button} still pauses`, async ({ game }) => {
        await game.play();
        await game.drop(0);
        await game.tap('pause');
        // One step, so the app is left before the browser reports that the panel closed
        await game.page.evaluate(async ([id, h]) => {
          const closed = new Promise(done => menu.addEventListener('close', done, { once: true }));
          document.getElementById(id).click();
          window.phone.leave(h);
          await closed;
        }, [button, how]);
        await staysPaused(game);
        expect((await game.look()).score).toBe(button === 'resume' ? 1 : 0);
        await game.tap('resume');
        await game.is('play');
      });
    }
  });
}

// ---- Vibration and sound ----
test('the phone vibrates on perfect and lost drops', async ({ game }) => {
  await game.play();
  await game.drop(0);
  expect((await phone(game)).buzzes).toEqual([15]);
  await game.drop(20);
  expect((await phone(game)).buzzes).toEqual([15]);
  await game.lose();
  expect((await phone(game)).buzzes).toEqual([15, 120]);
});

test('with vibration off the phone never vibrates, and on again it does', async ({ game }) => {
  await game.open();
  await game.tap('settings');
  await game.tap('vibration');
  await expect(game.page.locator('#vibration')).toHaveAttribute('aria-checked', 'false');
  await game.tap('resume');
  await game.tap('play');
  await game.drop(0);
  await game.drop(20);
  await game.lose();
  await game.wait(450);
  await game.tap('overHome');
  expect((await phone(game)).buzzes).toEqual([]);
  expect((await phone(game)).tones, 'sound still works').toBeGreaterThan(0);

  await game.tap('settings');
  await game.tap('vibration');
  await expect(game.page.locator('#vibration')).toHaveAttribute('aria-checked', 'true');
  expect((await phone(game)).buzzes).toEqual([30]);
});

test('with sound off there is no sound at all, and on again there is', async ({ game }) => {
  await game.open();
  await game.tap('settings');
  await game.tap('sound');
  await expect(game.page.locator('#sound')).toHaveAttribute('aria-checked', 'false');
  await game.tap('resume');
  await game.tap('play');
  await game.drop(0);
  await game.drop(20);
  await game.lose();
  expect(await phone(game)).toMatchObject({ tones: 0, buzzes: [15, 120] });

  await game.wait(450);
  await game.tap('overHome');
  await game.tap('settings');
  await game.tap('sound');
  expect((await phone(game)).tones).toBe(1);
  await game.tap('resume');
  await game.tap('play');                    // start, perfect, sliced and lost each have a sound
  await game.drop(0);
  await game.drop(20);
  await game.lose();
  expect((await phone(game)).tones).toBe(5);
});

// ---- Status bar ----
test('status bar icons are dark by day and light by night', async ({ game }) => {
  await game.play();
  await game.setScore(28);
  await game.drop(0);
  expect(await game.look()).toMatchObject({ score: 29 });
  expect((await phone(game)).bars.filter(s => s !== 'LIGHT')).toEqual([]);
  await game.drop(0);
  expect((await phone(game)).bars.at(-1)).toBe('DARK');
  await game.tap('pause');
  await game.tap('quit');
  await game.is('home');
  expect((await phone(game)).bars.at(-1)).toBe('LIGHT');
});

// ---- Saved on the phone ----
test('best score, sound and vibration survive a reload', async ({ game }) => {
  await game.play();
  await game.drop(0);
  await game.drop(0);
  await game.lose();
  await game.wait(450);
  await game.tap('overHome');
  await game.tap('settings');
  await game.tap('sound');
  await game.tap('vibration');
  await game.page.reload();

  await expect(game.page.locator('#homeNote')).toHaveText('Best 2');
  await game.tap('settings');
  await expect(game.page.locator('#sound')).toHaveAttribute('aria-checked', 'false');
  await expect(game.page.locator('#vibration')).toHaveAttribute('aria-checked', 'false');
  await game.tap('resume');
  await game.tap('play');
  await expect(game.page.locator('#hudBest')).toHaveText('Best 2');
  await game.drop(0);
  await game.lose();
  await expect(game.page.locator('#overTitle')).toHaveText('Game over');
  expect(await phone(game)).toMatchObject({ tones: 0, buzzes: [] });
  await game.wait(450);
  await game.tap('overHome');
  await game.tap('settings');
  await game.tap('sound');
  await game.tap('vibration');
  await game.page.reload();
  await game.tap('settings');
  await expect(game.page.locator('#sound')).toHaveAttribute('aria-checked', 'true');
  await expect(game.page.locator('#vibration')).toHaveAttribute('aria-checked', 'true');
});
