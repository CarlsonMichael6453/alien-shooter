/**
 * Moving and firing through a power-up tap, with real multi-touch in Chrome.
 *
 *   npm run export:web && PORT=4175 node scripts/preview-web.js &
 *   POWER_URL=http://127.0.0.1:4175/alien-shooter/?debug=1 node scripts/power-touch-check.cjs
 *
 * One finger steers, a second holds the fire button, a third taps a power-up slot.
 * The steering finger must keep moving the ship, and the trigger must stay held,
 * before, during and after the tap. Fails otherwise.
 *
 * Run twice: on a phone, where the field is the screen, and on an upright tablet, where the
 * fixed field is drawn larger beside dark bars and every touch has to be mapped back onto it.
 */
const { chromium, devices } = require('playwright-core');

const base = process.env.POWER_URL || 'http://127.0.0.1:4175/alien-shooter/?debug=1';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function touch(client, type, points) {
  await client.send('Input.dispatchTouchEvent', {
    type,
    modifiers: 0,
    touchPoints: points.map((point) => ({ x: point.x, y: point.y, id: point.id, radiusX: 2, radiusY: 2, force: 0.8 })),
  });
}

const SCREENS = [
  { name: 'phone', options: { ...devices['iPhone 13'] }, scaled: false },
  { name: 'tablet', options: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, scaled: true },
];

async function main() {
  for (const screen of SCREENS) await run(screen);
}

