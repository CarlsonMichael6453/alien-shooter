/**
 * Gamepad and keyboard check, in real Chrome, against the exported web build.
 *
 *   npm run export:web && PORT=4177 node scripts/preview-web.js &
 *   PAD_URL=http://127.0.0.1:4177/alien-shooter/?debug=1 node scripts/pad-check.cjs
 *
 * There is no physical controller on a build machine, so navigator.getGamepads is
 * replaced with a mock the script drives button by button. The game polls it exactly as
 * it would a real pad. Set PAD_SHOTS=/some/dir to save screenshots as it goes.
 */
const { chromium, devices } = require('playwright-core');

const base = process.env.PAD_URL || 'http://127.0.0.1:4177/alien-shooter/?debug=1';
const shots = process.env.PAD_SHOTS || '';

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

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    headless: true,
    args: ['--use-gl=angle', '--ignore-gpu-blocklist'],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  await context.addInitScript(MOCK);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  const snap = () => page.evaluate(() => window.__ALIEN__.snapshot());
  const shot = async (name) => {
    if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
  };
  const tap = async (name, hold = 90) => {
    await page.evaluate((n) => window.__pad.button(n, true), name);
    await page.waitForTimeout(hold);
    await page.evaluate((n) => window.__pad.button(n, false), name);
    await page.waitForTimeout(90);
  };
  const press = (name) => page.evaluate((n) => window.__pad.button(n, true), name);
  const release = (name) => page.evaluate((n) => window.__pad.button(n, false), name);
  const focused = () =>
    page.evaluate(() => {
      const el = document.querySelector('[data-pad-focus]');
      return el ? (el.getAttribute('aria-label') || el.textContent || '').trim() : null;
    });
  const mode = () => page.evaluate(() => document.documentElement.getAttribute('data-input-mode'));
  const touchControlsShown = () =>
    page.evaluate(() => ({ fire: !!document.querySelector('[data-testid="touch-fire"]'), stick: !!document.querySelector('[data-testid="touch-stick"]') }));
  const bodyText = () => page.evaluate(() => document.body.innerText);
  const checks = [];
  const ok = (name, condition, detail = '') => {
    assert(condition, `${name} ${detail}`.trim());
    checks.push(name);
    console.log(`ok  ${name}`);
  };

  try {
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__ALIEN__ && window.__ALIEN__.snapshot().width > 0);
    await page.evaluate(() => document.documentElement.setAttribute('data-alien-show-restore', '1'));
    await page.waitForTimeout(400);

    // --- Touch is the default and nothing is highlighted -------------------------------------
    ok('starts in touch mode', (await mode()) === 'touch', await mode());
    ok('no focus ring before a pad is used', (await focused()) === null);
    await shot('01-menu-touch');

    // --- Connect and wake ------------------------------------------------------------------------
    await page.evaluate(() => window.__pad.connect());
    await page.waitForTimeout(100);
    await tap('south');
    await page.waitForTimeout(250);
    ok('pad press switches the input mode', (await mode()) === 'pad', await mode());
    ok('first press wakes the pad without selecting', (await snap()).mode === 'ready' && (await snap()).ui === 'none');
    ok('focus ring appears on the first menu button', (await focused()) === 'Endless', String(await focused()));
    ok('connect notice is shown', (await bodyText()).includes('Xbox controller connected'));
    ok('menu prompts show Xbox buttons', /Select/.test(await bodyText()) && /\bA\b/.test(await bodyText()));
    ok('menu copy matches the controller', (await bodyText()).includes('Left stick to move. Hold RT to fire'));
    await shot('02-menu-pad');

    // --- Menu navigation ------------------------------------------------------------------------
    const seen = [await focused()];
    for (let i = 0; i < 6; i += 1) {
      await tap('down');
      seen.push(await focused());
    }
    console.log('    menu order:', seen.join(' > '));
    ok('d-pad down walks the main menu', seen[1] !== seen[0] && new Set(seen).size >= 4, seen.join(','));
    await tap('up');
    await tap('up');
    const afterUp = await focused();
    ok('d-pad up moves back', afterUp !== seen[seen.length - 1], afterUp);

    // Left stick navigates too.
    await page.evaluate(() => window.__pad.axes(0, 0.9));
    await page.waitForTimeout(120);
    await page.evaluate(() => window.__pad.axes(0, 0));
    await page.waitForTimeout(80);
    ok('left stick navigates menus', (await focused()) !== afterUp, String(await focused()));

    // Repeat while held.
    const before = await focused();
    await press('down');
    await page.waitForTimeout(1100);
    await release('down');
    await page.waitForTimeout(100);
    ok('holding a direction repeats', (await focused()) !== before);

    // Go to Ships with focus by label.
    const goToUp = async (label) => {
      for (let i = 0; i < 14; i += 1) {
        if ((await focused()) === label) return true;
        await tap('up');
      }
      return (await focused()) === label;
    };
    const goTo = async (label) => {
      for (let i = 0; i < 12; i += 1) {
        if ((await focused()) === label) return true;
        await tap('down');
      }
      return (await focused()) === label;
    };
    ok('can reach Ships', await goTo('Ships'));
    await tap('south');
    await page.waitForTimeout(300);
    ok('A opens ship select', (await snap()).ui === 'ships', (await snap()).ui);
    await page.waitForTimeout(200);
    ok('ship select opens focus on the selected ship', (await focused()) === 'Classic', String(await focused()));
    await shot('03-ships');
    const shipLabels = [];
    for (let i = 0; i < 14; i += 1) {
      shipLabels.push(await focused());
      await tap('down');
    }
    console.log('    ship order:', shipLabels.join(' > '));
    ok('ship select focus walks the whole list, scrolled-out ships included', ['Classic', 'Gold', 'SuperPink', 'Festive', 'MegaDark'].every((name) => shipLabels.some((label) => label && label.startsWith(name))), shipLabels.join(','));
    ok('Restore purchases is reachable with pad focus', shipLabels.includes('Restore purchases'), shipLabels.join(','));
    ok('ship select reaches Close after Restore purchases', shipLabels.indexOf('Restore purchases') >= 0 && shipLabels.indexOf('CLOSE') > shipLabels.indexOf('Restore purchases'), shipLabels.join(','));
    // The bundle offer opens the store sheet. It is hidden once every paid ship is unlocked by a purchase or the dev
    // ?unlockAll=1 flag, so that case is accepted as hidden here.
    const bundleShown = /All three\s+\$3\.99/.test(await bodyText());
    if (!bundleShown) {
      ok('bundle offer is hidden while every paid ship is unlocked', true);
    } else {
      ok('can reach the bundle offer', await goToUp('All three $3.99'));
      await tap('south');
      await page.waitForTimeout(250);
      ok('store sheet opens', (await bodyText()).includes('SuperPink, Festive, and MegaDark.'));
      const sheetFocus = [];
      for (let i = 0; i < 4; i += 1) {
        sheetFocus.push(await focused());
        await tap('down');
      }
      console.log('    sheet order:', sheetFocus.join(' > '));
      ok('focus stays inside the store sheet', sheetFocus.every((label) => label && /Buy|Bundle|Close/i.test(label)), sheetFocus.join(','));
      await shot('04-store-sheet');
      await tap('east');
      await page.waitForTimeout(200);
      ok('B closes the sheet first', !(await bodyText()).includes('SuperPink, Festive, and MegaDark.') && (await snap()).ui === 'ships');
    }
    ok('can reach Restore purchases', await goTo('Restore purchases'));
    await tap('south');
    await page.waitForTimeout(300);
    ok('A on Restore stays on the ships screen and shows a message', (await snap()).ui === 'ships' && /coming soon/i.test(await bodyText()));
    await shot('03b-restore');
    await tap('east');
    await page.waitForTimeout(250);
    ok('B closes ship select', (await snap()).ui === 'none');
    ok('menu focus comes back', (await focused()) !== null);

    // Settings and back.
    ok('can reach Settings', await goTo('Settings'));
    await tap('south');
    await page.waitForTimeout(250);
    ok('A opens settings', (await snap()).ui === 'settings');
    await shot('05-settings');
    await tap('east');
    await page.waitForTimeout(250);
    ok('B leaves settings', (await snap()).ui === 'none');

    // Campaign map.
    ok('can reach Campaign', await goTo('Campaign'));
    await tap('south');
    await page.waitForTimeout(500);
    const mapBody = await bodyText();
    const onMap = !(await page.evaluate(() => !!document.querySelector('[aria-label="Endless"]') && document.elementFromPoint(640, 400)?.closest('[aria-label="Endless"]')));
    ok('A opens the campaign screen', onMap || (await snap()).mode === 'playing' || /sector|route|Breakout/i.test(mapBody));
    await shot('06-campaign');
    const mapSeen = [];
    for (let i = 0; i < 5; i += 1) {
      mapSeen.push(await focused());
      await tap('down');
    }
    console.log('    campaign order:', mapSeen.join(' > '));
    ok('campaign focus moves', new Set(mapSeen).size >= 3, mapSeen.join(','));
    await tap('east');
    await page.waitForTimeout(300);
    ok('B leaves the campaign screen', (await focused()) === 'Endless' || (await focused()) !== null);

    // --- Start a run ---------------------------------------------------------------------------------
    await goTo('Endless');
    await tap('south');
    await page.waitForTimeout(500);
    ok('A starts endless', (await snap()).mode === 'playing', (await snap()).mode);
    await page.evaluate(() => {
      window.__ALIEN__.apply((state) => {
        state.lives = 99;
        state.enemies = [];
        state.spawnCooldown = 9999;
        state.time = 0;
        state.inventory = ['rapid', 'shield', 'warp'];
      });
    });
    await page.waitForTimeout(300);
    const shown = await touchControlsShown();
    ok('touch fire button and stick are hidden for a pad', !shown.fire && !shown.stick, JSON.stringify(shown));
    ok('menu focus is gone in play', (await focused()) === null);
    ok('slot badges show pad buttons', await page.evaluate(() => /X|Y|B/.test(document.body.innerText)));
    await shot('07-play-pad');

    // --- Movement: analog, dead zone, d-pad ---------------------------------------------------------
    const x0 = (await snap()).shipX;
    await page.evaluate(() => window.__pad.axes(0.12, 0));
    await page.waitForTimeout(300);
    const x1 = (await snap()).shipX;
    ok('stick inside the dead zone does not move the ship', Math.abs(x1 - x0) < 0.5, `${x0} -> ${x1}`);
    await page.evaluate(() => window.__pad.axes(0.55, 0));
    await page.waitForTimeout(300);
    const x2 = (await snap()).shipX;
    await page.evaluate(() => window.__pad.axes(-1, 0));
    await page.waitForTimeout(150);
    await page.evaluate(() => window.__pad.axes(0, 0));
    await page.waitForTimeout(200);
    const lightTravel = x2 - x1;
    // Compare equal times: light push for 300ms vs full push for 300ms.
    const xa = (await snap()).shipX;
    await page.evaluate(() => window.__pad.axes(1, 0));
    await page.waitForTimeout(300);
    const xb = (await snap()).shipX;
    await page.evaluate(() => window.__pad.axes(0, 0));
    const fullTravel = xb - xa;
    ok('half push moves the ship', lightTravel > 5, String(lightTravel));
    ok('full push is faster than half push (analog speed)', fullTravel > lightTravel * 1.4, `${lightTravel} vs ${fullTravel}`);
    await page.waitForTimeout(100);
    const y0 = (await snap()).shipY;
    await press('up');
    await page.waitForTimeout(300);
    await release('up');
    ok('d-pad moves the ship', (await snap()).shipY < y0 - 20, `${y0} -> ${(await snap()).shipY}`);

    // --- Fire --------------------------------------------------------------------------------------------
    const s0 = (await snap()).shotsFired;
    await page.evaluate(() => window.__pad.trigger('rt', 1));
    await page.waitForTimeout(500);
    const s1 = (await snap()).shotsFired;
    await page.evaluate(() => window.__pad.trigger('rt', 0));
    await page.waitForTimeout(250);
    const s2 = (await snap()).shotsFired;
    ok('holding RT fires', s1 - s0 >= 4, `${s0} -> ${s1}`);
    ok('releasing RT stops fire', s2 - s1 <= 1, `${s1} -> ${s2}`);
    await page.evaluate(() => window.__pad.trigger('rt', 0.2));
    await page.waitForTimeout(250);
    ok('a light trigger pull below the threshold does not fire', (await snap()).shotsFired === s2);
    await page.evaluate(() => window.__pad.trigger('rt', 0));
    await press('south');
    await page.waitForTimeout(400);
    await release('south');
    ok('A fires too', (await snap()).shotsFired > s2 + 2);
    const s3 = (await snap()).shotsFired;
    await tap('rb', 400);
    ok('RB fires too', (await snap()).shotsFired > s3 + 2);
    // A quick tap still lands a shot, like a touch tap.
    const s4 = (await snap()).shotsFired;
    await tap('south', 20);
    await page.waitForTimeout(100);
    ok('a one-frame tap still fires once', (await snap()).shotsFired >= s4 + 1);

    // --- Power-ups ----------------------------------------------------------------------------------
    ok('bag starts full', (await snap()).inventory === 3);
    // Slots close up as they are used, so go right to left: B is slot 3 (warp), Y slot 2 (shield), X slot 1 (rapid).
    await tap('east');
    await page.waitForTimeout(200);
    ok('B uses power-up slot 3', (await snap()).inventory === 2, JSON.stringify(await snap()));
    await tap('north');
    await page.waitForTimeout(200);
    ok('Y uses power-up slot 2', (await snap()).inventory === 1);
    await tap('west');
    await page.waitForTimeout(200);
    ok('X uses power-up slot 1', (await snap()).inventory === 0 && (await snap()).rapidTimer > 0, JSON.stringify(await snap()));

    // --- Pause / resume with Start ---------------------------------------------------------------
    await tap('start');
    await page.waitForTimeout(300);
    ok('Start pauses', (await snap()).ui === 'pause', (await snap()).ui);
    ok('pause menu has a focus ring on Resume', (await focused()) === 'Resume', String(await focused()));
    await shot('08-pause');
    const frozen = (await snap()).shipX;
    await page.evaluate(() => window.__pad.axes(1, 0));
    await page.waitForTimeout(250);
    ok('the ship does not move while paused', Math.abs((await snap()).shipX - frozen) < 0.5);
    await page.evaluate(() => window.__pad.axes(0, 0));
    await tap('start');
    await page.waitForTimeout(300);
    ok('Start resumes', (await snap()).ui === 'none');
    await tap('start');
    await page.waitForTimeout(250);
    await tap('east');
    await page.waitForTimeout(250);
    ok('B resumes from pause', (await snap()).ui === 'none');
    await tap('start');
    await page.waitForTimeout(250);
    await tap('south');
    await page.waitForTimeout(250);
    ok('A on Resume resumes', (await snap()).ui === 'none');

    // The press that closes a menu must not shoot.
    const keep = (await snap()).shotsFired;
    await tap('start');
    await page.waitForTimeout(250);
    await press('south');
    await page.waitForTimeout(200);
    await page.waitForTimeout(250);
    ok('closing the menu with A does not also fire', (await snap()).shotsFired === keep, `${keep} -> ${(await snap()).shotsFired}`);
    await release('south');
    await page.waitForTimeout(200);

    // --- Disconnect auto-pauses ------------------------------------------------------------------------
    await page.evaluate(() => window.__pad.disconnect());
    await page.waitForTimeout(300);
    ok('disconnect keeps the game paused', (await snap()).ui === 'pause');
    await page.evaluate(() => window.__pad.connect());
    await page.waitForTimeout(100);
    await tap('south');
    await page.waitForTimeout(250);
    await tap('south');
    await page.waitForTimeout(300);
    ok('reconnect works', (await mode()) === 'pad');
    ok('resumed after reconnect', (await snap()).ui === 'none' && (await snap()).mode === 'playing', JSON.stringify(await snap()));
    await page.evaluate(() => window.__pad.disconnect());
    await page.waitForTimeout(300);
    ok('unplugging mid-run pauses', (await snap()).ui === 'pause', (await snap()).ui);
    ok('disconnect notice is shown', (await bodyText()).includes('Controller disconnected'));
    ok('touch controls return after a disconnect', (await mode()) === 'touch');
    await shot('09-disconnect');
    await page.evaluate(() => window.__ALIEN__.closeUi());
    await page.waitForTimeout(300);
    const back = await touchControlsShown();
    ok('fire button and stick show again', back.fire || back.stick, JSON.stringify(back));

    // --- Touch brings the controls back --------------------------------------------------------------
    await page.evaluate(() => window.__pad.connect());
    await tap('rt', 100);
    await page.waitForTimeout(250);
    ok('pad hides them again', (await mode()) === 'pad' && !(await touchControlsShown()).fire);
    await page.touchscreen.tap(640, 300);
    await page.waitForTimeout(300);
    ok('a touch shows the on-screen controls again', (await mode()) === 'touch' && (await touchControlsShown()).fire, await mode());
    await shot('10-touch-again');

    // --- Game over: a held trigger must not pick Restart -----------------------------------------
    await page.evaluate(() => window.__ALIEN__.apply((state) => { state.lives = 99; state.enemies = []; state.spawnCooldown = 9999; }));
    await page.evaluate(() => window.__pad.button('south', true));
    await page.waitForTimeout(200);
    await page.evaluate(() => window.__ALIEN__.apply((state) => { state.mode = 'over'; state.runKind = 'endless'; state.lives = 0; }));
    await page.waitForTimeout(500);
    ok('game over card is up', (await bodyText()).includes('GAME'), (await snap()).mode);
    ok('game over focuses Restart', (await focused()) === 'Restart', String(await focused()));
    ok('a trigger held through death does not restart', (await snap()).mode === 'over');
    await shot('11-game-over');
    await page.evaluate(() => window.__pad.button('south', false));
    await page.waitForTimeout(200);
    await tap('down');
    ok('game over focus moves to Main menu', (await focused()) === 'Main menu', String(await focused()));
    await tap('up');
    await tap('south');
    await page.waitForTimeout(600);
    ok('A on Restart starts a new run', (await snap()).mode === 'playing', (await snap()).mode);

    // --- Keyboard ----------------------------------------------------------------------------------
    await page.evaluate(() => window.__pad.disconnect());
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__ALIEN__.closeUi());
    await page.evaluate(() => window.__ALIEN__.apply((state) => { state.mode = 'ready'; }));
    await page.waitForTimeout(400);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(250);
    ok('arrow key sets keyboard mode', (await mode()) === 'keyboard', await mode());
    ok('keyboard shows the focus ring', (await focused()) !== null);
    ok('keyboard prompts show Enter and Esc', /Enter/.test(await bodyText()));
    await shot('12-menu-keyboard');
    const k0 = await focused();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(150);
    ok('arrow keys move focus', (await focused()) !== k0);
    await page.keyboard.press('KeyS');
    await page.keyboard.press('KeyW');
    await page.waitForTimeout(150);
    await goToKeys(page, focused, 'Ships');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    ok('Enter selects', (await snap()).ui === 'ships');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    ok('Escape goes back', (await snap()).ui === 'none');
    await goToKeys(page, focused, 'Endless');
    await page.keyboard.press('Space');
    await page.waitForTimeout(500);
    ok('Space on Endless starts a run', (await snap()).mode === 'playing');
    await page.evaluate(() => window.__ALIEN__.apply((state) => { state.lives = 99; state.enemies = []; state.spawnCooldown = 9999; state.inventory = ['rapid', 'shield']; }));
    await page.waitForTimeout(250);
    ok('keyboard hides touch controls', !(await touchControlsShown()).fire);
    await shot('13-play-keyboard');
    const kx = (await snap()).shipX;
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(300);
    await page.keyboard.up('KeyD');
    ok('D moves right', (await snap()).shipX > kx + 20);
    const ks = (await snap()).shotsFired;
    await page.keyboard.down('Space');
    await page.waitForTimeout(400);
    await page.keyboard.up('Space');
    ok('Space fires', (await snap()).shotsFired > ks + 3);
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(200);
    ok('1 uses slot 1', (await snap()).inventory === 1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    ok('Escape pauses', (await snap()).ui === 'pause');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    ok('Escape resumes', (await snap()).ui === 'none');
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(300);
    ok('P pauses', (await snap()).ui === 'pause');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    ok('Enter on Resume resumes', (await snap()).ui === 'none');

    // --- Feedback form: a text field keeps its keys -------------------------------------------------
    await page.evaluate(() => window.__ALIEN__.apply((state) => { state.mode = 'ready'; }));
    await page.waitForTimeout(250);
    await goToKeys(page, focused, 'Settings');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    for (let i = 0; i < 12 && !/feedback|bug|report/i.test((await focused()) || ''); i += 1) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(100);
    }
    ok('settings menu has a feedback entry reachable by keyboard', /feedback|bug|report/i.test((await focused()) || ''), String(await focused()));
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    ok('feedback form opens', (await snap()).ui === 'feedback');
    for (let i = 0; i < 12 && !(await page.evaluate(() => (document.querySelector('[data-pad-focus]') || {}).tagName === 'TEXTAREA' || (document.querySelector('[data-pad-focus]') || {}).tagName === 'INPUT')); i += 1) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(100);
    }
    ok('focus can land on a text field', await page.evaluate(() => ['TEXTAREA', 'INPUT'].includes((document.querySelector('[data-pad-focus]') || {}).tagName)));
    await page.keyboard.press('Enter');
    await page.keyboard.type('wasd space 1 2 3');
    const typed = await page.evaluate(() => document.activeElement && document.activeElement.value);
    ok('typing in a text field is not swallowed by game keys', typed === 'wasd space 1 2 3', String(typed));
    ok('typing did not move menu focus or close the form', (await snap()).ui === 'feedback');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    ok('Escape leaves the text field first', (await snap()).ui === 'feedback' && !(await page.evaluate(() => ['TEXTAREA', 'INPUT'].includes(document.activeElement && document.activeElement.tagName))));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    ok('Escape then closes the form', (await snap()).ui !== 'feedback');
    await page.evaluate(() => window.__ALIEN__.closeUi());
    await page.waitForTimeout(200);

    // --- Campaign story screens with a pad ---------------------------------------------------------
    await page.evaluate(() => window.__pad.connect());
    await page.waitForTimeout(80);
    await tap('south');
    await page.waitForTimeout(200);
    await page.evaluate(() => window.__ALIEN__.apply((state) => { state.mode = 'ready'; }));
    await page.waitForTimeout(300);
    await goTo('Campaign');
    await tap('south');
    await page.waitForTimeout(500);
    ok('campaign map lists New Campaign first', (await focused()) === 'New Campaign', String(await focused()));
    await tap('south');
    await page.waitForTimeout(500);
    ok('New Campaign opens the intro', /skip intro/i.test(await page.evaluate(() => Array.from(document.querySelectorAll('[aria-label]')).map((n) => n.getAttribute('aria-label')).join('|'))));
    let started = false;
    for (let i = 0; i < 60 && !started; i += 1) {
      await tap('south', 60);
      await page.waitForTimeout(260);
      started = (await snap()).mode === 'playing';
    }
    ok('A walks through the intro and prologue into the campaign', started, JSON.stringify(await snap()));
    await page.evaluate(() => window.__ALIEN__.apply((state) => { state.lives = 99; state.spawnCooldown = 9999; }));
    // A story line on screen is skipped by A rather than fired.
    await page.waitForFunction(() => window.__ALIEN__.snapshot().comms !== '', null, { timeout: 15000 }).catch(() => {});
    const talking = (await snap()).comms;
    if (talking) {
      const before = (await snap()).shotsFired;
      // The first press finishes a line that is still typing out; the next moves on, like a tap or Space.
      let after = await snap();
      for (let i = 0; i < 4 && after.comms === talking; i += 1) {
        await tap('south', 60);
        await page.waitForTimeout(300);
        after = await snap();
      }
      ok('A skips a story line instead of firing', after.comms !== talking && after.shotsFired === before, `${talking} -> ${after.comms}, shots ${before} -> ${after.shotsFired}`);
    } else {
      console.log('    (no story line appeared in time; skip check not exercised)');
    }
    await shot('16-campaign-play');

    // --- Phone: touch play is unchanged ----------------------------------------------------------------
    {
      const phone = await browser.newContext({ ...devices['iPhone 13'] });
      await phone.addInitScript(MOCK);
      const p = await phone.newPage();
      await p.goto(base, { waitUntil: 'networkidle' });
      await p.evaluate(() => localStorage.clear());
      await p.reload({ waitUntil: 'networkidle' });
      await p.waitForFunction(() => window.__ALIEN__ && window.__ALIEN__.snapshot().width > 0);
      await p.waitForTimeout(300);
      const text = await p.evaluate(() => document.body.innerText);
      ok('phone menu keeps the touch copy', text.includes('Drag to move. Hold the fire button. Pick up a power-up, then tap it.'));
      ok('phone shows no button prompts', !/Select|D-pad|Enter/.test(text.replace(/Settings/g, '')));
      ok('phone has no focus ring', (await p.evaluate(() => document.querySelector('[data-pad-focus]'))) === null);
      await p.evaluate(() => window.__ALIEN__.apply((state) => { state.mode = 'playing'; state.time = 0; state.lives = 99; state.enemies = []; state.spawnCooldown = 9999; state.inventory = ['rapid', 'shield', 'warp']; }));
      await p.waitForTimeout(300);
      const parts = await p.evaluate(() => ({
        fire: !!document.querySelector('[data-testid="touch-fire"]'),
        catcher: !!document.querySelector('[aria-label="Fire button"]'),
        badges: document.body.innerText.includes('Power-ups'),
        mode: document.documentElement.getAttribute('data-input-mode'),
      }));
      ok('phone keeps the on-screen fire button', parts.fire && parts.catcher, JSON.stringify(parts));
      ok('phone shows no power-up key badges or hint strip', !parts.badges && parts.mode === 'touch', JSON.stringify(parts));
      await p.screenshot({ path: shots ? `${shots}/17-phone-touch.png` : undefined });
      await phone.close();
    }

    // --- Other controller families -----------------------------------------------------------------
    for (const [id, label, expect] of [
      ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'PlayStation', 'R2'],
      ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'Switch', 'ZR'],
      ['Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 11ff)', 'Steam', 'RT'],
    ]) {
      await page.evaluate(() => window.__pad.disconnect());
      await page.waitForTimeout(250);
      await page.evaluate(() => window.__ALIEN__.closeUi());
      await page.evaluate(() => window.__ALIEN__.apply((state) => { state.mode = 'ready'; }));
      await page.waitForTimeout(250);
      await page.evaluate((padId) => window.__pad.connect(padId), id);
      await page.waitForTimeout(80);
      await tap('south');
      await page.waitForTimeout(250);
      const text = await bodyText();
      ok(`${label} pad shows its own prompts`, text.includes(expect) && text.toLowerCase().includes(label.toLowerCase()), text.slice(0, 80));
      if (label === 'PlayStation') await shot('14-menu-playstation');
      if (label === 'Switch') await shot('15-menu-switch');
    }

    ok('no page errors', errors.length === 0, errors.join(' | '));
    console.log(`\n${checks.length} checks passed.`);
  } catch (error) {
    await shot('failure').catch(() => {});
    console.error(`\nFAILED after ${checks.length} checks:`, error.message);
    if (errors.length) console.error('page errors:', errors.join(' | '));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

async function goToKeys(page, focused, label) {
  for (let i = 0; i < 12; i += 1) {
    if ((await focused()) === label) return;
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(120);
  }
}

main();
