/**
 * Browser check for the campaign ending: credits roll automatically, the opening
 * lines play before the title, and Main Menu appears only at the end. Touch,
 * keyboard and a mocked controller are covered.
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
  await require('./local-qa.cjs')(page);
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
  const focused = () =>
    page.evaluate(() => {
      const el = document.querySelector('[data-pad-focus]');
      return el ? (el.getAttribute('aria-label') || el.textContent || '').trim() : null;
    });
  const has = (label) => page.evaluate((l) => !!document.querySelector(`[aria-label="${l}"]`), label);
  const inCredits = (label) =>
    page.evaluate((l) => !!document.querySelector(`[data-credits] [aria-label="${l}"], [data-credits][aria-label="${l}"]`), label);
  const body = () => page.evaluate(() => document.body.innerText);
  return { page, errors, run, snap, tap, focused, has, inCredits, body };
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome', headless: true });
  const checks = [];
  const ok = (name, condition, detail = '') => {
    assert(condition, `${name} ${detail}`.trim());
    checks.push(name);
    console.log(`ok  ${name}`);
  };

  // The campaign ending rolls the credits on its own. There is no choice card.
  {
    const t = await open(browser, 'sector=ending');
    await t.run(4000);
    const text = await t.body();
    ok('the campaign ending starts the credits on its own', await t.inCredits('Speed up credits'));
    ok('there is no Roll credits choice', !(await t.has('Roll credits')));
    ok('Main Menu is hidden during the opening', !(await t.inCredits('Main Menu')));
    ok('end of campaign no longer says tap to restart', !text.toLowerCase().includes('tap to restart'));
    ok('the LIGHT RETURNS card is gone', !/LIGHT\s*RETURNS/.test(text));
    ok('the opening line fades in first', text.includes('The Prism Engine goes quiet.'));
    ok('the title has not appeared yet', !text.includes('AZHUREL'));
    await t.page.mouse.click(640, 120);
    await t.run(800);
    ok('tapping the field does not leave the credits', (await t.snap()).mode === 'over' && (await t.inCredits('Speed up credits')));
    ok('no page errors (opening)', t.errors.length === 0, t.errors.join(' | '));
  }

  // Opening lines, then the title, then A speeds the roll up, then Main Menu.
  {
    const t = await open(browser, 'sector=credits');
    await t.run(4000);
    ok('credits are rolling with a speed-up control', await t.inCredits('Speed up credits'));
    ok('Main Menu is hidden during the roll', !(await t.inCredits('Main Menu')));
    let text = await t.body();
    ok('the first ending line is on screen', text.includes('The Prism Engine goes quiet.'));
    await t.run(17000);
    text = await t.body();
    ok(
      'the closing line is on screen before the title',
      text.includes('The hidden paths between worlds are safe once more.') && !text.includes('AZHUREL'),
    );
    await t.run(12000);
    text = await t.body();
    ok('the title follows the ending lines', text.includes('AZHUREL') && text.includes('A KoiFlame Studios Production'));
    await t.tap('south');
    await t.tap('south');
    await t.run(1200);
    ok('A has not finished the roll yet', !(await t.inCredits('Main Menu')));
    await t.run(16000);
    ok('A speeds the roll up (it ends in about 20 s of fast time)', await t.inCredits('Main Menu'));
    text = await t.body();
    ok('credits end on KoiFlame and the legal line', text.includes('KoiFlame') && text.includes('© 2026 KoiFlame Studios LLC. All rights reserved.'));
    ok('no personal names in the credits', !/Michael|Carlson|Created by|Game Design|Art Direction|Music & Sound/.test(text));
    let label = await t.focused();
    if (label !== 'Main Menu') {
      await t.tap('south');
      await t.tap('down');
      label = await t.focused();
    }
    ok('pad focus can reach Main Menu', label === 'Main Menu', String(label));
    await t.tap('south');
    await t.run(800);
    ok('A on Main Menu leaves the credits for the main menu', (await t.snap()).mode === 'ready' && !(await t.inCredits('Main Menu')));
    ok('no page errors (credits)', t.errors.length === 0, t.errors.join(' | '));
  }

  // Keyboard: Enter speeds the roll, then Enter on Main Menu returns to the menu.
  {
    const t = await open(browser, 'sector=credits');
    await t.run(2000);
    await t.page.keyboard.press('Enter');
    await t.run(20000);
    ok('Enter speeds the roll up', await t.inCredits('Main Menu'));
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
    await t.run(14000);
    ok('the Main Menu button appears at the end', await t.inCredits('Main Menu'));
  }
  await browser.close();
  console.log(`\n${checks.length} checks passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
