// Exercise the actual UI transition from a regular boss to an isolated retry.
// Only the loopback QA runner accelerates the first encounter and collisions.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit } = require('playwright-core');
const root = process.env.RELEASE_URL || 'http://127.0.0.1:' + (process.env.PORT || 4173) + '/alien-shooter/';
const profileKey = 'alien-shooter:profile';
const hit = (page) => page.evaluate(() => window.__ALIEN__.apply((s) => {
    s.lives = 1;
    s.invuln = s.shieldHits = 0;
    s.pickups = [];
    s.enemyBullets = [{ id: s.nextId++, x: s.shipX, y: s.shipY, vx: 0, vy: 0, r: 6 }];
  }));

async function check(browser, engine) {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const snapshot = () => page.evaluate(() => Object.entries(localStorage).sort());
  const shot = async (name) => {
    if (process.env.ARTIFACTS_DIR) await page.screenshot({ path: path.join(process.env.ARTIFACTS_DIR, engine + '-568-' + name + '.png') });
  };
  try {
    await require('./local-qa.cjs')(page);
    await page.goto(root + '?debug=1', { waitUntil: 'networkidle' });
    await button('Endless').tap();
    await button('Pause').waitFor();
    await page.evaluate(() => window.__ALIEN__.apply((s) => {
      s.wave = 3;
      s.waveBreak = s.waveSpawned = 0;
      s.score = 425;
      s.enemies = [];
    }));
    await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key) || '{}').lastBossWave === 3, profileKey);
    await hit(page);
    await button('Boss practice').waitFor();
    await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key) || '{}').bestScore >= 425, profileKey);
    await shot('encounter');
    const saved = await snapshot();
    await button('Boss practice').tap();
    await button('Pause').waitFor();
    await hit(page);
    await button('Retry boss').waitFor();
    assert.match(await page.locator('body').innerText(), /TRY AGAIN/);
    await shot('practice-loss');
    assert.deepEqual(await snapshot(), saved);
    await button('Retry boss').tap();
    await button('Pause').waitFor();
    await page.evaluate(() => window.__ALIEN__.apply((s) => {
      if (!s.run.practice || !s.boss) throw Error('Expected a practice encounter');
      s.boss.hp = 1;
      s.bullets = [{ id: s.nextId++, x: s.boss.x, y: s.boss.y, vx: 0, vy: 0, r: 6 }];
    }));
    await button('Retry boss').waitFor();
    assert.match(await page.locator('body').innerText(), /BOSS DOWN/);
    await shot('practice-win');
    await button('Main menu').tap();
    await button('Endless').waitFor();
    assert.deepEqual(await snapshot(), saved);
    assert.deepEqual(errors, []);
    console.log(engine, 'encounter, isolated practice loss, retry and victory passed');
  } catch (error) {
    console.error(engine, (await page.locator('body').innerText()).slice(0, 480), errors);
    throw error;
  } finally {
    await page.close();
  }
}
async function dailyCheck(browser, engine) {
  const page = await browser.newPage({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, timezoneId: 'UTC' });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  try {
    await require('./local-qa.cjs')(page);
    await page.clock.install({ time: new Date('2028-02-28T23:59:20Z') });
    await page.goto(root + '?debug=1', { waitUntil: 'networkidle' });
    await button('Daily challenge').tap();
    await page.getByText(/ · FEB 28$/).waitFor();
    await page.clock.fastForward(45000);
    await page.getByText(/ · FEB 29$/).waitFor();
    await button('Play daily challenge').tap();
    await button('Pause').waitFor();
    await page.clock.fastForward(86400000);
    // This attempt started on leap day. Roll the local clock forward before losing.
    await page.evaluate(() => window.__ALIEN__.apply((s) => {
      if (!s.run.daily || s.run.dateKey !== '2028-02-29') throw Error('In-flight Daily changed seeds');
      s.score = 1250;
    }));
    await hit(page);
    await button('Restart').waitFor();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('alien-shooter:daily-streak') || '{}').lastDay === '2028-02-29');
    const board = () => page.evaluate(() => JSON.parse(localStorage.getItem('alien-shooter:daily')).days);
    const first = await board();
    assert.equal(first['2028-02-29'].attempts, 1);
    assert.equal(first['2028-03-01'], undefined);
    // A daily run stays on its own day. It is not an Endless score, and it unlocks nothing.
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('alien-shooter:daily')).endless), null);
    const pilot = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '{}'), profileKey);
    assert.equal(pilot.bestScore ?? 0, 0);
    assert.deepEqual(pilot.scores ?? [], []);
    assert.match(await page.locator('body').innerText(), /BEST 1,250/);
    await page.clock.fastForward(800);
    await button('Restart').tap();
    await button('Pause').waitFor();
    await page.evaluate(() => window.__ALIEN__.apply((s) => {
      if (!s.run.daily || s.run.dateKey !== '2028-03-01') throw Error('Restart did not pick up the new date');
    }));
    await hit(page);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('alien-shooter:daily-streak')).current === 2);
    await page.reload({ waitUntil: 'networkidle' });
    await button('Daily challenge, 2 day streak').waitFor();
    const after = await board();
    assert.equal(after['2028-03-01'].attempts, 1);
    assert.deepEqual(after['2028-02-29'], first['2028-02-29']);
    assert.deepEqual(errors, []);
    console.log(engine, 'leap day, local midnight, daily retry, streak and saved scores passed');
  } catch (error) {
    console.error(engine, (await page.locator('body').innerText()).slice(0, 380), errors);
    throw error;
  } finally {
    await page.close();
  }
}

