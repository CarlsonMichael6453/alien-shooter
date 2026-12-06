/**
 * Browser check for the campaign ending: the end screen, the credits roll and the Main Menu
 * button, with touch (mouse), keyboard and a mocked controller.
 *   npm run export:web && PORT=4176 node scripts/preview-web.js &
 *   CREDITS_URL=http://127.0.0.1:4176/alien-shooter/ node scripts/credits-check.cjs
 */
const { chromium } = require('playwright-core');
const base = process.env.CREDITS_URL || 'http://127.0.0.1:4176/alien-shooter/';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const MOCK = () => {
  const pads = [null, null, null, null];
  const make = (index, id) => ({
    id,
    index,
    connected: true,
    mapping: 'standard',
    timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  });
  navigator.getGamepads = () =>
    pads.map((pad) =>
      pad
        ? {
            ...pad,
            axes: [...pad.axes],
            buttons: pad.buttons.map((button) => ({ ...button })),
          }
        : null,
    );
  const names = { south: 0, east: 1, west: 2, north: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 };
  window.__pad = {
    connect(id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index = 0) {
      pads[index] = make(index, id);
      const event = new Event('gamepadconnected');
      event.gamepad = pads[index];
      window.dispatchEvent(event);
    },
    disconnect(index = 0) {
      const gone = pads[index];
      pads[index] = null;
      const event = new Event('gamepaddisconnected');
      event.gamepad = gone;
      window.dispatchEvent(event);
    },
    button(name, down, index = 0) {
      const pad = pads[index];
      if (!pad) return;
      const button = pad.buttons[names[name]];
      button.pressed = down;
      button.value = down ? 1 : 0;
    },
    trigger(name, value, index = 0) {
      const button = pads[index].buttons[names[name]];
      button.value = value;
      button.pressed = value > 0.5;
    },
    axes(x, y, rx = 0, ry = 0, index = 0) {
      pads[index].axes = [x, y, rx, ry];
    },
  };
};


async function open(browser, query) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  await context.addInitScript(MOCK);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.clock.install();
  await page.goto(`${base}?debug=1&${query}`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ALIEN__);
  await page.getByRole('button', { name: /campaign/i }).first().click();
  await page.clock.pauseAt(Date.now() + 1000);
  await page.evaluate(() => window.__pad.connect());
  const run = async (ms) => {
    for (let spent = 0; spent < ms; spent += 500) await page.clock.runFor(Math.min(500, ms - spent));
  };
  const snap = () => page.evaluate(() => window.__ALIEN__.snapshot());
  const tap = async (name) => {
    await page.evaluate((n) => window.__pad.button(n, true), name);
    await run(120);
    await page.evaluate((n) => window.__pad.button(n, false), name);
    await run(120);
  };
  const focused = () => page.evaluate(() => { const el = document.querySelector('[data-pad-focus]'); return el ? (el.getAttribute('aria-label') || el.textContent || '').trim() : null; });
  const has = (label) => page.evaluate((l) => !!document.querySelector(`[aria-label="${l}"]`), label);
  const inCredits = (label) => page.evaluate((l) => !!document.querySelector(`[data-credits] [aria-label="${l}"], [data-credits][aria-label="${l}"]`), label);
  return { page, errors, run, snap, tap, focused, has, inCredits };
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome', headless: true });
  const checks = [];
  const ok = (name, condition, detail = '') => {
    assert(condition, `${name} ${detail}`.trim());
    checks.push(name);
    console.log(`ok  ${name}`);
  };

  // The end screen: Main Menu is a real button, and a tap on the field no longer restarts.
  {
    const t = await open(browser, 'sector=ending');
    await t.run(1500);
    ok('end screen has Main Menu and Roll credits', (await t.has('Main Menu')) && (await t.has('Roll credits')));
    ok('end screen no longer says tap to restart', !(await t.page.evaluate(() => document.body.innerText)).toLowerCase().includes('tap to restart'));
    await t.page.mouse.click(640, 120);
    await t.run(900);
    ok('tapping the field does not restart the ending', (await t.snap()).mode === 'over');
    await t.tap('south');
    await t.tap('down');
    ok('pad focus can reach Main Menu', (await t.focused()) === 'Main Menu', String(await t.focused()));
    await t.tap('south');
    await t.run(600);
    ok('A on Main Menu returns to the main menu', (await t.snap()).mode === 'ready' && (await t.page.getByRole('button', { name: 'Endless', exact: true }).count()) > 0);
    ok('no page errors (end screen)', t.errors.length === 0, t.errors.join(' | '));
  }
  // Keyboard on the end screen.
  {
    const t = await open(browser, 'sector=ending');
    await t.run(1500);
    let label = null;
    for (let i = 0; i < 4 && label !== 'Main Menu'; i += 1) {
      await t.page.keyboard.press('ArrowDown');
      await t.run(150);
      label = await t.focused();
    }
    ok('keyboard arrows can focus Main Menu', label === 'Main Menu', String(label));
    await t.page.keyboard.press('Enter');
    await t.run(600);
    ok('Enter on Main Menu returns to the main menu', (await t.snap()).mode === 'ready');
  }
  // Credits: roll, speed up with A, Main Menu at the end.
  {
    const t = await open(browser, 'sector=credits');
    await t.run(2000);
    ok('credits are rolling with a speed-up control', await t.inCredits('Speed up credits'));
    ok('Main Menu is hidden during the roll', !(await t.inCredits('Main Menu')));
    const text0 = await t.page.evaluate(() => document.body.innerText);
    ok('credits show the title and studio line', text0.includes('AZHUREL'));
    await t.tap('south');
    await t.tap('south');
    await t.run(1200);
    ok('A has not finished the roll yet', !(await t.inCredits('Main Menu')));
    await t.run(19000);
    ok('A speeds the roll up (it ends in about 20 s instead of 69 s)', await t.inCredits('Main Menu'));
    const text = await t.page.evaluate(() => document.body.innerText);
    ok('credits end on KoiFlame and the legal line', text.includes('KoiFlame') && text.includes('© 2026 KoiFlame Studios LLC. All rights reserved.'));
    ok('no personal names in the credits', !/Michael|Carlson|Created by|Game Design|Art Direction|Music & Sound/.test(text));
    await t.tap('south');
    await t.run(800);
    ok('A on Main Menu leaves the credits for the main menu', (await t.snap()).mode === 'ready' && !(await t.inCredits('Main Menu')));
    ok('no page errors (credits)', t.errors.length === 0, t.errors.join(' | '));
  }
  // A tap speeds the roll up, and the full roll takes about a minute without it.
  {
    const t = await open(browser, 'sector=credits');
    await t.run(4000);
    await t.page.mouse.click(640, 400);
    await t.run(20000);
    ok('a tap speeds the roll up', await t.inCredits('Main Menu'));
  }
  {
    const t = await open(browser, 'sector=credits');
    await t.run(60000);
    ok('the roll takes longer than a minute at normal speed', !(await t.inCredits('Main Menu')));
    await t.run(12000);
    ok('the Main Menu button appears at the end', await t.inCredits('Main Menu'));
  }
  await browser.close();
  console.log(`\n${checks.length} checks passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
