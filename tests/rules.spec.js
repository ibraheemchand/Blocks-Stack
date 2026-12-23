// The rules of the game. Expected numbers come from the original game, see docs/PLAN.md.
import { test, expect } from './game.js';

const AXES = [{ axis: 'x', size: 'w', other: 'd' }, { axis: 'z', size: 'd', other: 'w' }];

// The first block slides along x and the second along z
async function playOn(game, axis) {
  await game.play();
  if (axis === 'z') await game.drop(0);
  const now = await game.look();
  expect(now.current.axis).toBe(axis);
  return now;
}

test('the balance numbers are the original ones', async ({ game }) => {
  await game.open();
  expect(await game.page.evaluate(() => ({
    BASE_SIZE, BLOCK_H, START_SPEED, SPEED_GAIN, MAX_SPEED, TRAVEL, PERFECT, COMBO_TO_GROW, GROW,
    BLOCK_COLORS, LEVELS_PER_COLOR, SKIES,
  }))).toEqual({
    BASE_SIZE: 100, BLOCK_H: 24, START_SPEED: 130, SPEED_GAIN: 3.5, MAX_SPEED: 330,
    TRAVEL: 145, PERFECT: 4, COMBO_TO_GROW: 3, GROW: 8,
    BLOCK_COLORS: ['#ee5a43', '#f58a3c', '#f4bd3f', '#48b286', '#2797ae', '#4b6fd1', '#d65f92'],
    LEVELS_PER_COLOR: 6,
    SKIES: [
      { from: 0, color: '#bfe5f5', ink: '#13284a', cloud: '#ffffff' },
      { from: 15, color: '#ffc3a0', ink: '#13284a', cloud: '#ffe3d1' },
      { from: 30, color: '#182c52', ink: '#ffffff', cloud: '#2b4270' },
    ],
  });
});

test('a new game starts with one 100 x 100 block and a block at the edge', async ({ game }) => {
  await game.play();
  const now = await game.look();
  expect(now).toMatchObject({ score: 0, combo: 0, perfects: 0, pieces: [] });
  expect(now.tower).toEqual([{ x: 0, z: 0, w: 100, d: 100, level: 0 }]);
  expect(now.current).toMatchObject({ axis: 'x', x: -145, z: 0, w: 100, d: 100, level: 1 });
});