// Quit to menu from the pause screen keeps what the run earned, on the run's own board.
async function quitCheck(browser, engine) {
  const page = await browser.newPage({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  const read = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), key);
  const quit = async () => {
    await button('Pause').tap();
    await button('Quit to menu').tap();
    await button('Endless').waitFor();
  };
  try {
    await require('./local-qa.cjs')(page);
    await page.goto(root + '?debug=1', { waitUntil: 'networkidle' });
    await button('Endless').tap();
    await button('Pause').waitFor();
    await page.evaluate(() => window.__ALIEN__.apply((s) => { s.score = 900; s.wave = 2; }));
    await quit();
    await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key) || '{}').bestScore === 900, profileKey);
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('alien-shooter:daily') || '{}').endless || {}).best === 900);
    assert.deepEqual((await read(profileKey)).scores.map((entry) => [entry.score, entry.wave]), [[900, 2]]);
    // A run that scored nothing leaves no row behind.
    await button('Endless').tap();
    await button('Pause').waitFor();
    await quit();
    assert.equal((await read(profileKey)).scores.length, 1);
    // A daily left from the pause screen counts as a run that day, and only there.
    await button('Daily challenge').tap();
    await button('Play daily challenge').tap();
    await button('Pause').waitFor();
    await page.evaluate(() => window.__ALIEN__.apply((s) => {
      if (!s.run.daily) throw Error('Expected a daily run');
      s.score = 7000;
      s.wave = 5;
    }));
    await quit();
    await page.waitForFunction(() => {
      const days = Object.values(JSON.parse(localStorage.getItem('alien-shooter:daily') || '{}').days || {});
      return days.length === 1 && days[0].best === 7000 && days[0].attempts === 1;
    });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('alien-shooter:daily-streak') || '{}').current === 1);
    assert.equal((await read('alien-shooter:daily')).endless.best, 900);
    const pilot = await read(profileKey);
    assert.equal(pilot.bestScore, 900);
    assert.equal(pilot.bestWave, 2);
    assert.equal(pilot.scores.length, 1);
    assert.deepEqual(errors, []);
    console.log(engine, 'quit from pause kept an Endless run and a daily run, each on its own board');
  } catch (error) {
    console.error(engine, (await page.locator('body').innerText()).slice(0, 380), errors);
    throw error;
  } finally {
    await page.close();
  }
}

async function main() {
  for (const engine of (process.env.ENGINES || 'chromium webkit').split(' ')) {
    const options = engine === 'chromium' ? { executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome' } : {};
    const browser = await (engine === 'chromium' ? chromium : webkit).launch({ headless: true, ...options });
    try {
      await check(browser, engine);
      await dailyCheck(browser, engine);
      await quitCheck(browser, engine);
    } finally {
      await browser.close();
    }
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
