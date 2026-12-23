// Every screen fits: nothing cut off, nothing on top of something else, nothing under the notch.
import { test, expect, SIZES } from './game.js';

const NONE = { top: 0, bottom: 0, left: 0, right: 0 };
const NOTCH = { top: 48, bottom: 34, left: 0, right: 0 };
const SIDES = { top: 48, bottom: 34, left: 30, right: 30 };

async function setInsets(page, insets) {
  const cdp = await page.context().newCDPSession(page);
  const { top, bottom, left, right } = insets;
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {
    top, topMax: top, bottom, bottomMax: bottom, left, leftMax: left, right, rightMax: right,
  } });
  // Make sure the page really sees the pretend notch
  await expect.poll(() => page.evaluate(() => {
    const el = document.createElement('div');
    el.style.cssText = ['top', 'bottom', 'left', 'right'].map(s => `padding-${s}: env(safe-area-inset-${s})`).join(';');
    document.body.append(el);
    const s = getComputedStyle(el);
    const seen = { top: s.paddingTop, bottom: s.paddingBottom, left: s.paddingLeft, right: s.paddingRight };
    el.remove();
    return Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, parseFloat(v)]));
  })).toEqual(insets);
}

// Returns a list of problems in plain words
const findProblems = (page, insets) => page.evaluate(insets => {
  const problems = [], edge = 0.5;
  const root = menu.open ? menu : document.querySelector('main');
  const union = rects => {
    const all = [...rects].filter(r => r.width && r.height);
    return all.length && {
      left: Math.min(...all.map(r => r.left)), right: Math.max(...all.map(r => r.right)),
      top: Math.min(...all.map(r => r.top)), bottom: Math.max(...all.map(r => r.bottom)),
    };
  };
  const items = [];
  for (const el of root.querySelectorAll('button, #callout, svg')) {
    const box = el.checkVisibility() && getComputedStyle(el).opacity !== '0' && union([el.getBoundingClientRect()]);
    if (box) items.push({ name: `#${el.id || el.tagName}`, node: el, box });
  }
  // The letters themselves, without the empty space that every font keeps above and below them
  const pen = document.createElement('canvas').getContext('2d');
  const letters = (rect, text, el) => {
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(el);
    pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
    const m = pen.measureText(text), baseline = rect.top + m.fontBoundingBoxAscent;
    return {
      left: rect.left, right: rect.right, width: rect.width, height: rect.height,
      top: baseline - m.actualBoundingBoxAscent, bottom: baseline + m.actualBoundingBoxDescent,
    };
  };
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode, el = node.parentElement;
    if (!node.data.trim() || !el.checkVisibility() || getComputedStyle(el).opacity === '0') continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = union([...range.getClientRects()].map(r => letters(r, node.data.trim(), el)));
    if (box) items.push({ name: `"${node.data.trim()}"`, node, box });
  }

  const within = (a, b) => a.left >= b.left - edge && a.right <= b.right + edge && a.top >= b.top - edge && a.bottom <= b.bottom + edge;
  const safe = { left: insets.left, top: insets.top, right: innerWidth - insets.right, bottom: innerHeight - insets.bottom };
  for (const { name, node, box } of items) {
    // The coloured edge under a button belongs to the button
    const drawn = node.matches?.('.btn') ? { ...box, bottom: box.bottom + (node.matches('.primary') ? 6 : 5) } : box;
    if (!within(drawn, safe)) problems.push(`${name} is outside the safe area: ${JSON.stringify(drawn)}`);
    if (node.matches?.('button')) {
      const w = box.right - box.left, h = box.bottom - box.top;
      if (w < 44 || h < 44) problems.push(`${name} is too small to tap`);
      if (node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight) problems.push(`${name} has text that does not fit`);
      for (const [fx, fy] of [[0.5, 0.5], [0.5, 0.05], [0.5, 0.95], [0.03, 0.5], [0.97, 0.5]]) {
        if (!node.contains(document.elementFromPoint(box.left + w * fx, box.top + h * fy))) problems.push(`${name} is covered at ${fx},${fy}`);
      }
    }
  }
  for (const [i, a] of items.entries()) for (const b of items.slice(i + 1)) {
    const inner = a.node.contains(b.node) ? b : b.node.contains(a.node) ? a : null;
    if (inner) {
      if (!within(inner.box, (inner === a ? b : a).box)) problems.push(`${a.name} and ${b.name}: the text sticks out`);
    } else if (a.box.left < b.box.right - edge && b.box.left < a.box.right - edge && a.box.top < b.box.bottom - edge && b.box.top < a.box.bottom - edge) {
      problems.push(`${a.name} and ${b.name} overlap`);
    }
  }
  if (menu.open) {
    const r = menu.getBoundingClientRect();
    // Its white side edges may touch a side edge of the phone. Its text and buttons are checked above
    if (!within(r, { ...safe, left: 0, right: innerWidth })) problems.push('the panel is outside the safe area');
    if (menu.scrollHeight > menu.clientHeight || menu.scrollWidth > menu.clientWidth) problems.push('the panel has to scroll');
  }
  const doc = document.scrollingElement;
  if (doc.scrollWidth > innerWidth || doc.scrollHeight > innerHeight) problems.push('the page can scroll');
  if (items.length < 3) problems.push('too few things on the screen');
  return problems;
}, insets);

// The message fades in and out in real time. Hold it where it is fully visible
const holdCallout = (game, text) => game.page.evaluate(text => {
  if (text) callout(text);
  const [fade] = $('callout').getAnimations();
  fade.pause();
  fade.currentTime = 500;
}, text);

const setBest = (game, n) => game.page.evaluate(n => { best = n; render(); }, n);

// Each step starts where the one before stopped
const SCREENS = [
  ['home', game => game.open()],
  ['home-best', game => setBest(game, 9999)],
  ['skins-in-use', async game => { await game.setCoins(0); await game.tap('openSkins'); }],
  ['skins-locked', game => game.tap('skin-gold')],
  ['skins-can-unlock', game => game.setCoins(99999)],
  ['skins-unlocked', async game => { await game.tap('skinAction'); await game.tap('skin-classic'); }],
  ['home-coins', async game => { await game.tap('skinsBack'); await game.setCoins(99999); }],
  ['settings', game => game.tap('settings')],
  ['playing', async game => { await game.tap('resume'); await setBest(game, 0); await game.tap('play'); }],
  ['callout', async game => { await game.drop(0); await holdCallout(game); }],
  ['long', async game => { await setBest(game, 9999); await game.setScore(9999); await holdCallout(game, 'Perfect ×9999, block grows'); }],
  ['paused', game => game.tap('pause')],
  ['over', async game => { await game.tap('restart'); await game.lose(); }],
  ['new-best', async game => {
    await game.wait(450);
    await game.tap('again');
    await setBest(game, 9998);
    await game.setScore(9999);
    await game.page.evaluate(() => { perfects = 9999; });
    await game.lose();
    await expect(game.page.locator('#overTitle')).toHaveText('New best!');
  }],
];

for (const size of SIZES) {
  for (const [name, insets] of [['no notch', NONE], ['notch and gesture bar', NOTCH], ['notch and side edges', SIDES]]) {
    test.describe(`${size.width}x${size.height}, ${name}`, () => {
      test.use({ viewport: size });
      test('every screen fits', async ({ game }) => {
        await game.open();
        await setInsets(game.page, insets);
        for (const [screen, go] of SCREENS) {
          await go(game);
          await game.wait(16);
          expect.soft(await findProblems(game.page, insets), screen).toEqual([]);
        }
      });
    });
  }
}