for (const { axis, size, other } of AXES) {
  for (const side of [1, -1]) {
    const name = `${axis}, ${side > 0 ? 'far' : 'near'} side`;

    test(`4 from the centre is perfect (${name})`, async ({ game }) => {
      const before = await playOn(game, axis);
      const now = await game.drop(4 * side);
      expect(now.score).toBe(before.score + 1);
      expect(now.combo).toBe(before.combo + 1);
      expect(now.perfects).toBe(before.perfects + 1);
      expect(now.top).toMatchObject({ x: 0, z: 0, w: 100, d: 100 });    // snapped, nothing cut
      expect(now.pieces).toEqual([]);
      await expect(game.page.locator('#callout')).toHaveText(axis === 'x' ? 'Perfect' : 'Perfect ×2');
    });

    test(`4.01 from the centre is sliced (${name})`, async ({ game }) => {
      const before = await playOn(game, axis);
      const now = await game.drop(4.01 * side);
      expect(now.score).toBe(before.score + 1);
      expect(now.combo).toBe(0);
      expect(now.perfects).toBe(before.perfects);
      expect(now.top[size]).toBeCloseTo(95.99, 6);
      expect(now.pieces).toHaveLength(1);
      expect(now.pieces[0][size]).toBeCloseTo(4.01, 6);
    });

    test(`only the overlapping part stays, the rest falls (${name})`, async ({ game }) => {
      const before = await playOn(game, axis);
      const now = await game.drop(30 * side);
      // The block below covers -50 to 50. The dropped one covered -20 to 80 (or the mirror of that)
      expect(now.top).toMatchObject({ [size]: 70, [other]: 100, [axis]: 15 * side, level: before.current.level });
      expect(now.top[axis === 'x' ? 'z' : 'x']).toBe(0);
      expect(now.pieces).toHaveLength(1);
      const piece = now.pieces[0];
      expect(piece).toMatchObject({ [size]: 30, [other]: 100, [axis]: 65 * side, y: before.current.level * 24 });
      // The next block has the new size and slides the other way
      expect(now.current).toMatchObject({ [size]: 70, [other]: 100, [axis]: 15 * side, axis: axis === 'x' ? 'z' : 'x' });

      await game.wait(160);
      const later = (await game.look()).pieces[0];
      expect(later.y).toBeLessThan(piece.y);
      expect(later[axis] * side, 'the piece moves away from the tower').toBeGreaterThan(65);
      await game.wait(4000);
      expect((await game.look()).pieces).toEqual([]);
    });

    test(`only just touching, with no overlap, is a miss (${name})`, async ({ game }) => {
      const before = await playOn(game, axis);
      const now = await game.drop(100 * side);
      expect(now).toMatchObject({ state: 'over', score: before.score, current: null });
      expect(now.tower).toEqual(before.tower);
      expect(now.pieces).toHaveLength(1);
      expect(now.pieces[0]).toMatchObject({ w: 100, d: 100, [axis]: 100 * side });   // the whole block falls
      await game.shows('over');
      await expect(game.page.locator('#overTitle')).toHaveText(before.score ? 'New best!' : 'Game over');
    });

    test(`the smallest overlap still counts (${name})`, async ({ game }) => {
      const before = await playOn(game, axis);
      const now = await game.drop(99.5 * side);
      expect(now).toMatchObject({ state: 'play', score: before.score + 1 });
      expect(now.top[size]).toBeCloseTo(0.5, 6);
    });
  }
}

test('the centre is the centre of the block below, not of the screen', async ({ game }) => {
  await game.play();
  await game.drop(30);                       // the tower now leans to x = 15
  await game.drop(0);
  const now = await game.drop(-4);           // x = 11
  expect(now.combo).toBe(2);
  expect(now.top).toMatchObject({ x: 15, w: 70 });
});

test('a tiny block that does not touch is a miss, even within 4', async ({ game }) => {
  await game.play();
  await game.resize(3, 100);
  expect(await game.drop(2)).toMatchObject({ state: 'play', combo: 1, top: { w: 3 } });
  await game.resize(3, 100);
  expect(await game.drop(3)).toMatchObject({ state: 'over', score: 0 });
});

test('from the third perfect drop in a row the played side grows by 8, up to 100', async ({ game }) => {
  await game.play();
  await game.resize(80, 80);
  const callout = game.page.locator('#callout');
  const steps = [
    // width, depth, message
    [80, 80, 'Perfect'],
    [80, 80, 'Perfect ×2'],
    [88, 80, 'Perfect ×3, block grows'],
    [88, 88, 'Perfect ×4, block grows'],     // the fourth plays the other side
    [96, 88, 'Perfect ×5, block grows'],
    [96, 96, 'Perfect ×6, block grows'],
    [100, 96, 'Perfect ×7, block grows'],    // 96 + 8 stops at 100
    [100, 100, 'Perfect ×8, block grows'],
    [100, 100, 'Perfect ×9'],
    [100, 100, 'Perfect ×10'],
  ];
  for (const [i, [w, d, message]] of steps.entries()) {
    const now = await game.drop(i % 2 ? 3 : -3);
    expect(now.top, `drop ${i + 1}`).toMatchObject({ w, d, x: 0, z: 0 });
    expect(now.current, 'the next block is as big').toMatchObject({ w, d });
    await expect(callout).toHaveText(message);
  }
});