async function run(screen) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    headless: true,
    args: ['--use-gl=angle', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage(screen.options);
  await require('./local-qa.cjs')(page);
  const client = await page.context().newCDPSession(page);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  const snap = () => page.evaluate(() => window.__ALIEN__.snapshot());
  try {
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ALIEN__ && window.__ALIEN__.snapshot().width > 0);
    await page.waitForTimeout(250);
    const stage = await page.evaluate(() => {
      const field = document.getElementById('alien-shooter-field');
      const rect = field.getBoundingClientRect();
      const state = window.__ALIEN__.snapshot();
      return { left: rect.left, width: rect.width, scale: rect.width / field.offsetWidth, field: [state.width, state.height] };
    });
    if (screen.scaled) {
      assert(stage.field[0] === 480 && stage.field[1] === 854, `${screen.name}: the field is ${stage.field.join(' x ')}, not the fixed 480 x 854`);
      assert(stage.scale > 1.2 && stage.left > 10, `${screen.name}: the field is not drawn scaled and centered (${JSON.stringify(stage)})`);
    } else {
      assert(Math.abs(stage.scale - 1) < 0.01 && stage.left === 0, `${screen.name}: a phone's field must be its screen (${JSON.stringify(stage)})`);
    }
    // Start an endless run, stock the bag and keep the field quiet.
    await page.evaluate(() => window.__ALIEN__.apply((state) => { state.mode = 'playing'; state.time = 0; }));
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      window.__ALIEN__.apply((state) => {
        state.inventory = ['rapid', 'shield', 'warp'];
        state.lives = 99;
        state.enemies = [];
        state.spawnCooldown = 999;
      });
    });
    await page.waitForTimeout(300);
    const slots = [];
    for (let i = 0; i < 3; i += 1) {
      const box = await page.locator(`[data-alien-slot="${i}"]`).first().boundingBox();
      assert(box, `power slot ${i} is not on screen`);
      slots.push({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
    }
    const fireBox = await page.locator('[data-alien-fire]').first().boundingBox();
    assert(fireBox, 'fire button missing');
    const fire = { x: fireBox.x + fireBox.width / 2, y: fireBox.y + fireBox.height / 2 };

    // The steering finger starts inside the field, a little in from its left edge.
    let move = { id: 3, x: Math.round(stage.left + stage.width * 0.3), y: 520 };
    const drag = async (dx, dy, extra) => {
      move = { ...move, x: move.x + dx, y: move.y + dy };
      await touch(client, 'touchMove', [move, ...extra]);
      await page.waitForTimeout(120);
    };
    const fingers = { id: 5, ...fire };
    await touch(client, 'touchStart', [move]);
    await page.waitForTimeout(60);
    await touch(client, 'touchStart', [fingers]);
    await page.waitForTimeout(150);
    const before = await snap();
    assert(before.moveId != null && before.fireId != null, `fingers were not claimed (move=${before.moveId} fire=${before.fireId})`);
    await drag(20, 0, [fingers]);
    const steady = await snap();
    assert(steady.shipX > before.shipX + 3, 'the ship did not follow the steering finger before the power-up tap');
    // The ship travels one and a half times as far as the finger, measured on the glass. On a scaled
    // stage that is fewer game points: a touch read in window points instead would overshoot here.
    const follows = (screenPoints) => (screenPoints / stage.scale) * 1.5;
    assert(
      Math.abs(steady.shipX - before.shipX - follows(20)) < 1.5,
      `${screen.name}: a 20 point drag moved the ship ${(steady.shipX - before.shipX).toFixed(1)} game points, expected ${follows(20).toFixed(1)}`,
    );

    const results = [];
    for (const [index, slot] of slots.entries()) {
      const tapper = { id: 7 + index, ...slot };
      await touch(client, 'touchStart', [tapper]);
      await page.waitForTimeout(80);
      const during = await snap();
      await touch(client, 'touchEnd', [tapper]);
      await page.waitForTimeout(80);
      const afterTap = await snap();
      const x0 = afterTap.shipX;
      await drag(24, 0, [fingers]);
      await drag(24, 0, [fingers]);
      const moved = await snap();
      results.push({ index, moveDuring: during.moveId, fireDuring: during.fireId, moveAfter: afterTap.moveId, fireAfter: afterTap.fireId, dx: moved.shipX - x0, firing: moved.firing });
      assert(during.moveId != null, `slot ${index}: steering finger dropped while the power-up finger landed`);
      assert(afterTap.moveId != null, `slot ${index}: steering finger dropped when the power-up finger lifted`);
      assert(afterTap.fireId != null && moved.firing, `slot ${index}: the trigger was released by the power-up tap`);
      assert(moved.shipX - x0 > 10, `slot ${index}: the ship froze after the power-up tap (moved ${(moved.shipX - x0).toFixed(1)})`);
      assert(
        Math.abs(moved.shipX - x0 - follows(48)) < 1.5,
        `${screen.name} slot ${index}: a 48 point drag moved the ship ${(moved.shipX - x0).toFixed(1)} game points, expected ${follows(48).toFixed(1)}`,
      );
      await drag(-48, 0, [fingers]);
    }
    const end = await snap();
    assert(end.inventory === 0, `power-ups were not all used (left ${end.inventory})`);

    // A comms line pops up mid-fight. A separate finger taps the box: the first tap finishes the
    // typing, the second dismisses it. Steering and the trigger carry on throughout.
    await page.evaluate(() => {
      window.__ALIEN__.apply((state) => {
        state.commsName = 'Vera';
        state.commsMood = 'neutral';
        state.commsText = 'Quick check. Tap to skip me while you keep flying.';
        state.commsQueue = [{ name: 'Brann Ashforge', text: 'Take it, thief.', hold: true, mood: '', portrait: 'brann' }];
        state.hold = true;
      });
    });
    await page.waitForTimeout(250);
    const commsBox = await page.locator('[data-alien-comms]').first().boundingBox();
    assert(commsBox, 'comms box missing');
    const skipAt = { x: commsBox.x + commsBox.width / 2, y: commsBox.y + commsBox.height / 2 };
    const skips = [];
    for (let i = 0; i < 3; i += 1) {
      const tapper = { id: 20 + i, ...skipAt };
      const x0 = (await snap()).shipX;
      await touch(client, 'touchStart', [tapper]);
      await page.waitForTimeout(60);
      await touch(client, 'touchEnd', [tapper]);
      await page.waitForTimeout(120);
      await drag(i % 2 === 0 ? 24 : -24, 0, [fingers]);
      const after = await snap();
      skips.push({ comms: after.comms, moveId: after.moveId, fireId: after.fireId, dx: Math.abs(after.shipX - x0) });
      assert(after.moveId != null, `skip tap ${i}: steering finger dropped`);
      assert(after.fireId != null && after.firing, `skip tap ${i}: the trigger was released`);
      assert(Math.abs(after.shipX - x0) > 8, `skip tap ${i}: the ship froze after the skip tap`);
    }
    assert(skips[0].comms.startsWith('Quick check'), 'first tap should only finish the typing');
    assert(skips[1].comms === 'Take it, thief.', `second tap should advance to the boss line (got "${skips[1].comms}")`);
    // The boss line types fast; the third tap finished or dismissed it.
    console.log(`${screen.name}: comms skip check passed`, JSON.stringify(skips));
    console.log(`${screen.name}: power-up touch check passed`, JSON.stringify(results));
    assert(errors.length === 0, `page errors: ${errors.join('\n')}`);
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