test('a sliced drop sets the perfect streak back to zero', async ({ game }) => {
  await game.play();
  await game.resize(80, 80);
  await game.drop(0);
  expect((await game.drop(0)).combo).toBe(2);
  expect(await game.drop(10)).toMatchObject({ combo: 0, top: { w: 70, d: 80 } });
  expect(await game.drop(0)).toMatchObject({ combo: 1, top: { w: 70, d: 80 } });
  expect(await game.drop(0)).toMatchObject({ combo: 2, top: { w: 70, d: 80 } });
  expect(await game.drop(0)).toMatchObject({ combo: 3, perfects: 5, score: 6, top: { w: 70, d: 88 } });
});

test('a new game starts with no streak', async ({ game }) => {
  await game.play();
  await game.drop(0);
  await game.drop(0);
  await game.lose();
  await game.wait(450);
  await game.tap('again');
  expect(await game.look()).toMatchObject({ state: 'play', combo: 0, perfects: 0, score: 0 });
});

test('blocks get 3.5 faster per point, but never faster than 330', async ({ game }) => {
  await game.play();
  await game.wait(16);                       // the first picture is drawn
  for (const [score, speed] of [[0, 130], [1, 133.5], [10, 165], [57, 329.5], [58, 330], [500, 330]]) {
    await game.setScore(score);
    await game.lineUp(-100);
    const from = (await game.look()).current.x;
    await game.wait(160);
    expect(((await game.look()).current.x - from) / 0.16, `speed at ${score}`).toBeCloseTo(speed, 3);
  }
});

test('blocks turn around at 145 on both sides', async ({ game }) => {
  await game.play();
  for (const [axis, side] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) {
    if ((await game.look()).current.axis !== axis) await game.drop(0);
    await game.page.evaluate(([a, s]) => { current[a] = 144.9 * s; current.dir = s; }, [axis, side]);
    await game.wait(16);
    expect((await game.look()).current[axis]).toBe(145 * side);
    await game.wait(16);
    const back = (await game.look()).current[axis] * side;
    expect(back).toBeLessThan(145);
    expect(back).toBeGreaterThan(140);
  }
});

test('the sky changes at 15 and at 30', async ({ game }) => {
  await game.play();
  const look = async () => {
    await game.wait(6000);
    return game.page.evaluate(() => [
      [...ctx.getImageData(4, 4, 1, 1).data.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join(''),
      getComputedStyle(document.getElementById('score')).color,
    ]);
  };
  const navy = 'rgb(19, 40, 74)', white = 'rgb(255, 255, 255)';
  expect(await look()).toEqual(['bfe5f5', navy]);
  for (const [before, after, color] of [[13, 'bfe5f5', navy], [14, 'ffc3a0', navy], [28, 'ffc3a0', navy], [29, '182c52', white]]) {
    await game.setScore(before);
    expect((await game.drop(0)).score).toBe(before + 1);
    expect(await look(), `score ${before + 1}`).toEqual([after, color]);
  }
});

test('the best score is saved only by losing with a higher score', async ({ game }) => {
  await game.play();
  await game.drop(0);
  await game.drop(0);
  expect(await game.saved('stack-best')).toBeNull();
  await game.lose();
  expect(await game.saved('stack-best')).toBe('2');
  await expect(game.page.locator('#overTitle')).toHaveText('New best!');
  await expect(game.page.locator('#overScore')).toHaveText('2');
  await expect(game.page.locator('#overBest')).toHaveText('2');
  await expect(game.page.locator('#overPerfect')).toHaveText('2');

  // The same score again is not a new best
  await game.wait(450);
  await game.tap('again');
  await game.drop(0);
  await game.drop(20);
  await game.lose();
  await expect(game.page.locator('#overTitle')).toHaveText('Game over');
  await expect(game.page.locator('#overPerfect')).toHaveText('1');

  // Restart and Quit do not save
  await game.wait(450);
  await game.tap('again');
  for (const button of ['restart', 'quit']) {
    for (let i = 0; i < 3; i++) await game.drop(0);
    await game.tap('pause');
    await game.tap(button);
    expect(await game.saved('stack-best')).toBe('2');
  }
  await expect(game.page.locator('#homeNote')).toHaveText('Best 2');
});
